import { useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { useDebouncedValue } from '../composer/use-debounced-value'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { SITE_ORIGIN } from '@shared/site'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Avatar } from '../../components/Avatar'
import { showToast } from '../../components/toast-store'
import { paths } from '../../lib/routes'
import { LoadState, Metrics, TableLabels } from './AccountPanelParts'
import styles from './DeskAccount.module.css'

interface Friend {
  id: number
  username: string
  name: string
  avatar_url?: string
  joined_at: string
  stage: string
  earned: number
  can_remind: boolean
  pending: number
}
interface Referrals {
  code: string | null
  invite_code?: {
    can_change: boolean
    custom: boolean
    aliases: string[]
    aliases_full: boolean
    min_length: number
    max_length: number
    next_change_at?: string
    cooldown_days: number
  } | null
  overview: {
    invited: number
    effective: number
    earned: number
    month_invited: number
    friends: Friend[]
    board?: { rank: number; username: string; name: string; effective: number }[]
    milestones?: { target: number; reward: number; badge: string; reached: boolean }[]
    milestone_count?: number
    standing?: number
    rewards: {
      inviter: number
      welcome: number
      level_bonus: number
      level_name: string
      monthly_cap?: number
      second?: number
    }
  }
}

export function InvitesPage({ username }: { username: string }) {
  const { t, i18n } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const candidate = useDebouncedValue(name.trim(), 250)
  const client = useQueryClient()
  const describe = useErrorMessage()
  const remind = useMutation({
    mutationFn: (id: number) =>
      apiRequest({ path: '/api/v1/invites/friends/' + id + '/remind', expectedUsername: username, method: 'POST' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['desk-account', username, 'invites'] })
      showToast(t('deskAccount.reminded'), 'success')
    }
  })
  const result = useQuery({
    queryKey: ['desk-account', username, 'invites'],
    queryFn: () => apiRequest<Referrals>({ path: '/api/v1/invites/me' })
  })
  const info = result.data?.invite_code
  const check = useQuery({
    queryKey: ['desk-account', username, 'invite-code-check', candidate],
    enabled: editing && !!info && candidate.length >= info.min_length && candidate.length <= info.max_length,
    queryFn: () =>
      apiRequest<{ available: boolean; message?: string }>({
        path: '/api/v1/invites/code/check',
        query: { code: candidate },
        expectedUsername: username
      }),
    retry: false
  })
  const save = useMutation({
    mutationFn: () =>
      apiRequest({
        path: '/api/v1/invites/code',
        method: 'PUT',
        json: { code: candidate },
        expectedUsername: username
      }),
    onSuccess: () => {
      setEditing(false)
      void result.refetch()
    }
  })
  if (!result.data) return <LoadState error={result.error} retry={() => void result.refetch()} />
  const { code, overview } = result.data
  const link = code ? SITE_ORIGIN + '/i/' + encodeURIComponent(code) : ''
  const copy = async (text: string) => {
    await window.nodeloc.shell.copyText(text)
    showToast(t('reader.linkCopied'), 'success')
  }
  const rules = overview.rewards
  return (
    <div className={styles.body}>
      <div className={styles.card}>
        <strong>{t('deskAccount.linkLabel')}</strong>
        {code ? (
          <div className={styles.linkBox}>
            <input aria-label={t('deskAccount.linkLabel')} value={link} readOnly onFocus={(e) => e.target.select()} />
            <button className={styles.pill} onClick={() => void copy(link)}>
              {t('deskAccount.copyLink')}
            </button>
            <button className={styles.pill} onClick={() => void copy(code)}>
              {t('deskAccount.copyCode')}
            </button>
            {info && (
              <button
                className={styles.pill}
                disabled={!info.can_change}
                onClick={() => {
                  setName(info.custom ? code : '')
                  save.reset()
                  setEditing(true)
                }}
              >
                {t('deskAccount.customInvite')}
              </button>
            )}
          </div>
        ) : (
          <p>{t('deskAccount.noInvite')}</p>
        )}
        {!!info?.aliases.length && (
          <p>
            {t('deskAccount.oldCodes')} {info.aliases.join(' · ')}
          </p>
        )}
        {info?.next_change_at && !info.can_change && (
          <p>{t('deskAccount.changeAt', { time: new Date(info.next_change_at).toLocaleString(i18n.language) })}</p>
        )}
        <Dialog
          open={editing}
          onClose={() => {
            if (!save.isPending) setEditing(false)
          }}
          title={t('deskAccount.customInvite')}
        >
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault()
              if (candidate === name.trim() && check.data?.available && !save.isPending) save.mutate()
            }}
          >
            <label>
              {t('deskAccount.inviteCode')}
              <input
                value={name}
                minLength={info?.min_length}
                maxLength={info?.max_length}
                required
                autoComplete="off"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {candidate === name.trim() && check.data && (
              <span>
                {check.data.available
                  ? t('deskAccount.codeAvailable')
                  : check.data.message || t('deskAccount.codeTaken')}
              </span>
            )}
            {Boolean(check.error || save.error) && <p role="alert">{describe(check.error || save.error)}</p>}
            <Button
              type="submit"
              variant="primary"
              disabled={candidate !== name.trim() || !check.data?.available || save.isPending}
            >
              {t('common.save')}
            </Button>
          </form>
        </Dialog>
        <Metrics
          items={[
            [t('deskAccount.invited'), overview.invited],
            [t('deskAccount.rewards'), '+' + overview.earned],
            [t('deskAccount.effective'), overview.effective],
            ...(rules.monthly_cap
              ? [
                  [t('deskAccount.invitesLeft'), Math.max(0, rules.monthly_cap - overview.month_invited)] as [
                    string,
                    number
                  ]
                ]
              : [[t('deskAccount.invitedThisMonth'), overview.month_invited] as [string, number]])
          ]}
        />
      </div>
      <div className={styles.section}>
        <h2>{t('deskAccount.conditions')}</h2>
      </div>
      <div className={styles.grid}>
        {[
          [t('deskAccount.verifyReward'), rules.inviter],
          [t('deskAccount.welcome'), rules.welcome],
          [t('deskAccount.levelReward', { tier: rules.level_name }), rules.level_bonus],
          [t('deskAccount.friendInvites'), rules.second ?? 0]
        ]
          .filter(([, n]) => Number(n) > 0)
          .map(([label, n]) => (
            <div className={styles.badge} key={label}>
              <strong>{label}</strong>
              <small>
                +{n} {t('deskAccount.energy')}
              </small>
            </div>
          ))}
      </div>
      <div className={styles.section}>
        <h2>{t('deskAccount.records')}</h2>
      </div>
      <div className={styles.table} data-table="invite">
        <TableLabels
          labels={[
            t('deskAccount.friend'),
            t('deskAccount.date'),
            t('deskAccount.stage'),
            t('deskAccount.rewardEnergy')
          ]}
        />
        {overview.friends.length ? (
          overview.friends.map((f) => (
            <div className={styles.row} key={f.id}>
              <Link className={styles.person} to={paths.user(f.username)}>
                <Avatar username={f.username} template={f.avatar_url} size={28} />
                {f.name || f.username}
              </Link>
              <time className={styles.note} dateTime={f.joined_at}>
                {new Date(f.joined_at).toLocaleDateString(i18n.language)}
              </time>
              <div>
                <span className={styles.tag}>{t('deskAccount.' + f.stage, { defaultValue: f.stage })}</span>
                {f.can_remind && (
                  <Button size="sm" disabled={remind.isPending} onClick={() => remind.mutate(f.id)}>
                    {t('deskAccount.remindVerify')}
                  </Button>
                )}
              </div>
              <b className={styles.num} data-positive={f.earned > 0}>
                +{f.earned}
              </b>
            </div>
          ))
        ) : (
          <p className={styles.state}>{t('deskAccount.empty')}</p>
        )}
      </div>
      {remind.isError && <p role="alert">{describe(remind.error)}</p>}
      {!!overview.milestones?.length && (
        <>
          <div className={styles.section}>
            <h2>{t('deskAccount.milestones')}</h2>
          </div>
          <div className={styles.grid}>
            {overview.milestones.map((m) => (
              <article key={m.target} className={styles.badge}>
                <strong>{t('deskAccount.friendCount', { count: m.target })}</strong>
                <small>
                  {m.badge} {m.reward > 0 && '+' + m.reward} ·{' '}
                  {m.reached ? t('deskAccount.unlocked') : (overview.milestone_count ?? 0) + ' / ' + m.target}
                </small>
              </article>
            ))}
          </div>
        </>
      )}
      {overview.board && (
        <>
          <div className={styles.section}>
            <h2>{t('deskAccount.inviteBoard')}</h2>
          </div>
          <div className={styles.table}>
            {overview.board.map((row) => (
              <div key={row.username} className={styles.row}>
                <b>{row.rank}</b>
                <Link to={paths.user(row.username)}>{row.name || row.username}</Link>
                <span>{t('deskAccount.friendCount', { count: row.effective })}</span>
              </div>
            ))}
            {!overview.board.length && <p className={styles.state}>{t('deskAccount.empty')}</p>}
          </div>
        </>
      )}
    </div>
  )
}
