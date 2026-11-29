import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import type { ReferenceKind } from '@shared/site-views'
import { SITE_ORIGIN } from '@shared/site'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Spinner } from '../../components/Spinner'
import { showToast } from '../../components/toast-store'
import { useOpenLink } from '../../lib/open-link'
import { useAuthState } from '../account/use-session'
import { useSignInDialog } from '../account/sign-in-store'
import { userPath } from '../profile/use-profile'
import { useFollowUser } from '../profile/use-follow'
import { useTagFollow } from '../discover/tag-catalog'
import { referenceCardKey, refreshUserBlock } from './reference-card-key'
import { ReferenceStatusDialog } from './ReferenceStatusDialog'
import { referenceCardFragment } from './reference-card-fragment'
import './ReferenceCards.css'

type Target = { anchor: HTMLAnchorElement; viewer: string | null; kind: ReferenceKind; name: string; node?: string }
const size = { user: [376, 500], node: [344, 420], tag: [308, 330] }

function trigger(target: EventTarget | null): HTMLAnchorElement | null {
  return target instanceof Element ? target.closest('a[data-post-reference][aria-haspopup="dialog"]') : null
}

/** One floating preview per window, including replies added as the thread scrolls. */
export function ReferenceCards() {
  const location = useLocation()
  const auth = useAuthState()
  const username = auth.status === 'signedIn' ? auth.username ?? null : null
  const [target, setTarget] = useState<Target>()
  const [editingStatus, setEditingStatus] = useState<string>()
  const box = useRef<HTMLDivElement>(null)
  const dismiss = useRef<() => void>(() => {})
  useEffect(() => {
    let pending: number | undefined
    let leaving: number | undefined
    let active: HTMLAnchorElement | null = null
    let wanted: HTMLAnchorElement | null = null
    let focusReturn = false
    function close() {
      clearTimeout(pending)
      clearTimeout(leaving)
      wanted = active = null
      setTarget(undefined)
    }
    function want(anchor: HTMLAnchorElement) {
      clearTimeout(leaving)
      if (anchor === wanted || anchor === active) return
      clearTimeout(pending)
      wanted = anchor
      pending = window.setTimeout(() => {
        wanted = null
        if (!anchor.isConnected) return
        const kind = anchor.dataset.postReference as ReferenceKind
        const name = anchor.dataset.referenceName
        if (!Object.hasOwn(size, kind) || !name) return
        active = anchor
        setTarget({ viewer: username, kind, name, anchor, node: anchor.closest<HTMLElement>('[data-reference-node]')?.dataset.referenceNode })
      }, active ? 260 : 450)
    }
    dismiss.current = close
    function over(event: PointerEvent | FocusEvent) {
      if (event instanceof PointerEvent && event.pointerType && event.pointerType !== 'mouse') return
      if (event.target instanceof Node && box.current?.contains(event.target)) { clearTimeout(leaving); return }
      const anchor = trigger(event.target)
      if (anchor && !focusReturn) want(anchor)
    }
    function out(event: PointerEvent | FocusEvent) {
      if (event instanceof PointerEvent && event.pointerType && event.pointerType !== 'mouse') return
      const from = trigger(event.target)
      if (!from && !(event.target instanceof Node && box.current?.contains(event.target))) return
      const to = event.relatedTarget
      if (to instanceof Node && (from?.contains(to) || box.current?.contains(to) || active?.contains(to))) return
      if (from === wanted) { clearTimeout(pending); wanted = null }
      clearTimeout(leaving)
      leaving = window.setTimeout(close, 240)
    }
    function key(event: KeyboardEvent) {
      if (!active) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        const back = active
        const inCard = box.current?.contains(document.activeElement)
        close()
        if (inCard && back.isConnected) { focusReturn = true; back.focus({ preventScroll: true }); focusReturn = false }
      } else if (event.key === 'Tab' && !event.shiftKey && document.activeElement === active) {
        const first = box.current?.querySelector<HTMLElement>('a[href],button:not([disabled])')
        if (first) { event.preventDefault(); first.focus({ preventScroll: true }) }
      }
    }
    function outside(event: Event) {
      if (!(event.target instanceof Node && box.current?.contains(event.target))) close()
    }
    document.addEventListener('pointerover', over, true)
    document.addEventListener('pointerout', out, true)
    document.addEventListener('focusin', over)
    document.addEventListener('focusout', out)
    document.addEventListener('keydown', key, true)
    document.addEventListener('click', outside, true)
    window.addEventListener('scroll', outside, true)
    window.addEventListener('resize', close)
    return () => {
      close()
      setEditingStatus(undefined)
      document.removeEventListener('pointerover', over, true)
      document.removeEventListener('pointerout', out, true)
      document.removeEventListener('focusin', over)
      document.removeEventListener('focusout', out)
      document.removeEventListener('keydown', key, true)
      document.removeEventListener('click', outside, true)
      window.removeEventListener('scroll', outside, true)
      window.removeEventListener('resize', close)
    }
  }, [location.key, username])

  if (editingStatus && editingStatus === username) return <ReferenceStatusDialog username={username} onClose={() => setEditingStatus(undefined)} />
  if (!target || target.viewer !== username || !target.anchor.isConnected) return null
  return createPortal(<Card key={[username, target.kind, target.name, target.node].join('/')} target={target} viewer={username}
    box={box} dismiss={() => dismiss.current()} editStatus={() => { dismiss.current(); setEditingStatus(username ?? undefined) }} />,
    target.anchor.closest('[aria-modal="true"]') || document.body)
}

function Card({ target, viewer, box, dismiss, editStatus }: {
  target: Target; viewer: string | null; box: React.RefObject<HTMLDivElement | null>; dismiss: () => void; editStatus: () => void
}) {
  const { t, i18n } = useTranslation()
  const client = useQueryClient()
  const openLink = useOpenLink()
  const navigate = useNavigate()
  const describe = useErrorMessage()
  const [action, setAction] = useState<'leave' | 'block' | 'unblock' | null>(null)
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const { kind, name, node, anchor } = target
  const followUser = useFollowUser(name)
  const followTag = useTagFollow()
  const key = [...referenceCardKey(viewer, kind, name), i18n.language, kind === 'user' ? node : undefined]
  const card = useQuery({
    queryKey: key, staleTime: 60_000, retry: false,
    queryFn: async () => {
      const html = await window.nodeloc.siteViews.referenceCard(kind, name, viewer, kind === 'user' ? node : undefined)
      return html && referenceCardFragment(html, kind)
    }
  })
  const content = useMemo(() => ({ __html: card.data || '' }), [card.data])
  const rect = anchor.getBoundingClientRect()
  const [width, height] = size[kind]
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
  const above = window.innerHeight - rect.bottom < height && rect.top > window.innerHeight - rect.bottom
  const position = above ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }
  const maxHeight = Math.max(60, (above ? rect.top : window.innerHeight - rect.bottom) - 14)

  async function write(operation: 'membership' | 'block', on: boolean) {
    if (writing.current || !viewer) return
    const path = kind === 'user' ? userPath(name) : '/api/v1/' + (kind === 'node' ? 'nodes/' : 'tags/') + encodeURIComponent(name)
    writing.current = true
    setBusy(true)
    try {
      await apiRequest({ path: path + '/' + operation, method: on ? 'PUT' : 'DELETE', expectedUsername: viewer, priority: 'user' })
      setAction(null)
      if (operation === 'block') {
        await refreshUserBlock(client, viewer)
      } else {
        // Refresh the underlying membership source before directory and channel views read it again.
        await client.invalidateQueries({ queryKey: ['node-memberships'] })
        const keys = [referenceCardKey(viewer, 'node', name), ['node', name], ['nodes'], ['site'], ['topic'], ['topic-list', 'feed', 'joined']]
        await Promise.all(keys.map(queryKey => client.invalidateQueries({ queryKey })))
      }
    } catch (error) { showToast(describe(error), 'danger') }
    finally { writing.current = false; setBusy(false) }
  }

  function click(event: React.MouseEvent) {
    const control = event.target instanceof Element ? event.target.closest<HTMLElement>('button, a[href]') : null
    if (!control || !event.currentTarget.contains(control)) return
    event.preventDefault()
    const command = control.dataset.action
    if (control instanceof HTMLAnchorElement) {
      const url = new URL(control.href)
      dismiss()
      if (url.origin === SITE_ORIGIN && url.pathname === '/login') useSignInDialog.getState().show()
      else if (url.origin === SITE_ORIGIN && url.pathname.startsWith('/messages/') && kind === 'user') navigate('/chat/@' + encodeURIComponent(name))
      else if (url.origin === SITE_ORIGIN && url.pathname === '/settings') navigate('/settings?tab=profile')
      else openLink(url.href)
      return
    }
    if (busy || followUser.isPending || followTag.isPending || !viewer) return
    const on = control.getAttribute('aria-pressed') !== 'true'
    if (command === 'follow-user' && kind === 'user') followUser.mutate(on)
    if (command === 'hc-tag-follow' && kind === 'tag') followTag.mutate({ name, on })
    if (command === 'hc-join' && kind === 'node') { if (on) void write('membership', true); else setAction('leave') }
    if (command === 'transfer-to' && kind === 'user') navigate('/energy', { state: { transferTo: name, transferFrom: viewer } })
    if (command === 'hc-more' && kind === 'user') setAction(control.dataset.on === 'true' ? 'unblock' : 'block')
    if (command === 'status-open' && kind === 'user' && viewer.toLowerCase() === name.toLowerCase()) editStatus()
  }
  return <div ref={box} className="reference-card" data-kind={kind} role="dialog"
    aria-label={t('content.reference.' + kind, { name })} aria-busy={card.isPending}
    style={{ left, ...position, maxHeight, width: card.data ? width : 200 }}>
    {card.isPending && <div className="ref-feedback"><Spinner /></div>}
    {card.isError && <div className="ref-feedback"><span>{t('content.reference.failed')}</span>
      <Button size="sm" onClick={() => void card.refetch()}>{t('common.retry')}</Button></div>}
    {card.isSuccess && !card.data && <div className="ref-feedback">{t('content.reference.missing')}</div>}
    {card.isSuccess && card.data && <div onClick={click} aria-busy={busy || followUser.isPending || followTag.isPending} dangerouslySetInnerHTML={content} />}
    {card.isSuccess && card.data && action && <div className="ref-confirm">
      <Button size="sm" disabled={busy} onClick={() => void write(action === 'leave' ? 'membership' : 'block', action === 'block')}>{t('content.reference.' + action, { name })}</Button>
      <Button size="sm" disabled={busy} onClick={() => setAction(null)}>{t('common.cancel')}</Button></div>}
  </div>
}
