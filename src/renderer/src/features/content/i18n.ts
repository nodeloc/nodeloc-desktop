import { defineMessages } from '../../i18n/define'

export default defineMessages({
  'zh-CN': {
    reference: {
      user: '用户卡片：{{name}}', node: '节点卡片：n/{{name}}', tag: '标签卡片：#{{name}}',
      failed: '卡片加载失败', missing: '暂时无法查看这张卡片', leave: '退出 n/{{name}}',
      block: '屏蔽 @{{name}}', unblock: '取消屏蔽 @{{name}}',
      status: '设置状态', emoji: '状态表情', message: '状态文字', pause: '暂停通知', clear: '清除当前状态', clearAt: '什么时候清除',
      expiry: { never: '不清除', '1h': '1 小时后', '2h': '2 小时后', tomorrow: '明天', custom: '自定义时间' }
    },
    copyCode: '复制代码',
    codeCopied: '代码已复制',
    spoiler: '剧透内容，点击查看',
    quoteFrom: '{{name}} 说：',
    openQuote: '跳转到原帖',
    playVideo: '播放视频',
    videoProcessing: '视频正在转码',
    videoFailed: '视频无法播放',
    openVideo: '打开视频',
    hidden: {
      join: '加入节点',
      reply: '回复后可见',
      login: '登录后可见',
      pay: '支付 {{amount}} 能量后可见',
      payClosed: '付费内容已关闭',
      trust: '需要更高的信任等级才能查看',
      unlockedReply: '回复可见内容',
      unlockedLogin: '登录可见内容',
      unlockedPay: '付费内容'
    },
    poll: {
      voters: '{{count}} 人投票',
      open: '进行中',
      closed: '已结束',
      multiple: '多选（{{min}}–{{max}} 项）',
      closesAt: '截止于 {{time}}',
      resultsHidden: '投票后可查看结果',
      resultsOnClose: '投票结束后公布结果',
      signInToVote: '登录后才能投票',
      vote: '投票',
      removeVote: '撤销投票'
    },
    image: {
      open: '查看大图'
    }
  },
  en: {
    reference: {
      user: 'User card: {{name}}', node: 'Node card: n/{{name}}', tag: 'Tag card: #{{name}}',
      failed: 'Could not load the card', missing: 'This card is unavailable', leave: 'Leave n/{{name}}',
      block: 'Block @{{name}}', unblock: 'Unblock @{{name}}',
      status: 'Set status', emoji: 'Status emoji', message: 'Status text', pause: 'Pause notifications', clear: 'Clear status', clearAt: 'Clear after',
      expiry: { never: 'Never', '1h': '1 hour', '2h': '2 hours', tomorrow: 'Tomorrow', custom: 'Custom time' }
    },
    copyCode: 'Copy code',
    codeCopied: 'Code copied',
    spoiler: 'Spoiler — click to reveal',
    quoteFrom: '{{name}} said:',
    openQuote: 'Go to the quoted post',
    playVideo: 'Play video',
    videoProcessing: 'Video is still processing',
    videoFailed: 'This video can’t be played',
    openVideo: 'Open video',
    hidden: {
      join: 'Join node',
      reply: 'Reply to see this',
      login: 'Sign in to see this',
      pay: 'Pay {{amount}} energy to see this',
      payClosed: 'Paid content is closed',
      trust: 'A higher trust level is needed to see this',
      unlockedReply: 'Visible after replying',
      unlockedLogin: 'Visible when signed in',
      unlockedPay: 'Paid content'
    },
    poll: {
      voters: '{{count}} voters',
      open: 'Open',
      closed: 'Closed',
      multiple: 'Choose {{min}}–{{max}}',
      closesAt: 'Closes {{time}}',
      resultsHidden: 'Vote to see results',
      resultsOnClose: 'Results show when the poll closes',
      signInToVote: 'Sign in to vote',
      vote: 'Vote',
      removeVote: 'Remove vote'
    },
    image: {
      open: 'View image'
    }
  }
})
