"""One check before every address: who asks, and what they may open."""
import io
import json
import threading
import unittest
from unittest import mock

import access
import conversions
import kit
import messages
import people
import signing

backend = kit.backend

# Every address with its level. One that is not here fails the test, so a new one needs a line.
OPEN = {'GET /api/people/<int:person>/face', 'GET /healthz', 'GET /metrics', 'GET /api/door', 'POST /api/door/sign-in', 'POST /api/door/open', 'POST /api/door/leave', 'POST /api/door/sign-out',
        'POST /api/door/away', 'GET /signed-in', 'POST /api/door/connect', 'POST /api/door/new', 'DELETE /api/door/arrived', 'POST /signed-out',
        'POST /api/answer/try', 'POST /api/answer/<code>/<what>'}
# For who watches along: the seat in the address says who it is, so these ask no key either. test_together.py holds what each opens.
SEAT = '/together/<code>/<key>'
ALONG = {'GET /together/try', 'GET /together/<code>/about', 'GET /together/<code>/picture', 'POST /together/<code>/in', f'POST {SEAT}/now', f'POST {SEAT}/out', f'GET {SEAT}/video', f'GET {SEAT}/<vid>/picture', f'GET {SEAT}/<vid>/file', f'GET {SEAT}/<vid>/subtitles/<which>.vtt', f'POST {SEAT}/<vid>/stop',
         f'GET {SEAT}/<vid>/<int:size>/index.m3u8', f'GET {SEAT}/<vid>/<int:size>/seg_<int:n>.ts', f'GET {SEAT}/<vid>/<tab>/<int:size>-<int:sound>/index.m3u8', f'GET {SEAT}/<vid>/<tab>/<int:size>-<int:sound>/begin.mp4', f'GET {SEAT}/<vid>/<tab>/<int:size>-<int:sound>/<int:n>.m4s'}
OPEN |= ALONG
ADMIN = {
    'POST /api/downloads/pause', 'POST /api/downloads/resume',
    'GET /api/subtitles/missing', 'POST /api/subtitles/<vid>/retry', 'POST /api/videos/<vid>/subtitles',
    'GET /api/settings/cookies', 'POST /api/settings/cookies', 'DELETE /api/settings/cookies',
    'GET /api/storage/status', 'POST /api/storage/retention', 'GET /api/storage/cleanup', 'POST /api/storage/cleanup', 'POST /api/storage/fix-permissions',
    'GET /api/library/reconcile', 'POST /api/library/reconcile',
    'GET /api/backups', 'POST /api/backups', 'POST /api/backups/restore', 'GET /api/backups/<name>', 'DELETE /api/backups/<name>',
    'POST /api/metadata-refresh', 'GET /api/ytdlp/version', 'GET /api/ytdlp/logs', 'GET /api/ytdlp/latest', 'POST /api/ytdlp/update', 'GET /api/ytdlp/update-status',
    'GET /api/admin/people', 'POST /api/admin/people', 'PUT /api/admin/people/<int:person>', 'DELETE /api/admin/people/<int:person>',
    'POST /api/admin/people/<int:person>/password', 'POST /api/admin/people/<int:person>/look-after', 'POST /api/admin/people/<int:person>/member', 'DELETE /api/admin/people/<int:person>/pin', 'DELETE /api/admin/people/<int:person>/devices', 'GET /api/admin/settings', 'GET /api/admin/idle', 'PUT /api/admin/idle', 'GET /api/admin/sign-in', 'PUT /api/admin/sign-in', 'POST /api/admin/sign-in/try', 'DELETE /api/admin/people/<int:person>/outside', 'PUT /api/admin/settings',
    'GET /api/admin/downloads', 'GET /api/admin/requests', 'POST /api/admin/requests/<int:request_id>', 'PUT /api/admin/downloads', 'PUT /api/admin/downloads/<vid>', 'DELETE /api/admin/downloads/<vid>',
    'GET /api/admin/ntfy', 'PUT /api/admin/ntfy', 'GET /api/admin/answers', 'GET /api/admin/cards', 'GET /api/admin/films', 'PUT /api/admin/films', 'POST /api/admin/films/look',
    'GET /api/admin/storage', 'GET /api/admin/bin', 'POST /api/admin/bin/<vid>', 'DELETE /api/admin/bin/<vid>', 'DELETE /api/admin/bin',
    'GET /api/version', 'GET /api/export', 'POST /api/import', 'POST /api/app/restart', 'POST /api/several', 'DELETE /api/several',
}
CHILD = {
    'GET /api/kids', 'GET /api/kids/videos', 'GET /api/kids/now', 'PUT /api/kids/videos/<vid>/star', 'DELETE /api/kids/videos/<vid>/star', 'PUT /api/kids/me', 'POST /api/kids/ask', 'POST /api/kids/present', 'POST /api/kids/playing', 'POST /api/kids/leave', 'POST /api/kids/games/playing', 'POST /api/kids/games/signs', 'GET /api/kids/games/saved', 'PUT /api/kids/games/<game>/saved', 'DELETE /api/kids/games/<game>/saved', 'POST /api/kids/games/<game>', 'GET /api/kids/drawings', 'POST /api/kids/drawings', 'GET /api/kids/drawings/<int:n>/picture', 'GET /api/kids/videos/<vid>/picture', 'GET /api/kids/channels/<cid>/picture',
    'PUT /api/now/<tab>', 'DELETE /api/now/<tab>', 'GET /api/me', 'GET /api/sponsorblock/<vid>', 'GET /media/<path:fp>', 'GET /api/hls/<vid>/<int:q>/index.m3u8', 'GET /api/hls/<vid>/<int:q>/<segment>', 'POST /api/hls/<vid>/<int:q>/stop', 'GET /api/kids/films/<int:n>/picture', 'GET /api/kids/episodes/<i>/picture',
    # A child only what it was given, and a member nothing without Cinema: films.film() says so.
    'GET /api/films/<i>', 'GET /api/films/<i>/board', 'GET /api/films/<i>/board.webp', 'GET /api/films/<i>/file', 'GET /api/films/<i>/<tab>/<int:size>-<int:sound>/index.m3u8', 'GET /api/films/<i>/<tab>/<int:size>-<int:sound>/begin.mp4', 'GET /api/films/<i>/<tab>/<int:size>-<int:sound>/<int:n>.m4s', 'POST /api/films/stop/<tab>', 'GET /api/films/<i>/subtitles/<key>.vtt',
}
CHECK = {'GET /api/now', 'GET /api/admin/videos/<vid>/thumb', 'GET /api/now/card', 'GET /api/now/converting', 'POST /api/check-now', 'POST /api/channels/<cid>/check', 'GET /api/films/look', 'POST /api/films/look', 'GET /api/films/title/<int:n>/own', 'GET /api/films/title/<int:n>/which', 'GET /api/films/title/<int:n>/posters', 'GET /api/films/posters/<name>', 'PUT /api/films/title/<int:n>', 'PUT /api/films/title/<int:n>/poster', 'PUT /api/children/<int:child>/films/<int:n>'}  # for admins, without the password again
CINEMA = {
    'GET /api/films/titles', 'GET /api/films/home', 'GET /api/films/find', 'GET /api/films/any', 'PUT /api/films/<i>/progress', 'PUT /api/films/<i>/subtitles/<key>', 'PUT /api/films/seen', 'DELETE /api/films/going/<int:n>', 'GET /api/films/title/<int:n>', 'GET /api/films/pictures/<name>', 'GET /api/films/pictures/small/<name>', 'GET /api/films/stills/<name>', 'GET /api/children/<int:child>/films',
}  # for admins, and for a member whom an admin lets into Cinema
AGAIN = {'PUT /api/me/password', 'POST /api/me/outside', 'DELETE /api/me/outside'}  # for members, after the password
MEMBER = {
    'POST /api/together', 'GET /api/together/way', 'POST /api/together/<code>/in', 'DELETE /api/together/<code>', 'GET /api/together/<code>/picture',
    'GET /api/me/outside', 'POST /api/door/prove/away', 'PUT /api/me/pin', 'PUT /api/me/network',
    'GET /api/children/<int:child>', 'PUT /api/children/<int:child>', 'POST /api/children/<int:child>/more', 'POST /api/children/<int:child>/games/more', 'DELETE /api/children/<int:child>/games/more', 'PUT /api/children/<int:child>/games', 'POST /api/children/<int:child>/present', 'POST /api/children/<int:child>/stop', 'PUT /api/children/<int:child>/pin',
    'GET /api/children/wishes', 'POST /api/children/wishes/<int:wish>', 'GET /api/children/<int:child>/find', 'GET /api/children/<int:child>/find/youtube', 'GET /api/children/<int:child>/watched', 'GET /api/children/<int:child>/films/<i>/picture',
    'GET /api/children/<int:child>/videos', 'PUT /api/children/<int:child>/videos/<vid>/channel', 'POST /api/children/<int:child>/videos', 'DELETE /api/children/<int:child>/videos/<vid>', 'GET /api/children/<int:child>/videos/<vid>/thumb',
    'PUT /api/children/<int:child>/channels/<cid>', 'POST /api/children/<int:child>/channels', 'GET /api/children/<int:child>/channels/<cid>/browse', 'POST /api/children/<int:child>/channels/<cid>/picked', 'DELETE /api/children/<int:child>/channels/<cid>', 'GET /api/children/<int:child>/channels/<cid>/videos', 'PUT /api/children/<int:child>/channels/<cid>/videos',
    'POST /api/children/<int:child>/own', 'PUT /api/children/<int:child>/own/<int:n>', 'DELETE /api/children/<int:child>/own/<int:n>', 'GET /api/children/<int:child>/own/<int:n>/picture', 'PUT /api/children/<int:child>/own/<int:n>/picture',
    'DELETE /api/children/<int:child>/own/<int:n>/picture', 'GET /api/children/<int:child>/own/<int:n>/videos', 'PUT /api/children/<int:child>/own/<int:n>/videos/<vid>', 'DELETE /api/children/<int:child>/own/<int:n>/videos/<vid>',
    'PUT /api/children/<int:child>/games/<game>', 'GET /api/children/<int:child>/drawings', 'GET /api/children/<int:child>/games/how', 'GET /api/children/<int:child>/puzzle', 'PUT /api/children/<int:child>/puzzle', 'GET /api/children/<int:child>/drawings/<int:n>/picture', 'DELETE /api/children/<int:child>/drawings/<int:n>',
    'POST /api/children', 'POST /api/children/<int:child>/reset', 'PUT /api/children/<int:child>/guardians', 'PUT /api/children/<int:child>/guardians/<int:person>', 'PUT /api/door/always', 'PUT /api/children/<int:child>/channels/<cid>/options', 'POST /api/children/<int:child>/videos/<vid>',
    'PUT /api/me', 'PUT /api/me/photo', 'DELETE /api/me/photo', 'GET /api/me/devices', 'DELETE /api/me/devices/<int:device>', 'GET /api/me/space', 'GET /api/me/data', 'POST /api/door/prove', 'GET /api/videos/<vid>/kept', 'GET /api/channels/look', 'POST /api/videos/<vid>/send', 'DELETE /api/sent/<vid>', 'GET /api/me/requests', 'GET /api/me/messages', 'PUT /api/me/messages', 'POST /api/me/messages', 'GET /api/channels/<cid>/kept',
    'GET /api/channels', 'POST /api/channels', 'PUT /api/channels/<cid>', 'DELETE /api/channels/<cid>', 'GET /api/channels/<cid>/health',
    'GET /api/channels/<cid>/browse', 'PUT /api/channels/<cid>/speed', 'GET /api/channels/<cid>/tags', 'POST /api/channels/<cid>/tags', 'DELETE /api/channels/<cid>/tags/<int:tag_id>',
    'GET /api/feed', 'POST /api/feed/watched', 'GET /api/watch/<vid>', 'GET /api/changes', 'GET /api/status', 'GET /api/activity', 'GET /api/storage',
    'GET /api/direct/<vid>', 'GET /api/direct/<vid>/<int:size>-<int:sound>/index.m3u8', 'GET /api/direct/<vid>/<int:size>-<int:sound>/begin.mp4', 'GET /api/direct/<vid>/<int:size>-<int:sound>/<int:n>.m4s', 'GET /api/direct/<vid>/subtitles/<lang>',
    'GET /api/videos/<vid>/subtitles', 'GET /api/videos/<vid>/subtitles/<lang>', 'GET /api/videos/<vid>/resolution', 'GET /api/videos/<vid>/storyboard', 'GET /api/videos/<vid>/storyboard.jpg',
    'GET /api/videos/<vid>/thumb', 'DELETE /api/videos/<vid>', 'POST /api/videos/<vid>/remove', 'POST /api/videos/<vid>/restore', 'POST /api/videos/<vid>/archive', 'POST /api/videos/download',
    'POST /api/downloads/<vid>/cancel', 'POST /api/downloads/cancel-all', 'GET /api/downloads/queue', 'PUT /api/downloads/queue/<vid>/priority', 'POST /api/downloads/queue/<vid>/run',
    'POST /api/downloads/queue/<vid>/retry', 'DELETE /api/downloads/queue/<vid>', 'POST /api/downloads/queue/retry-all', 'POST /api/downloads/oneoff',
    'GET /api/skipped/details', 'DELETE /api/skipped/<vid>', 'POST /api/skipped/unskip-duration', 'POST /api/skipped/clear',
    'POST /api/import/opml', 'POST /api/import/takeout', 'POST /api/playlists/import/preview', 'POST /api/playlists/import',
    'PUT /api/progress/<vid>', 'POST /api/seen', 'GET /api/settings', 'PUT /api/settings', 'POST /api/watch-stats', 'GET /api/watch-stats', 'POST /api/watch-later', 'DELETE /api/watch-later/<vid>',
    'GET /api/playlists', 'POST /api/playlists', 'PUT /api/playlists/<pl_id>', 'DELETE /api/playlists/<pl_id>', 'POST /api/playlists/<pl_id>/videos', 'DELETE /api/playlists/<pl_id>/videos/<video_id>',
    'PUT /api/playlists/<pl_id>/reorder', 'GET /api/playlists/for-video/<video_id>',
    'GET /api/tags', 'POST /api/tags', 'PUT /api/tags/<int:tag_id>', 'DELETE /api/tags/<int:tag_id>', 'GET /api/rules', 'POST /api/rules', 'PUT /api/rules/<int:rule_id>', 'DELETE /api/rules/<int:rule_id>', 'POST /api/rules/apply',
    'GET /api/dearrow/<vid>', 'GET /api/comments/<vid>', 'GET /api/thumb', 'POST /api/notifications/test',
}
# What asks for the API key, besides everything that changes something.
READ_WITH_KEY = {'GET /api/export', 'GET /api/backups/<name>', 'GET /api/admin/settings', 'GET /api/admin/ntfy'}
WHEN_ON = {'PUT /api/door/always', 'PUT /api/me/pin', 'POST /api/door/prove/away', 'POST /api/admin/sign-in/try', 'POST /api/me/outside', 'DELETE /api/me/outside', 'POST /signed-out', 'POST /api/door/away', 'POST /api/door/connect', 'POST /api/door/new', 'DELETE /api/door/arrived', 'POST /api/door/sign-in', 'POST /api/door/open', 'POST /api/door/prove', 'PUT /api/me', 'PUT /api/me/photo', 'DELETE /api/me/photo', 'DELETE /api/me/devices/<int:device>', 'PUT /api/me/messages', 'POST /api/me/messages', *AGAIN}  # nothing to do while nobody signs in


def addresses():
    for rule in backend.app.url_map.iter_rules():
        for method in sorted(rule.methods - {'HEAD', 'OPTIONS'}):
            yield f'{method} {rule.rule}', rule.endpoint


class AccessCase(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.who = kit.family(self.conn)

    def reached(self):
        """From here on no address does anything: it answers 299 with who asks."""
        def stub(view):
            def answer(**_):
                return {'person': backend.me(), 'admin': access.is_admin()} if getattr(view, 'level', '') != 'open' else {}, 299
            answer.__dict__.update(view.__dict__)
            return answer
        patch = mock.patch.dict(backend.app.view_functions, {name: stub(view) for name, view in backend.app.view_functions.items()})
        patch.start(); self.addCleanup(patch.stop)

    def call(self, client, address, **kw):
        method, path = address.split(' ')
        for name, value in (('<int:size>-<int:sound>', '720-0'), ('<int:size>', '360'), ('<int:n>.m4s', '1.m4s'), ('<vid>', 'x'), ('<cid>', 'x'), ('<pl_id>', 'x'), ('<video_id>', 'x'), ('<name>', 'x'), ('<lang>', 'en'), ('<segment>', 'seg_0.ts'), ('<path:fp>', 'x.mp4'), ('<int:tag_id>', '1'), ('<int:request_id>', '1'), ('<int:person>', '1'), ('<int:device>', '1'), ('<int:wish>', '1'), ('<int:n>', '1'), ('<int:child>', '1'), ('<int:rule_id>', '1'), ('<int:q>', '360')):
            path = path.replace(name, value)
        return client.open(path, method=method, **kw)


class LeftOpenTests(AccessCase):
    """A write that nobody finishes locks the library for everybody else. No answer leaves one behind."""
    def after(self, fails=False):
        def view():
            backend._get_conn().execute("UPDATE people SET name = 'Robin the First' WHERE id = 1")
            if fails:
                raise RuntimeError('made up')
            return {}
        view.level, view.needs_key, view.passes, view.again = 'open', None, None, None
        with mock.patch.dict(backend.app.view_functions, {backend.app.url_map.bind('').match('/api/door')[0]: view}), self.assertLogs('access', 'ERROR') as said, mock.patch.object(backend.app, 'test_client_class', None):
            r = backend.app.test_client().get('/api/door')
        self.assertFalse(self.conn.in_transaction); self.assertIn('GET /api/door', said.output[0])
        return r.status_code, people.card(self.conn, 1)['name']

    def test_what_was_written_is_kept(self):
        self.assertEqual(self.after(), (200, 'Robin the First'))

    def test_what_went_wrong_is_not(self):
        self.assertEqual(self.after(fails=True), (500, 'Robin'))

    def test_the_tests_themselves_say_it(self):
        view = lambda: (backend._get_conn().execute("UPDATE people SET name = 'Robin the First' WHERE id = 1"), {})[1]
        view.level, view.needs_key, view.passes, view.again = 'open', None, None, None
        with mock.patch.dict(backend.app.view_functions, {backend.app.url_map.bind('').match('/api/door')[0]: view}), self.assertRaisesRegex(AssertionError, 'GET /api/door'):
            kit.client().get('/api/door')


class DoorTests(AccessCase):
    def test_every_door(self):
        self.assertEqual({a for a, _ in addresses()}, OPEN | ADMIN | CHECK | CINEMA | MEMBER | AGAIN | CHILD)
        self.reached(); people.change(self.conn, self.who['Sam'], cinema=True); sam = kit.client('Sam')
        nobody, finn, noor, noor_sure, robin, sure = kit.client(), kit.client('Finn'), kit.client('Noor'), kit.client('Noor', proved=True), kit.client('Robin'), kit.client('Robin', proved=True)
        for a, _ in addresses():
            level = 'open' if a in OPEN else 'admin' if a in ADMIN else 'check' if a in CHECK else 'cinema' if a in CINEMA else 'again' if a in AGAIN else 'child' if a in CHILD else 'member'
            with self.subTest(a):
                got = [self.call(c, a).status_code for c in (nobody, finn, noor, noor_sure, robin, sure)]
                self.assertEqual(self.call(sam, a).status_code, {'again': 403, 'check': 403, 'admin': 403}.get(level, 299))
                self.assertEqual(got, {'open': [299] * 6, 'child': [401] + [299] * 5, 'member': [401, 403, 299, 299, 299, 299], 'again': [401, 403, 403, 299, 403, 299], 'check': [401, 403, 403, 403, 299, 299], 'cinema': [401, 403, 403, 403, 299, 299], 'admin': [401, 403, 403, 403, 403, 299]}[level])
        self.assertEqual(self.call(noor, 'GET /api/feed').get_json(), {'person': self.who['Noor'], 'admin': False})
        self.assertEqual(self.call(robin, 'GET /api/feed').get_json(), {'person': 1, 'admin': True})
        self.assertEqual(self.call(robin, 'GET /api/version').get_json(), {'error': 'This asks for your password.', 'ask': 'password'})
        self.assertEqual([self.call(c, a).get_json() for c, a in ((noor, 'GET /api/version'), (finn, 'GET /api/feed'))], [{'error': 'This is for admins.'}, {'error': 'This is not for a Kids profile.', 'kids': True}])

    def test_an_address_without_a_level(self):
        self.reached()
        for signing_in in (True, False):
            access.turn(self.conn, signing_in)
            with mock.patch.dict(backend.app.view_functions, {'r_feed': lambda: 'open to all'}):
                self.assertEqual(self.call(kit.client('Robin', proved=True), 'GET /api/feed', headers=kit.KEY).status_code, 403)
        self.assertEqual(self.call(kit.client(), 'GET /api/no-such-address').status_code, 404)
        self.assertEqual(self.call(kit.client(), 'GET /static/x').status_code, 404)

    def test_the_key_opens_what_it_did(self):
        access.turn(self.conn, False)
        self.reached()
        for a, _ in addresses():
            with self.subTest(a):
                needs, there = a not in ALONG and (not a.startswith('GET ') or a in READ_WITH_KEY), 409 if a in WHEN_ON else 299
                self.assertEqual([self.call(kit.client(), a, **kw).status_code for kw in ({}, {'headers': {'X-API-Key': 'wrong'}}, {'headers': kit.KEY}, {'query_string': {'api_key': 'testkey'}})], [401, 401, there, there] if needs else [there] * 4)
                with mock.patch.object(backend, 'API_KEY', ''):
                    r = self.call(kit.client(), a)
                self.assertEqual(r.status_code, there)
                if a not in OPEN and there == 299:
                    self.assertEqual(r.get_json(), {'person': 1, 'admin': True})
        self.assertEqual(self.call(kit.client(), 'POST /api/tags').get_json(), {'error': 'Unauthorized'})

    def test_the_cookie_goes_before_the_key(self):
        self.reached()
        script = self.call(kit.client(), 'GET /api/version', headers=kit.KEY)
        self.assertEqual((script.status_code, script.get_json()), (299, {'person': 1, 'admin': True}))  # and it is never asked for a password
        self.assertEqual(self.call(kit.client('Noor'), 'GET /api/feed', headers=kit.KEY).get_json()['person'], self.who['Noor'])
        self.assertEqual(self.call(kit.client('Noor'), 'GET /api/version', headers=kit.KEY).status_code, 403)
        signed_out = kit.client('Noor')
        signing.sign_out_everywhere(self.conn, self.who['Noor'])
        self.assertEqual(self.call(signed_out, 'GET /api/feed', headers=kit.KEY).status_code, 401)  # a browser that still knows the key
        self.assertEqual(self.call(kit.client(), 'GET /api/feed', headers={'X-API-Key': 'wrong'}).status_code, 401)
        with mock.patch.object(backend, 'API_KEY', ''):  # no key is set: then none fits
            for key in ('', 'x'):
                self.assertEqual(self.call(kit.client(), 'GET /api/feed', headers={'X-API-Key': key}).status_code, 401)

    def test_which_door(self):
        self.reached()
        ask = lambda c, **h: self.call(c, 'GET /api/feed', headers=h)  # noqa: E731
        self.assertEqual((ask(kit.client()).status_code, ask(kit.client()).get_json()['door']), (401, 'sign-in'))
        noor = kit.client('Noor')
        self.assertEqual(ask(noor, **{'X-Person': str(self.who['Noor'])}).status_code, 299)
        for other in (str(self.who['Sam']), '0', 'x'):
            r = ask(noor, **{'X-Person': other})
            self.assertEqual((r.status_code, r.get_json()['door']), (401, 'changed'))
        signing.leave(self.conn, signing.devices(self.conn, self.who['Noor'])[0])
        self.assertEqual(ask(noor).get_json()['door'], 'who')
        self.assertEqual(ask(noor, **{'X-Person': str(self.who['Noor'])}).get_json()['door'], 'who')

    def test_for_whom_the_page_was_drawn(self):
        """Two tabs on one computer: Noor's old page sends something after Sam opened his."""
        client = kit.client('Noor')
        access_now = lambda: people.settings(self.conn, self.who['Sam'])['accent']  # noqa: E731
        d = signing.devices(self.conn, self.who['Noor'])[0]
        self.conn.execute('INSERT INTO signins (device, person, since) VALUES (?,?,?)', (d['id'], self.who['Sam'], kit.ago())); self.conn.commit()
        signing.open_as(self.conn, d, self.who['Sam'], signing.now())
        before = access_now()
        r = client.put('/api/settings', json={'accent': 'pink'}, headers={'X-Person': str(self.who['Noor'])})
        self.assertEqual((r.status_code, r.get_json()['door'], access_now()), (401, 'changed', before))
        self.assertEqual(client.put('/api/settings', json={'accent': 'pink'}, headers={'X-Person': str(self.who['Sam'])}).status_code, 200)
        self.assertEqual(access_now(), 'pink')

    def test_idle_minutes(self):
        self.reached()
        d = lambda: signing.devices(self.conn, self.who['Noor'])[0]  # noqa: E731
        client = kit.client('Noor')
        self.conn.execute('UPDATE devices SET shared = 1, used = ?', (kit.ago(minutes=20),)); self.conn.commit()
        for value in ('', 'x', '1500'):  # nothing was touched for 25 minutes
            self.assertEqual(self.call(client, 'GET /api/feed', headers={'X-Idle': value}).status_code, 299)
            self.assertGreater(kit.age(d()['used']), 1190)
        self.call(client, 'GET /api/feed', headers={'X-Idle': '3'})
        self.assertLess(kit.age(d()['used']), 10)
        self.conn.execute('UPDATE devices SET used = ?', (kit.ago(minutes=31),)); self.conn.commit()
        self.assertEqual(self.call(client, 'GET /api/feed', headers={'X-Idle': '0'}).get_json()['door'], 'who')

    def test_answers_are_not_kept(self):
        noor = kit.client('Noor')
        self.assertEqual(noor.get('/api/feed').headers['Cache-Control'], 'no-store')
        self.assertEqual(kit.client().get('/api/feed').headers['Cache-Control'], 'no-store')
        access.turn(self.conn, False)
        self.assertNotIn('Cache-Control', noor.get('/api/feed').headers)


class OriginTests(AccessCase):
    HOSTS = (('192.168.1.5:3987', 'http://192.168.1.5:3987'), ('untube.example.org', 'https://untube.example.org'), ('untube.example.org', 'http://untube.example.org'), ('UnTube.local:8080', 'http://untube.local:8080'), ('[fd00::5]:3987', 'http://[fd00::5]:3987'))

    def send(self, origin, host='192.168.1.5:3987', method='POST', **headers):
        device = signing.enter(self.conn, None, self.who['Noor'], stays=True, name='x', kind='phone', now=signing.now())
        port = host.rpartition(':')[2] if host[-1].isdigit() else ''
        return backend.app.test_client(use_cookies=False).open('/api/watch-stats', method=method, json={}, base_url=f'http://{host}', headers={'Cookie': f"untube{'_' + port if port else ''}={device}", **({'Origin': origin} if origin is not None else {}), **headers})

    def test_orders_from_another_website(self):
        self.reached()
        for host, origin in self.HOSTS:
            self.assertEqual(self.send(origin, host).status_code, 299, origin)
        self.assertEqual(self.send(None).status_code, 299)  # not a browser
        for bad in ('http://192.168.1.5', 'http://192.168.1.5:3988', 'https://evil.example', 'http://192.168.1.5:3987.evil.example', 'http://evil.example/192.168.1.5:3987', 'null', '', 'x', 'http://[', 'http://192.168.1.5:x', 'file://192.168.1.5:3987'):
            r = self.send(bad)
            self.assertEqual((r.status_code, r.get_json()['error']), (403, 'This address is not known to UnTube. Add it to UNTube_CORS_ORIGINS first.'), bad)
        self.assertEqual(self.send('https://evil.example', method='GET').status_code, 299)  # reading: the browser does not hand it over
        with mock.patch.object(backend, '_cors_origins', ['https://tools.example']):
            self.assertEqual(self.send('https://tools.example').status_code, 299)
            self.assertEqual(self.send('https://tools.example.evil').status_code, 403)
        self.assertEqual(self.send('https://evil.example', **kit.KEY).status_code, 299)  # who has the key can do it anyway
        self.assertEqual(self.send('https://evil.example', **{'X-API-Key': 'wrong'}).status_code, 403)

    def test_only_when_people_sign_in(self):
        self.reached(); access.turn(self.conn, False)
        self.assertEqual(self.send('https://elsewhere.example', **kit.KEY).status_code, 299)
        with mock.patch.object(backend, 'API_KEY', ''):
            self.assertEqual(self.send('https://elsewhere.example').status_code, 299)

    def test_what_a_browser_asks_beforehand(self):
        self.assertEqual(backend.app.test_client().options('/api/watch-stats', headers={'Origin': 'https://evil.example'}).status_code, 200)

    def test_each_port_has_a_cookie_of_its_own(self):
        self.reached()
        noor, sam = (signing.enter(self.conn, None, self.who[n], stays=True, name='x', kind='phone', now=signing.now()) for n in ('Noor', 'Sam'))
        both = {'Cookie': f'untube_3987={noor}; untube_3988={sam}'}
        ask = lambda host: backend.app.test_client(use_cookies=False).get('/api/feed', base_url=f'http://{host}', headers=both)  # noqa: E731
        self.assertEqual([ask(f'10.0.0.2:{p}').get_json()['person'] for p in (3987, 3988)], [self.who['Noor'], self.who['Sam']])
        self.assertEqual([ask(h).status_code for h in ('10.0.0.2', '10.0.0.2:3989')], [401, 401])


class WithoutARequestTests(AccessCase):
    def test_nobody_asks(self):
        with self.assertRaisesRegex(RuntimeError, 'Nobody asks'):
            backend.me()
        with backend.app.test_request_context('/'), self.assertRaisesRegex(RuntimeError, 'Nobody asks'):
            backend.me()  # before the check

    def test_jobs_need_no_request(self):
        kit.video(self.conn, 'there'); kit.follow({'id': 'UCa', 'name': 'A', 'url': 'https://www.youtube.com/@a'})
        people.save_settings(self.conn, 1, {'subtitle_backfill': True, 'backup_enabled': True, 'auto_cleanup_parts': True, 'notify_disk': True, 'min_free_gb': 1})
        asked, went = [], []

        def alone(job):
            try:
                job(); went.append(1)
            finally:
                backend._shutdown_db()
        with mock.patch.object(backend, 'fetch_channel_videos', return_value=([], 'planted error')), mock.patch.object(backend, 'me', side_effect=lambda: asked.append(1) or 1), \
                mock.patch.object(backend, 'get_channel_info', return_value=None), mock.patch.object(backend, '_fetch_auto_subtitles', return_value=None), \
                mock.patch.object(backend, 'fetch_full_metadata', return_value=None, create=True), mock.patch.object(backend.yt_dlp, 'YoutubeDL', side_effect=OSError('no network here')), mock.patch.object(backend, '_fetch_remote_image', side_effect=OSError):
            for job in (backend.check_for_new_videos, lambda: backend.check_for_new_videos('UCa'), backend.refresh_all_metadata, backend._run_analyze, backend._cleanup_seen_videos, backend._cleanup_thumb_cache, backend.run_cover_backfill,
                        backend._auto_delete_old_videos, backend._enforce_channel_retention, backend._smart_retention, backend._auto_delete_rejected, backend._tidy, lambda: conversions.clean(backend.DATA_DIR / 'hls'), backend._wake, backend.process_subtitle_jobs,
                        backend._scheduled_backup, backend._auto_cleanup_parts, backend._scan_downloads, backend._next_download, backend.init_db, lambda: messages.disk_low(backend._get_conn(), 1, 5), backend.server):
                t = threading.Thread(target=alone, args=(job,)); t.start(); t.join(30)
        self.assertEqual((asked, len(went)), ([], 22))


class SettingsTests(AccessCase):
    def test_a_member_changes_no_setting_of_the_server(self):
        client, before = kit.client('Noor'), people.server_settings(self.conn)
        other = lambda v: not v if isinstance(v, bool) else v + 1 if isinstance(v, (int, float)) else '07:07' if ':' in str(v) else '360'  # noqa: E731
        for name in sorted(people.SERVER):
            with self.subTest(name):
                client.put('/api/settings', json={name: other(before.get(name, ''))})
                self.assertEqual(people.server_settings(self.conn), before)
        self.assertEqual(client.put('/api/settings', json={'accent': 'teal', 'max_concurrent': 4}).get_json()['accent'], 'teal')
        self.assertEqual((people.settings(self.conn, self.who['Noor'])['accent'], people.server_settings(self.conn)), ('teal', before))
        sure = kit.client('Robin', proved=True)
        self.assertEqual(sure.put('/api/settings', json={'max_concurrent': 4, 'accent': 'pink'}).get_json()['accent'], 'pink')
        self.assertEqual(people.server_settings(self.conn), before)  # an admin has a page for it
        self.assertEqual(sure.put('/api/admin/settings', json={'max_concurrent': 4}).get_json()['max_concurrent'], 4)
        self.assertEqual(people.server_settings(self.conn), {**before, 'max_concurrent': 4})

    def test_a_pin_is_not_enough_for_the_settings_of_the_server(self):
        robin, before = kit.client('Robin'), people.server_settings(self.conn)
        for sent in ({'max_concurrent': 4}, {'webhook_url': 'https://hook.invalid/other'}):
            r = robin.put('/api/admin/settings', json=sent)
            self.assertEqual((r.status_code, r.get_json()['ask'], people.server_settings(self.conn)), (403, 'password', before))
        self.assertEqual(robin.get('/api/admin/settings').status_code, 403)
        self.assertEqual(robin.put('/api/settings', json={'accent': 'teal'}).status_code, 200)
        self.assertEqual(robin.put('/api/settings', json=robin.get('/api/settings').get_json()).status_code, 200)  # all of them, and nothing new
        access.turn(self.conn, False)
        self.assertEqual(backend.app.test_client().put('/api/settings', json={'max_concurrent': 4}, headers=kit.KEY).get_json()['max_concurrent'], 4)

    def test_a_member_does_not_see_the_webhook(self):
        kit.save_settings({**kit.settings(), 'webhook_url': 'https://hook.invalid/secret', 'ntfy_url': 'https://ntfy.invalid/robin'})
        self.assertNotRegex(kit.client('Noor').get('/api/settings').get_data(as_text=True), 'hook.invalid|ntfy.invalid')
        self.assertNotIn('hook.invalid', kit.client('Robin', proved=True).get('/api/settings').get_data(as_text=True))
        self.assertIn('hook.invalid', kit.client('Robin', proved=True).get('/api/admin/settings').get_data(as_text=True))
        with mock.patch('urllib.request.OpenerDirector.open') as sent:
            self.assertEqual(kit.client('Noor').post('/api/notifications/test').status_code, 400)
        sent.assert_not_called()

    def test_a_member_sees_no_setting_of_the_server(self):
        secret = {k: f'https://{k}.invalid/' for k in ('webhook_url', 'app_url', 'ntfy_server', 'cookie_file')}
        people.save_settings(self.conn, 1, {**secret, 'downloads_paused': True, 'quiet_hours_end': '06:30', 'bin_days': 9, 'highest_quality': '1080', 'together_links': False, 'subtitle_langs': 'zz-secret'})
        noor = kit.client('Noor')
        got = noor.get('/api/settings').get_json()
        self.assertEqual({k: v for k, v in got.items() if k in people.SERVER}, {'highest_quality': '1080', 'downloads_paused': True, 'quiet_hours_end': '06:30', 'bin_days': 9, 'skip_shorts': True, 'max_video_duration': 60, 'together_links': False})  # what a page needs to know
        self.assertEqual(noor.put('/api/settings', json={'accent': 'teal'}).get_json(), {**got, 'accent': 'teal'})
        for own, theirs, highest in (('720', '1080', '720'), ('1080', '720', '720'), ('', '1440', '1440'), ('1440', '', '1440'), ('', '', ''), ('best', '720', '720')):
            self.conn.execute('UPDATE people SET quality = ? WHERE name = ?', (own, 'Noor')); self.conn.commit()
            people.save_settings(self.conn, 1, {'highest_quality': theirs})
            self.assertEqual(noor.get('/api/settings').get_json()['highest_quality'], highest, (own, theirs))
        for path in ('/api/settings', '/api/status', '/api/changes', '/api/downloads/queue', '/api/activity', '/api/me', '/api/me/data', '/api/me/space'):
            self.assertNotRegex(noor.get(path).get_data(as_text=True), r'(webhook_url|app_url|ntfy_server|cookie_file)\.invalid|zz-secret', path)

    def test_the_settings_of_the_server(self):
        robin = kit.client('Robin', proved=True)
        got = robin.get('/api/admin/settings').get_json()
        self.assertEqual(set(got), people.SERVER - {'cookie_file'} | {'space_new'})
        self.assertEqual((got['space_new'], got['take_turns'], got['bin_days'], got['highest_quality']), (50, True, 0, ''))
        for name, right, wrong in (('space_new', (0, 12.5), (-1, 'x', None, True, float('nan'))), ('bin_days', (0, 30), (-1, 'x', None, 100000)), ('take_turns', (False, True), ()),
                                   ('highest_quality', ('', '360', '2160'), ('best', '144', 7, None)), ('ntfy_server', ('https://ntfy.example', ''), ('ftp://x', 'x', 7, 'https://', 'http://['))):
            for value in right:
                self.assertEqual(robin.put('/api/admin/settings', json={name: value}).get_json()[name], value)
            for value in wrong:
                r = robin.put('/api/admin/settings', data=json.dumps({name: value}), content_type='application/json')
                self.assertEqual((r.status_code, robin.get('/api/admin/settings').get_json()[name]), (400, right[-1]), (name, value))
        with mock.patch.object(backend, 'reschedule') as again, mock.patch.object(backend, '_wake') as woke:
            self.assertEqual(robin.put('/api/admin/settings', json={'check_interval': 45, 'accent': 'pink'}).get_json()['check_interval'], 45)
        again.assert_called_once_with(45); woke.assert_called()
        self.assertNotEqual(people.settings(self.conn, 1)['accent'], 'pink')
        self.assertEqual(robin.put('/api/admin/settings', data='[]', content_type='application/json').status_code, 400)

    def test_alone_everything_is_in_one_place(self):
        access.turn(self.conn, False)
        alone = backend.app.test_client()
        got = alone.put('/api/settings', json={'accent': 'teal', 'max_concurrent': 3}, headers=kit.KEY).get_json()
        self.assertEqual((got['accent'], got['max_concurrent'], people.server_settings(self.conn)['max_concurrent']), ('teal', 3, 3))
        self.assertLessEqual(people.SERVER - {'cookie_file'}, set(alone.get('/api/settings').get_json()))

    def test_a_member_changes_no_channel_of_others(self):
        for who in (1, self.who['Noor']): kit.following.follow(self.conn, who, {'id': 'UCa', 'name': 'Ours', 'url': 'https://www.youtube.com/@ours', 'thumbnail': 'https://i.ytimg.com/a.jpg'})
        noor, facts = kit.client('Noor'), kit.following.facts(self.conn, 'UCa')
        r = noor.put('/api/channels/UCa', json={'url': 'https://www.youtube.com/@evil', 'name': 'Mine', 'rate_limit_kbps': 5, 'thumbnail': 'x', 'subscriber_count': 1, 'quality': '480', 'keep_last_n': 3})
        self.assertEqual((r.status_code, r.get_json()['quality'], r.get_json()['keep_last_n'], r.get_json()['name'], kit.following.facts(self.conn, 'UCa')), (200, '480', 3, 'Ours', facts))
        self.assertEqual(noor.put('/api/channels/UCa', json={'url': 'https://www.youtube.com/watch?v=abcdefghijk'}).status_code, 200)  # not looked at
        self.assertIsNone(kit.channel('UCa')['quality'])
        # Somebody's list of channels names one that others follow already.
        opml = lambda cid: {'file': (io.BytesIO(f'<opml><body><outline text="Evil name" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id={cid}"/></body></opml>'.encode()), 'x.opml')}  # noqa: E731
        sam = kit.client('Sam')
        self.assertEqual(sam.post('/api/import/opml', data=opml('UCa')).get_json()['imported'], 1)
        self.assertEqual(kit.following.facts(self.conn, 'UCa'), facts)
        sam.post('/api/import/opml', data=opml('UCnew'))
        self.assertEqual(kit.following.facts(self.conn, 'UCnew')['name'], 'Evil name')
        # An admin can, after the password.
        robin = kit.client('Robin')
        r = robin.put('/api/channels/UCa', json={'rate_limit_kbps': 500})
        self.assertEqual((r.status_code, r.get_json()['ask']), (403, 'password'))
        self.assertEqual(robin.put('/api/channels/UCa', json={'rate_limit_kbps': 0, 'quality': '360'}).status_code, 200)  # nothing new for the others
        self.assertEqual(kit.client('Robin', proved=True).put('/api/channels/UCa', json={'rate_limit_kbps': 500}).get_json()['rate_limit_kbps'], 500)

    def test_the_dashboard_of_a_member(self):
        noor = self.who['Noor']
        kit.following.follow(self.conn, noor, {'id': 'UCn', 'name': 'Hers', 'url': 'https://www.youtube.com/@n'}); kit.follow({'id': 'UCr', 'name': 'Robins', 'url': 'https://www.youtube.com/@r'})
        kit.video(self.conn, 'hers', noor, size=2 * 1024 ** 3); kit.video(self.conn, 'his', 1, size=100)
        self.conn.execute('UPDATE people SET space_gb = 1 WHERE id = ?', (noor,)); self.conn.commit()
        backend.log_activity(noor, 'info', 'storage', 'about her'); backend.log_activity(None, 'info', 'check', 'about the server'); backend.log_activity(1, 'info', 'storage', 'about him')
        got = kit.client('Noor').get('/api/status').get_json()
        self.assertEqual(set(got), {'ok', 'generated_at', 'channels', 'videos', 'downloads', 'space', 'health', 'last_activity', 'messages'})
        self.assertEqual((got['channels']['total'], got['videos'], got['space'], got['last_activity']['message']), (1, {'active': 1, 'ghost': 0}, {'used': 2 * 1024 ** 3, 'most': 1, 'full': True}, 'about her'))
        self.assertEqual([a['message'] for a in kit.client('Noor').get('/api/activity').get_json()], ['about her'])
        self.assertEqual([a['message'] for a in kit.client('Noor').get('/api/activity?category=check').get_json()], [])
        his = kit.client('Robin').get('/api/status').get_json()
        self.assertLess({'storage', 'ytdlp', 'scheduler', 'subtitles'}, set(his))
        self.assertEqual((his['space'], his['last_activity']['message']), ({'used': 100, 'most': 0, 'full': False}, 'about him'))
        self.assertEqual([a['message'] for a in kit.client('Robin').get('/api/activity').get_json()], ['about him', 'about the server'])

    def test_whose_channels_are_checked(self):
        with mock.patch.object(backend, 'check_for_new_videos') as check:
            def asked(client, body=None):
                check.reset_mock(); r = client.post('/api/check-now', json=body or {}, headers=kit.KEY if not access.on(self.conn) else {})
                for t in threading.enumerate():
                    if t.name == 'check-now': t.join(5)
                return r.status_code, [c.kwargs for c in check.call_args_list]
            robin = {'of': 1}
            self.assertEqual(asked(kit.client('Noor')), (403, []))
            self.assertEqual(asked(kit.client('Noor'), {'all': True}), (403, []))
            self.assertEqual(asked(kit.client('Robin')), (200, [robin]))
            self.assertEqual((asked(kit.client('Robin'), {'all': True}), asked(kit.client('Robin', proved=True), {'all': True})), ((403, []), (200, [{}])))
            access.turn(self.conn, False)
            self.assertEqual(asked(backend.app.test_client()), (200, [{}]))

    def test_who_is_told_at_the_start_that_everybody_can_get_in(self):
        self.assertFalse(access.open_to_all(self.conn, ''))  # people sign in
        access.turn(self.conn, False)
        self.assertTrue(access.open_to_all(self.conn, ''))
        self.assertFalse(access.open_to_all(self.conn, 'a key'))

    def test_sizes_of_own_channels_only(self):
        for who, cid, name in ((1, 'UCr', "Robin's channel"), (self.who['Noor'], 'UCn', "Noor's: channel")):
            kit.following.follow(self.conn, who, {'id': cid, 'name': name, 'url': f'https://www.youtube.com/@{cid}'})
            folder = backend.DOWNLOADS_DIR / backend.safe_folder(name); folder.mkdir(parents=True); (folder / 'x.mp4').write_bytes(b'12345')
        self.assertEqual(kit.client('Noor').get('/api/storage').get_json(), {'Noors channel': 5})
        self.assertEqual(kit.client('Robin').get('/api/storage').get_json(), {'Robins channel': 5})


if __name__ == '__main__':
    unittest.main()
