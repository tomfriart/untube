import { from, inCinema, playsFilm, up, type Route } from '../shell/router'

/** The arrow back in Cinema: to the page one came from, but not into what was playing, and otherwise to `to`. */
export function back(to: Route) {
  const f = from()
  up(f && inCinema(f) && !playsFilm(f) ? f : to)
}
