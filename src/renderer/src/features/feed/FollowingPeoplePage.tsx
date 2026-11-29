import { useInfiniteQuery } from '@tanstack/react-query'
import { Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { paths } from '../../lib/routes'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { DiscoverLayout } from '../discover/DiscoverLayout'
import styles from './PersonalPages.module.css'

interface FollowedUser { username: string; avatar: string | null; since: string }
const pageSize = 30

export function FollowingPeoplePage(): React.JSX.Element {
  const { t } = useTranslation()
  const auth = useAuthState()
  const signIn = useRequireSignIn()
  const errorMessage = useErrorMessage()
  const username = auth.status === 'signedIn' ? auth.username : undefined
  const query = useInfiniteQuery({
    queryKey: ['followed-people', username],
    enabled: !!username,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => apiRequest<{ users: FollowedUser[] }>({
      path: '/api/v1/users/' + encodeURIComponent(username!) + '/following',
      expectedUsername: username, query: { before: pageParam, limit: pageSize }
    }),
    getNextPageParam: last => last.users.length === pageSize ? last.users.at(-1)?.since : undefined
  })
  const people = query.data?.pages.flatMap(page => page.users) ?? []
  return <DiscoverLayout title={t('nav.following')} icon={<Users />}>
    {!username ? <EmptyState icon={<Users />} title={t('account.signInRequired')}
      action={<Button onClick={signIn}>{t('account.signIn')}</Button>} /> :
      query.isPending ? <Spinner /> : <>
        {people.map(person => <div className={styles.row} key={person.username}>
          <Link to={paths.user(person.username)} className={styles.personLink}>
            <Avatar size={36} username={person.username} template={person.avatar ?? ''} />
            <span>{person.username}</span>
          </Link>
        </div>)}
        {query.isError ? <EmptyState title={errorMessage(query.error)} action={<Button onClick={() =>
          void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}>{t('common.retry')}</Button>} />
          : !people.length && <EmptyState icon={<Users />} title={t('nav.noFollowedPeople')} />}
        {query.hasNextPage && !query.isError && <Button disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>{t('nodes.loadMore')}</Button>}
      </>}
  </DiscoverLayout>
}
