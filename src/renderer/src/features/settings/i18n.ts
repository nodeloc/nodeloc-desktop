import { menuLabels } from './menu-labels'
import { defineMessages } from '../../i18n/define'

export default defineMessages({
  'zh-CN': {
    menu: menuLabels['zh-CN'],
    title: '设置',
    application: '应用',
    listAndText: '列表和文字',
    visibility: '主页展示',
    show_online: '显示在线状态',
    show_joined_nodes: '显示我加入的节点',
    delivery: '站外通知',
    quiet: '免打扰时段',
    quiet_from: '开始',
    quiet_to: '结束',
    matrix: '通知内容',
    matrixChannels: { desktop:'系统通知', site: '应用内', mail: '邮件', tg: 'Telegram' },
    matrixRows: {
      replies: '@我和回复',
      messages: '私信',
      activity: '赞和收藏',
      nodes: '节点动态',
      rewards: '抽奖和交易',
      security: '系统通知'
    },
    profile: {
      title: '个人资料',
      public: '公开资料',
      name: '显示名称',
      bio: '个人简介',
      location: '所在地',
      website: '个人网站',
      avatar: '更换头像',
      cover: '更换封面',
      save: '保存资料'
    },
    appearance: {
      title: '外观',
      language: '语言',
      languages: {
        system: '跟随系统',
        'zh-CN': '中文',
        en: 'English'
      },
      theme: '主题',
      readingMode: '话题列表阅读模式',
      modes: { light: '浅色', dark: '深色', system: '跟随系统' },
      palette: '配色方案',
      paletteHint: '和网页设置里的是同一套，跟着账号走；浅色、深色各选一套。',
      guestHint: '浅色、深色各选一套。登录后可与网页同步配色。',
      editMode: '编辑配色',
      edit: { light: '浅色用的配色', dark: '深色用的配色' },
      schemes: {
        lightDefault: { name: '默认', hint: '白底，品牌绿' },
        darkDefault: { name: '柔和', hint: '低对比，默认' },
        paper: { name: '暖纸', hint: '米色底，适合长文' },
        mist: { name: '冷灰', hint: '浅灰底，更柔和' },
        snow: { name: '雪地', hint: 'Nord 浅色' },
        latte: { name: '拿铁', hint: 'Catppuccin Latte' },
        deep: { name: '深邃', hint: '近黑底，对比更高' },
        graphite: { name: '石墨', hint: '中灰底' },
        nord: { name: '极地', hint: 'Nord' },
        mocha: { name: '摩卡', hint: 'Catppuccin Mocha' },
        custom: { name: '自定义', hint: '自己选颜色' }
      },
      customColors: '自定义颜色',
      reset: '恢复成「{{name}}」',
      fields: {
        bg: { label: '背景', hint: '最底层的颜色，侧栏和卡片由它推导' },
        text: { label: '文字', hint: '正文颜色，标题和次要信息由它推导' },
        accent: { label: '强调色', hint: '按钮、选中状态和高亮' }
      },
      hexLabel: '{{label}}的色值',
      invalidHex: '请输入有效的十六进制颜色，如 #007A52。',
      bodyTextSize: '正文字号', bodyTextHint: '只调整帖子正文和评论', textSizes: { small: '小', standard: '标准', large: '大' },
      reduceMotion: '减少动效', reduceMotionHint: '开启后直接切换。系统开启减少动效时也会生效。',
      secondaryContrast: '次要文字对比度 {{ratio}} : 1', secondaryWarning: '次要文字对比度 {{ratio}} : 1，低于 4.5 : 1，可能难以辨认。',
      contrast: '正文对比度 {{ratio}} : 1 · {{verdict}}',
      verdict: { strong: '对比很强，久看可能偏累', clear: '清晰，适合长时间阅读', soft: '可读，偏柔和', faint: '太淡了，正文会看不清' },
      preview: '预览 · {{mode}}正在用：{{name}}',
      previewMeta: 'n/indie · 林见川 · 12 分钟前',
      previewTitle: '做了三年的记账应用开源了',
      previewBody: '代码在仓库里，欢迎提 <emphasis>issue</emphasis>。',
      previewComments: '92 条评论',
      previewHint: '只选背景、文字、强调色三个颜色，侧栏、卡片、边线和次要文字自动推导。',
      listStyle: '主题列表样式',
      listHint: '首页信息流和节点里的主题列表',
      list: { card: '卡片', compact: '紧凑', title: '标题' },
      density: '界面密度',
      densityHint: '影响行高和间距',
      densities: { comfortable: '舒适', standard: '标准', compact: '紧凑' }
    },
    notifications: {
      title: '桌面通知',
      intro: '应用运行时（包括最小化到托盘时）通过 Windows 通知提醒你。窗口在前台时不弹出。',
      enabled: '允许系统通知',
      sound: '播放提示音',
      categories: {
        replies: '回复与提及',
        likes: '点赞、回应与助力',
        messages: '私信',
        chat: '聊天',
        rewards: '打赏、抽奖与精华',
        system: '徽章与其他系统通知'
      }
    },
    window: {
      title: '窗口与启动',
      closeToTray: '关闭窗口时最小化到托盘',
      closeToTrayHint: '关闭后仍在后台接收通知，可从托盘图标重新打开',
      launchAtLogin: '开机自动启动',
      launchAtLoginHint: '启动后停留在托盘',
      devOnly: '仅安装版可用'
    },
    account: {
      title: '账户',
      signedInAs: '已登录为 {{username}}',
      signedOut: '尚未登录',
      sitePreferences: '在网站上管理账户偏好',
      signOut: '退出登录',
      signIn: '登录'
    },
    about: {
      title: '关于',
      version: '版本 {{version}}',
      website: '访问 NodeLoc 网站',
      checkForUpdates: '检查更新',
      retryUpdate: '重试',
      installUpdate: '退出并安装',
      openUpdateDownload: '前往下载',
      couldNotOpenDownload: '无法打开更新下载链接',
      downloadProgress: '更新下载进度',
      updateNotifications: {
        ready: '{{version}} 已下载，可在「设置 → 关于」安装',
        manual: '{{version}} 已发布，可在「设置 → 关于」下载'
      },
      updateStatus: {
        idle: '打开应用时会自动检查更新',
        checking: '正在检查更新…',
        upToDate: '当前已是最新版本',
        downloading: '正在下载 {{version}}（{{progress}}%）',
        ready: '{{version}} 已下载，准备安装',
        manual: '{{version}} 已发布，请下载安装包更新',
        installing: '正在安装 {{version}}…',
        unavailable: '当前运行方式不支持内置更新'
      },
      updateErrors: {
        network: '检查更新失败，请稍后重试',
        invalidRelease: '更新信息无效',
        download: '更新下载失败，请稍后重试',
        verification: '更新文件校验失败，已停止安装',
        installer: '无法启动更新安装程序'
      }
    },
    saved: '设置已保存'
  },
  en: {
    menu: menuLabels.en,
    title: 'Settings',
    application: 'Application',
    listAndText: 'Lists and text',
    visibility: 'Profile visibility',
    show_online: 'Show online status',
    show_joined_nodes: 'Show joined nodes',
    delivery: 'Off-site notifications',
    quiet: 'Quiet hours',
    quiet_from: 'From',
    quiet_to: 'Until',
    matrix: 'Notification content',
    matrixChannels: { desktop:'System notifications',site: 'In app', mail: 'Email', tg: 'Telegram' },
    matrixRows: {
      replies: 'Mentions and replies',
      messages: 'Private messages',
      activity: 'Votes, saves and follows',
      nodes: 'Node activity',
      rewards: 'Trades, energy and tiers',
      security: 'Account security'
    },
    profile: {
      title: 'Profile',
      public: 'Public profile',
      name: 'Display name',
      bio: 'Bio',
      location: 'Location',
      website: 'Website',
      avatar: 'Change avatar',
      cover: 'Change cover',
      save: 'Save profile'
    },
    appearance: {
      title: 'Appearance',
      language: 'Language',
      languages: {
        system: 'System',
        'zh-CN': '中文',
        en: 'English'
      },
      theme: 'Theme',
      readingMode: 'Topic list reading mode',
      modes: { light: 'Light', dark: 'Dark', system: 'System' },
      palette: 'Color scheme',
      paletteHint: 'Choose a scheme for each mode. Your choices sync with your account on the web.',
      guestHint: 'Choose a scheme for each mode. Sign in to sync colors with the web.',
      editMode: 'Edit color scheme',
      edit: { light: 'Light scheme', dark: 'Dark scheme' },
      schemes: {
        lightDefault: { name: 'Default', hint: 'White, brand green' },
        darkDefault: { name: 'Soft', hint: 'Low contrast, default' },
        paper: { name: 'Paper', hint: 'Warm beige for reading' },
        mist: { name: 'Mist', hint: 'Soft, cool gray' },
        snow: { name: 'Snow', hint: 'Nord Light' },
        latte: { name: 'Latte', hint: 'Catppuccin Latte' },
        deep: { name: 'Deep', hint: 'Near black, high contrast' },
        graphite: { name: 'Graphite', hint: 'Mid-gray background' },
        nord: { name: 'Nord', hint: 'Nord' },
        mocha: { name: 'Mocha', hint: 'Catppuccin Mocha' },
        custom: { name: 'Custom', hint: 'Your own colors' }
      },
      customColors: 'Custom colors',
      reset: 'Restore {{name}}',
      fields: {
        bg: { label: 'Background', hint: 'Base color for the sidebar and cards' },
        text: { label: 'Text', hint: 'Base color for headings and secondary text' },
        accent: { label: 'Accent', hint: 'Buttons, selections and highlights' }
      },
      hexLabel: '{{label}} hex value',
      invalidHex: 'Enter a valid hex color, such as #007A52.',
      bodyTextSize: 'Post text size', bodyTextHint: 'Applies to posts and comments', textSizes: { small: 'Small', standard: 'Standard', large: 'Large' },
      reduceMotion: 'Reduce motion', reduceMotionHint: 'Switch views immediately. The system’s reduced motion preference also applies.',
      secondaryContrast: 'Secondary text contrast {{ratio}} : 1', secondaryWarning: 'Secondary text contrast {{ratio}} : 1 is below 4.5 : 1 and may be hard to read.',
      contrast: 'Text contrast {{ratio}} : 1 · {{verdict}}',
      verdict: { strong: 'Very high contrast, may tire your eyes', clear: 'Clear for long reads', soft: 'Soft but legible', faint: 'Text may be hard to read' },
      preview: 'Preview · {{mode}} uses {{name}}',
      previewMeta: 'n/indie · Lin Jianchuan · 12 min ago',
      previewTitle: 'Three years in, my budgeting app is open source',
      previewBody: 'The code is in the repo. Open an <emphasis>issue</emphasis>.',
      previewComments: '92 comments',
      previewHint: 'Your three colors also set the sidebar, cards, borders and secondary text.',
      listStyle: 'Topic list style',
      listHint: 'Topics in the home feed and nodes',
      list: { card: 'Cards', compact: 'Compact', title: 'Titles' },
      density: 'Interface density',
      densityHint: 'Row height and spacing',
      densities: { comfortable: 'Comfortable', standard: 'Standard', compact: 'Compact' }
    },
    notifications: {
      title: 'Desktop notifications',
      intro:
        'While the app runs (including in the tray), Windows notifications keep you posted. Nothing pops up while the window is in front.',
      enabled: 'Enable desktop notifications',
      sound: 'Play a sound',
      categories: {
        replies: 'Replies and mentions',
        likes: 'Likes, reactions and boosts',
        messages: 'Private messages',
        chat: 'Chat',
        rewards: 'Tips, lotteries and featured topics',
        system: 'Badges and other system notices'
      }
    },
    window: {
      title: 'Window and startup',
      closeToTray: 'Minimize to tray when closing the window',
      closeToTrayHint: 'Keeps notifications coming; reopen from the tray icon',
      launchAtLogin: 'Launch at login',
      launchAtLoginHint: 'Starts in the tray',
      devOnly: 'Installed builds only'
    },
    account: {
      title: 'Account',
      signedInAs: 'Signed in as {{username}}',
      signedOut: 'Not signed in',
      sitePreferences: 'Manage account preferences on the website',
      signOut: 'Sign out',
      signIn: 'Sign in'
    },
    about: {
      title: 'About',
      version: 'Version {{version}}',
      website: 'Visit NodeLoc',
      checkForUpdates: 'Check for updates',
      retryUpdate: 'Retry',
      installUpdate: 'Quit and install',
      openUpdateDownload: 'Download update',
      couldNotOpenDownload: 'Could not open the update download link',
      downloadProgress: 'Update download progress',
      updateNotifications: {
        ready: '{{version}} is ready to install in Settings → About',
        manual: '{{version}} is available to download in Settings → About'
      },
      updateStatus: {
        idle: 'Updates are checked automatically when NodeLoc opens',
        checking: 'Checking for updates…',
        upToDate: 'You are up to date',
        downloading: 'Downloading {{version}} ({{progress}}%)',
        ready: '{{version}} is ready to install',
        manual: '{{version}} is available. Download the installer to update.',
        installing: 'Installing {{version}}…',
        unavailable: 'In-app updates are unavailable for this installation'
      },
      updateErrors: {
        network: 'Could not check for updates. Try again later.',
        invalidRelease: 'The update information is invalid',
        download: 'Could not download the update. Try again later.',
        verification: 'The update failed verification and was not installed',
        installer: 'Could not start the update installer'
      }
    },
    saved: 'Settings saved'
  }
})
