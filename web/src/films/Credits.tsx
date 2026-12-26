/** What themoviedb.org asks of who shows something of it: https://www.themoviedb.org/about/logos-attribution */
import logo from './tmdb.svg'
import { msg } from '../lib/words'
import './credits.css'

export const Credits = () => (
  <div class="credits">
    <img src={logo} alt="TMDB" width="108" height="14" />
    <p class="mut">{msg`UnTube uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB. Titles, texts and pictures come from`}{' '}<a href="https://www.themoviedb.org" target="_blank" rel="noreferrer">{msg`The Movie Database`}</a>.</p>
  </div>
)
