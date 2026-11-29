import { localDateTimeValue } from './lottery'
import { POLL_MAXIMUM_COUNT, POLL_MAXIMUM_OPTIONS, pollNames, type PollType } from './poll-markdown'

export const TOPIC_POLL_OPTIONS = 10
export const TOPIC_POLL_OPTION_LENGTH = 40
export const DAY_MS = 86_400_000

export interface TopicPoll {
  options: string[]
  type: PollType
  /** Empty for a custom date. Older web drafts can also contain 14 or 30. */
  days: string
  date: string
  time: string
  /** Preserves an older web draft's open-ended poll. */
  openEnded?: boolean
}

export function newTopicPoll(): TopicPoll {
  return { options: ['', ''], type: 'regular', days: '3', date: '', time: '' }
}

export function readTopicPoll(data: Record<string, unknown>): TopicPoll | undefined {
  if (data.kind !== 'poll') return
  const options = Array.isArray(data.poll_options) ? data.poll_options.filter((v): v is string => typeof v === 'string') : []
  while (options.length < 2) options.push('')
  const days = String(data.poll_days ?? '')
  const absolute = typeof data.poll_close === 'string' && data.poll_close ? new Date(data.poll_close) : undefined
  const [savedDate, savedTime] = absolute && Number.isFinite(absolute.getTime()) ? localDateTimeValue(absolute).split('T') : []
  const date = savedDate || (typeof data.poll_date === 'string' ? data.poll_date : '')
  const time = savedTime || (typeof data.poll_time === 'string' ? data.poll_time : '')
  return { options, type: data.poll_type === 'multiple' ? 'multiple' : 'regular', days, date, time,
    openEnded: !days && !date && !time && !data.poll_custom }
}

export function pollEndsAt(poll: TopicPoll, now = Date.now()): Date | undefined {
  if (!poll.days && (!poll.date || !poll.time || poll.openEnded)) return
  const date = poll.days ? new Date(now + Number(poll.days) * DAY_MS) : new Date(poll.date + 'T' + poll.time)
  if (Number.isFinite(date.getTime())) return date
}

export function topicPollDraft(poll: TopicPoll) {
  const custom = !poll.days && !poll.openEnded
  return { kind: 'poll', poll_options: poll.options, poll_type: poll.type === 'multiple' ? 'multiple' : '',
    poll_days: poll.days, poll_close: custom ? pollEndsAt(poll)?.toISOString() ?? '' : '',
    ...(custom ? { poll_custom: true, poll_date: poll.date, poll_time: poll.time } : {}) }
}

function optionsOf(poll: TopicPoll): string[] {
  return poll.options.map(option => option.trim().replace(/[\r\n]+/g, ' ')).filter(Boolean)
}

export function topicPollProblem(poll: TopicPoll, raw: string, now = Date.now()): string | null {
  const options = optionsOf(poll)
  if (options.length < 2) return 'composer.poll.errors.tooFewOptions'
  if (new Set(options).size !== options.length) return 'composer.poll.errors.duplicate'
  // The design limits new inputs to 10 × 40. Existing web drafts retain the backend's full range.
  if (options.length > POLL_MAXIMUM_OPTIONS) return 'composer.poll.errors.tooManyOptions'
  if (options.some(option => Array.from(option).length > 100)) return 'composer.poll.errors.optionLength'
  if (pollNames(raw).length >= POLL_MAXIMUM_COUNT) return 'composer.poll.errors.tooManyPolls'
  if (!poll.openEnded) {
    const end = pollEndsAt(poll, now)?.getTime()
    if (!end || end <= now || end > now + 90 * DAY_MS) return 'composer.topicPoll.invalidClose'
  }
  return null
}

/** The topic API extracts the poll from the submitted Markdown. */
export function topicPollBody(raw: string, poll: TopicPoll, now = Date.now()): string {
  const names = pollNames(raw)
  const attributes: string[] = []
  if (names.includes('poll')) {
    let index = 2
    while (names.includes('poll' + index)) index++
    attributes.push('name=poll' + index)
  }
  if (poll.type === 'multiple') attributes.push('type=multiple')
  const end = pollEndsAt(poll, now)
  if (end) attributes.push('close=' + end.toISOString().replace(/\.\d+Z$/, 'Z'))
  const header = '[poll' + (attributes.length ? ' ' + attributes.join(' ') : '') + ']'
  return (raw ? raw + '\n\n' : '') + [header, ...optionsOf(poll).map(option => '- ' + option), '[/poll]'].join('\n')
}
