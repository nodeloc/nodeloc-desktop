import { AppWindow, Bookmark, Ellipsis, ExternalLink, FoldHorizontal, Hash, LinkIcon, MessageSquare, PanelRightClose, PanelRightOpen, PenLine, UnfoldHorizontal, X } from 'lucide-react'
import { SITE_ORIGIN } from '@shared/site'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { topicBackgroundLocation } from '../../lib/topic-detail-navigation'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { ReplyDock } from '../composer/ReplyDock'
import { useComposer } from '../composer/composer-store'
import { usePostOverride } from '../interactions/post-overrides'
import { useBookmarkToggle } from '../interactions/use-bookmark'
import type { Post, TopicView } from '../../api/types'
import { IconButton } from '../../components/Button'
import { DropdownMenu } from '../../components/DropdownMenu'
import { showToast } from '../../components/toast-store'
import { paths } from '../../lib/routes'
import { isPopoutWindow } from '../windows/window-mode'
import { openInNewWindow } from '../windows/open-window'
import styles from './ReaderFrame.module.css'
import { useReaderLayout } from './reader-store'
import { TopicDetailPanel } from './TopicDetailPanel'

interface ReaderFrameProps {
  /** Missing while the topic loads. */
  topic?: TopicView
  op?: Post
  children: ReactNode
}

/** Topic toolbar, scrollable thread, reply composer and optional topic information. */
export function ReaderFrame({ topic, op, children }: ReaderFrameProps): React.JSX.Element {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const requireSignIn = useRequireSignIn()
  const signedIn = useAuthState().status === 'signedIn'
  const [writing, setWriting] = useState(false)
  const session = useComposer(state => state.session)
  const background = topicBackgroundLocation(location.state)
  const canReply = topic && op && !topic.closed && !topic.archived && (!signedIn || topic.details.can_create_post)
  const closeReader = () => {
    if (isPopoutWindow) window.close()
    else navigate(background ? background.pathname + background.search + background.hash : paths.home(), { replace: true, state: background?.state })
  }
  const showInfo = useReaderLayout((state) => state.showInfo)
  const toggleInfo = useReaderLayout((state) => state.toggleInfo)
  const fullWidth = useReaderLayout((state) => state.fullWidth)
  const toggleFullWidth = useReaderLayout((state) => state.toggleFullWidth)

  return (
    <section className={styles.frame} data-reference-node={topic?.node_slug}>
      <header className={styles.toolbar}>
        <span className={styles.title}><Hash aria-hidden="true" />{t('reader.title')}</span>
        <div className={styles.actions}>
          <IconButton
            label={t('reader.fullWidth')}
            title={t(fullWidth ? 'reader.useDefaultWidth' : 'reader.useFullWidth')}
            aria-pressed={fullWidth}
            className={fullWidth ? styles.toggleOn : undefined}
            onClick={toggleFullWidth}
          >
            {fullWidth ? <FoldHorizontal /> : <UnfoldHorizontal />}
          </IconButton>
          {topic && <ReaderTopicMenu topicId={topic.id} post={op} />}
          <IconButton
            label={showInfo ? t('reader.hideInfo') : t('reader.showInfo')}
            aria-pressed={showInfo}
            className={showInfo ? styles.toggleOn : undefined}
            onClick={toggleInfo}
          >
            {showInfo ? <PanelRightClose /> : <PanelRightOpen />}
          </IconButton>
          <IconButton label={t('common.close')} onClick={closeReader}><X /></IconButton>
        </div>
      </header>
      <div className={styles.body}>
        <div className={styles.thread} data-full-width={fullWidth}>
          {children}
          {canReply && !session && (writing && signedIn ? (
            <ReplyDock target={{ topicId: topic.id, topicTitle: topic.title }} compactDone={() => setWriting(false)} />
          ) : (
            <button className={styles.replyPrompt} onClick={() => { if (requireSignIn()) setWriting(true) }}>
              <PenLine /><span>{t('reader.writeComment')}</span><MessageSquare />
            </button>
          ))}
        </div>
        {showInfo && topic && (
          <aside className={styles.info} aria-label={t('reader.panel.info')}>
            <TopicDetailPanel topicId={topic.id} />
          </aside>
        )}
      </div>
    </section>
  )
}

function ReaderTopicMenu({ topicId, post }: { topicId: number; post?: Post }): React.JSX.Element {
  const { t } = useTranslation()
  const bookmarked = usePostOverride(post?.id)?.bookmarked ?? Boolean(post?.bookmarked)
  const toggleBookmark = useBookmarkToggle()
  const url = `${SITE_ORIGIN}/t/${topicId}`
  const copyLink = async (): Promise<void> => {
    await window.nodeloc.shell.copyText(url)
    showToast(t('reader.linkCopied'), 'success')
  }
  return (
    <DropdownMenu
      trigger={({ open, toggle }) =>
        <IconButton label={t('nav.more')} aria-haspopup="menu" aria-expanded={open} onClick={toggle}><Ellipsis /></IconButton>
      }
      items={[
        ...(post ? [{
          key: 'bookmark',
          label: t(bookmarked ? 'interactions.bookmark.remove' : 'interactions.bookmark.add'),
          icon: <Bookmark fill={bookmarked ? 'currentColor' : 'none'} />,
          onSelect: () => void toggleBookmark(post.id, bookmarked, post.bookmark_id)
        }] : []),
        { key: 'copy', label: t('reader.copyLink'), icon: <LinkIcon />, onSelect: () => void copyLink() },
        { key: 'browser', label: t('reader.openInBrowser'), icon: <ExternalLink />, onSelect: () => void window.nodeloc.browser.open(url) },
        { key: 'window', label: t('windows.openInNewWindow'), icon: <AppWindow />, onSelect: () => void openInNewWindow(paths.topic(topicId)) }
      ]}
    />
  )
}
