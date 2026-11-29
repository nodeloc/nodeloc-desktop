import { useQuery } from '@tanstack/react-query'
import { AtSign, ImagePlus, Smile } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../../components/Button'
import { EmojiPicker } from '../chat/EmojiPicker'
import { mentionCandidates } from './candidates'
import styles from './CompactInputTools.module.css'

export function insertAtCaret(element: HTMLTextAreaElement | null, text: string, update: (value: string) => void) {
  if (!element) return
  const start = element.selectionStart
  update(element.value.slice(0, start) + text + element.value.slice(element.selectionEnd))
  requestAnimationFrame(() => {
    if (element.isConnected) {
      element.focus()
      element.setSelectionRange(start + text.length, start + text.length)
    }
  })
}

export function CompactInputTools({ insert, upload, disabled }: {
  insert: (text: string) => void
  upload?: (files: File[]) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const [menu, setMenu] = useState<'emoji' | 'mention'>()
  const [term, setTerm] = useState('')
  const [search, setSearch] = useState('')
  const query = term.trim().replace(/^@/, '')
  const tools = useRef<HTMLDivElement>(null)
  const mentionButton = useRef<HTMLButtonElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 160)
    return () => clearTimeout(timer)
  }, [query])
  const users = useQuery({
    queryKey: ['mention-candidates', search], queryFn: () => mentionCandidates(search),
    enabled: menu === 'mention' && !!search, staleTime: 15_000
  })
  useEffect(() => {
    if (!menu) return
    const outside = (event: PointerEvent) => { if (!tools.current?.contains(event.target as Node)) setMenu(undefined) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [menu])
  const pick = (value: string) => { insert(value); setMenu(undefined) }
  return <div className={styles.tools} ref={tools}>
    <div className={styles.anchor}>
      <IconButton size="sm" label={t('chat.composer.emoji')} aria-expanded={menu === 'emoji'} disabled={disabled}
        onClick={() => setMenu(menu === 'emoji' ? undefined : 'emoji')}><Smile /></IconButton>
      {menu === 'emoji' && <EmojiPicker placement="top" onClose={() => setMenu(undefined)} onSelect={emoji => pick(emoji + ' ')} />}
    </div>
    <IconButton size="sm" label={t('chat.composer.mention')} aria-expanded={menu === 'mention'} disabled={disabled}
      onClick={event => { mentionButton.current = event.currentTarget; setMenu(menu === 'mention' ? undefined : 'mention'); setTerm(''); setSearch('') }}><AtSign /></IconButton>
    {menu === 'mention' && <div className={styles.people} onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); setMenu(undefined); mentionButton.current?.focus() }
    }}>
      <input aria-label={t('chat.composer.findUser')} placeholder={t('chat.composer.findUser')} value={term} autoFocus
        onChange={e => setTerm(e.target.value)} onKeyDown={e => {
          if (!e.nativeEvent.isComposing && e.key === 'Enter' && query === search && users.data?.users[0]) {
            e.preventDefault(); pick('@' + users.data.users[0].username + ' ')
          }
        }} />
      {query === search && users.data?.users.map(user => <button type="button" key={user.username}
        onClick={() => pick('@' + user.username + ' ')}>@{user.username}</button>)}
      {search && !users.isFetching && !users.data?.users.length && <span>{t('chat.composer.noCandidates')}</span>}
    </div>}
    {upload && <><IconButton size="sm" label={t('chat.composer.image')} disabled={disabled} onClick={() => imageInput.current?.click()}><ImagePlus /></IconButton>
      <input ref={imageInput} hidden multiple type="file" accept="image/*" onChange={event => {
        upload(Array.from(event.target.files ?? [])); event.target.value = ''
      }} /></>}
  </div>
}
