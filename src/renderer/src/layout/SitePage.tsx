import { Navigate, useSearchParams } from 'react-router'
import { canonicalSiteUrl } from '@shared/site'
import { nativeReviewRoute, siteAdminRoute } from '@shared/review-route'
import { EmbeddedSitePage } from '../components/EmbeddedSitePage'
import { Spinner } from '../components/Spinner'
import { useAuthStateQuery } from '../features/account/use-session'
import { NotFoundPage } from './NotFoundPage'

export function SitePage(): React.JSX.Element {
  const [params] = useSearchParams()
  const auth = useAuthStateQuery()
  const path = params.get('path')
  const url = path?.startsWith('/') && !path.startsWith('//') ? canonicalSiteUrl(path) : null
  if (!url) return <NotFoundPage />
  const staffRoute = nativeReviewRoute(url) ?? siteAdminRoute(url)
  if (staffRoute) return <Navigate replace to={staffRoute} />
  if (auth.isPending || auth.data?.status === 'pending') return <Spinner />
  const username = auth.data?.status === 'signedIn' ? auth.data.username : undefined
  return <EmbeddedSitePage key={username} kind="site" path={url.pathname + url.search + url.hash} username={username} />
}
