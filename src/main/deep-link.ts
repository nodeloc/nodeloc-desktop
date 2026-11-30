import { app } from 'electron'
import { APP_PROTOCOL } from '@shared/site'
import { isDevelopment } from './environment'

/** Windows and Linux pass protocol launches as a plain argv entry. */
export function findDeepLink(argv: readonly string[]): string | undefined {
  const prefix = `${APP_PROTOCOL}://`
  return argv.find((arg) => arg.toLowerCase().startsWith(prefix))
}

/** The installed client owns site links, even when a branded development executable is running. */
export function registerProtocolClient(): void {
  if (isDevelopment || process.defaultApp) return
  app.setAsDefaultProtocolClient(APP_PROTOCOL)
}
