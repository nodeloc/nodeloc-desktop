const { mkdtempSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')
const suite = process.argv[2] ?? 'topic-reader'
if (!['topic-reader', 'checkin', 'reactions', 'feed-compact', 'composer-v1', 'desk-panels', 'desk-reader', 'appearance', 'menu-parity', 'review-queue', 'chat-navigation', 'post-references', 'updates'].includes(suite)) throw new Error('Unknown UI test suite')

if (!process.versions.electron) {
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const child = spawnSync(require('electron'), [__filename, suite], { stdio: 'inherit', env, windowsHide: true })
  process.exit(child.status ?? 1)
}

const { app, BrowserWindow } = require('electron')
const { build } = require('esbuild')
const temp = mkdtempSync(join(tmpdir(), 'nodeloc-reader-test-'))
app.disableHardwareAcceleration()
app.setPath('userData', join(temp, 'profile'))
const timeout = setTimeout(() => { console.error('Reader tests timed out'); app.exit(1) }, 30000)
app.whenReady().then(async () => {
  let window
  try {
    const renderedStyles = ['topic-reader', 'desk-reader', 'feed-compact', 'appearance', 'menu-parity', 'review-queue', 'chat-navigation', 'post-references', 'updates'].includes(suite)
    const bundle = await build({
      entryPoints: [resolve(`tests/${suite}.browser.tsx`)],
      bundle: true, write: false, format: 'iife', globalName: 'ReaderTests', platform: 'browser',
      tsconfig: resolve('tsconfig.web.json'), loader: renderedStyles ? { '.svg': 'dataurl', '.css': 'css', '.module.css': 'local-css', '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl' } : { '.svg': 'dataurl', '.css': 'empty', '.module.css': 'empty' },
      ...(renderedStyles ? { outfile: join(temp, 'app.js') } : {}),
      define: { 'process.env.NODE_ENV': '"test"' }, logLevel: 'error'
    })
    const styles = renderedStyles ? bundle.outputFiles.find(file => file.path.endsWith('.css'))?.text : ''
    writeFileSync(join(temp, 'index.html'), '<!doctype html><html><head><style>' + (styles || '') + '</style></head><body></body></html>')
    window = new BrowserWindow({ show: false, width: renderedStyles ? 1440 : 800, height: renderedStyles ? 900 : 600, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } })
    window.webContents.session.webRequest.onBeforeRequest((request, callback) => {
      callback({ cancel: /^https?:/.test(request.url) })
    })
    await window.loadFile(join(temp, 'index.html'))
    if (suite === 'appearance') {
      // A hidden window sets activeElement but does not match :focus until Chromium considers it active.
      window.webContents.debugger.attach('1.3')
      await window.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
    }
    const passed = await window.webContents.executeJavaScript(`${bundle.outputFiles[0].text}\nReaderTests.runTests()`)
    console.log(`Passed ${passed.length} ${suite} checks in Electron with mocked API responses:\n${passed.join('\n')}`)
    window.destroy()
    clearTimeout(timeout)
    app.quit()
  } catch (error) {
    console.error(error)
    window?.destroy()
    clearTimeout(timeout)
    app.exit(1)
  }
})
