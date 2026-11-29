import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { useIsSignedIn } from '../account/use-session'
import { useDebouncedValue } from '../composer/use-debounced-value'
import { TopicList } from './TopicList'
import styles from './TopicList.module.css'

interface Folders {
  folders: { id: number; name: string; count: number }[]
  total: number
  unfiled: number
}

export function SavedFeedPage({ icon }: { icon: ReactNode }) {
  const { t } = useTranslation()
  const signedIn = useIsSignedIn()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const [kind, setKind] = useState('')
  const [query, setQuery] = useState('')
  const q = useDebouncedValue(query.trim(), 220)
  const [params, setParams] = useSearchParams()
  const folder = params.get('folder') ?? ''
  const setFolder = (value: string): void => {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      if (value) next.set('folder', value)
      else next.delete('folder')
      return next
    })
  }
  const [sort, setSort] = useState('')
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const folders = useQuery({
    queryKey: ['bookmark-folders'],
    enabled: signedIn,
    queryFn: () => apiRequest<Folders>({ path: '/api/v1/bookmark-folders' })
  })
  const create = useMutation({
    mutationFn: () => apiRequest({ method: 'POST', path: '/api/v1/bookmark-folders', json: { name: name.trim() } }),
    onSuccess: () => {
      setCreating(false)
      setName('')
      void client.invalidateQueries({ queryKey: ['bookmark-folders'] })
    }
  })
  const source = {
    key: ['feed', 'bookmarks', folder, kind, sort, q],
    path: '/api/v1/saved',
    query: { folder, kind, sort, q }
  }
  return (
    <>
      <TopicList
        source={source}
        title={t('feed.filters.bookmarks')}
        icon={icon}
        subtitle={[folders.data?.total, t('deskFeed.savedNote')].filter((val) => val !== undefined).join(' · ')}
        actions={
          <input
            type="search"
            className={styles.search}
            placeholder={t('deskFeed.savedSearch')}
            aria-label={t('deskFeed.savedSearch')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        }
        nav={
          <>
            {[
              ['', 'all'],
              ['post', 'topics'],
              ['comment', 'comments']
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={styles.tab}
                aria-pressed={kind === value}
                onClick={() => setKind(value)}
              >
                {t('deskFeed.' + label)}
              </button>
            ))}
            <select
              aria-label={t('deskFeed.sortSaved')}
              className={styles.select}
              style={{ marginLeft: 'auto' }}
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {[
                ['', 'sortSaved'],
                ['old', 'older'],
                ['top', 'score']
              ].map(([k, l]) => (
                <option key={k} value={k}>
                  {t('deskFeed.' + l)}
                </option>
              ))}
            </select>
          </>
        }
        filters={
          folders.data && (
            <div className={styles.folders}>
              {[
                { id: '', name: t('deskFeed.all'), count: folders.data.total },
                { id: 'none', name: t('deskFeed.unfiled'), count: folders.data.unfiled },
                ...folders.data.folders
              ].map((row) => (
                <button
                  key={row.id}
                  className={styles.tab}
                  aria-pressed={folder === String(row.id)}
                  onClick={() => setFolder(String(row.id))}
                >
                  {row.name} {row.count}
                </button>
              ))}
              <button
                className={styles.tab}
                onClick={() => {
                  create.reset()
                  setCreating(true)
                }}
              >
                <Plus size={14} />
                {t('deskFeed.folder')}
              </button>
            </div>
          )
        }
      />
      <Dialog
        open={creating}
        title={t('deskFeed.folder')}
        onClose={() => setCreating(false)}
        footer={
          <Button variant="primary" type="submit" form="desk-folder" disabled={!name.trim() || create.isPending}>
            {t('deskFeed.create')}
          </Button>
        }
      >
        <form
          id="desk-folder"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim() && !create.isPending) create.mutate()
          }}
        >
          <input
            autoFocus
            className={styles.search}
            aria-label={t('deskFeed.folderName')}
            placeholder={t('deskFeed.folderName')}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {create.error && <p role="alert">{describe(create.error)}</p>}
        </form>
      </Dialog>
    </>
  )
}
