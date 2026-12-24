import { withKey } from './api'

/** The browser saves the file itself. Whoever calls this makes sure first that the server will give it. */
export function download(path: string) {
  const a = document.createElement('a')
  a.href = withKey(path)
  a.download = ''
  document.body.append(a); a.click(); a.remove()
}
