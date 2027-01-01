import os
import unittest
from pathlib import Path
from unittest import mock

import cleaning
import downloads
import following
import kit
import library
import people
import playlists
import rules
import watching

backend = kit.backend
ME, GB = 1, 1024 ** 3


class Cleaned(unittest.TestCase):
    """Two people who both follow the channel UCa."""

    def setUp(self):
        self.conn = kit.empty_library(self)
        self.noor = people.add(self.conn, 'Noor')
        for who in (ME, self.noor):
            following.follow(self.conn, who, {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/@a'})
            following.singles(self.conn, who)

    def video(self, vid, *who, **facts):
        for person in who or (ME,):
            kit.video(self.conn, vid, person, **facts)

    def wishes(self, who=ME, cid='UCa', **wishes):
        following.change(self.conn, who, cid, wishes)

    def settings(self, who=ME, **more):
        people.save_settings(self.conn, who, {**people.settings(self.conn, who), **more})

    def pick(self, job, who=ME, **more):
        return job(self.conn, who, {**people.settings(self.conn, who), **more})


class PickTests(Cleaned):
    def test_days_of_the_channel_or_else_the_general_ones(self):
        following.follow(self.conn, ME, {'id': 'UCb', 'name': 'B'}); following.follow(self.conn, ME, {'id': 'UCc', 'name': 'C'})
        self.wishes(cid='UCb', auto_delete_days=7); self.wishes(cid='UCc', auto_delete_days=0)
        for cid in ('UCa', 'UCb', 'UCc', 'uncategorized', 'UCgone'):
            for days in (1, 8, 31):
                self.video(f'{cid} {days}', channel_id=cid, downloaded_at=kit.ago(days=days, seconds=9))
        self.assertEqual(self.pick(cleaning.old), ['UCb 31', 'UCb 8'])
        self.assertEqual(self.pick(cleaning.old, auto_delete_days=30), ['UCa 31', 'UCb 31', 'UCb 8', 'UCgone 31', 'uncategorized 31'])
        self.assertEqual(self.pick(cleaning.old, self.noor, auto_delete_days=1), [])

    def test_days_count_from_when_it_came_into_this_list(self):
        self.video('v', ME, self.noor, downloaded_at=kit.ago(days=100))
        self.conn.execute('UPDATE library SET added = ? WHERE person = ?', (kit.ago(days=2), self.noor)); self.conn.commit()
        self.assertEqual([self.pick(cleaning.old, who, auto_delete_days=30) for who in (ME, self.noor)], [['v'], []])

    def test_only_what_is_there_has_an_age(self):
        old = kit.ago(days=50)
        for state in ('active', 'rejected', 'removed', 'wanted', 'gone'):
            self.video(state, state=state, downloaded_at=old)
        self.video('nobodyknows', added=''); self.video('odd', added='yesterday'); self.video('no zone', added=old[:19])
        self.assertEqual(self.pick(cleaning.old, auto_delete_days=30), ['active', 'no zone', 'rejected'])

    def over(self, who=ME, sizes=None):
        return cleaning.over_limit(self.conn, who, lambda path: (sizes or {}).get(os.path.basename(path)[:-4], GB))

    def test_keep_the_last_ones(self):
        self.video('b', upload_date='20261202'); self.video('a', upload_date='20261201', state='rejected'); self.video('d', upload_date='', downloaded_at='2026-12-04T10:00:00+00:00')
        self.video('c', upload_date='20261203'); self.video('gone', upload_date='20261209', state='removed'); self.video('single', channel_id='uncategorized')
        self.assertEqual(self.over(), {})
        self.wishes(keep_last_n=2); self.wishes(cid='uncategorized', keep_last_n=0, max_storage_gb=0.001)
        self.assertEqual(self.over(), {'UCa': ['b', 'a']})
        self.wishes(keep_last_n=9)
        self.assertEqual(self.over(), {})
        self.assertEqual(self.over(self.noor), {})

    def test_the_most_space_of_a_channel(self):
        for n in range(1, 6): self.video(f'v{n}', ME, self.noor, upload_date=f'2026120{n}')
        self.wishes(max_storage_gb=3)
        self.assertEqual(self.over(), {'UCa': ['v1', 'v2']})
        self.wishes(keep_last_n=4)
        self.assertEqual(self.over(sizes={'v5': 2 * GB}), {'UCa': ['v1', 'v2', 'v3']})
        self.assertEqual(self.over(sizes={'v5': 9 * GB}), {'UCa': ['v1', 'v2', 'v3', 'v4', 'v5']})
        self.assertEqual(self.over(self.noor), {})

    def watch(self, vid, who=ME, *, seconds=300, days=10):
        watching.set_time(self.conn, who, vid, seconds)
        self.conn.execute('UPDATE watch_progress SET updated_at = ? WHERE person = ? AND video_id = ?', (kit.ago(days=days), who, vid)); self.conn.commit()

    def test_watched_to_the_end(self):
        for vid in ('end', 'half', 'just now', 'later', 'listed', 'kept', 'hers'): self.video(vid, ME, self.noor)
        self.video('live', duration=0); self.video('rejected', state='rejected'); self.video('removed', state='removed')
        for vid in ('end', 'later', 'listed', 'kept', 'live', 'rejected', 'removed'): self.watch(vid)
        self.watch('half', seconds=280); self.watch('just now', days=1); self.watch('hers', self.noor); self.watch('kept', self.noor)
        watching.later(self.conn, ME, 'later', 'today'); playlists.put_in(self.conn, ME, playlists.make(self.conn, ME, 'List')['id'], ['listed'])
        rules.make_rule(self.conn, ME, name='Keep', pattern='video kept', action='keep')
        watching.later(self.conn, self.noor, 'end', 'today'); playlists.put_in(self.conn, self.noor, playlists.make(self.conn, self.noor, 'Hers')['id'], ['end'])  # what she saves does not hold mine
        self.assertEqual(self.pick(cleaning.watched), [])
        self.assertEqual(self.pick(cleaning.watched, smart_retention_days=5), ['end'])
        self.assertEqual(sorted(self.pick(cleaning.watched, smart_retention_days=5, smart_retention_protect_liked=False)), ['end', 'later', 'listed'])
        self.assertEqual(sorted(self.pick(cleaning.watched, self.noor, smart_retention_days=5)), ['hers', 'kept'])  # my rule and my lists are not hers

    def test_what_was_kept_from_a_removed_channel_stays(self):
        for vid in ('old', 'watched', 'no'): self.video(vid, downloaded_at=kit.ago(days=100), state='rejected' if vid == 'no' else 'active', since=kit.ago(days=9))
        self.video('by link', channel_id='uncategorized', downloaded_at=kit.ago(days=100)); self.watch('watched')
        rule = dict(auto_delete_days=30, smart_retention_days=5, rejected_retention_days=5)
        picked = lambda: [sorted(self.pick(job, **rule)) for job in (cleaning.old, cleaning.watched, cleaning.long_rejected)]  # noqa: E731
        self.assertEqual(picked(), [['by link', 'no', 'old', 'watched'], ['watched'], ['no']])
        library.leave(self.conn, ME, 'UCa', keep=True)
        self.assertEqual(picked(), [['by link'], [], ['no']])  # rejecting is a wish of its own
        library.reject(self.conn, ME, ['old']); library.unreject(self.conn, ME, ['old'])
        self.assertEqual(picked()[0], ['by link'])
        library.remove(self.conn, ME, ['old']); library.give(self.conn, ME, 'old', 'uncategorized', added=kit.ago(days=100))
        self.assertEqual(picked()[0], ['by link', 'old'])  # deleted and taken back: a video like any other

    def test_what_somebody_sent_stays_until_it_is_opened(self):
        for vid, day in (('new', '20261203'), ('newer', '20261204'), ('sent', '20200101')):
            self.video(vid, ME, upload_date=day)
        for vid in ('new', 'newer'):
            self.video(vid, self.noor)
        library.send(self.conn, ME, self.noor, 'sent', 'Look'); self.wishes(self.noor, keep_last_n=1)
        self.watch('sent', self.noor)
        limit = lambda: cleaning.over_limit(self.conn, self.noor, lambda path: 1)  # noqa: E731
        seen = lambda: self.pick(cleaning.watched, self.noor, smart_retention_days=5)  # noqa: E731
        self.assertEqual((limit(), seen()), ({'UCa': ['new']}, []))
        # One they had for long already counts from the day it was sent.
        self.conn.execute('UPDATE library SET added = ? WHERE person = ? AND video = ?', (kit.ago(days=60), self.noor, 'sent'))
        old = lambda: self.pick(cleaning.old, self.noor, auto_delete_days=30)  # noqa: E731
        self.assertEqual(old(), [])
        self.conn.execute('UPDATE library SET sent_at = ? WHERE person = ? AND video = ?', (kit.ago(days=31), self.noor, 'sent'))
        self.assertEqual(old(), ['sent'])
        library.opened(self.conn, self.noor, 'sent')
        self.assertEqual((limit(), seen(), old()), ({'UCa': ['new', 'sent']}, ['sent'], ['sent']))

    def test_long_rejected(self):
        for vid, days in (('old', 9), ('new', 1)): self.video(vid, ME, state='rejected', since=kit.ago(days=days), downloaded_at=kit.ago(days=90))
        self.video('active', since=kit.ago(days=9)); self.video('nobodyknows', state='rejected', since=''); self.video('hers', self.noor, state='rejected', since=kit.ago(days=9))
        self.assertEqual(self.pick(cleaning.long_rejected), [])
        self.assertEqual(self.pick(cleaning.long_rejected, rejected_retention_days=5), ['old'])
        self.assertEqual(self.pick(cleaning.long_rejected, self.noor, rejected_retention_days=5), ['hers'])


class JobTests(Cleaned):
    """The four jobs as the server runs them."""
    long_ago = kit.ago(days=60)

    def setUp(self):
        super().setUp()
        # What the jobs look at is the same for both; only what each of them has set differs.
        for vid in ('finished', 'rejected', 'aged', 'second', 'first'):
            self.video(vid, ME, self.noor, state='rejected' if vid == 'rejected' else 'active', upload_date={'second': '20200101', 'first': '20261209'}.get(vid, '20261201'),
                       channel_id='uncategorized' if vid in ('finished', 'rejected') else 'UCa', since=self.long_ago, downloaded_at=self.long_ago if vid == 'aged' else kit.ago(days=1))
        for who in (ME, self.noor): PickTests.watch(self, 'finished', who)

    def run_jobs(self):
        for job in (backend._smart_retention, backend._auto_delete_rejected, backend._auto_delete_old_videos, backend._enforce_channel_retention):
            job()

    def clean(self, who):
        self.settings(who, smart_retention_days=5, rejected_retention_days=5, auto_delete_days=30)
        self.wishes(who, keep_last_n=1)

    def states(self, who):
        return {vid: (state, (backend.DOWNLOADS_DIR / f'Channel A/{vid}.mp4').exists()) for vid, state in library.states(self.conn, who).items()}

    def test_nothing_goes_without_a_setting(self):
        before = [self.states(who) for who in (ME, self.noor)]
        self.run_jobs()
        self.assertEqual([self.states(who) for who in (ME, self.noor)], before)

    def test_my_job_leaves_your_video(self):
        hers = self.states(self.noor)
        self.clean(ME); self.run_jobs()
        self.assertEqual({vid: s for vid, (s, _) in self.states(ME).items()}, {'finished': 'rejected', 'rejected': 'removed', 'aged': 'removed', 'second': 'removed', 'first': 'active'})
        self.assertEqual(self.states(self.noor), hers)  # with all five files
        said = lambda who: [r['message'] for r in self.conn.execute('SELECT message FROM activity_log WHERE person = ? ORDER BY id', (who,))]  # noqa: E731
        self.assertEqual((said(ME), said(self.noor)), (['Smart retention archived 1 watched video(s)', "Retention removed 1 video(s) from 'Channel A'"], []))
        self.clean(self.noor); self.run_jobs()
        self.assertEqual(self.states(self.noor), {'finished': ('rejected', True), 'rejected': ('removed', False), 'aged': ('removed', False), 'second': ('removed', False), 'first': ('active', True)})

    def test_what_is_being_watched_stays(self):
        self.clean(ME)
        with mock.patch.object(backend, '_in_use', side_effect=lambda vid: vid in ('aged', 'second', 'rejected')):
            self.run_jobs()
        self.assertEqual({vid: s for vid, (s, _) in self.states(ME).items()}, {'finished': 'rejected', 'rejected': 'rejected', 'aged': 'active', 'second': 'active', 'first': 'active'})

    def test_deleting_by_hand_works_at_once(self):
        self.conn.execute('DELETE FROM library WHERE person = ?', (self.noor,)); self.conn.commit()
        watching.set_time(self.conn, ME, 'second', 30)
        self.assertTrue(backend._in_use('second'))
        backend.app.test_client().delete('/api/videos/second', headers=kit.KEY)
        self.assertEqual(self.states(ME)['second'], ('removed', False))


class BinTests(Cleaned):
    """With days in the bin, as from the second person on."""

    def setUp(self):
        super().setUp()
        self.settings(bin_days=7)
        self.video('v', ME, self.noor, title='Boats')
        self.file = backend.DOWNLOADS_DIR / 'Channel A/v.mp4'
        self.client = backend.app.test_client()

    def ask(self, method, path, **kw):
        return self.client.open('/api' + path, method=method, headers=kit.KEY, **kw).get_json()

    def drop_all(self):
        self.ask('DELETE', '/videos/v'); library.remove(self.conn, self.noor, ['v']); backend._tidy()

    def in_the_bin_for(self, **time):
        self.conn.execute("UPDATE videos SET bin_since = ? WHERE bin_since != ''", (kit.ago(**time),)); self.conn.commit()

    def test_taking_back_out_of_the_bin(self):
        self.drop_all()
        self.assertEqual((self.ask('GET', '/watch/v')['ghost'], self.file.exists()), (True, True))
        self.in_the_bin_for(days=6); backend._tidy()
        with mock.patch.object(backend, 'fetch_video_stub', side_effect=AssertionError('asks YouTube')):
            self.assertEqual(self.ask('POST', '/videos/v/restore'), {'ok': True, 'there': True})
        card = self.ask('GET', '/watch/v')
        self.assertEqual((card['ghost'], card['file_path'], downloads.rows(self.conn)), (False, 'Channel A/v.mp4', []))
        self.in_the_bin_for(days=99); backend._tidy()
        self.assertTrue(self.file.exists())

    def test_after_its_days_it_goes(self):
        self.drop_all(); self.in_the_bin_for(days=7, minutes=1); backend._tidy()
        self.assertFalse(self.file.exists())
        self.assertTrue(self.ask('GET', '/watch/v')['ghost'])
        self.ask('POST', '/videos/v/remove'); self.assertEqual(kit.state('v'), 'gone')
        self.assertIsNotNone(library.facts(self.conn, 'v'))  # her grey card
        library.forget(self.conn, self.noor, 'v'); backend._tidy()
        self.assertIsNone(library.facts(self.conn, 'v'))

    def test_a_full_disk_empties_the_bin_before_downloads_wait(self):
        self.drop_all(); kit.want({'id': 'new'}, 'UCa')
        self.settings(min_free_gb=10)
        with mock.patch.object(backend, '_free_gb', side_effect=lambda: 9.0 if self.file.exists() else 11.0), mock.patch.object(backend.messages, 'disk_low') as told:
            with mock.patch.object(backend, '_in_use', return_value=True):
                self.assertIsNone(backend._next_download())
            self.assertTrue(self.file.exists())
            self.assertEqual(backend._next_download()['video_id'], 'new')
        self.addCleanup(backend.remove_dl, 'new')
        self.assertFalse(self.file.exists())
        told.assert_called_once()



class CountedTests(Cleaned):
    def test_a_folder_that_can_not_be_read(self):
        """As with a wrong PUID, or a disk that is going: then that page still says the rest."""
        real = Path.iterdir
        def no(folder): return (_ for _ in ()).throw(PermissionError(13, 'Permission denied')) if folder == backend.DOWNLOADS_DIR else real(folder)  # noqa: E704
        with mock.patch.object(Path, 'iterdir', no):
            self.assertEqual([backend.app.test_client().get(f'/api/storage{at}', headers=kit.KEY).status_code for at in ('', '/status')], [200, 200])

    def test_a_file_that_goes_away_meanwhile(self):
        """A download gives its file another name just when UnTube counts."""
        folder = backend.DOWNLOADS_DIR / 'Channel A'; folder.mkdir()
        (folder / 'a.mp4').write_bytes(b'x' * 1000); (folder / 'b.mp4.part').write_bytes(b'x' * 50); (folder / 'c.mp4').write_bytes(b'x' * 24)
        real, asked = os.stat, []

        def stat(path, *a, **kw):
            if str(path).endswith('.part'):
                asked.append(path)
                if len(asked) != 1: raise FileNotFoundError(path)
            return real(path, *a, **kw)
        disk = mock.Mock(return_value={'free': 0, 'total': 0, 'used': 0, 'days_until_full': None})
        with mock.patch.object(os, 'stat', stat), mock.patch.object(backend, '_disk', disk):
            said = [backend.app.test_client().get(address, headers=kit.KEY) for address in ('/api/storage', '/api/storage/status') if asked.clear() is None]
        self.assertEqual([s.status_code for s in said], [200, 200])
        for bytes_ in (said[0].get_json()['Channel A'], disk.call_args.args[0]):
            self.assertIn(bytes_, (1024, 1074))  # with or without that one, and never without the others


class CheckedTests(Cleaned):
    """The library beside the files."""

    def admin(self, method, **more):
        return backend.app.test_client().open('/api/library/reconcile', method=method, headers=kit.KEY, **more)

    def test_without_the_disk_nobody_loses_what_they_have(self):
        """A disk that did not start leaves an empty folder behind. Then every video is without its file."""
        self.video('a', ME, self.noor); self.video('b')
        for path in backend.DOWNLOADS_DIR.rglob('*.mp4'):
            path.unlink()
        found = self.admin('GET').get_json()
        self.assertEqual((len(found['missing']), found['empty']), (2, True))
        said = self.admin('POST', json={'action': 'mark_missing_ghost'})
        self.assertEqual((said.status_code, 'not one video' in said.get_json()['error']), (409, True))
        self.assertEqual([kit.state(v) for v in 'ab'], ['active', 'active'])

    def test_when_others_are_there_it_is_gone(self):
        self.video('a', ME, self.noor); self.video('b')
        next(backend.DOWNLOADS_DIR.rglob('*a*.mp4')).unlink()
        found = self.admin('GET').get_json()
        self.assertEqual(([m['id'] for m in found['missing']], found['empty']), (['a'], False))
        self.assertEqual(self.admin('POST', json={'action': 'mark_missing_ghost'}).get_json()['affected'], 1)
        self.assertEqual([kit.state(v) for v in 'ab'], ['removed', 'active'])

    def test_a_library_without_videos_is_in_order(self):
        self.assertFalse(self.admin('GET').get_json()['empty'])


if __name__ == '__main__':
    unittest.main()
