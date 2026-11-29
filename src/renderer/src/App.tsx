import { useRef } from 'react'
import { Navigate, Route, Routes, useLocation, type Location } from 'react-router'
import { AppDetailPage } from './features/apps/AppDetailPage'
import { AppsPage } from './features/apps/AppsPage'
import { ChatChannelPage } from './features/chat/ChatChannelPage'
import { ChatHomePage } from './features/chat/ChatHomePage'
import { CustomFeedPage } from './features/feed/CustomFeedPage'
import { MyNodesPage } from './features/account/MyNodesPage'
import { DeskAccountPage } from './features/account/DeskAccountPage'
import { DraftsPage } from './features/feed/DraftsPage'
import { HistoryPage } from './features/feed/HistoryPage'
import { GamesPage } from './features/discover/GamesPage'
import { RankPage } from './features/discover/RankPage'
import { TagsPage } from './features/discover/TagsPage'
import { FollowingPeoplePage } from './features/feed/FollowingPeoplePage'
import { FeedPage } from './features/feed/FeedPage'
import { TagFeedPage } from './features/feed/TagFeedPage'
import { Gallery } from './features/gallery/Gallery'
import { InboxPage } from './features/inbox/InboxPage'
import { MessagesPage } from './features/inbox/MessagesPage'
import { NodeModPage } from './features/node-mod/NodeModPage'
import { SiteReviewPage } from './features/node-mod/SiteReviewPage'
import { AdminPage } from './features/node-mod/AdminPage'
import { CategoryRedirect } from './features/nodes/CategoryRedirect'
import { NodeBrowsePage } from './features/nodes/NodeBrowsePage'
import { NodeGroupPage } from './features/nodes/NodeGroupPage'
import { NodeEventsPage } from './features/nodes/NodeEventsPage'
import { NodeRulesPage } from './features/nodes/NodeRulesPage'
import { NodePage } from './features/nodes/NodePage'
import { ProfilePage } from './features/profile/ProfilePage'
import { TopicPage } from './features/reader/TopicPage'
import { SearchPage } from './features/search/SearchPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { AppShell } from './layout/AppShell'
import { NotFoundPage } from './layout/NotFoundPage'
import { SitePage } from './layout/SitePage'
import { isTopicPath, topicBackgroundLocation } from './lib/topic-detail-navigation'

export function App(): React.JSX.Element {
  const location = useLocation()
  const retainedBackground = useRef<Location | null>(null)
  const topicRoute = isTopicPath(location.pathname)

  if (topicRoute) {
    retainedBackground.current = topicBackgroundLocation(location.state) ?? retainedBackground.current
  } else {
    retainedBackground.current = null
  }

  const backgroundLocation = topicRoute ? retainedBackground.current ?? undefined : undefined

  return (
    <Routes location={backgroundLocation ?? location}>
      <Route element={<AppShell topicLocation={backgroundLocation ? location : undefined} />}>
        <Route index element={<FeedPage />} />
        <Route path="following/people" element={<FollowingPeoplePage />} />
        <Route path="following" element={<FeedPage following />} />
        <Route path="drafts" element={<DraftsPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="energy" element={<DeskAccountPage screen="energy" />} />
        <Route path="achievements" element={<DeskAccountPage screen="achievements" />} />
        <Route path="trades" element={<DeskAccountPage screen="trades" />} />
        <Route path="invites" element={<DeskAccountPage screen="invite" />} />
        <Route path="feed/:filter" element={<FeedPage />} />
        <Route path="my/nodes" element={<MyNodesPage />} />
        <Route path="nodes" element={<NodeBrowsePage />} />
        <Route path="nodes/:parentId" element={<NodeGroupPage />} />
        <Route path="n/:slug" element={<NodePage />} />
        <Route path="n/:slug/tag/:nodeTag/:view?" element={<NodePage />} />
        <Route path="n/:slug/events" element={<NodeEventsPage />} />
        <Route path="n/:slug/rules" element={<NodeRulesPage />} />
        <Route path="n/:slug/:view" element={<NodePage />} />
        <Route path="n/:slug/mod" element={<NodeModPage />} />
        <Route path="n/:slug/mod/:section" element={<NodeModPage />} />
        <Route path="review" element={<SiteReviewPage />} />
        <Route path="admin/review" element={<Navigate replace to={'/review' + location.search} />} />
        <Route path="admin/*" element={<AdminPage />} />
        <Route path="c/:categoryId" element={<CategoryRedirect />} />
        <Route path="t/:topicId" element={<TopicPage />} />
        <Route path="t/:topicId/:postNumber" element={<TopicPage />} />
        <Route path="u/:username" element={<ProfilePage />} />
        <Route path="u/:username/:tab" element={<ProfilePage />} />
        <Route path="games" element={<GamesPage />} />
        <Route path="rank" element={<RankPage />} />
        <Route path="tags" element={<TagsPage />} />
        <Route path="tag/:slug" element={<TagFeedPage />} />
        <Route path="feeds/:slug" element={<CustomFeedPage />} />
        <Route path="f/:username/:slug" element={<CustomFeedPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="inbox" element={<InboxPage />} />
        <Route path="inbox/messages" element={<MessagesPage />} />
        <Route path="inbox/messages/group/:group" element={<MessagesPage />} />
        <Route path="chat" element={<ChatHomePage />} />
        <Route path="chat/:channelId" element={<ChatChannelPage />} />
        <Route path="chat/:channelId/:messageId" element={<ChatChannelPage />} />
        <Route path="apps" element={<AppsPage />} />
        <Route path="apps/:slug" element={<AppDetailPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="site" element={<SitePage />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
