const { createHash } = require('node:crypto')
const { mkdtemp, readFile, readdir, rm, stat, writeFile } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { buildSync } = require('esbuild')

function load(entry) {
  const bundle = buildSync({
    entryPoints: [`src/main/${entry}.ts`],
    bundle: true, platform: 'node', format: 'cjs', write: false, external: ['electron']
  }).outputFiles[0].text
  const compiled = { exports: {} }
  new Function('require', 'module', bundle)(require, compiled)
  return compiled.exports
}
const { UpdateService } = load('update-service')

const latest = 'https://api.github.com/repos/nodeloc/nodeloc-desktop/releases/latest'
const releases = 'https://github.com/nodeloc/nodeloc-desktop/releases'
const windows = `${releases}/download/v0.2.3/NodeLoc-Desktop-Setup-0.2.3.exe`
const appImage = `${releases}/download/v0.2.3/NodeLoc-Desktop-0.2.3-linux-x86_64.AppImage`
const deb = `${releases}/download/v0.2.3/NodeLoc-Desktop-0.2.3-linux-amd64.deb`
const dmg = `${releases}/download/v0.2.3/NodeLoc-Desktop-0.2.3-macOS-arm64.dmg`
const cdn = 'https://release-assets.githubusercontent.com/fixtures/update'
const bytes = Buffer.from('fixture installer binary')
const sha256 = createHash('sha256').update(bytes).digest('hex')

function asset(url) {
  return {
    name: url.split('/').pop(),
    state: 'uploaded',
    size: bytes.length,
    digest: `sha256:${sha256}`,
    browser_download_url: url
  }
}

async function fixture(t, overrides = {}, responses = {}) {
  const cacheDirectory = await mkdtemp(join(tmpdir(), 'nodeloc-update-test-'))
  t.after(() => rm(cacheDirectory, { recursive: true, force: true }))
  const requests = []
  const opened = []
  const installed = []
  const service = new UpdateService({
    version: '0.2.2', platform: 'win32', arch: 'x64', cacheDirectory,
    openExternal: async (url) => { opened.push(url) },
    automaticInstall: async (path) => { installed.push({ path, bytes: await readFile(path) }) },
    fetch: async (url, options) => {
      assert.equal(options.redirect, 'manual')
      requests.push(url)
      if (url === latest) {
        return Response.json({
          tag_name: 'v0.2.3', draft: false, prerelease: false,
          assets: [asset(windows), asset(appImage), asset(deb), asset(dmg)],
          ...responses.release
        })
      }
      if (url === windows || url === appImage) return Response.redirect(responses.redirect ?? cdn)
      if (url === cdn) return new Response(responses.bytes ?? bytes)
      throw new Error(`Unexpected request to ${url}`)
    },
    ...overrides
  })
  return { service, requests, opened, installed, cacheDirectory }
}

test('coalesces checks, verifies and downloads a Windows update before the user chooses to install', async (t) => {
  const { service, requests, installed } = await fixture(t)
  const states = []
  service.on('state', (state) => states.push(state))
  await service.install()
  const [first, second] = await Promise.all([service.check(), service.check()])
  assert.deepEqual(first, { status: 'ready', version: '0.2.3' })
  assert.deepEqual(second, first)
  assert.deepEqual(requests, [latest, windows, cdn])
  assert.ok(states.some((state) => state.status === 'downloading' && state.progress === 100))
  assert.deepEqual(installed, [])
  await Promise.all([service.install(), service.install()])
  assert.equal(installed.length, 1)
  assert.deepEqual(installed[0].bytes, bytes)
})

test('does not download a release older than the installed version', async (t) => {
  const { service, requests } = await fixture(t, { version: '0.3.0' })
  assert.deepEqual(await service.check(), { status: 'upToDate' })
  assert.deepEqual(requests, [latest])
})

test('checks and opens the matching Mac disk image or Linux DEB without auto-installing', async (t) => {
  for (const [platform, arch, expected] of [['darwin', 'arm64', dmg], ['linux', 'x64', deb]]) {
    const { service, requests, opened, installed } = await fixture(t, { platform, arch, automaticInstall: undefined })
    assert.deepEqual(await service.check(), { status: 'manual', version: '0.2.3' })
    await service.openDownload()
    await service.install()
    assert.deepEqual(requests, [latest])
    assert.deepEqual(opened, [expected])
    assert.deepEqual(installed, [])
  }
})

test('selects the Linux AppImage when running from an updatable AppImage', async (t) => {
  const { service, requests } = await fixture(t, { platform: 'linux', appImage: true })
  assert.equal((await service.check()).status, 'ready')
  assert.deepEqual(requests, [latest, appImage, cdn])
})

test('rejects an untrusted redirect before fetching it', async (t) => {
  const { service, requests, installed } = await fixture(t, {}, { redirect: 'https://example.net/update.exe' })
  assert.deepEqual(await service.check(), { status: 'error', version: '0.2.3', error: 'verification' })
  assert.deepEqual(requests, [latest, windows])
  assert.deepEqual(installed, [])
})

test('never installs corrupt, oversized or truncated installer data', async (t) => {
  for (const payload of [Buffer.alloc(bytes.length, 42), Buffer.concat([bytes, bytes]), bytes.subarray(1)]) {
    const { service, installed, cacheDirectory } = await fixture(t, {}, { bytes: payload })
    assert.deepEqual(await service.check(), { status: 'error', version: '0.2.3', error: 'verification' })
    await service.install()
    assert.deepEqual(installed, [])
    assert.deepEqual(await readdir(cacheDirectory), [])
  }
})

test('re-verifies a pending installer before executing it and lets the user retry', async (t) => {
  const { service, installed, cacheDirectory } = await fixture(t)
  await service.check()
  const [file] = await readdir(cacheDirectory)
  await writeFile(join(cacheDirectory, file), Buffer.alloc(bytes.length, 42))
  assert.deepEqual(await service.install(), { status: 'error', version: '0.2.3', error: 'verification' })
  assert.deepEqual(installed, [])
  assert.equal((await service.check()).status, 'ready')
  await service.install()
  assert.deepEqual(installed[0].bytes, bytes)
})

test('discovers a newer release after restarting a previously interrupted download', async (t) => {
  const { service, cacheDirectory } = await fixture(t)
  const partial = join(cacheDirectory, 'NodeLoc-update.exe.partial')
  await writeFile(partial, bytes.subarray(0, 4))
  assert.deepEqual(await service.check(), { status: 'ready', version: '0.2.3' })
  assert.deepEqual(await readdir(cacheDirectory), ['NodeLoc-update.exe'])
})

test('uses the official version page for an older release without a usable update asset', async (t) => {
  const { service, requests, opened } = await fixture(t, {}, {
    release: { assets: [{ ...asset(windows), browser_download_url: 'https://example.net/update.exe' }] }
  })
  assert.deepEqual(await service.check(), { status: 'manual', version: '0.2.3' })
  await service.openDownload()
  assert.deepEqual(requests, [latest])
  assert.deepEqual(opened, [`${releases}/tag/v0.2.3`])
})

test('replaces an AppImage only after the sibling stage has been verified', async (t) => {
  const { replaceAppImage } = load('desktop-updates')
  const dir = await mkdtemp(join(tmpdir(), 'nodeloc-appimage-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const current = join(dir, 'NodeLoc.AppImage')
  const next = join(dir, 'package')
  await writeFile(current, 'current image', { mode: 0o755 })
  await writeFile(next, bytes, { mode: 0o600 })
  await assert.rejects(replaceAppImage(current, next, async (path) => {
    assert.notEqual(path, current)
    assert.deepEqual(await readFile(path), bytes)
    assert.equal(await readFile(current, 'utf8'), 'current image')
    throw new Error('fixture verification failure')
  }), /fixture verification failure/)
  assert.equal(await readFile(current, 'utf8'), 'current image')
  assert.deepEqual((await readdir(dir)).sort(), ['NodeLoc.AppImage', 'package'])
  const originalMode = (await stat(current)).mode & 0o777
  await replaceAppImage(current, next, async (path) => assert.deepEqual(await readFile(path), bytes))
  assert.deepEqual(await readFile(current), bytes)
  assert.equal((await stat(current)).mode & 0o777, originalMode)
  assert.deepEqual((await readdir(dir)).sort(), ['NodeLoc.AppImage', 'package'])
})
