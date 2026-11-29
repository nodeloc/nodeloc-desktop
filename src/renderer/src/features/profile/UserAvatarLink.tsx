import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import { paths } from '../../lib/routes'

export function UserAvatarLink({ username, ...props }: { username: string } & Omit<ComponentProps<typeof Link>, 'to'>) {
  return <Link {...props} to={paths.user(username)} aria-label={'@' + username} aria-haspopup="dialog"
    data-user-avatar={username} data-post-reference="user" data-reference-name={username} />
}
