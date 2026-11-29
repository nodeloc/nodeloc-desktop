import { BookOpen, Hash, MessagesSquare, Shield, Star, Ticket } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SidebarHeader, SidebarLink, SidebarSection } from '../../layout/SidebarNav'
import { paths } from '../../lib/routes'
import { NodeHeader, NodeHeaderSkeleton } from './NodeHeader'
import { useNode } from './use-node'

export function NodeSidebar({ slug }: { slug: string }): React.JSX.Element {
  const { t } = useTranslation()
  const node = useNode(slug)
  const category = node.data?.category

  if (!category) return node.isPending ? <NodeHeaderSkeleton /> : <SidebarHeader>{slug}</SidebarHeader>
  return (
    <>
      <NodeHeader category={category} />
      <SidebarSection title={t('nodeMod.topicGroup')}>
        <SidebarLink icon={<Hash />} to={paths.node(slug)}>
          {t('nav.allTopics')}
        </SidebarLink>
        {category.topicTags?.map(tag => (
          <SidebarLink key={tag} icon={<Hash />} to={paths.nodeTag(slug, tag)} end={false}>{tag}</SidebarLink>
        ))}
      </SidebarSection>
      <SidebarSection title={t('nav.chat')}>
        <SidebarLink icon={<MessagesSquare />} to={paths.chat()}>{t('chat.channels')}</SidebarLink>
      </SidebarSection>
      <SidebarSection title={t('nav.nodeSection')}>
        <SidebarLink icon={<BookOpen />} to={paths.node(slug) + '/rules'}>
          {t('nav.rules')}
        </SidebarLink>
        <SidebarLink icon={<Star />} to={paths.node(slug, 'featured')}>
          {t('feed.filters.featured')}
        </SidebarLink>
        <SidebarLink icon={<Ticket />} to={paths.node(slug) + '/events'}>
          {t('discover.events')}
        </SidebarLink>
        {category.can_edit_community && (
          <SidebarLink icon={<Shield />} to={paths.nodeMod(slug, 'review')}>
            {t('nodeMod.manage')}
          </SidebarLink>
        )}
      </SidebarSection>
    </>
  )
}
