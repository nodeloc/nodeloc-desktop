const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

if (!process.versions.electron) {
  const { spawnSync } = require('node:child_process')
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const result = spawnSync(require('electron'), [__filename], { env, stdio: 'inherit', windowsHide: true })
  if (result.error) throw result.error
  process.exit(result.status ?? 1)
}

const { app, BrowserWindow, nativeImage } = require('electron')
const root = join(__dirname, '..')
const assets = join(root, 'src', 'renderer', 'src', 'assets')
const resources = join(root, 'resources')
const iconSizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]

async function rasterize(window, filename) {
  const svg = readFileSync(join(assets, filename)).toString('base64')
  const png = await window.webContents.executeJavaScript(`(async () => {
    const image = new Image()
    image.src = 'data:image/svg+xml;base64,${svg}'
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1024
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL()
  })()`)
  return nativeImage.createFromDataURL(png)
}

function makeWindowsIcon(full, small) {
  const directory = Buffer.alloc(6 + iconSizes.length * 16)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(iconSizes.length, 4)
  let offset = directory.length
  const frames = iconSizes.map((size, index) => {
    const source = size <= 29 ? small : full
    const png = source.resize({ width: size, height: size, quality: 'best' }).toPNG()
    const entry = 6 + 16 * index
    // In the ICO directory, a zero width or height denotes 256 pixels.
    directory[entry] = directory[entry + 1] = size % 256
    directory.writeUInt16LE(1, entry + 4)
    directory.writeUInt16LE(32, entry + 6)
    directory.writeUInt32LE(png.length, entry + 8)
    directory.writeUInt32LE(offset, entry + 12)
    offset += png.length
    return png
  })
  return Buffer.concat([directory, ...frames])
}

app.disableHardwareAcceleration()
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, webPreferences: { partition: 'generate-icons', sandbox: true } })
  await window.loadURL('about:blank')
  const full = await rasterize(window, 'app-icon.svg')
  const small = await rasterize(window, 'app-icon-small.svg')
  const windowsIcon = makeWindowsIcon(full, small)
  writeFileSync(join(resources, 'icon.png'), full.toPNG())
  writeFileSync(join(resources, 'icon.ico'), windowsIcon)
  for (const project of ['Installer', 'Uninstaller']) {
    writeFileSync(join(root, 'invox', project, 'Res', 'logo.ico'), windowsIcon)
  }
  writeFileSync(join(resources, 'tray.png'), small.resize({ width: 32, quality: 'best' }).toPNG())
  writeFileSync(join(assets, 'app-icon.png'), small.resize({ width: 64, quality: 'best' }).toPNG())
  window.destroy()
  app.quit()
}).catch(error => {
  console.error(error)
  app.exit(1)
})
