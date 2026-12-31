"""What a channel has on YouTube, a page at a time: the videos, and its Shorts."""
import unittest
from unittest import mock

import browsing
import kit
from test_children import Home

backend, following, library, people = kit.backend, kit.following, kit.library, kit.people


class PagesTests(unittest.TestCase):
    def setUp(self):
        self.now, self.begun, self.read, self.many, self.fails = 1000.0, [], [], 150, None
        clock = mock.patch.object(browsing.time, 'time', lambda: self.now); clock.start(); self.addCleanup(clock.stop)
        self.pages = browsing.Pages(self.begin)

    def begin(self, key):
        self.begun.append(key)
        for n in range(self.many):
            if self.fails == n: raise OSError('no answer')
            self.read.append(n); yield {'id': f'{key}{n}'}

    def ids(self, start, n, key='a'): return [v['id'] for v in self.pages.page(key, start, n)]

    def test_the_next_page_goes_on_from_the_last(self):
        self.assertEqual((self.ids(0, 60)[-1], self.ids(60, 60)[0], len(self.ids(120, 60)), self.ids(180, 60)), ('a59', 'a60', 30, []))
        self.assertEqual((self.begun, self.read), (['a'], list(range(150))))  # nothing twice

    def test_no_more_is_asked_than_the_page_needs(self): self.ids(0, 60); self.assertEqual(len(self.read), 60)

    def test_for_two_people_at_different_places(self): self.assertEqual((self.ids(0, 10)[0], self.ids(10, 10)[0], self.ids(0, 10)[0], self.begun), ('a0', 'a10', 'a0', ['a']))

    def test_who_begins_later_sees_what_is_new(self):
        self.ids(0, 10); self.now += browsing.FRESH + 1; self.ids(0, 10); self.assertEqual(self.begun, ['a', 'a'])

    def test_a_list_that_was_closed_is_opened_again_at_the_same_place(self):
        self.ids(0, 60); self.now += browsing.KEPT + 1; self.assertEqual((self.ids(60, 60)[0], self.begun), ('a60', ['a', 'a']))

    def test_it_stays_open_for_who_goes_on(self):
        for n in range(4): self.ids(n * 30, 30); self.now += browsing.KEPT - 1
        self.assertEqual(self.begun, ['a'])

    def test_not_more_than_so_many_at_once(self):
        for n in range(browsing.MOST + 5): self.now += 1; self.ids(0, 1, f'{n} ')
        self.assertEqual((len(self.pages.open), '0 ' in self.pages.open), (browsing.MOST, False))

    def test_after_a_failure_it_begins_anew(self):
        self.fails = 70; self.ids(0, 60)
        with self.assertRaises(OSError): self.ids(60, 60)
        self.fails = None; self.assertEqual((len(self.ids(60, 60)), self.begun), (60, ['a', 'a']))

    def test_the_same_one_twice_stands_there_once(self):
        """Something new on the channel pushes the last one of a page on to the next."""
        pages = browsing.Pages(lambda key: iter([{'id': 'x'}, {'id': 'y'}, {'id': 'y'}, {'id': 'z'}])); self.assertEqual([[v['id'] for v in pages.page('k', at, 2)] for at in (0, 2)], [['x', 'y'], ['z']])


class OnYouTubeTests(Home):
    """What a page of UnTube gets of it."""

    def setUp(self):
        super().setUp(); self.r, self.opened = self.browser('Robin'), []
        self.has = {'videos': [f'v{n}' for n in range(80)], 'shorts': [f's{n}' for n in range(30)]}; test = self

        class YouTube:
            def __init__(self, opts): test.opts = opts
            def extract_info(self, url, download, process):  # noqa: E301
                test.opened.append(url); tab = url.rsplit('/', 1)[1]; assert download is process is False
                if isinstance(test.has[tab], Exception): raise test.has[tab]
                return {'_type': 'playlist', 'entries': ({'id': v, 'title': f'About {v}', 'url': f'https://www.youtube.com/{"shorts/" if tab == "shorts" else "watch?v="}{v}', 'duration': None if tab == 'shorts' else 600} for v in test.has[tab])}
        for on, name, how in ((backend.yt_dlp, 'YoutubeDL', YouTube), (backend, '_rate_limit', lambda *_: None), (backend, '_retry', lambda fn, **_: fn()), (backend, '_pages', browsing.Pages(backend._on_tab))):
            p = mock.patch.object(on, name, how); p.start(); self.addCleanup(p.stop)

    def get(self, more='', at='/channels/UCa'): code, got = self.r.get(f'{at}/browse?{more}'); return code, [(v['id'], v['short']) for v in got] if code == 200 else got

    def test_videos_page_by_page(self):
        self.assertEqual((self.get('max=60')[1][-1], self.get('max=60&from=60')[1][0], len(self.get('max=60&from=60')[1])), (('v59', False), ('v60', False), 20)); self.assertEqual(len(self.opened), 1); self.assertTrue(self.opened[0].endswith('/videos'))

    def test_the_shorts(self): self.assertEqual((self.get('shorts=1&max=24')[1][0], len(self.get('shorts=1&max=24&from=24')[1])), (('s0', True), 6))

    def test_a_channel_without_shorts_has_none(self):
        self.has['shorts'] = backend.yt_dlp.utils.DownloadError('This channel does not have a shorts tab'); self.assertEqual(self.get('shorts=1'), (200, []))

    def test_no_answer(self):
        self.has['videos'] = backend.yt_dlp.utils.DownloadError('HTTP Error 429'); self.assertEqual(self.get(), (502, {'error': 'YouTube does not answer. Try again in a moment.'}))
        self.has['videos'] = ['v0']; self.assertEqual(self.get(), (200, [('v0', False)]))

    def test_nonsense(self): self.assertEqual((self.get('from=-5&max=2')[1], self.get('from=x&max=1')[1]), ([('v0', False), ('v1', False)], [('v0', False)]))

    def test_single_videos_have_no_shorts(self): following.singles(self.conn, self.robin); self.conn.commit(); self.assertEqual((self.get('shorts=1', '/channels/uncategorized'), self.opened), ((200, []), []))

    def test_for_a_child(self):
        self.r.put(f'/children/{self.finn}/channels/UCa', {'how': 'only'}); at = f'/children/{self.finn}/channels/UCa'
        self.assertEqual((self.get('from=60&max=60', at)[1][0], self.get('shorts=1&max=2', at)[1]), (('v60', False), [('s0', True), ('s1', True)]))

    def test_what_is_found_in_it_says_what_is_a_short(self):
        with mock.patch.object(backend, 'search_channel', return_value=[{'id': 'v1', 'title': 'x', 'url': 'https://www.youtube.com/watch?v=v1'}, {'id': 's1', 'title': 'x', 'url': 'https://www.youtube.com/shorts/s1'}]): self.assertEqual(self.get('q=about'), (200, [('v1', False), ('s1', True)]))


if __name__ == '__main__':
    unittest.main()
