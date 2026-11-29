import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { showToast } from '../../components/toast-store'
import { AUTH_STATE_KEY } from './use-session'

export function SignOutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [busy, setBusy] = useState(false)
  const signOut = async () => {
    setBusy(true)
    try {
      const next = await window.nodeloc.auth.signOut()
      client.setQueryData(AUTH_STATE_KEY, next)
      onClose()
      showToast(t('account.signedOut'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('account.signOutConfirmTitle')}
      width={380}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={busy} variant="primary" onClick={() => void signOut()}>
            {t('account.signOut')}
          </Button>
        </>
      }
    >
      <p>{t('account.signOutConfirm')}</p>
    </Dialog>
  )
}
