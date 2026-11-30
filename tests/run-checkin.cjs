const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { mkdtempSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { build } = require('esbuild')

async function checkProtocolOwnership() {
  const bundle = await build({
    entryPoints: ['src/main/deep-link.ts'], bundle: true, platform: 'node', format: 'cjs',
    external: ['electron'], write: false, tsconfig: resolve('tsconfig.node.json')
  })
  for (const mode of ['development', 'production']) {
    for (const defaultApp of [true, false]) {
      const registrations = []
      const sandbox = {
        module: { exports: {} },
        process: { defaultApp, env: { NODE_ENV_ELECTRON_VITE: mode } },
        require: name => {
          assert.equal(name, 'electron')
          return { app: { setAsDefaultProtocolClient: scheme => registrations.push(scheme) } }
        }
      }
      require('node:vm').runInNewContext(bundle.outputFiles[0].text, sandbox)
      sandbox.module.exports.registerProtocolClient()
      assert.deepEqual(registrations, mode === 'production' && !defaultApp ? ['nodeloc'] : [])
    }
  }
}

async function run() {
  await checkProtocolOwnership()
  const output = join(mkdtempSync(join(tmpdir(), 'nodeloc-session-test-')), 'client.cjs')
  await build({
    stdin: { contents: "export * from './src/main/api/client'; export * from './src/main/auth/auth-service'", resolveDir: process.cwd() },
    outfile: output, bundle: true, platform: 'node', format: 'cjs', tsconfig: resolve('tsconfig.node.json'),
    plugins: [{ name: 'mock-native', setup(builder) {
      builder.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'mock' }))
      builder.onResolve({ filter: /\/native-fetch$/ }, () => ({ path: 'native-fetch', namespace: 'mock' }))
      builder.onLoad({ filter: /^electron$/, namespace: 'mock' }, () => ({ contents: `
        export const app = { getVersion: () => 'test' }
        export const session = { fromPartition: () => globalThis.webSession }
        export const shell = { openExternal: async url => { globalThis.loginUrl = new URL(url) } }
      ` }))
      builder.onLoad({ filter: /^native-fetch$/, namespace: 'mock' }, () => ({
        contents: 'export const nativeSiteFetch = (...args) => globalThis.mockFetch(...args)'
      }))
    } }]
  })
  const { NodeLocClient, AuthService, isAuthCallback } = require(output)
  const origin = 'https://www.nodeloc.com'
  let cookie
  globalThis.webSession = {
    cookies: { set: async c => { cookie = c }, remove: async () => { cookie = undefined } },
    clearStorageData: async () => { cookie = undefined }
  }
  let saved = null
  const store = { load: () => saved, save: c => { saved = c }, clear: () => { saved = null } }
  let expired = 0
  let credentials
  const client = new NodeLocClient({
    origin,
    scheduler: { schedule: (_priority, task) => task(), backOff() {} },
    getCredentials: () => credentials,
    onLoggedOut: () => { expired++ }
  })
  const auth = new AuthService(store, origin, 'test', () => client)

  assert.throws(() => auth.start('https://example.com'), /Invalid sign-in provider/)
  assert.equal(auth.start().status, 'pending')
  assert.equal(loginUrl.origin + loginUrl.pathname, origin + '/login')
  assert.equal(loginUrl.searchParams.get('redirect_uri'), 'nodeloc://auth')
  assert.equal(isAuthCallback('nodeloc://auth.example/?code=abc'), false)
  assert.equal((await auth.handleCallback('nodeloc://auth?token=secret')).reason, 'invalidCallback')
  for (const provider of ['github', 'google', 'telegram']) {
    const previousChallenge = loginUrl.searchParams.get('code_challenge')
    auth.start(provider)
    assert.equal(loginUrl.origin, origin)
    assert.equal(loginUrl.pathname, '/auth/' + provider)
    assert.equal(loginUrl.searchParams.get('redirect_uri'), 'nodeloc://auth')
    assert.notEqual(loginUrl.searchParams.get('code_challenge'), previousChallenge)
    const providerUrl = loginUrl.href
    auth.reopenBrowser()
    assert.equal(loginUrl.href, providerUrl)
  }
  let exchanges = 0
  globalThis.mockFetch = async (url, request) => {
    assert.equal(url.pathname, '/api/v1/auth/app/exchange')
    assert.equal(request.method, 'POST')
    const { code, code_verifier } = JSON.parse(request.body)
    assert.equal(code, 'one-time')
    assert.equal(createHash('sha256').update(code_verifier).digest('base64url'), loginUrl.searchParams.get('code_challenge'))
    exchanges++
    return Response.json({ token: 'new-session', user: { username: 'alice' } })
  }
  const callback = 'nodeloc://auth?code=one-time'
  const completions = await Promise.all([auth.handleCallback(callback), auth.handleCallback(callback)])
  assert.deepEqual(completions[0], { ok: true, state: { status: 'signedIn', username: 'alice' } })
  assert.deepEqual(completions[1], completions[0])
  assert.equal(exchanges, 1)
  await auth.syncWebSession()
  assert.equal(cookie.value, 'new-session')
  assert.equal(cookie.name, 'nl_session')
  assert.equal(cookie.url, origin)
  assert.equal(cookie.domain, undefined)
  assert.equal(cookie.secure && cookie.httpOnly, true)
  auth.markExpired('older-session')
  assert.equal(auth.state().status, 'signedIn')

  credentials = auth.getCredentials()
  for (const [path, method] of [['/api/v1/auth/providers', 'GET'], ['/api/v1/auth/password-reset', 'POST']]) {
    globalThis.mockFetch = async (url, req) => { assert.equal(url.pathname, path); assert.equal(req.method, method); return Response.json({}) }
    assert.equal((await client.request({ path, method })).ok, true)
    assert.equal((await client.request({ path, method: 'PUT' })).error.kind, 'invalidRequest')
  }
  const checkin = { method: 'POST', path: '/api/v1/checkin', priority: 'user' }
  let writes = 0
  let outcome = Response.json({ points: 5, balance: 40, day: '2026-11-29' })
  globalThis.mockFetch = async (url, request) => {
    writes++
    assert.equal(url.pathname, checkin.path)
    assert.equal(request.method, 'POST')
    assert.equal(request.headers.Authorization, 'Bearer new-session')
    assert.equal(request.headers.Cookie, undefined)
    assert.equal(request.body, undefined)
    return outcome
  }
  assert.deepEqual((await client.request(checkin)).data, { points: 5, balance: 40, day: '2026-11-29' })
  outcome = Response.json({ error: { code: 'already_checked_in', message: 'done' } }, { status: 409 })
  const duplicate = await client.request(checkin)
  assert.equal(duplicate.error.kind, 'conflict')
  assert.equal(duplicate.error.errorType, 'already_checked_in')
  assert.equal(writes, 2)
  assert.equal(expired, 0)

  for (const path of ['/api/v1/auth/app/exchange', '/checkin', '//example.com/api/v1/checkin']) {
    assert.equal((await client.request({ path })).error.kind, 'invalidRequest')
  }
  assert.equal(writes, 2)
  for (const video of [false, true]) {
    const name = video ? 'clip.mp4' : 'notes.txt'
    const sha1 = 'a'.repeat(40)
    let uploaded = false
    globalThis.mockFetch = async (url, request) => {
      assert.equal(url.pathname, video ? '/api/v1/videos' : '/api/v1/uploads')
      assert.equal(request.method, 'POST')
      assert.equal(request.headers.Authorization, 'Bearer new-session')
      const form = await new Response(request.body, { headers: request.headers }).formData()
      assert.equal(form.get('kind'), video ? null : 'attachment')
      assert.equal(form.get('file').name, name)
      assert.equal(await form.get('file').text(), 'upload bytes')
      uploaded = true
      return Response.json(video ? { video: { sha1, status: 'pending' } } :
        { upload: { id: 4, url: '/uploads/files/ab/test.txt', filename: name, size: 12, image: false } }, { status: 201 })
    }
    const result = await client.upload({ fileName: name, mimeType: video ? 'video/mp4' : 'text/plain',
      uploadType: 'composer', data: new TextEncoder().encode('upload bytes').buffer })
    assert.equal(uploaded, true)
    assert.equal(result.ok, true)
    assert.equal(video ? result.data.videoSha1 : result.data.original_filename, video ? sha1 : name)
  }
  globalThis.mockFetch = async (url, request) => {
    assert.equal(url.pathname, '/api/v1/auth/logout')
    assert.equal(request.headers.Authorization, 'Bearer new-session')
    return new Response(null, { status: 204 })
  }
  assert.equal((await auth.signOut()).status, 'signedOut')
  assert.equal(cookie, undefined)
  assert.equal(saved, null)
  auth.start()
  assert.equal((await auth.handleCallback('nodeloc://auth?error=cancelled')).state.status, 'signedOut')
  console.log('Passed PKCE sign-in, session isolation, logout, Bearer check-in, duplicate check-in, multipart attachment and video upload checks.')
}
run().catch(error => { console.error(error); process.exitCode = 1 })
