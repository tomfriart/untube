"""What the name of a file says. All names here are made up, but shaped as real ones are."""
import unittest

import filmnames as n


class FilmTests(unittest.TestCase):
    def test_films(self):
        for path, name, year in (
            ('The Night Train (2019)/The Night Train (2019) Bluray-1080p.mkv', 'The Night Train', 2019),
            ('The.Night.Train.2019.1080p.BluRay.DTS.x264-GRP/The.Night.Train.2019.1080p.BluRay.DTS.x264-GRP.mkv', 'The Night Train', 2019),
            ('Walnut Moon (2021)/film.part1.mkv', 'Walnut Moon', 2021),
            ('1917 Lanterns (2019)/x.mkv', '1917 Lanterns', 2019),
            ('1931 (2012)/1931 (2012) WEBDL-2160p.mkv', '1931', 2012),
            ('Harbour 2049 (2017)/Harbour 2049 (2017).mkv', 'Harbour 2049', 2017),
            ('Harbour.2098.1080p.mkv', 'Harbour 2098', None),
            ('Kite Collection (2001-2011)/Kite Thief 2 (2004).avi', 'Kite Thief 2', 2004),
            ('Kite films (2001)/Kite Thief 3 (2006).avi', 'Kite Thief 3', 2006),
            ('Dr. Pip vs. Mr. Moss (1964)/x.mkv', 'Dr. Pip vs. Mr. Moss', 1964),
            ('Marzipan/Marzipan.DVDRip.XviD-GRP.avi', 'Marzipan', None),
            ('Marzipan.720p.HDTV.x264.mkv', 'Marzipan', None),
            ('Marzipan [1998][Unrated edition]xvid/Marzipan [1998].avi', 'Marzipan', 1998),
            ('Pip & Moss - The Return (2008) {edition-Extended}/x.mkv', 'Pip & Moss - The Return', 2008),
            ('Older/2019/Fox in the Rain (2015)/Fox in the Rain (2015).mkv', 'Fox in the Rain', 2015),
            ('Le garçon à vélo (2011)/x.mkv', 'Le garçon à vélo', 2011),
        ):
            with self.subTest(path):
                self.assertEqual(n.film(path.split('/')), (name, year))

    def test_a_film_in_parts(self):
        self.assertEqual(n.parts_of(['Marzipan cd1', 'Marzipan cd2']), {'Marzipan cd1': 1, 'Marzipan cd2': 2})
        self.assertEqual(n.parts_of(['film.part2', 'film.part1', 'Other']), {'film.part1': 1, 'film.part2': 2})
        self.assertEqual(n.parts_of(['The Fox Part 2']), {})  # a film with that name
        self.assertEqual(n.parts_of(['The Fox (2001)', 'The Fox (2001) 2160p']), {})

    def test_what_is_no_film(self):
        for path in ('A (2001)/Sample/a.mkv', 'A (2001)/a.sample.mkv', 'A (2001)/a-trailer.mkv', 'A (2001)/Extras/Making of.mkv', 'Show/Season 1/Featurettes/x.mkv', 'A (2001)/a-behindthescenes.mkv'):
            self.assertTrue(n.extra(path.split('/')), path)
        for path in ('The Sample (2001)/The Sample (2001).mkv', 'Trailer Park (2004)/Trailer Park (2004).mkv', 'Show/Season 1/Show - S01E02 - The trailer.mkv', 'Show/Specials/Show - S00E02.mkv'):
            self.assertFalse(n.extra(path.split('/')), path)


class EpisodeTests(unittest.TestCase):
    def test_episodes(self):
        for path, *want in (
            ('Harbour Lights/Season 01/Harbour Lights - S01E02 - Kelp & Co WEBDL-1080p.mkv', 'Harbour Lights', None, 1, 2, 2, 'Kelp & Co'),
            ('Harbour Lights (2021)/Season 01/Harbour.Lights.2021.S01E02.1080p.WEB.H264-GRP.mkv', 'Harbour Lights', 2021, 1, 2, 2, ''),
            ('Harbour Lights/harbour.lights.s02e11.the.long.night.720p.hdtv.x264.mkv', 'Harbour Lights', None, 2, 11, 11, 'the long night'),
            ('Harbour Lights/Season 3/Harbour Lights - S03E01-E02 - The storm Bluray-1080p Proper.mkv', 'Harbour Lights', None, 3, 1, 2, 'The storm'),
            ('Harbour Lights/Season 3/Harbour Lights - S03E01E02.mkv', 'Harbour Lights', None, 3, 1, 2, ''),
            ('Harbour Lights/Season 3/Harbour Lights - S03E01-02 - A.mkv', 'Harbour Lights', None, 3, 1, 2, 'A'),
            ('Harbour Lights/Season 3/Harbour Lights - S03E05 - 10-4.mkv', 'Harbour Lights', None, 3, 5, 5, '10-4'),
            ('Harbour Lights/Specials/Harbour Lights - S00E03 - Making of.mkv', 'Harbour Lights', None, 0, 3, 3, 'Making of'),
            ('Moss/moss 2x07 Rain.avi', 'Moss', None, 2, 7, 7, 'Rain'),
            ('De Vuurtoren/De Vuurtoren seizoen 12/345 - [02] De eerste storm.mp4', 'De Vuurtoren', None, 12, 2, 2, 'De eerste storm'),
            ('De Vuurtoren/seizoen 04/101 - [11] Mist (deel 2).mp4', 'De Vuurtoren', None, 4, 11, 11, 'Mist (deel 2)'),
            ('De Vuurtoren/Seizoen 2/Aflevering 7.mp4', 'De Vuurtoren', None, 2, 7, 7, ''),
            ('De Vuurtoren/Seizoen 2/07 - Mist.mp4', 'De Vuurtoren', None, 2, 7, 7, 'Mist'),
            ('Daily (2015)/Season 2016/Daily - S2016E104 - Guest.mkv', 'Daily', 2015, 2016, 104, 104, 'Guest'),
            ('Harbour Lights (1963-1989)/Season 01/Harbour Lights - S01E02.mkv', 'Harbour Lights', 1963, 1, 2, 2, ''),  # the first one: when it began
            ('Harbour Lights (2005 - 2022)/Harbour Lights - S01E02.mkv', 'Harbour Lights', 2005, 1, 2, 2, ''),
            ('Harbour Lights (2021-)/Harbour Lights - S01E02.mkv', 'Harbour Lights', 2021, 1, 2, 2, ''),
        ):
            with self.subTest(path):
                e = n.episode(path.split('/'))
                self.assertEqual([e.show, e.year, e.season, e.episode, e.until, e.name], want)

    def test_what_the_file_itself_calls_the_series(self):
        for name, front in (('Harbour.Lights.Boats.2021.S01E02.mkv', 'Harbour Lights Boats'), ('S01E02 - Kelp.mkv', ''), ('Harbour Lights - S01E02.mkv', 'Harbour Lights')):
            self.assertEqual(n.episode(['Harbour Lights', name]).front, front)

    def test_without_a_number(self):
        """Then its place is that of its name among the others."""
        for path, show, group, name in (
            ('Moss/Planet Moss 1/The deep.mkv', 'Moss', 'Planet Moss 1', 'The deep'),
            ('Moss/The_deep_1080p.mkv', 'Moss', '', 'The deep'),
        ):
            e = n.episode(path.split('/'))
            self.assertEqual((e.show, e.group, e.name, e.episode), (show, group, name, None))

    def test_a_file_of_a_series_that_lies_loose(self):
        e = n.episode(['Harbour.Lights.S01E04.720p.mkv'])
        self.assertEqual((e.show, e.season, e.episode), ('Harbour Lights', 1, 4))
        self.assertIsNone(n.episode(['Something.mkv']))

    def test_each_folder_is_a_series(self):
        """Numbers in the names of these are often part of the title."""
        for path, show, group, name in (
            ('Bram de das/Bram en de 3 biggen.mp4', 'Bram de das', '', 'Bram en de 3 biggen'),
            ('Bram de das/Winter/Sneeuw ｜ aflevering 12.mp4', 'Bram de das', 'Winter', 'Sneeuw ｜ aflevering 12'),
            ('Pip en Moss (2014)/Pip_en_Moss_gaan_varen.mp4', 'Pip en Moss', '', 'Pip en Moss gaan varen'),
        ):
            e = n.loose(path.split('/'))
            self.assertEqual((e.show, e.group, e.name, e.episode), (show, group, name, None))


class HomeTests(unittest.TestCase):
    """Which of its folders says the series that a file is of."""
    def home(self, *paths):
        paths = [p.split('/') for p in paths]
        return [p[k] for p, k in zip(paths, n.homes(paths))]

    def test_mostly_the_first_one(self):
        for path in ('Harbour/Season 01/Harbour - S01E01.mkv', 'Harbour (2021)/Season 01/Disc 2/Harbour - S01E01.mkv', 'Harbour/Harbour.S01.1080p.WEB-GRP/Harbour.S01E01.mkv', 'Harbour/Harbour.2021.S01.1080p/Harbour.2021.S01E01.mkv',
                     'Harbour/Harbour.S01E01.Kelp.1080p/Harbour.S01E01.Kelp.1080p.mkv', 'Harbour/Season 01 (2021)/Harbour - S01E01.mkv', 'De Vuurtoren/De Vuurtoren seizoen 12/345 - [02] Storm.mp4', 'Harbour/Harbour (2021) Seasons 1-3/Season 1/Harbour - S01E01.mkv',
                     'Harbour/Complete/Season 1/Harbour - S01E01.mkv', 'Harbour/Complete/Season 1/S01E01.mkv', 'Harbour/Boats/Harbour.Boats.S01E01.mkv', 'Daily/Daily 2021/Daily - S2021E05.mkv', 'Harbour/Kelp (2021)/Harbour - S01E01.mkv',
                     'Moss/Planet Moss (2001)/The deep.mkv', 'Moss/Planet Moss 1/The deep.mkv', 'Harbour/Harbour.2021.1080p.WEB/Harbour.S01E01.mkv'):
            with self.subTest(path):
                self.assertEqual(self.home(path), [path.split('/')[0]])
        two = ('Harbour/1080p/Season 1/S01E01.mkv', 'Harbour/2160p/Season 1/S01E01.mkv')
        self.assertEqual(self.home(*two), ['Harbour'] * 2)
        two = ('Harbour/DVD box/Season 1/Harbour - S01E01.mkv', 'Harbour/Television/Season 2/Harbour - S02E01.mkv')
        self.assertEqual(self.home(*two), ['Harbour'] * 2)

    def test_several_with_the_same_name(self):
        dated = [f'Harbour ({y})' for y in (1963, 2005, 2024)]
        for path in ('Harbour/{}/Season 01/Harbour - S01E01.mkv', 'Harbour/{}/Season 01/S01E01.mkv', 'Harbour/{}/Harbour - S01E01.mkv', 'Harbour/{0}/Season 01/{0} - S01E01.mkv', 'Television/Harbour/{}/Season 01/Harbour - S01E01.mkv', 'Harbour/{}/DVD/Season 1/Harbour - S01E01.mkv'):
            with self.subTest(path):
                self.assertEqual(self.home(*(path.format(d) for d in dated)), dated)
        self.assertEqual(self.home('Harbour/Harbour {tmdb-21}/Season 1/Harbour - S01E01.mkv', 'Harbour/Harbour {tmdb-22}/Season 1/Harbour - S01E01.mkv'), ['Harbour {tmdb-21}', 'Harbour {tmdb-22}'])

    def test_folders_that_only_collect_series(self):
        """"mine" and "more" are no series, however the files in them are named."""
        dated = [f'Harbour ({y})' for y in (1963, 2005, 2023)]
        for inside in ('Season 01/{} - S01E0{k}.mkv', 'Season 01/Harbour - S01E0{k}.mkv', 'Season 01/S01E0{k}.mkv', 'Series 1/harbour.s01e0{k}.720p.mkv', 'Season 1/0{k} - Kelp.mkv', 'Harbour.S01E0{k}.mkv', 'S01E0{k}.mkv', 'harbour.classic.s01e0{k}.mkv', '1x0{k} Kelp.avi',
                       'Season 1/Harbour Classic - S01E0{k}.mkv', 'Harbour.S01.1080p/Harbour.S01E0{k}.mkv'):
            paths = [f'{top}/{d}/' + inside.replace('{}', d).replace('{k}', str(k)) for top, all_of_them in (('more', dated), ('mine', ['Moss (2026)'])) for d in all_of_them for k in (1, 2)]
            with self.subTest(inside):
                self.assertEqual(self.home(*paths), [p.split('/')[1] for p in paths])

    def test_a_folder_with_several_series(self):
        self.assertEqual(self.home('Crime/Harbour/Season 1/Harbour - S01E01.mkv', 'Crime/Moss (2014)/Season 2/Moss - S02E01.mkv', 'Crime/Kelp/Kelp - S01E03.mkv', 'Crime/Quay/Season 1/S01E01.mkv'), ['Harbour', 'Moss (2014)', 'Kelp', 'Quay'])
        self.assertEqual(self.home('Crime/British/Harbour/Season 1/Harbour - S01E01.mkv'), ['Harbour'])
        for name in ('S4C Harbour', "Ocean's 11", 'Harbours 2'):  # no seasons
            self.assertEqual(self.home(f'Crime/{name}/Season 1/{name} - S01E01.mkv'), [name])


class NumberTests(unittest.TestCase):
    """The number of themoviedb.org, as Plex, Jellyfin and Emby want it in a name."""
    def test_it_is_read(self):
        for name in ('Harbour (2021) {tmdb-57243}', 'Harbour [tmdbid-57243]', 'Harbour (2021) [tmdbid=57243]', 'Harbour {TMDB-57243} 1080p', 'Harbour (tmdb-57243)'):
            self.assertEqual(n.number(name), 57243, name)
        for name in ('Harbour (2021)', 'Harbour {tvdb-57243}', 'Harbour {imdb-tt0057243}', 'Harbour {tmdb-}', 'Harbour {tmdb-0}', 'Harbour tmdb-57243', 'Harbour {tmdb-12345678901}'):
            self.assertIsNone(n.number(name), name)

    def test_it_is_no_part_of_the_name(self):
        for folder in ('Harbour {tmdb-2005}', 'Harbour {tvdb-2005}', 'Harbour [tmdbid=2005]', 'Harbour {imdb-tt2005}'):
            e = n.episode([folder, 'Harbour - S01E01.mkv']); self.assertEqual((e.show, e.year), ('Harbour', None), folder)

    def test_of_a_film(self):
        for path, number in (('The Fox (2001) {tmdb-11}/The Fox (2001).mkv', 11), ('The Fox (2001)/The Fox (2001) {tmdb-11}.mkv', 11), ('The Fox (2001) {tmdb-11}.mkv', 11), ('Fox films {tmdb-900}/The Fox 2 (2004).mkv', None), ('The Fox (2001)/x.mkv', None)):
            self.assertEqual(n.film_number(path.split('/')), number, path)


class KindTests(unittest.TestCase):
    def test_what_a_folder_holds(self):
        of = lambda *paths: n.kind([p.split('/') for p in paths])  # noqa: E731
        self.assertEqual(of('A (2001)/A (2001).mkv', 'B.2004.720p.mkv', 'C/C.avi'), 'films')
        self.assertEqual(of('A/Season 1/A - S01E01.mkv', 'A/Season 1/A - S01E02.mkv', 'B/Seizoen 2/12 - [03] X.mp4'), 'series')
        self.assertEqual(of('Bram/a.mp4', 'Bram/b.mp4', 'Pip/c 12.mp4', 'Pip/d.mp4'), 'each')
        self.assertEqual(of('a.mkv', 'b.mkv'), 'films')
        self.assertEqual(n.kind([]), 'films')

    def test_comparing_and_sorting(self):
        self.assertEqual(n.plain('Pip & Moss: Le garçon!'), n.plain('pip and moss - le garcon'))
        self.assertEqual(n.plain('The Fox'), n.plain('Fox, The'))
        self.assertNotEqual(n.plain('The Fox 2'), n.plain('The Fox'))
        self.assertEqual(sorted(['b 10', 'B 9', 'a'], key=n.order), ['a', 'B 9', 'b 10'])
        self.assertEqual(len(sorted(['m² 2', '4³', 'x'], key=n.order)), 3)
        self.assertEqual(n.plain('夜の列車'), '夜の列車')


if __name__ == '__main__':
    unittest.main()
