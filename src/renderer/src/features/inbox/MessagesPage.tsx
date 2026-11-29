import { CircleAlert, Mail, SquarePen } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useErrorMessage } from '../../api/use-error-message'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { formatRelativeTime } from '../../lib/format'
import { useIsSignedIn } from '../account/use-session'
import { ActivityBadge } from '../chat/ChannelAvatar'
import { ChatSignInPrompt } from '../chat/ChatHomePage'
import { NewDirectMessageDialog } from '../chat/NewDirectMessageDialog'
import styles from './MessagesPage.module.css'
import { usePrivateMessages } from './use-notifications'

export function MessagesPage(): React.JSX.Element {
  const signedIn = useIsSignedIn()
  const { t, i18n } = useTranslation()
  const errorMessage = useErrorMessage()
  const [compose, setCompose] = useState(false)
  const list = usePrivateMessages()
  const directs = list.data?.pages.flatMap(page => page.conversations) ?? []
  if (!signedIn) return <ChatSignInPrompt />
  return (
    <section className={styles.page}>
      <header className={styles.toolbar}>
        <h1 className={styles.title}>{t('inbox.messages')}</h1>
        <Button variant="primary" size="sm" icon={<SquarePen />} onClick={() => setCompose(true)}>{t('inbox.newMessage')}</Button>
      </header>
      <div className={styles.scroller}><div className={styles.list}>
        {list.isPending && <Spinner size={24} />}
        {list.isError && <EmptyState icon={<CircleAlert />} title={errorMessage(list.error)} action={<Button onClick={() => void list.refetch()}>{t('common.retry')}</Button>} />}
        {list.isSuccess && !directs.length && <EmptyState icon={<Mail />} title={t('inbox.emptyMessages')} />}
        {directs.map(item => (
          <Link key={item.id} to={'/chat/@' + encodeURIComponent(item.with)} className={styles.row}>
            <Avatar template={item.avatar ?? ''} username={item.with} size={36} />
            <span className={styles.text}>
              <span className={styles.topicTitle}>{item.with}</span>
              <span className={styles.meta}>{item.excerpt} · {formatRelativeTime(item.last_message_at, i18n.language)}</span>
            </span>
            <ActivityBadge priority={item.muted ? 0 : item.unread_count} />
          </Link>
        ))}
        {list.hasNextPage && <Button disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t('inbox.loadMore')}</Button>}
      </div></div>
      <NewDirectMessageDialog open={compose} onClose={() => setCompose(false)} />
    </section>
  )
}
