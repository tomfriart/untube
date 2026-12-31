"""Watching together: one shares what plays, the others see the same moment. Nothing of it is kept."""
import unittest
from pathlib import Path
from unittest import mock

from flask import g

import conversions
import films
import filmstream
import messages
import people
import signing
import together
from tests import clips, kit
from tests.test_messages import Post

backend = kit.backend


class Party(unittest.TestCase):
    """Robin has a boat and a kite, and Cinema. Noor and Sam are asked, Finn is a child, Mila has only the link."""
    def setUp(self):
        self.conn = kit.empty_library(self); self.who = kit.family(self.conn); together.forget(); self.addCleanup(together.forget)
        for vid, title in (('boat', 'Restoring a rowing boat'), ('kite', 'How to sew a kite')):
            kit.fill(self.conn, 'videos', {'id': vid, 'title': title, 'channel_id': 'UCa', 'channel_name': 'Harbour Workshop', 'duration': 600, 'height': 1080, 'codec': 'h264', 'file_path': f'Harbour Workshop/{vid}.mp4'})
            kit.fill(self.conn, 'library', {'person': 1, 'video': vid, 'state': 'active', 'since': kit.ago(days=1)})
        kit.fill(self.conn, 'videos', {'id': 'secret', 'title': 'Only for Sam', 'duration': 60, 'file_path': 'x/secret.mp4'}); kit.fill(self.conn, 'library', {'person': self.who['Sam'], 'video': 'secret', 'state': 'active', 'since': kit.ago(days=1)})
        kit.film(self.conn, 1, 'f1', title='The night train', poster='p.jpg')
        self.time = 5000.0; p = mock.patch.object(together, '_now', lambda: self.time); p.start(); self.addCleanup(p.stop)
        p = mock.patch.object(messages, 'along'); self.told = p.start(); self.addCleanup(p.stop)
        self.robin, self.noor, self.sam, self.finn = (kit.client(name) for name in ('Robin', 'Noor', 'Sam', 'Finn')); self.out = kit.client()

    def ask(self, client, method, path, code=200, **json):
        r = client.open(path, method=method, json=json); self.assertEqual(r.status_code, code, r.data[:300]); return r.get_json()

    def begin(self, client=None, code=200, **how):
        """Robin starts, and the page says at once what plays."""
        got = self.ask(client or self.robin, 'POST', '/api/together', code, **{'video': 'boat', 'asked': [self.who['Noor']], 'link': True, **how})
        if code == 200:
            self.code, self.host = got['code'], got['seat']; self.says()
        return got

    def says(self, seat=None, code=200, client=None, **how):
        """What a page says each second. Without a seat it is the one of the host, in the middle of the boat."""
        if seat is None:
            how = {'video': 'boat', 'at': 100, 'paused': False, **how}; how.setdefault('n', getattr(self, 'n', 1))
        got = self.ask(client or self.out, 'POST', f'/together/{self.code}/{seat or self.host}/now', code, **how); self.n = got.get('n', 0) if code == 200 else self.n; return got

    def come(self, name='Mila', code=200, **more):
        got = self.ask(self.out, 'POST', f'/together/{self.code}/in', code, name=name, **more); return got.get('seat') if code == 200 else got

    def join(self, client=None, code=200):
        return self.ask(client or self.noor, 'POST', f'/api/together/{self.code}/in', code).get('seat')

    def later(self, seconds, *seats):
        """Time goes by, while the host and these go on saying something."""
        for _ in range(int(seconds)):
            self.time += 1; [self.says(s) for s in seats]

    def names(self, state):
        return [p['name'] for p in state['people']]

    def invited(self, client):
        return client.get('/api/changes').get_json()['together']


class StartTests(Party):
    def test_a_code_and_a_seat_that_nobody_guesses(self):
        got, other = self.begin(), None; self.assertRegex(got['code'], r'^[\w-]{22}$'); self.assertRegex(got['seat'], r'^[\w-]{22}$'); self.assertNotEqual(got['code'], got['seat'])
        other = self.begin(); self.assertNotEqual(other['code'], got['code'])

    def test_the_link_is_the_address_that_the_host_uses(self):
        def link(at):
            with backend.app.test_request_context('/', base_url=at, headers={'Origin': at}):
                g.db, g.begun = self.conn, True; return together._link('CODE')
        self.assertEqual(link('https://tube.example.com'), 'https://tube.example.com/together/CODE'); self.assertEqual(link('http://192.0.2.4:3987'), 'http://192.0.2.4:3987/together/CODE')
        people.save_server(self.conn, {'app_url': 'https://tube.example.com/#feed'}); self.assertEqual(link('http://192.0.2.4:3987'), 'https://tube.example.com/together/CODE', 'the one that works from elsewhere')
        got = self.begin(); self.assertTrue(got['link'].endswith(f"/together/{got['code']}")); self.assertEqual(self.begin(link=False)['link'], '')

    def test_what_the_host_has(self):
        self.begin(video='secret', code=404); self.begin(video='nothing', code=404); self.begin(video=7, code=404)
        self.assertEqual(self.begin(video='f1')['link'][:4], 'http'); self.begin(self.noor, 404, video='f1', asked=[1])

    def test_whom_one_asks(self):
        self.begin(asked=[], link=False, code=400); self.begin(asked='Noor', code=400)
        for nobody in (self.who['Finn'], 1, 99, 'x', True):
            self.begin(asked=[nobody], code=400)

    def test_a_child_shares_nothing(self):
        self.begin(self.finn, 403)

    def test_only_one_of_a_person(self):
        self.begin(); first, seat = self.code, self.host; self.begin(); self.assertNotEqual(self.code, first)
        r = self.out.post(f'/together/{first}/{seat}/now', json={}); self.assertEqual((r.status_code, r.get_json()['over']), (404, True))

    def test_the_admin_switches_links_off(self):
        self.begin(); mila = self.come(); people.save_server(self.conn, {'together_links': False})
        self.assertTrue(self.says(mila, 404)['over'], 'also for who is in already'); self.come('Jules', 404); self.begin(code=403); self.begin(link=False); self.assertTrue(self.join())

    def test_nothing_of_it_is_kept(self):
        before = '\n'.join(self.conn.iterdump()); self.begin(password='a secret'); self.come(password='a secret'); self.says(); self.join()
        self.assertEqual('\n'.join(self.conn.iterdump()), before)

    def test_while_nobody_signs_in(self):
        kit.alone(self.conn); r = self.out.post('/api/together', json={'video': 'boat', 'link': True, 'name': 'Robin'}, headers=kit.KEY); self.assertEqual(r.status_code, 200, r.data); self.code, self.host = r.get_json()['code'], r.get_json()['seat']
        self.assertEqual(self.names(self.says(self.come())), ['Robin', 'Mila']); self.assertEqual(self.out.post('/api/together', json={'video': 'boat', 'link': True, 'name': ' '}, headers=kit.KEY).status_code, 400)
        self.assertEqual(self.out.post('/api/together', json={'video': 'boat', 'link': True, 'name': 'Robin'}).status_code, 401)


class AskedTests(Party):
    def test_they_see_it_and_get_a_message(self):
        self.begin(); [i] = self.invited(self.noor); self.assertEqual((i['code'], i['from']['name'], i['video']['title'], i['video']['duration'], i['since']), (self.code, 'Robin', 'Restoring a rowing boat', 600, 0))
        self.assertEqual((self.invited(self.sam), self.invited(self.robin)), ([], [])); [(conn, person, ids)] = [c.args for c in self.told.call_args_list]; self.assertEqual((person, ids), (1, [self.who['Noor']]))

    def test_they_come_in(self):
        self.begin(); seat = self.join(); self.assertEqual(self.invited(self.noor), []); got = self.says(seat); self.assertEqual(self.names(got), ['Robin', 'Noor']); self.assertEqual([p['how'] for p in got['people']], ['host', 'member'])
        self.assertEqual(got['said']['what'], 'in'); self.join(self.sam, 404)

    def test_not_now(self):
        self.begin(); self.ask(self.sam, 'DELETE', f'/api/together/{self.code}'); self.assertEqual(len(self.invited(self.noor)), 1)
        self.ask(self.noor, 'DELETE', f'/api/together/{self.code}'); self.assertEqual(self.invited(self.noor), []); self.join(code=404)

    def test_who_was_asked_and_is_not_here_yet(self):
        self.begin(asked=[self.who['Noor'], self.who['Sam']]); mila = self.come(); self.assertEqual([p['name'] for p in self.says()['asked']], ['Noor', 'Sam']); self.assertNotIn('asked', self.says(mila))
        self.join(); self.assertEqual([p['name'] for p in self.says()['asked']], ['Sam'])

    def test_faces_only_for_who_may_see_them(self):
        self.conn.execute('UPDATE people SET photo = 7'); self.begin(); noor, mila = self.join(), self.come()
        self.assertEqual([(p['photo'], p['person']) for p in self.says(noor)['people']], [(7, 1), (7, self.who['Noor']), (0, 0)]); self.assertEqual([(p['photo'], p['person']) for p in self.says(mila)['people']], [(0, 0)] * 3)


class LinkTests(Party):
    def about(self, code=200):
        return self.ask(self.out, 'GET', f'/together/{self.code}/about', code)

    def test_who_shares_what(self):
        self.begin(); got = self.about(); self.assertEqual((got['from']['name'], got['from']['photo'], got['password'], got['video']['title']), ('Robin', 0, False, 'Restoring a rowing boat'))

    def test_with_a_password_it_does_not_say_what(self):
        self.begin(password='kelp'); got = self.about(); self.assertTrue(got['password']); self.assertNotIn('video', got)

    def test_it_looks_as_an_admin_wants_the_first_page_to_look(self):
        self.begin(); self.assertNotIn('look', self.about()); kit.save_settings({**kit.settings(), 'door_skin': 'glass', 'door_theme': 'dark', 'door_accent': 'teal'})
        self.assertEqual(self.about()['look'], {'skin': 'glass', 'theme': 'dark', 'accent': 'teal'})

    def test_not_without_a_link(self):
        self.begin(link=False); self.assertTrue(self.about(404)['over']); self.come(code=404)

    def test_a_name(self):
        self.begin()
        for bad in ('', '   ', 'x' * 41, None, '\u200b'):
            self.come(bad, 400)
        self.come('Mila'); self.come('mila ', 409); self.come('Robin', 409); self.assertTrue(self.come('Jules'))

    def test_the_password(self):
        self.begin(password=' kelp '); self.assertEqual(self.come(code=403)['left'], 4); self.come(password='Kelp', code=403); self.assertTrue(self.come(password='kelp'))
        for _ in range(4):
            self.come('Jules', 403, password='no')
        self.come('Jules', 429, password='no'); self.assertGreater(self.come('Jules', 429, password='kelp')['wait'], 0, 'nor with the right one')

    def test_the_password_is_nowhere(self):
        self.begin(password='kelp'); self.assertNotIn('kelp', repr(vars(together._parties[self.code]))); self.assertNotIn('kelp', str(self.says()))

    def test_eight(self):
        self.begin(); seats = [self.come(f'Guest {n}') for n in range(7)]; self.assertTrue(self.come('One more', 409)['full']); self.join(code=409)
        self.ask(self.out, 'POST', f'/together/{self.code}/{seats[0]}/out'); self.assertTrue(self.come('One more'))

    def test_another_code_is_nothing(self):
        self.begin(); self.code = 'x' * 22; self.about(404); self.come(code=404); self.assertEqual(self.out.get('/together/short/about').status_code, 404)

    def test_another_website_can_not_do_it(self):
        self.begin(); self.assertEqual(self.out.post(f'/together/{self.code}/in', json={'name': 'Mila'}, headers={'Origin': 'https://elsewhere.example'}).status_code, 403)

    def test_nothing_of_it_stays_in_a_browser(self):
        self.begin(); self.assertEqual(self.out.get(f'/together/{self.code}/about').headers['Cache-Control'], 'no-store')


class WayTests(Post, Party):
    """A page to sign in, before UnTube, stops whoever opens a link. Who shares hears that before it is sent."""
    def setUp(self):
        super().setUp(); self.at = self.post_office()

    def way(self, address, code=200, client=None, **how):
        people.save_server(self.conn, {'app_url': address}); self.conn.commit(); r = (client or self.noor).get('/api/together/way', **how); self.assertEqual(r.status_code, code); return r.get_json()

    def test_what_untube_itself_says(self):
        self.assertEqual(self.ask(self.out, 'GET', '/together/try'), {'links': True})

    def test_a_page_to_sign_in(self):
        for path in ('elsewhere', 'forbidden', 'plain'):
            with self.subTest(path):
                self.assertEqual(self.way(f'{self.at}/{path}'), {'links': 'kept out', 'at': self.at.removeprefix('http://')}); self.assertEqual(self.got[-1][::2], (f'/{path}/together/try', 'GET'))

    def test_all_is_well(self):
        self.assertEqual(self.way(self.at + '/untube/')['links'], 'fine')

    def test_it_can_not_be_seen_from_here(self):
        for address in (self.at + '/nowhere/', 'http://127.0.0.1:9/', ''):
            with self.subTest(address):
                self.assertEqual(self.way(address)['links'], 'unknown')

    def test_only_the_address_of_an_admin_is_asked(self):
        self.assertEqual(self.way('https://127.0.0.1:9', headers={'Origin': self.at, 'X-Forwarded-Host': self.at.removeprefix('http://')}), {'links': 'unknown', 'at': '127.0.0.1:9'}); self.assertEqual(self.got, [])

    def test_not_for_a_child(self):
        self.way(self.at + '/plain/', 403, self.finn); self.assertEqual(self.got, [])


class ClockTests(Party):
    """The player of the host is the clock."""
    def test_it_goes_on_between_two_words(self):
        self.begin(); mila = self.come(); self.time += 3; got = self.says(mila); self.assertEqual((got['at'], got['paused'], got['waits'], got['looking'], got['rate'], got['video']['id']), (103, False, False, False, 1, 'boat'))
        self.says(at=104); self.assertEqual(self.says(mila)['at'], 104)

    def test_it_rests(self):
        self.begin(); mila = self.come(); self.says(paused=True); self.time += 3; got = self.says(mila); self.assertEqual((got['at'], got['paused']), (100, True))
        self.says(waits=True); self.time += 3; got = self.says(mila); self.assertEqual((got['at'], got['paused'], got['waits']), (100, False, True))

    def test_the_speed_of_the_host(self):
        self.begin(); mila = self.come(); self.says(rate=1.5); self.time += 4; got = self.says(mila); self.assertEqual((got['at'], got['rate']), (106, 1.5))

    def test_never_past_the_end(self):
        self.begin(); mila = self.come(); self.says(at=598); self.time += 9; self.assertEqual(self.says(mila)['at'], 600)

    def test_what_a_guest_says_of_the_moment_does_not_count(self):
        self.begin(); mila = self.come(); self.says(mila, at=5, paused=True, video='kite', n=9); got = self.says(); self.assertEqual((got['at'], got['paused'], got['video']['id']), (100, False, 'boat'))

    def test_nonsense(self):
        self.begin()
        for bad in ({'at': 'x'}, {'at': -4}, {'at': 1e99}, {'rate': 0}, {'rate': 'fast'}, {'at': True}, {'did': 'pause'}, {'did': {'what': 'explode'}}, {'did': {'what': 'pause', 'at': None, 'video': 'boat'}}, {'n': 'x'}):
            self.says(**bad)
        self.assertEqual(self.ask(self.out, 'POST', f'/together/{self.code}/{self.host}/now')['video']['id'], 'boat')

    def test_an_answer_says_which_came_later(self):
        self.begin(); first = self.says()['t']; self.time += .2; self.assertGreater(self.says()['t'], first)


class DidTests(Party):
    def did(self, seat, what, at=200, video='boat', **more):
        return self.says(seat, did={'what': what, 'at': at, 'video': video, **more})

    def test_somebody_pauses_and_plays(self):
        self.begin(); mila = self.come(); before = self.says()['n']; got = self.did(mila, 'pause', 101.5); self.assertEqual((got['at'], got['paused'], got['n'] > before), (101.5, True, True))
        self.assertEqual((got['said']['what'], got['said']['name'], got['said']['who']), ('pause', 'Mila', got['you'])); self.time += 5; self.assertEqual(self.did(mila, 'play', 101.5)['paused'], False); self.time += 2; self.assertEqual(self.says(mila)['at'], 103.5)

    def test_somebody_jumps(self):
        self.begin(); mila = self.come(); got = self.did(mila, 'jump', 300); self.assertEqual((got['at'], got['paused'], got['said']['what'], got['said']['at']), (300, False, 'jump', 300)); self.assertEqual(self.did(mila, 'jump', 9999)['at'], 600)

    def test_the_host_has_not_heard_it_yet(self):
        """What it says until then is of before."""
        self.begin(); mila = self.come(); old = self.says()['n']; new = self.did(mila, 'pause', 101)['n']; self.says(n=old, at=102); got = self.says(mila); self.assertEqual((got['at'], got['paused']), (101, True))
        self.says(n=new, at=101, paused=True); self.assertEqual(self.says(mila)['paused'], True); self.says(n=new, at=101.4); self.assertEqual(self.says(mila)['paused'], False)

    def test_who_may_not(self):
        self.begin(may=False); mila = self.come(); got = self.did(mila, 'pause'); self.assertEqual((got['paused'], got['may'], got['at']), (False, False, 100)); self.assertEqual(self.did(None, 'pause', 100)['paused'], True)

    def test_the_host_changes_that(self):
        self.begin(); mila = self.come(); got = self.did(None, 'may', may=False); self.assertEqual((got['may'], got['said']['what'], got['said']['may']), (False, 'may', False)); self.assertEqual(self.did(mila, 'may', may=True)['may'], False); self.assertTrue(self.did(None, 'may', may=True)['may'])

    def test_about_a_video_that_is_gone(self):
        self.begin(); mila = self.come(); self.says(video='kite', at=0); got = self.did(mila, 'pause', 200, 'boat'); self.assertEqual((got['video']['id'], got['paused'], got['at']), ('kite', False, 0))

    def test_taken_out(self):
        self.begin(); mila, jules = self.come(), self.come('Jules'); who = self.says(mila)['you']; self.did(jules, 'remove', who=who); self.assertIn('Mila', self.names(self.says())); got = self.did(None, 'remove', who=who)
        self.assertEqual((self.names(got), got['said']['what'], got['said']['name']), (['Robin', 'Jules'], 'taken', 'Mila')); self.assertTrue(self.says(mila, 403)['out']); self.did(None, 'remove', who=got['you']); self.assertIn('Robin', self.names(self.says()))

    def test_who_was_taken_out_was_asked_no_more(self):
        self.begin(); noor = self.join(); self.did(None, 'remove', who=self.says(noor)['you']); self.assertEqual(self.invited(self.noor), []); self.join(code=404)


class VideoTests(Party):
    def test_the_host_opens_another(self):
        self.begin(); mila = self.come(); self.says(paused=True); got = self.says(video='kite', at=3); self.assertEqual((got['video']['id'], got['video']['title'], got['at'], got['paused'], got['said']['what']), ('kite', 'How to sew a kite', 3, False, 'video'))
        self.assertEqual(self.says(mila)['video']['id'], 'kite')

    def test_a_film(self):
        self.begin(); got = self.says(video='f1', at=0); self.assertEqual((got['video']['kind'], got['video']['title']), ('film', 'The night train'))

    def test_one_that_the_host_does_not_have(self):
        self.begin(); got = self.says(video='secret', at=0); self.assertEqual((got['video']['id'], got['looking']), ('boat', True))

    def test_the_host_looks_for_another(self):
        self.begin(); mila = self.come(); self.time += 2; self.says(video=None); self.time += 5; got = self.says(mila); self.assertEqual((got['looking'], got['at'], got['said']['what']), (True, 102, 'looking'))
        self.assertEqual(self.says(mila, did={'what': 'play', 'at': 5, 'video': 'boat'})['at'], 102); got = self.says(at=102); self.assertEqual((got['looking'], got['at']), (False, 102))


class OverTests(Party):
    def over(self, seat):
        r = self.out.post(f'/together/{self.code}/{seat}/now', json={}); return (r.status_code, r.get_json().get('over')) == (404, True)

    def test_the_host_stops(self):
        self.begin(); mila = self.come(); self.ask(self.out, 'POST', f'/together/{self.code}/{self.host}/out'); self.assertTrue(self.over(mila)); self.assertTrue(self.over(self.host)); self.assertEqual((together._parties, self.invited(self.noor)), ({}, []))

    def test_somebody_leaves(self):
        self.begin(); mila = self.come(); self.ask(self.out, 'POST', f'/together/{self.code}/{mila}/out'); got = self.says(); self.assertEqual((self.names(got), got['said']['what'], got['said']['name']), (['Robin'], 'out', 'Mila'))

    def test_the_host_is_not_heard(self):
        self.begin(); mila = self.come(); self.later(4, mila); self.assertEqual(self.says(mila)['quiet'], 4); self.later(26, mila); self.assertEqual(self.says(mila)['quiet'], 30); self.time += 1; self.assertTrue(self.over(mila))

    def test_somebody_is_not_heard_and_comes_back(self):
        self.begin(); mila = self.come(); self.later(15, None); self.assertIn('Mila', self.names(self.says())); self.later(1, None); got = self.says(); self.assertEqual((self.names(got), got['said']['what'], got['said']['name']), (['Robin'], 'lost', 'Mila'))
        self.later(60, None); got = self.says(mila); self.assertEqual((self.names(got), got['said']['what']), (['Robin', 'Mila'], 'in'))

    def test_no_room_for_who_comes_back(self):
        self.begin(); mila = self.come(); self.later(16, None); [self.come(f'Guest {n}') for n in range(7)]; self.assertTrue(self.says(mila, 409)['full'])

    def test_two_hours_of_nothing(self):
        self.begin(); self.says(paused=True)
        for _ in range(7199 // 20):
            self.time += 20; self.says(paused=True)
        self.assertFalse(self.over(self.host)); self.time += 20; self.says(paused=True); self.time += 20; self.assertTrue(self.over(self.host))

    def test_the_host_is_no_more(self):
        self.begin(self.sam, video='secret', asked=[1]); mila = self.come(); people.remove(self.conn, self.who['Sam']); self.assertTrue(self.over(mila))


class AwayTests(Party):
    """Browsers let a page that nobody looks at speak once a minute, and a phone lets it say nothing at all."""
    def test_the_page_of_the_host_may_be_away_for_two_minutes(self):
        self.begin(); mila = self.come(); self.says(away=True, paused=True); self.later(60, mila); self.assertEqual(self.says(mila)['quiet'], 0)
        self.later(40, mila); self.assertEqual(self.says(mila)['quiet'], 10); self.later(20, mila); self.assertEqual(self.says(mila)['quiet'], 30); self.time += 1; self.says(mila, 404)

    def test_until_it_is_back(self):
        self.begin(); mila = self.come(); self.says(away=True); self.says(); self.later(20, mila); self.assertEqual(self.says(mila)['quiet'], 20); self.later(11); self.says(mila, 404)

    def test_only_of_the_host(self):
        self.begin(); mila = self.come(); self.says(mila, away=True); self.time += 16; self.assertEqual(self.names(self.says()), ['Robin'])


class SeatTests(Party):
    """What a seat opens: what plays now, and nothing else."""
    def setUp(self):
        super().setUp(); folder = backend.DOWNLOADS_DIR / 'Harbour Workshop'; folder.mkdir()
        for vid in ('boat', 'kite'):
            (folder / f'{vid}.mp4').write_bytes(b'all of ' + vid.encode()); (folder / f'{vid}.en.vtt').write_text('WEBVTT'); (folder / f'{vid}.nl.vtt').write_text('WEBVTT nl')
        backend.THUMBS_DIR.mkdir(parents=True, exist_ok=True); (backend.THUMBS_DIR / 'boat.jpg').write_bytes(b'picture')
        self.addCleanup(conversions.running.clear); self.begin(); self.mila = self.come()

    def open(self, path, seat=None, code=200, client=None, **kw):
        with (client or self.out).get(f'/together/{self.code}/{seat or self.mila}/{path}', **kw) as r:
            self.assertEqual(r.status_code, code, (path, r.data[:200])); return r

    ALL = ('boat/file', 'boat/picture', 'boat/subtitles/en.vtt', 'boat/360/index.m3u8')

    def test_what_plays(self):
        got = self.open('video').get_json(); self.assertEqual({k: got[k] for k in ('id', 'kind', 'title', 'of', 'duration', 'height', 'codec', 'mine')}, {'id': 'boat', 'kind': 'video', 'title': 'Restoring a rowing boat', 'of': 'Harbour Workshop', 'duration': 600, 'height': 1080, 'codec': 'h264', 'mine': False})
        self.assertEqual(sorted((t['lang'], t['key']) for t in got['subtitles']), [('en', 'en'), ('nl', 'nl')]); self.assertNotIn('file_path', got)

    def test_the_file_and_what_belongs_to_it(self):
        self.assertEqual(self.open('boat/file').data, b'all of boat'); self.assertEqual(self.open('boat/file', headers={'Range': 'bytes=0-2'}, code=206).data, b'all'); self.assertEqual(self.open('boat/picture').data, b'picture'); self.assertEqual(self.open('boat/subtitles/nl.vtt').data, b'WEBVTT nl')
        r = self.open('boat/file', headers={'X-Files-At': '/files/'}); self.assertEqual((r.headers['X-Accel-Redirect'], r.data), ('/files/Harbour%20Workshop/boat.mp4', b''))
        lines = self.open('boat/360/index.m3u8').get_data(as_text=True).splitlines(); self.assertEqual([x for x in lines if x.startswith('seg_')][0], 'seg_00000.ts'); self.open('boat/361/index.m3u8', code=400); self.open('boat/subtitles/fr.vtt', code=404)

    def test_nothing_else(self):
        for path in ('kite/file', 'kite/picture', 'kite/360/index.m3u8', 'kite/360/seg_00000.ts', 'kite/subtitles/en.vtt', 'secret/file', 'f1/file', 'f1/abcdefgh/720-0/index.m3u8'):
            self.open(path, code=404)
        self.says(video='kite', at=0); self.open('kite/file'); self.open('boat/file', code=404)

    def test_only_for_who_is_in(self):
        for path in self.ALL:
            self.open(path); self.open(path, 'x' * 22, 404)
        self.says(did={'what': 'remove', 'who': 2}); [self.open(path, code=403) for path in (*self.ALL, 'video')]

    def test_not_after_it_is_over(self):
        self.ask(self.out, 'POST', f'/together/{self.code}/{self.host}/out'); [self.open(path, code=404) for path in (*self.ALL, 'video')]

    def test_who_has_it_too(self):
        kit.fill(self.conn, 'library', {'person': self.who['Noor'], 'video': 'boat', 'state': 'active', 'since': kit.ago(days=1)}); noor = self.join(); self.assertTrue(self.open('video', noor).get_json()['mine']); self.says(video='kite', at=0); self.assertFalse(self.open('video', noor).get_json()['mine'])

    def test_its_picture_before_one_is_in(self):
        def picture(client, path, code):
            with client.get(path) as r: self.assertEqual(r.status_code, code)
        picture(self.out, f'/together/{self.code}/picture', 200); picture(self.noor, f'/api/together/{self.code}/picture', 200); picture(self.sam, f'/api/together/{self.code}/picture', 404)
        self.begin(password='kelp'); picture(self.out, f'/together/{self.code}/picture', 404); picture(self.noor, f'/api/together/{self.code}/picture', 200)

    def test_one_conversion_for_all(self):
        """On the key of the host, who may be watching in the same size."""
        asked = []
        def piece(root, vid, size, person, source, n):
            asked.append((vid, size, person, n)); f = Path(root) / 'seg.ts'; f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(b'piece'); return f
        noor = self.join()
        with mock.patch.object(conversions, 'piece', piece), mock.patch.object(conversions, 'stop') as stop:
            for seat in (self.mila, noor):
                self.assertEqual(self.open('boat/480/seg_00003.ts', seat).data, b'piece')
            self.robin.get('/api/hls/boat/480/seg_00003.ts').close(); self.assertEqual(asked, [('boat', 480, 1, 3)] * 3)
            self.robin.post('/api/hls/boat/480/stop'); stop.assert_not_called()  # two still watch it
            self.robin.post('/api/hls/boat/720/stop'); stop.assert_called_once_with('boat', 720, 1); stop.reset_mock()
            self.ask(self.out, 'POST', f'/together/{self.code}/{self.mila}/boat/stop'); stop.assert_not_called(); self.open('boat/360/seg_00003.ts', noor); stop.assert_called_once_with('boat', 480, 1); stop.reset_mock()
            self.says(size=360); self.ask(self.out, 'POST', f'/together/{self.code}/{noor}/out'); stop.assert_not_called(); self.open('boat/360/seg_00003.ts'); self.says(size=0)
            self.ask(self.out, 'POST', f'/together/{self.code}/{self.host}/out'); stop.assert_called_once_with('boat', 360, 1)

    def test_what_was_made_ends_with_the_video(self):
        with mock.patch.object(conversions, 'piece', side_effect=conversions.No(409)), mock.patch.object(conversions, 'stop') as stop:
            self.open('boat/480/seg_00003.ts', code=409); self.says(video='kite', at=0); stop.assert_called_once_with('boat', 480, 1)


class FilmTests(Party):
    """A film: one conversion for all, that of the host when it is the same."""
    def setUp(self):
        super().setUp(); self.addCleanup(filmstream.stop_all); p = mock.patch.object(films, 'MEDIA', clips.HOME); p.start(); self.addCleanup(p.stop)
        path = clips.rich(); self.conn.execute('UPDATE film_videos SET path = ? WHERE id = ?', (path.name.encode(), 'f1')); self.begin(video='f1'); self.says(video='f1', at=0); self.mila = self.come()
        for name, value in (('chip', lambda: None),):
            p = mock.patch.object(filmstream, name, value); p.start(); self.addCleanup(p.stop)

    def open(self, path, seat=None, code=200, **kw):
        with self.out.get(f'/together/{self.code}/{seat or self.mila}/{path}', **kw) as r:
            self.assertEqual(r.status_code, code, (path, r.data[:200])); return r

    def test_what_plays(self):
        got = self.open('video').get_json(); self.assertEqual((got['id'], got['kind'], got['title'], got['box'], len(got['sounds']), len(got['chapters']), got['sizes'], got['mine']), ('f1', 'film', 'The night train', 'mkv', 2, 2, [480], False)); self.assertTrue(got['subtitles'][0]['key']); self.assertNotIn('path', str(got))
        self.assertEqual(self.robin.get('/api/films/f1').get_json()['sounds'], got['sounds'])

    def test_the_file(self):
        self.assertEqual(self.open('f1/file').data, clips.rich().read_bytes()); self.assertEqual(self.open('f1/file', headers={'X-Files-At': '/files/'}).headers['X-Accel-Redirect'], '/films/rich.mkv')
        key = self.open('video').get_json()['subtitles'][0]['key']; self.assertIn('Er is nog iemand', self.open(f'f1/subtitles/{key}.vtt').get_data(as_text=True)); self.open('f1/subtitles/zzz.vtt', code=404)

    def test_a_stream_of_the_party(self):
        lines = self.open('f1/abcdefgh/480-1/index.m3u8?from=2').get_data(as_text=True); self.assertIn('begin.mp4?from=2', lines); self.assertTrue(self.open('f1/abcdefgh/480-1/begin.mp4').data); self.open('f1/abcdefgh/480-1/0.m4s'); jules = self.come('Jules'); self.open('f1/zzzzzzzz/480-1/0.m4s', jules)
        [key] = filmstream.streams; self.assertTrue(key.startswith('party')); self.assertTrue(filmstream.streams[key].many); self.ask(self.out, 'POST', f'/together/{self.code}/{jules}/f1/stop'); self.assertEqual(list(filmstream.streams), [key]); self.ask(self.out, 'POST', f'/together/{self.code}/{self.mila}/f1/stop'); self.assertEqual(filmstream.streams, {})

    def test_that_of_the_host(self):
        with self.robin.get('/api/films/f1/tab00001/480-0/0.m4s') as r: self.assertEqual(r.status_code, 200)
        self.open('f1/abcdefgh/480-0/0.m4s'); self.assertEqual(list(filmstream.streams), ['1-tab00001']); self.assertTrue(filmstream.streams['1-tab00001'].many); self.ask(self.out, 'POST', f'/together/{self.code}/{self.mila}/f1/stop'); self.assertEqual(list(filmstream.streams), ['1-tab00001'], 'the host goes on')
        self.robin.post('/api/films/stop/tab00001'); self.open('f1/abcdefgh/480-0/0.m4s'); [key] = filmstream.streams; self.assertTrue(key.startswith('party')); self.ask(self.out, 'POST', f'/together/{self.code}/{self.host}/out'); self.assertEqual(filmstream.streams, {})

    def test_sizes_and_sounds_that_are_not_there(self):
        for path in ('f1/abcdefgh/999-0/index.m3u8', 'f1/abcdefgh/480-7/index.m3u8', 'f1/480/index.m3u8'):
            self.open(path, code=404)


if __name__ == '__main__':
    unittest.main()
