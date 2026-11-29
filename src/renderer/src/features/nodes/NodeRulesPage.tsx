import { BookOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { paths } from '../../lib/routes'
import { useOpenLink } from '../../lib/open-link'
import { Button } from '../../components/Button'
import { Spinner } from '../../components/Spinner'
import { NodeAbout } from './NodeAbout'
import { NodeLoadError } from './NodeLoadError'
import { useNode } from './use-node'
import styles from './NodeSidebar.module.css'

export function NodeRulesPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { slug = '' } = useParams()
  const openLink = useOpenLink()
  const node = useNode(slug)
  return (
    <section className={styles.page}>
      <header>
        <BookOpen size={20} />
        <h1>{t('nav.rules')}</h1>
        <small>n/{slug}</small>
        {node.data?.category.can_edit_community && <Link className={styles.edit} to={paths.nodeMod(slug, 'rules')}>{t('nodeMod.edit')}</Link>}
      </header>
      {node.isError ? (
        <NodeLoadError error={node.error} onRetry={() => void node.refetch()} />
      ) : node.data ? (
        <div className={styles.body}>
          <p>{node.data.category.description_text}</p>
          <NodeAbout category={node.data.category} rulesOnly />
          <div className={styles.ruleActions}>
            <Button size="sm" onClick={() => openLink('/guidelines')}>{t('nodeMod.communityRules')}</Button>
            {node.data.category.moderators?.[0] && <Link to={'/chat/@' + encodeURIComponent(node.data.category.owner_username || node.data.category.moderators[0].username)}>{t('nodeMod.contact')}</Link>}
          </div>
        </div>
      ) : (
        <Spinner />
      )}
    </section>
  )
}
