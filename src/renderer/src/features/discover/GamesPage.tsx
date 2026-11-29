import { useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Gamepad2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { absoluteUrl } from '../../lib/discourse'
import { useOpenLink } from '../../lib/open-link'
import { TopicMiniList, type TopicMiniItem } from '../feed/TopicMiniList'
import { InlineRetry } from '../nodes/NodeLoadError'
import { DiscoverLayout } from './DiscoverLayout'
import styles from './Discover.module.css'

interface Game {
  id: number
  name: string
  description: string
  logo_url?: string
  letter: string
  players: number
  url: string
}
interface Games {
  games: Game[]
  hot?: TopicMiniItem[]
  topics: TopicMiniItem[]
  next_cursor: string | null
}

export function GamesPage(): React.JSX.Element {
  const { t } = useTranslation()
  const open = useOpenLink()
  const [tab, setTab] = useState('all')
  const data = useInfiniteQuery({
    queryKey: ['discover-games'],
    initialPageParam: '',
    queryFn: ({ pageParam }) => apiRequest<Games>({ path: '/api/v1/games', query: { cursor: pageParam || undefined } }),
    getNextPageParam: (page) => page.next_cursor
  })
  const games = data.data?.pages[0].games ?? []
  const topics = data.data?.pages.flatMap((page) => page.topics) ?? []
  return (
    <DiscoverLayout
      icon={<Gamepad2 />}
      title={t('nav.games')}
      subtitle={t('discover.gamesNote')}
      tabs={['all', 'daily', 'ranked', 'nodes'].map((k) => (
        <button
          key={k}
          disabled={k === 'ranked'}
          title={k === 'ranked' ? t('deskAccount.unavailableGames') : undefined}
          aria-pressed={tab === k}
          onClick={() => setTab(k)}
        >
          {t('deskAccount.gameTabs.' + k)}
        </button>
      ))}
    >
      {tab !== 'nodes' && games.length > 0 && (
        <>
          <h2>{t('discover.daily')}</h2>
          <div className={styles.games}>
            {games.map((game) => (
              <article className={styles.game} key={game.id}>
                {game.logo_url ? (
                  <img className={styles.gameIcon} src={absoluteUrl(game.logo_url)} alt="" />
                ) : (
                  <span className={styles.gameIcon}>{game.letter}</span>
                )}
                <div className={styles.copy}>
                  <b>{game.name}</b>
                  <small>{t('discover.players', { count: game.players })}</small>
                  <p>{game.description}</p>
                  <Button size="sm" variant="primary" onClick={() => open(game.url)}>
                    {t('discover.play')}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      {tab !== 'daily' && topics.length > 0 && (
        <>
          <h2>{t('discover.gameTopics')}</h2>
          <TopicMiniList items={topics} />
        </>
      )}
      {tab === 'all' && !!data.data?.pages[0].hot?.length && (
        <>
          <h2>{t('deskAccount.recentHot')}</h2>
          <TopicMiniList items={data.data.pages[0].hot} />
        </>
      )}
      {data.isError ? (
        <InlineRetry error={data.error} onRetry={() => void data.refetch()} />
      ) : data.isPending ? (
        <Spinner />
      ) : (
        (tab === 'daily' ? !games.length : tab === 'nodes' ? !topics.length : !games.length && !topics.length) && (
          <EmptyState title={t('discover.empty')} />
        )
      )}
      {tab !== 'daily' && data.hasNextPage && (
        <div className={styles.more}>
          <Button disabled={data.isFetching} onClick={() => void data.fetchNextPage()}>
            {t('discover.loadMore')}
          </Button>
        </div>
      )}
    </DiscoverLayout>
  )
}
