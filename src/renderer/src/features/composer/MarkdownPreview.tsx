import { useQuery } from '@tanstack/react-query'
import MarkdownIt from 'markdown-it'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { cx } from '../../lib/cx'
import { PostContent } from '../content/PostContent'
import styles from './MarkdownEditor.module.css'

const chatMarkdown = new MarkdownIt({ html: false, linkify: true, breaks: true })

interface MarkdownPreviewProps {
  raw: string
  size: 'body' | 'reply'
  message: boolean
  className?: string
  style?: CSSProperties
}

export function MarkdownPreview({ raw, size, message, className, style }: MarkdownPreviewProps): React.JSX.Element {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const preview = useQuery({
    queryKey: ['post-preview', raw],
    enabled: !message && Boolean(raw.trim()),
    gcTime: 0,
    retry: false,
    queryFn: () => apiRequest<{ html: string }>({ method: 'POST', path: '/api/v1/preview', json: { raw }, priority: 'user' })
  })
  const html = message ? chatMarkdown.render(raw) : preview.data?.html
  const status = !message && raw.trim() && preview.isError ? describe(preview.error)
    : !message && raw.trim() && preview.isPending ? t('common.loading') : t('composer.editor.previewEmpty')
  return (
    <div className={cx(styles.preview, className)} style={style}>
      {html ? <PostContent html={html} size={size} /> : <p className={styles.previewEmpty}>{status}</p>}
    </div>
  )
}
