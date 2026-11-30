import { defineMessages } from '../../i18n/define'

export default defineMessages({
  'zh-CN': {
    providerChoice: '或者用下面的账号', noAccount: '还没有账号？',
    recoverTitle: '找回密码', recoveryEmail: '注册邮箱', sendReset: '发送重置邮件', backToSignIn: '返回登录',
    recoveryWeb: '在网页登录页点「忘记密码」完成验证', recoverySent: '如果这个邮箱注册过 NodeLoc，你会收到一封重置密码邮件。',
    signIn: '登录',
    signInTitle: '登录 NodeLoc',
    signInIntro: '在浏览器中登录 NodeLoc，完成后会自动返回桌面端。',
    signInPrivacy: '桌面端在本机加密保存会话令牌。',
    openBrowser: '在浏览器中登录',
    waitingTitle: '请在浏览器中登录',
    waitingIntro: '请完成浏览器中的登录流程，然后打开 NodeLoc Desktop。',
    reopenBrowser: '重新打开浏览器',
    cancel: '取消登录',
    pasteHint: '浏览器没有自动返回应用？把地址栏或提示中以 nodeloc://auth 开头的链接粘贴到这里：',
    pastePlaceholder: 'nodeloc://auth?code=…',
    complete: '完成登录',
    testWindow: {
      intro: '测试版会打开独立窗口，供你登录 NodeLoc。',
      open: '打开登录窗口',
      waitingTitle: '等待登录',
      waitingIntro: '请在测试版的登录窗口中完成登录。',
      reopen: '返回登录窗口'
    },
    signedIn: '已登录为 {{username}}',
    expiredTitle: '登录已过期',
    expiredIntro: '本机的登录会话已失效，请重新登录。',
    signInAgain: '重新登录',
    signOut: '退出登录',
    signOutConfirmTitle: '退出登录？',
    signOutConfirm: '这将结束桌面端的登录会话。',
    signedOut: '已退出登录',
    myProfile: '我的主页',
    menu: '账户菜单',
    energy: '{{value}} 能量',
    waiting: '等待登录…',
    errors: {
      noPending: '没有正在进行的登录，请重新登录',
      invalidCallback: '回调链接无效，请确认复制了完整链接',
      rejected: '登录码无效或已过期，请重新登录',
      network: '无法连接 NodeLoc，请检查网络后重试'
    },
    checkin: {
      action: '签到',
      done: '已签到',
      success: '签到成功，获得 {{points}} 能量',
      already: '今天已经签到过了',
      failed: '签到失败：{{message}}'
    },
    signInRequired: '登录后才能进行此操作'
  },
  en: {
    providerChoice: 'Or sign in with', noAccount: 'No account yet?',
    recoverTitle: 'Recover your password', recoveryEmail: 'Registered email', sendReset: 'Send reset email', backToSignIn: 'Back to sign in',
    recoveryWeb: 'Open web sign-in and choose “Forgot password” to verify', recoverySent: 'If you registered with this email, you will receive a password reset message.',
    signIn: 'Sign in',
    signInTitle: 'Sign in to NodeLoc',
    signInIntro: 'Sign in to NodeLoc in your browser, then return to the desktop app.',
    signInPrivacy: 'The app stores your session token encrypted on this device.',
    openBrowser: 'Sign in with browser',
    waitingTitle: 'Complete sign-in in your browser',
    waitingIntro: 'Complete sign-in in your browser, then open NodeLoc Desktop when prompted.',
    reopenBrowser: 'Open browser again',
    cancel: 'Cancel sign-in',
    pasteHint: 'Browser didn’t return to the app? Paste the link starting with nodeloc://auth here:',
    pastePlaceholder: 'nodeloc://auth?code=…',
    complete: 'Finish sign-in',
    testWindow: {
      intro: 'The test app opens a separate window for signing in to NodeLoc.',
      open: 'Open sign-in window',
      waitingTitle: 'Waiting for sign-in',
      waitingIntro: 'Complete sign-in in the test app’s sign-in window.',
      reopen: 'Return to sign-in window'
    },
    signedIn: 'Signed in as {{username}}',
    expiredTitle: 'Session expired',
    expiredIntro: 'Your session has expired. Please sign in again.',
    signInAgain: 'Sign in again',
    signOut: 'Sign out',
    signOutConfirmTitle: 'Sign out?',
    signOutConfirm: 'This ends the desktop session on this device.',
    signedOut: 'Signed out',
    myProfile: 'My profile',
    menu: 'Account menu',
    energy: '{{value}} energy',
    waiting: 'Waiting for sign-in…',
    errors: {
      noPending: 'No sign-in is in progress. Please sign in again.',
      invalidCallback: 'That link isn’t valid. Make sure you copied all of it.',
      rejected: 'That sign-in code is invalid or has expired. Please sign in again.',
      network: 'Couldn’t reach NodeLoc. Check your connection and try again.'
    },
    checkin: {
      action: 'Check in',
      done: 'Checked in',
      success: 'Checked in: +{{points}} energy',
      already: 'Already checked in today',
      failed: 'Check-in failed: {{message}}'
    },
    signInRequired: 'Sign in to do this'
  }
})
