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
