import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import type { Post } from '../../api/types'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { formatDateTime } from '../../lib/format'
import styles from './PostDialogs.module.css'

interface Revision {
  number: number
  editor: string
  reason: string
  raw: [string, string]
  title?: [string, string]
  created_at: string
}

export function RevisionsDialog({ post, open, onClose }: { post: Post; open: boolean; onClose: () => void }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const errorMessage = useErrorMessage()
  const [index, setIndex] = useState(0)
  const history = useQuery({
    queryKey: ['post-revisions', post.id], enabled: open,
    queryFn: async () => {
      const result = await apiRequest<{ revisions: Revision[] }>({ path: '/api/v1/posts/' + post.id + '/revisions', priority: 'user' })
      return [...result.revisions].sort((a, b) => b.number - a.number)
    }
  })
  const items = history.data ?? []
  const current = items[index]
  return (
    <Dialog open={open} onClose={onClose} title={t('interactions.revisions.title')}>
      {history.isPending && <Spinner size={24} />}
      {history.isError && <p>{errorMessage(history.error)} <Button onClick={() => void history.refetch()}>{t('common.retry')}</Button></p>}
      {history.isSuccess && !current && <p>{t('interactions.revisions.none')}</p>}
      {current && <div className={styles.form}>
        <div>
          <Button size="sm" disabled={index + 1 >= items.length} onClick={() => setIndex(i => i + 1)}>{t('interactions.revisions.previous')}</Button>
          <Button size="sm" disabled={index === 0} onClick={() => setIndex(i => i - 1)}>{t('interactions.revisions.next')}</Button>
        </div>
        <p>{t('interactions.revisions.editedBy', { username: current.editor, time: formatDateTime(current.created_at, i18n.language) })}</p>
        {current.reason && <p>{t('interactions.revisions.reason', { reason: current.reason })}</p>}
        {current.title && <div><h3>{t('interactions.revisions.titleLabel')}</h3><del>{current.title[0]}</del> <ins>{current.title[1]}</ins></div>}
        <div><h3>{t('interactions.revisions.body')}</h3>
          <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><del>{current.raw[0]}</del></pre>
          <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><ins>{current.raw[1]}</ins></pre>
        </div>
      </div>}
    </Dialog>
  )
}
