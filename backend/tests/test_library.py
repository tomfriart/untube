import unittest

import downloads
import following
import kit
import library
import people
import playlists
import rules
import schema
import watching

backend = kit.backend
ME, NOOR = 1, 2


def stub(vid):
    return {'id': vid, 'title': f'Video {vid}', 'duration': 300, 'thumbnail': '', 'url': f'https://youtu.be/{vid}'}


def facts(vid, **more):
    """What is known of a video once its file is there."""
    return {'id': vid, 'title': f'Video {vid}', 'channel_id': 'UCa', 'channel_name': 'Channel A', 'file_path': f'Channel A/{vid}.mp4',
            'downloaded_at': schema.now(), 'size': 5, **more}


class Lists(unittest.TestCase):
    """An empty library with two people who both follow the channel UCa."""

    def setUp(self):
        self.conn = kit.empty_library(self)
        self.assertEqual(people.add(self.conn, 'Noor'), NOOR)
        for p in (ME, NOOR):
            following.follow(self.conn, p, {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/@a'})

    def line(self, vid='v', person=ME, *names):
        found = library.line(self.conn, person, vid)
        return found and (tuple(found[n] for n in names) if names else found['state'])

    def file(self, vid='v'):
        row = self.conn.execute('SELECT file_path, bin_since FROM videos WHERE id = ?', (vid,)).fetchone()
        return row and (row[0], bool(row[1]))

    def waits(self):
        return [r['video_id'] for r in downloads.rows(self.conn)]

    def skipped_for_all(self):
        return {r[0]: r[1] for r in self.conn.execute('SELECT video_id, reason FROM skipped_ids')}


class StateTests(Lists):
    """Every change of a line, while Noor has the same video and keeps it."""

    def setUp(self):
        super().setUp()
        kit.video(self.conn, 'v', NOOR)
        self.hers = library.line(self.conn, NOOR, 'v')

    def tearDown(self):
        self.assertEqual(library.line(self.conn, NOOR, 'v'), self.hers)

    def put(self, state, vid='v', **more):
        kit.video(self.conn, vid, ME, state, file=vid == 'v', **more)

    def test_wanting_what_is_there(self):
        for state in (None, 'skipped', 'gone', 'removed'):
            with self.subTest(state):
                if state:
                    self.put(state, reason='why', was='rejected' if state == 'removed' else '')
                self.assertEqual(downloads.want(self.conn, ME, stub('v'), 'UCa', 10), 'active')
                self.assertEqual(self.line('v', ME, 'state', 'was', 'reason', 'channel'), ('active', '', '', 'UCa'))
                self.assertEqual(self.waits(), [])
                self.conn.execute('DELETE FROM library WHERE person = 1'); self.conn.commit()

    def test_wanting_what_is_not_there(self):
        for n, state in enumerate((None, 'skipped', 'gone')):
            with self.subTest(state):
                vid = f'new{n}'
                if state:
                    self.put(state, vid, reason='why')
                self.assertEqual(downloads.want(self.conn, ME, stub(vid), 'uncategorized'), 'wanted')
                self.assertEqual(self.line(vid, ME, 'state', 'was', 'reason', 'channel'), ('wanted', '', '', 'uncategorized'))
                self.assertEqual(self.waits(), [f'new{k}' for k in range(n + 1)])

    def test_taking_back_what_is_not_there_keeps_the_grey_card(self):
        old = kit.ago(days=5)
        self.put('removed', 'x', was='rejected', added=old, placed=old, since=old)
        kit.video(self.conn, 'x', NOOR, 'removed')
        hers = library.line(self.conn, NOOR, 'x')
        self.assertEqual(downloads.want(self.conn, ME, stub('x'), 'UCa', 10), 'wanted')
        self.assertEqual(self.line('x', ME, 'state', 'was', 'placed', 'since'), ('wanted', 'removed', old, old))
        self.assertEqual(downloads.cancel(self.conn, ME, 'x'), 'dropped')
        self.assertEqual(self.line('x', ME, 'state', 'was', 'placed', 'since'), ('removed', '', old, old))
        self.assertEqual(library.line(self.conn, NOOR, 'x'), hers)
        self.assertEqual(self.waits(), [])

    def test_wanting_again_changes_nothing(self):
        self.put('rejected')
        before = library.line(self.conn, ME, 'v')
        self.assertEqual(downloads.want(self.conn, ME, stub('v'), 'uncategorized', 10), 'active')
        self.assertEqual(library.line(self.conn, ME, 'v'), before)
        downloads.want(self.conn, ME, stub('x'), 'UCa')
        self.assertEqual(downloads.want(self.conn, ME, stub('x'), 'uncategorized', 10), 'wanted')
        self.assertEqual((self.line('x', ME, 'state', 'channel'), downloads.rows(self.conn)[0]['priority']), (('wanted', 'UCa'), 10))

    def test_it_arrives(self):
        downloads.want(self.conn, ME, stub('x'), 'uncategorized', 10)
        self.put('removed', 'y'); downloads.want(self.conn, ME, stub('y'), 'UCa')
        for vid, cid in (('x', 'uncategorized'), ('y', 'UCa')):
            new = facts(vid)
            self.assertEqual(downloads.arrive(self.conn, new), [ME])
            self.assertEqual(self.line(vid, ME, 'state', 'was', 'channel', 'added', 'placed'), ('active', '', cid, new['downloaded_at'], new['downloaded_at']))
            self.assertEqual(self.file(vid), (new['file_path'], False))
            self.assertIsNone(self.line(vid, NOOR))
        self.assertEqual(self.waits(), [])

    def test_cancelled_given_up_or_refused(self):
        for what, state in (('cancel', None), ('give up', None), ('refuse', 'skipped')):
            for before in (None, 'removed'):
                with self.subTest(what, before=before):
                    vid = f'{what} {before}'
                    if before:
                        self.put(before, vid)
                    downloads.want(self.conn, ME, stub(vid), 'UCa')
                    if what == 'cancel': downloads.cancel(self.conn, ME, vid)
                    if what == 'give up': downloads.give_up(self.conn, vid, 'Private video')
                    if what == 'refuse': downloads.refuse(self.conn, ME, vid, 'longer than 60 min (75 min)')
                    self.assertEqual(self.line(vid), before or state)
                    if state and not before:
                        self.assertEqual(self.line(vid, ME, 'reason', 'channel'), ('longer than 60 min (75 min)', 'UCa'))
        self.assertEqual(self.waits(), [])
        self.assertEqual(self.skipped_for_all(), {'give up None': 'Private video', 'give up removed': 'Private video'})

    def test_rejecting_and_taking_back(self):
        self.put('active')
        self.put('removed', 'x')
        self.assertEqual(library.reject(self.conn, ME, ['v', 'nobodyknows']), 1)
        self.assertEqual(self.line(), 'rejected')
        self.assertAlmostEqual(kit.age(self.line('v', ME, 'since')[0]), 0, delta=5)
        self.assertEqual(library.reject(self.conn, ME, ['v']), 0)
        self.assertEqual(library.unreject(self.conn, ME, ['v', 'x']), 1)
        self.assertEqual((self.line(), self.line('x')), ('active', 'removed'))

    def test_deleting(self):
        for state, was in (('active', ''), ('rejected', 'rejected')):
            with self.subTest(state):
                self.put(state)
                self.hang_on('v')
                self.assertEqual(library.remove(self.conn, ME, ['v', 'nobodyknows']), 1)
                self.assertEqual(self.line('v', ME, 'state', 'was', 'channel'), ('removed', was, 'UCa'))
                self.assertEqual(self.hangs('v'), ['playlist', 'later', 'tag', 'seen'])
                self.assertEqual(library.remove(self.conn, ME, ['v']), 0)
                self.conn.execute('DELETE FROM library WHERE person = 1'); self.conn.commit()

    def hang_on(self, vid):
        """The video in a playlist, Watch Later, with a tag, seen and half watched; for both."""
        if not self.line(vid, NOOR):
            kit.video(self.conn, vid, NOOR)
        for p in (ME, NOOR):
            if not self.conn.execute('SELECT 1 FROM tags WHERE person = ?', (p,)).fetchone():
                playlists.make(self.conn, p, 'List'); rules.make_tag(self.conn, p, 'Tag', '#00bcd4')
            playlists.put_in(self.conn, p, playlists.all_of(self.conn, p)[0]['id'], [vid])
            watching.later(self.conn, p, vid, 'today'); watching.saw(self.conn, p, vid); watching.set_time(self.conn, p, vid, 30)
            self.conn.execute('INSERT OR IGNORE INTO video_tags SELECT ?, id FROM tags WHERE person = ?', (vid, p)); self.conn.commit()

    def hangs(self, vid, person=ME):
        has = lambda sql: self.conn.execute(sql, (vid, person)).fetchone()  # noqa: E731
        return [name for name, sql in (
            ('playlist', 'SELECT 1 FROM playlist_videos v JOIN playlists p ON p.id = v.playlist_id WHERE v.video_id = ? AND p.person = ?'),
            ('later', 'SELECT 1 FROM watch_later WHERE video_id = ? AND person = ?'),
            ('tag', 'SELECT 1 FROM video_tags v JOIN tags t ON t.id = v.tag_id WHERE v.video_id = ? AND t.person = ?'),
            ('seen', 'SELECT 1 FROM seen_videos WHERE video_id = ? AND person = ?'),
            ('time', 'SELECT 1 FROM watch_progress WHERE video_id = ? AND person = ?')) if has(sql)]

    def test_rejecting_a_deleted_video_hides_its_card(self):
        for vid, state in (('there', 'active'), ('deleted', 'removed'), ('no', 'rejected'), ('coming', 'removed')): kit.video(self.conn, vid, ME, state, file=state != 'removed')
        kit.video(self.conn, 'deleted', NOOR, 'removed')
        downloads.want(self.conn, ME, stub('coming'), 'UCa')
        vids = ['there', 'deleted', 'no', 'coming', 'nobodyknows']
        self.assertEqual([library.reject(self.conn, ME, vids) for _ in range(2)], [2, 0])
        self.assertEqual([self.line(v, ME, 'state', 'was') for v in vids[:4]], [('rejected', ''), ('removed', 'rejected'), ('rejected', ''), ('wanted', 'removed')])
        self.assertEqual(self.line('deleted', NOOR, 'state', 'was'), ('removed', ''))

    def test_removing_for_good(self):
        self.put('active')
        self.hang_on('v')
        self.assertFalse(library.forget(self.conn, ME, 'v'))  # not deleted yet
        library.remove(self.conn, ME, ['v'])
        self.assertTrue(library.forget(self.conn, ME, 'v'))
        self.assertEqual((self.line(), self.hangs('v'), len(self.hangs('v', NOOR))), ('gone', [], 5))
        self.assertFalse(library.forget(self.conn, ME, 'v')); self.assertFalse(library.forget(self.conn, ME, 'nobodyknows'))

    def test_a_missing_file(self):
        kit.video(self.conn, 'x', ME); kit.video(self.conn, 'x', NOOR, 'rejected')
        library.remove_for_all(self.conn, 'x')
        self.assertEqual([self.line('x', p, 'state', 'was') for p in (ME, NOOR)], [('removed', ''), ('removed', 'rejected')])
        self.assertEqual(self.file('x'), ('', False))

    def test_leaving_a_channel(self):
        after = {'active': None, 'rejected': None, 'wanted': None, 'wanted removed': 'gone', 'removed': 'gone', 'skipped': 'skipped', 'gone': 'gone'}
        for keep in (False, True):
            with self.subTest(keep=keep):
                for name in after:
                    state, _, was = name.partition(' ')
                    vid = f'{name} {keep}'
                    if state == 'wanted':
                        if was: self.put('removed', vid)
                        downloads.want(self.conn, ME, stub(vid), 'UCa')
                    else:
                        kit.video(self.conn, vid, ME, state)
                        kit.video(self.conn, vid, NOOR, state if state in ('active', 'rejected', 'removed') else 'active')
                        self.hang_on(vid)
                kit.video(self.conn, f'elsewhere {keep}', ME, channel_id='UCb')
                downloads.want(self.conn, NOOR, stub(f'wanted {keep}'), 'UCa')  # she still waits for one of them
                lines = lambda: [tuple(r) for r in self.conn.execute('SELECT * FROM library WHERE person = 2 ORDER BY video')]  # noqa: E731
                hers = lines()
                self.assertEqual(library.leave(self.conn, ME, 'UCa', keep=keep), [])
                expected = {**after, **({'active': 'active', 'rejected': 'rejected'} if keep else {})}
                self.assertEqual({name: self.line(f'{name} {keep}') for name in after}, expected)
                self.assertEqual(self.line(f'elsewhere {keep}'), 'active')
                if keep:
                    self.assertEqual({self.line(f'{s} True', ME, 'channel') for s in ('active', 'rejected')}, {('uncategorized',)})
                    self.assertTrue(following.channel(self.conn, ME, 'uncategorized'))
                self.assertEqual(self.hangs(f'active {keep}'), [*(['playlist', 'later', 'tag'] if keep else []), 'seen', 'time'])  # what I watched, I watched
                self.assertEqual((self.hangs(f'removed {keep}'), len(self.hangs(f'active {keep}', NOOR))), ([], 5))
                self.assertEqual((self.waits(), lines()), ([f'wanted {keep}'], hers))
                downloads.cancel(self.conn, NOOR, f'wanted {keep}')

    def test_leaving_a_channel_leaves_my_single_videos(self):
        kit.video(self.conn, 'mine', NOOR)  # she has it under the channel
        downloads.want(self.conn, ME, stub('mine'), 'uncategorized', 10)
        self.hang_on('mine')
        library.leave(self.conn, ME, 'UCa', keep=False)
        self.assertEqual((self.line('mine', ME, 'state', 'channel'), len(self.hangs('mine'))), (('active', 'uncategorized'), 5))

    def test_leaving_while_it_downloads(self):
        downloads.want(self.conn, ME, stub('x'), 'UCa'); downloads.want(self.conn, ME, stub('y'), 'UCa')
        downloads.take(self.conn)
        self.assertEqual(library.leave(self.conn, ME, 'UCa', keep=False), ['x'])  # it runs for nobody now
        self.assertEqual(self.waits(), [])


class SharedTests(Lists):
    def test_cancelling_when_others_want_it_too(self):
        for p in (ME, NOOR):
            downloads.want(self.conn, p, stub('v'), 'UCa')
        self.assertEqual(downloads.cancel(self.conn, 3, 'v'), '')
        self.assertEqual(downloads.cancel(self.conn, ME, 'v'), 'kept')
        self.assertEqual((self.line(), self.line('v', NOOR), self.waits()), (None, 'wanted', ['v']))
        downloads.take(self.conn)
        self.assertEqual(downloads.cancel(self.conn, NOOR, 'v'), 'stop')
        self.assertEqual(self.waits(), [])

    def test_it_arrives_for_everybody_who_wants_it(self):
        people.add(self.conn, 'Robin')
        for p in (ME, NOOR):
            downloads.want(self.conn, p, stub('v'), 'UCa')
        self.assertEqual(downloads.arrive(self.conn, facts('v')), [ME, NOOR])
        self.assertIsNone(self.line('v', 3))

    def test_what_is_for_18_and_over_waits_for_a_grown_up(self):
        finn = people.add(self.conn, 'Finn', 'child')
        following.follow(self.conn, finn, {'id': 'UCa'})
        for p in (NOOR, finn):
            downloads.want(self.conn, p, stub('v'), 'UCa')
        self.assertEqual(downloads.arrive(self.conn, {**facts('v'), 'adult': True}), [NOOR, finn])
        self.assertEqual((self.line('v', NOOR), self.line('v', finn)), ('active', 'waiting'))
        library.remove(self.conn, NOOR, ['v'])
        self.assertEqual(self.file(), ('Channel A/v.mp4', False))  # it waits, so its file stays
        library.store(self.conn, facts('v'))  # found on the disk again, where nothing says so
        self.assertEqual(library.facts(self.conn, 'v')['adult'], 1)
        lou = people.add(self.conn, 'Lou', 'child')
        self.assertEqual(downloads.want(self.conn, lou, stub('v'), 'UCa'), 'active')  # it is there
        self.assertEqual(self.line('v', lou), 'waiting')

    def test_it_arrives_when_nobody_wants_it(self):
        self.assertEqual(downloads.arrive(self.conn, facts('v')), [])
        self.assertEqual(self.file(), ('Channel A/v.mp4', True))  # in the bin

    def test_what_a_check_finds_stands_at_the_day_it_was_downloaded(self):
        days = kit.ago(days=20)
        for vid, priority in (('checked', 0), ('byhand', downloads.BY_HAND)):
            kit.video(self.conn, vid, NOOR, downloaded_at=days)
            downloads.want(self.conn, ME, stub(vid), 'UCa', priority)
            added, placed = self.line(vid, ME, 'added', 'placed')
            self.assertAlmostEqual(kit.age(added), 0, delta=5)
            self.assertEqual(placed == days, not priority)

    def test_the_channel_of_a_video(self):
        # Robin took it by its link, Noor follows the channel: each has it where they put it, and the channel is known from then on.
        downloads.want(self.conn, ME, stub('v'), 'uncategorized', 10)
        downloads.arrive(self.conn, facts('v', channel_id='uncategorized'))
        channel = lambda: self.conn.execute("SELECT channel_id FROM videos WHERE id = 'v'").fetchone()[0]  # noqa: E731
        self.assertEqual(channel(), 'uncategorized')
        downloads.want(self.conn, NOOR, stub('v'), 'UCa')
        self.assertEqual((self.line('v', ME, 'channel'), self.line('v', NOOR, 'channel'), channel()), (('uncategorized',), ('UCa',), 'UCa'))
        downloads.arrive(self.conn, facts('v', channel_id='uncategorized'))
        self.assertEqual(channel(), 'UCa')

    def test_known_covers_every_state(self):
        states = ('wanted', 'active', 'rejected', 'waiting', 'removed', 'gone', 'skipped')
        for state in states:
            kit.video(self.conn, state, ME, state)
        kit.video(self.conn, 'hers', NOOR)
        downloads.skip(self.conn, 'private', 'Private video', 'UCa')
        self.assertEqual(library.known(self.conn, ME), {*states, 'private'})
        self.assertEqual(library.known(self.conn, NOOR), {'hers', 'private'})

    def test_has_channel(self):
        for state, there in (('wanted', False), ('removed', False), ('skipped', False), ('gone', False), ('active', True), ('rejected', True), ('waiting', True)):
            kit.video(self.conn, state, ME, state, channel_id=f'UC{state}')
            self.assertEqual((library.has_channel(self.conn, ME, f'UC{state}'), library.has_channel(self.conn, NOOR, f'UC{state}')), (there, False), state)

    def test_space_is_shared(self):
        people.add(self.conn, 'Robin')
        kit.video(self.conn, 'v', ME, size=900_000_000)
        kit.video(self.conn, 'v', NOOR, 'rejected'); kit.video(self.conn, 'v', 3, 'waiting')
        kit.video(self.conn, 'mine', ME, size=100)
        kit.video(self.conn, 'missing', ME, size=77, file=False)
        self.assertEqual(library.space(self.conn), {1: 300_000_100, 2: 300_000_000, 3: 300_000_000})
        library.remove(self.conn, 3, ['v']); library.settle(self.conn)
        self.assertEqual(library.space(self.conn), {1: 450_000_100, 2: 450_000_000, 3: 0})
        library.remove(self.conn, ME, ['v', 'mine']); library.remove(self.conn, NOOR, ['v']); library.settle(self.conn)
        self.assertEqual(library.space(self.conn), {1: 0, 2: 0, 3: 0})

    def test_what_is_stored_adds_up_to_the_byte(self):
        people.add(self.conn, 'Robin')
        for n, size in enumerate((1001, 7, 500_000_003)):
            for person in (ME, NOOR, 3):
                kit.video(self.conn, f's{n}', person, size=size)
        kit.video(self.conn, 'two', NOOR, 'rejected', size=11); kit.video(self.conn, 'two', 3, 'waiting', size=11)
        kit.video(self.conn, 'mine', ME, size=100); kit.video(self.conn, 'missing', ME, size=77, file=False)
        kit.video(self.conn, 'old', ME, size=50); kit.video(self.conn, 'older', NOOR, size=5)
        library.remove(self.conn, ME, ['old']); library.remove(self.conn, NOOR, ['older']); library.settle(self.conn)
        got = library.stored(self.conn)
        self.assertEqual(sum(got['people'].values()), 1001 + 7 + 500_000_003 + 11 + 100)
        for person, part in library.space(self.conn).items():
            self.assertAlmostEqual(got['people'][person], part, delta=3)
        self.assertEqual((got['bin'], got['saved']), ({'bytes': 55, 'videos': 2}, 2 * (1001 + 7 + 500_000_003) + 11))
        self.conn.execute('DELETE FROM videos'); self.conn.commit()
        self.assertEqual(library.stored(self.conn), {'people': {ME: 0, NOOR: 0, 3: 0}, 'bin': {'bytes': 0, 'videos': 0}, 'saved': 0})

    def test_two_people_no_list(self):
        for vid, size in (('a', 5), ('b', 9), ('c', 9)):
            kit.video(self.conn, vid, ME, size=size); kit.video(self.conn, vid, NOOR, 'rejected', size=size)
        kit.video(self.conn, 'mine', ME, size=999)
        self.assertEqual(library.several(self.conn), [])  # it would say what the other one has
        people.add(self.conn, 'Robin'); kit.video(self.conn, 'a', 3, 'waiting')
        self.assertEqual([(v['id'], v['people'], v['size']) for v in library.several(self.conn)], [('a', 3, 5), ('b', 2, 9), ('c', 2, 9)])
        self.assertEqual(library.several(self.conn, 1), [{'id': 'a', 'title': 'Video a', 'channel': 'Channel A', 'size': 5, 'people': 3}])
        self.assertEqual([library.on_storage(self.conn, vid) for vid in ('a', 'b', 'mine', 'nothing')], [True, True, False, False])
        library.remove(self.conn, ME, ['mine']); library.settle(self.conn)
        self.assertTrue(library.on_storage(self.conn, 'mine'))

    def test_the_bin_follows_the_lists(self):
        kit.video(self.conn, 'v', ME); kit.video(self.conn, 'v', NOOR, 'rejected')
        library.remove(self.conn, ME, ['v'])
        self.assertEqual(library.settle(self.conn, ['v']), [])
        self.assertEqual(self.file(), ('Channel A/v.mp4', False))
        library.remove(self.conn, NOOR, ['v']); library.settle(self.conn, ['another'])
        self.assertEqual(self.file(), ('Channel A/v.mp4', False))  # not asked about
        library.settle(self.conn, ['v'])
        since = self.conn.execute('SELECT bin_since FROM videos').fetchone()[0]
        self.assertAlmostEqual(kit.age(since), 0, delta=5)
        library.settle(self.conn)
        self.assertEqual(self.conn.execute('SELECT bin_since FROM videos').fetchone()[0], since)  # the days go on counting
        self.assertEqual(downloads.want(self.conn, NOOR, stub('v'), 'UCa', 10), 'active')
        self.assertEqual(self.file(), ('Channel A/v.mp4', False))

    def test_facts_nobody_needs_go(self):
        for state in ('wanted', 'active', 'rejected', 'waiting', 'removed', 'gone', 'skipped'):
            kit.video(self.conn, state, ME, state, file=False)
        kit.video(self.conn, 'nobodys', None, file=False); kit.video(self.conn, 'in the bin', None)
        kit.fill(self.conn, 'subtitle_jobs', {'video_id': 'gone'}, {'video_id': 'removed'}); self.conn.commit()
        self.assertEqual(sorted(library.settle(self.conn)), ['gone', 'nobodys', 'skipped'])
        self.assertEqual({r[0] for r in self.conn.execute('SELECT id FROM videos')}, {'wanted', 'active', 'rejected', 'waiting', 'removed', 'in the bin'})
        self.assertEqual([r[0] for r in self.conn.execute('SELECT video_id FROM subtitle_jobs')], ['removed'])

    def test_skipped_ones(self):
        for vid, person, reason in (('long', ME, 'longer than 60 min (75 min)'), ('long2', ME, 'longer than 30 min (31 min)'), ('hers', NOOR, 'longer than 60 min (75 min)'), ('short', ME, 'a Short')):
            kit.video(self.conn, vid, person, 'skipped', file=False, reason=reason, channel_id='UCb' if vid == 'long2' else 'UCa', since=kit.ago(days=3))
        downloads.skip(self.conn, 'private', 'Private video', 'UCa')
        ids = lambda person: [r['video_id'] for r in library.skipped(self.conn, person)]  # noqa: E731
        # What YouTube gives nobody is for who looks after the server.
        self.assertEqual((ids(ME), ids(NOOR)), (['private', 'short', 'long2', 'long'], ['hers']))
        self.assertEqual(set(library.skipped(self.conn, ME)[0]), {'video_id', 'reason', 'channel_id', 'created_at', 'refused'})
        self.assertEqual(library.unskip(self.conn, NOOR, vid='private'), 0)
        self.assertEqual(library.unskip(self.conn, ME, reason='longer than', cid='UCb'), 1)
        self.assertEqual(library.unskip(self.conn, ME, reason='longer than'), 1)
        self.assertEqual(library.unskip(self.conn, ME, vid='private'), 1)
        self.assertEqual((ids(ME), ids(NOOR)), (['short'], ['hers']))
        self.assertEqual(library.unskip(self.conn, ME), 1)
        self.assertEqual((ids(ME), ids(NOOR), self.line('short')), ([], ['hers'], None))
