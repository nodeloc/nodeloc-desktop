import { defineMessages } from '../../i18n/define'

export default defineMessages({
  'zh-CN': {
    mine: '我的声望', tiers: '段位，点按查看', current: '当前段位', past: '已达成', ahead: '还没达成',
    back: '回到我的段位', progress: '这一段已走完', completed: '已完成', week: '本周 {{value}}',
    pending: '待结算 {{value}}', top: '已是最高段位', joined: '注册即有', threshold: '门槛 {{threshold}} 声望',
    required: '需要 {{threshold}} 声望，还差 {{gap}}', next: '距离{{name}}还差 {{gap}} 声望',
    silver: '完成新人指引并注册满 {{days}} 天，或再得 {{gap}} 声望',
    silverPast: '完成新人指引并注册满 {{days}} 天，或 {{threshold}} 声望',
    onboardingDone: '新人指引已完成，注册满 {{days}} 天后自动升到白银',
    paused: '{{date}} 之前暂停升级', review: '声望已够，等待管理员复核', legendReview: '声望已够，等待人工评定'
  },
  en: {
    mine: 'My reputation', tiers: 'Explore reputation tiers', current: 'Current tier', past: 'Reached', ahead: 'Not reached',
    back: 'Back to my tier', progress: 'Tier progress', completed: 'Complete', week: 'This week {{value}}',
    pending: '{{value}} pending', top: 'You have reached the highest tier', joined: 'Granted at registration',
    threshold: 'Requires {{threshold}} reputation', required: 'Requires {{threshold}} reputation · {{gap}} to go',
    next: '{{gap}} reputation to reach {{name}}',
    silver: 'Complete onboarding and reach an account age of {{days}} days, or earn {{gap}} more reputation',
    silverPast: 'Complete onboarding and reach an account age of {{days}} days, or earn {{threshold}} reputation',
    onboardingDone: 'Onboarding complete. You reach Silver when your account is {{days}} days old.',
    paused: 'Upgrades paused until {{date}}', review: 'Target reached. Awaiting administrator review.',
    legendReview: 'Target reached. Awaiting manual assessment.'
  }
})
