import { Shield } from 'lucide-react'
import { useNavigate } from 'react-router'
import { paths } from '../../lib/routes'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import type { NodeCategory } from '../nodes/types'

export function ModToolsButton({ category }: { category: NodeCategory }): React.JSX.Element | null {
  const { t } = useTranslation()
  const navigate = useNavigate()
  if (!category.can_edit_community) return null
  return <Button size="sm" icon={<Shield />} aria-label={t('nodeMod.entry')} title={t('nodeMod.entry')}
    onClick={() => navigate(paths.nodeMod(category.slug))} />
}
