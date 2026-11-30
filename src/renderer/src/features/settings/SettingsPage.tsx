import { type AppPreferences, type NotificationSettings, type UpdateState } from '@shared/bridge'
import { Download, ExternalLink, RefreshCw, Volume2, VolumeX, X } from 'lucide-react'
import { SITE_ORIGIN } from '@shared/site'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router'
import { AccountPreferences } from './AccountPreferences'
import { settingsGroups } from './menu-labels'
import { AppearanceSettings } from './AppearanceSettings'
import { ProfileSettings } from './ProfileSettings'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import { Switch } from '../../components/Switch'
import { showToast } from '../../components/toast-store'
import { SignOutDialog } from '../account/SignOutDialog'
import { ShortcutList } from '../shortcuts/ShortcutHelpDialog'
import {
  AccountGuard,
  MyAccount,
  AccountStatus,
  LinkedAccounts,
  ServerPreferences,
  BlockList,
  DraftsAndCache
} from './AccountPanels'
import { useAuthState } from '../account/use-session'
import { LanguageSwitcher } from './LanguageSwitcher'
import { APP_PREFERENCES_KEY } from './preferences'
import { subscribeToUpdateState } from './update-state'
import styles from './SettingsPage.module.css'

import { NOTIFICATIONS_KEY } from './preferences'

export function SettingsPage(): React.JSX.Element {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const tab = params.get('tab') || 'appearance'
  const allRows = settingsGroups.flatMap(([, rows]) => [...rows]) as string[]
  const active = allRows.includes(tab) || tab === 'about' ? tab : 'appearance'
  const label = (id: string) => t('settings.menu.' + id)
  const info = useQuery({ queryKey: ['app-info'], queryFn: () => window.nodeloc.app.getInfo(), staleTime: Infinity })
  const auth = useAuthState()
  const [confirmingSignOut, setConfirmingSignOut] = useState(false)
  const location = useLocation()
  const navigationType = useNavigationType()
  // Tabs replace their entry. Other entry points (for example a notification)
  // can still push a different settings URL while this screen stays mounted.
  const entries = useRef([location.key])
  const enteredDirectly = useRef(location.key === 'default')
  useLayoutEffect(() => {
    const keys = entries.current
    if (keys.at(-1) === location.key) return
    if (navigationType === 'REPLACE') keys[keys.length - 1] = location.key
    else if (navigationType === 'POP' && keys.includes(location.key)) keys.splice(keys.indexOf(location.key) + 1)
    else keys.push(location.key)
  }, [location.key, navigationType])
  const exit = useCallback(() => {
    if (enteredDirectly.current) navigate('/', { replace: true })
    else navigate(-entries.current.length)
  }, [navigate])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role=dialog]')) exit()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [exit])
  return (
    <div className={styles.page}>
      <aside className={styles.sidebar}>
        <nav aria-label={t('settings.title')}>
          {settingsGroups.map(([group, rows]) => (
            <div key={group}>
              <h2>{label(group)}</h2>
              {rows.map((id) => (
                <button
                  type="button"
                  key={id}
                  aria-current={id === active ? 'page' : undefined}
                  onClick={() => setParams(id === 'appearance' ? {} : { tab: id }, { replace: true })}
                >
                  {label(id)}
                </button>
              ))}
            </div>
          ))}
          {auth.status === 'signedIn' && (
            <button type="button" className={styles.signOut} onClick={() => setConfirmingSignOut(true)}>
              {label('signOut')}
            </button>
          )}
          <button className={styles.version} type="button" onClick={() => setParams({ tab: 'about' }, { replace: true })}>
            {t('settings.menu.version', { version: info.data?.version ?? '…' })}
          </button>
        </nav>
        <SignOutDialog open={confirmingSignOut} onClose={() => setConfirmingSignOut(false)} />
      </aside>
      <div className={styles.viewport}>
        <div className={active === 'appearance' ? `${styles.content} ${styles.appearanceContent}` : styles.content}>
          <h1 className={styles.heading}>{active === 'about' ? t('settings.about.title') : label(active)}</h1>
          {active === 'appearance' && <AppearanceSettings />}
          {active === 'notifications' && (
            <>
              <NotificationSection />
              <AccountPreferences section="notifications" />
            </>
          )}
          {active === 'profile' && (
            <>
              <ProfileSettings />
              <AccountPreferences section="profile" />
            </>
          )}
          {active === 'language' && (
            <>
              <LanguageSwitcher />
              {auth.status === 'signedIn' && <ServerPreferences section="language" />}
            </>
          )}
          {active === 'shortcuts' && <ShortcutList />}
          {active === 'drafts' && <DraftsAndCache />}
          {active === 'window' && <WindowSection />}
          {['account', 'identities', 'privacy', 'status', 'feed', 'blocks'].includes(active) && (
            <AccountGuard key={auth.username}>
              {active === 'account' && <MyAccount />}
              {active === 'identities' && <LinkedAccounts />}
              {active === 'privacy' && <ServerPreferences section="privacy" />}
              {active === 'status' && <AccountStatus />}
              {active === 'feed' && <ServerPreferences section="feed" />}
              {active === 'blocks' && <BlockList />}
            </AccountGuard>
          )}
          {active === 'about' && <AboutSection />}
        </div>
        <button className={styles.close} type="button" onClick={exit} aria-label={t('common.close')}>
          <X />
          <small>Esc</small>
        </button>
      </div>
    </div>
  )
}

function Section({
  title,
  intro,
  children
}: {
  title: string
  intro?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {intro && <p className={styles.intro}>{intro}</p>}
      <div className={styles.card}>{children}</div>
    </section>
  )
}

function NotificationSection(): React.JSX.Element {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const settings = useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: () => window.nodeloc.notifications.getSettings(),
    staleTime: Infinity
  })
  const update = useMutation({
    mutationFn: (patch: Partial<NotificationSettings>) => window.nodeloc.notifications.updateSettings(patch),
    onSuccess: (next) => queryClient.setQueryData(NOTIFICATIONS_KEY, next)
  })

  const value = settings.data
  return (
    <Section title={t('settings.notifications.title')} intro={t('settings.notifications.intro')}>
      {value && (
        <>
          <div className={styles.desktopAlertRow}>
            <Switch
              checked={value.enabled}
              disabled={update.isPending}
              onChange={(enabled) => update.mutate({ enabled })}
              label={t('settings.notifications.enabled')}
            />
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('settings.notifications.sound')}
              title={t('settings.notifications.sound')}
              aria-pressed={value.sound}
              disabled={!value.enabled || update.isPending}
              onClick={() => update.mutate({ sound: !value.sound })}
            >
              {value.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </Button>
          </div>
          <Switch
            checked={value.unreadBadge}
            disabled={update.isPending}
            onChange={(unreadBadge) => update.mutate({ unreadBadge })}
            label={t('settings.menu.unreadBadge')}
            description={t('settings.menu.unreadBadgeHint')}
          />{' '}
        </>
      )}
    </Section>
  )
}

function WindowSection(): React.JSX.Element {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const info = useQuery({ queryKey: ['app-info'], queryFn: () => window.nodeloc.app.getInfo(), staleTime: Infinity })
  const preferences = useQuery({
    queryKey: APP_PREFERENCES_KEY,
    queryFn: () => window.nodeloc.app.getPreferences(),
    staleTime: Infinity
  })
  const update = useMutation({
    mutationFn: (patch: Partial<AppPreferences>) => window.nodeloc.app.updatePreferences(patch),
    onSuccess: (next) => queryClient.setQueryData(APP_PREFERENCES_KEY, next)
  })

  const value = preferences.data
  const packaged = info.data?.isPackaged ?? false
  return (
    <Section title={t('settings.window.title')}>
      {value && (
        <>
          <Switch
            checked={value.closeToTray}
            onChange={(closeToTray) => update.mutate({ closeToTray })}
            label={t('settings.window.closeToTray')}
            description={t('settings.window.closeToTrayHint')}
          />
          <Switch
            checked={value.launchAtLogin}
            disabled={!packaged}
            onChange={(launchAtLogin) => update.mutate({ launchAtLogin })}
            label={t('settings.window.launchAtLogin')}
            description={packaged ? t('settings.window.launchAtLoginHint') : t('settings.window.devOnly')}
          />
        </>
      )}
    </Section>
  )
}

function AboutSection(): React.JSX.Element {
  const { t } = useTranslation()
  const info = useQuery({ queryKey: ['app-info'], queryFn: () => window.nodeloc.app.getInfo(), staleTime: Infinity })
  const [update, setUpdate] = useState<UpdateState>({ status: 'idle' })

  useEffect(() => subscribeToUpdateState(setUpdate, () => setUpdate({ status: 'error', error: 'network' })), [])

  const updateAction = useMutation({
    mutationFn: (action: 'check' | 'install') => window.nodeloc.updates[action](),
    onSuccess: setUpdate,
    onError: (_error, action) => setUpdate((state) => ({
      status: 'error',
      version: state.version,
      error: action === 'install' ? 'installer' : 'network'
    }))
  })
  const openDownload = useMutation({
    mutationFn: () => window.nodeloc.updates.openDownload(),
    onError: () => showToast(t('settings.about.couldNotOpenDownload'), 'danger')
  })

  const busy = update.status === 'checking' || update.status === 'downloading' || update.status === 'installing'
  const progress = Math.max(0, Math.min(100, Math.round(update.progress ?? 0)))
  const statusKey =
    update.status === 'error'
      ? `settings.about.updateErrors.${update.error ?? 'network'}`
      : `settings.about.updateStatus.${update.status}`
  return (
    <div className={styles.section}>
      <div className={styles.account}>
        <span className={styles.accountName}>
          NodeLoc Desktop · {t('settings.about.version', { version: info.data?.version ?? '' })}
        </span>
        <Button
          size="sm"
          variant="ghost"
          icon={<ExternalLink />}
          onClick={() => void window.nodeloc.browser.open(SITE_ORIGIN)}
        >
          {t('settings.about.website')}
        </Button>
      </div>
      <div className={styles.updateRow}>
        <div className={styles.updateCopy}>
          <span role="status">{t(statusKey, { version: update.version, progress })}</span>
          {update.status === 'downloading' && (
            <div
              className={styles.updateTrack}
              role="progressbar"
              aria-label={t('settings.about.downloadProgress')}
              aria-valuenow={progress}
            >
              <span style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
        <div className={styles.updateActions}>
          {update.status === 'ready' ? (
            <Button
              size="sm"
              variant="primary"
              disabled={updateAction.isPending}
              icon={<Download />}
              onClick={() => updateAction.mutate('install')}
            >
              {t('settings.about.installUpdate')}
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={busy || updateAction.isPending || update.status === 'unavailable'}
              icon={<RefreshCw className={busy ? styles.spinning : undefined} />}
              onClick={() => updateAction.mutate('check')}
            >
              {t(update.status === 'error' ? 'settings.about.retryUpdate' : 'settings.about.checkForUpdates')}
            </Button>
          )}
          {(update.status === 'manual' || (update.status === 'error' && update.version)) && (
            <Button
              size="sm"
              variant={update.status === 'manual' ? 'primary' : 'ghost'}
              disabled={updateAction.isPending || openDownload.isPending}
              icon={<ExternalLink />}
              onClick={() => openDownload.mutate()}
            >
              {t('settings.about.openUpdateDownload')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
