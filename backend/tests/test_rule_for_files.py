"""A file is there exactly when a list keeps it or its days in the bin are not over: people do anything, in any order."""
import random
import unittest
from collections import Counter
from datetime import datetime, timedelta, timezone
from unittest import mock

import asking
import downloads
import following
import kit
import library
import people
import schema
import wastebin

backend = kit.backend
CHANNELS, EACH, STEPS = ('UC0', 'UC1', 'UC2', 'UC3'), 15, 1500
VIDEOS = {f'{cid[2:]}v{n:02d}': cid for cid in CHANNELS for n in range(EACH)}


class Cut(Exception):
    """The power goes."""


class World:
    """The library with people who do things, and next to it what should be there: a list of files, and since when nobody keeps them."""

    def __init__(self, test, seed):
        self.test, self.dice = test, random.Random(seed)
        self.conn = kit.empty_library(test)
        self.conn.execute('PRAGMA synchronous=OFF')
        self.names = (f'Person {n}' for n in range(10_000))
        self.people = [1, *(people.add(self.conn, next(self.names)) for _ in range(2))]
        self.conn.execute("UPDATE people SET name = 'Admin', password = 'x' WHERE id = 1"); self.conn.commit()  # an admin who can sign in stays
        self.root = backend.DOWNLOADS_DIR
        self.files = wastebin.Files(self.root, backend.STORYBOARD_DIR, backend.THUMBS_DIR)
        self.clock, self.days = datetime.now(timezone.utc), 7
        self.running = {}  # what a worker is busy with
        self.there, self.let_go = {}, {}  # path per video; the moment the last list let go
        self.done = Counter()

    # ── What people do ──

    def lines(self, *states, person=None):
        """Videos in someone's list."""
        marks = ','.join('?' * len(states))
        return [r[0] for r in self.conn.execute(f'SELECT video FROM library WHERE person = ? AND state IN ({marks}) ORDER BY video', (person or self.who, *states))]

    def some(self, found, most=3):
        return self.dice.sample(found, min(len(found), self.dice.randint(1, most)))

    def follow(self):
        following.follow(self.conn, self.who, {'id': self.dice.choice(CHANNELS), 'name': 'x'})

    def leave(self):
        cid = self.dice.choice(CHANNELS)
        self.stop(library.leave(self.conn, self.who, cid, keep=self.dice.random() < .5))
        following.unfollow(self.conn, self.who, cid)

    def check(self):
        followed = [c['id'] for c in following.channels(self.conn, self.who) if c['id'] in CHANNELS]
        if followed:
            cid, known = self.dice.choice(followed), library.known(self.conn, self.who)
            for vid in self.some([v for v, c in VIDEOS.items() if c == cid and v not in known] or ['']):
                self.want(vid, cid, 0)

    def want(self, vid, cid, priority):
        if vid:
            has = vid in self.there
            self.test.assertEqual(downloads.want(self.conn, self.who, {'id': vid}, cid, priority), 'active' if has else 'wanted')
            self.done['shared' if has else 'asked'] += 1

    def by_link(self):
        vid = self.dice.choice(list(VIDEOS))
        self.want(vid, self.dice.choice(['uncategorized', VIDEOS[vid]]), 10)

    def take_back(self):
        for vid in self.some(self.lines('removed', 'gone') or ['']):
            self.want(vid, VIDEOS.get(vid), 10)

    def undo(self):
        for vid in self.some(self.lines('removed') or ['']):
            if vid:
                self.test.assertEqual(library.take_back(self.conn, self.who, vid), vid in self.there)
                self.done['undone' if vid in self.there else 'not there any more'] += 1

    def add_what_is_there(self):
        cid = self.dice.choice(CHANNELS)
        if following.follow(self.conn, self.who, {'id': cid, 'name': 'x', 'download_mode': 'latest'}):
            vids = library.ready(self.conn, self.who, cid, {'skip_shorts': False, 'max_video_duration': 0})
            self.test.assertLessEqual(set(vids), set(self.there))
            self.test.assertEqual(sorted(library.take(self.conn, self.who, cid, vids)), sorted(vids))
            self.done['taken'] += len(vids)

    def send(self):
        for vid in self.some(self.lines('active')):
            to = self.dice.choice([p for p in self.people if p != self.who])
            new = vid not in self.lines('active', 'rejected', person=to)
            self.test.assertEqual(library.send(self.conn, self.who, to, vid, 'Look'), new)
            self.done['sent'] += 1

    def open(self):
        for (vid,) in self.conn.execute("SELECT video FROM library WHERE person = ? AND sent_at != '' LIMIT 2", (self.who,)).fetchall():
            library.opened(self.conn, self.who, vid)

    def ask(self):
        vid = self.dice.choice(list(VIDEOS))
        if vid not in self.there and vid not in self.lines('wanted'):  # else nobody asks
            asking.ask(self.conn, self.who, 'video', vid, {'name': vid, 'channel': VIDEOS[vid]})
            self.test.assertNotIn(vid, self.lines('wanted'), 'wanted before the answer')

    def answer(self):
        for q in self.some(asking.waiting(self.conn)):
            what, vid, person = self.dice.choice(['no', 'yes', 'yes']), q['subject'], q['who']['id']
            did = asking.answer(self.conn, q['id'], 1, what)
            self.test.assertEqual(did['next'], '' if what == 'no' else 'sort' if vid in self.there else 'download')
            self.test.assertEqual(vid in self.lines('active', 'wanted', person=person), what == 'yes')
            self.done['said ' + what] += 1

    def goes(self):
        """Somebody is removed, and somebody new comes."""
        who = self.dice.choice(self.people[1:])
        self.stop(people.remove(self.conn, who)[1])
        self.people[self.people.index(who)] = people.add(self.conn, next(self.names))
        self.done['left'] += 1

    def unskip(self): library.unskip(self.conn, self.who)
    def remove(self): library.remove(self.conn, self.who, self.some(self.lines('active', 'rejected'), 5))
    def reject(self): library.reject(self.conn, self.who, self.some(self.lines('active')))
    def unreject(self): library.unreject(self.conn, self.who, self.some(self.lines('rejected')))

    def judge(self):
        """Some wait for a grown-up, who then says yes or no."""
        for vid in self.some(self.lines('active')):
            with schema.step(self.conn):
                self.conn.execute("UPDATE library SET state = 'waiting' WHERE person = ? AND video = ?", (self.who, vid)); library.settle(self.conn)
            self.test.assertEqual(library.facts(self.conn, vid)['bin_since'], '')
            yes = self.dice.random() < .5
            self.test.assertTrue((library.show if yes else library.pass_over)(self.conn, self.who, vid)); self.test.assertEqual(library.line(self.conn, self.who, vid)['state'], 'active' if yes else 'skipped')
            self.done['shown' if yes else 'passed over'] += 1

    def forget(self):
        for vid in self.some(self.lines('removed')):
            self.test.assertTrue(library.forget(self.conn, self.who, vid))

    def cancel(self):
        for vid in self.some(self.lines('wanted')):
            if downloads.cancel(self.conn, self.who, vid) == 'stop':
                self.stop([vid])

    def stop(self, vids):
        for vid in vids:
            self.running[vid] = 'stopping'

    def refuse(self):
        for vid in self.some(self.lines('wanted'), 1):
            downloads.refuse(self.conn, self.who, vid, 'a Short')
            if vid in self.running and not any(vid in self.lines('wanted', person=p) for p in self.people):
                self.stop([vid])

    # ── What the server does ──

    def start(self):
        for _ in range(3):
            job = downloads.take(self.conn, busy=list(self.running))
            if job:
                vid = job['video_id']
                self.test.assertNotIn(vid, self.there, 'downloaded although it was there')
                wastebin.finish(self.conn, self.files, vid)
                self.test.assertEqual([p for p in self.root.rglob('*.mp4') if p.stem == vid], [])
                self.running[vid] = 'running'

    def ends(self, kind=None):
        """One that runs; one that has to stop ends too, sometimes with its file."""
        found = sorted(v for v, how in self.running.items() if not kind or how == kind)
        return self.dice.choice(found) if found else None

    def arrive(self):
        for _ in range(2):
            vid = self.ends()
            if vid:
                path = f'{VIDEOS[vid]}/{self.dice.choice("ab")}/{vid}.mp4'
                (self.root / path).parent.mkdir(parents=True, exist_ok=True)
                (self.root / path).write_bytes(b'new')
                waiting = [p for p in sorted(self.people) if vid in self.lines('wanted', person=p)]
                self.test.assertEqual(downloads.arrive(self.conn, {'id': vid, 'channel_id': VIDEOS[vid], 'file_path': path, 'downloaded_at': schema.now(), 'size': 3}), waiting)
                del self.running[vid]
                self.there[vid] = path
                self.done['arrived' if waiting else 'arrived for nobody'] += 1

    def fail(self):
        vid = self.ends()
        if vid:
            how = self.running.pop(vid)
            if how == 'running':
                downloads.put_off(self.conn, vid, 'HTTP Error 429') if self.dice.random() < .7 else downloads.give_up(self.conn, vid, self.dice.choice(['', 'Private video']))

    def empty_bin(self):
        some = self.dice.choice([None, self.some(sorted(self.let_go)) or ['']])
        for vid in wastebin.empty(self.conn, self.files, some, in_use=lambda vid: False):
            del self.there[vid], self.let_go[vid]
            self.done['emptied by hand'] += 1

    def day(self): self.clock += timedelta(days=1)
    def other_days(self): self.days = self.dice.choice([0, 1, 7, 7, 7])

    def file_lost(self):
        if self.there:
            vid = self.dice.choice(sorted(self.there))
            (self.root / self.there.pop(vid)).unlink(); self.let_go.pop(vid, None)
            library.remove_for_all(self.conn, vid)

    def disk_full(self):
        freed = wastebin.free_up(self.conn, self.files, need := self.dice.randint(1, 9), in_use=lambda vid: False)
        oldest = sorted(self.let_go, key=lambda v: (self.let_go[v], v))
        gone = [v for v in oldest if not (self.root / self.there[v]).exists()]
        self.test.assertEqual(gone, oldest[:len(gone)])
        self.test.assertTrue(freed >= need or gone == oldest)
        for vid in gone:
            del self.there[vid], self.let_go[vid]
            self.done['freed'] += 1

    def restart(self):
        """In the middle of emptying the bin, and of downloads."""
        self.remove(); self.days = 0
        library.settle(self.conn)
        with mock.patch.object(wastebin.Files, 'delete', side_effect=Cut):
            try:
                wastebin.sweep(self.conn, self.files, days=0, in_use=lambda vid: False, now=self.clock)
            except Cut:
                self.done['cut off'] += 1
        self.running.clear()
        downloads.recover(self.conn)
        wastebin.finish(self.conn, self.files)

    ALL = ((follow, reject, cancel, disk_full, empty_bin) * 2 + (leave, unreject, unskip, forget, refuse, day, other_days, file_lost, restart, fail, goes, open, judge)
           + (ask, answer, send, undo, add_what_is_there) * 3 + (check,) * 6 + (by_link, take_back) * 4 + (remove, start) * 5 + (arrive,) * 7)

    # ── After every step ──

    def step(self):
        self.clock += timedelta(seconds=1)
        self.who = self.dice.choice(self.people)
        action = self.dice.choice(self.ALL)
        with mock.patch.object(schema, 'now', lambda: self.clock.isoformat()):
            action(self)
            binned = self.conn.execute(f"SELECT id FROM videos WHERE bin_since != '' AND {library.KEPT}").fetchall()
            self.test.assertEqual([r[0] for r in binned], [], 'someone has it, and it is in the bin')
            self.settle()
            library.settle(self.conn)
            wastebin.sweep(self.conn, self.files, days=self.days, in_use=lambda vid: False, now=self.clock)
        self.look()
        return action.__name__

    def settle(self):
        """What should be there now, worked out from the lists alone."""
        kept = {r[0] for r in self.conn.execute("SELECT video FROM library WHERE state IN ('active', 'rejected')")}
        for vid in list(self.there):
            if vid in kept:
                self.let_go.pop(vid, None)
            elif self.clock - self.let_go.setdefault(vid, self.clock) >= timedelta(days=self.days):
                del self.there[vid], self.let_go[vid]
                self.done['emptied'] += 1

    def look(self):
        equal = self.test.assertEqual
        on_disk = {str(p.relative_to(self.root)) for p in self.root.rglob('*.mp4')}
        equal(on_disk, set(self.there.values()), 'files that are there / that should be')
        equal({r[0]: r[1] for r in self.conn.execute("SELECT id, file_path FROM videos WHERE file_path != ''")}, self.there)
        equal({r[0] for r in self.conn.execute("SELECT id FROM videos WHERE bin_since != ''")}, set(self.let_go))
        equal(self.conn.execute('SELECT COUNT(*) FROM leftovers').fetchone()[0], 0)
        lines = self.conn.execute('SELECT person, video, state FROM library').fetchall()
        equal([tuple(r) for r in lines if r[2] in ('active', 'rejected') and r[1] not in self.there], [], 'someone has it, without a file')
        wanted = {r[1] for r in lines if r[2] == 'wanted'}
        equal(wanted, {r[0] for r in self.conn.execute('SELECT video_id FROM downloads')}, 'lines and rows')
        equal(wanted & set(self.there), set(), 'wanted, and it is there')
        equal([r[1] for r in lines if r[2] == 'removed' and not self.conn.execute('SELECT 1 FROM videos WHERE id = ?', (r[1],)).fetchone()], [], 'a grey card without facts')
        equal({r[0] for r in self.conn.execute("SELECT id FROM videos WHERE file_path = ''")} - {r[1] for r in lines if r[2] in ('wanted', 'removed')}, set(), 'facts nobody needs')
        self.done.update({r[2] for r in lines})


class RuleForFilesTests(unittest.TestCase):
    def test_a_file_is_there_exactly_when_it_should_be(self):
        for seed in range(4):
            world, trail = World(self, seed), []
            for n in range(STEPS):
                try:
                    trail.append(world.step())
                except AssertionError as e:
                    raise AssertionError(f'seed {seed}, step {n}, after {" ".join(trail[-6:])} and the last one: {e}') from None
            # Otherwise it would not say much.
            seen = {k: world.done[k] for k in ('asked', 'shared', 'arrived', 'arrived for nobody', 'emptied', 'freed', 'cut off', 'undone', 'not there any more', 'taken', 'sent', 'said yes', 'said no', 'left', 'emptied by hand', 'removed', 'gone', 'skipped', 'rejected')}
            self.assertGreater(min(seen.values()), 5, seen)


if __name__ == '__main__':
    unittest.main()
