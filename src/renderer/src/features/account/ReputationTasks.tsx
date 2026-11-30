import { ArrowRight, Check, Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useComposer } from '../composer/composer-store'
import { ReferenceLink } from './AccountPanelParts'
import type { TaskOverview } from './use-achievements'
import styles from './AchievementsPage.module.css'

export function ReputationTasks({ overview }: { overview: TaskOverview }) {
  const { t } = useTranslation()
  const { tasks, week_cap, week_reputation, reputation_eligible } = overview
  if (!tasks?.length) return null
  const capText = !reputation_eligible ? 'capLocked' : week_reputation >= week_cap ? 'capFull' : 'cap'
  return (
    <section aria-label={t('deskAccount.tasks')}>
      <header className={styles.taskHeader}>
        <h2>{t('deskAccount.tasks')}</h2>
        <span>{t('reputation.' + capText, { cap: week_cap })}</span>
        {reputation_eligible && week_cap > 0 && <small>{t('deskAccount.weeklyRep')} <b>{week_reputation}</b> / {week_cap}
          <progress aria-label={t('deskAccount.weeklyRep')} value={week_reputation} max={week_cap} />
        </small>}
      </header>
      <div className={styles.tasks}>
        {tasks.map(task => {
          const pct = task.done ? 100 : Math.min(100, Math.max(0, task.progress / Math.max(1, task.target) * 100))
          return <div key={task.key} className={styles.task} data-complete={task.done}>
            <div className={styles.taskTop}>
              <span className={styles.ring} role="progressbar" aria-label={task.title}
                aria-valuemin={0} aria-valuemax={task.target} aria-valuenow={Math.min(task.target, task.progress)}>
                <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" />
                  {pct > 0 && <circle cx="20" cy="20" r="16" pathLength="100" strokeDasharray={pct + ' 100'} />}</svg>
                {task.done ? <Check size={16} /> : <b>{task.progress}/{task.target}</b>}
              </span>
              <span className={styles.period} data-period={task.period}>{t(task.period === 'weekly' ? 'deskAccount.weeklyTask' : 'deskAccount.daily')}</span>
              <span className={styles.reward} title={t('deskAccount.energy')}><Zap size={13} />+{task.energy}</span>
              {task.reputation > 0 && <span className={styles.taskRep}>+{task.reputation} {t('deskAccount.reputation')}</span>}
            </div>
            <strong>{task.title}</strong>
            <div className={styles.taskFoot}>
              {task.done ? t('deskAccount.completed') : task.compose
                ? <button onClick={() => useComposer.getState().openNewTopic()}>{task.cta || task.title}<ArrowRight size={14}/></button>
                : task.href ? <><ReferenceLink label={task.cta || task.title} url={task.href}/><ArrowRight size={14}/></>
                : t('reputation.auto')}
            </div>
          </div>
        })}
      </div>
    </section>
  )
}
