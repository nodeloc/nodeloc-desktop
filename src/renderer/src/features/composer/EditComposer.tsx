import { Check } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import { isApiErrorKind } from '../../api/client'
import { useCategoryIndex, useFeatures } from '../../api/site'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { cx } from '../../lib/cx'
import { useCurrentUser } from '../account/use-session'
import form from './ComposerForm.module.css'
import { hasComposerOverlay } from './composer-overlay'
import { useComposer, type EditTarget } from './composer-store'
import { DiscardChoices, DiscardDialog } from './DiscardDialog'
import { DockFrame } from './DockFrame'
import styles from './EditComposer.module.css'
import { useComposerErrorMessage } from './errors'
import { validateLottery, type LotteryConfig } from './lottery'
import { MarkdownEditor } from './MarkdownEditor'
import topicStyles from './NewTopicDialog.module.css'
import { NodePicker } from './NodePicker'
import { tagProblem, useNodePostingRules } from './use-node-posting-rules'
import dockStyles from './ReplyDock.module.css'
import { TagInput } from './TagInput'
import { TopicExtras } from './TopicExtras'
import { editFieldsFrom, sameEditFields, useEditSource, useSaveEdit, type EditFields } from './use-edit'
import { POST_LIMITS, bodyLength, hasLegacyHiddenTags, titleLength } from './use-post-limits'
import { useSendShortcut } from './use-send-shortcut'

/**
 * Editing a post. The opening post edits in the wide dialog (title, node,
 * tags, read permission, lottery); replies edit in the dock. No drafts:
 * closing with changes asks before throwing them away.
 */
export function EditComposer({ target }: { target: EditTarget }): React.JSX.Element {
  const { t } = useTranslation()
  const close = useComposer((state) => state.close)
  const source = useEditSource(target)
  const save = useSaveEdit()
  const features = useFeatures()
  const user = useCurrentUser()
  const errorMessage = useComposerErrorMessage()
  const { hint: shortcutHint } = useSendShortcut()
  const { minTitleLength, maxPostLength } = POST_LIMITS
  const [baseline, setBaseline] = useState<EditFields | null>(null)
  const [fields, setFields] = useState<EditFields | null>(null)
  const nodes = useCategoryIndex()
  const slug = target.isFirstPost && fields?.categoryId ? nodes?.byId.get(fields.categoryId)?.slug : undefined
  const rules = useNodePostingRules(slug)
  const [editReason, setEditReason] = useState('')
  const [lottery, setLottery] = useState<LotteryConfig | null>(null)
  const [attempted, setAttempted] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [uploading, setUploading] = useState(false)
  const dirtyRef = useRef(false)
  const confirmingRef = useRef(false)

  useEffect(() => {
    if (!source.data || baseline) return
    const loaded = editFieldsFrom(source.data)
    setBaseline(loaded)
    setFields(loaded)
  }, [source.data, baseline])

  const sourceTopic = source.data?.topic
  const canAddLottery = target.isFirstPost && features?.lottery && user?.can_create_lottery &&
    sourceTopic?.mine && sourceTopic.node !== '_profile' && !sourceTopic.game_kind
  const lotteryProblem = lottery && canAddLottery ? validateLottery(lottery, fields?.title || target.topicTitle) : null
  const dirty = Boolean(fields && baseline && !sameEditFields(fields, baseline)) || lottery !== null

  useEffect(() => {
    dirtyRef.current = dirty
    confirmingRef.current = confirming
  })

  const setRaw = useCallback(
    (next: SetStateAction<string>) =>
      setFields((current) => current && { ...current, raw: typeof next === 'function' ? next(current.raw) : next }),
    []
  )
  const setField = (patch: Partial<EditFields>): void => setFields((current) => current && { ...current, ...patch })

  const submitEdit = (): void => {
    if (save.isPending || !fields || !baseline) return
    setAttempted(true)
    if (target.isFirstPost && titleLength(fields.title) < minTitleLength) {
      setNotice(null)
      return
    }
    if (lotteryProblem) {
      setNotice(t('composer.extrasInvalid'))
      return
    }
    if (target.isFirstPost && (fields.categoryId !== baseline.categoryId || fields.tags.join('\n') !== baseline.tags.join('\n'))) {
      const problem = tagProblem(fields.tags, rules.data?.posting)
      if (problem) {
        setNotice(t('composer.tags.' + problem, { count: rules.data?.posting.min_tags }))
        return
      }
    }
    if (bodyLength(editReason) > 200) {
      setNotice(t('composer.edit.reasonTooLong'))
      return
    }
    if (target.isFirstPost && titleLength(fields.title) > POST_LIMITS.maxTitleLength) {
      setNotice(t('composer.titleTooLong', { count: POST_LIMITS.maxTitleLength }))
      return
    }
    if (target.isFirstPost && bodyLength(fields.raw) < POST_LIMITS.minFirstPostLength) {
      setNotice(t('composer.bodyTooShort', { count: POST_LIMITS.minFirstPostLength }))
      return
    }
    if (!fields.raw.trim()) {
      setNotice(t('composer.emptyBody'))
      return
    }
    if (bodyLength(fields.raw) > maxPostLength) {
      setNotice(t('composer.bodyTooLong', { count: maxPostLength }))
      return
    }
    if (uploading) {
      setNotice(t('composer.waitUploads'))
      return
    }
    if (!dirty) {
      setNotice(t('composer.edit.unchanged'))
      return
    }
    if (hasLegacyHiddenTags(fields.raw) && !window.confirm(t('composer.editor.confirmLegacy'))) return
    setNotice(null)
    save.mutate({
      target,
      baseline,
      next: fields,
      editReason,
      lottery: canAddLottery ? lottery : null
    })
  }

  /** After a conflict: take the server's current version, dropping local changes. */
  const reload = async (): Promise<void> => {
    const result = await source.refetch()
    if (!result.data) return
    const loaded = editFieldsFrom(result.data)
    setBaseline(loaded)
    setFields(loaded)
    save.reset()
    setNotice(null)
  }

  // Stable: the dialog re-runs its focus handling whenever `onClose` changes.
  const requestClose = useCallback(() => {
    if (hasComposerOverlay() || confirmingRef.current) return
    if (dirtyRef.current) setConfirming(true)
    else close()
  }, [close])

  const cancelClose = useCallback(() => setConfirming(false), [])

  const saveError = save.error
  const conflict = isApiErrorKind(saveError, 'conflict')
  const message = saveError ? errorMessage(saveError) : notice
  const titleTooShort = attempted && fields !== null && titleLength(fields.title) < minTitleLength

  const loadingView = source.isError ? (
    <div className={styles.state} role="alert">
      {t('composer.edit.loadFailed', { message: errorMessage(source.error) })}
      <Button size="sm" onClick={() => void source.refetch()}>
        {t('common.retry')}
      </Button>
    </div>
  ) : (
    <div className={styles.state}>
      <Spinner size={28} />
      {t('composer.edit.loading')}
    </div>
  )

  const saveButton = (
    <Button
      className={target.isFirstPost ? undefined : dockStyles.send}
      variant="primary"
      icon={<Check strokeWidth={2.5} />}
      disabled={save.isPending || !fields}
      onClick={submitEdit}
    >
      {save.isPending ? t('composer.edit.saving') : t('composer.edit.save')}
    </Button>
  )

  const reloadButton = conflict && (
    <Button size="sm" variant="ghost" onClick={() => void reload()}>
      {t('composer.edit.reload')}
    </Button>
  )

  const reasonInput = (
    <input
      className={cx(form.input, !target.isFirstPost && styles.reason)}
      value={editReason}
      placeholder={t('composer.edit.reason')}
      aria-label={t('composer.edit.reason')}
      onChange={(event) => setEditReason(event.target.value)}
    />
  )

  const discardDialog = (
    <DiscardDialog
      open={confirming}
      onCancel={cancelClose}
      onDiscard={() => {
        setConfirming(false)
        close()
      }}
      title={t('composer.edit.discardTitle')}
      body={t('composer.edit.discardBody')}
      discardLabel={t('composer.edit.discard')}
    />
  )

  if (!target.isFirstPost) {
    return (
      <>
        <DockFrame
          heading={t('composer.edit.title', { number: target.postNumber })}
          subheading={target.topicTitle}
          sessionKey={target}
          onRequestClose={requestClose}
        >
          {(resized) =>
            fields ? (
              <>
                <MarkdownEditor
                  value={fields.raw}
                  onChange={setRaw}
                  onSubmit={submitEdit}
                  layout={resized ? 'fill' : 'auto'}
                  minHeight={96}
                  maxHeight={560}
                  autoFocus
                  previewSize="reply"
                  maxLength={maxPostLength}
                  topicId={target.topicId}
                  onUploadingChange={setUploading}
                />
                <div className={dockStyles.footer}>
                  {reasonInput}
                  {message ? (
                    <p className={dockStyles.error} role="alert">
                      {message}
                    </p>
                  ) : (
                    <span className={dockStyles.hint}>{shortcutHint}</span>
                  )}
                  {reloadButton}
                  {saveButton}
                </div>
              </>
            ) : (
              loadingView
            )
          }
        </DockFrame>
        {discardDialog}
      </>
    )
  }

  return (
    <>
      <Dialog
        open
        onClose={confirming ? cancelClose : requestClose}
        width={760}
        title={t(confirming ? 'composer.edit.discardTitle' : 'composer.edit.titleFirst')}
        footer={confirming ? <DiscardChoices onCancel={cancelClose} onDiscard={close} discardLabel={t('composer.edit.discard')} /> :
          <>
            <span className={topicStyles.footerNote}>
              {message ? (
                <span className={topicStyles.error} role="alert">
                  {message}
                </span>
              ) : (
                shortcutHint
              )}
              {reloadButton}
            </span>
            {saveButton}
          </>
        }
      >
        {confirming && <p>{t('composer.edit.discardBody')}</p>}
        <div hidden={confirming}>{fields ? (
          <div className={topicStyles.form}>
            {(
              <div className={topicStyles.field}>
                <label className={topicStyles.label} htmlFor="composer-edit-node">
                  {t('composer.topic.node')}
                </label>
                <NodePicker id="composer-edit-node" value={fields.categoryId} onChange={(id) => setField({ categoryId: id })} />
              </div>
            )}

            <div className={topicStyles.field}>
              <label className={topicStyles.label} htmlFor="composer-edit-title">
                {t('composer.topic.titleLabel')}
              </label>
              <input
                id="composer-edit-title"
                className={cx(topicStyles.titleInput, titleTooShort && topicStyles.invalid)}
                value={fields.title}

                autoComplete="off"
                aria-invalid={titleTooShort}
                onChange={(event) => setField({ title: event.target.value })}
              />
              {titleTooShort && (
                <p className={topicStyles.fieldError}>{t('composer.topic.titleTooShort', { count: minTitleLength })}</p>
              )}
            </div>

            {(
              <TagInput value={fields.tags} onChange={(tags) => setField({ tags })} node={slug} allowed={rules.data?.posting.tags_restricted ? rules.data.posting.tag_options : undefined} />
            )}

            <MarkdownEditor
              value={fields.raw}
              onChange={setRaw}
              onSubmit={submitEdit}
              minHeight={240}
              maxHeight={460}
              previewSize="body"
              maxLength={maxPostLength}
              topicId={target.topicId}
              onUploadingChange={setUploading}
            />

            {(
              <TopicExtras
                readPermission={fields.readPermission}
                onReadPermissionChange={(value) => setField({ readPermission: value })}
                lottery={canAddLottery ? lottery : null}
                onLotteryChange={canAddLottery ? setLottery : undefined}
                lotteryProblem={
                  attempted && lotteryProblem ? t(`composer.lottery.errors.${lotteryProblem.key}`) : null
                }
                maxReadTier={source.data?.topic?.max_trust_level ?? user?.trust_level ?? 0}
              />
            )}

            {reasonInput}
          </div>
        ) : (
          loadingView
        )}</div>
      </Dialog>
    </>
  )
}
