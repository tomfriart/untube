"""Films and episodes in playlists, among the videos."""
import unittest

import feed
import people
import playlists
import takeout
from tests import kit
from tests import test_filmseen as seen
from tests.test_feed import CARD_FIELDS

backend = kit.backend


class Lists(seen._Watching):
    def setUp(self):
        super().setUp()
        self.me = self.who['Robin']; self.conn.executescript('DELETE FROM playlists; DELETE FROM library; DELETE FROM videos;')
        for v in ('v1', 'v2', 'v3'):
            kit.video(self.conn, v, self.me)
        self.list = self.robin.post('/api/playlists', json={'name': 'Evenings'}).get_json()['id']; self.at_list = f'/api/playlists/{self.list}'

    def one(self, name):
        return self.id(name) if name in str(self.ids) else name

    def put(self, *names, who=None, added=None):
        r = (who or self.robin).post(f'{self.at_list}/videos', json={'video_ids': [self.one(n) for n in names]}); self.assertEqual((r.status_code, r.get_json().get('added')), (200, len(names) if added is None else added))

    def page(self, more=''):
        return self.robin.get(f'/api/feed?list=playlist:{self.list}{more}').get_json()

    def inside(self, more=''):
        names = {i: n for n, i in self.ids.items()}; return [names.get(v['id'], v['id']).split(' - ')[-1].split(' (')[0] for v in self.page(more)['videos']]

    def many(self):
        return [p['video_count'] for p in self.robin.get('/api/playlists').get_json()]


class InListsTests(Lists):
    def test_among_the_videos(self):
        self.put('v1', 'night train', 'v2', 'Kelp'); self.assertEqual((self.inside(), self.page()['total'], self.many()), (['v1', 'The night train', 'v2', 'Kelp'], 4, [4]))
        self.put('v3', 'night train', 'walnut', added=2); self.assertEqual(self.inside(), ['v1', 'The night train', 'v2', 'Kelp', 'v3', 'A walnut moon'])

    def test_only_films(self):
        self.put('Kelp', 'Storm'); self.assertEqual((self.inside(), self.many()), (['Kelp', 'Storm'], [2]))

    def test_what_stands_on_a_card(self):
        self.at('Kelp', 900); self.at('walnut', seen.HOUR); self.put('Kelp', 'walnut', 'Bridge', 'halves cd2'); kelp, moon, bridge, half = self.page()['videos']; self.assertEqual(set(kelp), CARD_FIELDS | {'film'})
        self.assertEqual([(v['title'], v['channel_name'], v['time'], v['duration'], v['watched'], v['ghost'], v['later'], v['fresh']) for v in (kelp, moon)], [('Tidewatch: Kelp', 'Tidewatch', 900, seen.HOUR, False, False, False, False), ('A walnut moon', '', 0, seen.HOUR, True, False, False, False)])
        self.assertEqual({k: kelp['film'][k] for k in ('id', 'kind', 'name', 'season', 'episode', 'folder', 'title')}, {'id': self.id('Kelp'), 'kind': 'series', 'name': 'Tidewatch', 'season': 1, 'episode': 1, 'folder': 'series', 'title': 'Kelp'}); self.assertEqual(kelp['film']['of'], self.conn.execute("SELECT id FROM films WHERE name = 'Tidewatch'").fetchone()['id'])
        self.assertEqual((bridge['title'], bridge['film']['season'], half['title'], half['film']['episode']), ('Boat: 01 Bridge', None, 'Two halves', 2))

    def test_after_the_last_one_whatever_that_is(self):
        self.put('Kelp', 'Storm', 'walnut'); self.put('v1'); self.put('night train'); self.assertEqual(self.inside(), ['Kelp', 'Storm', 'A walnut moon', 'v1', 'The night train'])

    def test_seen_before_and_begun_again(self):
        self.at('Kelp', seen.HOUR); self.at('Kelp', 900); self.put('Kelp'); self.assertEqual([(v['time'], v['watched']) for v in self.page()['videos']], [(900, False)])

    def test_how_far_somebody_else_is_stays_out_of_it(self):
        self.at('Kelp', 900, who=self.sam); self.put('Kelp'); self.assertEqual([(v['time'], v['watched']) for v in self.page()['videos']], [(0, False)])

    def test_an_episode_without_a_name(self):
        self.put('Orbit'); self.assertEqual([v['title'] for v in self.page()['videos']], ['Orbit'])

    def test_page_after_page(self):
        self.put('v1', 'Kelp', 'v2', 'Storm', 'v3'); pages = [self.page(f'&per_page=2&page={n}') for n in (1, 2, 3, 4)]
        self.assertEqual([[v['title'] for v in p['videos']] for p in pages], [['Video v1', 'Tidewatch: Kelp'], ['Video v2', 'Tidewatch: Storm'], ['Video v3'], []]); self.assertEqual({(p['total'], p['pages']) for p in pages}, {(5, 3)})

    def test_another_order(self):
        self.put('v1', 'Kelp', 'v2'); r = self.robin.put(f'{self.at_list}/reorder', json={'order': [self.one(n) for n in ('Kelp', 'v2', 'v1')]}); self.assertEqual(r.status_code, 200); self.assertEqual(self.inside(), ['Kelp', 'v2', 'v1'])
        self.put('Storm', 'v3'); self.assertEqual(self.inside(), ['Kelp', 'v2', 'v1', 'Storm', 'v3'])

    def test_films_change_places(self):
        self.put('Kelp', 'Storm', 'walnut'); self.robin.put(f'{self.at_list}/reorder', json={'order': [self.one(n) for n in ('walnut', 'Kelp', 'Storm')]}); self.assertEqual(self.inside(), ['A walnut moon', 'Kelp', 'Storm'])

    def test_taking_it_out(self):
        self.put('v1', 'Kelp'); self.assertEqual(self.robin.delete(f"{self.at_list}/videos/{self.id('Kelp')}").status_code, 200); self.assertEqual((self.inside(), self.many()), (['v1'], [1]))

    def test_in_which_ones_it_is(self):
        self.put('Kelp'); other = self.robin.post('/api/playlists', json={'name': 'Mornings'}).get_json()['id']; at = lambda n: [p['id'] for p in self.robin.get(f'/api/playlists/for-video/{self.one(n)}').get_json()]  # noqa: E731
        self.assertEqual((at('Kelp'), at('Storm')), ([self.list], [])); playlists.put_in(self.conn, self.me, other, [self.id('Kelp')], films=True); self.assertEqual(at('Kelp'), [self.list, other])

    def test_looking_for_something_shows_videos(self):
        self.put('v1', 'Kelp', 'v2'); self.assertEqual(self.inside('&q=v2'), ['v2']); self.assertEqual(self.inside('&filter=Unwatched'), ['v1', 'v2'])

    def test_a_file_that_is_away(self):
        self.put('v1', 'Kelp', 'v2'); path = self.media / 'series/Tidewatch/Season 01/Tidewatch - S01E01 - Kelp.mkv'; path.rename(self.media / 'kept'); self.look(); self.assertEqual((self.inside(), self.many()), (['v1', 'v2'], [2]))
        (self.media / 'kept').rename(path); self.look(); self.assertEqual((self.inside(), self.many()), (['v1', 'Kelp', 'v2'], [3]))

    def test_one_whose_file_is_away_can_not_be_added(self):
        path = self.media / 'series/Tidewatch/Season 01/Tidewatch - S01E01 - Kelp.mkv'; path.rename(self.media / 'kept'); self.look(); self.put('Kelp', 'Storm', added=1); (self.media / 'kept').rename(path); self.look(); self.assertEqual(self.inside(), ['Storm'])

    def test_what_one_takes_along(self):
        self.put('v1', 'walnut', 'Kelp'); one, two = takeout.of(self.conn, self.me)['playlists'][0], takeout.of(self.conn, self.who['Noor'])['playlists']
        self.assertEqual(([v['id'] for v in one['videos']], one['films'], two), (['v1'], [{'title': 'A walnut moon', 'year': 2021}, {'title': 'Tidewatch: Kelp', 'year': None}], []))

    def test_what_is_not_there(self):
        self.put('f' + '0' * 20, 'nothing', added=0); self.assertEqual(self.inside(), [])


class WhoseTests(Lists):
    """Cinema is for admins, and for whom they let in."""
    def setUp(self):
        super().setUp(); self.addCleanup(self.role, 'admin')

    def role(self, name):
        with self.conn: self.conn.execute('UPDATE people SET role = ? WHERE id = ?', (name, self.me))

    def test_a_member_can_not_put_one_in(self):
        self.role('member'); self.put('v1', 'Kelp', added=1); self.assertEqual(self.inside(), ['v1'])

    def test_who_is_no_admin_any_more(self):
        self.put('v1', 'Kelp'); self.role('member'); self.assertEqual((self.inside(), self.page()['total'], self.many()), (['v1'], 1, [1])); self.role('admin'); self.assertEqual((self.inside(), self.many()), (['v1', 'Kelp'], [2]))

    def test_a_member_who_was_let_in(self):
        self.role('member'); people.change(self.conn, self.me, cinema=True); self.put('v1', 'Kelp'); self.assertEqual((self.inside(), self.many()), (['v1', 'Kelp'], [2])); people.change(self.conn, self.me, cinema=False); self.assertEqual((self.inside(), self.many()), (['v1'], [1]))

    def test_a_playlist_of_somebody_else(self):
        r = self.sam.post(f'{self.at_list}/videos', json={'video_ids': [self.id('Kelp')]}); self.assertEqual(r.status_code, 404); self.put('Kelp'); self.assertEqual(self.sam.get(f"/api/playlists/for-video/{self.id('Kelp')}").get_json(), [])
        self.sam.delete(f"{self.at_list}/videos/{self.id('Kelp')}"); self.sam.put(f'{self.at_list}/reorder', json={'order': [self.id('Kelp')]}); self.assertEqual(self.inside(), ['Kelp']); self.assertEqual(self.sam.get(f'/api/feed?list=playlist:{self.list}').get_json()['videos'], [])

    def test_when_nobody_signs_in(self):
        kit.alone(self.conn); guest, key = backend.app.test_client(), {'X-API-Key': 'testkey'}; mine = guest.post('/api/playlists', json={'name': 'Films'}, headers=key).get_json()['id']; self.assertEqual(guest.post(f'/api/playlists/{mine}/videos', json={'video_ids': [self.id('Kelp')]}, headers=key).get_json()['added'], 1)
        self.assertEqual([v['title'] for v in guest.get(f'/api/feed?list=playlist:{mine}').get_json()['videos']], ['Tidewatch: Kelp'])


class NewsTests(Lists):
    """The page asks again when something of it changed."""
    def sign(self):
        return feed.signatures(self.conn, self.me, {})

    def test_what_changes_it(self):
        self.put('Kelp', 'v1'); before = self.sign(); self.at('Storm', 900); self.assertEqual(self.sign(), before); self.at('Kelp', 900); now = self.sign(); self.assertEqual({t for t in now if now[t] != before[t]}, {'playlists'})
        for what in (lambda: self.put('Storm'), lambda: playlists.order(self.conn, self.me, self.list, [self.id('Storm'), self.id('Kelp')]), lambda: self.mark(True, 'Storm'), lambda: self.conn.execute("UPDATE films SET title = 'Tide' WHERE name = 'Tidewatch'"), lambda: playlists.take_out(self.conn, self.me, self.list, self.id('Kelp'))):
            before = self.sign(); what(); self.assertNotEqual(self.sign()['playlists'], before['playlists'])


if __name__ == '__main__':
    unittest.main()
