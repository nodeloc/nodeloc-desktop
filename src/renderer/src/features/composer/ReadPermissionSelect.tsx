import { useTranslation } from 'react-i18next'
import form from './ComposerForm.module.css'
import { TIERS } from './tiers'

interface ReadPermissionSelectProps {
  id?: string
  /** null = public, 0 = signed in, otherwise a minimum reader tier. */
  value: number | null
  maxTier: number
  onChange: (value: number | null) => void
}

export function ReadPermissionSelect({ id, value, maxTier, onChange }: ReadPermissionSelectProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <select
      id={id}
      className={form.select}
      value={value === null ? '' : String(value)}
      onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
    >
      <option value="">{t('composer.readPermission.everyone')}</option>
      <option value="0">{t('composer.readPermission.level0')}</option>
      {TIERS.filter(level => level > 0 && (level <= maxTier || level === value)).map((level) => (
        <option key={level} value={level} disabled={level > maxTier}>
          {t('composer.readPermission.level', { tier: t(`composer.tiers.${level}`) })}
        </option>
      ))}
    </select>
  )
}
