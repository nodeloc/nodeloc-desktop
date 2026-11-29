import { Tag } from 'lucide-react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { ChipInput, type ChipOption } from './ChipInput'
import form from './ComposerForm.module.css'
import { useDebouncedValue } from './use-debounced-value'

const MAX_TAGS = 5

interface TagInputProps {
  value: string[]
  onChange: (tags: string[]) => void
  /** Scopes suggestions to tags allowed in the node. */
  node?: string
  allowed?: string[]
}

function normalizeTag(text: string): string | null {
  const tag = text.trim().replace(/^#/, '')
  return /^[\p{L}\p{N}][\p{L}\p{N}_+.\-]{0,19}$/u.test(tag) ? tag : null
}

export function TagInput({ value, onChange, node, allowed }: TagInputProps): React.JSX.Element {
  const { t } = useTranslation()
  const inputId = useId()
  const [query, setQuery] = useState('')
  const term = useDebouncedValue(query.trim(), 250)

  const search = useQuery({
    queryKey: ['composer', 'tag-search', term, node],
    queryFn: () => apiRequest<{ tags: Array<{ name: string; label?: string; topic_count?: number }> }>({
      path: '/api/v1/tags', query: { q: term, node }
    }),
    enabled: !allowed && term.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60_000
  })

  const matches = allowed ? allowed.filter(name => name.toLowerCase().includes(term.toLowerCase())).map(name => ({ name, label: name, topic_count: undefined })) : search.data?.tags
  const options: ChipOption[] = term
    ? (matches ?? []).map((tag) => ({
        key: tag.name,
        value: tag.name,
        label: tag.label || tag.name,
        detail: tag.topic_count ? String(tag.topic_count) : undefined,
        icon: <Tag />
      }))
    : []

  return (
    <div className={form.field}>
      <label className={form.label} htmlFor={inputId}>
        {t('composer.tags.label')}
      </label>
      <ChipInput
        id={inputId}
        values={value}
        onChange={onChange}
        query={query}
        onQueryChange={setQuery}
        options={options}
        loading={search.isFetching}
        placeholder={t('composer.tags.placeholder')}
        max={MAX_TAGS}
        normalizeCustom={allowed ? undefined : normalizeTag}
        removeLabel={(name) => t('composer.tags.remove', { name })}
      />
      {value.length >= MAX_TAGS && <p className={form.hint}>{t('composer.tags.max', { count: MAX_TAGS })}</p>}
    </div>
  )
}
