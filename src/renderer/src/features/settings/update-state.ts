import type { UpdateState } from '@shared/bridge'

export function subscribeToUpdateState(onState: (state: UpdateState) => void, onError?: () => void): () => void {
  let subscribed = true
  let receivedEvent = false
  const unsubscribe = window.nodeloc.events.onUpdateState((state) => {
    receivedEvent = true
    onState(state)
  })
  void window.nodeloc.updates.getState().then(
    (state) => { if (subscribed && !receivedEvent) onState(state) },
    () => { if (subscribed && !receivedEvent) onError?.() }
  )
  return () => {
    subscribed = false
    unsubscribe()
  }
}
