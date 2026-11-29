import { apiRequest } from '../../api/client'
import type { ApiTopic } from '../../api/v1-topics'

export interface NodeBatch {
  slug: string
  topics: ApiTopic[]
  cursor?: string | null
}

const pageSize = 20

/** The custom-feed API sorts by activity or heat. Merge the v1 per-node publication feeds for the third tab. */
export async function newestFeedPage(slugs: readonly string[], previous?: NodeBatch[]) {
  const streams: NodeBatch[] = previous
    ? previous.map(stream => ({ ...stream, topics: [...stream.topics] }))
    : slugs.map(slug => ({ slug, topics: [] }))
  const topics: ApiTopic[] = []
  while (topics.length < pageSize) {
    await Promise.all(streams.filter(stream => !stream.topics.length && stream.cursor !== null).map(async stream => {
      const page = await apiRequest<{ topics: ApiTopic[]; next_cursor?: string | null }>({
        path: '/api/v1/topics', query: { node: stream.slug, sort: 'fresh', cursor: stream.cursor, limit: pageSize }
      })
      stream.topics = page.topics
      stream.cursor = page.topics.length ? page.next_cursor ?? null : null
    }))
    let newest: NodeBatch | undefined
    for (const stream of streams) {
      const topic = stream.topics[0]
      if (!topic) continue
      const best = newest?.topics[0]
      if (!best || Date.parse(topic.created_at) > Date.parse(best.created_at) ||
        (Date.parse(topic.created_at) === Date.parse(best.created_at) && topic.id > best.id)) newest = stream
    }
    if (!newest) break
    topics.push(newest.topics.shift()!)
  }
  const remaining = streams.filter(stream => stream.topics.length || stream.cursor)
  return { topics, streams: remaining.length ? remaining : undefined }
}
