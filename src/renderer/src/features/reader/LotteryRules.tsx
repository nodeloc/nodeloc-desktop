import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import type { Lottery } from '../../api/types'
import { Dialog } from '../../components/Dialog'
import { Button } from '../../components/Button'
import { LotteryPanel } from '../composer/LotteryPanel'
import { localDateTimeValue, lotteryBody, validateLottery } from '../composer/lottery'

export function LotteryRules({
  lottery,
  close,
  username,
  mode
}: {
  lottery: Lottery
  close: () => void
  username: string
  mode: 'edit' | 'close'
}) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const client = useQueryClient()
  const current = localDateTimeValue(new Date(lottery.draw_at))
  const limited = lottery.participants_count > 0
  const [draft, setDraft] = useState(() => ({
    title: lottery.title,
    drawAt: current,
    minParticipants: String(lottery.min_participants),
    maxParticipants: String(lottery.max_participants),
    minTickets: String(lottery.min_tickets_per_user),
    maxTickets: String(lottery.max_tickets_per_user),
    minTrustLevel: String(lottery.min_trust_level),
    levels: lottery.levels.map((l) => ({ name: l.name, prize: l.prize, quantity: String(l.quantity) }))
  }))
  const invalid = validateLottery(draft, lottery.title)
  const tooStrict =
    limited &&
    (draft.drawAt < current ||
      Number(draft.minTrustLevel) > lottery.min_trust_level ||
      (Number(draft.maxParticipants) > 0 && Number(draft.maxParticipants) < lottery.participants_count))
  const save = useMutation({
    mutationFn: () => {
      const path = '/api/v1/lotteries/' + lottery.id
      if (mode === 'close') return apiRequest({ path, method: 'DELETE', expectedUsername: username })
      const body = lotteryBody(draft, lottery.title)
      // The minute-resolution editor must preserve seconds when the date is unchanged.
      if (draft.drawAt === current) body.draw_at = lottery.draw_at
      return apiRequest({
        path,
        method: 'PATCH',
        expectedUsername: username,
        json: limited
          ? { draw_at: body.draw_at, min_trust_level: body.min_trust_level, max_participants: body.max_participants }
          : body
      })
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['topic', lottery.topic_id] })
      void client.invalidateQueries({ queryKey: ['lottery-people', lottery.id] })
      close()
    }
  })
  return (
    <Dialog
      open
      title={t(mode === 'edit' ? 'reader.lottery.manage' : 'reader.lottery.closeRefund')}
      onClose={() => {
        if (!save.isPending) close()
      }}
    >
      {mode === 'edit' ? (
        <>
          {limited && <p>{t('reader.lottery.locked')}</p>}
          <LotteryPanel
            value={draft}
            onChange={setDraft}
            hasEntries={limited}
            problem={invalid ? t('composer.lottery.errors.' + invalid.key) : null}
          />
        </>
      ) : (
        <p>{t('reader.lottery.closeNote')}</p>
      )}
      {save.isError && <p role="alert">{describe(save.error)}</p>}
      <Button onClick={close} disabled={save.isPending}>
        {t('common.cancel')}
      </Button>
      <Button
        variant="primary"
        onClick={() => save.mutate()}
        disabled={save.isPending || (mode === 'edit' && (!!invalid || tooStrict))}
      >
        {t(mode === 'edit' ? 'common.save' : 'reader.lottery.closeRefund')}
      </Button>
    </Dialog>
  )
}
