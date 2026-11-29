import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FilePenLine, FileText, Mail, MessageCircle, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useOpenLink } from '../../lib/open-link'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button, IconButton } from '../../components/Button'
import { Spinner } from '../../components/Spinner'
import { formatRelativeTime } from '../../lib/format'
import { paths } from '../../lib/routes'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { useComposer } from '../composer/composer-store'
import { accountTopicDrafts, replyDraftKey, useDrafts } from '../composer/drafts-store'
import {
  deleteServerDraft,
  draftString,
  NEW_MESSAGE_DRAFT_KEY,
  NEW_TOPIC_DRAFT_KEY,
  waitForDraftWrites,
  type DraftData
} from '../composer/use-server-draft'
import { ComposeTopicButton } from './TopicList'
import shell from './TopicList.module.css'
import styles from './PersonalPages.module.css'

interface Entry {
  key: string
  data: DraftData
  updated_at: string
  publish_at?: string | null
  local?: boolean
}
interface Drafts {
  drafts: Entry[]
  lifetime_days: number
}
function kindOf(key: string) {
  if (key === NEW_MESSAGE_DRAFT_KEY) return 'message'
  if (/^topic:\d+$/.test(key)) return 'reply'
  if (key === NEW_TOPIC_DRAFT_KEY || key.startsWith('new_topic:')) return 'topic'
  return 'other'
}

function localDrafts(cloud: Entry[], local: ReturnType<typeof useDrafts.getState>, username?: string): Entry[] {
  const keys = new Set(cloud.map((row) => row.key))
  const merged = [...cloud]
  const append = (key: string, data: DraftData, date: number) => {
    if (!keys.has(key)) merged.push({ key, data, updated_at: new Date(date).toISOString(), local: true })
  }
  const own = accountTopicDrafts(local, username)
  const topics = { ...own.namedTopics, [NEW_TOPIC_DRAFT_KEY]: own.topic }
  for (const [key, draft] of Object.entries(topics))
    if (draft && (draft.raw.trim() || draft.title.trim() || draft.topicType === 'poll'))
      append(key, { title: draft.title, raw: draft.raw }, draft.updatedAt)
  if (local.message)
    append(NEW_MESSAGE_DRAFT_KEY, { title: local.message.title, raw: local.message.raw }, local.message.updatedAt)
  for (const [key, draft] of Object.entries(local.replies)) {
    const [id, floor] = key.split(':').map(Number)
    append('topic:' + id, { raw: draft.raw, reply_to: floor }, draft.updatedAt)
  }
  return merged.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
}

export function DraftsPage() {
  const { t, i18n } = useTranslation()
  const auth = useAuthState()
  const signedIn = auth.status === 'signedIn'
  const signIn = useRequireSignIn()
  const navigate = useNavigate()
  const openLink = useOpenLink()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const local = useDrafts()
  const session = useComposer((s) => s.session)
  const previous = useRef(session)
  const [kind, setKind] = useState('all')
  const draftKey = ['desk-drafts', auth.username]
  const drafts = useQuery({
    queryKey: draftKey,
    enabled: signedIn,
    staleTime: 0,
    queryFn: async () => {
      await waitForDraftWrites()
      return apiRequest<Drafts>({ path: '/api/v1/drafts', expectedUsername: auth.username })
    }
  })
  useEffect(() => {
    if (previous.current && !session) void client.invalidateQueries({ queryKey: ['desk-drafts'] })
    previous.current = session
  }, [client, session])
  const rows = signedIn ? localDrafts(drafts.data?.drafts ?? [], local, auth.username) : []
  const resume = (row: Entry) => {
    const state = useComposer.getState()
    const kind = kindOf(row.key)
    if (kind === 'topic') {
      if (row.publish_at || (row.data.kind && row.data.kind !== 'text' && row.data.kind !== 'poll')) {
        openLink('/new?draft=' + encodeURIComponent(row.key))
      } else state.openNewTopic({ draftKey: row.key })
    } else if (kind === 'message') state.openMessage()
    else if (kind === 'reply') {
      const topicId = Number(row.key.slice(6))
      const replyToPostNumber = Number(row.data.reply_to ?? row.data.reply_to_post_number) || undefined
      const topicTitle = draftString(row.data.topic_title) || '#' + topicId
      void navigate(paths.topic(topicId, replyToPostNumber))
      state.openReply({ topicId, topicTitle, replyToPostNumber })
    }
  }
  const remove = useMutation({
    mutationFn: async (row: Entry) => {
      if (!row.local) await deleteServerDraft(row.key, undefined, kindOf(row.key) === 'topic' ? auth.username : undefined)
      if (kindOf(row.key) === 'topic') local.clearTopic(row.key, auth.username)
      if (kindOf(row.key) === 'message') local.clearMessage()
      if (kindOf(row.key) === 'reply')
        local.clearReply(
          replyDraftKey({
            topicId: Number(row.key.slice(6)),
            replyToPostNumber: Number(row.data.reply_to ?? row.data.reply_to_post_number) || undefined
          })
        )
      client.setQueryData<Drafts>(
        draftKey,
        (old) => old && { ...old, drafts: old.drafts.filter((d) => d.key !== row.key) }
      )
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: draftKey })
  })
  const filtered = rows.filter((row) => kind === 'all' || kindOf(row.key) === kind)
  return (
    <section className={shell.page}>
      <header className={shell.toolbar}>
        <h1 className={shell.title}>
          <FilePenLine />
          {t('deskFeed.drafts')}
        </h1>
        <span className={shell.subtitle}>{t('deskFeed.draftsNote')}</span>
        <div className={shell.actions}>
          <ComposeTopicButton />
        </div>
      </header>
      <div className={shell.nav}>
        {[
          ['all', 'all'],
          ['topic', 'topics'],
          ['reply', 'comments'],
          ...(rows.some((row) => kindOf(row.key) === 'message') ? [['message', 'privateMessage']] : [])
        ].map(([value, label]) => (
          <button className={shell.tab} key={value} aria-pressed={kind === value} onClick={() => setKind(value)}>
            {t('deskFeed.' + label)}
            {value === 'all' && signedIn ? ' ' + rows.length : ''}
          </button>
        ))}
      </div>
      {!signedIn ? (
        <div className={styles.state}>
          <Button onClick={() => signIn()}>{t('deskFeed.noAccess')}</Button>
        </div>
      ) : (
        <div className={shell.scroller}>
          {drafts.isPending && !rows.length && (
            <div className={styles.state}>
              <Spinner />
            </div>
          )}
          {(remove.error || drafts.error) && (
            <div className={styles.state} role="alert">
              {describe(remove.error ?? drafts.error)}
              <Button onClick={() => void drafts.refetch()}>{t('common.retry')}</Button>
            </div>
          )}
          {!filtered.length && !drafts.isPending && !drafts.isError && (
            <div className={styles.state}>{t('deskFeed.emptyDrafts')}</div>
          )}
          {filtered.map((row) => {
            const data = row.data
            const kind = kindOf(row.key)
            const raw = draftString(data.raw ?? data.reply)
            const title =
              draftString(data.title ?? data.topic_title) || raw.trim().split('\n')[0] || t('deskFeed.draftTitle')
            const floor = Number(data.reply_to ?? data.reply_to_post_number) || 0
            return (
              <article key={row.key + ':' + floor} className={styles.row}>
                <span className={styles.symbol}>
                  {kind === 'reply' ? (
                    <MessageCircle size={19} />
                  ) : kind === 'message' ? (
                    <Mail size={19} />
                  ) : (
                    <FileText size={19} />
                  )}
                </span>
                <div className={styles.copy}>
                  <strong>{title}</strong>
                  <small>
                    {[
                      data.node ? 'n/' + draftString(data.node) : '',
                      t('deskFeed.chars', { count: [...raw].length }),
                      t('deskFeed.savedWhen', { when: formatRelativeTime(row.updated_at, i18n.language) })
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </div>
                {kind !== 'other' && (
                  <button className={styles.action} onClick={() => resume(row)}>
                    {t('deskFeed.resume')}
                  </button>
                )}
                <IconButton
                  label={t('deskFeed.deleteDraft')}
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(t('deskFeed.confirmDraftDelete'))) remove.mutate(row)
                  }}
                >
                  <Trash2 />
                </IconButton>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
