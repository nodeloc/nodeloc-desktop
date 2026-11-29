import { defineMessages } from '../../i18n/define'

export default defineMessages({
  'zh-CN': {
    reply: {
      title: '回复 {{title}}',
      titleUser: '回复 @{{username}}',
      placeholder: '写下你的回复…',
      send: '发送',
      sending: '发送中…',
      sent: '回复已发布',
      minimize: '收起',
      expand: '展开',
      resize: '拖动调整高度，双击恢复'
    },
    topic: {
      title: '发帖',
      type: '类型', standard: '普通', poll: '投票', bodyLabel: '正文',
      node: '节点',
      titleLabel: '标题',
      titlePlaceholder: '用一句话说明你的主题',
      bodyPlaceholder: '正文，支持 Markdown',
      publish: '发布',
      publishing: '发布中…',
      published: '主题已发布',
      nodeRequired: '请选择要发布到的节点',
      titleTooShort: '标题至少需要 {{count}} 个字'
    },
    nodePicker: {
      placeholder: '选择节点',
      search: '搜索节点',
      recent: '最近发帖',
      joined: '已加入',
      empty: '没有匹配的节点',
      loading: '正在加载节点…'
    },
    enqueued: '已提交，审核通过后显示',
    enqueuedExtras: '已提交审核。帖子审核通过前无法附加抽奖、红包或交易。',
    emptyBody: '内容不能为空',
    bodyTooShort: '正文至少需要 {{count}} 个字符',
    titleTooLong: '标题不能超过 {{count}} 个字符',
    bodyTooLong: '内容不能超过 {{count}} 个字',
    extrasInvalid: '请检查抽奖或红包设置',
    waitUploads: '请等待文件上传完成',
    shortcutCtrlEnter: 'Ctrl+Enter 发送',
    shortcutEnter: 'Enter 发送，Shift+Enter 换行',
    counter: '{{count}} 字',
    counterMax: '{{count}} / {{max}} 字',
    discard: {
      title: '关闭编辑器？',
      body: '内容已作为草稿保存在本机，下次打开时会自动恢复。',
      keep: '保留草稿',
      discard: '丢弃草稿',
      cancel: '继续编辑'
    },
    editor: {
      write: '编辑',
      preview: '预览',
      previewEmpty: '没有可预览的内容',
      bold: '粗体（Ctrl+B）',
      italic: '斜体（Ctrl+I）',
      strikethrough: '删除线',
      heading: '标题',
      quote: '引用',
      code: '行内代码',
      codeBlock: '代码块',
      link: '链接（Ctrl+K）',
      bulletList: '无序列表',
      numberedList: '有序列表',
      spoiler: '剧透',
      hidden: '隐藏内容',
      hiddenMember: '节点成员可见',
      hiddenLogin: '登录后可见',
      legacyVisibility: '旧的付费、回复或赞同可见标签会公开其中的内容。发布前可改用登录可见或节点成员可见。',
      confirmLegacy: '这些旧标签里的内容会对帖子读者公开。继续发布？',
      poll: '插入投票',
      upload: '上传文件',
      dropHint: '松开以上传文件',
      sample: {
        bold: '粗体文字',
        italic: '斜体文字',
        strikethrough: '删除线文字',
        heading: '标题',
        quote: '引用内容',
        code: '代码',
        link: '链接文字',
        list: '列表项',
        spoiler: '剧透内容',
        hidden: '隐藏内容'
      },
      video: '视频：{{name}}',
      audio: '音频：{{name}}',
      pollPreview: '投票'
    },
    upload: {
      placeholder: '[上传中：{{name}}…]',
      uploading: '正在上传',
      queued: '等待上传',
      failed: '上传失败：{{message}}',
      failedToast: '{{name}} 上传失败：{{message}}',
      retry: '重试',
      dismiss: '移除'
    },
    topicPoll: {
      options: '投票选项', option: '选项 {{n}}', remove: '删除选项 {{n}}', add: '添加选项', mode: '选择方式',
      duration: '投票结束时间', days: '{{n}} 天', custom: '自定义', closeLabel: '结束时间', closeLimit: '（最远 90 天后）',
      date: '选择日期', time: '选择时间', ends: '投票将于 {{time}} 结束', openEnded: '不限时',
      bodyPlaceholder: '补充说明这次投票（可选）', invalidClose: '请选择从现在起 90 天内的结束日期和时间'
    },
    poll: {
      title: '插入投票',
      insert: '插入',
      type: '类型',
      types: {
        regular: '单选',
        multiple: '多选',
        number: '数字评分',
        ranked_choice: '排序投票'
      },
      pollTitle: '投票标题（可选）',
      options: '选项（最多 {{count}} 个）',
      optionsHint: '每行一个选项',
      min: '最少',
      max: '最多',
      maxDefault: '选项数',
      step: '步长',
      results: '结果可见性',
      resultsOptions: {
        always: '始终可见',
        on_vote: '投票后可见',
        on_close: '结束后可见',
        staff_only: '仅管理人员可见'
      },
      chartType: '图表',
      charts: {
        bar: '柱状图',
        pie: '饼图'
      },
      close: '截止时间（可选）',
      public: '公开投票人',
      permissionHint: '创建投票需要达到站点要求的信任等级（默认 1 级）。',
      errors: {
        tooFewOptions: '至少需要 2 个选项',
        optionLength: '每个选项最多 100 个字符',
        tooManyPolls: '每篇帖子最多 3 个投票',
        tooManyOptions: '最多只能有 {{count}} 个选项',
        duplicate: '选项不能重复',
        minMax: '最少/最多可选数量不合理：最少 ≥ 1、不大于最多，且少于选项数',
        number: '数字范围不合理：最小值 ≥ 0、最大值 ≥ 最小值、步长 > 0，且至少有 2 个可选值',
        closePast: '截止时间必须晚于现在'
      }
    },
    readPermission: {
      label: '阅读权限',
      everyone: '所有人可见',
      level0: '注册用户可见',
      level: '{{tier}}及以上可见'
    },
    tiers: { 0: '青铜', 1: '白银', 2: '黄金', 3: '铂金', 4: '钻石', 5: '王者', 6: '无双', 7: '荣耀', 8: '传奇' },
    lottery: {
      title: '抽奖',
      add: '添加抽奖',
      remove: '移除抽奖',
      name: '抽奖名称',
      namePlaceholder: '留空则使用主题标题',
      drawAt: '开奖时间',
      minParticipants: '最少参与人数',
      maxParticipants: '最多参与人数（0 为不限）',
      minTickets: '每人最少票数',
      maxTickets: '每人最多票数',
      minTrustLevel: '参与门槛',
      anyTier: '不限段位',
      levels: '奖项',
      levelName: '奖项名称，如 一等奖',
      prize: '奖品',
      quantity: '名额',
      addLevel: '添加奖项',
      removeLevel: '删除奖项',
      hint: '每张票 1 能量。开奖后票款归发起人，参与人数不足时退还票款。',
      errors: {
        unavailable: '当前无法在该主题发起抽奖，请移除抽奖后发布',
        title: '请填写 1–100 字的抽奖名称，留空时使用主题标题',
        drawAt: '开奖时间需在未来 30 天以内',
        participants: '最少参与人数至少为 1，最多人数可等于或大于最少人数，不限时填 0',
        tickets: '每人票数须在 1–100000 之间，上限不能低于下限',
        trustLevel: '请选择有效的参与段位（0–8）',
        levels: '请设置 1–20 个奖项',
        level: '每个奖项需填写名称（1–50 字）和奖品（1–200 字）',
        winners: '每个奖项的名额须在 1–1000 之间'
      }
    },
    redEnvelope: {
      title: '红包',
      add: '添加红包',
      remove: '移除红包',
      totalPoints: '总能量',
      totalCount: '红包个数',
      hint: '每个红包平均至少 10 能量。回复者每人自动领取一份随机金额，30 天后退回剩余能量。',
      balance: '当前余额 {{points}} 能量。',
      errors: {
        count: '红包个数须在 1–1000 之间',
        unavailable: '当前无法在该主题添加红包，请移除红包后发布',
        points: '总能量需不少于 红包个数 × 10',
        balance: '能量余额不足'
      }
    },
    edit: {
      title: '编辑 #{{number}}',
      titleFirst: '编辑主题',
      reason: '编辑原因（可选）',
      reasonTooLong: '编辑原因不能超过 200 个字符',
      save: '保存修改',
      saving: '保存中…',
      saved: '修改已保存',
      unchanged: '没有需要保存的修改',
      loading: '正在载入原文…',
      loadFailed: '原文载入失败：{{message}}',
      reload: '载入最新内容（覆盖当前修改）',
      bodySaved: '正文已保存，但标题、节点、标签或阅读权限未保存：{{message}}',
      discardTitle: '放弃修改？',
      discardBody: '尚未保存的修改将会丢失。',
      discard: '放弃修改'
    },
    message: {
      title: '发送私信',
      recipients: '收件人',
      recipientsPlaceholder: '输入用户名或群组名',
      recipientsRequired: '请至少添加一位收件人',
      removeRecipient: '移除 {{name}}',
      titleLabel: '标题',
      titlePlaceholder: '标题（可选）',
      titleTooShort: '标题至少需要 {{count}} 个字',
      bodyPlaceholder: '私信内容，支持 Markdown',
      send: '发送',
      sending: '发送中…',
      sent: '私信已发送'
    },
    tags: {
      min: '该节点至少需要 {{count}} 个标签',
      restricted: '请选择该节点允许的标签',
      label: '标签',
      placeholder: '搜索或添加标签',
      remove: '移除标签 {{name}}',
      max: '最多 {{count}} 个标签'
    },
    draft: {
      saving: '正在同步草稿…',
      saved: '草稿已同步',
      local: '草稿仅保存在本机',
      conflict: '草稿已在其他设备修改。',
      keepMine: '保留此设备的版本',
      loadTheirs: '载入另一设备的版本'
    },
    autocomplete: {
      group: '群组',
      category: '节点',
      tag: '标签'
    },
    followUp: {
      title: '主题已发布，附加内容未完成',
      failed: {
        trade: '交易创建失败：{{message}}',
        lottery: '抽奖创建失败：{{message}}',
        redEnvelope: '红包创建失败：{{message}}'
      },
      created: {
        trade: '交易已发布',
        lottery: '抽奖已创建',
        redEnvelope: '红包已创建'
      },
      retry: '重试',
      retrying: '重试中…',
      dismiss: '放弃'
    }
  },
  en: {
    reply: {
      title: 'Reply to {{title}}',
      titleUser: 'Reply to @{{username}}',
      placeholder: 'Write your reply…',
      send: 'Send',
      sending: 'Sending…',
      sent: 'Reply posted',
      minimize: 'Minimize',
      expand: 'Expand',
      resize: 'Drag to resize, double-click to reset'
    },
    topic: {
      title: 'New topic',
      type: 'Type', standard: 'Standard', poll: 'Poll', bodyLabel: 'Body',
      node: 'Node',
      titleLabel: 'Title',
      titlePlaceholder: 'Sum up your topic in one sentence',
      bodyPlaceholder: 'Body, Markdown supported',
      publish: 'Publish',
      publishing: 'Publishing…',
      published: 'Topic published',
      nodeRequired: 'Choose a node to post in',
      titleTooShort: 'The title needs at least {{count}} characters'
    },
    nodePicker: {
      placeholder: 'Choose a node',
      search: 'Search nodes',
      recent: 'Recently posted',
      joined: 'Joined',
      empty: 'No matching nodes',
      loading: 'Loading nodes…'
    },
    enqueued: 'Submitted. It appears once a moderator approves it.',
    enqueuedExtras: 'Submitted for review. A lottery, red envelope or trade can’t be attached until the post is approved.',
    emptyBody: 'Write something first',
    bodyTooShort: 'Write at least {{count}} characters',
    titleTooLong: 'Use at most {{count}} characters for the title',
    bodyTooLong: 'The post can’t be longer than {{count}} characters',
    extrasInvalid: 'Check the lottery or red envelope settings',
    waitUploads: 'Wait for uploads to finish',
    shortcutCtrlEnter: 'Ctrl+Enter to send',
    shortcutEnter: 'Enter to send, Shift+Enter for a new line',
    counter: '{{count}} chars',
    counterMax: '{{count}} / {{max}} chars',
    discard: {
      title: 'Close the editor?',
      body: 'Your text is saved as a draft on this device and comes back next time.',
      keep: 'Keep draft',
      discard: 'Discard draft',
      cancel: 'Keep editing'
    },
    editor: {
      write: 'Write',
      preview: 'Preview',
      previewEmpty: 'Nothing to preview',
      bold: 'Bold (Ctrl+B)',
      italic: 'Italic (Ctrl+I)',
      strikethrough: 'Strikethrough',
      heading: 'Heading',
      quote: 'Quote',
      code: 'Inline code',
      codeBlock: 'Code block',
      link: 'Link (Ctrl+K)',
      bulletList: 'Bulleted list',
      numberedList: 'Numbered list',
      spoiler: 'Spoiler',
      hidden: 'Hidden content',
      hiddenMember: 'Visible to node members',
      hiddenLogin: 'Visible when signed in',
      legacyVisibility: 'Readers can see content inside the older pay, reply, or upvote tags. Use login or member tags to restrict access.',
      confirmLegacy: 'Readers will see the content inside these older tags. Continue publishing?',
      poll: 'Insert poll',
      upload: 'Upload files',
      dropHint: 'Drop to upload',
      sample: {
        bold: 'bold text',
        italic: 'italic text',
        strikethrough: 'struck text',
        heading: 'Heading',
        quote: 'quoted text',
        code: 'code',
        link: 'link text',
        list: 'list item',
        spoiler: 'spoiler',
        hidden: 'hidden content'
      },
      video: 'Video: {{name}}',
      audio: 'Audio: {{name}}',
      pollPreview: 'Poll'
    },
    upload: {
      placeholder: '[Uploading: {{name}}…]',
      uploading: 'Uploading',
      queued: 'Waiting',
      failed: 'Upload failed: {{message}}',
      failedToast: '{{name}} failed to upload: {{message}}',
      retry: 'Retry',
      dismiss: 'Remove'
    },
    topicPoll: {
      options: 'Poll options', option: 'Option {{n}}', remove: 'Remove option {{n}}', add: 'Add option', mode: 'Selection mode',
      duration: 'Poll duration', days: '{{n}} days', custom: 'Custom', closeLabel: 'End time', closeLimit: '(within 90 days)',
      date: 'Choose date', time: 'Choose time', ends: 'Poll ends {{time}}', openEnded: 'No end date',
      bodyPlaceholder: 'Describe this poll (optional)', invalidClose: 'Choose an end date and time within the next 90 days'
    },
    poll: {
      title: 'Insert poll',
      insert: 'Insert',
      type: 'Type',
      types: {
        regular: 'Single choice',
        multiple: 'Multiple choice',
        number: 'Number rating',
        ranked_choice: 'Ranked choice'
      },
      pollTitle: 'Poll title (optional)',
      options: 'Options (up to {{count}})',
      optionsHint: 'One option per line',
      min: 'Minimum',
      max: 'Maximum',
      maxDefault: 'Option count',
      step: 'Step',
      results: 'Show results',
      resultsOptions: {
        always: 'Always',
        on_vote: 'After voting',
        on_close: 'When closed',
        staff_only: 'Staff only'
      },
      chartType: 'Chart',
      charts: {
        bar: 'Bar',
        pie: 'Pie'
      },
      close: 'Close at (optional)',
      public: 'Show who voted',
      permissionHint: 'Creating polls needs the site’s required trust level (1 by default).',
      errors: {
        tooFewOptions: 'Add at least 2 options',
        optionLength: 'Use at most 100 characters per option',
        tooManyPolls: 'A post can contain up to three polls',
        tooManyOptions: 'Use at most {{count}} options',
        duplicate: 'Options must be different',
        minMax: 'Check the minimum and maximum: at least 1, minimum ≤ maximum, and fewer than the options',
        number: 'Check the range: minimum ≥ 0, maximum ≥ minimum, step > 0, with at least 2 values',
        closePast: 'The close time must be in the future'
      }
    },
    readPermission: {
      label: 'Who can read',
      everyone: 'Everyone',
      level0: 'Registered users',
      level: '{{tier}} and up'
    },
    tiers: { 0: 'Bronze', 1: 'Silver', 2: 'Gold', 3: 'Platinum', 4: 'Diamond', 5: 'Master', 6: 'Unrivaled', 7: 'Glory', 8: 'Legend' },
    lottery: {
      title: 'Lottery',
      add: 'Add lottery',
      remove: 'Remove lottery',
      name: 'Lottery name',
      namePlaceholder: 'Uses the topic title when empty',
      drawAt: 'Draw at',
      minParticipants: 'Minimum participants',
      maxParticipants: 'Maximum participants (0 = no limit)',
      minTickets: 'Minimum tickets per user',
      maxTickets: 'Maximum tickets per user',
      minTrustLevel: 'Minimum tier',
      anyTier: 'Any tier',
      levels: 'Prizes',
      levelName: 'Prize tier, e.g. First prize',
      prize: 'Prize',
      quantity: 'Winners',
      addLevel: 'Add prize tier',
      removeLevel: 'Remove prize tier',
      hint: 'Tickets cost 1 energy each. The host receives the proceeds after the draw. Participants get a refund if too few people join.',
      errors: {
        unavailable: 'A lottery is unavailable for this topic. Remove it to publish.',
        title: 'Use a lottery name of 1–100 characters. An empty name uses the topic title.',
        drawAt: 'The draw must be within the next 30 days',
        participants: 'Set a minimum of at least 1. The maximum can equal or exceed it, or be 0 for no limit.',
        tickets: 'Use 1–100,000 tickets per person. The maximum must be at least the minimum.',
        trustLevel: 'Select a valid tier (0–8)',
        levels: 'Use 1–20 prize tiers',
        level: 'Each tier needs a name of 1–50 characters and a prize of 1–200 characters.',
        winners: 'Use 1–1,000 winners per prize tier'
      }
    },
    redEnvelope: {
      title: 'Red envelope',
      add: 'Add red envelope',
      remove: 'Remove red envelope',
      totalPoints: 'Total energy',
      totalCount: 'Number of envelopes',
      hint: 'Shares average at least 10 energy. Each person receives one random share on reply. Unclaimed energy returns after 30 days.',
      balance: 'Balance: {{points}} energy.',
      errors: {
        count: 'Use 1–1,000 envelopes',
        unavailable: 'A red envelope is unavailable for this topic. Remove it to publish.',
        points: 'Total energy must be at least 10 × the number of envelopes',
        balance: 'Not enough energy'
      }
    },
    edit: {
      title: 'Edit #{{number}}',
      titleFirst: 'Edit topic',
      reason: 'Reason for editing (optional)',
      reasonTooLong: 'Use at most 200 characters for the edit reason',
      save: 'Save changes',
      saving: 'Saving…',
      saved: 'Changes saved',
      unchanged: 'Nothing to save',
      loading: 'Loading the post…',
      loadFailed: 'Couldn’t load the post: {{message}}',
      reload: 'Load latest (discards your changes)',
      bodySaved: 'The post was saved, but the title, node, tags or read permission weren’t: {{message}}',
      discardTitle: 'Discard changes?',
      discardBody: 'Unsaved changes will be lost.',
      discard: 'Discard changes'
    },
    message: {
      title: 'New message',
      recipients: 'To',
      recipientsPlaceholder: 'Username or group name',
      recipientsRequired: 'Add at least one recipient',
      removeRecipient: 'Remove {{name}}',
      titleLabel: 'Title',
      titlePlaceholder: 'Title (optional)',
      titleTooShort: 'The title needs at least {{count}} characters',
      bodyPlaceholder: 'Message, Markdown supported',
      send: 'Send',
      sending: 'Sending…',
      sent: 'Message sent'
    },
    tags: {
      min: 'This node requires at least {{count}} tags',
      restricted: 'Choose tags allowed by this node',
      label: 'Tags',
      placeholder: 'Search or add tags',
      remove: 'Remove tag {{name}}',
      max: 'Up to {{count}} tags'
    },
    draft: {
      saving: 'Syncing draft…',
      saved: 'Draft synced',
      local: 'Draft saved on this device only',
      conflict: 'This draft was changed on another device.',
      keepMine: 'Keep this version',
      loadTheirs: 'Load the other version'
    },
    autocomplete: {
      group: 'Group',
      category: 'Node',
      tag: 'Tag'
    },
    followUp: {
      title: 'Topic posted, but not everything was attached',
      failed: {
        trade: 'Could not create the trade: {{message}}',
        lottery: 'The lottery couldn’t be created: {{message}}',
        redEnvelope: 'The red envelope couldn’t be created: {{message}}'
      },
      created: {
        trade: 'Trade published',
        lottery: 'Lottery created',
        redEnvelope: 'Red envelope created'
      },
      retry: 'Retry',
      retrying: 'Retrying…',
      dismiss: 'Give up'
    }
  }
})
