import { app, safeStorage } from 'electron'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface StoredCredentials {
  token: string
  username: string
}

/** Only the main process reads the OS-encrypted native session. */
export class CredentialStore {
  private readonly keyFile = join(app.getPath('userData'), 'credentials.bin')
  private memoryOnly: StoredCredentials | null = null

  load(): StoredCredentials | null {
    if (!safeStorage.isEncryptionAvailable()) return this.memoryOnly
    try {
      const parsed = JSON.parse(safeStorage.decryptString(readFileSync(this.keyFile))) as StoredCredentials
      // Previous versions stored a Discourse User API Key, which cannot open a v1 session.
      return typeof parsed?.token === 'string' && parsed.token && typeof parsed.username === 'string' && parsed.username ? parsed : null
    } catch {
      return null
    }
  }

  save(credentials: StoredCredentials): void {
    if (!safeStorage.isEncryptionAvailable()) {
      this.memoryOnly = credentials
      return
    }
    writeFileSync(this.keyFile, safeStorage.encryptString(JSON.stringify(credentials)))
  }

  clear(): void {
    this.memoryOnly = null
    rmSync(this.keyFile, { force: true })
  }
}
