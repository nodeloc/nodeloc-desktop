import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { showToast } from '../../components/toast-store'
import { useAuthState } from '../account/use-session'

export function AnswerAction({ topicId, postId, accepted }: { topicId: number; postId: number; accepted: boolean }) {
  const { t } = useTranslation()
  const { username } = useAuthState()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const update = useMutation({
    mutationFn: () =>
      apiRequest({
        path: '/api/v1/posts/' + postId + '/accepted',
        method: 'PUT',
        expectedUsername: username,
        json: { accepted: !accepted }
      }),
    onError: (error) => showToast(describe(error), 'danger'),
    onSuccess: () => client.invalidateQueries({ queryKey: ['topic', topicId] })
  })
  return (
    <Button
      size="sm"
      variant="ghost"
      icon={<Check />}
      disabled={!username || update.isPending}
      onClick={() => update.mutate()}
    >
      {t(accepted ? 'deskAccount.undoAccept' : 'deskAccount.acceptReply')}
    </Button>
  )
}
