import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useCategoryIndex } from '../../api/site'
import styles from './SearchPage.module.css'
import type { SearchFilters } from './types'

interface AdvancedFiltersProps {
  value: SearchFilters
  onChange: (filters: SearchFilters) => void
}

/** The advanced filter panel. Composes into search syntax; the typed text stays untouched. */
export function AdvancedFilters({ value, onChange }: AdvancedFiltersProps): React.JSX.Element {
  const { t } = useTranslation()
  const index = useCategoryIndex()

  // Nodes grouped under their sections, in site order.
  const groups = useMemo(() => {
    if (!index) return []
    return index.sections
      .map((section) => ({
        section,
        nodes: index.list
          .filter((category) => category.parent_category_id === section.id)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      }))
      .filter((group) => group.nodes.length > 0)
  }, [index])

  const update = <K extends keyof SearchFilters>(key: K, next: SearchFilters[K]): void =>
    onChange({ ...value, [key]: next })


  return (
    <div className={styles.filters}>
      <div className={styles.filterGrid}>
        <label className={styles.field}>
          <span>{t('search.filters.node')}</span>
          <select value={value.nodeSlug} onChange={(event) => update('nodeSlug', event.target.value)}>
            <option value="">{t('search.filters.anyNode')}</option>
            {groups.map(({ section, nodes }) => (
              <optgroup key={section.id} label={section.name}>
                {nodes.map((node) => (
                  <option key={node.id} value={node.slug}>
                    {node.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span>{t('search.filters.time')}</span>
          <select value={value.period} onChange={event => update('period', event.target.value as SearchFilters['period'])}>
            <option value="">{t('search.filters.anyTime')}</option>
            <option value="today">{t('deskFeed.today')}</option>
            <option value="week">{t('deskFeed.week')}</option>
            <option value="month">{t('deskFeed.month')}</option>
          </select>
        </label>
        <label className={styles.field}>
          <span>{t('search.filters.order')}</span>
          <select value={value.order} onChange={(event) => update('order', event.target.value as SearchFilters['order'])}>
            <option value="">{t('search.filters.orders.relevance')}</option>
            <option value="new">{t('search.filters.orders.latest')}</option>
          </select>
        </label>
      </div>

    </div>
  )
}
