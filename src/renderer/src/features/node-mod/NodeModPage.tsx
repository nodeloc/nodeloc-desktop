import { useQuery } from '@tanstack/react-query'
import { ExternalLink, Shield } from 'lucide-react'
import { SITE_ORIGIN } from '@shared/site'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { apiRequest, isApiErrorKind } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { paths } from '../../lib/routes'
import { useAuthStateQuery } from '../account/use-session'
import { useSignInDialog } from '../account/sign-in-store'
import { ReviewQueue } from './ReviewQueue'
import { NodeSettingsEditor, NodeChannels, NodeRulesEditor } from './NodeEditors'
import { AccessList, MembersPanel, InvitesPanel, LogPanel, StatsPanel } from './NodeManagementLists'
import { managementKey, nodeBase, type Management } from './management'
import styles from './NodeModPage.module.css'

const sections = ['overview', 'channels', 'members', 'access', 'rules', 'invites', 'log', 'stats'] as const

function WebsiteTools({ slug, tools }: { slug: string; tools: ('flair'|'restricted'|'tags'|'channels'|'bots')[] }) {
  const { t } = useTranslation()
  return <div className={styles.controls}>{tools.map(tool =>
    <Button key={tool} size="sm" icon={<ExternalLink />} onClick={() => void window.nodeloc.browser.open(SITE_ORIGIN + paths.node(slug) + '/manage#' + tool)}>
      {t('nodeMod.webTools.' + tool)}
    </Button>)}</div>
}

export function NodeModPage(): React.JSX.Element | null {
  const { slug, section = 'channels' } = useParams()
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const auth = useAuthStateQuery()
  const username = auth.data?.status === 'signedIn' ? auth.data.username : undefined
  const management = useQuery({
    queryKey: [...managementKey(slug || ''), username, 'detail'], enabled: Boolean(slug && username),
    queryFn: () => apiRequest<Management>({ path: nodeBase(slug!) + '/manage', expectedUsername: username })
  })
  if (!slug) return null
  if (auth.isPending) return <Spinner />
  if (!username) return <EmptyState icon={<Shield />} title={t('nodeMod.adminHint')} action={<Button onClick={() => useSignInDialog.getState().show()}>{t('account.signIn')}</Button>} />
  if (management.isPending) return <Spinner />
  if (!management.data || isApiErrorKind(management.error, 'unauthorized', 'forbidden', 'notFound')) return <EmptyState icon={<Shield />} title={describe(management.error)} action={<Button onClick={() => void management.refetch()}>{t('common.retry')}</Button>} />
  const data = management.data
  const reviewing = section === 'review'
  const active = sections.find(key => key === section) ?? 'channels'
  return <section className={styles.page}>
    <header className={styles.bar}><Shield /><h1>{t(reviewing ? 'nodeMod.manage' : 'nodeMod.entry')}</h1>
      <span>{t(reviewing ? 'nodeMod.queueHint' : 'nodeMod.adminHint')}</span>
      <Link to={paths.nodeMod(slug, reviewing ? 'channels' : 'review')}>{t(reviewing ? 'nodeMod.entry' : 'nodeMod.seeQueue')}</Link>
    </header>
    {reviewing ? <ReviewQueue key={username + ':' + slug} slug={slug} username={username} /> : <div className={styles.split}>
      <nav aria-label={t('nodeMod.entry')} className={styles.menu}>{sections.map(key =>
        <Link key={key} to={paths.node(slug) + '/mod/' + key} aria-current={active === key ? 'page' : undefined}>{t('nodeMod.' + key)}</Link>)}
      </nav>
      <section className={styles.content} key={slug + ':' + active}>
        <h2>{t('nodeMod.' + active)}</h2>
        {(active === 'overview' || active === 'access') && <NodeSettingsEditor slug={slug} data={data} access={active === 'access'} />}
        {active === 'access' && data.can_edit && <AccessList slug={slug}/>}
        {active === 'channels' && <><NodeChannels slug={slug} data={data} />
          {data.can_edit && <><WebsiteTools slug={slug} tools={['tags']}/>
            <section className={styles.box}><h3>{t('nodeMod.extensions')}</h3><WebsiteTools slug={slug} tools={['channels','bots']}/></section></>}</>}
        {active === 'members' && <><MembersPanel slug={slug} canEdit={data.can_edit} />
          <WebsiteTools slug={slug} tools={data.can_edit ? ['flair','restricted'] : ['restricted']}/></>}
        {active === 'rules' && <NodeRulesEditor slug={slug} rules={data.rules} canEdit={data.can_edit} />}
        {active === 'invites' && <InvitesPanel slug={slug} />}
        {active === 'log' && <LogPanel slug={slug} />}
        {active === 'stats' && <StatsPanel slug={slug} />}
      </section>
    </div>}
  </section>
}
