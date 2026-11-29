export type PollType = 'regular' | 'multiple'
export type PollResults = 'always' | 'on_vote' | 'on_close' | 'staff_only'

export interface PollConfig {
  type: PollType
  results: PollResults
  public: boolean
  title: string
  /** One option per line. */
  optionsText: string
  /** Integers as typed; empty means the default for the type. */
  min: string
  max: string
  /** `datetime-local` value; empty for no close time. */
  close: string
}

export type PollProblem = 'tooFewOptions' | 'tooManyOptions' | 'duplicate' | 'minMax' | 'optionLength' | 'closePast' | 'tooManyPolls'

export const POLL_MAXIMUM_OPTIONS = 20
export const POLL_MAXIMUM_COUNT = 3

export function defaultPoll(): PollConfig {
  return {
    type: 'regular',
    results: 'always',
    public: false,
    title: '',
    optionsText: '',
    min: '',
    max: '',
    close: ''
  }
}

function integer(value: string, fallback: number): number {
  const trimmed = value.trim()
  if (trimmed === '') return fallback
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN
}

export function pollOptions(config: PollConfig): string[] {
  return config.optionsText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function multipleRange(config: PollConfig, optionCount: number): { min: number; max: number } {
  return { min: integer(config.min, 1), max: integer(config.max, optionCount) }
}

/** The poll plugin's server-side validation, mirrored so the builder never inserts a poll the server rejects. */
export function validatePoll(config: PollConfig, now: number = Date.now()): PollProblem | null {
  if (config.close && !(new Date(config.close).getTime() > now)) return 'closePast'

  const options = pollOptions(config)
  if (options.length < 2) return 'tooFewOptions'
  if (options.length > POLL_MAXIMUM_OPTIONS) return 'tooManyOptions'
  if (options.some(option => Array.from(option).length > 100)) return 'optionLength'
  if (new Set(options).size !== options.length) return 'duplicate'

  if (config.type === 'multiple') {
    const { min, max } = multipleRange(config, options.length)
    const invalid = Number.isNaN(min) || Number.isNaN(max) || min > max || min <= 0 || max > options.length
    if (invalid) return 'minMax'
  }
  return null
}

/** Only complete polls outside fenced code reserve names in the backend parser. */
export function pollNames(raw: string): string[] {
  const plain = raw.replace(/^(?:```|~~~)[\s\S]*?^(?:```|~~~)/gm, '')
  const names: string[] = []
  for (const match of plain.matchAll(/\[poll([^\]\n]*)\][\s\S]*?\[\/poll\]/gi)) {
    const attr = /\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))/i.exec(match[1])
    names.push((attr?.[1] ?? attr?.[2] ?? attr?.[3] ?? 'poll').toLowerCase())
  }
  return names
}

/** `[poll …]` Markdown in the same attribute order as the web builder. */
export function buildPollMarkdown(config: PollConfig, name?: string): string {
  const attributes: string[] = []
  if (name) attributes.push(`name=${name}`)
  attributes.push(`type=${config.type}`, `results=${config.results}`)

  const options = pollOptions(config)
  if (config.type === 'multiple') {
    const { min, max } = multipleRange(config, options.length)
    attributes.push(`min=${min}`, `max=${max}`)
  }
  attributes.push(`public=${config.public}`)
  if (config.close) attributes.push(`close=${new Date(config.close).toISOString()}`)

  const lines = config.title.trim() ? ['## ' + config.title.trim(), ''] : []
  lines.push(`[poll ${attributes.join(' ')}]`, ...options.map(option => `* ${option}`))
  lines.push('[/poll]')
  return lines.join('\n')
}
