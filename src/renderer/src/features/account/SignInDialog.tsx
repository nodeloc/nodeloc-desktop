import { DESKTOP_SIGN_IN_PROVIDERS, type DesktopSignInProvider } from '@shared/site'
import type { AuthCompletion } from '@shared/bridge'
import { ExternalLink, LogIn, X } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import mark from '../../assets/nodeloc-mark.svg'
import githubMark from '../../assets/brands/github.svg'
import googleMark from '../../assets/brands/google.svg'
import telegramMark from '../../assets/brands/telegram.svg'
import { Button, IconButton } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { ApiException, apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { showToast } from '../../components/toast-store'
import { useOpenLink } from '../../lib/open-link'
import { useSignInDialog } from './sign-in-store'
import styles from './SignInDialog.module.css'
import { AUTH_STATE_KEY, useAuthState } from './use-session'

type FailureReason = Extract<AuthCompletion, { ok: false }>['reason']

const providerMarks: Record<DesktopSignInProvider, string> = {
  github: githubMark, google: googleMark, telegram: telegramMark
}

export function SignInDialog(): React.JSX.Element {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const open = useSignInDialog((state) => state.open)
  const hide = useSignInDialog((state) => state.hide)
  const openLink = useOpenLink()
  const openSitePage = (path: string) => { hide(); openLink(path) }
  const show = useSignInDialog((state) => state.show)
  const auth = useAuthState()
  const [callbackUrl, setCallbackUrl] = useState('')
  const [failure, setFailure] = useState<FailureReason | null>(null)
  const [recovering, setRecovering] = useState(false)
  const [busy, setBusy] = useState(false)
  const previousStatus = useRef(auth.status)

  const appInfo = useQuery({ queryKey: ['app-info'], queryFn: () => window.nodeloc.app.getInfo(), staleTime: Infinity })
  const usesTestWindow = appInfo.data?.isPackaged === false

  const providers = useQuery({
    queryKey: ['auth-providers'],
    enabled: open && (auth.status === 'signedOut' || auth.status === 'expired'),
    staleTime: 5 * 60_000,
    queryFn: () => apiRequest<{ providers: Array<{ name: string; label: string }> }>({ path: '/api/v1/auth/providers' })
  })
  const shortcuts = DESKTOP_SIGN_IN_PROVIDERS.flatMap(name => {
    const provider = providers.data?.providers.find(p => p.name === name)
    return provider ? [{ name, label: provider.label }] : []
  })
  useEffect(() => { if (!open) setRecovering(false) }, [open])

  useEffect(() => {
    if (previousStatus.current !== 'signedIn' && auth.status === 'signedIn') {
      hide()
      setCallbackUrl('')
      setFailure(null)
      showToast(t('account.signedIn', { username: auth.username ?? '' }), 'success')
    }
    previousStatus.current = auth.status
  }, [auth.status, auth.username, hide, t])

  useEffect(
    () =>
      window.nodeloc.events.onAuthError((reason) => {
        setFailure(reason)
        show()
      }),
    [show]
  )

  const setState = (state: Awaited<ReturnType<typeof window.nodeloc.auth.getState>>): void => {
    queryClient.setQueryData(AUTH_STATE_KEY, state)
  }

  const start = async (provider?: DesktopSignInProvider): Promise<void> => {
    if (busy) return
    setFailure(null)
    setBusy(true)
    try { setState(await window.nodeloc.auth.start(provider)) }
    catch { setFailure('network') }
    finally { setBusy(false) }
  }

  const cancel = async (): Promise<void> => {
    setFailure(null)
    setState(await window.nodeloc.auth.cancel())
  }

  const complete = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (!callbackUrl.trim()) return
    setBusy(true)
    try {
      const result = await window.nodeloc.auth.completeWithUrl(callbackUrl.trim())
      if (result.ok) setState(result.state)
      else setFailure(result.reason)
    } catch { setFailure('network') }
    finally { setBusy(false) }
  }

  const pending = auth.status === 'pending'
  const expired = auth.status === 'expired'
  const title = pending ? t(usesTestWindow ? 'account.testWindow.waitingTitle' : 'account.waitingTitle')
    : recovering ? t('account.recoverTitle') : expired ? t('account.expiredTitle') : t('account.signInTitle')

  return (
    <Dialog
      open={open}
      onClose={hide}
      bare
      width={420}
      title={title}
    >
      <div className={styles.content}>
        <div className={styles.close}>
          <IconButton label={t('common.close')} size="sm" onClick={hide} data-dialog-close>
            <X />
          </IconButton>
        </div>
        <img src={mark} width={44} height={44} className={styles.mark} alt="" />
        <h2>{title}</h2>
        {pending ? (
          <>
            <div className={styles.waiting}>
              <Spinner size={32} />
              <p>{t(usesTestWindow ? 'account.testWindow.waitingIntro' : 'account.waitingIntro')}</p>
            </div>
            <div className={styles.row}>
              <Button icon={<ExternalLink />} onClick={() => void window.nodeloc.auth.reopenBrowser().catch(() => setFailure('network'))}>
                {t(usesTestWindow ? 'account.testWindow.reopen' : 'account.reopenBrowser')}
              </Button>
              <Button variant="ghost" onClick={() => void cancel()}>
                {t('account.cancel')}
              </Button>
            </div>
            {appInfo.data?.isPackaged && <form className={styles.paste} onSubmit={(event) => void complete(event)}>
              <label htmlFor="auth-callback">{t('account.pasteHint')}</label>
              <div className={styles.pasteRow}>
                <input
                  id="auth-callback"
                  value={callbackUrl}
                  onChange={(event) => setCallbackUrl(event.target.value)}
                  placeholder={t('account.pastePlaceholder')}
                  spellCheck={false}
                  autoComplete="off"
                />
                <Button type="submit" variant="primary" disabled={!callbackUrl.trim() || busy}>
                  {t('account.complete')}
                </Button>
              </div>
            </form>}
          </>
        ) : recovering ? <PasswordRecovery onBack={() => setRecovering(false)} onOpenWeb={() => openSitePage('/login')} /> : (
          <>
            <p>{expired ? t('account.expiredIntro') : t(usesTestWindow ? 'account.testWindow.intro' : 'account.signInIntro')}</p>
            <div className={styles.accountLinks}>
              <button type="button" className={styles.forgot} onClick={() => setRecovering(true)}>{t('settings.menu.forgot')}</button>
            </div>
            <Button
              variant="primary"
              icon={<LogIn strokeWidth={2.5} />}
              className={styles.primary}
              disabled={busy}
              onClick={() => void start()}
            >
              {expired ? t('account.signInAgain') : t(usesTestWindow ? 'account.testWindow.open' : 'account.openBrowser')}
            </Button>
            {!!shortcuts.length && <>
              <div className={styles.divider}>{t('account.providerChoice')}</div>
              <div className={styles.providers}>{shortcuts.map(provider =>
                <button key={provider.name} type="button" disabled={busy} onClick={() => void start(provider.name)}>
                  <img src={providerMarks[provider.name]} alt="" width={18} height={18} draggable={false} data-brand={provider.name} />
                  {provider.label}
                </button>)}</div>
            </>}
            <div className={styles.accountLinks}>
              <span>{t('account.noAccount')}</span><button type="button" onClick={() => openSitePage('/register')}>{t('settings.menu.register')}</button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={hide}>{t('settings.menu.browse')}</button>
            </div>
          </>
        )}
        {failure && (
          <p className={styles.error} role="alert">
            {t(`account.errors.${failure}`)}
          </p>
        )}
      </div>
    </Dialog>
  )
}

function PasswordRecovery({ onBack, onOpenWeb }: { onBack: () => void; onOpenWeb: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const [email, setEmail] = useState('')
  const submit = useMutation({
    mutationFn: () => apiRequest({ method: 'POST', path: '/api/v1/auth/password-reset', json: { email: email.trim() }, priority: 'user' })
  })
  const captcha = submit.error instanceof ApiException && (
    submit.error.error.errorType?.startsWith('captcha_') || submit.error.error.kind === 'challenged'
  )
  return <form className={styles.recovery} onSubmit={event => { event.preventDefault(); if (!submit.isPending) submit.mutate() }}>
    {submit.isSuccess ? <p role="status">{t('account.recoverySent')}</p> : <>
      <label>{t('account.recoveryEmail')}<input autoComplete="email" type="email" required maxLength={254} value={email} disabled={submit.isPending} onChange={event => { setEmail(event.target.value); submit.reset() }}/></label>
      {submit.isError && <p className={styles.error} role="alert">{describe(submit.error)}</p>}
      {captcha ? <Button onClick={onOpenWeb}>{t('account.recoveryWeb')}</Button> :
        <Button type="submit" variant="primary" disabled={submit.isPending || !email.trim()}>{t('account.sendReset')}</Button>}
    </>}
    <Button variant="ghost" onClick={onBack}>{t('account.backToSignIn')}</Button>
  </form>
}
