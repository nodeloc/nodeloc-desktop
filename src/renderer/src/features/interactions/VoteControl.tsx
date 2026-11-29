import { useState } from 'react'
import type { VoteDirection } from '../../api/types'
import { useCurrentUser, useIsSignedIn } from '../account/use-session'
import { VoteRail } from '../vote/VoteRail'
import { usePostOverride, type VoteSnapshot } from './post-overrides'
import { useVote } from './use-vote'

interface VoteControlProps {
  postId: number
  authorId?: number
  fromFeed?: boolean
  base: VoteSnapshot
  orientation?: 'vertical' | 'horizontal'
}

export function VoteControl({ postId, authorId, base, fromFeed, orientation = 'vertical' }: VoteControlProps): React.JSX.Element {
  const snapshot = usePostOverride(postId)?.vote ?? base
  const signedIn = useIsSignedIn()
  const user = useCurrentUser()
  const own = user !== undefined && user.id === authorId
  const vote = useVote(fromFeed)
  const [busy, setBusy] = useState(false)

  async function cast(direction: VoteDirection) {
    if (busy) return
    setBusy(true)
    try { await vote(postId, snapshot, direction) }
    finally { setBusy(false) }
  }

  return <VoteRail score={snapshot.score} direction={snapshot.direction} orientation={orientation}
    canVoteUp={!signedIn || (!own && snapshot.canVoteUp)}
    canVoteDown={!signedIn || (!own && user?.can_vote_down === true && snapshot.canVoteDown)}
    busy={busy} onVote={direction => void cast(direction)} />
}
