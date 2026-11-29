import { useAuthState } from '../account/use-session'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { showToast } from '../../components/toast-store'
import type { AppPreferences, LanguagePreference } from '@shared/bridge'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { cx } from '../../lib/cx'
import switcherStyles from '../../layout/ThemeSwitcher.module.css'
import { APP_PREFERENCES_KEY } from './preferences'

const LANGUAGES: readonly LanguagePreference[] = ['system', 'zh-CN', 'en']

export function LanguageSwitcher(): React.JSX.Element {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const auth = useAuthState()
  const describe = useErrorMessage()
  const preferences = useQuery({
    queryKey: APP_PREFERENCES_KEY,
    queryFn: () => window.nodeloc.app.getPreferences(),
    staleTime: Infinity
  })
  const update = useMutation({
    mutationFn: async (language: LanguagePreference) => {
      if (auth.status === 'signedIn' && language !== 'system') {
        await apiRequest({
          method: 'POST',
          path: '/api/v1/locale',
          json: { locale: language },
          expectedUsername: auth.username,
          priority: 'user'
        })
      }
      return window.nodeloc.app.updatePreferences({ language })
    },
    onError: (error) => showToast(describe(error), 'danger'),
    onSuccess: (next) => {
      queryClient.setQueryData<AppPreferences>(APP_PREFERENCES_KEY, next)
    }
  })
  const current = update.isPending ? update.variables : preferences.data?.language

  return (
    <div className={switcherStyles.switcher} role="radiogroup" aria-label={t('settings.appearance.language')}>
      {LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          role="radio"
          disabled={update.isPending}
          aria-checked={current === language}
          className={cx(switcherStyles.option, current === language && switcherStyles.selected)}
          onClick={() => update.mutate(language)}
        >
          {t(`settings.appearance.languages.${language}`)}
        </button>
      ))}
    </div>
  )
}
