const assert = require('node:assert/strict')
const { Module } = require('node:module')
const { EventEmitter } = require('node:events')
const { buildSync } = require('esbuild')

const shown = [],
  overlays = [],
  icons = []
class Notification extends EventEmitter {
  static isSupported() {
    return true
  }
  constructor(contents) {
    super()
    this.contents = contents
  }
  show() {
    shown.push(this.contents)
  }
}
const electron = {
  Notification,
  nativeImage: { createFromBitmap: (buf) => Buffer.from(buf), createFromPath: (p) => p }
}
function load(entry) {
  const result = buildSync({
    entryPoints: [entry],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    tsconfig: 'tsconfig.node.json',
    write: false,
    external: ['electron']
  })
  const target = new Module(entry, module)
  target.require = (id) => (id === 'electron' ? electron : require(id))
  target._compile(result.outputFiles[0].text, entry)
  return target.exports
}

async function run() {
  const { quietHoursActive, desktopNotificationCategory } = load('src/shared/notification-preferences.ts')
  const night = { quiet: true, quiet_from: '22:00', quiet_to: '08:00', tz: 'Asia/Shanghai' }
  assert.equal(quietHoursActive(night, new Date('2026-05-05T14:00:00Z')), true)
  assert.equal(quietHoursActive(night, new Date('2026-05-06T00:00:00Z')), false)
  assert.equal(quietHoursActive({ ...night, quiet_to: '22:00' }), false)
  assert.equal(quietHoursActive({ ...night, tz: 'bad-zone' }), false)
  assert.equal(desktopNotificationCategory('node_announce'), 'nodes')
  assert.equal(desktopNotificationCategory('trade'), 'rewards')
  const { NotificationService } = load('src/main/realtime/notification-service.ts')
  const device = {
    enabled: true,
    sound: true,
    unreadBadge: true,
    categories: { system: true, replies: true, chat: true, rewards: true }
  }
  const bus = new EventEmitter()
  bus.subscribe = bus.unsubscribe = bus.start = bus.stop = () => {}
  const win = {
    isVisible: () => false,
    isDestroyed: () => false,
    setOverlayIcon: (o) => overlays.push(o),
    flashFrame: () => {}
  }
  const tray = { setToolTip: () => {}, setImage: (i) => icons.push(i) }
  const client = { request: async () => ({ ok: false }) }
  const service = new NotificationService({
    bus,
    client,
    settings: { get: () => ({ notifications: device }) },
    getWindow: () => win,
    getTray: () => tray,
    appIcon: 'app',
    trayIcon: 'tray',
    origin: 'https://www.nodeloc.com'
  })
  service.start('alice')
  bus.emit('message', { channel: '/unread', data: { unread: 9 } })
  assert.ok(Buffer.isBuffer(overlays.at(-1)))
  assert.ok(Buffer.isBuffer(icons.at(-1)))
  device.unreadBadge = false
  service.refreshBadges()
  assert.equal(overlays.at(-1), null)
  assert.equal(icons.at(-1), 'tray')
  assert.equal(service.getCounts().unread, 9)
  device.unreadBadge = true
  service.refreshBadges()
  assert.ok(Buffer.isBuffer(icons.at(-1)))
  const minute = new Date().getUTCHours() * 60 + new Date().getUTCMinutes()
  const time = (m) =>
    [Math.floor(((m + 1440) % 1440) / 60), (m + 1440) % 60].map((v) => String(v).padStart(2, '0')).join(':')
  service.updateAccountDelivery('alice', {
    delivery: { quiet: true, quiet_from: time(minute - 15), quiet_to: time(minute + 15), tz: 'UTC' }
  })
  await service.alert('chat', 'Chat message', 'Text', '/chat')
  assert.equal(shown.length, 0)
  await service.alert('system', 'Security', 'Notice', '/inbox', true)
  assert.equal(shown.length, 1)
  service.updateAccountDelivery('bob', { delivery: { ...night, quiet: false } })
  await service.alert('chat', 'Chat message', 'Text', '/chat')
  assert.equal(shown.length, 1)
  service.updateAccountDelivery('alice', { delivery: { ...night, quiet: false } })
  await service.alert('chat', 'Chat message', 'Text', '/chat')
  assert.equal(shown.length, 2)
  service.stop()
  service.start('alice')
  const pages = []
  client.request = async req => {
    pages.push(req.query.before)
    return { ok: true, data: req.query.before
      ? { notifications: [{ kind: 'message', read: false }], next_before: null }
      : { notifications: [{ kind: 'vote', read: false }, { kind: 'mention', read: false }, { kind: 'mention', read: true }], next_before: 3 } }
  }
  bus.emit('message', { channel: '/unread', data: { unread: 3 } })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(pages, [undefined, 3])
  assert.deepEqual(service.getCounts(), { unread: 3, allUnread: 3, unreadHighPriority: 2, newPersonalMessages: 1 })
  let finish
  client.request = () => new Promise(done => { finish = done })
  bus.emit('message', { channel: '/unread', data: { unread: 1 } })
  bus.emit('message', { channel: '/unread', data: { unread: 0 } })
  finish({ ok: true, data: { notifications: [{ kind: 'mention', read: false }] } })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(service.getCounts().unreadHighPriority, 0)
  service.stop()
  console.log('Passed desktop quiet hours, channel classification, account isolation, tray and taskbar badge checks.')
}
run().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
