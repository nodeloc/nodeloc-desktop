import { defineMessages } from '../../i18n/define'

export default defineMessages({
  'zh-CN': {
    title: '审核队列', admin: '管理后台', signedOut: '登录后查看审核队列', denied: '当前账号没有全站审核权限',
    adminDenied: '当前账号没有后台访问权限', loadFailed: '管理页面加载失败', back: '返回队列',
    missing: '找不到这条审核项', all: '全部类型', types: '审核类型', states: '审核状态',
    pending: '待处理', approved: '已成立', rejected: '不成立', ignored: '已忽略',
    risk: '风控依据', riskFailed: '风控依据暂时无法获取', riskScore: '风控分 {{score}}', priority: '优先处理',
    history: '处理记录', resolvedBy: '处理人', reason: '原因', removal: '原处理原因', appeal: '申诉说明',
    reasonCode: '原因分类', matched: '命中词', hosts: '外部主机', profile: '主页', status: '状态',
    hidden: '已隐藏', deleted: '已删除', permanent: '永久', legacy: '旧站迁移的处罚', penalty: '原处罚', similar: '仍生效的同类处罚',
    cannotLift: '由你作出，须由其他审核人员解除', hasAppeal: '也在申诉中', improve: '申诉 · 我会改', mistaken: '申诉 · 判错了',
    allowedHosts: '已批准的主机', appVersion: '第 {{n}} 版申请', externalLinks: '含站外链接', clawed: '追回能量 {{n}}',
    holds: { watched_word: '命中屏蔽词', observed: '作者正在被观察', newcomer: '新注册的账号', channel: '频道同步的内容', other: '其他原因' },
    penalties: { silence: '全站禁言', suspend: '全站封禁', mute: '节点内禁言', ban: '节点内封禁' },
    removals: { hide: '隐藏帖子', topic: '删除主题', post: '删除帖子' },
    levels: ['正常', '观察中', '清零', '限制互动', '禁言', '封禁'],
    evidence: { confidence: 'AI 置信度 {{n}}%', inferred: '按信号时间推测的关联帖子，未经确认。', strong: '强信号', noScore: '该账号尚无风控计分。',
      reviewed: '只送审，等待人工确认', autoHidden: '系统已隐藏', rule: '违反发帖规则', spam: '疑似垃圾内容', next: '预计升至', exempt: '白名单到 {{until}}',
      observed: '接下来 {{n}} 帖需先审核', author: '作者概况', authorStats: '发帖 {{posts}}，被删 {{deleted}}，被举报 {{reported}} 次',
      account: '账号背景', registered: '注册于 {{at}}', context: '同设备账号 {{device}}（{{deviceBanned}} 个封禁中），同注册 IP 账号 {{ip}}（{{ipBanned}} 个封禁中），处罚 {{penalties}} 次，申诉 {{appeals}} 次',
      state: { active: '计分中', settled: '已处理', revoked: '已撤销', expired: '已过期' },
      signals: { banned_device: '与封禁账号使用同一设备', ai_spam: 'AI 判定垃圾内容', template_content: '模板化内容', device_batch_signup: '同设备批量注册', disposable_email: '临时邮箱', signup_burst: '网段内短时大量注册', shared_device: '多个账号共用设备', self_repeat: '重复发布内容', ip_batch_signup: '同 IP 批量注册', domain_batch_signup: '同邮箱域名批量注册', checkin_regular: '签到时刻过于规律', checkin_crowded_ip: '同 IP 多账号签到', generated_username: '疑似生成的用户名', similar_usernames: '批量相似用户名', like_ring: '互刷赞' } },
    outcome: '处理结论', deductions: '扣除声望 {{n}}', refunded: '已返还声望 {{n}}',
    outcomes: { delete_post: '删除了帖子', hide_post: '隐藏了帖子', reject: '不成立', ignore: '已忽略', approve: '通过', uphold: '维持原处理', restore: '恢复了内容', lift: '解除了处罚', warn_node: '警告了节点主', read_only_node: '节点设为只读', ban_node: '封禁了节点', flag_link: '标为不安全', restore_post: '事后恢复了帖子', false_positive: '误判，撤销处置', lenient: '从宽处理，撤销处置', confirm: '确认判定，维持处置', post_rejected: '帖子判为不成立，撤销相关处置', author_fixed: '作者修改后已恢复', penalize_user: '处罚了作者', domains_approved: '批准了外部主机', domains_partial: '批准了部分主机', domains_rejected: '拒绝了外部主机', auto_approved: '旧版本已自动批准', revert_one: '回退一级', signal_revoke: '撤销信号' },
    kinds: {
      report: '帖子举报', pending_post: '待审帖子', registration: '注册', risk_flag: '风控', risk_appeal: '风控申诉',
      app_version: '应用版本', app_report: '应用举报', app_domains: '应用外部主机', ad_report: '广告举报',
      node_report: '节点举报', link_report: '链接举报', content_appeal: '内容申诉', penalty_appeal: '处罚申诉',
      node_restriction_appeal: '节点处罚申诉'
    },
    events: { author_edit: '作者改了帖子', rejudge_ok: '复判通过', rejudge_rule: '复判仍违反发帖规则', rejudge_spam: '复判为垃圾内容' }
  },
  en: {
    title: 'Review queue', admin: 'Administration', signedOut: 'Sign in to view the review queue', denied: 'This account cannot review site-wide cases',
    adminDenied: 'This account cannot access administration', loadFailed: 'Could not load the administration page', back: 'Return to queue',
    missing: 'Review item not found', all: 'All types', types: 'Review types', states: 'Review statuses',
    pending: 'Pending', approved: 'Upheld', rejected: 'Dismissed', ignored: 'Ignored',
    risk: 'Risk evidence', riskFailed: 'Risk evidence is temporarily unavailable', riskScore: 'Risk score {{score}}', priority: 'Priority',
    history: 'Case history', resolvedBy: 'Reviewed by', reason: 'Reason', removal: 'Original removal reason', appeal: 'Appeal',
    reasonCode: 'Reason category', matched: 'Matched terms', hosts: 'External hosts', profile: 'Profile', status: 'Status',
    hidden: 'Hidden', deleted: 'Deleted', permanent: 'Permanent', legacy: 'Legacy penalty', penalty: 'Original penalty', similar: 'Other active penalties of this type',
    cannotLift: 'Issued by you and must be lifted by another reviewer', hasAppeal: 'Under appeal', improve: 'Appeal · Will improve', mistaken: 'Appeal · Mistaken decision',
    allowedHosts: 'Previously approved hosts', appVersion: 'Requested in version {{n}}', externalLinks: 'Contains external links', clawed: '{{n}} energy reclaimed',
    holds: { watched_word: 'Matched a watched term', observed: 'Author under observation', newcomer: 'New account', channel: 'Synced from a channel', other: 'Other reason' },
    penalties: { silence: 'Site-wide silence', suspend: 'Site-wide suspension', mute: 'Node mute', ban: 'Node ban' },
    removals: { hide: 'Post hidden', topic: 'Topic deleted', post: 'Post deleted' },
    levels: ['Normal', 'Under observation', 'Energy clawback', 'Limited interactions', 'Silenced', 'Suspended'],
    evidence: { confidence: 'AI confidence {{n}}%', inferred: 'Association inferred from timing and unconfirmed.', strong: 'Strong signal', noScore: 'This account has no recorded risk score.',
      reviewed: 'Awaiting human review', autoHidden: 'Hidden by the system', rule: 'Posting rules violation', spam: 'Suspected spam', next: 'Next level', exempt: 'Allowlisted until {{until}}',
      observed: 'Next {{n}} posts require review', author: 'Author overview', authorStats: '{{posts}} posts, {{deleted}} deleted, reported {{reported}} times',
      account: 'Account background', registered: 'Joined {{at}}', context: '{{device}} accounts share a device ({{deviceBanned}} suspended), {{ip}} share a registration IP ({{ipBanned}} suspended), {{penalties}} penalties, {{appeals}} appeals',
      state: { active: 'Active', settled: 'Settled', revoked: 'Revoked', expired: 'Expired' },
      signals: { banned_device: 'Device shared with suspended account', ai_spam: 'AI spam verdict', template_content: 'Template content', device_batch_signup: 'Batch device signups', disposable_email: 'Disposable email', signup_burst: 'Signup burst on network', shared_device: 'Shared device', self_repeat: 'Repeated content', ip_batch_signup: 'Batch IP signups', domain_batch_signup: 'Batch email-domain signups', checkin_regular: 'Regular check-in times', checkin_crowded_ip: 'Many check-ins from one IP', generated_username: 'Apparently generated username', similar_usernames: 'Batch of similar usernames', like_ring: 'Coordinated likes' } },
    outcome: 'Resolution', deductions: '{{n}} reputation deducted', refunded: '{{n}} reputation refunded',
    outcomes: { delete_post: 'Post deleted', hide_post: 'Post hidden', reject: 'Dismissed', ignore: 'Ignored', approve: 'Approved', uphold: 'Original decision upheld', restore: 'Content restored', lift: 'Penalty lifted', warn_node: 'Node owner warned', read_only_node: 'Node made read-only', ban_node: 'Node banned', flag_link: 'Flagged as unsafe', restore_post: 'Post restored after review', false_positive: 'False positive, enforcement reversed', lenient: 'Leniency, enforcement reversed', confirm: 'Finding confirmed', post_rejected: 'Post finding dismissed, enforcement reversed', author_fixed: 'Restored after author edit', penalize_user: 'Author penalized', domains_approved: 'External hosts approved', domains_partial: 'Selected hosts approved', domains_rejected: 'External hosts rejected', auto_approved: 'Legacy version automatically approved', revert_one: 'Reduced one level', signal_revoke: 'Risk signal revoked' },
    kinds: {
      report: 'Post report', pending_post: 'Pending post', registration: 'Registration', risk_flag: 'Risk flag', risk_appeal: 'Risk appeal',
      app_version: 'App version', app_report: 'App report', app_domains: 'External app hosts', ad_report: 'Ad report',
      node_report: 'Node report', link_report: 'Link report', content_appeal: 'Content appeal', penalty_appeal: 'Penalty appeal',
      node_restriction_appeal: 'Node restriction appeal'
    },
    events: { author_edit: 'Author edited the post', rejudge_ok: 'Passed re-evaluation', rejudge_rule: 'Rules violation confirmed', rejudge_spam: 'Spam confirmed' }
  }
})
