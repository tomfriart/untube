"""The folders with films and series, compared with what the database knows."""
import os
import shutil
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

import filmlist
from tests import kit

NOW = datetime(2026, 1, 10, 4, tzinfo=timezone.utc)


class Case(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.media = Path(tempfile.mkdtemp(prefix='untube-media-'))
        self.addCleanup(shutil.rmtree, self.media, True)

    def put(self, *paths, size=10, days=0):
        for p in paths:
            path = self.media / p
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b'x' * size)
            os.utime(path, (NOW.timestamp() - days * 86400,) * 2)

    def look(self, **later):
        filmlist.look(self.conn, self.media, NOW + timedelta(**later))
        return self

    def titles(self, *what):
        return [tuple(r) for r in self.conn.execute(f'''SELECT {", ".join(what or ("kind", "name", "year"))} FROM films f WHERE EXISTS (SELECT 1 FROM film_videos v WHERE v.film = f.id AND v.gone = '') ORDER BY kind, name, year''')]

    def videos(self, name, *what):
        return [tuple(r) for r in self.conn.execute(f'''SELECT {", ".join("v." + w for w in what or ("season", "part", "episode", "name"))} FROM film_videos v JOIN films f ON f.id = v.film WHERE f.name = ? AND v.gone = '' ORDER BY v.season, v.part, v.episode''', (name,))]


class LookTests(Case):
    def test_films_and_series(self):
        self.put('films/The Fox (2001)/The Fox (2001).mkv', 'films/Kite.2004.720p.mkv', 'films/The Fox (2001)/notes.txt', 'films/The Fox (2001)/Sample/fox.mkv', 'films/.hidden/x.mkv',
                 'series/Harbour/Season 1/Harbour - S01E01 - Kelp.mkv', 'series/Harbour/Season 1/Harbour - S01E02.mkv', 'series/Harbour/Extra bits.mkv')
        self.look()
        self.assertEqual(self.titles(), [('film', 'Kite', 2004), ('film', 'The Fox', 2001), ('series', 'Harbour', None)])
        self.assertEqual(self.videos('Harbour'), [(None, '', 1, 'Extra bits'), (1, '', 1, 'Kelp'), (1, '', 2, '')])
        self.assertEqual([tuple(r) for r in self.conn.execute('SELECT name, kind, away FROM film_folders ORDER BY name')], [('films', 'films', 0), ('series', 'series', 0)])

    def test_each_folder_a_series(self):
        self.put(*(f'children/Bram/{x}.mp4' for x in ('Storm 10', 'Storm 9', 'Appel', 'Winter/Sneeuw', 'Winter/IJs')), 'children/Pip/a.mp4', 'children/Pip/b.mp4', 'children/One film (2004).mkv')
        self.look()
        self.assertEqual(self.titles(), [('film', 'One film', 2004), ('series', 'Bram', None), ('series', 'Pip', None)])
        self.assertEqual(self.videos('Bram'), [(None, '', 1, 'Appel'), (None, '', 2, 'Storm 9'), (None, '', 3, 'Storm 10'), (None, 'Winter', 1, 'IJs'), (None, 'Winter', 2, 'Sneeuw')])

    def test_what_an_admin_chose_a_folder_to_be(self):
        self.put('mixed/Bram/a.mp4', 'mixed/Bram/b.mp4')
        self.look()
        self.assertEqual(self.titles(), [('series', 'Bram', None)])
        filmlist.choose(self.conn, 'mixed', 'films')
        self.look()
        self.assertEqual(self.titles(), [('film', 'Bram', None)])
        self.assertEqual(self.conn.execute('SELECT count(*) FROM films').fetchone()[0], 1)
        filmlist.choose(self.conn, 'mixed', '')  # by itself again
        self.look()
        self.assertEqual(self.titles(), [('series', 'Bram', None)])
        for wrong in (('mixed', 'boats'), ('nowhere', 'films')):
            with self.assertRaises(ValueError):
                filmlist.choose(self.conn, *wrong)

    def test_looking_twice_changes_nothing(self):
        self.put('films/The Fox (2001)/The Fox (2001).mkv', 'series/Harbour/Harbour - S01E01.mkv', 'series/Harbour/Harbour - S01E02.mkv')
        rows = lambda: [[tuple(r) for r in self.conn.execute(f'SELECT * FROM {t} ORDER BY 1')] for t in ('films', 'film_videos')]  # noqa: E731
        self.look(); before = rows()
        self.look(days=3)
        self.assertEqual(rows(), before)

    def test_a_better_file_is_the_same_film(self):
        """Radarr and Sonarr replace files; what somebody has seen of it has to stay."""
        self.put('films/The Fox (2001)/The Fox (2001) DVD.avi', 'series/Harbour/Season 1/Harbour - S01E01 HDTV-720p.mkv', 'series/Harbour/Season 1/Harbour - S01E02.mkv')
        self.look(); before = self.videos('The Fox', 'id'), self.videos('Harbour', 'id')
        (self.media / 'films/The Fox (2001)/The Fox (2001) DVD.avi').unlink(); (self.media / 'series/Harbour/Season 1/Harbour - S01E01 HDTV-720p.mkv').unlink()
        self.put('films/The Fox (2001)/The Fox (2001) Bluray-2160p.mkv', 'series/Harbour/Season 01/harbour.s01e01.1080p.mkv', size=99)
        self.look(days=1)
        self.assertEqual((self.videos('The Fox', 'id'), self.videos('Harbour', 'id')), before)
        self.assertEqual(self.videos('The Fox', 'path', 'size', 'added'), [(b'films/The Fox (2001)/The Fox (2001) Bluray-2160p.mkv', 99, NOW.isoformat())])

    def test_the_same_film_twice(self):
        """The largest one is the best one."""
        self.put('films/The Fox (2001)/The Fox (2001) 2160p.mkv', size=50)
        self.put('films/The Fox (2001)/The Fox (2001) 1080p.mkv', 'films/the.fox.2001.dvdrip.avi')
        self.look()
        self.assertEqual(self.videos('The Fox', 'size', 'episode'), [(50, 0)])

    def test_a_film_in_parts(self):
        self.put('films/The Fox (2001)/fox cd1.avi', 'films/The Fox (2001)/fox cd2.avi')
        self.assertEqual(self.look().videos('The Fox', 'episode'), [(1,), (2,)])

    def test_two_series_in_one_folder(self):
        """Then the same number is there twice, and the names of the files say which is which."""
        self.put(*(f'series/Harbour/Season 1/Harbour - S01E0{k}.mkv' for k in (1, 2, 3)), *(f'series/Harbour/Boats/Harbour.Boats.S01E0{k}.720p.mkv' for k in (1, 2)))
        self.look()
        self.assertEqual(self.titles(), [('series', 'Harbour', None), ('series', 'Harbour Boats', None)])
        self.assertEqual((len(self.videos('Harbour')), len(self.videos('Harbour Boats'))), (3, 2))

    def test_other_names_without_doubles_stay_together(self):
        self.put('series/Harbour/harbour.lights.s01e01.mkv', 'series/Harbour/Harbour - S01E02.mkv')
        self.assertEqual(self.look().titles(), [('series', 'Harbour', None)])

    def test_the_number_that_the_names_say(self):
        """It is asked again when that changes, not when an admin said which one it is."""
        self.put('films/The Fox (2001)/The Fox (2001).mkv', 'films/Kite (2004)/Kite (2004).mkv'); self.look()
        self.conn.execute("UPDATE films SET asked = 'x', tmdb = 12"); self.conn.execute("UPDATE films SET chosen = 1 WHERE name = 'Kite'")
        for name, n in (('The Fox (2001)', 11), ('Kite (2004)', 13)): (self.media / 'films' / name).rename(self.media / 'films' / f'{name} {{tmdb-{n}}}')
        self.look(days=1); said = lambda: [tuple(r) for r in self.conn.execute('SELECT name, named, tmdb, asked FROM films ORDER BY name')]; self.assertEqual(said(), [('Kite', 13, 12, 'x'), ('The Fox', 11, 12, '')])  # noqa: E731
        self.conn.execute("UPDATE films SET asked = 'y'"); self.look(days=2); self.assertEqual(said(), [('Kite', 13, 12, 'y'), ('The Fox', 11, 12, 'y')])

    def test_when_it_came(self):
        """What was there from the start is not new."""
        self.put('films/Old (2001)/a.mkv', days=400)
        self.look()
        self.put('films/New (2002)/a.mkv', days=300)
        self.look(days=5)
        self.assertEqual(self.titles('name', 'added'), [('New', (NOW + timedelta(days=5)).isoformat()), ('Old', (NOW - timedelta(days=400)).isoformat())])


class SharedFolderTests(Case):
    """Series that lie together in one folder, and what people did with them when they were still one."""
    YEARS = (1963, 2005, 2024)

    def shows(self, folder='', path='Harbour/Harbour ({y})/Season 01/Harbour - S01E0{k}.mkv'):
        """Each next one has larger files, so of the first two nothing is left when they are taken for one."""
        for n, y in enumerate(self.YEARS):
            self.put(*('series/' + path.format(y=y, k=k) for k in (1, 2)), size=10 + n)
        self.put('series/Moss/Season 1/Moss - S01E01.mkv', 'series/Moss/Season 1/Moss - S01E02.mkv')

    def before(self):
        """As it was looked at before: only the first folder counted."""
        with mock.patch('filmnames.homes', lambda paths: [0] * len(paths)), mock.patch('filmlist._years_apart', lambda episodes: set()):
            self.look()
        return self

    def counts(self):
        return {(name, year): n for name, year, n in self.conn.execute("SELECT f.name, f.year, count(*) FROM films f JOIN film_videos v ON v.film = f.id WHERE v.gone = '' GROUP BY f.id")}

    def video(self, path):
        return self.conn.execute('SELECT v.*, f.name AS show, f.year FROM film_videos v JOIN films f ON f.id = v.film WHERE v.path = ?', (path.encode(),)).fetchone()

    def test_each_is_a_series(self):
        for path in ('Harbour/Harbour ({y})/Season 01/Harbour - S01E0{k}.mkv', 'Harbour/Season 01/Harbour ({y}) - S01E0{k}.mkv', 'Harbour/Season 01 ({y})/Harbour - S01E0{k}.mkv', 'Harbour/Harbour.{y}.S01E0{k}.1080p.mkv', 'Crime/Harbour ({y})/Season 1/S01E0{k}.mkv'):
            with self.subTest(path):
                self.setUp(); self.shows(path=path); self.look()
                self.assertEqual(self.counts(), {('Harbour', 1963): 2, ('Harbour', 2005): 2, ('Harbour', 2024): 2, ('Moss', None): 2})

    def test_by_their_number_alone(self):
        for n in (21, 22):
            self.put(*(f'series/Harbour {{tmdb-{n}}}/Season 1/Harbour - S01E0{k}.mkv' for k in (1, 2)))
        self.look(); self.assertEqual([tuple(r) for r in self.conn.execute('SELECT name, named, (SELECT count(*) FROM film_videos v WHERE v.film = f.id) FROM films f ORDER BY named')], [('Harbour', 21, 2), ('Harbour', 22, 2)])

    def test_two_files_of_one_film_stay_together_when_one_says_its_number(self):
        self.put('films/The Fox (2001) {tmdb-11}/The Fox (2001) 1080p.mkv', size=50); self.put('films/the.fox.2001.dvdrip.avi')
        self.look(); self.assertEqual([tuple(r) for r in self.conn.execute('SELECT name, year, named FROM films')], [('The Fox', 2001, 11)])

    def test_a_year_that_does_not_keep_anything_apart(self):
        """The same series, of which only some files say when it began."""
        self.put('series/Harbour/Season 1/Harbour (2021) - S01E01.mkv', 'series/Harbour/Season 1/Harbour - S01E02.mkv', 'series/Harbour/Season 2/Harbour (2022) - S02E01.mkv')
        self.assertEqual(self.look().titles(), [('series', 'Harbour', None)])

    def test_what_people_did_moves_along(self):
        self.shows(); self.before(); conn = self.conn; self.assertEqual(self.counts(), {('Harbour', None): 2, ('Moss', None): 2})
        who = kit.family(conn); path = 'series/Harbour/Harbour (2024)/Season 01/Harbour - S01E01.mkv'; old = self.video(path); merged = old['film']; moss = self.video('series/Moss/Season 1/Moss - S01E01.mkv')
        conn.execute("INSERT INTO film_progress (person, video, time, duration, seen, at) VALUES (?, ?, 300, 2600, '', 'x')", (who['Noor'], old['id']))
        conn.execute("INSERT INTO film_fits (video, key, by, speed) VALUES (?, 'en', 1.5, '')", (old['id'],)); conn.execute("INSERT INTO film_parts (video, size, changed, intro_to, at) VALUES (?, 12, 1, 60, 'x')", (old['id'],))
        conn.execute("INSERT INTO playlists (id, person, name, created_at) VALUES ('p1', ?, 'Mine', 'x')", (who['Noor'],)); conn.execute("INSERT INTO playlist_films (playlist, film, position) VALUES ('p1', ?, 0)", (old['id'],))
        conn.execute("INSERT INTO kid_films (child, film, star, at) VALUES (?, ?, 1, 'x')", (who['Finn'], merged))
        new = filmlist.look(conn, self.media, NOW + timedelta(days=9)); now = self.video(path); self.assertEqual((now['show'], now['year'], now['added']), ('Harbour', 2024, old['added'])); self.assertNotEqual(now['id'], old['id'])
        self.assertEqual([tuple(r) for r in conn.execute("SELECT year, added = ? FROM films WHERE name = 'Harbour' ORDER BY year", (old['added'],))], [(1963, 0), (2005, 0), (2024, 1)])
        for table, column in (('film_progress', 'video'), ('film_fits', 'video'), ('film_parts', 'video'), ('playlist_films', 'film')):
            self.assertEqual([r[0] for r in conn.execute(f'SELECT {column} FROM {table}')], [now['id']], table)
        self.assertEqual([tuple(r) for r in conn.execute('SELECT f.year, k.star FROM kid_films k JOIN films f ON f.id = k.film')], [(2024, 1)], 'not the ones that nobody could see')
        self.assertEqual(new, {'series': (0, 4)}, 'only what could not be seen before is new'); self.assertEqual(self.counts(), {('Harbour', 1963): 2, ('Harbour', 2005): 2, ('Harbour', 2024): 2, ('Moss', None): 2})
        self.assertEqual(tuple(self.video('series/Moss/Season 1/Moss - S01E01.mkv')), tuple(moss)); self.assertEqual(conn.execute('PRAGMA foreign_key_check').fetchall(), [])

    def test_a_child_keeps_all_that_it_had(self):
        """A folder with several series was one that somebody gave it."""
        self.put('series/Crime/Harbour/Season 1/Harbour - S01E01.mkv', 'series/Crime/Moss/Season 2/Moss - S02E01.mkv'); self.before(); self.assertEqual(self.titles(), [('series', 'Crime', None)]); who = kit.family(self.conn)
        self.conn.execute("INSERT INTO kid_films (child, film, at) SELECT ?, id, 'x' FROM films", (who['Finn'],)); self.look(days=1)
        self.assertEqual([r[0] for r in self.conn.execute('SELECT f.name FROM kid_films k JOIN films f ON f.id = k.film ORDER BY f.name')], ['Harbour', 'Moss'])

    def test_one_that_only_gets_another_name_stays_the_same_one(self):
        self.put('series/Crime/Harbour (2021)/Season 1/S01E01.mkv', 'series/Crime/Harbour (2021)/Season 1/S01E02.mkv'); self.before()
        self.conn.execute("""UPDATE films SET own = '{"title": "Ours"}', chosen = 1, tmdb = 22, asked = 'x'"""); was = self.conn.execute('SELECT id, added FROM films').fetchone(); self.look(days=1); f = self.conn.execute('SELECT * FROM films').fetchall()
        self.assertEqual([(x['id'], x['added'], x['name'], x['year'], x['own'], x['chosen'], x['tmdb'], x['asked']) for x in f], [(was['id'], was['added'], 'Harbour', 2021, '{"title": "Ours"}', 1, 22, '')])

    def test_nothing_that_belongs_to_a_video_is_forgotten(self):
        tables = [r[0] for r in self.conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
        self.assertEqual({(t, r['from']) for t in tables for r in self.conn.execute(f'PRAGMA foreign_key_list({t})') if r['table'] == 'film_videos'}, set(filmlist.OF_A_VIDEO))


class AwayTests(Case):
    def setUp(self):
        super().setUp()
        self.put('films/The Fox (2001)/a.mkv', 'films/Kite (2004)/a.mkv', 'series/Harbour/Harbour - S01E01.mkv')
        self.look()

    def test_what_is_deleted_goes_and_can_come_back(self):
        shutil.rmtree(self.media / 'films/The Fox (2001)')
        i = self.videos('The Fox', 'id')
        self.look(days=1)
        self.assertEqual(self.titles(), [('film', 'Kite', 2004), ('series', 'Harbour', None)])
        self.put('films/The Fox (2001)/b.mkv')
        self.look(days=40)
        self.assertEqual(self.videos('The Fox', 'id'), i)
        shutil.rmtree(self.media / 'films/The Fox (2001)')
        self.look(days=41); self.look(days=90)
        self.assertEqual(self.conn.execute('SELECT count(*) FROM films').fetchone()[0], 3)
        self.look(days=110)
        self.assertEqual(self.conn.execute('SELECT count(*) FROM films').fetchone()[0], 2)

    def away(self):
        return [r[0] for r in self.conn.execute('SELECT name FROM film_folders WHERE away')]

    def test_an_empty_folder_is_a_disk_that_is_away(self):
        shutil.rmtree(self.media / 'films'); (self.media / 'films').mkdir()
        self.look(days=1)
        self.assertEqual((len(self.titles()), self.away()), (3, ['films']))
        self.put('films/Kite (2004)/a.mkv')
        self.look(days=2)
        self.assertEqual((len(self.titles()), self.away()), (2, []))

    def test_a_folder_that_can_not_be_read(self):
        """What is new counts, and what is not seen is not gone."""
        self.put('films/Pip (2005)/a.mkv')
        real = os.scandir

        def scandir(path):
            if str(os.fspath(path)).endswith('Kite (2004)'):
                raise OSError(5, 'Input/output error')
            return real(path)
        with mock.patch('os.scandir', scandir):
            self.look(days=1)
        self.assertEqual((len(self.titles()), self.away()), (4, ['films']))

    def test_a_folder_the_container_has_no_more(self):
        shutil.rmtree(self.media / 'series')
        self.look(days=1)
        self.assertEqual(self.titles(), [('film', 'Kite', 2004), ('film', 'The Fox', 2001)])
        self.assertEqual([r[0] for r in self.conn.execute('SELECT name FROM film_folders')], ['films'])

    def test_links_and_odd_names(self):
        os.symlink('/etc', self.media / 'films/etc'); os.symlink('/etc/passwd', self.media / 'films/passwd.mkv')
        odd = os.path.join(os.fsencode(self.media), b'films', b'Caf\xe9 (2003)'); os.mkdir(odd)
        with open(os.path.join(odd, b'caf\xe9.mkv'), 'wb') as f: f.write(b'x')
        self.look()
        self.assertEqual(len(self.titles()), 4)
        self.assertEqual(self.conn.execute("SELECT count(*) FROM film_videos WHERE path = ?", (b'films/Caf\xe9 (2003)/caf\xe9.mkv',)).fetchone()[0], 1)


if __name__ == '__main__':
    unittest.main()
