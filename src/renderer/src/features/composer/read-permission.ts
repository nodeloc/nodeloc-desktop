/** The editor uses null for public, zero for signed-in members, and a positive tier for a level gate. */
export function readGate(permission?: number | null) {
  return { min_trust_level: permission ?? 0, login_only: permission === 0 }
}

export function readPermission(level: unknown, loginOnly: unknown): number | null {
  if (typeof level === 'number' && level > 0) return level
  return loginOnly === true ? 0 : null
}
