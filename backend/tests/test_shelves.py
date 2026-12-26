"""Channels that a grown-up makes for a child, and what is on its way to it."""
import io
import subprocess
import unittest
from unittest import mock

import cleaning
import downloads
import following
import kids
import kit
import library
import people
import playlists
import schema
import shelves
import wishes
from test_children import NEW, NOT_FOUND, Home

backend = kit.backend
PNG = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=40x30', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], capture_output=True).stdout


class Shelves(Home):
    def setUp(self):
        super().setUp(); kids.change(self.conn, self.finn, wraps=False)  # presents have tests of their own
        for name, does in (('_wake', lambda: None), ('fetch_video_stub', lambda vid, url=None: {'id': vid, 'title': 'From YouTube', 'duration': 200})):
            patch = mock.patch.object(backend, name, side_effect=does); patch.start(); self.addCleanup(patch.stop)
        self.r = self.browser('Robin')

    def make(self, name='Trains', by=None, child=None, **more):
        got = (by or self.r).post(f'/children/{child or self.finn}/own', {'name': name, 'drawing': 'trains', 'tint': 1, **more})
        self.assertEqual(got[0], 200, got)
        return got[1]['made']

    def own(self, child=None):
        return self.r.get(f'/children/{child or self.finn}')[1]['own']

    def put(self, own, *vids, **more):
        for vid in vids:
            got = self.r.post(f'/children/{self.finn}/videos', {'video': vid, 'own': own, **more}); self.assertEqual(got[0], 200, got)

    def inside(self, own):
        return {v['id']: v['state'] for v in self.r.get(f'/children/{self.finn}/own/{own}/videos')[1]['videos']}

    def hill(self):
        return self.tablet().get('/kids')[1]

    def arrives(self, vid=NEW, **facts):
        downloads.arrive(self.conn, {'id': vid, 'title': 'Snow', 'channel_id': 'UCz', 'channel_name': 'Rails', 'duration': 300, 'file_path': f'/downloads/Rails/{vid}.mp4', 'downloaded_at': schema.now(), **facts}); self.conn.commit()


class MakeTests(Shelves):
    def test_made_changed_and_gone(self):
        n = self.make(); self.assertEqual(self.own(), [{'id': n, 'name': 'Trains', 'drawing': 'trains', 'tint': 1, 'photo': 0, 'videos': 0}])
        self.assertEqual(self.r.put(f'/children/{self.finn}/own/{n}', {'name': '  Boats   and ships ', 'drawing': 'boats', 'tint': 5})[0], 200)
        self.assertEqual([(o['name'], o['drawing'], o['tint']) for o in self.own()], [('Boats and ships', 'boats', 5)])
        self.r.put(f'/children/{self.finn}/own/{n}', {'drawing': ''}); self.assertEqual([(o['name'], o['drawing'], o['tint']) for o in self.own()], [('Boats and ships', '', 5)])
        self.assertEqual(self.r.delete(f'/children/{self.finn}/own/{n}')[1]['own'], [])

    def test_what_is_no_channel(self):
        n = self.make()
        for wrong in ({'name': ''}, {'name': '   '}, {'name': 5}, {'name': 'x' * 41}, {'drawing': 'horses'}, {'tint': 8}, {'tint': True}, {'tint': '1'}, {'photo': 3}, {}):
            with self.subTest(wrong):
                self.assertEqual(self.r.put(f'/children/{self.finn}/own/{n}', wrong)[0], 400)
                if wrong:
                    self.assertEqual(self.r.post(f'/children/{self.finn}/own', {'name': 'x', **wrong})[0], 400)
        self.assertEqual([o['name'] for o in self.own()], ['Trains'])

    def test_two_children_with_the_same_name(self):
        kids.looked_after_by(self.conn, self.lou, {self.robin}); self.conn.commit()
        a, b = self.make(), self.make(child=self.lou); self.assertNotEqual(a, b)
        self.put(a, 'a1'); self.assertEqual([[o['videos'] for o in self.own(c)] for c in (self.finn, self.lou)], [[1], [0]])
        # One of another child does not exist here.
        self.assertEqual([self.r.put(f'/children/{self.finn}/own/{b}', {'name': 'x'}), self.r.get(f'/children/{self.finn}/own/{b}/videos'), self.r.delete(f'/children/{self.finn}/own/{b}'),
                          self.r.post(f'/children/{self.finn}/videos', {'video': 'a2', 'own': b}), self.r.put(f'/children/{self.finn}/own/{b}/videos/a1', {})], [NOT_FOUND] * 5)
        self.assertIsNone(library.line(self.conn, self.finn, 'a2'))  # nor was it sent on the way

    def test_only_who_looks_after_the_child(self):
        n, noor, kid = self.make(), self.browser('Noor'), self.tablet()
        for method, path, body in (('POST', '/own', {'name': 'x'}), ('PUT', f'/own/{n}', {'name': 'x'}), ('DELETE', f'/own/{n}', None), ('GET', f'/own/{n}/videos', None), ('PUT', f'/own/{n}/videos/a1', None), ('DELETE', f'/own/{n}/videos/a1', None),
                                   ('GET', f'/own/{n}/picture', None), ('DELETE', f'/own/{n}/picture', None)):
            self.assertEqual(noor.ask(method, f'/children/{self.finn}{path}', *([body] if body else [])), NOT_FOUND, path)
            self.assertEqual(kid.ask(method, f'/children/{self.finn}{path}', *([body] if body else []))[0], 403, path)
        self.assertEqual([o['name'] for o in self.own()], ['Trains'])


class PhotoTests(Shelves):
    def send(self, n, data=PNG, b=None):
        b = b or self.r
        return b.ask('PUT', f'/children/{self.finn}/own/{n}/picture', data={'file': (io.BytesIO(data), 'x.png')}) if data is not None else b.ask('PUT', f'/children/{self.finn}/own/{n}/picture', data={})

    def test_a_photo(self):
        n = self.make(); self.assertEqual(self.r.get(f'/children/{self.finn}/own/{n}/picture')[0], 404)
        self.assertEqual(self.send(n)[0], 200); first = self.own()[0]['photo']; self.assertGreater(first, 0)
        self.r.get(f'/children/{self.finn}/own/{n}/picture'); self.assertEqual((self.r.last.status_code, self.r.last.mimetype, self.r.last.data[:2]), (200, 'image/jpeg', b'\xff\xd8'))
        self.send(n); self.assertGreater(self.own()[0]['photo'], first)
        self.put(n, 'a1'); t = self.tablet(); made = t.get('/kids')[1]['channels'][0]; self.assertEqual(made['picture'], f"/api/kids/channels/own-{n}/picture?{self.own()[0]['photo']}")
        t.get(f'/kids/channels/own-{n}/picture'); self.assertEqual((t.last.status_code, t.last.data[:2]), (200, b'\xff\xd8'))
        self.assertEqual(self.r.delete(f'/children/{self.finn}/own/{n}/picture')[1]['own'][0]['photo'], 0); self.assertEqual(self.r.get(f'/children/{self.finn}/own/{n}/picture')[0], 404)

    def test_what_is_no_photo(self):
        n = self.make()
        self.assertEqual([self.send(n, wrong)[0] for wrong in (b'hello', b'', None, b'x' * (10 * 1024 * 1024 + 1))], [400, 400, 400, 413]); self.assertEqual(self.own()[0]['photo'], 0)

    def test_it_goes_with_the_channel_and_with_the_child(self):
        folder = backend.DATA_DIR / 'faces'; there = lambda: sorted(p.name for p in folder.glob('own-*'))  # noqa: E731
        a, b = self.make(), self.make('Boats'); self.send(a); self.send(b); self.assertEqual(there(), sorted([f'own-{a}.jpg', f'own-{b}.jpg']))
        self.r.delete(f'/children/{self.finn}/own/{a}'); self.assertEqual(there(), [f'own-{b}.jpg'])
        self.assertEqual(self.r.delete(f'/admin/people/{self.finn}')[0], 200); self.assertEqual(there(), [])

    def test_it_goes_when_the_child_becomes_a_member(self):
        self.send(self.make()); self.assertEqual(self.r.post(f'/admin/people/{self.finn}/member')[0], 200); self.assertEqual(list((backend.DATA_DIR / 'faces').glob('own-*')), [])


class VideosTests(Shelves):
    def test_a_new_one_is_sent_and_stands_in_it(self):
        n = self.make(); self.put(n, 'a1'); self.assertEqual((self.inside(n), [o['videos'] for o in self.own()]), ({'a1': 'active'}, [1]))
        there = self.hill(); self.assertEqual([(c['id'], c['name'], c['videos'], c['drawing'], c['tint']) for c in there['channels']], [(f'own-{n}', 'Trains', 1, 'trains', 1)])
        self.assertEqual([(v['id'], v['channel']) for v in there['videos']], [('a1', f'own-{n}')])
        self.assertEqual([v['id'] for v in self.tablet().get(f'/kids/videos?channel=own-{n}')[1]], ['a1'])

    def test_before_the_real_channels_and_beside_them(self):
        self.give(); n = self.make(); self.put(n, 'a2', 'b1')
        there = self.hill(); self.assertEqual([(c['id'], c['videos']) for c in there['channels']], [(f'own-{n}', 2), ('UCa', 3)])
        self.assertEqual({v['id']: v['channel'] for v in there['videos']}, {'a1': 'UCa', 'a2': 'UCa', 'a3': 'UCa', 'b1': f'own-{n}'})
        t = self.tablet(); self.assertEqual([sorted((v['id'], v['channel']) for v in t.get(f'/kids/videos?channel={c}')[1]) for c in (f'own-{n}', 'UCa')], [[('a2', f'own-{n}'), ('b1', f'own-{n}')], [('a1', 'UCa'), ('a2', 'UCa'), ('a3', 'UCa')]])

    def test_an_empty_one_is_not_shown(self):
        self.make(); self.assertEqual(self.hill()['channels'], [])

    def test_what_it_has_already_is_not_sent_again(self):
        self.give(); n = self.make(); self.put(n, 'a1'); self.assertEqual(library.line(self.conn, self.finn, 'a1')['sent_at'], '')

    def test_from_youtube_it_waits_in_the_channel(self):
        n = self.make(); self.put(n, NEW, title='Snow', duration=300)
        self.assertEqual((self.inside(n), self.own()[0]['videos'], self.hill()['channels']), ({NEW: 'wanted'}, 1, []))
        self.arrives(); self.assertEqual((self.inside(n), [v['id'] for v in self.tablet().get(f'/kids/videos?channel=own-{n}')[1]]), ({NEW: 'active'}, [NEW]))

    def test_for_18_and_over(self):
        n = self.make(); self.put(n, NEW, title='Snow', duration=300); self.arrives(adult=1); self.assertEqual((self.inside(n), self.hill()['channels']), ({NEW: 'waiting'}, []))

    def test_in_and_out(self):
        self.give(); a, b = self.make(), self.make('Night'); at = f'/children/{self.finn}/own'
        self.assertEqual([self.r.put(f'{at}/{n}/videos/a1', {})[0] for n in (a, b, a)], [200] * 3); self.assertEqual([self.inside(n) for n in (a, b)], [{'a1': 'active'}] * 2)
        self.assertEqual(self.r.delete(f'{at}/{a}/videos/a1')[0], 200); self.assertEqual([self.inside(n) for n in (a, b)], [{}, {'a1': 'active'}]); self.assertEqual(library.line(self.conn, self.finn, 'a1')['state'], 'active')
        self.assertEqual(self.r.put(f'{at}/{a}/videos/b1', {}), NOT_FOUND)  # the child does not have that one

    def test_the_list_of_single_ones_says_where_they_are(self):
        self.give(); a, b = self.make(), self.make('Night'); self.put(a, 'b1'); self.put(b, 'b1', 'a1')
        self.assertEqual({v['id']: v['own'] for v in self.r.get(f'/children/{self.finn}/videos')[1]['videos']}, {'b1': [a, b], 'a1': [b]})

    def test_taken_back_it_is_nowhere(self):
        n = self.make(); self.put(n, 'a1'); self.put(n, NEW, title='Snow', duration=300)
        self.assertEqual([self.r.delete(f'/children/{self.finn}/videos/{vid}')[0] for vid in ('a1', NEW)], [200, 200]); self.assertEqual((self.inside(n), self.own()[0]['videos']), ({}, 0))
        self.r.post(f'/children/{self.finn}/videos', {'video': 'a1'}); self.assertEqual(self.inside(n), {})

    def test_the_real_channel_is_taken_away(self):
        """What was put in one of its own stays, also what is still on its way."""
        self.give(); n = self.make(); self.put(n, 'a1'); downloads.want(self.conn, self.finn, {'id': 'coming', 'title': 'x'}, 'UCa'); shelves.put(self.conn, self.finn, n, 'coming'); self.conn.commit()
        self.assertEqual(self.r.delete(f'/children/{self.finn}/channels/UCa')[0], 200); self.assertEqual((self.inside(n), [d['video_id'] for d in downloads.rows(self.conn)]), ({'a1': 'active', 'coming': 'wanted'}, ['coming']))
        there = self.hill(); self.assertEqual(([c['id'] for c in there['channels']], [(v['id'], v['channel']) for v in there['videos']]), ([f'own-{n}'], [('a1', f'own-{n}')]))
        self.arrives('coming'); self.assertEqual(self.inside(n), {'a1': 'active', 'coming': 'active'})

    def test_not_picked_any_more_it_is_out_of_both(self):
        self.give(); n = self.make(); self.put(n, 'a1', 'a2'); self.r.put(f'/children/{self.finn}/channels/UCa', {'how': 'first', 'videos': ['a2', 'a3']}); self.assertEqual(self.inside(n), {'a2': 'active'})
        self.r.put(f'/children/{self.finn}/channels/UCa', {'how': 'first', 'videos': ['a1', 'a2', 'a3']}); self.assertEqual(self.inside(n), {'a2': 'active'})

    def test_without_the_channel_the_child_keeps_them(self):
        n = self.make(); self.put(n, 'a1'); self.put(n, NEW, title='Snow', duration=300); self.r.delete(f'/children/{self.finn}/own/{n}'); self.arrives()
        there = self.hill(); self.assertEqual((there['channels'], sorted(v['id'] for v in there['videos'])), ([], sorted(['a1', NEW])))
        self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM shelf_videos').fetchone()[0], 0)

    def test_the_tablet_hears_of_it(self):
        self.give(); t = self.tablet(); signs = [t.get('/kids')[1]['sign']]
        def sign(): signs.append(t.get('/kids/now')[1]['sign'])
        n = self.make(); self.put(n, 'a1'); sign(); self.r.put(f'/children/{self.finn}/own/{n}', {'name': 'Rails'}); sign(); self.r.delete(f'/children/{self.finn}/own/{n}/videos/a1'); sign()
        self.assertEqual(len(set(signs)), 4)

    def test_a_question_is_answered_too(self):
        i = wishes.ask_subject(self.conn, self.finn, 'trains'); self.conn.commit(); self.give(); n = self.make()
        self.put(n, 'a1', wish=i); self.assertEqual([w['answer'] for w in wishes.answered(self.conn, self.robin)], ['sent'])


class KeepsTests(Shelves):
    def test_cleaning_leaves_it_alone(self):
        self.give(); n = self.make(); self.put(n, 'a1')
        following.change(self.conn, self.finn, 'UCa', {'keep_last_n': 1, 'auto_delete_days': 1})
        self.conn.execute('UPDATE library SET added = ? WHERE person = ?', (kit.ago(days=9), self.finn))
        for vid in ('a1', 'a2'):
            self.conn.execute('INSERT INTO watch_progress (person, video_id, time, updated_at) VALUES (?,?,99999,?)', (self.finn, vid, kit.ago(days=9)))
        picked = lambda: (cleaning.old(self.conn, self.finn, {}), sum(cleaning.over_limit(self.conn, self.finn, lambda p: 1).values(), []), cleaning.watched(self.conn, self.finn, {'smart_retention_days': 1}))  # noqa: E731
        self.assertEqual([('a1' in found, 'a2' in found) for found in picked()[::2]], [(False, True)] * 2); self.assertNotIn('a1', picked()[1])
        shelves.take_out(self.conn, self.finn, n, 'a1'); self.assertEqual(['a1' in found for found in picked()[::2]], [True, True])

    def test_a_child_that_grows_up_has_playlists(self):
        n = self.make(); self.make('Empty'); self.put(n, 'a1', 'b1'); self.put(n, NEW, title='Snow', duration=300)
        kids.grown(self.conn, self.finn); self.assertEqual([(p['name'], p['video_count']) for p in playlists.all_of(self.conn, self.finn)], [('Trains', 2)])
        self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM shelves').fetchone()[0], 0)


class ComingTests(Shelves):
    """What is on its way: for who looks after the child, and for the child."""

    def coming(self, b=None):
        return (b or self.r).get('/changes')[1]['coming']

    def runs(self, vid=NEW, progress=40):
        entry = {**backend._download_entry(next(r for r in downloads.rows(self.conn) if r['video_id'] == vid), 'downloading'), 'progress': progress}
        self.conn.execute("UPDATE downloads SET state = 'downloading' WHERE video_id = ?", (vid,)); self.conn.commit()
        patch = mock.patch.dict(backend.active_downloads, {vid: entry}); patch.start(); self.addCleanup(patch.stop)

    def send(self, vid=NEW, **more):
        self.assertEqual(self.r.post(f'/children/{self.finn}/videos', {'video': vid, 'title': 'Snow', 'duration': 300, **more})[0], 200)

    def test_nothing(self):
        self.assertEqual((self.coming(), self.hill()['coming'], self.tablet().get('/kids/now')[1]['coming']), ([], None, None))

    def test_it_waits_and_then_it_runs(self):
        self.send(); self.assertEqual([{k: c[k] for k in ('child', 'id', 'title', 'progress', 'status', 'why')} for c in self.coming()], [{'child': self.finn, 'id': NEW, 'title': 'Snow', 'progress': 0, 'status': 'queued', 'why': ''}])
        self.assertEqual(self.hill()['coming'], {'videos': 1, 'progress': 0, 'from': ['Robin']})
        self.runs(); self.assertEqual([(c['id'], c['progress'], c['status']) for c in self.coming()], [(NEW, 40, 'downloading')]); self.assertEqual(self.tablet().get('/kids/now')[1]['coming'], {'videos': 1, 'progress': 40, 'from': ['Robin']})

    def test_one_that_just_started_moves_too(self):
        """A device of the child asks more often from then on."""
        self.send(); self.runs(progress=0); self.assertEqual(self.hill()['coming']['progress'], 1); self.assertEqual(self.coming()[0]['progress'], 0)
        for vid in ('zzzzzzzzzz1', 'zzzzzzzzzz2', 'zzzzzzzzzz3'):
            self.send(vid)
        self.assertEqual(self.hill()['coming']['progress'], 1)

    def test_why_it_waits(self):
        self.send(); downloads.put_off(self.conn, NEW, 'Connection reset', seconds=3600); self.conn.commit()
        got = self.coming()[0]; self.assertEqual((got['status'], got['error'], got['tries']), ('waiting', 'Connection reset', 1)); self.assertRegex(got['why'], r'^Retry at \d\d:\d\d$')
        self.r.put('/admin/settings', {'downloads_paused': True}); people.save_server(self.conn, {'downloads_paused': True}); self.conn.commit(); self.assertEqual(self.coming()[0]['why'], 'Downloads paused')
        self.assertEqual(self.hill()['coming']['videos'], 1)

    def test_when_it_is_there_it_is_not_coming(self):
        self.send(); before = self.tablet().get('/kids/now')[1]['sign']; self.arrives(); self.assertEqual((self.coming(), self.hill()['coming']), ([], None)); self.assertNotEqual(self.tablet().get('/kids/now')[1]['sign'], before)

    def test_what_a_channel_brings_is_for_the_grown_up_only(self):
        """A new video of a channel nobody asked for; it may also wait until somebody looked at it."""
        self.give(); downloads.want(self.conn, self.finn, {'id': 'fromchannel', 'title': 'x'}, 'UCa'); self.conn.commit()
        self.assertEqual(([c['id'] for c in self.coming()], self.hill()['coming']), (['fromchannel'], None))

    def test_only_of_the_own_children(self):
        self.send(); self.assertEqual([self.coming(self.browser(name)) for name in ('Noor', 'Sam')], [[], []])

    def test_the_child_hears_no_title(self):
        self.send(); self.assertNotIn('Snow', str(self.hill()))

    def test_each_of_several(self):
        self.send(); self.send('zzzzzzzzzzz'); self.runs(progress=50); self.assertEqual(self.hill()['coming'], {'videos': 2, 'progress': 25, 'from': ['Robin']}); self.assertEqual([c['id'] for c in self.coming()], [NEW, 'zzzzzzzzzzz'])


class SearchTests(Shelves):
    """The titles of one channel, also what is not in the list of the newest."""

    def setUp(self):
        super().setUp(); self.asked, self.found = [], [{'id': 'a1', 'title': 'Night train'}]
        def ask(url, words, most):
            self.asked.append((url, words, most)); return self.found
        patch = mock.patch.object(backend, 'search_channel', side_effect=ask); patch.start(); self.addCleanup(patch.stop)

    def browse(self, q, cid='UCb', **more): return self.r.get(f'/channels/{cid}/browse', query_string={'q': q, **more})

    def test_what_youtube_finds_in_it(self):
        self.found = [{'id': vid, 'title': vid} for vid in ('b1', 'elsewhere')]
        code, got = self.browse('  night   train ', max=60); self.assertEqual((code, [(v['id'], v['status']) for v in got]), (200, [('b1', 'downloaded'), ('elsewhere', 'available')]))
        self.assertEqual([a[1:] for a in self.asked], [('night train', 60)])

    def test_no_answer(self):
        self.found = None; self.assertEqual(self.browse('train'), (502, {'error': 'YouTube does not answer. Try again in a moment.'}))

    def test_only_spaces_is_no_search(self):
        with mock.patch.object(backend, 'fetch_channel_videos', return_value=([{'id': 'b1', 'title': 'x'}], '')):
            self.assertEqual([v['id'] for v in self.browse('   ')[1]], ['b1'])
        self.assertEqual(self.asked, [])

    def test_among_single_ones(self):
        """These are here, so nobody is asked."""
        following.singles(self.conn, self.robin)
        for vid, title in (('one', 'Näht trains'), ('two', 'Boats')):
            kit.video(self.conn, vid, self.robin, channel_id='uncategorized', title=title)
        self.conn.commit(); self.assertEqual(([v['id'] for v in self.browse('TRAIN naht', 'uncategorized')[1]], self.asked), (['one'], []))


class AskYouTubeTests(unittest.TestCase):
    def setUp(self): kit.empty_library(self)

    def ask(self, info=None, error=None):
        self.url = None
        class Reader:
            def __init__(s, opts): self.opts = opts
            def __enter__(s): return s
            def __exit__(s, *_): return False
            def extract_info(s, url, download):
                self.url = url
                if error: raise error
                return info
        with mock.patch.object(backend.yt_dlp, 'YoutubeDL', Reader), mock.patch.object(backend, '_rate_limit'):
            return backend.search_channel('https://www.youtube.com/@rails/', 'trains & boats?', 60)

    def test_only_videos(self):
        got = self.ask({'entries': [{'id': 'abcdefghijk', 'title': 'Trains', 'duration': 60, 'thumbnails': [{'url': 'https://i.ytimg.com/x.jpg'}]}, None, {'id': 'PL' + 'x' * 32, 'title': 'A playlist'}, {'id': 'livelivelil', 'title': 'Now', 'live_status': 'is_live'},
                                     {'id': 'soonsoonsoo', 'title': 'Soon', 'live_status': 'is_upcoming'}, {'id': 'waswaswaswa', 'title': 'Was live', 'live_status': 'was_live'}]})
        self.assertEqual(([v['id'] for v in got], got[0]['duration'], got[0]['thumbnail']), (['abcdefghijk', 'waswaswaswa'], 60, 'https://i.ytimg.com/x.jpg'))
        self.assertEqual((self.url, self.opts['playlist_items'], self.opts['extract_flat']), ('https://www.youtube.com/@rails/search?query=trains+%26+boats%3F', '1-60', True))

    def test_nothing_and_no_answer(self):
        self.assertEqual((self.ask({'entries': []}), self.ask(None), self.ask(error=OSError('no way there'))), ([], None, None))


class AloneTests(unittest.TestCase):
    def test_nobody_signs_in(self):
        kit.empty_library(self); self.assertNotIn('coming', backend.app.test_client().get('/api/changes', headers=kit.KEY).get_json())
