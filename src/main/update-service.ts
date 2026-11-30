import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { UpdateState } from '@shared/bridge'

const RELEASES = 'https://github.com/nodeloc/nodeloc-desktop/releases'
const LATEST = 'https://api.github.com/repos/nodeloc/nodeloc-desktop/releases/latest'
const DOWNLOAD_ORIGINS = new Set(['https://release-assets.githubusercontent.com', 'https://objects.githubusercontent.com'])
const MAX_PACKAGE_SIZE = 1024 ** 3

interface UpdateOptions {
  version: string
  platform: NodeJS.Platform
  arch: string
  appImage?: boolean
  cacheDirectory: string
  openExternal: (url: string) => Promise<void>
  automaticInstall?: (path: string, verify: (path: string) => Promise<void>) => Promise<void>
  fetch?: typeof fetch
}

interface ReleaseAsset {
  name?: unknown
  state?: unknown
  browser_download_url?: unknown
  size?: unknown
  digest?: unknown
}

interface UpdatePackage {
  url: string
  size: number
  sha256: string
}

class VerificationError extends Error {}

function versionParts(version: string): number[] | null {
  return /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/.test(version)
    ? version.split('.').map(Number)
    : null
}

function compareVersions(first: number[], second: number[]): number {
  for (let i = 0; i < first.length; i++) {
    if (first[i] !== second[i]) return first[i] - second[i]
  }
  return 0
}

function releaseFile({ platform, arch, appImage }: UpdateOptions, version: string): string | null {
  if (platform === 'win32' && arch === 'x64') return `NodeLoc-Desktop-Setup-${version}.exe`
  if (platform === 'darwin' && (arch === 'arm64' || arch === 'x64')) return `NodeLoc-Desktop-${version}-macOS-${arch}.dmg`
  if (platform === 'linux' && arch === 'x64') {
    return appImage
      ? `NodeLoc-Desktop-${version}-linux-x86_64.AppImage`
      : `NodeLoc-Desktop-${version}-linux-amd64.deb`
  }
  return null
}

async function verifyPackage(path: string, expected: UpdatePackage): Promise<void> {
  const info = await lstat(path).catch(() => null)
  if (!info?.isFile() || info.size !== expected.size) throw new VerificationError()
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  if (hash.digest('hex') !== expected.sha256) throw new VerificationError()
}

export class UpdateService extends EventEmitter {
  private current: UpdateState = { status: 'idle' }
  private pendingCheck: Promise<UpdateState> | undefined
  private downloadUrl = RELEASES
  private verifiedPackage: UpdatePackage | undefined
  private readonly cachePath: string
  private readonly request: typeof fetch

  constructor(private readonly options: UpdateOptions) {
    super()
    this.request = options.fetch ?? fetch
    this.cachePath = join(options.cacheDirectory, options.appImage ? 'NodeLoc-update.AppImage' : 'NodeLoc-update.exe')
    if (!versionParts(options.version) || !releaseFile(options, options.version)) {
      this.current = { status: 'unavailable' }
    }
  }

  state(): UpdateState {
    return this.current
  }

  check(): Promise<UpdateState> {
    if (this.pendingCheck) return this.pendingCheck
    if (this.current.status === 'unavailable' || this.current.status === 'installing') return Promise.resolve(this.current)
    this.pendingCheck = Promise.resolve().then(() => this.checkLatest()).finally(() => {
      this.pendingCheck = undefined
    })
    return this.pendingCheck
  }

  async openDownload(): Promise<void> {
    await this.options.openExternal(this.downloadUrl)
  }

  async install(): Promise<UpdateState> {
    const { status, version } = this.current
    const update = this.verifiedPackage
    const install = this.options.automaticInstall
    if (status !== 'ready' || !update || !install) return this.current
    this.setState({ status: 'installing', version })
    try {
      const verify = (path: string) => verifyPackage(path, update)
      await verify(this.cachePath)
      await install(this.cachePath, verify)
    } catch (error) {
      this.verifiedPackage = undefined
      const failedVerification = error instanceof VerificationError
      if (failedVerification) await rm(this.cachePath, { force: true }).catch(() => {})
      return this.setState({ status: 'error', version, error: failedVerification ? 'verification' : 'installer' })
    }
    return this.current
  }

  private setState(state: UpdateState): UpdateState {
    this.current = state
    this.emit('state', state)
    return state
  }

  private async checkLatest(): Promise<UpdateState> {
    this.setState({ status: 'checking' })
    this.downloadUrl = RELEASES
    this.verifiedPackage = undefined
    if (this.options.automaticInstall) await rm(`${this.cachePath}.partial`, { force: true }).catch(() => {})
    let response: Response
    try {
      response = await this.request(LATEST, {
        redirect: 'manual',
        credentials: 'omit',
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NodeLoc-Desktop' },
        signal: AbortSignal.timeout(15_000)
      })
      if (!response.ok) {
        await response.body?.cancel()
        return this.setState({ status: 'error', error: 'network' })
      }
    } catch {
      return this.setState({ status: 'error', error: 'network' })
    }

    const release = await response.json().catch(() => null) as {
      tag_name?: unknown
      draft?: unknown
      prerelease?: unknown
      assets?: unknown
    } | null
    const tag = release?.tag_name
    const version = typeof tag === 'string' && tag.startsWith('v') ? tag.slice(1) : ''
    const remote = versionParts(version)
    const local = versionParts(this.options.version)
    if (!remote || !local || release?.draft !== false || release.prerelease !== false || !Array.isArray(release.assets)) {
      return this.setState({ status: 'error', error: 'invalidRelease' })
    }
    if (compareVersions(remote, local) <= 0) {
      if (this.options.automaticInstall) await rm(this.cachePath, { force: true }).catch(() => {})
      return this.setState({ status: 'upToDate' })
    }

    const name = releaseFile(this.options, version)
    const url = `${RELEASES}/download/v${version}/${name}`
    const asset = (release.assets as (ReleaseAsset | null)[]).find(file =>
      file?.name === name && file.state === 'uploaded' && file.browser_download_url === url
    )
    this.downloadUrl = asset ? url : `${RELEASES}/tag/v${version}`
    const size = asset?.size
    const digest = asset?.digest
    if (!this.options.automaticInstall || typeof size !== 'number' || !Number.isSafeInteger(size) ||
        size <= 0 || size > MAX_PACKAGE_SIZE || typeof digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(digest)) {
      return this.setState({ status: 'manual', version })
    }

    const update = { url, size, sha256: digest.slice('sha256:'.length) }
    try {
      const cached = await verifyPackage(this.cachePath, update).then(() => true, () => false)
      if (!cached) await this.download(update, version)
      this.verifiedPackage = update
      return this.setState({ status: 'ready', version })
    } catch (error) {
      return this.setState({ status: 'error', version, error: error instanceof VerificationError ? 'verification' : 'download' })
    }
  }

  private async downloadResponse(url: string): Promise<NonNullable<Response['body']>> {
    const signal = AbortSignal.timeout(60 * 60_000)
    for (let redirects = 0; redirects < 4; redirects++) {
      const response = await this.request(url, { redirect: 'manual', credentials: 'omit', signal })
      if (response.status === 200 && response.body) return response.body
      const location = response.headers.get('location')
      await response.body?.cancel()
      if (response.status < 300 || response.status >= 400 || !location) throw new Error('Update download failed')
      const target = new URL(location, url)
      if (!DOWNLOAD_ORIGINS.has(target.origin) || target.username || target.password) throw new VerificationError()
      url = target.href
    }
    throw new VerificationError()
  }

  private async download(update: UpdatePackage, version: string): Promise<void> {
    this.setState({ status: 'downloading', version, progress: 0 })
    await mkdir(this.options.cacheDirectory, { recursive: true, mode: 0o700 })
    const staging = `${this.cachePath}.partial`
    try {
      const file = await open(staging, 'wx', 0o600)
      const hash = createHash('sha256')
      let bytes = 0
      let progress = 0
      const onProgress = (progress: number) => this.setState({ status: 'downloading', version, progress })
      async function* verifiedChunks(body: NonNullable<Response['body']>) {
        for await (const chunk of body) {
          bytes += chunk.byteLength
          if (bytes > update.size) throw new VerificationError()
          hash.update(chunk)
          const next = Math.floor(bytes * 100 / update.size)
          if (next !== progress) {
            progress = next
            onProgress(progress)
          }
          yield chunk
        }
      }
      try {
        await file.writeFile(verifiedChunks(await this.downloadResponse(update.url)))
      } finally {
        await file.close()
      }
      if (bytes !== update.size || hash.digest('hex') !== update.sha256) throw new VerificationError()
      await rename(staging, this.cachePath)
    } finally {
      await rm(staging, { force: true }).catch(() => {})
    }
  }
}
