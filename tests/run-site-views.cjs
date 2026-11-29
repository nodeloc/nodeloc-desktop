const assert = require('node:assert/strict')
const { Module } = require('node:module')
const { buildSync } = require('esbuild')

const bundle = buildSync({
  entryPoints: ['src/main/site-views.ts'],
  platform: 'node',
  format: 'cjs',
  tsconfig: 'tsconfig.node.json',
  bundle: true,
  write: false
})
const main = new Module('site-view-test', module)
main._compile(bundle.outputFiles[0].text, 'site-view-test.cjs')
const { parseSiteView, readSiteView } = main.exports

async function run() {
  const index = parseSiteView(
    'tags',
    '',
    '<!doctype html><html><body><main class="tags-body"><article class="tag-card" data-tag-name="linux" data-tag-label="Linux" data-following data-today="4" data-count="9"></article></main></body></html>'
  )
  assert.deepEqual(index, [{ name: 'linux', label: 'Linux', following: true, today: 4, topicCount: 9 }])
  const panel = parseSiteView(
    'tag',
    'linux',
    `<div class="tag-head"><h1>#Linux</h1><button class="tag-follow-big" aria-pressed="true"></button><strong data-tag-followers>7</strong></div>
    <div class="related-tags"><a href="/tag/kernel">Kernel</a><a href="https://elsewhere.example/tag/bad">Bad</a></div><ol class="rules"><li>Be kind</li></ol>
    <a class="leader" href="/u/Alice"><small>3 posts</small></a><div class="tag-filters"><a href="/tag/linux?filter=fresh">Fresh</a></div>
    <article class="tag-row"><a class="tag-row-title" href="/t/13">Kernel news</a><div class="tag-row-meta"><a href="/n/news">News</a><a href="/u/Bob">Bob</a></div><a class="tag-row-replies">8</a></article>
    <a rel="next" href="/tag/linux?filter=fresh&amp;page=2">More</a>`
  )
  assert.equal(panel.following, true)
  assert.equal(panel.followers, 7)
  assert.deepEqual(panel.related, [{ name: 'kernel', label: 'Kernel' }])
  assert.deepEqual(panel.leaders, [{ username: 'Alice', detail: '3 posts' }])
  assert.deepEqual(panel.rules, ['Be kind'])
  assert.equal(panel.topics[0].id, 13)
  assert.equal(panel.topics[0].node, 'news')
  assert.equal(panel.topics[0].author, 'Bob')
  assert.equal(panel.next, '/tag/linux?filter=fresh&page=2')
  const profile = parseSiteView(
    'profile',
    'alice',
    `<section class="profile-side" data-profile="Alice"></section><div class="joined-nodes"><a href="/n/go">Go</a></div>
    <div class="svp-prof-list"><a href="/u/Alice/saved/25">Tools</a><a href="/u/Bob/saved/30">Another person</a></div>`
  )
  assert.deepEqual(profile, { nodes: [{ slug: 'go', name: 'Go' }], folders: [{ id: 25, name: 'Tools' }] })
  assert.throws(() => parseSiteView('profile', 'bob', '<div class="profile-side" data-profile="Alice"></div>'))
  assert.throws(() => parseSiteView('tags', '', '<html><title>Please wait</title></html>'))
  const signedOut = { state: () => ({ status: 'signedOut' }), getCredentials: () => undefined }
  await assert.rejects(readSiteView(signedOut, 'tag', '../../login', null, 'zh-CN'))
  await assert.rejects(readSiteView(signedOut, 'tags', '', 'another-account', 'zh-CN'))
  console.log('Passed site view parser, pagination, audience, origin and account-boundary checks.')
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
