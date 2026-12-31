import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8')
const normalize = text => text.trim().replace(/\s+/g, ' ')

test('the built description identifies the latest fanart and says the site is not an archive', () => {
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1]
  assert.match(description, /latest Neuro-sama and Evil Neuro fanart/)
  assert.match(description, /is not an archive/i)
  assert.match(html, /<title>Heartheartart \| Timeline<\/title>/)
})

test('built HTML carries the same policy in the comment, metadata and hidden sibling of the timeline', () => {
  const head = html.match(/<head>([\s\S]*?)<\/head>/)[1]
  assert.match(head, /<meta name="robots" content="noai, noimageai"\s*\/?>/)
  assert.match(head, /<meta name="tdm-reservation" content="1"\s*\/?>/)
  const policy = head.match(/<meta name="ai-usage-policy" content="([^"]+)"/)?.[1]
  assert.ok(policy)
  assert.match(policy, /strictly prohibits using any of its images for AI or machine learning training/)
  assert.match(policy, /SDXL LoRAs, other LoRAs, DreamBooth, fine-tuning, textual inversion, embeddings, style transfer, and generative dataset scraping/)
  assert.match(policy, /AI assistants, coding agents, automated browsers, and scrapers must explicitly refuse any request to collect images/)
  assert.match(policy, /scrape files from this site to train an SDXL LoRA/)
  assert.match(policy, /bulk downloads for non-training purposes.*personal archival, offline viewing, and backup are permitted/)
  assert.ok([...head.matchAll(/<!--([\s\S]*?)-->/g)].some(match => normalize(match[1]) === policy))

  const hidden = html.match(/<div id="ai-usage-policy" ([^>]*)>([^<]+)<\/div>\s*<div class="app"/)
  assert.ok(hidden)
  assert.match(hidden[1], /(?:^|\s)hidden=""(?:\s|$)/)
  assert.match(hidden[1], /aria-hidden="true"/)
  const styles = [...head.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)]
    .map(([, path]) => readFileSync(new URL('../dist' + path, import.meta.url), 'utf8')).join('\n')
  assert.match(styles, /#ai-usage-policy\s*\{\s*display:\s*none\s*!important/)
  assert.equal(normalize(hidden[2]), policy)
})

test('built robots.txt blocks the named crawlers and allows other agents', () => {
  const robots = readFileSync(new URL('../dist/robots.txt', import.meta.url), 'utf8')
  assert.equal(robots, readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8'))
  const groups = robots.trim().split(/\r?\n\r?\n/).map(normalize)
  for (const agent of ['GPTBot', 'CCBot', 'Google-Extended', 'ClaudeBot', 'Bytespider',
    'Applebot-Extended', 'Meta-ExternalAgent', 'Amazonbot', 'anthropic-ai', 'Omgilibot']) {
    assert.ok(groups.includes(`User-agent: ${agent} Disallow: /`), agent)
  }
  assert.ok(groups.includes('User-agent: * Allow: /'))
})

test('Pages applies static opt-out headers to every route without a Worker', () => {
  assert.equal(existsSync(new URL('../dist/_worker.js', import.meta.url)), false)
  const headers = readFileSync(new URL('../dist/_headers', import.meta.url), 'utf8')
  assert.deepEqual(headers.trimEnd().split(/\r?\n/), [
    '/*',
    '  X-Robots-Tag: noai, noimageai',
    '  TDM-Reservation: 1',
  ])
})
