export interface DraftShowResponse {
  draft: { data: Record<string, unknown>; revision: number } | null
}

export interface DraftSaveResponse { revision: number }

/** Mention candidates after conversion to the autocomplete component's fields. */
export interface UserSearchResponse {
  users: Array<{ id?: number; username: string; name?: string | null; avatar_template: string }>
  groups?: Array<{ name: string; full_name?: string | null }>
}

export interface CreatePostResponse {
  post: { id: number; post_number: number }
  held: boolean
}
