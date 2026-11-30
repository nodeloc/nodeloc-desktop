import { app, shell } from 'electron'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { accessSync, constants, lstatSync, realpathSync } from 'node:fs'
import { copyFile, lstat, open, rename, rm } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { isPackagedBuild } from './environment'
import { UpdateService } from './update-service'

function installedWindowsDirectory(): string | undefined {
  if (basename(process.execPath).toLowerCase() !== 'nodeloc.exe') return
  const directory = dirname(process.execPath)
  try {
    if (!lstatSync(join(directory, 'Uninstaller.exe')).isFile()) return
    accessSync(directory, constants.W_OK)
    accessSync(dirname(directory), constants.W_OK)
    return directory
  } catch {
    return undefined
  }
}

function writableAppImage(path: string | undefined): string | undefined {
  if (!path || !isAbsolute(path)) return
  try {
    const image = realpathSync(path)
    if (!lstatSync(image).isFile()) return
    accessSync(image, constants.R_OK | constants.X_OK)
    accessSync(dirname(image), constants.W_OK | constants.X_OK)
    return image
  } catch {
    return undefined
  }
}

export async function replaceAppImage(
  path: string,
  update: string,
  verify: (path: string) => Promise<void>
): Promise<void> {
  const original = await lstat(path)
  if (!original.isFile()) throw new Error('AppImage path changed')
  // Create the sibling on the same filesystem so rename can replace the running image atomically.
  const staging = join(dirname(path), `.nodeloc-update-${randomUUID()}`)
  try {
    await copyFile(update, staging, constants.COPYFILE_EXCL)
    await verify(staging)
    const stagedFile = await open(staging, 'r+')
    try {
      await stagedFile.chmod(original.mode & 0o777)
      await stagedFile.sync()
    } finally {
      await stagedFile.close()
    }
    await rename(staging, path)
  } finally {
    await rm(staging, { force: true }).catch(() => {})
  }
}

export function createDesktopUpdates(): UpdateService {
  const appImage = process.platform === 'linux' && isPackagedBuild ? process.env.APPIMAGE : undefined
  const imagePath = writableAppImage(appImage)
  const installDirectory = process.platform === 'win32' && isPackagedBuild ? installedWindowsDirectory() : undefined
  return new UpdateService({
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    appImage: Boolean(appImage),
    cacheDirectory: join(app.getPath('userData'), 'updates'),
    openExternal: (url) => shell.openExternal(url),
    automaticInstall: installDirectory ? async (path) => {
      const child = spawn(path, ['--update', `--install-path=${installDirectory}`], {
        cwd: dirname(path), detached: true, stdio: 'ignore'
      })
      await once(child, 'spawn')
      child.unref()
      app.quit()
    } : imagePath ? async (path, verify) => {
      await replaceAppImage(imagePath, path, verify)
      // Keep explicitly supplied launch switches, including --no-sandbox on hosts that need it.
      const args = process.argv.slice(1).filter(arg => arg.startsWith('--'))
      app.relaunch({ execPath: imagePath, args })
      app.quit()
    } : undefined
  })
}
