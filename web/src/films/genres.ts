/** The kinds of films and series that themoviedb.org knows. */
import { msg } from '../lib/words'

const GENRES: Record<string, string> = {
  'Action': msg`Action`,
  'Action & Adventure': msg`Action & Adventure`,
  'Adventure': msg`Adventure`,
  'Animation': msg`Animation`,
  'Comedy': msg`Comedy`,
  'Crime': msg`Crime`,
  'Documentary': msg`Documentary`,
  'Drama': msg`Drama`,
  'Family': msg`Family`,
  'Fantasy': msg`Fantasy`,
  'History': msg`History`,
  'Horror': msg`Horror`,
  'Kids': msg`Kids`,
  'Music': msg`Music`,
  'Mystery': msg`Mystery`,
  'News': msg`News`,
  'Reality': msg`Reality`,
  'Romance': msg`Romance`,
  'Science Fiction': msg`Science Fiction`,
  'Sci-Fi & Fantasy': msg`Sci-Fi & Fantasy`,
  'Soap': msg`Soap`,
  'Talk': msg`Talk`,
  'Thriller': msg`Thriller`,
  'TV Movie': msg`TV Movie`,
  'War': msg`War`,
  'War & Politics': msg`War & Politics`,
  'Western': msg`Western`,
}
export const genre = (name: string) => GENRES[name] ?? name
