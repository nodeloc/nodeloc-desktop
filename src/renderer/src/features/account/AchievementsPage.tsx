import { useState } from 'react'
import { useErrorMessage } from '../../api/use-error-message'
import { AchievementCatalog, AchievementDetail, AchievementShowcase } from './AchievementCatalog'
import { LoadState } from './AccountPanelParts'
import { ReputationHero } from './ReputationHero'
import { ReputationActivity, ReputationSources } from './ReputationSidebar'
import { ReputationTasks } from './ReputationTasks'
import { useAchievements } from './use-achievements'
import styles from './AchievementsPage.module.css'

export function AchievementsPage({ username }: { username: string }) {
  const { badges, rep, tasks, rules, ledger, pin } = useAchievements(username)
  const [selected, setSelected] = useState('')
  const describe = useErrorMessage()
  const selectBadge = (key: string) => {
    if (pin.isError) pin.reset()
    setSelected(key)
  }
  const pinError = pin.error && (!selected || pin.variables?.key === selected) ? describe(pin.error) : undefined
  if (badges.isPending && !rep.data && !tasks.data) return <LoadState />
  return (
    <div className={styles.page}>
      <div className={styles.main}>
        {rep.data ? <ReputationHero reputation={rep.data} waitDays={rules.data?.onboarding_wait_days} />
          : <LoadState error={rep.error} retry={() => void rep.refetch()} />}
        {tasks.data ? <ReputationTasks overview={tasks.data} />
          : <LoadState error={tasks.error} retry={() => void tasks.refetch()} />}
        {badges.data ? <>
          {pinError && !selected && <p role="alert">{pinError}</p>}
          <AchievementCatalog overview={badges.data} onSelect={selectBadge} onPin={pin.mutate} pinBusy={pin.isPending} />
        </> : <LoadState error={badges.error} retry={() => void badges.refetch()} />}
      </div>
      <aside className={styles.rail}>
        {badges.data && <AchievementShowcase overview={badges.data} onSelect={selectBadge} />}
        <ReputationActivity ledger={ledger} badges={badges.data?.achievements} tasks={tasks.data?.tasks}/>
        {rep.data && <ReputationSources rep={rep.data} rules={rules} />}
      </aside>
      {badges.data && <AchievementDetail overview={badges.data} selectedKey={selected} onClose={() => selectBadge('')}
        onPin={pin.mutate} pinBusy={pin.isPending} pinError={pinError} />}
    </div>
  )
}
