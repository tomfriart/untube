"""Finding something for a child: in the list of who looks after it, and on YouTube."""
import unittest

import kit
import people
import searching
import wishes


class SearchingCase(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.who = {**kit.family(self.conn), 'Lou': people.add(self.conn, 'Lou', 'child')}
        self.robin, self.lou = self.who['Robin'], self.who['Lou']

    def film(self, vid, title, person=None, channel='A channel', **kw):
        kit.video(self.conn, vid, person or self.robin, title=title, channel_name=channel, **kw)

    def own(self, asked):
        return [v['id'] for v in searching.own(self.conn, self.robin, self.lou, asked)]


class WordsTests(SearchingCase):
    def test_every_subject_has_words_in_both_languages(self):
        for subject in wishes.SUBJECTS:
            en, nl = (searching.words(subject, language)['youtube'] for language in ('en', 'nl'))
            self.assertTrue(en and nl and en != nl, subject); self.assertIn('kids', en); self.assertIn('kinderen', nl)
        self.assertRaises(ValueError, searching.words, 'horses', 'en')

    def test_whole_words_in_either_language(self):
        for vid, title in (('t1', 'Night train to the north'), ('t2', 'TREINEN in de sneeuw'), ('t3', 'Een treinreis'), ('t4', 'Weight training at home'), ('t5', 'Bread')):
            self.film(vid, title)
        self.film('t6', 'A quiet morning', channel='Rail & Trains')
        self.assertEqual(set(self.own(searching.words('trains', 'en'))), {'t1', 't2', 't3', 't6'}); self.assertEqual(self.own(searching.words('trains', 'nl'))[-1], 't6')  # what is in the title comes first
        self.film('s1', 'Under the sea'); self.film('s2', 'The best season'); self.film('s3', 'Dieren in zee'); self.film('s4', 'Zeep maken')
        self.assertEqual(set(self.own(searching.words('sea', 'nl'))), {'s1', 's3'})

    def test_what_was_typed(self):
        for vid, title in (('c1', 'Crème brûlée for two'), ('c2', 'Creme for hands'), ('c3', '100% wood_work')):
            self.film(vid, title)
        self.assertEqual([self.own(searching.typed(q)) for q in ('creme BRULEE', 'creme', '%', 'wood_', '  ')], [['c1'], ['c2', 'c1'], ['c3'], ['c3'], []])
        self.assertEqual(searching.typed('  creme \n brulee ' + 'x' * 200)['youtube'], ('creme brulee ' + 'x' * 200)[:100])

    def test_a_surprise_is_what_the_child_does_not_have(self):
        self.film('n1', 'Bread'); self.film('n2', 'Bikes'); self.film('n1', 'Bread', self.lou)
        self.assertEqual(self.own(searching.words('surprise', 'en')), ['n2'])


class OwnTests(SearchingCase):
    def test_only_what_is_there_for_who_asks(self):
        noor = self.who['Noor']
        self.film('mine', 'A train'); self.film('hers', 'Her train', noor); self.film('gone', 'A train', state='removed'); self.film('no', 'A train', state='rejected'); self.film('adult', 'A train', adult=1)
        self.film('mine', 'A train', self.lou)
        found = searching.own(self.conn, self.robin, self.lou, searching.words('trains', 'en'))
        self.assertEqual([(v['id'], v['there']) for v in found], [('mine', True)]); self.assertEqual(set(found[0]), {'id', 'title', 'channel', 'duration', 'thumbnail', 'there'})

    def test_at_most_24(self):
        for n in range(30):
            self.film(f'v{n}', f'Train {n}')
        self.assertEqual(len(self.own(searching.words('trains', 'en'))), 24)


class YouTubeTests(unittest.TestCase):
    def entry(self, vid='abcdefghijk', **kw):
        return {'id': vid, 'title': 'Trains', 'channel': 'Rails', 'duration': 300, **kw}

    def test_what_is_left_out(self):
        asked = []
        def fetch(words, n):
            asked.append(words)
            return [self.entry(), None, self.entry(), self.entry('bbbbbbbbbbb', duration=None), self.entry('ccccccccccc', live_status='is_live'), self.entry('../../etc', title='x'), self.entry('ddddddddddd', duration=30),
                    self.entry('eeeeeeeeeee', duration=3601), self.entry('fffffffffff', duration=3600.0, channel=None, uploader='Rails'), self.entry('ggggggggggg', title=None)]
        found = searching.youtube(searching.words('trains', 'nl'), fetch, 60)
        self.assertEqual([v['id'] for v in found], ['abcdefghijk', 'fffffffffff']); self.assertEqual(asked, [searching.words('trains', 'nl')['youtube']])
        self.assertEqual(found[1], {'id': 'fffffffffff', 'title': 'Trains', 'channel': 'Rails', 'channel_id': '', 'duration': 3600, 'thumbnail': 'https://i.ytimg.com/vi/fffffffffff/mqdefault.jpg'})
        self.assertEqual(len(searching.youtube(searching.typed('x'), fetch, 0)), 3)  # no limit
        self.assertEqual([v['id'] for v in searching.youtube(searching.typed('x'), fetch, 60, shorts=True)], ['abcdefghijk', 'ddddddddddd', 'fffffffffff'])  # one without a length may be live

    def test_at_most_12(self):
        self.assertEqual(len(searching.youtube(searching.typed('x'), lambda words, n: [self.entry(f'abcdefghi{i:02}') for i in range(40)], 60)), 12)


if __name__ == '__main__':
    unittest.main()
