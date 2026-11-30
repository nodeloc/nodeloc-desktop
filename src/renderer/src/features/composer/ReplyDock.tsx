import { Maximize2, Plus, SendHorizontal } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { CompactInputTools, insertAtCaret } from './CompactInputTools'
import { useUploads } from './use-uploads'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import { useComposer, type ReplyTarget } from './composer-store'
import { DiscardDialog } from './DiscardDialog'
import { DockFrame } from './DockFrame'
import { replyDraftKey, useDrafts } from './drafts-store'
import { DraftStatus } from './DraftStatus'
import { useComposerErrorMessage } from './errors'
import { appendBlock, quoteBlock } from './markdown-actions'
import { MarkdownEditor } from './MarkdownEditor'
import { pasteUploads } from './paste-uploads'
import styles from './ReplyDock.module.css'
import { POST_LIMITS, bodyLength, hasLegacyHiddenTags } from './use-post-limits'
import { useSubmitReply } from './use-publish'
import { useSendShortcut } from './use-send-shortcut'
import { draftString, topicDraftKey, useServerDraft } from './use-server-draft'

/** Targets whose quote is already in the draft: each `openReply` call adds its quote once. */
const appliedQuotes = new WeakSet<ReplyTarget>()

/**
 * The reply composer, docked under the main column so the thread stays
 * readable above it. Text lives in a local draft per topic and reply target,
 * synced to the topic's server draft.
 */
export function ReplyDock({ target, compactDone }: { target: ReplyTarget; compactDone?: () => void }): React.JSX.Element {
  const openFull = useComposer(state => state.openReply)
  const { t } = useTranslation()
  const close = useComposer((state) => state.close)
  const key = replyDraftKey(target)
  const raw = useDrafts((state) => state.replies[key]?.raw ?? '')
  const setReply = useDrafts((state) => state.setReply)
  const clearReply = useDrafts((state) => state.clearReply)
  const submit = useSubmitReply()
  const resetSubmit = submit.reset
  const errorMessage = useComposerErrorMessage()
  const { hint: shortcutHint } = useSendShortcut()
  const { maxPostLength } = POST_LIMITS
  const [confirming, setConfirming] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const onChange = useCallback((next: SetStateAction<string>) => setReply(key, next), [key, setReply])
  const quickInput = useRef<HTMLTextAreaElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const quickUploads = useUploads({ update: onChange, insertPlaceholders: lines => insertAtCaret(quickInput.current, '\n' + lines.join('\n') + '\n', onChange) })

  useEffect(() => {
    const quote = target.quote
    if (!quote || appliedQuotes.has(target)) return
    appliedQuotes.add(target)
    setReply(key, (current) => appendBlock(current, quoteBlock(quote, target.topicId)))
  }, [target, key, setReply])

  useEffect(() => {
    setNotice(null)
    resetSubmit()
  }, [key, resetSubmit])

  const replyTo = target.replyToPostNumber ?? null
  const serverDraft = useServerDraft({
    draftKey: topicDraftKey(target.topicId),
    data: raw.trim() ? { raw, topic_title: target.topicTitle, topic_id: target.topicId, reply_to: replyTo } : null,
    restore: (data) => {
      // One server draft per topic: restore it only into the reply it was written for.
      const savedReplyTo = Number(data.reply_to ?? data.reply_to_post_number) || null
      const text = draftString(data.raw ?? data.reply)
      if ((data.action !== undefined && data.action !== 'reply') || savedReplyTo !== replyTo || !text.trim()) return false
      setReply(key, text)
      return true
    },
    isLocalEmpty: () => !useDrafts.getState().replies[key]?.raw.trim()
  })

  const send = async (): Promise<void> => {
    if (serverDraft.paused || submit.isPending) return
    const text = useDrafts.getState().replies[key]?.raw ?? ''
    if (!text.trim()) {
      setNotice(t('composer.emptyBody'))
      return
    }
    if (bodyLength(text) > maxPostLength) {
      setNotice(t('composer.bodyTooLong', { count: maxPostLength }))
      return
    }
    if (uploading || quickUploads.busy) {
      setNotice(t('composer.waitUploads'))
      return
    }
    if (hasLegacyHiddenTags(text) && !window.confirm(t('composer.editor.confirmLegacy'))) return
    setNotice(null)
    if (!(await serverDraft.cancel())) return
    submit.mutate({ target, raw: text }, { onError: () => serverDraft.resume(), onSuccess: () => compactDone?.() })
  }

  const requestClose = (): void => {
    if (useDrafts.getState().replies[key]?.raw.trim()) setConfirming(true)
    else close()
  }

  const cancelClose = useCallback(() => setConfirming(false), [])

  const heading = target.replyToUsername
    ? t('composer.reply.titleUser', { username: target.replyToUsername })
    : t('composer.reply.title', { title: target.topicTitle })
  const message = submit.error ? errorMessage(submit.error) : notice
  if (compactDone) return <div className={styles.quick}>
    <div className={styles.quickField}>
      <button type="button" aria-label={t('chat.composer.attach')} onClick={() => files.current?.click()}><Plus /></button>
      <input ref={files} type="file" hidden multiple onChange={e => { quickUploads.add(Array.from(e.target.files ?? [])); e.target.value = '' }} />
      <textarea ref={quickInput} autoFocus aria-label={t('reader.writeComment')} placeholder={t('reader.writeComment')} rows={1} value={raw}
        onPaste={event => pasteUploads(event, quickUploads.add)}
        onChange={event => onChange(event.target.value)} onKeyDown={event => {
          if (event.key === 'Escape') { compactDone(); return }
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
            event.preventDefault(); void send()
          }
        }} />
      <CompactInputTools insert={value => insertAtCaret(quickInput.current, value, onChange)} upload={quickUploads.add} />
      <button type="button" aria-label={t('reader.expand')} onClick={() => openFull(target)}><Maximize2 /></button>
      <button type="button" aria-label={t('reader.reply')} disabled={submit.isPending || quickUploads.busy || serverDraft.paused || !raw.trim()} onClick={() => void send()}><SendHorizontal /></button>
    </div>
    {message && <p role="alert">{message}</p>}
    {quickUploads.items.filter(item => item.status === 'failed').map(item => <p key={item.id} role="alert">{item.error}
      <Button size="sm" onClick={() => quickUploads.retry(item.id)}>{t('common.retry')}</Button></p>)}
    {serverDraft.status === 'conflict' && <DraftStatus sync={serverDraft} />}
  </div>

  return (
    <>
      <DockFrame
        heading={heading}
        subheading={target.replyToUsername ? target.topicTitle : undefined}
        sessionKey={target}
        onRequestClose={requestClose}
      >
        {(resized) => (
          <>
            <MarkdownEditor
              key={key}
              value={raw}
              onChange={onChange}
              placeholder={t('composer.reply.placeholder')}
              onSubmit={send}
              layout={resized ? 'fill' : 'auto'}
              minHeight={96}
              maxHeight={560}
              autoFocus
              previewSize="reply"
              maxLength={maxPostLength}
              topicId={target.topicId}
              onUploadingChange={setUploading}
            />
            <div className={styles.footer}>
              {message ? (
                <p className={styles.error} role="alert">
                  {message}
                </p>
              ) : (
                <span className={styles.hint}>{shortcutHint}</span>
              )}
              <DraftStatus sync={serverDraft} />
              <Button
                className={styles.send}
                variant="primary"
                icon={<SendHorizontal fill="currentColor" />}
                disabled={serverDraft.paused || submit.isPending}
                onClick={send}
              >
                {(serverDraft.paused || submit.isPending) ? t('composer.reply.sending') : t('composer.reply.send')}
              </Button>
            </div>
          </>
        )}
      </DockFrame>

      <DiscardDialog
        open={confirming}
        onCancel={cancelClose}
        onKeep={() => {
          setConfirming(false)
          close()
        }}
        onDiscard={() => {
          setConfirming(false)
          clearReply(key)
          void serverDraft.discard()
          close()
        }}
      />
    </>
  )
}
