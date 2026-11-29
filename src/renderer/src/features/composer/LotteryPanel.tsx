import { Gift, Plus, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, IconButton } from '../../components/Button'
import form from './ComposerForm.module.css'
import { localDateTimeValue, MAX_DRAW_LEAD_MS, MAX_PRIZES, MAX_PRIZE_WINNERS, MAX_TICKETS, type LotteryConfig, type LotteryLevel } from './lottery'
import { TIERS } from './tiers'

interface LotteryPanelProps {
  value: LotteryConfig
  onChange: (next: LotteryConfig) => void
  onRemove?: () => void
  hasEntries?: boolean
  /** Translated validation message, shown after a publish attempt. */
  problem?: string | null
}

/** Lottery settings for a new topic (COMP-10). Created right after the topic is posted. */
export function LotteryPanel({ value, onChange, onRemove, hasEntries=false, problem }: LotteryPanelProps): React.JSX.Element {
  const { t } = useTranslation()
  const set = (patch: Partial<LotteryConfig>): void => onChange({ ...value, ...patch })
  const setLevel = (index: number, patch: Partial<LotteryLevel>): void =>
    set({ levels: value.levels.map((level, position) => (position === index ? { ...level, ...patch } : level)) })

  return (
    <section className={form.panel}>
      <header className={form.panelHeader}>
        <Gift />
        {t('composer.lottery.title')}
        {onRemove && <IconButton size="sm" label={t('composer.lottery.remove')} onClick={onRemove}>
          <X />
        </IconButton>}
      </header>

      <div className={form.row}>
        <label className={form.field}>
          <span className={form.label}>{t('composer.lottery.name')}</span>
          <input
            className={form.input}
            disabled={hasEntries}
            value={value.title}
            placeholder={t('composer.lottery.namePlaceholder')}
            onChange={(event) => set({ title: event.target.value })}
          />
        </label>
        <label className={form.field}>
          <span className={form.label}>{t('composer.lottery.drawAt')}</span>
          <input
            className={form.input}
            type="datetime-local"
            min={localDateTimeValue(new Date())}
            max={localDateTimeValue(new Date(Date.now() + MAX_DRAW_LEAD_MS))}
            value={value.drawAt}
            onChange={(event) => set({ drawAt: event.target.value })}
          />
        </label>
      </div>

      <div className={form.row}>
        <label className={form.field}>
          <span className={form.label}>{t('composer.lottery.minParticipants')}</span>
          <input
            className={form.input}
            type="number"
            min={1}
            inputMode="numeric"
            disabled={hasEntries}
            value={value.minParticipants}
            onChange={(event) => set({ minParticipants: event.target.value })}
          />
        </label>
        <label className={form.field}>
          <span className={form.label}>{t('composer.lottery.maxParticipants')}</span>
          <input
            className={form.input}
            type="number"
            min={0}
            inputMode="numeric"
            value={value.maxParticipants}
            onChange={(event) => set({ maxParticipants: event.target.value })}
          />
        </label>
      </div>

      <div className={form.row}>
        <label className={form.field}>
          <span className={form.label}>{t('composer.lottery.minTickets')}</span>
          <input
            className={form.input}
            type="number"
            min={1}
            max={MAX_TICKETS}
            inputMode="numeric"
            disabled={hasEntries}
            value={value.minTickets}
            onChange={(event) => set({ minTickets: event.target.value })}
          />
        </label>
        <label className={form.field}>
          <span className={form.label}>{t('composer.lottery.maxTickets')}</span>
          <input
            className={form.input}
            type="number"
            min={Number(value.minTickets) || 1}
            max={MAX_TICKETS}
            inputMode="numeric"
            disabled={hasEntries}
            value={value.maxTickets}
            onChange={(event) => set({ maxTickets: event.target.value })}
          />
        </label>
        <label className={form.field}>
          <span className={form.label}>{t('composer.lottery.minTrustLevel')}</span>
          <select className={form.select} value={value.minTrustLevel} onChange={(event) => set({ minTrustLevel: event.target.value })}>
            {TIERS.map((level) => (
              <option key={level} value={level}>
                {level === 0 ? t('composer.lottery.anyTier') : t(`composer.tiers.${level}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={form.field}>
        <span className={form.label}>{t('composer.lottery.levels')}</span>
        <div className={form.levels}>
          {value.levels.map((level, index) => (
            <div key={index} className={form.levelRow}>
              <input
                className={form.input}
                disabled={hasEntries}
            value={level.name}
                placeholder={t('composer.lottery.levelName')}
                aria-label={t('composer.lottery.levelName')}
                onChange={(event) => setLevel(index, { name: event.target.value })}
              />
              <input
                className={form.input}
                disabled={hasEntries}
            value={level.prize}
                placeholder={t('composer.lottery.prize')}
                aria-label={t('composer.lottery.prize')}
                onChange={(event) => setLevel(index, { prize: event.target.value })}
              />
              <input
                className={form.input}
                type="number"
                min={1}
                max={MAX_PRIZE_WINNERS}
                inputMode="numeric"
                disabled={hasEntries}
            value={level.quantity}
                aria-label={t('composer.lottery.quantity')}
                title={t('composer.lottery.quantity')}
                onChange={(event) => setLevel(index, { quantity: event.target.value })}
              />
              <IconButton
                size="sm"
                label={t('composer.lottery.removeLevel')}
                disabled={hasEntries || value.levels.length <= 1}
                onClick={() => set({ levels: value.levels.filter((_, position) => position !== index) })}
              >
                <Trash2 />
              </IconButton>
            </div>
          ))}
        </div>
        <div className={form.actions}>
          <Button
            size="sm"
            variant="ghost"
            icon={<Plus />}
            disabled={hasEntries || value.levels.length >= MAX_PRIZES}
            onClick={() => set({ levels: [...value.levels, { name: '', prize: '', quantity: '1' }] })}
          >
            {t('composer.lottery.addLevel')}
          </Button>
        </div>
      </div>

      <p className={form.hint}>
        {t('composer.lottery.hint')}
      </p>
      {problem && (
        <p className={form.error} role="alert">
          {problem}
        </p>
      )}
    </section>
  )
}
