/** together.html: the page of the app, with all that it needs under one address. */
import { expect, it } from 'vitest'
import { guestPage } from '../scripts/guest-page'

const PAGE = `<!doctype html>
<head>
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.json">
  <script id="boot">/* "/assets/ in words" stays */</script>
  <link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/letters-1.woff2">
  <script type="module" crossorigin src="/assets/index-1.js"></script>
  <link rel="modulepreload" crossorigin href="/assets/preact-1.js">
  <link rel="modulepreload" crossorigin href="/assets/begin-1.js">
  <link rel="stylesheet" crossorigin href="/assets/index-1.css">
  <link rel="stylesheet" crossorigin href="/assets/begin-1.css">
</head>`
it('leads to nothing outside of its own address', () => {
  const page = guestPage(PAGE, ['assets/preact-1.js', 'assets/guest-1.js'], ['assets/index-1.css', 'assets/guest-1.css'])
  const at = [...page.matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1])
  expect(at).toEqual(['/together/icon.svg', '/together/apple-touch-icon.png', '/together/assets/letters-1.woff2', '/together/assets/index-1.js', '/together/assets/preact-1.js', '/together/assets/guest-1.js', '/together/assets/index-1.css', '/together/assets/guest-1.css'])
})
it('leaves the script in the page as it is', () => expect(guestPage(PAGE, [], [])).toContain('<script id="boot">/* "/assets/ in words" stays */</script>'))
it('fails when the page of the app changed so much that this does not fit any more', () => { expect(() => guestPage('<head></head>', ['assets/a.js'], [])).toThrow(); expect(() => guestPage(PAGE.replace('</head>', '<link rel="stylesheet" href="/other.css"></head>'), [], [])).toThrow('/other.css') })
