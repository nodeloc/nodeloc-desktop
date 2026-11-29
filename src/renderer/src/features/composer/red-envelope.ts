import { apiRequest } from '../../api/client'

/** Form state; numbers stay strings while being typed. Shares are always random. */
export interface RedEnvelopeConfig {
  totalPoints: string
  totalCount: string
}

export type RedEnvelopeProblem = 'count' | 'points' | 'balance'

export const RED_ENVELOPE_MAX_COUNT = 1000
/** Each share must average at least this many points (which also covers the 10-point minimum). */
export const RED_ENVELOPE_MIN_PER_SHARE = 10

export function defaultRedEnvelope(): RedEnvelopeConfig {
  return { totalPoints: '100', totalCount: '10' }
}

function integer(value: string): number {
  const number = Number(value)
  return /^\d+$/.test(value.trim()) && Number.isSafeInteger(number) ? number : Number.NaN
}

/** Check the number of shares and their average against the available energy. */
export function validateRedEnvelope(config: RedEnvelopeConfig, balance?: number): RedEnvelopeProblem | null {
  const count = integer(config.totalCount)
  if (!(count >= 1 && count <= RED_ENVELOPE_MAX_COUNT)) return 'count'
  const points = integer(config.totalPoints)
  if (!(points >= RED_ENVELOPE_MIN_PER_SHARE && points >= count * RED_ENVELOPE_MIN_PER_SHARE)) return 'points'
  if (balance !== undefined && points > balance) return 'balance'
  return null
}

/** Each topic can have one envelope. Replies after it is created can claim a share. */
export async function createRedEnvelope(topicId: number, config: RedEnvelopeConfig): Promise<void> {
  await apiRequest({
    method: 'POST',
    path: `/api/v1/topics/${topicId}/red-envelope`,
    json: { total: integer(config.totalPoints), count: integer(config.totalCount) },
    priority: 'user'
  })
}
