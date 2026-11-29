import { SITE_HOSTS } from './site'

const STATIC_HOST = 'static.nodeloc.com'
const IMAGE_PATH = /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i
const FILE_PATH = /\.(?:7z|aac|avi|csv|docx?|epub|flac|gz|m4[av]|mkv|mov|mp[34]|ogg|ogv|pdf|pptx?|rar|tar|tgz|txt|wav|webm|xlsx?|zip)$/i

/** Attachment URLs keep their original origin and signed query when opened or saved. */
export function isSiteAssetHost(url: URL): boolean {
  return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password && !url.port
    && (url.hostname === STATIC_HOST || SITE_HOSTS.includes(url.hostname))
}

export function siteAttachmentKind(url: URL): 'image' | 'file' | null {
  if (!isSiteAssetHost(url)) return null
  if (IMAGE_PATH.test(url.pathname)) return 'image'
  if (url.hostname === STATIC_HOST || /^\/(?:uploads|secure-uploads)\//.test(url.pathname) || FILE_PATH.test(url.pathname)) return 'file'
  return null
}
