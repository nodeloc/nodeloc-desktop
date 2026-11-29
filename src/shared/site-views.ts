export interface TagIndexRow {
  name: string
  label: string
  following: boolean
  today: number
  topicCount: number
}
export interface SiteProfilePanels {
  nodes: { slug: string; name: string }[]
  folders: { id: number; name: string }[]
}
export interface SiteTagPanel {
  label: string
  description: string
  following: boolean
  followers: number
  rules: string[]
  related: { name: string; label: string }[]
  leaders: { username: string; detail: string }[]
  filters: { href: string; label: string }[]
  topics: {
    id: number
    title: string
    node: string
    author: string
    tags: { name: string; label: string }[]
    replies: number
    solved: string
    time: string
  }[]
  previous?: string
  next?: string
}
export interface SitePostOrigin {
  id: number
  state: 'ok' | 'gated' | 'unavailable'
  title?: string
  node_slug?: string
  author?: string
  excerpt?: string
  footer?: string
}

export interface SiteViews {
  referenceCard(kind: ReferenceKind, name: string, username: string | null, node?: string): Promise<string | null>
  postOrigin(id: number, username: string | null): Promise<SitePostOrigin | null>
  tags(username: string | null): Promise<TagIndexRow[]>
  tag(name: string, username: string | null, filter?: string, page?: number): Promise<SiteTagPanel>
  profile(name: string, username: string | null): Promise<SiteProfilePanels>
}

export type ReferenceKind = 'user' | 'node' | 'tag'
