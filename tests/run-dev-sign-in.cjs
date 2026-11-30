const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { once } = require('node:events')
const { mkdtempSync } = require('node:fs')
const { createServer } = require('node:http')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')

if (!process.versions.electron) {
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const child = spawnSync(require('electron'), [__filename], { env, stdio: 'inherit', windowsHide: true })
  process.exit(child.status ?? 1)
}

const { app, BrowserWindow, session } = require('electron')
const { build } = require('esbuild')
const temp = mkdtempSync(join(tmpdir(), 'nodeloc-dev-sign-in-'))
app.setPath('userData', join(temp, 'profile'))
app.disableHardwareAcceleration()
app.on('window-all-closed', () => {})

async function until(read, message) {
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const result = await read()
    if (result) return result
    await delay(20)
  }
  throw new Error(message)
}

async function run() {
  const output = join(temp, 'dev-sign-in.cjs')
  await build({
    entryPoints: [resolve('src/main/auth/development-sign-in-window.ts')],
    outfile: output, bundle: true, external: ['electron'], platform: 'node', format: 'cjs',
    tsconfig: resolve('tsconfig.node.json')
  })
  const { DevelopmentSignInWindow } = require(output)
  const success = 'nodeloc://auth?code=fixture'
  const cancel = 'nodeloc://auth?error=cancelled'
  const direct = 'nodeloc://auth?code=direct-fixture'
  const probes = new Map()
  function redirectLocally(response, target) {
    // Especially on initial navigation, do not emit a custom Location unless the actual
    // development window has already installed its in-process protocol handler.
    const windows = BrowserWindow.getAllWindows()
    if (windows.length !== 1 || !windows[0].webContents.session.protocol.isProtocolHandled('nodeloc')) {
      response.writeHead(500).end()
      return
    }
    response.writeHead(303, { Location: target }).end()
  }
  function fixture(request, response) {
    const pathname = new URL(request.url, 'http://localhost').pathname
    probes.set(pathname, (probes.get(pathname) ?? 0) + 1)
    if (pathname === '/app-login') {
      redirectLocally(response, success)
    } else if (pathname === '/initial-login') {
      response.writeHead(302, { Location: '/app-login-immediate' }).end()
    } else if (pathname === '/app-login-immediate') {
      redirectLocally(response, direct)
    } else if (pathname === '/subframe' || pathname === '/other-origin') {
      redirectLocally(response, 'nodeloc://auth?code=ignored-fixture')
    } else if (pathname === '/login') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      response.end('<form method="post" action="/app-login"><button id="approve">Continue</button></form>' +
        '<a id="unrelated" href="nodeloc://settings">Settings</a>' +
        '<a id="popup" target="_blank" href="' + cancel + '">Open another window</a>' +
        '<a id="cancel" href="' + cancel + '">Cancel</a>')
    } else {
      response.writeHead(404).end()
    }
  }
  const server = createServer(fixture)
  const otherServer = createServer(fixture)
  await Promise.all([server, otherServer].map(async s => {
    s.listen(0, '127.0.0.1')
    await once(s, 'listening')
  }))
  const origin = 'http://127.0.0.1:' + server.address().port
  const otherOrigin = 'http://127.0.0.1:' + otherServer.address().port
  const start = origin + '/login?app=desktop&redirect_uri=nodeloc%3A%2F%2Fauth&code_challenge=' + 'a'.repeat(43)
  const callbacks = []
  const errors = []
  let closedByUser = 0
  const login = new DevelopmentSignInWindow({
    origin,
    onCallback: url => { callbacks.push(url) },
    onCancel: () => { closedByUser++ },
    onError: error => { errors.push(error) }
  })
  async function openLogin() {
    await login.open(start)
    const win = await until(() => BrowserWindow.getAllWindows().find(w =>
      w.webContents.getURL() === start && !w.webContents.isLoadingMainFrame()), 'Development sign-in page did not load')
    // Never trigger a custom URL in an unhandled session: the developer may have the official app installed.
    assert.ok(await win.webContents.session.protocol.isProtocolHandled('nodeloc'), 'The login session must handle callbacks locally')
    assert.notEqual(win.webContents.session, session.defaultSession)
    assert.equal(win.webContents.session.isPersistent(), false, 'The login browser should use an in-memory profile')
    assert.equal(await win.webContents.executeJavaScript(
      'typeof window.nodeloc === "undefined" && typeof require === "undefined" && !!document.querySelector("#approve")'), true)
    return win
  }
  async function click(win, id) {
    // Schedule the click so a handler can destroy its own window after the script returns.
    await win.webContents.executeJavaScript('void setTimeout(() => document.getElementById("' + id + '").click(), 0)')
  }
  try {
    const first = await openLogin()
    await login.open(start)
    assert.deepEqual(BrowserWindow.getAllWindows().map(win => win.id), [first.id], 'Reopen should reuse the pending window')
    await click(first, 'approve')
    await until(() => callbacks.length === 1, 'HTTP 303 did not return to the development client')
    assert.equal(callbacks[0], success)
    login.close()
    const second = await openLogin()
    await second.webContents.executeJavaScript(
      'const frame = document.createElement("iframe"); frame.src = "/subframe"; document.body.appendChild(frame)')
    await until(() => probes.has('/subframe') && !second.webContents.isLoading(), 'Subframe navigation did not finish')
    assert.deepEqual(callbacks, [success], 'An iframe redirect must not complete login')
    // Model the provider leg directly: the dev window may be displaying an HTTPS
    // provider in a real login. Here the non-site server is exclusively loopback.
    await second.webContents.loadURL(otherOrigin + '/other-origin').catch(() => {})
    assert.ok(probes.has('/other-origin'))
    assert.deepEqual(callbacks, [success], 'A non-site server must not complete login')
    await second.webContents.loadURL(start)
    await second.webContents.executeJavaScript(
      'document.getElementById("unrelated").click(); document.getElementById("popup").click()')
    await click(second, 'cancel')
    await until(() => callbacks.length === 2, 'Cancel link did not return to the development client')
    assert.equal(callbacks[1], cancel)
    assert.equal(BrowserWindow.getAllWindows().length, 0, 'A new-window callback must not open a separate browser')
    login.close()
    await login.open(origin + '/initial-login')
    await until(() => callbacks.length === 3, 'Callback before the first page commit was lost')
    assert.equal(callbacks[2], direct)
    assert.equal(closedByUser, 0, 'Finishing a callback must not cancel its flow')
    const third = await openLogin()
    third.close()
    await until(() => closedByUser === 1, 'Closing the sign-in window did not cancel the pending flow')
    login.close()
    assert.equal(closedByUser, 1, 'Programmatic teardown must not cancel another flow')
    assert.deepEqual(callbacks, [success, cancel, direct], 'Each navigation should dispatch one callback')
    assert.deepEqual(errors, [])
    console.log('Passed Electron development sign-in checks for isolated sessions, reopen, first-load and post-login redirects, subframe and origin checks, cancel links and window close.')
  } finally {
    login.close()
    for (const s of [server, otherServer]) {
      s.closeAllConnections()
      s.close()
    }
  }
}

setTimeout(() => {
  console.error('Development sign-in checks timed out')
  app.exit(1)
}, 30000).unref()

app.whenReady().then(run).then(() => app.exit(0), error => {
  console.error(error)
  app.exit(1)
})
