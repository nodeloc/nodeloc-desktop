import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useRequireSignIn } from '../account/use-session'
import { IconButton } from '../../components/Button'
import { paths } from '../../lib/routes'
import { CustomFeedDialog, type CustomFeedDialogMode } from './CustomFeedDialog'

/** Sidebar row under the custom feeds list. Opens the new feed once created. */
export function CreateCustomFeedButton(): React.JSX.Element {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const requireSignIn = useRequireSignIn()
  const [dialog, setDialog] = useState<CustomFeedDialogMode | null>(null)

  return (
    <>
      <IconButton size="sm" label={t('customFeeds.create')} onClick={() => { if (requireSignIn()) setDialog({ mode: 'create' }) }}>
        <Plus />
      </IconButton>
      <CustomFeedDialog
        state={dialog}
        onClose={() => setDialog(null)}
        onSaved={(feed) => navigate(paths.customFeed(feed.username, feed.slug))}
      />
    </>
  )
}
