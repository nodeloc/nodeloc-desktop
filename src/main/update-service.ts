import { EventEmitter } from 'node:events'
import type { UpdateState } from '@shared/bridge'

/** The v1 release registry publishes Android and iOS builds only. */
export class UpdateService extends EventEmitter {
  state(): UpdateState { return { status: 'unavailable' } }

  async check(): Promise<UpdateState> { return this.state() }
}
