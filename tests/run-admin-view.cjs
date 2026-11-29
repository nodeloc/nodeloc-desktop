const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')

if (!process.versions.electron) {
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const child = spawnSync(require('electron'), [__filename], { env, stdio: 'inherit', windowsHide: true, timeout: 45_000 })
  if (child.error) throw child.error
  process.exit(child.status ?? 1)
}

const { app, BrowserWindow, WebContentsView, session } = require('electron')
const { build } = require('esbuild')
const temp = mkdtempSync(join(tmpdir(), 'nodeloc-admin-view-'))
app.disableHardwareAcceleration()
app.setPath('userData', join(temp, 'profile'))

async function until(description, check) {
  const deadline = Date.now() + 5000
  do {
    if (await check()) return
    await delay(20)
  } while (Date.now() < deadline)
  throw new Error('Timed out waiting for ' + description)
}

async function run() {
  const outfile = join(temp, 'admin-view.cjs')
  const preload = join(temp, 'preload.cjs')
  await build({
    entryPoints: [resolve('src/preload/index.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: preload, tsconfig: resolve('tsconfig.node.json')
  })
  await build({
    stdin: {
      contents: [
        "export { InAppBrowser } from './src/main/browser-window'",
        "export { nativeReviewRoute } from './src/shared/review-route'",
        "export { SITE_ORIGIN, SESSION_PARTITION } from './src/shared/site'"
      ].join('\n'),
      resolveDir: resolve(__dirname, '..')
    },
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile, tsconfig: resolve('tsconfig.node.json')
  })
  const { InAppBrowser, nativeReviewRoute, SITE_ORIGIN, SESSION_PARTITION } = require(outfile)
  const requested = []
  const html = '<!doctype html><title>Admin fixture</title><a id="queue" href="/admin/review?item=22">审核队列</a>' +
    '<a id="new-tab" target="_blank" href="/review?item=23">审核通知</a>' +
    '<a id="leave" href="https://example.invalid/admin">External</a>'
  const permissionsPage = '<!doctype html><title>用户组与权限 - NodeLoc</title>' +
    '<a id="profile" href="/u/James">James</a>' +
    '<a id="faq" target="_blank" href="/faq?lang=zh#group">FAQ</a>'
  const site = session.fromPartition(SESSION_PARTITION)
  let slowPage
  site.protocol.handle('https', async (request) => {
    requested.push(request.url)
    if (request.method !== 'GET') return new Response(null, { status: 405 })
    const url = new URL(request.url)
    if (url.origin === SITE_ORIGIN && (url.pathname === '/permissions' || url.pathname === '/faq')) {
      return new Response(permissionsPage, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    }
    if (request.url === SITE_ORIGIN + '/admin/users' && slowPage) {
      slowPage.started.resolve()
      await slowPage.resume.promise
    } else if (request.url !== SITE_ORIGIN + '/admin') {
      return new Response(null, { status: 404 })
    }
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
  })
  site.protocol.handle('http', () => new Response(null, { status: 403 }))

  let created = 0
  app.on('browser-window-created', () => { created++ })
  const owner = new BrowserWindow({ show: false, webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true, preload } })
  await owner.loadURL('data:text/html,<main>Desktop shell</main>')
  const initialChildren = owner.contentView.children.length
  const routes = []
  let syncSession = async () => {}
  const browser = new InAppBrowser({
    origin: SITE_ORIGIN,
    appIcon: resolve('resources/icon.png'),
    ensureSiteSession: () => syncSession(),
    openSiteLink(url) {
      const route = nativeReviewRoute(url)
      if (!route) return false
      routes.push(route)
      return true
    }
  })

  const viewId = 'admin-test'
  const options = { viewId, url: SITE_ORIGIN + '/admin', bounds: { x: 10, y: 24, width: 600, height: 360 }, visible: true }
  const original = new Set(owner.contentView.children)
  let sameAccount = true
  assert.equal(await browser.mountAdminView(owner, options, () => sameAccount), true)
  const view = owner.contentView.children.find(child => !original.has(child))
  assert.ok(view instanceof WebContentsView, 'The staff page must be a child WebContentsView of the desktop window')
  assert.deepEqual(view.getBounds(), options.bounds)
  await until('the local staff page to load', async () => view.webContents.getURL() === options.url &&
    await view.webContents.executeJavaScript("!!document.querySelector('#queue')"))
  for (const [id, expected] of [['queue', '/review?item=22'], ['new-tab', '/review?item=23']]) {
    await view.webContents.executeJavaScript(`document.getElementById('${id}').click()`, true)
    await until('native navigation to ' + expected, () => routes.includes(expected))
    assert.equal(view.webContents.getURL(), options.url)
    assert.equal(created, 1, 'A review link must not create another BrowserWindow')
    assert.deepEqual(BrowserWindow.getAllWindows(), [owner])
  }
  assert.deepEqual(routes, ['/review?item=22', '/review?item=23'])
  assert.ok(!requested.some(url => nativeReviewRoute(url)), 'A queue click must not load the website queue')
  console.log('Passed embedded admin mount, ordinary and target=_blank queue clicks, and single-window navigation')

  async function checkBlockedClick(id) {
    // The observer runs after the production navigation guard on the real WebContents.
    const blocked = new Promise(resolve => view.webContents.once('will-navigate', event => resolve(event.defaultPrevented)))
    await view.webContents.executeJavaScript(`document.getElementById('${id}').click()`, true)
    assert.equal(await blocked, true, id)
    assert.equal(view.webContents.getURL(), options.url)
  }
  await checkBlockedClick('leave')
  assert.ok(!requested.includes('https://example.invalid/admin'))
  sameAccount = false
  await checkBlockedClick('queue')
  assert.deepEqual(routes, ['/review?item=22', '/review?item=23'])
  console.log('Passed blocking a foreign navigation and a stale account link in the mounted view')

  const contents = view.webContents
  browser.unmountAppView(owner, viewId)
  await until('the removed administrator view to close', () => contents.isDestroyed())
  assert.equal(owner.contentView.children.length, initialChildren)
  const requestCount = requested.filter(url => url === options.url).length
  const started = Promise.withResolvers()
  const resume = Promise.withResolvers()
  sameAccount = true
  syncSession = () => { started.resolve(); return resume.promise }
  const pending = browser.mountAdminView(owner, options, () => sameAccount)
  await started.promise
  sameAccount = false
  resume.resolve()
  assert.equal(await pending, false, 'An account change during session synchronization must cancel the mount')
  assert.equal(owner.contentView.children.length, initialChildren)
  assert.equal(requested.filter(url => url === options.url).length, requestCount)
  console.log('Passed view disposal and cancellation after switching accounts during session synchronization')

  syncSession = async () => {}
  sameAccount = true
  slowPage = { started: Promise.withResolvers(), resume: Promise.withResolvers() }
  const loading = browser.mountAdminView(owner, { ...options, url: SITE_ORIGIN + '/admin/users' }, () => sameAccount)
  await slowPage.started.promise
  sameAccount = false
  slowPage.resume.resolve()
  assert.equal(await loading, false, 'An account change while loading the remote page must cancel the mount')
  assert.equal(owner.contentView.children.length, initialChildren)
  console.log('Passed cancellation after switching accounts during initial page load')

  sameAccount = true
  assert.equal(await browser.mountAdminView(owner, options, () => sameAccount), true)
  const active = owner.contentView.children.find(child => !original.has(child)).webContents
  browser.closeInactiveAccountViews()
  assert.equal(active.isDestroyed(), false)
  sameAccount = false
  browser.closeInactiveAccountViews()
  await until('the previous account’s staff page to close', () => active.isDestroyed())
  assert.equal(owner.contentView.children.length, initialChildren)
  console.log('Passed disposal of an already-loaded staff page on account change')

  for (const url of ['https://example.invalid/admin', SITE_ORIGIN + '/settings', SITE_ORIGIN + '/administrator']) {
    assert.equal(await browser.mountAdminView(owner, { ...options, url }, () => true), false, url)
    assert.equal(owner.contentView.children.length, initialChildren)
    assert.ok(!requested.includes(url), 'An invalid staff URL reached the network handler')
  }
  assert.equal(created, 1)
  console.log('Passed rejection of foreign origins and non-admin pages')

  const siteOptions = { ...options, viewId: 'site-permissions', url: SITE_ORIGIN + '/permissions' }
  sameAccount = true
  await owner.webContents.executeJavaScript(`
    window.profileTargets = []
    window.siteLocations = []
    window.nodeloc.events.onDeepLink(url => window.profileTargets.push(url))
    window.nodeloc.events.onSiteLocation((viewId, path) => window.siteLocations.push([viewId, path]))
    void 0
  `)
  assert.equal(await browser.mountSiteView(owner, siteOptions, () => sameAccount), true)
  const page = owner.contentView.children.find(child => !original.has(child))
  assert.ok(page instanceof WebContentsView)
  assert.deepEqual(page.getBounds(), siteOptions.bounds)
  assert.equal(page.webContents.session, site)
  assert.equal(await page.webContents.executeJavaScript('document.title'), '用户组与权限 - NodeLoc')
  await page.webContents.executeJavaScript("document.getElementById('profile').click()", true)
  await until('the native profile to be sent to the same desktop window', () =>
    owner.webContents.executeJavaScript(`window.profileTargets.includes('${SITE_ORIGIN}/u/James')`))
  assert.equal(page.webContents.getURL(), siteOptions.url)
  assert.ok(!requested.includes(SITE_ORIGIN + '/u/James'))
  await page.webContents.executeJavaScript("document.getElementById('faq').click()", true)
  await until('the linked FAQ to replace the permissions page', () => page.webContents.getURL() === SITE_ORIGIN + '/faq?lang=zh#group')
  await until('the owner to receive the updated site path', () =>
    owner.webContents.executeJavaScript("window.siteLocations.some(([id, path]) => id === 'site-permissions' && path === '/faq?lang=zh#group')"))
  assert.equal(created, 1)
  assert.deepEqual(owner.contentView.children, [...original, page])
  assert.deepEqual(BrowserWindow.getAllWindows(), [owner])
  console.log('Passed embedded permissions in the session of the desktop window, native profile handoff and target=_blank web navigation')
  const siteContents = page.webContents
  sameAccount = false
  browser.closeInactiveAccountViews()
  await until('the previous account’s site content to close', () => siteContents.isDestroyed())
  assert.equal(owner.contentView.children.length, initialChildren)
  for (const url of ['https://example.invalid/permissions', SITE_ORIGIN + '/admin']) {
    assert.equal(await browser.mountSiteView(owner, { ...siteOptions, url }, () => true), false, url)
  }
  assert.ok(!requested.includes('https://example.invalid/permissions'))
  console.log('Passed disposal on account changes and site page mount restrictions')
  owner.destroy()
}

const timeout = setTimeout(() => { console.error('Administrator view tests timed out'); app.exit(1) }, 30_000)
app.whenReady().then(run).then(() => { clearTimeout(timeout); app.quit() }).catch(error => {
  console.error(error)
  app.exit(1)
})
