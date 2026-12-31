const UNDER = '/together/'
const link = (rel: string) => (file: string) => `  <link rel="${rel}" crossorigin href="${UNDER}${file}">\n`

/** together.html, for whoever comes in with a link: the page of the app, but with the files that this one begins with, and all of them under one address.
    A service in front of UnTube then has to let through that one, and nothing of the rest. */
export function guestPage(html: string, js: string[], css: string[]): string {
  const page = html.replace(/\s*<link rel="(?:modulepreload|stylesheet)"[^>]* href="\/assets\/[^>]*>/g, '').replace(/\s*<link rel="manifest"[^>]*>/, '')
    .replace(/(<(?:link|script)\b[^>]* (?:href|src)=")\/(?=assets\/|icon\.svg"|apple-touch-icon\.png")/g, `$1${UNDER}`)
    .replace(/\s*<\/head>/, end => `\n${js.map(link('modulepreload')).join('')}${css.map(link('stylesheet')).join('')}${end.trimStart()}`)
  const at = [...page.matchAll(/<(?:link|script|img)\b[^>]* (?:href|src)="([^"]*)"/g)].map(m => m[1]!), other = at.find(a => !a.startsWith(UNDER))
  if (other || !/<script type="module"[^>]* src="\/together\//.test(page)) throw new Error(`together.html: ${other ?? 'nothing starts it'}`)
  return page
}
