"""Answering a child's question for more time from the message on a phone."""
import json
import sqlite3
import unittest
from datetime import timedelta
from unittest import mock

import kit
import kids
import messages
import people
import schema
import wishes
from test_children import Home
from test_messages import Post


class Asking(Post, Home):
    def setUp(self):
        super().setUp()
        self.at = self.post_office(); self.site('https://tube.example.com/')
        messages.turn(self.conn, self.robin, True); self.conn.commit()
        self.clock = self.clock.replace(hour=19, minute=30); self.b = self.tablet(); self.got.clear()

    def site(self, address):
        people.save_server(self.conn, {'ntfy_server': self.at, 'app_url': address}); self.conn.commit()

    def ask(self):
        self.assertEqual(self.b.post('/kids/ask', {'time': True})[0], 200)
        return self.buttons()

    def buttons(self):
        """What stands on the buttons of the last message, and where they go."""
        said = [h for _, h, _ in self.got if 'title' in h][-1].get('actions')
        return {} if said is None else {a['label']: a for a in json.loads(said)}

    def press(self, button, **headers):
        """As a phone does: without a cookie."""
        path = button['url'].removeprefix('https://tube.example.com')
        r = kit.client().open(path, method=button['method'], headers=headers)
        return r.status_code, r.get_json()

    def left(self):
        return self.b.get('/kids/now')[1]['time']['left']


class ButtonsTests(Asking):
    def test_what_stands_on_them(self):
        got = self.ask()
        self.assertEqual(list(got), ['15 minutes', '30 minutes', 'No'])
        for a in got.values():
            self.assertEqual((a['action'], a['method'], a['clear']), ('http', 'POST', True)); self.assertRegex(a['url'], r'^https://tube\.example\.com/api/answer/[\w-]{32,}/(15|30|no)$')

    def test_each_does_what_it_says(self):
        for label, left, answer in (('15 minutes', 900, 'more'), ('30 minutes', 1800, 'more'), ('No', 0, 'no')):
            with self.subTest(label):
                self.conn.execute('DELETE FROM requests'); kids.reset(self.conn, self.finn, self.clock); self.conn.execute("UPDATE kids SET day = ''"); self.conn.commit()
                self.assertEqual(self.press(self.ask()[label]), (200, {'done': True})); self.assertEqual(self.left(), left)
                said = wishes.answered(self.conn, self.robin)[0]; self.assertEqual((said['answer'], said['by']['name']), (answer, 'Robin'))

    def test_in_the_language_of_who_gets_them(self):
        people.save_settings(self.conn, self.robin, {**people.settings(self.conn, self.robin), 'language': 'nl'}, server=False); self.conn.commit()
        self.assertEqual(list(self.ask()), ['15 minuten', '30 minuten', 'Nee'])

    def test_the_end_of_a_film(self):
        with mock.patch.object(kids, 'stays', return_value={'title': 'Harbour lights', 'left': 12}):
            kids.change(self.conn, self.finn, films_over='ask'); n = wishes.ask_end(self.conn, self.finn, self.clock); self.conn.commit()
        messages.wish(self.conn, self.finn, 'film', n); got = self.buttons()
        self.assertEqual(list(got), ['To the end', '15 minutes', 'No']); self.assertEqual(self.press(got['To the end']), (200, {'done': True})); self.assertEqual(self.left(), 14 * 60)

    def test_something_to_see_has_none(self):
        self.b.post('/kids/ask', {'subject': 'trains'}); self.assertEqual(self.buttons(), {})

    def test_no_address_no_buttons(self):
        self.site(''); self.assertEqual(self.ask(), {})


class OnceTests(Asking):
    def test_the_first_answer_counts(self):
        got = self.ask(); self.press(got['No'])
        self.assertEqual(self.press(got['15 minutes']), (409, {'error': 'This was answered already, or the day is over.'})); self.assertEqual(self.left(), 0)

    def test_tomorrow_it_is_worth_nothing(self):
        got = self.ask(); self.clock += timedelta(days=1); self.assertEqual(self.press(got['15 minutes'])[0], 409)

    def test_everybody_has_their_own(self):
        self.conn.execute('INSERT INTO guardians (child, person) VALUES (?, ?)', (self.finn, self.noor))
        messages.turn(self.conn, self.noor, True); self.conn.commit(); self.b.post('/kids/ask', {'time': True})
        both = [json.loads(h['actions']) for _, h, _ in self.got if 'actions' in h]; self.assertEqual(len(both), 2); self.assertEqual(len({a[0]['url'] for a in both}), 2)
        who = []
        for a in both: self.conn.execute("UPDATE requests SET answer = ''"); self.conn.commit(); self.press(a[2]); who.append(wishes.answered(self.conn, self.robin)[0]['by']['name'])
        self.assertEqual(sorted(who), ['Noor', 'Robin'])

    def test_who_does_not_look_after_the_child_any_more(self):
        got = self.ask(); self.conn.execute('DELETE FROM guardians WHERE child = ?', (self.finn,)); self.conn.commit(); self.assertEqual(self.press(got['15 minutes'])[0], 404); self.assertEqual(self.left(), 0)

    def test_a_code_that_is_not_there(self):
        got = self.ask()['No']
        for path in ('/api/answer/' + 'x' * 43 + '/no', got['url'].rsplit('/', 1)[0].removeprefix('https://tube.example.com') + '/600', got['url'].rsplit('/', 1)[0].removeprefix('https://tube.example.com') + '/end'):
            self.assertEqual(kit.client().post(path).status_code, 404, path)
        self.assertEqual(kit.client().get(got['url'].removeprefix('https://tube.example.com')).status_code, 405)  # a page that only looks at the address answers nothing
        self.assertEqual(self.press(got)[0], 200)

    def test_the_library_is_free_again(self):
        """While a write stays open nobody else can save anything: the app stands still for everybody."""
        self.ask(); self.assertFalse(self.conn.in_transaction)
        other = sqlite3.connect(str(kit.backend.DB_PATH), timeout=0, isolation_level=None); self.addCleanup(other.close)
        other.execute('BEGIN IMMEDIATE'); self.assertEqual(other.execute('SELECT COUNT(*) FROM answer_codes').fetchone()[0], 1); other.execute('ROLLBACK')

    def test_the_library_does_not_hold_the_code(self):
        code = self.ask()['No']['url'].split('/')[-2]; self.assertNotIn(code, '\n'.join(self.conn.iterdump()))

    def test_it_goes_with_the_question(self):
        self.ask(); self.conn.execute('DELETE FROM requests'); self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM answer_codes').fetchone()[0], 0)

    def test_nothing_is_left_of_what_is_over(self):
        self.press(self.ask()['No']); wishes.expire(self.conn, self.clock); self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM answer_codes').fetchone()[0], 0)


class FromElsewhereTests(Asking):
    def test_the_page_of_ntfy_in_a_browser(self):
        r = kit.client().post(self.ask()['No']['url'].removeprefix('https://tube.example.com'), headers={'Origin': 'https://push.example'})
        self.assertEqual((r.status_code, r.headers.get('Access-Control-Allow-Origin')), (200, '*'))

    def test_only_this_address(self):
        r = kit.client('Robin').post('/api/children/%d/more' % self.finn, json={'minutes': 15}, headers={'Origin': 'https://push.example'})
        self.assertEqual((r.status_code, r.headers.get('Access-Control-Allow-Origin')), (403, None))


class InFrontTests(Asking):
    """A page to sign in, before UnTube, would say all is well to a phone while nothing was answered."""

    def setUp(self):
        super().setUp(); self.not_asked.stop()

    def test_a_page_to_sign_in(self):
        for path in ('/elsewhere', '/forbidden', '/plain'):
            with self.subTest(path):
                self.site(self.at + path); self.conn.execute('DELETE FROM requests'); self.conn.commit()
                self.assertEqual(self.ask(), {}); self.assertTrue(messages.kept_out(self.at + path + '/'))
                self.assertIn('/child/', [h for _, h, _ in self.got if 'title' in h][-1]['click'].replace('#child', '/child'))

    def test_untube_itself(self):
        self.site(self.at + '/untube'); self.assertEqual(len(self.ask()), 3); self.assertFalse(messages.kept_out(self.at + '/untube/'))

    def test_who_can_not_reach_it_from_here_does_not_know(self):
        self.site('http://127.0.0.1:9/'); self.assertEqual(len(self.ask()), 3)

    def test_an_admin_sees_it(self):
        admin = kit.client('Robin', proved=True); see = lambda: admin.get('/api/admin/answers').get_json()  # noqa: E731
        self.site(self.at + '/elsewhere'); self.assertEqual(see(), {'answers': 'kept out'})
        self.site(self.at + '/untube'); self.assertEqual(see(), {'answers': 'fine'})
        self.site('http://127.0.0.1:9/'); self.assertEqual(see(), {'answers': 'unknown'})
        self.site(''); self.assertEqual(see(), {'answers': 'no address'})


class MinutesTests(Asking):
    """The same choice on the page of the child."""

    def test_so_many_as_were_chosen(self):
        r = self.browser('Robin'); say = lambda **sent: r.post(f"/children/wishes/{self.conn.execute('SELECT MAX(id) FROM requests').fetchone()[0]}", sent)  # noqa: E731
        self.ask(); self.assertEqual([say(answer='more', minutes=m)[0] for m in (0, -5, 'x', True, 45)], [400] * 5)
        self.assertEqual(say(answer='more', minutes=60)[1], {'done': True}); self.assertEqual(self.left(), 3600)
        self.assertEqual(wishes.answered(self.conn, self.robin)[0]['minutes'], 60)

    def test_what_was_given_without_a_question_waiting_for_it(self):
        r = self.browser('Robin'); self.ask(); r.post(f'/children/{self.finn}/more', {'minutes': 5}); self.assertEqual(wishes.answered(self.conn, self.robin)[0]['minutes'], 5)


class MoveTests(unittest.TestCase):
    def test_the_move_to_this_form_of_the_library(self):
        conn = kit.older(25)
        with schema.step(conn): schema.add(conn, 25)
        self.assertEqual(conn.execute('PRAGMA user_version').fetchone()[0], schema.VERSION); self.assertEqual(conn.execute('SELECT COUNT(*) FROM answer_codes').fetchone()[0], 0); conn.close()


if __name__ == '__main__':
    unittest.main()
