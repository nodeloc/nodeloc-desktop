import type { UpdateState } from '@shared/bridge'
import { useEffect, useEffectEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { showToast } from '../../components/toast-store'
import { subscribeToUpdateState } from './update-state'

export function UpdateNotifications(): null {
  const { t } = useTranslation()
  const { pathname, search } = useLocation()
  const announced = useRef(new Set<string>())
  const onState = useEffectEvent(({ status, version }: UpdateState) => {
    if ((status !== 'ready' && status !== 'manual') || !version) return
    const key = `${status}:${version}`
    if (announced.current.has(key)) return
    announced.current.add(key)
    if (pathname === '/settings' && new URLSearchParams(search).get('tab') === 'about') return
    showToast(t(`settings.about.updateNotifications.${status}`, { version }), status === 'ready' ? 'success' : 'neutral')
  })
  useEffect(() => subscribeToUpdateState(onState), [])
  return null
}
