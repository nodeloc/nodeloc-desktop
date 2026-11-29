import { Bell, BellOff, Settings, CheckCheck, CircleAlert, LockKeyhole, LogIn } from 'lucide-react'
import { useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { SkeletonCircle, SkeletonGroup, SkeletonLine } from '../../components/Skeleton'
import { showToast } from '../../components/toast-store'
import { cx } from '../../lib/cx'
import { useOpenLink } from '../../lib/open-link'
import { useSignInDialog } from '../account/sign-in-store'
import { useIsSignedIn } from '../account/use-session'
import styles from './InboxPage.module.css'
import { notificationTarget } from './notification-display'
import { NotificationRow } from './NotificationRow'
import type { NotificationItem, NotificationsResponse } from './types'
import {
  COUNTS_KEY,
  NOTIFICATIONS_KEY,
  NOTIFICATION_FILTERS,
  useNotifications,
  type NotificationFilter
} from './use-notifications'

export function InboxPage(): React.JSX.Element {
  const { t } = useTranslation()
  const signedIn = useIsSignedIn()
  const showSignIn = useSignInDialog((state) => state.show)

  if (!signedIn) {
    return (
      <EmptyState
        icon={<LockKeyhole />}
        title={t('inbox.signInRequired')}
        action={
          <Button variant="primary" icon={<LogIn strokeWidth={2.5} />} onClick={showSignIn}>
            {t('account.signIn')}
          </Button>
        }
      />
    )
  }
  return <Notifications />
}

export function Notifications({
  preview = false,
  close
}: { preview?: boolean; close?: () => void } = {}): React.JSX.Element {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const openLink = useOpenLink()
  const errorMessage = useErrorMessage()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [previewFilter, setPreviewFilter] = useState<NotificationFilter>('all')
  const routeFilter = params.get('filter') as NotificationFilter
  const filter = preview ? previewFilter : routeFilter !== 'unread' && NOTIFICATION_FILTERS.includes(routeFilter) ? routeFilter : 'all'
  const onlyUnread = !preview && (params.get('unread') === '1' || routeFilter === 'unread')
  const list = useNotifications(filter, onlyUnread)
  const [markingAll, setMarkingAll] = useState(false)

  const setRead = (predicate: (item: NotificationItem) => boolean): void => {
    queryClient.setQueriesData<InfiniteData<NotificationsResponse>>({ queryKey: NOTIFICATIONS_KEY }, (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              notifications: page.notifications.map((item) => (predicate(item) ? { ...item, read: true } : item))
            }))
          }
        : data
    )
  }

  const open = (item: NotificationItem): void => {
    if (!item.read) {
      void apiRequest({ method: 'POST', path: '/api/v1/notifications/read', json: { id: item.id }, priority: 'user' })
        .then(() => {
          setRead((candidate) => candidate.id === item.id)
          void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })
        })
        .catch((error) => showToast(errorMessage(error), 'danger'))
    }
    close?.()
    const target = notificationTarget(item)
    if (target.route) navigate(target.route)
    else if (target.url) openLink(target.url)
  }

  const markAll = async (): Promise<void> => {
    setMarkingAll(true)
    try {
      const latest =
        filter === 'all'
          ? list.items
          : (await apiRequest<NotificationsResponse>({ path: '/api/v1/notifications', query: { limit: 1 } }))
              .notifications
      const upToId = latest[0]?.id
      if (!upToId) return
      await apiRequest({
        method: 'POST',
        path: '/api/v1/notifications/read',
        json: { up_to_id: upToId },
        priority: 'user'
      })
      setRead((item) => item.id <= upToId)
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })
      void queryClient.invalidateQueries({ queryKey: COUNTS_KEY })
      showToast(t('inbox.markedAllRead'), 'success')
    } catch (error) {
      showToast(errorMessage(error), 'danger')
    } finally {
      setMarkingAll(false)
    }
  }

  const setFilter = (next: NotificationFilter): void => {
    if (preview) setPreviewFilter(next)
    else setParams({ ...(next === 'all' ? {} : { filter: next }), ...(onlyUnread ? { unread: '1' } : {}) }, { replace: true })
  }

  const visible = preview ? list.items.slice(0, 7) : list.items
  const dayLabel = (value: string): string => {
    const date = new Date(value)
    const today = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    if (date.toDateString() === today.toDateString()) return t('inbox.today')
    if (date.toDateString() === yesterday.toDateString()) return t('inbox.yesterday')
    return date.toLocaleDateString()
  }
  return (
    <section className={cx(styles.page, preview && styles.preview)}>
      <header className={styles.toolbar}>
        <Bell aria-hidden="true" />
        <h1 className={styles.title}>{t('inbox.notifications')}</h1>
        {!preview && list.data && (
          <span className={styles.counter}>{t('inbox.unreadCount', { count: list.data.pages[0].unread })}</span>
        )}
        <div className={styles.actions}>
          <Button
            size="sm"
            variant="ghost"
            icon={<CheckCheck />}
            disabled={markingAll || !list.data?.pages[0]?.unread}
            onClick={() => void markAll()}
          >
            {t('inbox.markAllRead')}
          </Button>
          <button
            className={styles.settings}
            aria-label={t('settings.notifications.title')}
            onClick={() => {
              close?.()
              navigate('/settings?tab=notifications')
            }}
          >
            <Settings />
          </button>
        </div>
      </header>
      <div className={styles.segments} role="radiogroup" aria-label={t('inbox.notifications')}>
        {NOTIFICATION_FILTERS.filter((option) => option !== 'unread' && (!preview || option !== 'vote')).map(
          (option) => (
            <button
              type="button"
              role="radio"
              aria-checked={option === filter}
              key={option}
              className={cx(styles.segment, filter === option && styles.segmentSelected)}
              onClick={() => setFilter(option)}
            >
              {t(`inbox.filters.${option}`)}
            </button>
          )
        )}
        {!preview && <label className={styles.onlyUnread}>
          <input type="checkbox" checked={onlyUnread} onChange={event => setParams({
            ...(filter === 'all' ? {} : { filter }), ...(event.target.checked ? { unread: '1' } : {})
          }, { replace: true })} />{t('inbox.filters.unread')}
        </label>}
      </div>
      <div className={styles.scroller}>
        <div className={styles.list}>
          {list.isPending && (
            <SkeletonGroup className={styles.skeleton}>
              {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className={styles.skeletonRow}>
                  <SkeletonCircle size={36} />
                  <div className={styles.skeletonText}>
                    <SkeletonLine width={0.7} />
                    <SkeletonLine width={0.2} height={11} />
                  </div>
                </div>
              ))}
            </SkeletonGroup>
          )}
          {list.isError && list.items.length === 0 && (
            <EmptyState
              icon={<CircleAlert />}
              title={errorMessage(list.error)}
              action={<Button onClick={() => void list.refetch()}>{t('common.retry')}</Button>}
            />
          )}
          {list.isSuccess && visible.length === 0 && !list.hasNextPage && (
            <EmptyState icon={<BellOff />} title={onlyUnread ? t('inbox.emptyUnread') : t('inbox.empty')} />
          )}
          {visible.map((item, index) => (
            <Fragment key={item.id}>
              {!preview && (!index || dayLabel(visible[index - 1].created_at) !== dayLabel(item.created_at)) && (
                <div className={styles.day}>{dayLabel(item.created_at)}</div>
              )}
              <NotificationRow item={item} typeName={item.kind} onOpen={open} />
            </Fragment>
          ))}
          {(!preview || !visible.length) && (visible.length > 0 || list.hasNextPage) && (
            <div className={styles.footer}>
              {list.isFetchingNextPage ? (
                <Spinner size={24} />
              ) : list.hasNextPage ? (
                <Button size="sm" onClick={() => void list.fetchNextPage()}>
                  {t('inbox.loadMore')}
                </Button>
              ) : (
                <span className={styles.end}>{t('inbox.end')}</span>
              )}
            </div>
          )}
        </div>
      </div>
      {preview && (
        <button
          type="button"
          className={styles.openCenter}
          onClick={() => {
            close?.()
            navigate('/inbox')
          }}
        >
          {t('inbox.openCenter')}
        </button>
      )}
    </section>
  )
}
