import { apiRequest } from '../../api/client'
import { TIERS } from './tiers'

export interface LotteryLevel {
  name: string
  prize: string
  /** Integer as typed. */
  quantity: string
}

/** Form state; numbers stay strings while being typed. */
export interface LotteryConfig {
  /** Empty uses the topic title. */
  title: string
  /** `datetime-local` value. */
  drawAt: string
  minParticipants: string
  /** 0 means unlimited. */
  maxParticipants: string
  minTickets: string
  maxTickets: string
  minTrustLevel: string
  levels: LotteryLevel[]
}

export type LotteryProblemKey = 'title' | 'drawAt' | 'participants' | 'tickets' | 'trustLevel' | 'levels' | 'level' | 'winners'

export interface LotteryProblem {
  key: LotteryProblemKey
}

const DAY_MS = 86_400_000
export const MAX_DRAW_LEAD_MS = 30 * DAY_MS
export const MAX_TICKETS = 100_000
export const MAX_PRIZES = 20
export const MAX_PRIZE_WINNERS = 1000

function integer(value: string): number {
  const number = Number(value)
  return /^\d+$/.test(value.trim()) && Number.isSafeInteger(number) ? number : Number.NaN
}

/** A `datetime-local` input value in local time. */
export function localDateTimeValue(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function defaultLottery(): LotteryConfig {
  return {
    title: '',
    drawAt: localDateTimeValue(new Date(Date.now() + 7 * DAY_MS)),
    minParticipants: '1',
    maxParticipants: '0',
    minTickets: '1',
    maxTickets: '10',
    minTrustLevel: '0',
    levels: [{ name: '', prize: '', quantity: '1' }]
  }
}

export function validateLottery(config: LotteryConfig, fallbackTitle: string, now = Date.now()): LotteryProblem | null {
  const title = config.title.trim() || fallbackTitle.trim()
  if (!title || Array.from(title).length > 100) return { key: 'title' }
  const drawAt = new Date(config.drawAt).getTime()
  if (!Number.isFinite(drawAt) || drawAt <= now || drawAt > now + MAX_DRAW_LEAD_MS) return { key: 'drawAt' }

  const minParticipants = integer(config.minParticipants)
  const maxParticipants = integer(config.maxParticipants)
  if (!(minParticipants >= 1) || !(maxParticipants === 0 || maxParticipants >= minParticipants)) {
    return { key: 'participants' }
  }

  const minTickets = integer(config.minTickets)
  const maxTickets = integer(config.maxTickets)
  if (!(minTickets >= 1 && maxTickets >= minTickets && maxTickets <= MAX_TICKETS)) return { key: 'tickets' }

  const trustLevel = integer(config.minTrustLevel)
  if (!TIERS.includes(trustLevel)) return { key: 'trustLevel' }

  if (config.levels.length < 1 || config.levels.length > MAX_PRIZES) return { key: 'levels' }
  for (const level of config.levels) {
    const name = level.name.trim()
    const prize = level.prize.trim()
    if (!name || Array.from(name).length > 50 || !prize || Array.from(prize).length > 200) return { key: 'level' }
    const winners = integer(level.quantity)
    if (!(winners >= 1 && winners <= MAX_PRIZE_WINNERS)) return { key: 'winners' }
  }
  return null
}

export function lotteryBody(config: LotteryConfig, fallbackTitle: string) {
  return {
    title: config.title.trim() || fallbackTitle.trim(),
    min_participants: integer(config.minParticipants),
    max_participants: integer(config.maxParticipants),
    min_tickets: integer(config.minTickets),
    max_tickets: integer(config.maxTickets),
    min_trust_level: integer(config.minTrustLevel),
    draw_at: new Date(config.drawAt).toISOString(),
    prizes: config.levels.map((level) => ({ name: level.name.trim(), prize: level.prize.trim(), quantity: integer(level.quantity) }))
  }
}

export type LotteryBody = ReturnType<typeof lotteryBody>

export async function createLottery(postId: number, body: LotteryBody): Promise<void> {
  await apiRequest({ method: 'POST', path: `/api/v1/posts/${postId}/lottery`, json: body, priority: 'user' })
}
