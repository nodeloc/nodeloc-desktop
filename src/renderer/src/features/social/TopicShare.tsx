import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link as LinkIcon, Repeat2, Share2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { SITE_ORIGIN } from '@shared/site'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import type { RepostSummary } from '../../api/types'
import { Button } from '../../components/Button'
import { DropdownMenu } from '../../components/DropdownMenu'
import { Dialog } from '../../components/Dialog'
import { showToast } from '../../components/toast-store'
import { paths } from '../../lib/routes'
import { LoadState } from '../account/AccountPanelParts'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { RepostSource } from './RepostSource'
import styles from './TopicShare.module.css'

interface Options {
  origin: RepostSummary & { score: number }
  title: string
  title_min: number
  title_max: number
  profile_reason?: string
  nodes: { slug: string; name: string; reason?: string }[]
}
interface RepostEntry {
  topic_id: number
  username: string
  profile: boolean
  node_slug?: string
  reply_count: number
}

function RepostForm({ id, username, close }: { id: number; username: string; close: () => void }) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const nav = useNavigate()
  const client = useQueryClient()
  const [to, setTo] = useState('node')
  const [node, setNode] = useState('')
  const [search, setSearch] = useState('')
  const [title, setTitle] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const options = useQuery({
    queryKey: ['repost-options', id, username],
    queryFn: () => apiRequest<Options>({ path: '/api/v1/topics/' + id + '/repost-options', expectedUsername: username })
  })
  const data = options.data
  const text = title ?? data?.title ?? ''
  const submit = useMutation({
    mutationFn: () =>
      apiRequest<{ topic: { id: number }; held: boolean }>({
        path: '/api/v1/topics/' + id + '/reposts',
        method: 'POST',
        expectedUsername: username,
        json: { to, node: to === 'node' ? node : '', title: text.trim(), comment: comment.trim() }
      }),
    onSuccess: (result) => {
      void client.invalidateQueries({ queryKey: ['repost-options', id] })
      void client.invalidateQueries({ queryKey: ['topic-reposts', id] })
      void client.invalidateQueries({ queryKey: ['feed'] })
      if (result.held) showToast(t('composer.enqueued'), 'success')
      close()
      if (!result.held && data)
        nav(paths.topic(result.topic.id), {
          state: {
            repost: {
              topicId: result.topic.id,
              viewer: username,
              source: { ...data.origin, vote_score: data.origin.score }
            }
          }
        })
    }
  })
  const valid =
    data &&
    Array.from(text.trim()).length >= data.title_min &&
    Array.from(text.trim()).length <= data.title_max &&
    (to === 'profile' ? !data.profile_reason : data.nodes.some((n) => n.slug === node && !n.reason))
  return (
    <Dialog
      open
      title={t('deskAccount.repost')}
      onClose={() => {
        if (!submit.isPending) close()
      }}
    >
      {data ? (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault()
            if (valid && !submit.isPending) submit.mutate()
          }}
        >
          <strong>{t('deskAccount.where')}</strong>
          <div className={styles.choices}>
            {['node', 'profile'].map((k) => (
              <Button
                key={k}
                aria-pressed={k === to}
                disabled={k === 'profile' && !!data.profile_reason}
                onClick={() => setTo(k)}
              >
                {t('deskAccount.repostTo.' + k)}
              </Button>
            ))}
          </div>
          {to === 'node' ? (
            <>
              <input
                aria-label={t('deskAccount.findNode')}
                placeholder={t('deskAccount.findNode')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className={styles.nodes} role="radiogroup" aria-label={t('deskAccount.repostTo.node')}>
                {data.nodes
                  .filter((n) => (n.name + ' ' + n.slug).toLowerCase().includes(search.trim().toLowerCase()))
                  .map((n) => (
                    <label key={n.slug}>
                      <input
                        type="radio"
                        name="repost-node"
                        disabled={!!n.reason}
                        checked={node === n.slug}
                        onChange={() => setNode(n.slug)}
                      />
                      <b>n/{n.slug}</b> {n.name}{' '}
                      {n.reason && (
                        <small>{t('deskAccount.nodeReasons.' + n.reason, { defaultValue: n.reason })}</small>
                      )}
                    </label>
                  ))}
                {!data.nodes.some((n) =>
                  (n.name + ' ' + n.slug).toLowerCase().includes(search.trim().toLowerCase())
                ) && <small>{t('deskAccount.noRepostNodes')}</small>}
              </div>
            </>
          ) : (
            <small>{t('deskAccount.profileHint')}</small>
          )}
          <label>
            {t('composer.topic.titleLabel')}
            <input required value={text} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            {t('deskAccount.commentOptional')}
            <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
          </label>
          <RepostSource source={{ ...data.origin, vote_score: data.origin.score }} />
          {submit.isError && <p role="alert">{describe(submit.error)}</p>}
          <Button type="submit" variant="primary" disabled={!valid || submit.isPending}>
            {t('deskAccount.repost')}
          </Button>
        </form>
      ) : (
        <LoadState error={options.error} retry={() => void options.refetch()} />
      )}
    </Dialog>
  )
}

function RepostsList({ id, close }: { id: number; close: () => void }) {
  const { t } = useTranslation()
  const auth = useAuthState()
  const query = useQuery({
    queryKey: ['topic-reposts', id, auth.username],
    queryFn: () => apiRequest<{ reposts: RepostEntry[] }>({ path: '/api/v1/topics/' + id + '/reposts' })
  })
  return (
    <Dialog open title={t('deskAccount.repostsList')} onClose={close}>
      {query.data ? (
        <div className={styles.nodes}>
          {query.data.reposts.length ? (
            query.data.reposts.map((r) => (
              <Link key={r.topic_id} to={paths.topic(r.topic_id)} onClick={close}>
                u/{r.username} · {r.profile ? t('deskAccount.repostTo.profile') : 'n/' + r.node_slug} ·{' '}
                {t('deskAccount.repliesCount', { count: r.reply_count })}
              </Link>
            ))
          ) : (
            <p>{t('deskAccount.empty')}</p>
          )}
        </div>
      ) : (
        <LoadState error={query.error} retry={() => void query.refetch()} />
      )}
    </Dialog>
  )
}

export function TopicShare({ id, floor = 1, iconOnly = false }: { id: number; floor?: number; iconOnly?: boolean }) {
  const { t } = useTranslation()
  const auth = useAuthState()
  const signIn = useRequireSignIn()
  const [dialog, setDialog] = useState<'repost' | 'list' | null>(null)
  const close = () => setDialog(null)
  const copy = async () => {
    await window.nodeloc.shell.copyText(SITE_ORIGIN + '/t/' + id + (floor > 1 ? '?post=' + floor : ''))
    showToast(t('reader.linkCopied'), 'success')
  }
  return (
    <div className={styles.share} onClick={(e) => e.stopPropagation()}>
      <DropdownMenu
        portal
        trigger={({ toggle }) => (
          <button type="button" aria-label={t('deskFeed.share')} title={t('deskFeed.share')} onClick={toggle}>
            <Share2 size={16} />
            {!iconOnly && t('deskFeed.share')}
          </button>
        )}
        items={[
          { key: 'copy', label: t('reader.copyLink'), icon: <LinkIcon />, onSelect: () => void copy() },
          {
            key: 'repost',
            label: t('deskAccount.repost'),
            icon: <Repeat2 />,
            onSelect: () => {
              if (signIn()) setDialog('repost')
            }
          },
          { key: 'reposts', label: t('deskAccount.repostsList'), onSelect: () => setDialog('list') }
        ]}
      />
      {dialog === 'repost' && auth.username && (
        <RepostForm key={auth.username} username={auth.username} id={id} close={close} />
      )}
      {dialog === 'list' && <RepostsList id={id} close={close} />}
    </div>
  )
}
