import { X } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { localDateTimeValue } from './lottery'
import { DAY_MS, pollEndsAt, TOPIC_POLL_OPTION_LENGTH, TOPIC_POLL_OPTIONS, type TopicPoll } from './topic-poll'
import styles from './TopicPollPanel.module.css'

interface Props {
  value: TopicPoll
  onChange: (poll: TopicPoll) => void
  error?: string | null
}

export function TopicPollPanel({ value, onChange, error }: Props) {
  const { t, i18n } = useTranslation()
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const now = Date.now()
  const end = pollEndsAt(value, now)
  const durations = ['1', '3', '7']
  if (value.days && !durations.includes(value.days)) durations.push(value.days)
  const change = (fields: Partial<TopicPoll>) => onChange({ ...value, ...fields })
  const optionLabel = (index: number) => t('composer.topicPoll.option', { n: index + 1 })

  return <section className={styles.panel} data-topic-poll aria-labelledby="topic-poll-label">
    <div className={styles.header}>
      <h3 id="topic-poll-label">{t('composer.topicPoll.options')}</h3>
      <span>{value.options.length} / {Math.max(TOPIC_POLL_OPTIONS, value.options.length)}</span>
    </div>
    {value.options.map((option, index) => <div className={styles.option} key={index}>
      <input name="poll_option" type="text" value={option} maxLength={Math.max(TOPIC_POLL_OPTION_LENGTH, option.length)}
        ref={element => { inputs.current[index] = element }}
        placeholder={optionLabel(index)} aria-label={optionLabel(index)}
        onChange={event => change({ options: value.options.map((old, i) => i === index ? event.target.value : old) })} />
      <button type="button" className={styles.remove} aria-label={t('composer.topicPoll.remove', { n: index + 1 })}
        disabled={value.options.length <= 2} onClick={() => change({ options: value.options.filter((_, i) => i !== index) })}><X size={16} /></button>
    </div>)}
    <div className={styles.controls}>
      <button type="button" className={styles.add} disabled={value.options.length >= TOPIC_POLL_OPTIONS}
        onClick={() => {
          const index = value.options.length
          change({ options: [...value.options, ''] })
          requestAnimationFrame(() => inputs.current[index]?.focus())
        }}>+ {t('composer.topicPoll.add')}</button>
      <div className={styles.group} role="group" aria-label={t('composer.topicPoll.mode')}>
        {(['regular', 'multiple'] as const).map(type => <button type="button" key={type} aria-pressed={value.type === type}
          onClick={() => change({ type })}>{t('composer.poll.types.' + type)}</button>)}
      </div>
      <div className={styles.group} role="group" aria-label={t('composer.topicPoll.duration')}>
        {durations.map(days => <button type="button" key={days} aria-pressed={value.days === days}
          onClick={() => change({ days, openEnded: false })}>{t('composer.topicPoll.days', { n: days })}</button>)}
        {value.openEnded && <button type="button" aria-pressed>{t('composer.topicPoll.openEnded')}</button>}
        <button type="button" aria-pressed={!value.days && !value.openEnded} onClick={() => change({ days: '', openEnded: false })}>
          {t('composer.topicPoll.custom')}</button>
      </div>
    </div>
    {!value.days && !value.openEnded && <div className={styles.custom}>
      <span>{t('composer.topicPoll.closeLabel')} <small>{t('composer.topicPoll.closeLimit')}</small></span>
      <div className={styles.pickers}>
        <input type="date" aria-label={t('composer.topicPoll.date')} value={value.date}
          min={localDateTimeValue(new Date(now)).split('T')[0]} max={localDateTimeValue(new Date(now + 90 * DAY_MS)).split('T')[0]}
          onChange={event => change({ date: event.target.value })} />
        <input type="time" aria-label={t('composer.topicPoll.time')} value={value.time} step={900}
          onChange={event => change({ time: event.target.value })} />
      </div>
    </div>}
    {end && <small className={styles.end}>{t('composer.topicPoll.ends', { time: end.toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) })}</small>}
    {error && <small className={styles.error} role="alert">{error}</small>}
  </section>
}
