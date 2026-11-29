import { newTrade, validTrade, tradeDraft, readTradeDraft } from './trade'
import { TradeFields } from './TradeFields'
import { ChartColumn, Gift, SendHorizontal, Wallet } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import { useCategoryIndex, useFeatures } from '../../api/site'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { cx } from '../../lib/cx'
import { useAuthState, useCurrentUser } from '../account/use-session'
import { hasComposerOverlay } from './composer-overlay'
import { useComposer, type NewTopicOptions } from './composer-store'
import { DiscardChoices } from './DiscardDialog'
import { selectTopicDraft, useDrafts } from './drafts-store'
import { DraftStatus } from './DraftStatus'
import { useComposerErrorMessage } from './errors'
import { defaultLottery, validateLottery } from './lottery'
import { MarkdownEditor, type MarkdownEditorHandle } from './MarkdownEditor'
import styles from './NewTopicDialog.module.css'
import { NodePicker } from './NodePicker'
import { tagProblem, useNodePostingRules } from './use-node-posting-rules'
import { readGate, readPermission } from './read-permission'
import { defaultRedEnvelope, validateRedEnvelope } from './red-envelope'
import { TagInput } from './TagInput'
import { TopicExtras } from './TopicExtras'
import { TopicPollPanel } from './TopicPollPanel'
import { newTopicPoll, readTopicPoll, topicPollBody, topicPollDraft, topicPollProblem } from './topic-poll'
import { POST_LIMITS, bodyLength, hasLegacyHiddenTags, titleLength } from './use-post-limits'
import { useSubmitTopic } from './use-publish'
import { useSendShortcut } from './use-send-shortcut'
import { draftString, NEW_TOPIC_DRAFT_KEY, useServerDraft } from './use-server-draft'

/**
 * New topic: node, title, body and topic options in a wide dialog.
 * Everything is kept in a local draft, so closing loses nothing unless discarded.
 */
export function NewTopicDialog({ options }: { options: NewTopicOptions }): React.JSX.Element {
  const { t } = useTranslation()
  const close = useComposer((state) => state.close)
  const index = useCategoryIndex()
  const features = useFeatures()
  const user = useCurrentUser()
  const { username } = useAuthState()
  const draftKey = options.draftKey ?? NEW_TOPIC_DRAFT_KEY
  const draft = useDrafts(state => selectTopicDraft(state,draftKey,username))
  const currentDraft = useCallback(() => selectTopicDraft(useDrafts.getState(),draftKey,username), [draftKey,username])
  const updateTopic = useCallback((change: Parameters<ReturnType<typeof useDrafts.getState>['updateTopic']>[0]) =>
    useDrafts.getState().updateTopic(change,draftKey,username), [draftKey,username])
  const clearTopic = useCallback(() => useDrafts.getState().clearTopic(draftKey,username), [draftKey,username])
  const submit = useSubmitTopic()
  const errorMessage = useComposerErrorMessage()
  const { hint: shortcutHint } = useSendShortcut()
  const { minTitleLength, maxPostLength } = POST_LIMITS
  const [attempted, setAttempted] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [step, setStep] = useState<'edit' | 'discard'>('edit')
  const toEditor = () => { setStep('edit'); editor.current?.focus() }
  const [uploading, setUploading] = useState(false)
  const titleInput = useRef<HTMLInputElement>(null)
  const editor = useRef<MarkdownEditorHandle>(null)
  const indexRef = useRef(index)
  const appliedOptions = useRef<NewTopicOptions | null>(null)

  const title = draft?.title ?? ''
  const raw = draft?.raw ?? ''
  const categoryId = draft?.categoryId
  const node = categoryId ? index?.byId.get(categoryId) : undefined
  const rules = useNodePostingRules(node?.slug)
  const template = rules.data?.topic_template ?? ''
  const lastTemplate = useRef('')
  useEffect(() => {
    if (!categoryId || !rules.data) return
    lastTemplate.current = template
    const current = currentDraft()
    if (template && current?.categoryId === categoryId && !current.raw.trim()) {
      updateTopic(() => ({ raw: template }))
    }
  }, [categoryId, rules.data, template, updateTopic])

  // Older drafts stored enabled attachments directly, including the combination of lottery and envelope.
  const active = draft?.topicType
  const trade = !active || active === 'trade' ? draft?.trade ?? null : null
  const poll = active === 'poll' ? draft?.poll : undefined
  const profileTopic = node?.slug === '_profile'
  const lottery = !active || active === 'lottery' ? draft?.lottery ?? null : null
  const redEnvelope = !active || active === 'redEnvelope' ? draft?.redEnvelope ?? null : null
  const canAddLottery = !profileTopic && features?.lottery && user?.can_create_lottery
  const canAddEnvelope = !profileTopic && features?.red_envelope
  const lotteryProblem = lottery && (canAddLottery ? validateLottery(lottery, title) : { key: 'unavailable' })
  const redEnvelopeProblem = redEnvelope && (canAddEnvelope ? validateRedEnvelope(redEnvelope, user?.gamification_score) : 'unavailable')

  // An untouched node template isn't worth a server draft.
  const bodyWorthSaving = raw.trim() !== '' && raw.trim() !== template.trim()
  const serverDraft = useServerDraft({
    draftKey, expectedUsername: username,
    data:
      title.trim() || bodyWorthSaving || poll
        ? { raw, title, node: node?.slug, node_name: node?.name, tags: draft?.tags ?? [],
            ...tradeDraft(trade), ...(poll ? topicPollDraft(poll) : {}), ...readGate(draft?.readPermission) }
        : null,
    restore: (data) => {
      updateTopic((current) => ({
        title: draftString(data.title),
        raw: draftString(data.raw ?? data.poll_note ?? data.reply),
        poll: readTopicPoll(data), topicType: data.kind === 'poll' ? 'poll' : data.kind === 'trade' ? 'trade' : 'standard',
        trade: readTradeDraft(data),
        readPermission: readPermission(data.min_trust_level, data.login_only),
        categoryId: indexRef.current?.bySlug.get(draftString(data.node))?.id ?? (typeof data.categoryId === 'number' ? data.categoryId : current.categoryId),
        tags: Array.isArray(data.tags) ? data.tags.filter((tag): tag is string => typeof tag === 'string') : current.tags
      }))
      return true
    },
    isLocalEmpty: () => {
      const current = currentDraft()
      const body = current?.raw.trim() ?? ''
      return current?.topicType !== 'poll' && !current?.title.trim() && (body === '' || body === lastTemplate.current.trim())
    }
  })

  useEffect(() => {
    indexRef.current = index
  })

  /** Picks a node and fills its template into an empty body (or swaps an untouched template). */
  const chooseNode = useCallback(
    (id: number) => {
      updateTopic((current) => {
        if (current.categoryId === id) return { categoryId: id }
        return { categoryId: id, raw: current.raw.trim() === lastTemplate.current.trim() ? '' : current.raw }
      })
    },
    [updateTopic]
  )

  // Once per `openNewTopic` call, when node data is available: apply the preselected node.
  useEffect(() => {
    if (!index || appliedOptions.current === options) return
    appliedOptions.current = options
    if (options.trade) updateTopic(current => ({trade: current.trade ?? newTrade, topicType: 'trade'}))
    const id = options.categoryId ?? currentDraft()?.categoryId
    if (id) chooseNode(id)
  }, [index, options, chooseNode])

  useEffect(() => {
    // The dialog focuses its first control (the node picker); with a node already chosen, start at the title.
    const frame = requestAnimationFrame(() => {
      if (options.categoryId ?? currentDraft()?.categoryId) titleInput.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [options])

  const setRaw = useCallback(
    (next: SetStateAction<string>) =>
      updateTopic((current) => ({ raw: typeof next === 'function' ? next(current.raw) : next })),
    [updateTopic]
  )

  const publish = async (): Promise<void> => {
    if (serverDraft.paused || submit.isPending) return
    const current = currentDraft()
    setAttempted(true)
    const selectedNode = current?.categoryId ? index?.byId.get(current.categoryId) : undefined
    if (!current || !selectedNode || titleLength(current.title) < minTitleLength) {
      setNotice(null)
      return
    }
    if (rules.isError) {
      setNotice(errorMessage(rules.error))
      return
    }
    const problem = tagProblem(current.tags ?? [], rules.data?.posting)
    if (problem) {
      setNotice(t('composer.tags.' + problem, { count: rules.data?.posting.min_tags }))
      return
    }
    if (trade && (!validTrade(trade) || !user?.can_create_trade || profileTopic)) {
      setNotice(t('deskAccount.invalidTrade'))
      return
    }
    if (lotteryProblem || redEnvelopeProblem) {
      setNotice(t('composer.extrasInvalid'))
      return
    }
    if (titleLength(current.title) > POST_LIMITS.maxTitleLength) {
      setNotice(t('composer.titleTooLong', { count: POST_LIMITS.maxTitleLength }))
      return
    }
    const activePoll = current.topicType === 'poll' ? current.poll : undefined
    if (activePoll && topicPollProblem(activePoll, current.raw)) {
      setNotice(null)
      return
    }
    const body = activePoll ? topicPollBody(current.raw, activePoll) : current.raw
    if (bodyLength(body) < POST_LIMITS.minFirstPostLength) {
      setNotice(t('composer.bodyTooShort', { count: POST_LIMITS.minFirstPostLength }))
      return
    }
    if (bodyLength(body) > maxPostLength) {
      setNotice(t('composer.bodyTooLong', { count: maxPostLength }))
      return
    }
    if (uploading) {
      setNotice(t('composer.waitUploads'))
      return
    }
    if (hasLegacyHiddenTags(current.raw) && !window.confirm(t('composer.editor.confirmLegacy'))) return
    setNotice(null)
    if (!(await serverDraft.cancel())) return
    submit.mutate(
      {
        draftKey, expectedUsername: username,
        node: selectedNode.slug,
        title: current.title.trim(),
        raw: body,
        tags: current.tags,
        readPermission: current.readPermission ?? null,
        trade,
        lottery,
        redEnvelope
      },
      { onError: () => serverDraft.resume() }
    )
  }

  const requestClose = useCallback(() => {
    // Close an editor step before offering to leave the draft.
    if (step !== 'edit') { toEditor(); return }
    if (hasComposerOverlay()) return
    const current = currentDraft()
    const template = lastTemplate.current.trim()
    const body = current?.raw.trim() ?? ''
    const dirty = current?.topicType === 'poll' || Boolean(current?.title.trim()) || (body !== '' && body !== template)
    if (dirty) setStep('discard')
    else close()
  }, [close,currentDraft,step])

  const chooseType = (kind: 'standard' | 'poll' | 'lottery' | 'redEnvelope' | 'trade'): void => {
    updateTopic(current => ({
      topicType: kind,
      ...(kind === 'poll' && !current.poll ? { poll: newTopicPoll() } : {}),
      ...(kind === 'lottery' && !current.lottery ? { lottery: defaultLottery() } : {}),
      ...(kind === 'redEnvelope' && !current.redEnvelope ? { redEnvelope: defaultRedEnvelope() } : {}),
      ...(kind === 'trade' && !current.trade ? { trade: newTrade } : {})
    }))
    setNotice(null)
    setAttempted(false)
  }

  const nodeMissing = attempted && !categoryId
  const titleTooShort = attempted && titleLength(title) < minTitleLength
  const message = submit.error ? errorMessage(submit.error) : notice
  const pollProblem = poll && topicPollProblem(poll, raw)

  return (
    <>
      <Dialog
        open
        onClose={requestClose}
        width={780}
        title={step === 'edit' ? <span className={styles.dialogTitle}>{t('composer.topic.title')}<DraftStatus sync={serverDraft} /></span>
          : t('composer.discard.title')}
        footer={step === 'discard' ? <DiscardChoices
          onCancel={toEditor} onKeep={close} onDiscard={() => { clearTopic(); void serverDraft.discard(); close() }} /> : <>
            <span className={styles.footerNote}>
              {message ? (
                <span className={styles.error} role="alert">
                  {message}
                </span>
              ) : (
                shortcutHint
              )}
            </span>
            <Button variant="ghost" onClick={() => editor.current?.preview()}>{t('composer.editor.preview')}</Button>
            <Button onClick={close}>{t('composer.discard.keep')}</Button>
            <Button variant="primary" icon={<SendHorizontal fill="currentColor" />} disabled={serverDraft.paused || submit.isPending} onClick={publish}>
              {(serverDraft.paused || submit.isPending) ? t('composer.topic.publishing') : t('composer.topic.publish')}
            </Button>
          </>
        }
      >
        {step === 'discard' && <p>{t('composer.discard.body')}</p>}
        <div hidden={step !== 'edit'}><div className={styles.form} data-topic-compose>
          <div className={styles.destination}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="composer-node">
                {t('composer.topic.node')}
              </label>
              <NodePicker
                id="composer-node"
                value={categoryId}
                onChange={(id) => {
                  chooseNode(id)
                  requestAnimationFrame(() => titleInput.current?.focus())
                }}
                invalid={nodeMissing}
              />
              {nodeMissing && <p className={styles.fieldError}>{t('composer.topic.nodeRequired')}</p>}
            </div>

            <TagInput value={draft?.tags ?? []} onChange={(tags) => updateTopic(() => ({ tags }))} node={node?.slug} allowed={rules.data?.posting.tags_restricted ? rules.data.posting.tag_options : undefined} />
          </div>
          <div className={styles.field}>
            <span className={styles.label}>{t('composer.topic.type')}</span>
            <div className={styles.types}>
              <button type="button" aria-pressed={!poll && !lottery && !redEnvelope && !trade} onClick={() => chooseType('standard')}>{t('composer.topic.standard')}</button>
              {canAddLottery && <button type="button" aria-pressed={Boolean(lottery)} onClick={() => chooseType('lottery')}><Gift />{t('composer.lottery.title')}</button>}
              <button type="button" aria-pressed={Boolean(poll)} onClick={() => chooseType('poll')}><ChartColumn />{t('composer.topic.poll')}</button>
              {canAddEnvelope && <button type="button" aria-pressed={Boolean(redEnvelope)} onClick={() => chooseType('redEnvelope')}><Wallet />{t('composer.redEnvelope.title')}</button>}
              {!profileTopic && user?.can_create_trade && <button type="button" aria-pressed={!!trade} onClick={() => chooseType('trade')}>{t('discover.trade')}</button>}
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="composer-title">
              {t('composer.topic.titleLabel')}
            </label>
            <input
              id="composer-title"
              ref={titleInput}
              className={cx(styles.titleInput, titleTooShort && styles.invalid)}
              value={title}
              placeholder={node?.topic_title_placeholder || t('composer.topic.titlePlaceholder')}
              autoComplete="off"
              aria-invalid={titleTooShort}
              onChange={(event) => updateTopic(() => ({ title: event.target.value }))}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                event.preventDefault()
                if (event.ctrlKey || event.metaKey) publish()
                else editor.current?.focus()
              }}
            />
            {titleTooShort && <p className={styles.fieldError}>{t('composer.topic.titleTooShort', { count: minTitleLength })}</p>}
          </div>

          <div className={styles.field}>
            <span className={styles.label}>{t('composer.topic.bodyLabel')}</span>
            <MarkdownEditor
              ref={editor}
              value={raw}
              previewValue={poll && !pollProblem ? topicPollBody(raw, poll) : undefined}
              onChange={setRaw}
              placeholder={t(poll ? 'composer.topicPoll.bodyPlaceholder' : 'composer.topic.bodyPlaceholder')}
              onOpenPoll={() => {
                if (!poll) chooseType('poll')
                requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-topic-poll] input[name="poll_option"]')?.focus())
              }}
              onSubmit={publish}
              minHeight={182}
              maxHeight={460}
              previewSize="body"
              maxLength={maxPostLength}
              onUploadingChange={setUploading}
            />

          </div>
          {poll && <TopicPollPanel value={poll} onChange={next => updateTopic(() => ({ poll: next }))}
            error={attempted && pollProblem ? t(pollProblem, { count: 20 }) : null} />}
          {trade && <TradeFields value={trade} onChange={value => updateTopic(() => ({ trade: value }))} />}
          <div id="topic-extras">
            <TopicExtras
              showAddButtons={false}
              readPermission={draft?.readPermission ?? null}
              onReadPermissionChange={(value) => updateTopic(() => ({ readPermission: value }))}
              lottery={lottery}
              onLotteryChange={canAddLottery || lottery ? (next) => updateTopic(() => ({ lottery: next })) : undefined}
              lotteryProblem={attempted && lotteryProblem ? t(`composer.lottery.errors.${lotteryProblem.key}`) : null}
              maxReadTier={user?.can_see_hidden ? 8 : (user?.trust_level ?? 0)}
              redEnvelope={redEnvelope}
              onRedEnvelopeChange={canAddEnvelope || redEnvelope ? (next) => updateTopic(() => ({ redEnvelope: next })) : undefined}
              redEnvelopeProblem={attempted && redEnvelopeProblem ? t(`composer.redEnvelope.errors.${redEnvelopeProblem}`) : null}
            />
          </div>
        </div></div>
      </Dialog>
    </>
  )
}
