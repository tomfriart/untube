"""Who comes into Cinema: admins, and the members an admin lets in, each with what they themselves watched."""
import unittest

import people
from tests import kit
from tests import test_films as films_

NO = {'error': 'Cinema is not open for you. An admin can let you in.'}


class WhoTests(films_.Case):
    def setUp(self):
        super().setUp(); self.conn = kit.backend._get_conn(); self.ids = self.look(); self.sure, self.noor = kit.client('Robin', proved=True), kit.client('Noor'); self.train = next(i for n, i in self.ids.items() if 'night train' in n)

    def let(self, on=True, name='Noor'):
        r = self.sure.put(f'/api/admin/people/{self.who[name]}', json={'cinema': on}); self.assertEqual(r.status_code, 200); return r.get_json()

    def test_nobody_is_let_in_by_itself(self):
        self.assertEqual((self.get('titles', 403, self.noor).get_json(), self.get(self.train, 403, self.noor).get_json(), self.get(f'{self.train}/file', 403, self.noor).get_json()), (NO, NO, NO)); me = self.noor.get('/api/me').get_json(); self.assertNotIn('films', me); self.assertNotIn('shelves', me)

    def test_an_admin_lets_somebody_in_and_out_again(self):
        self.assertTrue(self.let()['cinema']); me = self.noor.get('/api/me').get_json(); self.assertEqual((me['films'], me['shelves']), (True, [])); self.assertEqual(len(self.get('titles', who=self.noor).get_json()), 3); self.assertEqual(self.get(self.train, who=self.noor).get_json()['id'], self.train)
        self.assertFalse(self.let(False)['cinema']); self.get(self.train, 403, self.noor); self.assertNotIn('films', self.noor.get('/api/me').get_json())

    def test_what_stays_for_admins(self):
        self.let(); n = self.get('titles').get_json()[0]['id']
        for method, path in (('GET', 'look'), ('POST', 'look'), ('GET', f'title/{n}/own'), ('GET', f'title/{n}/which'), ('GET', f'title/{n}/posters'), ('PUT', f'title/{n}'), ('PUT', f'title/{n}/poster')):
            with self.subTest(path): self.assertEqual(self.noor.open(f'/api/films/{path}', method=method, json={}).status_code, 403)
        self.assertEqual(self.noor.get('/api/admin/films').status_code, 403)

    def test_everybody_has_what_they_watched(self):
        self.let(); going = lambda who: [v['id'] for v in self.get('home', who=who).get_json()['going']]  # noqa: E731
        self.assertEqual(self.noor.put(f'/api/films/{self.train}/progress', json={'time': 700, 'duration': 5400}).status_code, 200); self.assertEqual((going(self.noor), going(self.robin)), ([self.train], [])); self.assertEqual([self.get(self.train, who=w).get_json()['time'] for w in (self.noor, self.robin)], [700, 0])
        self.let(False); self.let(); self.assertEqual(going(self.noor), [self.train])  # it was kept

    def test_an_admin_always(self):
        self.assertTrue(people.sees_films(self.conn, 1)); self.assertFalse(people.sees_films(self.conn, self.who['Noor'])); people.change(self.conn, self.who['Noor'], role='admin'); self.assertTrue(people.sees_films(self.conn, self.who['Noor']))

    def test_no_kids_profile(self):
        self.assertEqual(self.sure.put(f"/api/admin/people/{self.who['Finn']}", json={'cinema': True}).status_code, 409); self.conn.execute('UPDATE people SET cinema = 1 WHERE id = ?', (self.who['Finn'],)); self.conn.commit(); self.assertFalse(people.sees_films(self.conn, self.who['Finn'])); self.get('titles', 403, kit.client('Finn'))


if __name__ == '__main__':
    unittest.main()
