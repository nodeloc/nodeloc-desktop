import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useErrorMessage } from '../../api/use-error-message'
import { Button, IconButton } from '../../components/Button'
import { paths } from '../../lib/routes'
import { useNodeAction, type Management, type NodeSettings, type Rule } from './management'
import styles from './NodeModPage.module.css'

export function ActionFeedback({ error, saved }: { error: unknown; saved?: boolean }): React.JSX.Element | null {
  const describe = useErrorMessage()
  const { t } = useTranslation()
  if (error) return <p role="alert">{describe(error)}</p>
  return saved ? <p role="status">{t('nodeMod.saved')}</p> : null
}

export function NodeSettingsEditor({ slug, data, access }: { slug: string; data: Management; access: boolean }) {
  const { t } = useTranslation()
  const action = useNodeAction(slug)
  const [edits, setEdits] = useState<Partial<NodeSettings>>({})
  const { name, description, color, visibility, topic_policy, reply_policy } = data.node
  const values = { name, description, color, visibility, topic_policy, reply_policy, ...edits }
  function change(key: keyof NodeSettings, value: string): void {
    setEdits(current => ({ ...current, [key]: value }))
    action.reset()
  }
  return <form className={styles.form} onSubmit={event => {
    event.preventDefault()
    action.mutate({ path: '', method: 'PUT', json: values }, { onSuccess: () => setEdits({}) })
  }}><fieldset disabled={!data.can_edit || action.isPending}>
    {access ? (['visibility', 'topic_policy', 'reply_policy'] as const).map(key =>
      <label key={key}>{t('nodeMod.' + key)}<select value={values[key]} onChange={event => change(key, event.target.value)}>
        {(key === 'visibility' ? ['public','members'] : ['anyone','members','groups','moderators']).map(value =>
          <option key={value} value={value}>{t('nodeMod.policy.' + value)}</option>)}</select></label>) : <>
      <label>{t('nodeMod.name')}<input value={values.name} minLength={2} maxLength={50} required onChange={event => change('name', event.target.value)} /></label>
      <label>{t('nodeMod.description')}<textarea value={values.description} maxLength={500} onChange={event => change('description', event.target.value)} /></label>
      <label>{t('nodeMod.color')}<input type="color" value={'#' + values.color.replace(/^#/, '')} onChange={event => change('color', event.target.value.slice(1))} /></label>
    </>}
    {data.can_edit && <Button type="submit" variant="primary" disabled={!Object.keys(edits).length}>{t('common.save')}</Button>}
  </fieldset><ActionFeedback error={action.error} saved={action.isSuccess} /></form>
}

export function NodeRulesEditor({ slug, rules, canEdit }: { slug: string; rules: Rule[]; canEdit: boolean }) {
  const { t } = useTranslation()
  const action = useNodeAction(slug)
  const [edited, setEdited] = useState<Rule[] | null>(null)
  const items = edited ?? rules
  function change(next: Rule[]): void { action.reset(); setEdited(next) }
  return <form className={styles.form} onSubmit={event => {
    event.preventDefault()
    action.mutate({ path: '/rules', method: 'PUT', json: { rules: items } }, { onSuccess: () => setEdited(null) })
  }}><fieldset disabled={!canEdit || action.isPending}>
    {items.length === 0 && <p>{t('nodeMod.noRules')}</p>}
    {items.map((rule, i) => <div className={styles.box} key={i}>
      <label>{i + 1}. {t('nodeMod.ruleTitle')}<input required value={rule.title} maxLength={100}
        onChange={e => change(items.map((r, n) => n === i ? { ...r, title: e.target.value } : r))} /></label>
      <label>{t('nodeMod.description')}<textarea value={rule.description ?? ''} maxLength={500}
        onChange={e => change(items.map((r, n) => n === i ? { ...r, description: e.target.value } : r))} /></label>
      {canEdit && <Button size="sm" onClick={() => change(items.filter((_, n) => n !== i))}>{t('nodeMod.remove')}</Button>}
    </div>)}
    {canEdit && <div className={styles.controls}>
      <Button disabled={items.length >= 15} onClick={() => change([...items, { title: '' }])}>{t('nodeMod.addRule')}</Button>
      <Button variant="primary" type="submit" disabled={!edited}>{t('common.save')}</Button></div>}
  </fieldset><ActionFeedback error={action.error} saved={action.isSuccess} /></form>
}

export function NodeChannels({ slug, data }: { slug: string; data: Management }) {
  const { t } = useTranslation()
  const action = useNodeAction(slug)
  const [edited, setEdited] = useState<string[] | null>(null)
  const [newTag, setNewTag] = useState('')
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const tags = edited ?? data.node.tag_options ?? []
  function change(next: string[]): void { setEdited(next); action.reset() }
  function move(from: number, to: number): void {
    if (action.isPending || from === to || to < 0 || to >= tags.length) return
    const next = [...tags]
    next.splice(to, 0, ...next.splice(from, 1))
    change(next)
  }
  return <>
    <section className={styles.box}><h3>{t('nodeMod.subjects')}</h3>
      {tags.map((name,i) => <div className={styles.row} key={name}
        onDragOver={event => { if (dragIndex !== null) event.preventDefault() }}
        onDrop={event => { event.preventDefault(); if (dragIndex !== null) move(dragIndex, i); setDragIndex(null) }}>
        {data.can_edit && <span draggable={!action.isPending} onDragStart={() => setDragIndex(i)} onDragEnd={() => setDragIndex(null)}><GripVertical size={15}/></span>}
        <Link to={paths.nodeTag(slug, name)}># {name}</Link>
        {data.can_edit && <div className={styles.controls}>
          <IconButton label={t('nodeMod.up')} disabled={action.isPending || i === 0} onClick={() => move(i, i-1)}><ArrowUp size={14}/></IconButton>
          <IconButton label={t('nodeMod.down')} disabled={action.isPending || i + 1 === tags.length} onClick={() => move(i, i+1)}><ArrowDown size={14}/></IconButton>
          <IconButton label={t('nodeMod.remove')} disabled={action.isPending} onClick={() => change(tags.filter(tag => tag !== name))}><Trash2 size={14}/></IconButton>
        </div>}</div>)}
      {!tags.length && <p>{t('nodeMod.noTags')}</p>}
      {data.can_edit && <form className={styles.inlineForm} onSubmit={e => { e.preventDefault()
        if (action.isPending || tags.length >= 30) return
        const name = newTag.trim().replace(/^#/, '')
        if (name && !tags.some(tag => tag.toLowerCase() === name.toLowerCase())) { change([...tags, name]); setNewTag('') }
      }}>
        <input maxLength={20} disabled={action.isPending || tags.length >= 30} aria-label={t('nodeMod.categoryName')} placeholder={t('nodeMod.categoryName')} value={newTag} onChange={e => setNewTag(e.target.value)} />
        <Button size="sm" type="submit" disabled={!newTag.trim() || action.isPending || tags.length >= 30}>{t('nodeMod.addChannel')}</Button>
        <Button size="sm" variant="primary" disabled={!edited || action.isPending} onClick={() => action.mutate({
          path: '/tag-policy', method: 'PUT', json: { min_tags: data.node.min_tags, restricted: data.node.tags_restricted, options: tags }
        }, { onSuccess: () => setEdited(null) })}>{t('common.save')}</Button>
      </form>}
      <ActionFeedback error={action.error} saved={action.isSuccess}/>
    </section>
    <section className={styles.box}><h3>{t('nav.chat')}</h3>
      <Link className={styles.row} to={paths.chat()}>{t('chat.channels')}</Link></section>
    <section className={styles.box}><h3>{t('nav.nodeSection')}</h3>
      <Link className={styles.row} to={paths.node(slug) + '/events'}>{t('discover.events')}</Link>
      <Link className={styles.row} to={paths.nodeMod(slug, 'review')}>{t('nodeMod.manage')}</Link>
    </section>
  </>
}
