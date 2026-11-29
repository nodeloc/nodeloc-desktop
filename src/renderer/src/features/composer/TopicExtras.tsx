import { Gift, LockKeyhole, Wallet } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useFeatures } from '../../api/site'
import { Button } from '../../components/Button'
import form from './ComposerForm.module.css'
import { defaultLottery, type LotteryConfig } from './lottery'
import { LotteryPanel } from './LotteryPanel'
import { ReadPermissionSelect } from './ReadPermissionSelect'
import { defaultRedEnvelope, type RedEnvelopeConfig } from './red-envelope'
import { RedEnvelopePanel } from './RedEnvelopePanel'

interface TopicExtrasProps {
  showAddButtons?: boolean
  readPermission: number | null
  maxReadTier: number
  onReadPermissionChange: (value: number | null) => void
  /** Leave the handler out where lotteries can't be added. */
  lottery?: LotteryConfig | null
  onLotteryChange?: (next: LotteryConfig | null) => void
  lotteryProblem?: string | null
  /** Leave the handler out where red envelopes can't be added (anything but a new topic). */
  redEnvelope?: RedEnvelopeConfig | null
  onRedEnvelopeChange?: (next: RedEnvelopeConfig | null) => void
  redEnvelopeProblem?: string | null
}

/** Topic visibility and optional features below the post body. */
export function TopicExtras({
  showAddButtons = true,
  readPermission,
  maxReadTier,
  onReadPermissionChange,
  lottery,
  onLotteryChange,
  lotteryProblem,
  redEnvelope,
  onRedEnvelopeChange,
  redEnvelopeProblem
}: TopicExtrasProps): React.JSX.Element {
  const { t } = useTranslation()
  const features = useFeatures()
  const readPermissionId = useId()

  return (
    <div className={form.stack}>
      <div className={form.actions}>
        <label className={form.inline} htmlFor={readPermissionId}>
          <LockKeyhole />
          {t('composer.readPermission.label')}
        </label>
        <ReadPermissionSelect id={readPermissionId} value={readPermission} maxTier={maxReadTier} onChange={onReadPermissionChange} />
        {showAddButtons && onLotteryChange && features?.lottery && !lottery && (
          <Button size="sm" variant="ghost" icon={<Gift />} onClick={() => onLotteryChange(defaultLottery())}>
            {t('composer.lottery.add')}
          </Button>
        )}
        {showAddButtons && onRedEnvelopeChange && features?.red_envelope && !redEnvelope && (
          <Button size="sm" variant="ghost" icon={<Wallet />} onClick={() => onRedEnvelopeChange(defaultRedEnvelope())}>
            {t('composer.redEnvelope.add')}
          </Button>
        )}
      </div>

      {lottery && onLotteryChange && (
        <LotteryPanel
          value={lottery}
          onChange={onLotteryChange}
          onRemove={() => onLotteryChange(null)}
          problem={lotteryProblem}
        />
      )}
      {redEnvelope && onRedEnvelopeChange && (
        <RedEnvelopePanel
          value={redEnvelope}
          onChange={onRedEnvelopeChange}
          onRemove={() => onRedEnvelopeChange(null)}
          problem={redEnvelopeProblem}
        />
      )}
    </div>
  )
}
