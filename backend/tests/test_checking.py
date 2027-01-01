"""One download for everybody who wants a video, each with their own limits, rules and messages."""
import io
import re
import unittest
from unittest import mock

import checking
import downloads
import following
import kit
import library
import people
import rules

backend = kit.backend
REAL_FETCH, REAL_GET_TO_KNOW = backend.fetch_channel_videos, kit.REAL_GET_TO_KNOW
ME = 1
GB = 1024 ** 3


class LimitTests(unittest.TestCase):
    def test_refusal(self):
        channel = lambda limit=None: {'id': 'UCa', 'max_video_duration': limit}  # noqa: E731
        single = {'id': 'uncategorized', 'max_video_duration': None}
        for seconds, wish, settings, why in (
                (3600, channel(), {}, ''), (3601, channel(), {}, 'longer than 60 min (60 min)'), (4500, channel(), {}, 'longer than 60 min (75 min)'),
                (4500, channel(0), {}, ''), (4500, channel(), {'max_video_duration': 0}, ''), (4500, channel(90), {'max_video_duration': 30}, ''),
                (1900, channel(30), {}, 'longer than 30 min (31 min)'), (4500, single, {}, 'longer than 60 min (75 min)'),
                (59, channel(), {}, 'a Short'), (60, channel(), {}, ''), (59, channel(), {'skip_shorts': False}, ''), (59, single, {}, ''),
                (59, {**channel(), 'skip_shorts': True}, {'skip_shorts': False}, 'a Short'), (59, {**channel(), 'skip_shorts': False}, {'skip_shorts': True}, 'a Short'),
                (0, channel(), {}, ''), (None, channel(), {}, '')):
            with self.subTest(seconds=seconds, wish=wish, settings=settings):
                self.assertEqual(checking.refusal({'duration': seconds}, wish, settings), why)
        self.assertEqual(checking.refusal({}, channel(), {}), '')
        # Somebody who ticks a Short wants it, but not a video that is too long.
        self.assertEqual([checking.refusal({'duration': s}, {**channel(), 'skip_shorts': True}, {}, by_hand=True) for s in (59, 3601)], ['', 'longer than 60 min (60 min)'])

    def test_best_quality(self):
        for picks, highest, best in (
                ([('720', '')], '', '720'), ([('720', ''), ('1080', '')], '', '1080'), ([('720', ''), ('1080', '720')], '', '720'),
                ([('480', ''), ('best', '720')], '', '720'), ([('best', '')], '1440', '1440'), ([('best', ''), ('480', '')], '', 'best'),
                ([('1080', '')], '1440', '1080'), ([('360', '1080')], '720', '360'), ([('best', '2160')], '1080', '1080')):
            with self.subTest(picks=picks, highest=highest):
                self.assertEqual(checking.best_quality(picks, highest), best)


V = [f'v{n}' for n in range(1, 6)]  # what a channel has, the newest first
ALL, ALL10, LATEST, LATEST1 = ('all', 0), ('all', 10), ('latest', 0), ('latest', 1)
CHOICES = [  # name, (mode, not older than), hours to look back, has videos, known already, what a look says; then: takes, never, from now on the latest, looked at
    ('all', ALL, 72, False, '', {}, 'v1 v2 v3 v4 v5', '', False, ''),
    ('all, some are known', ALL, 72, True, 'v1 v3', {}, 'v2 v4 v5', '', False, ''),
    ('all, nothing new', ALL, 72, True, 'v1 v2 v3 v4 v5', {}, '', '', False, ''),
    ('not older than', ALL10, 72, False, '', {'v1': 1, 'v2': 5, 'v3': 10, 'v4': 12, 'v5': 40}, 'v1 v2 v3', '', True, 'v1 v2 v3 v4 v5'),
    ('not older than, nothing new, has videos', ALL10, 72, True, 'v1 v2 v3 v4 v5', {}, '', '', True, ''),
    ('not older than, nothing new, has none', ALL10, 72, False, 'v1 v2 v3 v4 v5', {}, '', '', False, ''),
    ('not older than, a look fails', ALL10, 72, False, 'v3 v4 v5', {'v1': 'HTTP Error 429', 'v2': 5}, 'v2', '', False, 'v1 v2'),
    ('not older than, one for members', ALL10, 72, False, 'v3 v4 v5', {'v1': 'never: members-only', 'v2': 5}, 'v2', 'v1', True, 'v1 v2'),
    ('not older than, one without a date', ALL10, 72, False, 'v3 v4 v5', {'v1': None, 'v2': 5}, 'v2', '', True, 'v1 v2'),
    ('the latest', LATEST, 72, False, '', {'v1': 0.5, 'v2': 1}, 'v1', '', False, 'v1'),
    ('the latest is too old', LATEST, 72, False, '', {'v1': 4, 'v2': 1}, '', '', False, 'v1'),
    ('the latest is known, the next is not', LATEST, 72, True, 'v1', {'v2': 2}, 'v2', '', False, 'v2'),
    ('the latest, a look fails', LATEST, 72, False, '', {'v1': 'HTTP Error 429', 'v2': 1}, 'v2', '', False, 'v1 v2'),
    ('the latest, three looks fail', LATEST, 72, False, '', dict.fromkeys(V, 'HTTP Error 429'), '', '', False, 'v1 v2 v3'),
    ('the latest, behind three for members', LATEST, 72, False, '', {**dict.fromkeys(V[:3], 'never: members-only'), 'v4': 1}, 'v4', 'v1 v2 v3', False, 'v1 v2 v3 v4'),
    ('the latest, with a shorter limit of its own', LATEST1, 72, False, '', {'v1': 2}, '', '', False, 'v1'),
    ('the latest, without looking back', LATEST, 0, False, '', {}, 'v1', '', False, ''),
    ('the latest, without looking back, is known', LATEST, 0, True, 'v1', {}, '', '', False, ''),
    ('the latest, without looking back, too old', LATEST1, 0, False, '', {'v1': 2}, '', '', False, 'v1'),
]


class ChooseTests(unittest.TestCase):
    def test_choose(self):
        for name, (mode, days), hours, has, known, says, takes, never, latest, looks in CHOICES:
            with self.subTest(name):
                looked = []

                def look(stub, most):
                    looked.append(stub['id'])
                    age = says[stub['id']]
                    if isinstance(age, str): return checking.Looked(stub, False, -1, age)
                    return checking.Looked({**stub, 'seen': True}, age is not None and age <= most, -1 if age is None else age, '')
                choice = checking.choose({'download_mode': mode, 'max_days_old': days}, [{'id': v} for v in V], set(known.split()), {'latest_recover_hours': hours}, has,
                                         look, lambda stubs, most: [look(s, most) for s in stubs])
                self.assertEqual((' '.join(s['id'] for s in choice.take), ' '.join(s['id'] for s, _ in choice.never), choice.done, ' '.join(looked)), (takes, never, latest, looks))
                self.assertEqual({why for _, why in choice.never}, {'members-only'} if never else set())
                self.assertTrue(all('seen' in s for s in choice.take) or not looks)  # with what the look told

    def test_the_same_video_twice_in_a_list(self):
        choice = checking.choose({'download_mode': 'all', 'max_days_old': 0}, [{'id': 'v1'}, {'id': 'v1'}], set(), {}, False, None, None)
        self.assertEqual(len(choice.take), 1)

    def test_how_many(self):
        for (mode, days), hours, has, count, most in ((ALL, 72, True, 100, 100), (ALL, 72, True, 30, 30), (ALL10, 72, False, 100, 100), (ALL10, 72, True, 100, 1), (LATEST, 72, True, 100, 10),
                                                      (LATEST, 72, False, 7, 7), (LATEST, 72, False, 1, 5), (LATEST, 0, True, 100, 1), (LATEST1, 0, False, 100, 1)):
            with self.subTest(mode=mode, days=days, hours=hours, has=has, count=count):
                self.assertEqual(checking.how_many({'download_mode': mode, 'max_days_old': days}, {'latest_recover_hours': hours, 'check_fetch_count': count}, has), most)


class Two(unittest.TestCase):
    """Noor and I follow the same channel."""

    def setUp(self):
        self.conn = kit.empty_library(self)
        self.noor = people.add(self.conn, 'Noor')
        for person in (ME, self.noor):
            following.follow(self.conn, person, {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/@a', 'download_mode': 'all'})
            following.singles(self.conn, person)
        self.addCleanup(backend.active_downloads.clear); self.addCleanup(backend.cancelled_downloads.clear)
        self.client = backend.app.test_client()

    def ask(self, method, path, **kw):
        return self.client.open('/api' + path, method=method, headers=kit.KEY, **kw)

    def want(self, person, *vids, cid='UCa', priority=0, duration=300):
        for v in vids:
            downloads.want(self.conn, person, {'id': v, 'title': f'Video {v}', 'duration': duration, 'thumbnail': '', 'url': f'https://youtu.be/{v}'}, cid, priority)

    def both(self, *vids, **more):
        self.want(ME, *vids, **more); self.want(self.noor, *vids, **more)

    def wish(self, person, **updates):
        following.change(self.conn, person, 'UCa', updates)

    def own(self, person, **settings):
        people.save_settings(self.conn, person, {**people.settings(self.conn, person), **settings})

    def of(self, person, **columns):
        for name, value in columns.items(): self.conn.execute(f'UPDATE people SET {name} = ? WHERE id = ?', (value, person))
        self.conn.commit()

    def work(self):
        """Downloads until nothing is due."""
        for job in iter(backend._next_download, None): backend._download(job)

    def states(self, vid):
        return kit.state(vid, ME), kit.state(vid, self.noor)

    def why(self, vid):
        return [(kit.line(vid, p) or {}).get('reason') for p in (ME, self.noor)]

    def log(self):
        return [r[0] for r in self.conn.execute("SELECT message FROM activity_log WHERE category = 'download' ORDER BY id")]


class OneDownloadTests(Two):
    def test_one_person_refuses_the_other_gets_it(self):
        made = kit.youtube(self, {'hidden': {'duration': 4500}})
        self.wish(self.noor, max_video_duration=0)
        self.both('long', duration=4500); self.both('hidden', duration=0)
        self.work()
        self.assertEqual([v for v, _ in made], ['long', 'hidden'])
        for vid, reason in (('long', 'longer than 60 min (75 min)'), ('hidden', 'longer than 60 min (75 min)')):
            self.assertEqual((vid, self.states(vid), self.why(vid)), (vid, ('skipped', 'active'), [reason, '']))
        self.assertEqual((downloads.rows(self.conn), backend.active_downloads), ([], {}))
        self.assertFalse([m for m in self.log() if 'Skipped' in m])  # it was not skipped, somebody has it

    def test_nobody_left(self):
        made = kit.youtube(self, {'hidden': {'duration': 4500}, 'short': {'duration': 45}})
        self.wish(self.noor, max_video_duration=30)
        self.both('long', duration=4500); self.both('hidden', 'short', duration=0)
        self.work()
        self.assertEqual((made, downloads.rows(self.conn), list(backend.DOWNLOADS_DIR.rglob('*.*'))), ([], [], []))
        both = ['longer than 60 min (75 min)', 'longer than 30 min (75 min)']
        self.assertEqual([self.why(v) for v in ('long', 'hidden', 'short')], [both, both, ['a Short'] * 2])
        self.assertEqual([m for m in self.log() if 'Starting' not in m],
                         ["Skipped 'Video long': longer than 60 min", "Skipped 'Video long': longer than 30 min", "Skipped 'Video hidden': longer than 60 min",
                          "Skipped 'Video hidden': longer than 30 min", "Skipped 'Video short': a Short"])
        self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM skipped_ids').fetchone()[0], 0)

    def test_members_only_is_for_nobody(self):
        made = kit.youtube(self, {'paid': {'availability': 'subscriber_only'}, 'premium': {'availability': 'premium_only'}})
        self.both('paid', 'premium'); self.work()
        self.assertEqual((made, downloads.rows(self.conn), self.states('paid'), self.states('premium')), ([], [], (None, None), (None, None)))
        self.assertEqual([tuple(r) for r in self.conn.execute('SELECT video_id, reason, channel_id FROM skipped_ids ORDER BY video_id')],
                         [('paid', 'members-only video', 'UCa'), ('premium', 'members-only video', 'UCa')])
        self.assertIn("Skipped 'Video paid': members-only video", self.log())

    def test_the_best_quality_of_those_who_are_left(self):
        made = kit.youtube(self)
        self.wish(ME, quality='1080', max_video_duration=10); self.own(self.noor, quality='480')
        self.both('both'); self.both('hers', duration=900); self.work()
        self.of(ME, quality='720'); self.both('mylimit'); self.work()
        self.of(ME, quality=''); people.save_settings(self.conn, ME, {'highest_quality': '360'}); self.both('ourlimit'); self.work()
        self.assertEqual(made, [('both', 'res:1080'), ('hers', 'res:480'), ('mylimit', 'res:720'), ('ourlimit', 'res:360')])

    def test_everybody_gets_their_own_rules_and_message(self):
        kit.youtube(self)
        rules.make_rule(self.conn, ME, name='Trains', pattern='a', tag_id=rules.make_tag(self.conn, ME, 'Mine', '#00bcd4'))
        rules.make_rule(self.conn, self.noor, name='Not a', pattern='video a', action='reject')
        for person, name in ((ME, 'me'), (self.noor, 'noor')):
            self.wish(person, notify=True); self.own(person, ntfy_topic=name)
        self.own(ME, webhook_url='https://hook.invalid/all', ntfy_server='https://ntfy.invalid')
        sent = []

        class AtOnce:
            def __init__(self, target, args=(), daemon=None): self.start = lambda: target(*args)
        with mock.patch.object(backend.threading, 'Thread', AtOnce), mock.patch('urllib.request.OpenerDirector.open', side_effect=lambda req, *a, **kw: sent.append(req.full_url) or mock.Mock()):
            self.both('a'); self.want(self.noor, 'b'); self.work()
            self.assertEqual(sorted(sent), ['https://hook.invalid/all', 'https://ntfy.invalid/me', 'https://ntfy.invalid/noor', 'https://ntfy.invalid/noor'])
            self.wish(ME, notify=False); sent.clear(); self.both('c'); self.work()
            self.assertEqual(sent, ['https://ntfy.invalid/noor'])
        self.assertEqual((self.states('a'), self.states('b')), (('active', 'rejected'), (None, 'active')))
        self.assertEqual([tuple(r) for r in self.conn.execute('SELECT t.person, x.video_id FROM video_tags x JOIN tags t ON t.id = x.tag_id')], [(ME, 'a')])

    def test_joining_while_it_downloads(self):
        made = kit.youtube(self, {'long': {'duration': 4500}}, during=lambda vid: self.want(self.noor, vid, duration=0))
        self.wish(ME, max_video_duration=0)
        self.want(ME, 'a', 'long', duration=0); self.work()
        self.assertEqual([v for v, _ in made], ['a', 'long'])
        self.assertEqual((self.states('a'), self.states('long'), self.why('long')), (('active', 'active'), ('active', 'skipped'), ['', 'longer than 60 min (75 min)']))

    def test_one_who_was_judged_is_not_judged_again(self):
        """A limit that changes while it downloads is for the next ones."""
        kit.youtube(self, during=lambda vid: self.wish(ME, max_video_duration=1))
        self.want(ME, 'a'); self.work()
        self.assertEqual(kit.state('a'), 'active')

    def test_only_someone_who_may_not_have_it_is_left(self):
        def during(vid): self.want(self.noor, vid, duration=0); self.assertEqual(self.ask('POST', f'/downloads/{vid}/cancel').status_code, 200)
        kit.youtube(self, {'long': {'duration': 4500}}, during)
        self.wish(ME, max_video_duration=0); self.want(ME, 'long', duration=0); self.work()
        self.assertEqual((self.states('long'), list(backend.DOWNLOADS_DIR.rglob('*.mp4')), library.facts(self.conn, 'long')), ((None, 'skipped'), [], None))

    def test_one_cancels_the_other_still_gets_it(self):
        made = kit.youtube(self, during=lambda vid: self.ask('POST', f'/downloads/{vid}/cancel'))
        self.both('a'); self.work()
        self.assertEqual(([v for v, _ in made], self.states('a')), (['a'], (None, 'active')))

    def test_a_link_and_a_channel(self):
        """What someone else asked for by its link stands in the folder of its channel."""
        kit.youtube(self)
        self.want(ME, 'a', cid='uncategorized', priority=10); self.want(self.noor, 'a'); self.work()
        facts = library.facts(self.conn, 'a')
        self.assertEqual((facts['file_path'], facts['channel_id'], kit.line('a')['channel'], kit.line('a', self.noor)['channel']),
                         ('Channel A/2026-12/Video a [a].mp4', 'UCa', 'uncategorized', 'UCa'))

    def test_who_has_no_channel_for_it_any_more(self):
        made = kit.youtube(self)
        self.both('a', priority=10); self.conn.execute("UPDATE library SET channel = 'UCgone' WHERE person = 1"); self.conn.commit()
        self.work()
        self.assertEqual(([v for v, _ in made], self.states('a')), (['a'], (None, 'active')))


class TurnTests(Two):
    def order(self, **how):
        return [job['video_id'] for job in iter(lambda: downloads.take(self.conn, **how), None)]

    def test_turns(self):
        self.want(ME, *[f'm{n:02d}' for n in range(30)]); self.want(self.noor, 'n0', 'n1')
        self.assertEqual(self.order(), ['m00', 'n0', 'm01', 'n1'] + [f'm{n:02d}' for n in range(2, 30)])

    def test_without_turns_the_oldest(self):
        self.want(ME, 'm0', 'm1', 'm2'); self.want(self.noor, 'n0')
        self.assertEqual(self.order(turns=False), ['m0', 'm1', 'm2', 'n0'])
        people.save_settings(self.conn, ME, {'take_turns': False, 'min_free_gb': 0})
        self.want(ME, 'm3', 'm4'); self.want(self.noor, 'n1')
        for vid in ('m3', 'm4', 'n1'): self.assertEqual(backend._next_download()['video_id'], vid)

    def test_by_hand_goes_before_a_turn(self):
        self.want(ME, 'm0', 'm1'); self.want(self.noor, 'n0', 'n1'); self.want(ME, 'mine', priority=10)
        self.assertEqual(self.order(), ['mine', 'n0', 'm0', 'n1', 'm1'])

    def test_a_shared_one_takes_one_turn(self):
        self.of(ME, last_turn=kit.ago(hours=1)); self.of(self.noor, last_turn=kit.ago(hours=2))
        self.want(ME, 'm0', 'm1'); self.both('ours'); self.want(self.noor, 'n0')
        self.assertEqual(self.order(), ['ours', 'm0', 'n0', 'm1'])  # hers, so mine is next

    def test_whose_channel_is_paused_has_no_turn(self):
        self.wish(self.noor, enabled=False); self.of(ME, last_turn=kit.ago(hours=1))
        self.want(ME, 'm0'); self.both('ours')
        self.assertEqual(self.order(), ['m0', 'ours'])
        self.assertEqual(self.conn.execute('SELECT last_turn FROM people WHERE id = ?', (self.noor,)).fetchone()[0], '')

    def test_a_full_person_waits_unless_shared(self):
        kit.video(self.conn, 'big', size=2 * GB); self.of(ME, space_gb=1.5)
        self.want(ME, 'm0'); self.want(ME, 'byhand', priority=10); self.both('ours'); self.want(self.noor, 'n0')
        self.assertEqual(library.full(self.conn), {ME})
        reasons = {r['video_id']: r['waiting_reason'] for r in self.ask('GET', '/downloads/queue').get_json()['queue']}
        self.assertEqual(reasons, {'m0': 'Your space is full', 'byhand': 'Your space is full'})
        self.assertEqual(self.order(), ['ours', 'n0'])
        kit.video(self.conn, 'big', self.noor)  # shared, so it takes half of the space of each
        self.assertEqual((library.full(self.conn), self.order()), (set(), ['byhand', 'm0']))

    def test_no_most_space_is_no_limit(self):
        kit.video(self.conn, 'big', size=2 * GB)
        self.assertEqual(library.full(self.conn), set())
        self.of(ME, space_gb=2); self.assertEqual(library.full(self.conn), {ME})  # exactly full is full


class CheckTests(Two):
    """The channel has twelve videos, one a day, the newest first."""

    def setUp(self):
        super().setUp()
        self.kim = people.add(self.conn, 'Kim')
        self.ids = [f'day{n:02d}' for n in range(12)]
        self.asked, self.looked, self.says = [], [], {}
        for name, value in (('fetch_channel_videos', self.channel), ('_rate_limit', lambda *_: None), ('_retry', lambda fn, **_: fn())): self.patch(backend, name, value)
        self.patch(backend.time, 'sleep', lambda _: None); self.patch(backend, '_wake', lambda: None)
        self.told = mock.Mock(); self.patch(backend.messages, 'new_video', self.told)
        self.patch(backend.yt_dlp, 'YoutubeDL', mock.MagicMock()); backend.yt_dlp.YoutubeDL.return_value.__enter__.return_value.extract_info = self.look
        backend._age_cache.clear()

    def patch(self, where, name, value):
        patch = mock.patch.object(where, name, value); patch.start(); self.addCleanup(patch.stop)

    def channel(self, url, most):
        self.asked.append((url, most))
        if url.endswith('@b'): return [], ''
        return [{'id': v, 'title': f'Video {v}', 'url': f'https://www.youtube.com/watch?v={v}', 'duration': 300, 'thumbnail': ''} for v in self.ids[:most]], ''

    def look(self, url, download):
        vid = re.split('[=/]', url)[-1]; self.looked.append(vid)
        if vid in self.says: raise backend.yt_dlp.utils.DownloadError(self.says[vid])
        return {'id': vid, 'title': f'Video {vid}', 'upload_date': f'{backend.datetime.now(backend.timezone.utc) - backend.timedelta(days=int(vid[3:])):%Y%m%d}', 'duration': 300}

    def wanted(self, person):
        return sorted(v for v, state in library.states(self.conn, person).items() if state == 'wanted')

    def test_one_request_for_three_followers(self):
        following.follow(self.conn, self.kim, {'id': 'UCa', 'download_mode': 'latest'})
        self.wish(self.noor, max_days_old=3)
        backend.check_for_new_videos()
        self.assertEqual(self.asked, [('https://www.youtube.com/@a', 100)])
        self.assertEqual([len(self.wanted(p)) for p in (ME, self.noor, self.kim)], [12, 3, 1])

    def test_each_gets_what_they_asked_for(self):
        self.wish(self.noor, download_mode='latest')
        backend.check_for_new_videos()
        self.assertEqual((self.wanted(ME), self.wanted(self.noor), len(downloads.rows(self.conn))), (self.ids, ['day00'], 12))
        self.assertEqual({r['priority'] for r in downloads.rows(self.conn)}, {0})
        backend.check_for_new_videos()  # nothing is new now, for either
        self.assertEqual((len(self.wanted(ME)), self.wanted(self.noor)), (12, ['day00', 'day01']))  # a missed one, as before

    def test_as_many_as_the_one_who_needs_most(self):
        self.wish(ME, download_mode='latest'); backend.check_for_new_videos()
        self.assertEqual((self.asked[0][1], self.wanted(ME), len(self.wanted(self.noor))), (100, ['day00'], 12))

    def test_a_look_that_fails_is_not_tried_again_for_the_next_one(self):
        self.wish(ME, max_days_old=20); self.wish(self.noor, max_days_old=20); self.says['day03'] = 'HTTP Error 429'
        backend.check_for_new_videos()
        self.assertEqual((self.looked.count('day03'), len(self.wanted(ME)), len(self.wanted(self.noor))), (1, 11, 11))

    def test_the_latest_looks_no_further_than_its_own_part(self):
        self.wish(self.noor, download_mode='latest')
        for v in self.ids[:10]: library.skip(self.conn, self.noor, v, 'UCa', 'longer than 60 min (75 min)')
        backend.check_for_new_videos()  # 100 were fetched for me, ten of them are hers
        self.assertEqual((self.wanted(self.noor), self.looked), ([], []))

    def test_the_pause_of_one(self):
        self.wish(self.noor, enabled=False); backend.check_for_new_videos()
        self.assertEqual((len(self.wanted(ME)), self.wanted(self.noor)), (12, []))
        self.wish(ME, enabled=False); self.asked.clear(); self.ids.insert(0, 'day99'); backend.check_for_new_videos()
        self.assertEqual(self.asked, [])
        backend.check_for_new_videos('UCa', person=ME)  # I asked for it
        self.assertEqual((len(self.asked), self.wanted(self.noor), kit.waiting('day99')['priority']), (1, [], 1))

    def test_the_channels_of_one_person(self):
        following.follow(self.conn, self.kim, {'id': 'UCk', 'name': 'K', 'url': 'https://www.youtube.com/@b'})
        backend.check_for_new_videos(of=self.kim)
        self.assertEqual([url for url, _ in self.asked], ['https://www.youtube.com/@b'])
        self.asked.clear(); following.follow(self.conn, self.kim, {'id': 'UCa', 'download_mode': 'all'})
        backend.check_for_new_videos(of=self.kim)
        self.assertEqual((len(self.asked), len(self.wanted(self.kim)), len(self.wanted(ME))), (2, 12, 12))  # once for everybody who follows it
        for cid in ('UCa', 'UCk'): following.change(self.conn, self.kim, cid, {'enabled': False})
        self.asked.clear(); backend.check_for_new_videos(of=self.kim)
        self.assertEqual(self.asked, [])
        with backend.check_running: backend.check_for_new_videos(of=self.kim)
        self.assertEqual(backend._pending_checks, {(None, None, self.kim)}); backend._pending_checks.clear()

    def test_one_that_goes_wrong_does_not_stop_the_others(self):
        """Something nobody thought of, in the first of two channels."""
        following.follow(self.conn, self.kim, {'id': 'UCk', 'name': 'K', 'url': 'https://www.youtube.com/@k'})
        real = backend.fetch_channel_videos

        def channel(url, most):
            if url.endswith('@a'): raise ValueError('a shape of page nobody thought of')
            return real(url, most)
        self.patch(backend, 'fetch_channel_videos', channel)
        with mock.patch.object(backend, '_schedule_channel_retry') as later, mock.patch.object(backend.clockwork, 'done') as done, self.assertLogs(backend.logger, 'ERROR'): backend.check_for_new_videos()
        self.assertEqual((self.asked, len(self.wanted(self.kim))), ([('https://www.youtube.com/@k', 10)], 1))
        self.assertEqual((following.facts(self.conn, 'UCa')['error_count'], following.facts(self.conn, 'UCa')['last_error'], following.facts(self.conn, 'UCk')['error_count']), (1, 'a shape of page nobody thought of', 0))
        later.assert_called_once_with(['UCa'], 1); done.assert_called_once()
        self.assertFalse(backend.check_running.locked())

    def test_paused_for_everybody(self):
        self.conn.execute("UPDATE channels SET paused = 1"); self.conn.commit()
        backend.check_for_new_videos(); backend.check_for_new_videos(retry_ids=['UCa'], retry_attempt=1)
        self.assertEqual(self.asked, [])
        self.assertEqual(self.ask('POST', '/channels/UCa/check').status_code, 200)
        self.assertTrue(self.until(lambda: self.wanted(ME) and not backend.check_running.locked()))  # the next test wants to check as well
        self.assertEqual(self.wanted(self.noor), [])

    def until(self, true):
        for _ in range(200):
            if true(): return True
            backend.threading.Event().wait(0.02)

    def test_there_already_comes_at_once(self):
        """What Noor has is asked of nobody, and judged by my own limits."""
        self.wish(self.noor, enabled=False)
        self.wish(ME, max_days_old=20, notify=True)
        day = lambda n: f'{backend.datetime.now() - backend.timedelta(days=n):%Y%m%d}'  # noqa: E731
        came = {v: kit.ago(days=n, hours=1) for n, v in enumerate(('day01', 'day02', 'day03'), 1)}
        for v, more in (('day01', {}), ('day02', {'duration': 4500}), ('day03', {'title': 'A teaser'})):
            kit.video(self.conn, v, self.noor, upload_date=day(int(v[3:])), downloaded_at=came[v], **more)
        rules.make_rule(self.conn, ME, name='No teasers', pattern='teaser', action='reject')
        backend.check_for_new_videos()
        self.assertEqual([(kit.state(v), kit.line(v)['placed'], kit.line(v)['reason']) for v in came],
                         [('active', came['day01'], ''), ('skipped', '', 'longer than 60 min (75 min)'), ('rejected', came['day03'], '')])
        self.assertEqual((sorted(self.looked), self.wanted(ME)), ([v for v in self.ids if v not in came],) * 2)
        self.told.assert_not_called()

    def test_age_is_asked_once_for_two(self):
        self.wish(ME, max_days_old=5); self.wish(self.noor, max_days_old=2)
        backend.check_for_new_videos()
        self.assertEqual((sorted(self.looked), len(self.wanted(ME)), len(self.wanted(self.noor))), (self.ids, 5, 2))
        self.assertEqual([following.channel(self.conn, p, 'UCa')['download_mode'] for p in (ME, self.noor)], ['latest'] * 2)

    def test_a_failed_look_keeps_all_for_who_needed_it(self):
        self.wish(ME, max_days_old=5); self.wish(self.noor, download_mode='latest')
        self.says['day03'] = 'HTTP Error 429'
        backend.check_for_new_videos()
        self.assertEqual((following.channel(self.conn, ME, 'UCa')['download_mode'], 'day03' in self.wanted(ME)), ('all', False))
        del self.says['day03']; backend.check_for_new_videos()
        self.assertEqual((following.channel(self.conn, ME, 'UCa')['download_mode'], 'day03' in self.wanted(ME)), ('latest', True))

    def test_never_is_remembered_for_all(self):
        for person in (ME, self.noor):  # a channel before it, so it is known already what is not new to them
            following.follow(self.conn, person, {'id': 'UCb', 'name': 'B', 'url': 'https://www.youtube.com/@b'})
        self.conn.execute("UPDATE subscriptions SET n = -person WHERE channel = 'UCb'"); self.conn.commit()
        self.wish(ME, max_days_old=20); self.wish(self.noor, max_days_old=20); self.says['day00'] = 'Private video. Sign in if you have been granted access'
        backend.check_for_new_videos()
        self.assertEqual((self.looked.count('day00'), len(self.wanted(ME)), len(self.wanted(self.noor))), (1, 11, 11))
        self.assertEqual([tuple(r) for r in self.conn.execute('SELECT video_id, channel_id FROM skipped_ids')], [('day00', 'UCa')])
        self.assertEqual(len([m for m in self.log() if 'Skipped' in m]), 1)

    def test_a_backlog_survives_a_restart(self):
        self.wish(ME, max_days_old=9); self.wish(self.noor, enabled=False)
        backend.check_for_new_videos(); backend._next_download()
        backend.active_downloads.clear(); downloads.recover(self.conn)
        self.assertEqual((following.channel(self.conn, ME, 'UCa')['download_mode'], sorted(r['video_id'] for r in downloads.rows(self.conn) if r['state'] == 'queued')), ('latest', self.ids[:9]))

    def with_shorts(self, *ids, skip=False):
        """The Shorts of a channel stand on a page of their own, without how long they are."""
        people.save_server(self.conn, {'skip_shorts': skip}); shorts = [{'id': v, 'title': f'Short {v}', 'url': f'https://www.youtube.com/shorts/{v}', 'duration': None, 'thumbnail': ''} for v in ids]; asked = []
        def page(url, most): asked.append((url, most)); return shorts[:most]  # noqa: E704
        self.patch(backend, 'fetch_channel_shorts', page); return asked

    def test_shorts_come_when_they_are_not_skipped(self):
        asked = self.with_shorts('ago00', 'ago01', 'ago02'); self.wish(self.noor, download_mode='latest')
        backend.check_for_new_videos()
        self.assertEqual(asked, [('https://www.youtube.com/@a', 100)])
        self.assertEqual((self.wanted(ME), self.wanted(self.noor)), (sorted([*self.ids, 'ago00', 'ago01', 'ago02']), ['ago00', 'day00']))  # the newest of each
        self.assertEqual(kit.waiting('ago00')['url'], 'https://www.youtube.com/shorts/ago00')

    def test_only_new_shorts_for_who_has_the_latest(self):
        """Somebody had this channel for long before Shorts were let in: not all that were ever made."""
        asked = self.with_shorts('ago09', 'ago10', 'ago11'); self.wish(ME, download_mode='latest'); self.wish(self.noor, enabled=False); backend.check_for_new_videos()
        self.assertEqual((asked, self.wanted(ME)), ([('https://www.youtube.com/@a', 10)], ['day00']))

    def test_shorts_not_older_than_asked(self):
        self.with_shorts('ago01', 'ago04', 'ago11'); self.wish(ME, max_days_old=6); self.wish(self.noor, enabled=False); backend.check_for_new_videos()
        self.assertEqual((self.wanted(ME), following.channel(self.conn, ME, 'UCa')['download_mode']), (['ago01', 'ago04', *self.ids[:6]], 'latest'))

    def test_a_look_at_a_short_that_fails_keeps_all(self):
        self.with_shorts('ago01'); self.says['ago01'] = 'HTTP Error 429'; self.wish(ME, max_days_old=6); self.wish(self.noor, enabled=False); backend.check_for_new_videos()
        self.assertEqual((self.wanted(ME), following.channel(self.conn, ME, 'UCa')['download_mode']), (self.ids[:6], 'all'))

    def test_shorts_are_not_even_asked_for_when_they_are_skipped(self):
        asked = self.with_shorts('ago00', skip=True); backend.check_for_new_videos()
        self.assertEqual((asked, self.wanted(ME)), ([], self.ids))

    def test_one_channel_without_its_shorts(self):
        asked = self.with_shorts('ago00', 'ago01'); self.wish(ME, skip_shorts=True); backend.check_for_new_videos()
        self.assertEqual((len(asked), self.wanted(ME), self.wanted(self.noor)), (1, self.ids, sorted([*self.ids, 'ago00', 'ago01'])))

    def test_nobody_wants_the_shorts_of_it(self):
        asked = self.with_shorts('ago00')
        for who in (ME, self.noor): self.wish(who, skip_shorts=True)
        backend.check_for_new_videos(); self.assertEqual((asked, self.wanted(ME)), ([], self.ids))

    def test_a_channel_with_only_shorts(self):
        """It has no page with videos, which looks like a channel that does not answer."""
        self.patch(backend, 'fetch_channel_videos', lambda url, most: ([], 'YouTube returned no channel data')); shorts = self.with_shorts('ago00')
        with mock.patch.object(backend, '_schedule_channel_retry') as later: backend.check_for_new_videos()
        later.assert_not_called(); self.assertEqual((len(shorts), self.wanted(ME), following.facts(self.conn, 'UCa')['error_count']), (1, ['ago00'], 0))

    def test_what_youtube_says_of_a_channel(self):
        """One that has no page for videos is no channel that fails, and of one that does one hears why."""
        says = backend.yt_dlp.YoutubeDL.return_value.__enter__.return_value.extract_info = mock.Mock()
        for what, why in (('This channel does not have a videos tab', ''), ('HTTP Error 404: Not Found', 'HTTP Error 404: Not Found')):
            says.side_effect = backend.yt_dlp.utils.DownloadError(f'ERROR: [youtube:tab] @a: {what}')
            films, err = REAL_FETCH('https://www.youtube.com/@a', 10)
            self.assertEqual((films, why in err, bool(err)), ([], True, bool(why)))
            self.assertFalse(backend.yt_dlp.YoutubeDL.call_args.args[0].get('ignoreerrors'))  # with it, it only says so in the log

    def test_what_youtube_says_of_a_link(self):
        says = backend.yt_dlp.YoutubeDL.return_value.__enter__.return_value.extract_info = mock.Mock(side_effect=backend.yt_dlp.utils.DownloadError('ERROR: [youtube] aaaaaaaaaaa: Private video. Sign in if you have been given access to it'))
        said = self.ask('POST', '/playlists/import/preview', json={'url': 'https://www.youtube.com/watch?v=aaaaaaaaaaa'})
        self.assertEqual((said.status_code, said.get_json()['error'], says.call_count), (400, 'Private video. Sign in if you have been given access to it', 1))
        self.assertFalse(backend.yt_dlp.YoutubeDL.call_args.args[0].get('ignoreerrors'))

    def test_channels_out_of_google_takeout(self):
        """That says how they are called, and nothing of a picture. With the first look at a channel comes the rest."""
        table = 'Channel Id,Channel Url,Channel Title\nUCtrains,http://www.youtube.com/channel/UCtrains,Night Trains\nUCnumber,http://www.youtube.com/channel/UCnumber,UCnumber\n'
        got = self.ask('POST', '/import/takeout', data={'file': (io.BytesIO(table.encode()), 'subscriptions.csv')}).get_json()
        self.assertEqual((got['imported'], got['total_found'], [following.facts(self.conn, c)['name'] for c in ('UCtrains', 'UCnumber')]), (2, 2, ['Night Trains', 'UCnumber']))
        asked = []
        self.patch(backend, 'get_channel_info', lambda url: asked.append(url) or {'id': 'x', 'name': 'What YouTube calls it', 'url': url, 'thumbnail': f'{url}.jpg', 'subscriber_count': 7})
        self.patch(backend, '_get_to_know', REAL_GET_TO_KNOW)
        for _ in range(2): backend.check_for_new_videos('UCtrains', person=ME); backend.check_for_new_videos('UCnumber', person=ME)
        self.assertEqual([(f['name'], f['thumbnail'], f['subscriber_count']) for f in (following.facts(self.conn, c) for c in ('UCtrains', 'UCnumber'))],
                         [('Night Trains', 'https://www.youtube.com/channel/UCtrains.jpg', 7), ('What YouTube calls it', 'https://www.youtube.com/channel/UCnumber.jpg', 7)])
        self.assertEqual(asked, ['https://www.youtube.com/channel/UCtrains', 'https://www.youtube.com/channel/UCnumber'])  # once

    def test_a_channel_that_youtube_does_not_describe(self):
        self.patch(backend, 'get_channel_info', lambda url: None); self.patch(backend, '_get_to_know', REAL_GET_TO_KNOW); before = following.facts(self.conn, 'UCa')['name']
        backend.check_for_new_videos(); self.assertEqual((following.facts(self.conn, 'UCa')['name'], len(self.wanted(ME))), (before, 12))

    def test_it_is_not_asked_again_at_every_check(self):
        asked = []; self.patch(backend, 'get_channel_info', lambda url: asked.append(url)); self.patch(backend, '_get_to_know', REAL_GET_TO_KNOW); self.patch(backend, '_unknown', {})
        for _ in range(3): backend.check_for_new_videos('UCa', person=ME)
        self.assertEqual(len(asked), 1); later = backend.time.time() + 86400 + 1
        with mock.patch.object(backend.time, 'time', lambda: later): backend.check_for_new_videos('UCa', person=ME)
        self.assertEqual(len(asked), 2)

    def test_what_youtube_says_is_told_in_plain_words(self):
        said = 'ERROR: [youtube] abc123: Join this channel to get access to members-only content'; plain = 'Join this channel to get access to members-only content'
        looks = backend._Looks(); looks._answers['abc123'] = backend.Future(); looks._answers['abc123'].set_exception(backend.yt_dlp.utils.DownloadError(said))
        self.assertTrue(looks._looked({'id': 'abc123'}, 3).error.endswith(plain)); self.assertNotIn('ERROR', looks._looked({'id': 'abc123'}, 3).error)
        self.patch(backend, 'get_channel_info', mock.Mock(side_effect=backend.yt_dlp.utils.DownloadError(said)))
        self.assertEqual(self.ask('GET', '/channels/UCa/health').get_json()['error'], plain)

    def test_no_shorts_there_is_no_fault(self):
        self.with_shorts(); backend.check_for_new_videos()
        self.assertEqual((self.wanted(ME), following.facts(self.conn, 'UCa')['error_count']), (self.ids, 0))

    def test_the_page_with_shorts(self):
        said, opened = [], []
        def page(url, download):  # noqa: E306
            opened.append(url)
            if said: raise backend.yt_dlp.utils.DownloadError(said[0])
            return {'entries': [{'id': 'ago00', 'url': 'https://www.youtube.com/shorts/ago00', 'title': 'Snow', 'thumbnails': [{'url': 'small'}, {'url': 'large'}]}, None]}
        backend.yt_dlp.YoutubeDL.return_value.__enter__.return_value.extract_info = page
        self.assertEqual(backend.fetch_channel_shorts('https://www.youtube.com/@a/videos', 7), [{'id': 'ago00', 'title': 'Snow', 'url': 'https://www.youtube.com/shorts/ago00', 'duration': None, 'thumbnail': 'large'}])
        self.assertEqual((opened, backend.yt_dlp.YoutubeDL.call_args.args[0]['playlist_items']), (['https://www.youtube.com/@a/shorts'], '1-7'))
        said.append('ERROR: [youtube:tab] @a: This channel does not have a shorts tab')
        with self.assertNoLogs(backend.logger, 'WARNING'): self.assertEqual(backend.fetch_channel_shorts('https://www.youtube.com/@a', 7), [])
        said[0] = 'HTTP Error 500'
        with self.assertLogs(backend.logger, 'WARNING'): self.assertEqual(backend.fetch_channel_shorts('https://www.youtube.com/@a', 7), [])

    def test_adding_a_channel_with_only_shorts(self):
        opened = []
        def page(url, download): opened.append(url); return {'channel_id': 'UCs', 'channel': 'Snow', 'channel_url': 'https://www.youtube.com/@s'} if url.endswith('/shorts') else None  # noqa: E704
        backend.yt_dlp.YoutubeDL.return_value.__enter__.return_value.extract_info = page
        self.assertEqual(backend.get_channel_info('https://www.youtube.com/@s')['name'], 'Snow'); self.assertEqual(opened, ['https://www.youtube.com/@s/videos', 'https://www.youtube.com/@s/shorts'])

    def test_adding_a_channel_that_is_only_live(self):
        page = lambda url, download: {'channel_id': 'UCs', 'channel': 'Snow', 'channel_url': 'https://www.youtube.com/@s'} if url.endswith('/streams') else None  # noqa: E731
        backend.yt_dlp.YoutubeDL.return_value.__enter__.return_value.extract_info = page; self.assertEqual(backend.get_channel_info('https://www.youtube.com/@s')['name'], 'Snow')

    def test_a_channel_that_fails_fails_once(self):
        self.patch(backend, 'fetch_channel_videos', lambda url, most: ([], 'HTTP Error 404: Not Found'))
        with mock.patch.object(backend, '_schedule_channel_retry') as later: backend.check_for_new_videos()
        later.assert_called_once_with(['UCa'], 1)
        self.assertEqual(following.facts(self.conn, 'UCa')['error_count'], 1)


class SizeTests(Two):
    def size(self, vid):
        return library.facts(self.conn, vid)['size']

    def test_sizes_are_filled_in(self):
        kit.video(self.conn, 'a'); kit.video(self.conn, 'known', size=7); kit.video(self.conn, 'lost'); kit.video(self.conn, 'gone', state='removed', file=False)
        (backend.DOWNLOADS_DIR / 'Channel A/a.en.vtt').write_bytes(b'subtitles'); (backend.DOWNLOADS_DIR / 'Channel A/lost.mp4').unlink()
        backend._fill_sizes()
        self.assertEqual([self.size(v) for v in ('a', 'known', 'lost', 'gone')], [5 + 9, 7, 0, 0])

    def test_a_new_file_and_a_cover(self):
        kit.youtube(self); self.want(ME, 'a'); self.work()
        self.assertEqual(self.size('a'), 1000)
        (backend.DOWNLOADS_DIR / library.facts(self.conn, 'a')['file_path']).write_bytes(b'0' * 1500)
        backend._set_cover_embedded('a', True)
        self.assertEqual(self.size('a'), 1500)


if __name__ == '__main__':
    unittest.main()
