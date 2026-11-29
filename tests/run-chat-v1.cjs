const assert = require('node:assert/strict')
const { buildSync } = require('esbuild')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

async function run() {
  const temp = mkdtempSync(join(tmpdir(), 'nodeloc-chat-test-'))
  try {
    const outfile = join(temp, 'chat.cjs')
    buildSync({
      stdin: {
        contents: "export * from './src/main/realtime/message-bus'; export * from './src/renderer/src/features/chat/chat-api'",
        resolveDir: process.cwd()
      },
      bundle: true, platform: 'node', format: 'cjs', tsconfig: 'tsconfig.web.json', outfile
    })
    // The plain-text fixtures do not need HTML parsing.
    globalThis.DOMParser = class {}
    const { readEvents, fetchChannels, fetchMessages, markChannelRead, sendMessage } = require(outfile)
    const bytes = Buffer.from(': ping\r\nevent: unread\r\ndata: {"unread":9}\r\n\r\nevent: chat\ndata: {"sender_name":"用户"}\n\n')
    const frames = []
    await readEvents(new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
        controller.close()
      }
    }), (name, data) => frames.push([name, data]))
    assert.deepEqual(frames, [['unread', { unread: 9 }], ['chat', { sender_name: '用户' }]])

    const calls = []
    const message = { id: 3, from_me: true, sender: 'alice', html: 'hello', created_at: '2026-01-01T10:00:00Z' }
    const overview = { channels: [], directs: [{ id: 7, with: 'alice', unread_count: 2 }], groups: [], unread_count: 2 }
    const page = { messages: [message], next_before: 3, conversation_id: 7 }
    globalThis.window = { nodeloc: { api: { request: async req => {
      calls.push(req)
      const data = req.path === '/api/v1/chat' ? overview : req.method === 'POST' ? { message } : page
      return { ok: true, status: 200, data }
    } } } }

    const channels = await fetchChannels()
    assert.equal(channels.directChannels[0].peer, 'alice')
    assert.equal(channels.unreadTotal, 2)
    const history = await fetchMessages(7, 'alice', { direction: 'past', targetMessageId: 10 })
    assert.equal(history.messages[0].chat_channel_id, 7)
    assert.equal(calls.at(-1).path, '/api/v1/messages/alice')
    assert.equal(calls.at(-1).query.before, 10)
    assert.equal(calls.at(-1).query.read, 0)
    assert.equal(history.meta.can_load_more_past, true)
    await fetchMessages(2, undefined, { direction: 'future', targetMessageId: 10 })
    assert.equal(calls.at(-1).path, '/api/v1/chat/channels/2/messages')
    assert.equal(calls.at(-1).query.after, 10)
    await sendMessage(7, 'alice', { message: 'hello', uploads: [], inReplyToId: 3 })
    assert.deepEqual(calls.at(-1).json, { raw: 'hello', reply_to: 3 })
    await markChannelRead(7, 3)
    assert.equal(calls.at(-1).path, '/api/v1/chat/conversations/7/read')
    assert.deepEqual(calls.at(-1).json, { message_id: 3 })
    console.log('Passed v1 SSE framing, chat overview, private and channel pagination, replies and read markers.')
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
