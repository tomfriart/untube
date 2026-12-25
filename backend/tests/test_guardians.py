"""Who may look after a child, a device that always opens as one, and a child that becomes a member."""
import unittest
from datetime import timedelta
from unittest import mock

import downloads
import kids
import kit
import library
import people
import signing
import watching
import wishes
from test_children import NOOR, NOT_FOR_KIDS, NOT_FOUND, ROBIN, Home

backend = kit.backend


class Several(Home):
    """Robin, the admin, looks after Finn. Noor may look after children, and does after Lou. Sam may not."""

    def setUp(self):
        super().setUp()
        people.change(self.conn, self.noor, may_look=True)
        self.r, self.n, self.s, self.at = self.browser('Robin'), self.browser('Noor'), self.browser('Sam'), f'/children/{self.finn}'

    def look(self, *who, b=None):
        return (b or self.r).put(self.at + '/guardians', {'people': [self.who.get(name, name) for name in who]})

    def about(self, b=None):
        got = (b or self.r).get(self.at)[1]
        return [p['name'] for p in got['guardians']], [p['name'] for p in got['could']]

    def allow(self, name, may):
        return self.r.put(f'/admin/people/{self.who[name]}', {'may_look': may})


class WhoTests(Several):
    def test_more_than_one(self):
        self.assertEqual((self.about(), self.n.get(self.at)), ((['Robin'], ['Noor']), NOT_FOUND))
        self.assertEqual(self.look('Robin', 'Noor')[0], 200); self.assertEqual((self.about(), self.about(self.n)), ((['Robin', 'Noor'], []),) * 2)
        self.assertEqual([c['name'] for c in self.n.get('/me')[1]['children']], ['Finn', 'Lou']); self.assertEqual(self.tablet().get('/kids')[1]['guardians'], ['Robin', 'Noor'])

    def test_the_tablet_hears_of_it(self):
        t = self.tablet(); was = t.get('/kids')[1]['sign']; self.look('Robin', 'Noor'); self.assertNotEqual(t.get('/kids/now')[1]['sign'], was)

    def test_everybody_who_does_may_change_it_but_somebody_stays(self):
        self.look('Robin', 'Noor')
        self.assertEqual(self.look('Noor', b=self.n)[0], 200); self.assertEqual((self.r.get(self.at), kids.guardians(self.conn, self.finn)), (NOT_FOUND, [self.noor]))
        for wrong in ((), ('Sam',), ('Noor', 'Sam'), ('Lou',), (99,), ('x',), (True,)): self.assertEqual(self.look(*wrong, b=self.n)[0], 400, wrong)
        self.assertEqual((self.n.put(self.at + '/guardians', {})[0], self.look('Robin'), kids.guardians(self.conn, self.finn)), (400, NOT_FOUND, [self.noor]))
        self.assertEqual(self.look('Robin', b=self.n), (200, {'mine': False})); self.assertEqual(self.n.get(self.at), NOT_FOUND)

    def test_an_admin_adds_themselves(self):
        self.assertEqual(self.r.post(f'/admin/people/{self.lou}/look-after'), (200, {'ok': True})); self.r.post(f'/admin/people/{self.lou}/look-after')
        self.assertEqual([p['name'] for p in self.n.get(f'/children/{self.lou}')[1]['guardians']], ['Robin', 'Noor'])
        self.assertEqual((self.r.post(f'/admin/people/{self.sam}/look-after')[0], self.r.post('/admin/people/99/look-after')[0], self.n.post(f'/admin/people/{self.finn}/look-after')[0]), (404, 404, 403))


class CalledTests(Several):
    """What the child calls who looks after it."""

    def call(self, who, word, b=None):
        return (b or self.r).put(f'{self.at}/guardians/{self.who[who]}', {'called': word})

    def known(self):
        return self.tablet().get('/kids')[1]['called']

    def test_the_child_hears_which_word(self):
        self.look('Robin', 'Noor'); self.assertEqual((self.known(), [p['called'] for p in self.r.get(self.at)[1]['guardians']]), ({}, ['', '']))
        t = self.tablet(); was = t.get('/kids')[1]['sign']; status, got = self.call('Robin', 'dad'); self.assertEqual((status, [p['called'] for p in got['guardians']]), (200, ['dad', '']))
        self.assertNotEqual(t.get('/kids/now')[1]['sign'], was); self.assertEqual(self.call('Noor', '  Tante   Nono ', b=self.n)[0], 200)
        got = t.get('/kids')[1]; self.assertEqual((got['called'], got['guardians']), ({'Robin': 'dad', 'Noor': 'Tante Nono'}, ['Robin', 'Noor'])); self.call('Robin', ''); self.assertEqual(self.known(), {'Noor': 'Tante Nono'})

    def test_each_child_has_its_own(self):
        self.look('Robin', 'Noor'); self.call('Noor', 'sister'); self.assertEqual([p['called'] for p in self.n.get(f'/children/{self.lou}')[1]['guardians']], [''])

    def test_it_stays_when_somebody_comes_and_goes_with_who_goes(self):
        self.call('Robin', 'mom'); self.look('Robin', 'Noor'); self.call('Noor', 'aunt'); self.assertEqual(self.known(), {'Robin': 'mom', 'Noor': 'aunt'})
        self.look('Robin'); self.assertEqual(self.known(), {'Robin': 'mom'}); self.look('Robin', 'Noor'); self.assertEqual(self.known(), {'Robin': 'mom'})

    def test_only_a_short_word_for_who_looks_after_it(self):
        for wrong in ('x' * 21, None, 3, ['dad'], 'a\nb' * 9): self.assertEqual(self.call('Robin', wrong)[0], 400, wrong)
        self.assertEqual((self.call('Noor', 'mom'), self.call('Robin', 'dad', b=self.n), self.call('Robin', 'dad', b=self.s)[0] in (403, 404), self.known()), (NOT_FOUND, NOT_FOUND, True, {}))
        self.assertEqual((self.call('Robin', 'x' * 20)[0], self.tablet().put(f'{self.at}/guardians/{self.robin}', {'called': 'dad'})[0]), (200, 403))


class MayTests(Several):
    def test_an_admin_says_who_may(self):
        rows = {p['name']: p['may_look'] for p in self.r.get('/admin/people')[1]}; self.assertEqual(rows, {'Robin': False, 'Noor': True, 'Sam': False, 'Finn': False, 'Lou': False})
        self.assertEqual([b.get('/me')[1]['may_look'] for b in (self.r, self.n, self.s)], [True, True, False])
        self.assertEqual(self.allow('Sam', True)[1]['may_look'], True); self.assertEqual(self.s.get('/me')[1]['may_look'], True); self.assertEqual(self.about()[1], ['Noor', 'Sam'])
        self.assertEqual(self.r.put(f'/admin/people/{self.finn}', {'may_look': True})[0], 409)

    def test_a_member_adds_a_child(self):
        people.save_server(self.conn, {'space_new': 30}); status, got = self.n.post('/children', {'name': 'Mia', 'language': 'nl'})
        self.assertEqual((status, got), (200, {'person': got['person'], 'name': 'Mia'})); mine = self.n.get(f"/children/{got['person']}")[1]
        self.assertEqual((mine['language'], mine['role'], mine['space']['most'], [p['name'] for p in mine['guardians']]), ('nl', 'child', 30, ['Noor']))
        self.assertEqual((self.s.post('/children', {'name': 'Kim', 'language': 'en'})[0], self.n.post('/children', {'name': 'Mia', 'language': 'nl'})[0], self.n.post('/children', {'name': 'Kim', 'language': 'fr'})[0]), (403, 400, 400))
        self.assertIsNone(people.by_name(self.conn, 'Kim')); self.assertEqual(self.tablet().post('/children', {'name': 'Kim', 'language': 'en'}), NOT_FOR_KIDS)
        self.assertEqual(self.r.post('/children', {'name': 'Kim', 'language': 'en'})[0], 200); self.assertEqual(self.n.delete(f"/admin/people/{got['person']}")[0], 403)

    def test_not_any_more(self):
        """Then who was looked after by nobody else goes to the admin who says so, and what is open for that child closes."""
        self.look('Robin', 'Noor'); t = self.tablet('Noor', child=self.lou); film = self.n.get(f'/children/{self.lou}'); self.assertEqual(film[0], 200)
        self.assertEqual(self.allow('Noor', False)[0], 200)
        self.assertEqual((kids.guardians(self.conn, self.lou), kids.guardians(self.conn, self.finn)), ([self.robin], [self.robin]))
        self.assertEqual((self.n.get(f'/children/{self.lou}'), self.n.get('/me')[1]['children'], t.get('/kids')[0]), (NOT_FOUND, [], 401))

    def test_an_admin_who_becomes_a_member_goes_on(self):
        people.change(self.conn, self.noor, role='admin', may_look=False); self.assertEqual(self.browser('Noor').get('/me')[1]['may_look'], True)
        self.r.put(f'/admin/people/{self.noor}', {'role': 'member'}); self.assertEqual((self.n.get('/me')[1]['may_look'], kids.guardians(self.conn, self.lou)), (True, [self.noor]))
        people.change(self.conn, self.sam, role='admin'); self.r.put(f'/admin/people/{self.sam}', {'role': 'member'}); self.assertEqual(self.s.get('/me')[1]['may_look'], False)

    def test_somebody_is_removed(self):
        self.look('Robin', 'Noor'); self.assertEqual(self.r.delete(f'/admin/people/{self.noor}')[0], 200)
        self.assertEqual((kids.guardians(self.conn, self.lou), kids.guardians(self.conn, self.finn)), ([self.robin], [self.robin]))


class StillOpenTests(Several):
    def test_who_no_longer_looks_after_the_child(self):
        self.look('Robin', 'Noor'); self.give(robin=self.r); library.remove(self.conn, self.noor, ['a1']); self.conn.commit()
        t = self.tablet('Noor'); both = self.tablet('Noor', 'Robin'); film = lambda b: b.client.get('/media/Channel A/a1.mp4', base_url=b.at).status_code  # noqa: E731
        self.assertEqual((film(self.n), film(t), film(both)), (200, 200, 200)); self.look('Robin')
        self.assertEqual((film(self.n), film(t), t.get('/kids'), t.get('/door')[1]['at']), (404, 401, (401, {'error': 'Sign in first.', 'door': 'who'}), 'who'))
        self.assertEqual((film(both), both.get('/kids')[0]), (200, 200))  # Robin signed in there too


class AlwaysTests(Several):
    def setUp(self):
        super().setUp()
        self.moment = signing.now(); p = mock.patch.object(signing, 'now', lambda: self.moment); p.start(); self.addCleanup(p.stop)

    def always(self, b, child):
        return b.put('/door/always', {'person': child})

    def at_the_door(self, b):
        got = b.get('/door')[1]; return got['at'], got['always']

    def test_after_half_an_hour_it_is_open_for_the_child(self):
        self.assertEqual((self.always(self.r, self.finn), self.at_the_door(self.r), self.r.get('/me')[1]['always']), ((200, {'ok': True}), ('in', self.finn), self.finn))
        self.moment += timedelta(minutes=29); self.assertEqual(self.r.get('/me')[1]['name'], 'Robin'); self.moment += timedelta(minutes=2)
        me = self.r.get('/me')[1]; self.assertEqual((me['name'], me['always']), ('Finn', self.finn)); self.moment += timedelta(hours=5); self.assertEqual(self.r.get('/me')[1]['name'], 'Finn')

    def test_out_with_a_pin_and_back_again(self):
        signing.set_pin(self.conn, self.robin, '2580'); self.always(self.r, self.finn); self.moment += timedelta(minutes=31)
        self.assertEqual(self.r.post('/kids/leave', {'pin': '2580'}), (200, {'ok': True, 'at': 'who'})); self.assertEqual(self.at_the_door(self.r), ('who', self.finn))
        self.assertEqual(self.r.post('/door/open', {'person': self.robin, 'pin': '2580'})[0], 200); self.assertEqual(self.r.get('/me')[1]['name'], 'Robin')
        self.moment += timedelta(minutes=31); self.assertEqual(self.r.get('/me')[1]['name'], 'Finn')

    def test_a_device_of_two(self):
        b = self.browser('Noor', 'Robin'); self.always(b, self.finn); b.post('/door/leave'); self.assertEqual(self.at_the_door(b), ('who', self.finn))
        self.assertEqual(b.post('/door/open', {'person': self.finn})[0], 200); self.moment += timedelta(hours=2); self.assertEqual(self.at_the_door(b), ('in', self.finn))

    def test_only_on_this_device_and_only_a_child_of_theirs(self):
        other = self.browser('Robin'); self.always(self.r, self.finn); self.assertEqual(other.get('/me')[1]['always'], None)
        self.assertEqual([self.always(b, c)[0] for b, c in ((self.r, self.lou), (self.r, self.noor), (self.r, 99), (self.r, 'x'), (self.n, self.finn), (self.tablet(), self.finn))], [404, 404, 404, 404, 404, 403])
        self.assertEqual((self.always(self.r, None)[0], self.at_the_door(self.r)), (200, ('in', None))); self.moment += timedelta(hours=1); self.assertEqual(self.r.get('/me')[1]['name'], 'Robin')

    def test_a_grown_up_who_is_always_in(self):
        b, how = self.browser('Noor', 'Robin'), lambda b: tuple(b.get('/me')[1][k] for k in ('name', 'shared', 'always')); signing.set_pin(self.conn, self.noor, '2580')
        self.assertEqual(how(b), ('Robin', True, None)); self.assertEqual(b.put('/me', {'shared': False})[1]['always'], self.robin); self.assertEqual(self.at_the_door(b), ('in', self.robin))
        self.moment += timedelta(hours=9); self.assertEqual(how(b), ('Robin', True, self.robin))  # nobody is asked who is watching
        # Off as soon as somebody wants to be somebody else.
        b.post('/door/leave'); self.assertEqual(self.at_the_door(b), ('who', None)); b.post('/door/open', {'person': self.noor, 'pin': '2580'}); self.assertEqual(how(b), ('Noor', True, None))
        self.moment += timedelta(minutes=31); self.assertEqual(self.at_the_door(b), ('who', None))

    def test_off_by_hand(self):
        b = self.browser('Noor', 'Robin'); b.put('/me', {'shared': False}); me = b.put('/me', {'shared': True})[1]; self.assertEqual((me['shared'], me['always']), (True, None))

    def test_who_is_alone_on_a_device(self):
        r = self.r; self.assertEqual(r.get('/me')[1]['shared'], False); r.post('/door/leave'); self.assertEqual(r.door()['shared'], True)  # it was on, and is off now
        r.sign_in('Robin', ROBIN); self.assertEqual(r.get('/me')[1]['shared'], True); me = r.put('/me', {'shared': False})[1]; self.assertEqual((me['shared'], me['always']), (False, None))

    def test_a_child_never_gets_to_a_grown_up_by_itself(self):
        for alone in (True, False):
            b = self.browser('Robin') if alone else self.browser('Noor', 'Robin'); b.put('/me', {'shared': False}); self.assertEqual(b.post('/door/open', {'person': self.finn})[0], 200)
            me = b.get('/me')[1]; self.assertEqual((me['name'], me['shared'], me['always']), ('Finn', True, None)); self.moment += timedelta(minutes=31); self.assertEqual(self.at_the_door(b), ('who', None))

    def test_somebody_else_signs_in_or_the_child_gets_it(self):
        b = self.browser('Noor', 'Robin'); b.put('/me', {'shared': False}); b.sign_in('Noor', NOOR); self.assertEqual(self.at_the_door(b), ('in', None))
        b.put('/me', {'shared': False}); self.assertEqual(self.at_the_door(b), ('in', self.noor)); b = self.browser('Noor', 'Robin'); b.put('/me', {'shared': False}); self.always(b, self.finn); self.assertEqual(self.at_the_door(b), ('in', self.finn))
        self.assertEqual(b.put('/me', {'shared': False})[1]['always'], self.robin)

    def test_it_ends(self):
        b = self.browser('Noor', 'Robin'); self.always(b, self.finn); b.post('/door/sign-out'); self.assertEqual(self.at_the_door(b), ('who', None))  # Robin was the one
        self.look('Robin', 'Noor'); self.always(self.n, self.finn); self.look('Robin'); self.assertEqual(self.at_the_door(self.n), ('in', None))
        self.always(self.r, self.finn); self.r.delete(f'/admin/people/{self.finn}'); r = self.r.get('/me')[1]; self.assertEqual((r['name'], r['always']), ('Robin', None))


class MemberTests(Several):
    def grow(self, child=None, b=None):
        return (b or self.r).post(f'/admin/people/{child or self.finn}/member')

    def test_everything_stays(self):
        self.give(robin=self.r); kids.look_first(self.conn, self.finn, 'UCa', True); kit.video(self.conn, 'x1', self.robin, channel_id='UCa', adult=1); kit.video(self.conn, 'x2', None, channel_id='UCa')
        for vid in ('x1', 'x2'): downloads.want(self.conn, self.finn, {'id': vid}, 'UCa')
        watching.set_time(self.conn, self.finn, 'a1', 50); watching.later(self.conn, self.finn, 'a2', 'today'); wishes.ask_subject(self.conn, self.finn, 'sea'); self.conn.commit()
        status, got = self.grow(); self.assertEqual((status, got['name'], got['person']), (200, 'Finn', self.finn)); f = self.browser(); self.assertEqual(f.sign_in('Finn', got['password'])[0], 200)
        me = f.get('/me')[1]; self.assertEqual((me['role'], me['asks'], me['may_look']), ('member', True, False))
        self.assertEqual({v: s for v, s in library.states(self.conn, self.finn).items()}, {'a1': 'active', 'a2': 'active', 'a3': 'active', 'x1': 'active', 'x2': 'active'})
        self.assertEqual((watching.times(self.conn, self.finn), [c['id'] for c in f.get('/channels')[1]]), ({'a1': 50}, ['UCa']))
        self.assertEqual((self.r.get(self.at), self.r.get('/me')[1]['children'], self.r.get('/children/wishes')[1]), (NOT_FOUND, [], {'waiting': [], 'answered': []}))
        downloads.want(self.conn, self.finn, {'id': 'b1'}, 'UCa'); self.assertEqual(library.states(self.conn, self.finn)['b1'], 'active')  # nobody looks first any more

    def test_the_tablet_closes(self):
        t = self.tablet(); self.r.put('/door/always', {'person': self.finn}); self.assertEqual(t.get('/kids')[0], 200); got = self.grow()[1]
        self.assertEqual((t.get('/me'), t.get('/door')[1]['people'], self.r.get('/me')[1]['always']), ((401, {'error': 'Sign in first.', 'door': 'who'}), t.get('/door')[1]['people'], None))
        self.assertEqual([p['name'] for p in t.get('/door')[1]['people']], ['Robin']); self.assertEqual(t.post('/door/open', {'person': self.finn})[0], 404); self.assertNotIn(got['password'], str(self.r.get('/admin/people')[1]))

    def test_only_an_admin_and_only_a_child(self):
        self.look('Robin', 'Noor'); self.assertEqual((self.grow(b=self.n)[0], self.grow(self.sam)[0], self.grow(99)[0]), (403, 409, 404)); self.assertEqual(self.grow()[0], 200); self.assertEqual(self.grow()[0], 409)


if __name__ == '__main__':
    unittest.main()
