import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ImagePlus } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ApiException, apiRequest } from '../../api/client'
import { SITE_QUERY_KEY, useSite } from '../../api/site'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { absoluteUrl } from '../../lib/discourse'
import { paths } from '../../lib/routes'
import { useAccountPermissions, useCurrentUser, useIsSignedIn, useRequireSignIn } from '../account/use-session'
import { useDebouncedValue } from '../search/use-search'
import styles from './CreateNodeDialog.module.css'

const SLUG = /^[a-z0-9][a-z0-9-]{0,10}[a-z0-9]$/

export function CreateNodeButton({
  children,
  className
}: {
  children: ReactNode
  className: string
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const signedIn = useIsSignedIn()
  const me = useCurrentUser()
  const signIn = useRequireSignIn()
  if (signedIn && !me?.can_create_community) return null
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={t('nodes.create.title')}
        title={t('nodes.create.title')}
        onClick={() => {
          if (signIn()) setOpen(true)
        }}
      >
        {children}
      </button>
      {open && signedIn && <CreateNodeDialog onClose={() => setOpen(false)} />}
    </>
  )
}

export function CreateNodeDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const site = useSite()
  const limits = useAccountPermissions().data?.limits
  const dailyLimit = limits?.['nodes.per_day']
  const ownedLimit = limits?.['nodes.max_owned']
  const groups = site.data?.categories.filter((node) => !node.parent_category_id) ?? []
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [description, setDescription] = useState('')
  const [parent, setParent] = useState('')
  const [policy, setPolicy] = useState<'public' | 'members'>('public')
  const [attempted, setAttempted] = useState(false)
  const [image, setImage] = useState<{ id: number; url: string } | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const checkedSlug = useDebouncedValue(slug, 280)
  const availability = useQuery({
    queryKey: ['new-node-availability', checkedSlug],
    enabled: SLUG.test(checkedSlug),
    queryFn: () =>
      apiRequest<{ slug: string; available: boolean }>({
        path: '/api/v1/nodes/slug-available',
        query: { slug: checkedSlug }
      })
  })
  const upload = useMutation({
    mutationFn: async (selected: File) => {
      if (selected.size > 1024 * 1024) throw new Error(t('nodes.create.logoSize'))
      const bitmap = await createImageBitmap(selected)
      const valid = bitmap.width >= 96 && bitmap.height >= 96
      bitmap.close()
      if (!valid) throw new Error(t('nodes.create.logoSize'))
      const result = await window.nodeloc.api.upload({
        uploadType: 'category_logo',
        fileName: selected.name,
        mimeType: selected.type,
        data: await selected.arrayBuffer()
      })
      if (!result.ok) throw new ApiException(result.error)
      if (!('id' in result.data)) throw new Error(t('nodes.create.logoSize'))
      return { id: result.data.id, url: result.data.url }
    },
    onSuccess: setImage
  })
  const submit = useMutation({
    mutationFn: () =>
      apiRequest<{ node: { slug: string } }>({
        method: 'POST',
        path: '/api/v1/nodes',
        priority: 'user',
        json: {
          parent,
          name: name.trim(),
          slug,
          description: description.trim(),
          visibility: policy === 'members' ? 'members' : 'public',
          topic_policy: 'members',
          ...(image ? { logo_upload_id: image.id } : {})
        }
      }),
    onSuccess: ({ node }) => {
      for (const queryKey of [SITE_QUERY_KEY, ['nodes'], ['node-memberships']])
        void client.invalidateQueries({ queryKey })
      onClose()
      navigate(paths.node(node.slug))
    }
  })
  const validSlug = SLUG.test(slug)
  const nameLength = Array.from(name.trim()).length,
    descLength = Array.from(description.trim()).length
  const unavailable = checkedSlug === slug && availability.data?.available === false
  const valid = nameLength >= 2 && nameLength <= 50 && validSlug && !unavailable && descLength <= 500 && !!parent
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!submit.isPending}
      width={620}
      title={t('nodes.create.title')}
      footer={
        <>
          <Button onClick={onClose} disabled={submit.isPending}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="create-node" variant="primary" disabled={submit.isPending || upload.isPending}>
            {t('nodes.create.title')}
          </Button>
        </>
      }
    >
      <form
        id="create-node"
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault()
          setAttempted(true)
          if (valid && !submit.isPending && !upload.isPending) submit.mutate()
        }}
      >
        <div className={styles.top}>
          <div>
            <span className={styles.label}>{t('nodes.create.icon')}</span>
            <button
              className={styles.logo}
              type="button"
              disabled={upload.isPending}
              onClick={() => file.current?.click()}
              aria-label={t('nodes.create.icon')}
            >
              {image ? (
                <img alt="" src={absoluteUrl(image.url)} />
              ) : name.trim() ? (
                Array.from(name.trim())[0]
              ) : (
                <ImagePlus size={19} />
              )}
            </button>
            <input
              type="file"
              accept="image/*"
              hidden
              ref={file}
              onChange={(e) => {
                const selected = e.target.files?.[0]
                e.target.value = ''
                if (selected) upload.mutate(selected)
              }}
            />
          </div>
          <label>
            <span>
              {t('nodes.create.name')}
              <small>{nameLength} / 50</small>
            </span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span>{t('nodes.create.address')}</span>
            <div className={styles.slug}>
              <b>n/</b>
              <input
                aria-label={t('nodes.create.address')}
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
              />
            </div>
          </label>
        </div>
        {slug && (!validSlug || unavailable) && (
          <p className={styles.error}>{t(unavailable ? 'nodes.create.unavailable' : 'nodes.create.slugHint')}</p>
        )}
        {upload.isError && (
          <p className={styles.error}>
            {upload.error instanceof ApiException ? describe(upload.error) : t('nodes.create.logoSize')}
          </p>
        )}
        <label>
          <span>
            {t('nodes.create.description')}
            <small>{descLength} / 500</small>
          </span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </label>
        <label>
          <span>{t('nodes.create.section')}</span>
          <select value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">{t('nodes.create.choose')}</option>
            {groups.map((section) => (
              <option key={section.id} value={section.slug}>
                {section.name}
              </option>
            ))}
          </select>
        </label>
        {site.isError && (
          <p className={styles.error}>
            {describe(site.error)}{' '}
            <button type="button" onClick={() => void site.refetch()}>
              {t('common.retry')}
            </button>
          </p>
        )}
        <fieldset>
          <legend>{t('nodes.create.access')}</legend>
          <div className={styles.policies}>
            {(['public', 'members'] as const).map((value) => (
              <label key={value} data-active={policy === value}>
                <input type="radio" name="node-access" checked={policy === value} onChange={() => setPolicy(value)} />
                <strong>{t('nodes.create.' + value)}</strong>
                <small>{t('nodes.create.' + value + 'Hint')}</small>
              </label>
            ))}
            <label aria-disabled="true">
              <input type="radio" name="node-access" disabled />
              <strong>{t('nodes.create.inviteOnly')}</strong>
              <small>{t('nodes.create.inviteOnlyHint')}</small>
            </label>
          </div>
        </fieldset>
        {((dailyLimit ?? 0) > 0 || (ownedLimit ?? 0) > 0) && (
          <div className={styles.quota}>
            <strong>{t('settings.menu.quota')}</strong>
            {(ownedLimit ?? 0) > 0 && <span>{t('nodes.create.maxOwned', { count: ownedLimit })}</span>}
            {(dailyLimit ?? 0) > 0 && <span>{t('settings.menu.dayQuota', { count: dailyLimit })}</span>}
          </div>
        )}
        {attempted && !valid && (
          <p className={styles.error} role="alert">
            {t('nodes.create.invalid')}
          </p>
        )}
        {submit.isError && (
          <p className={styles.error} role="alert">
            {describe(submit.error)}
          </p>
        )}
      </form>
    </Dialog>
  )
}
