import { useTranslation } from 'react-i18next'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { useToastStore } from './toast-store'
import styles from './ToastHost.module.css'

export function ToastHost(): React.JSX.Element {
  const { t } = useTranslation()
  const toast = useToastStore((state) => state.toast)
  const dismiss = useToastStore((state) => state.dismiss)

  return (
    <div className={styles.host} role="status" aria-live="polite">
      {toast && (
        <div key={toast.id} className={styles.toast} data-tone={toast.tone}>
          {toast.tone === 'success' && <CircleCheck />}
          {toast.tone === 'danger' && <CircleAlert />}
          <span>{toast.message}</span>
          {toast.undo && <button type="button" onClick={() => {
            dismiss()
            void toast.undo?.()
          }}>{t('interactions.bookmark.undo')}</button>}
        </div>
      )}
    </div>
  )
}
