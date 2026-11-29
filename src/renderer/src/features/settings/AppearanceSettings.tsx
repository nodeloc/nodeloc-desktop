import {
  contrastRatio,
  deriveDesktopPalette,
  normalizeHex,
  paletteColors,
  type PaletteColors,
  type PaletteMode
} from '@shared/appearance-palette'
import type { ThemeSource } from '@shared/bridge'
import { Check } from 'lucide-react'
import { useId, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { useThemeSource } from '../../layout/ThemeSwitcher'
import { Switch } from '../../components/Switch'
import { useDesktopListPreferences, useReadingMode } from '../feed/reading-mode-store'
import { useAccountPalettes } from './use-account-palettes'
import styles from './AppearanceSettings.module.css'

const modes = ['light', 'dark'] as const
const themes = ['light', 'dark', 'system'] as const
const listStyles = ['card', 'compact', 'title'] as const
const densities = ['comfortable', 'standard', 'compact'] as const
const textSizes = ['small', 'standard', 'large'] as const
const fields = ['bg', 'text', 'accent'] as const
const prefix = 'settings.appearance.'
const darkQuery = '(prefers-color-scheme: dark)'

function subscribeToTheme(listener: () => void): () => void {
  const media = window.matchMedia(darkQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

function systemMode(): PaletteMode {
  return window.matchMedia(darkQuery).matches ? 'dark' : 'light'
}

function schemeLabelKey(mode: PaletteMode, scheme: string): string {
  return prefix + 'schemes.' + (scheme === 'default' ? mode + 'Default' : scheme)
}

function RadioGroup<T extends string>({ label, values, current, onSelect, optionLabel, children, className, disabled }: {
  label: string
  values: readonly T[]
  current?: T
  onSelect: (value: T) => void
  optionLabel: (value: T) => string
  children?: (value: T) => ReactNode
  className?: string
  disabled?: boolean
}): React.JSX.Element {
  const name = useId()
  return (
    <div className={className ?? styles.segment} role="radiogroup" aria-label={label}>
      {values.map(value => (
        <label key={value} className={styles.option}>
          <input type="radio" name={name} value={value} aria-label={optionLabel(value)}
            checked={current === value} disabled={disabled} onChange={() => onSelect(value)} />
          {children ? children(value) : <span>{optionLabel(value)}</span>}
        </label>
      ))}
    </div>
  )
}

type ThemeTokens = ReturnType<typeof deriveDesktopPalette>

function ThemeSample({ theme, light, dark }: { theme: ThemeSource; light: ThemeTokens; dark: ThemeTokens }): React.JSX.Element {
  if (theme === 'system') {
    return <span aria-hidden="true" className={styles.themeSample}
      style={{ background: `linear-gradient(115deg, ${light['--bg']} 50%, ${dark['--bg']} 50%)` }} />
  }
  return <span aria-hidden="true" data-mode={theme} className={styles.themeSample} style={theme === 'light' ? light : dark}>
    <span className={styles.themeFrame} />
    <span className={styles.themeSidebar} />
    <span className={styles.themeBody}><i /><i /><i /></span>
  </span>
}

function ColorField({ field, value, disabled, update }: {
  field: keyof PaletteColors; value: string; disabled: boolean; update: (next: string) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const id = useId()
  const label = t(prefix + 'fields.' + field + '.label')
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)

  function commit(): void {
    if (draft === null) return
    const input = draft.trim()
    const next = normalizeHex(input.startsWith('#') ? input : '#' + input)
    if (!next) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setDraft(null)
    if (next !== value) update(next)
  }

  return <div className={styles.colorField}>
    <label className={styles.swatch} style={{ backgroundColor: value }}>
      <input type="color" value={value} disabled={disabled} aria-label={label}
        onChange={event => {
          setDraft(null)
          setInvalid(false)
          update(event.currentTarget.value.toUpperCase())
        }} />
    </label>
    <div className={styles.fieldInfo}>
      <label htmlFor={id}>{label}</label>
      <p id={id + '-hint'}>{t(prefix + 'fields.' + field + '.hint')}</p>
    </div>
    <input id={id} type="text" spellCheck={false} autoComplete="off"
      className={styles.hex} disabled={disabled} value={draft ?? value}
      aria-label={t(prefix + 'hexLabel', { label })} aria-invalid={invalid}
      aria-describedby={invalid ? id + '-error' : id + '-hint'}
      onChange={event => { setDraft(event.currentTarget.value); setInvalid(false) }}
      onBlur={commit} onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        }
        if (event.key === 'Escape' && draft !== null) {
          event.preventDefault()
          event.stopPropagation()
          setDraft(null)
          setInvalid(false)
        }
      }} />
    {invalid && <p className={styles.fieldError} id={id + '-error'} role="alert">{t(prefix + 'invalidHex')}</p>}
  </div>
}

function PalettePreview({ mode, scheme, name, tokens }: {
  mode: PaletteMode; scheme: string; name: string; tokens: ThemeTokens
}): React.JSX.Element {
  const { t } = useTranslation()
  return <div className={styles.preview}>
    <h3>{t(prefix + 'preview', { mode: t(prefix + 'modes.' + mode), name })}</h3>
    <div className={styles.previewWindow} style={tokens} data-palette-preview="" data-edit-mode={mode} data-active-scheme={scheme}>
      <div aria-hidden="true" className={styles.previewFrame} />
      <div aria-hidden="true" className={styles.previewSidebar}><i /><i /><i /></div>
      <div className={styles.previewBody}>
        <small>{t(prefix + 'previewMeta')}</small>
        <strong>{t(prefix + 'previewTitle')}</strong>
        <p><Trans i18nKey={prefix + 'previewBody'} components={{ emphasis: <b /> }} /></p>
        <div className={styles.previewActions}>
          <b>▲ 386</b><small>{t(prefix + 'previewComments')}</small><span>{t('deskFeed.write')}</span>
        </div>
      </div>
    </div>
    <p>{t(prefix + 'previewHint')}</p>
  </div>
}

export function AppearanceSettings(): React.JSX.Element {
  const { t } = useTranslation()
  const theme = useThemeSource()
  const { palettes, catalog, select, isReady, error, retry, signedIn } = useAccountPalettes()
  const { listStyle, setListStyle, density, setDensity } = useDesktopListPreferences()
  const bodyTextSize = useReadingMode(state => state.bodyTextSize)
  const reducedMotion = useReadingMode(state => state.reducedMotion)
  const describeError = useErrorMessage()
  const [target, setTarget] = useState<PaletteMode | null>(null)
  const [resetCount, setResetCount] = useState(0)
  const system = useSyncExternalStore(subscribeToTheme, systemMode)
  const mode = target ?? (theme.current === 'light' || theme.current === 'dark' ? theme.current : system)
  const presets = catalog[mode]
  const choices = [...presets.map(preset => preset.key), 'custom']
  const selected = palettes[mode]
  const defaultColors = paletteColors(mode, { scheme: 'default', custom: null }, catalog)
  const custom = selected.custom ?? defaultColors
  const light = deriveDesktopPalette('light', paletteColors('light', palettes.light, catalog), palettes.light.tokens)
  const dark = deriveDesktopPalette('dark', paletteColors('dark', palettes.dark, catalog), palettes.dark.tokens)
  const preview = mode === 'light' ? light : dark
  const contrast = contrastRatio(preview['--text'], preview['--bg'])
  const secondaryContrast = contrastRatio(preview['--muted-62'], preview['--bg'])
  const verdict = contrast >= 15 ? 'strong' : contrast >= 7 ? 'clear' : contrast >= 4.5 ? 'soft' : 'faint'
  const schemeName = (scheme: string): string => t(schemeLabelKey(mode, scheme) + '.name', { defaultValue: scheme })
  const themeName = (source: ThemeSource): string => t(prefix + 'modes.' + source)

  return <div className={styles.appearance}>
    <section>
      <h2>{t(prefix + 'theme')}</h2>
      <RadioGroup label={t(prefix + 'theme')} values={themes} current={theme.current}
        onSelect={value => { theme.setSource(value); setTarget(null) }}
        optionLabel={themeName} className={styles.themes}>
        {value => <><ThemeSample theme={value} light={light} dark={dark} /><span className={styles.themeLabel}><i />{themeName(value)}</span></>}
      </RadioGroup>
    </section>

    <section>
      <div className={styles.schemeHeading}>
        <div>
          <h2>{t(prefix + 'palette')}</h2>
          <p>{t(prefix + (signedIn ? 'paletteHint' : 'guestHint'))}</p>
        </div>
        <RadioGroup label={t(prefix + 'editMode')} values={modes} current={mode}
          onSelect={setTarget} optionLabel={value => t(prefix + 'edit.' + value)} />
      </div>
      <RadioGroup label={t(prefix + 'palette')} className={styles.schemes} values={choices} disabled={!isReady}
        current={selected.scheme} onSelect={scheme => select(mode, scheme, scheme === 'custom' ? custom : undefined)}
        optionLabel={schemeName}>
        {key => {
          const preset = presets.find(item => item.key === key)
          const tokens = deriveDesktopPalette(mode, preset ?? custom, preset?.tokens)
          return <span className={styles.scheme} style={tokens}>
            <span className={styles.schemeSample} aria-hidden="true"><i /><i /><i /></span>
            <span className={styles.schemeCaption}><span>
              <strong>{schemeName(key)}</strong>
              <small>{t(schemeLabelKey(mode, key) + '.hint', { defaultValue: '' })}</small>
            </span>{selected.scheme === key && <i aria-hidden="true"><Check size={12} strokeWidth={3} /></i>}</span>
          </span>
        }}
      </RadioGroup>
      <div className={styles.editor}>
        <div className={styles.fields}>
          <div className={styles.editorHeading}>
            <h3>{t(prefix + 'customColors')}</h3>
            <button type="button" disabled={!isReady} onClick={() => {
              select(mode, 'custom', defaultColors)
              setResetCount(count => count + 1)
            }}>
              {t(prefix + 'reset', { name: schemeName('default') })}
            </button>
          </div>
          {fields.map(field => <ColorField key={`${mode}-${field}-${resetCount}-${signedIn}`} field={field} value={custom[field]} disabled={!isReady}
            update={next => select(mode, 'custom', { ...custom, [field]: next })} />)}
          <p className={styles.contrast} data-low-contrast={contrast < 4.5}>
            {t(prefix + 'contrast', { ratio: contrast.toFixed(1), verdict: t(prefix + 'verdict.' + verdict) })}
          </p>
          <p className={styles.contrast} data-low-contrast={secondaryContrast < 4.5}>
            {t(prefix + (secondaryContrast < 4.5 ? 'secondaryWarning' : 'secondaryContrast'), { ratio: secondaryContrast.toFixed(1) })}
          </p>
        </div>
        <PalettePreview mode={mode} scheme={selected.scheme} name={schemeName(selected.scheme)} tokens={preview} />
      </div>
      {Boolean(error) && <div className={styles.failure} role="alert">
        <span>{describeError(error)}</span>
        <Button size="sm" onClick={retry}>{t('common.retry')}</Button>
      </div>}
    </section>

    <section>
      <h2>{t('settings.listAndText')}</h2>
      <div className={styles.listRow}>
        <div><h3>{t(prefix + 'listStyle')}</h3><p>{t(prefix + 'listHint')}</p></div>
        <RadioGroup label={t(prefix + 'listStyle')} values={listStyles} current={listStyle}
          onSelect={setListStyle} optionLabel={value => t(prefix + 'list.' + value)} />
      </div>
      <div className={styles.listRow}>
        <div><h3>{t(prefix + 'density')}</h3><p>{t(prefix + 'densityHint')}</p></div>
        <RadioGroup label={t(prefix + 'density')} values={densities} current={density}
          onSelect={setDensity} optionLabel={value => t(prefix + 'densities.' + value)} />
      </div>
      <div className={styles.listRow}>
        <div><h3>{t(prefix + 'bodyTextSize')}</h3><p>{t(prefix + 'bodyTextHint')}</p></div>
        <RadioGroup label={t(prefix + 'bodyTextSize')} values={textSizes} current={bodyTextSize}
          onSelect={useReadingMode.getState().setBodyTextSize} optionLabel={value => t(prefix + 'textSizes.' + value)} />
      </div>
      <Switch checked={reducedMotion} onChange={useReadingMode.getState().setReducedMotion}
        label={t(prefix + 'reduceMotion')} description={t(prefix + 'reduceMotionHint')} />
    </section>
  </div>
}
