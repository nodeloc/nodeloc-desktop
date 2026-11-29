import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './UserCardDialog.module.css'

export function PrivateNote({ owner, username }: { owner: string; username: string }) {
  const { t } = useTranslation()
  const key =
    'nodeloc.profile-note.' + encodeURIComponent(owner.toLowerCase()) + '/' + encodeURIComponent(username.toLowerCase())
  const [note, setNote] = useState(() => localStorage.getItem(key) ?? '')
  return (
    <label className={styles.note}>
      {t('settings.menu.privateNote')}
      <input
        maxLength={500}
        value={note}
        placeholder={t('settings.menu.privateHint')}
        onChange={(e) => {
          const value = e.target.value
          setNote(value)
          if (value) localStorage.setItem(key, value)
          else localStorage.removeItem(key)
        }}
      />
    </label>
  )
}
