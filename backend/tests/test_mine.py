"""What belongs to one person: name, picture, devices, space, and everything of theirs in one file."""
import io
import json
import subprocess
import unittest
from unittest import mock

import faces
import following
import kit
import library
import people
import playlists
import rules
import signing
import watching
from test_door import NOOR, PHONE, ROBIN, SAM, Browser, DoorCase

backend = kit.backend


def picture(kind='png', size='300x200', colour='red', *more):
    """A made-up picture as a browser sends it."""
    name = {'jpg': 'mjpeg', 'gif': 'gif', 'png': 'png', 'webp': 'libwebp'}[kind]
    made = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'lavfi', '-i', f'color={colour}:size={size}:rate=5', *(more or ('-frames:v', '1')), '-c:v', name, '-f', 'gif' if kind == 'gif' else 'image2pipe', 'pipe:1'], capture_output=True)
    assert made.returncode == 0 and made.stdout, made.stderr
    return made.stdout


class MineCase(DoorCase):
    def setUp(self):
        super().setUp(); self.family()
        self.noor = Browser(); self.noor.sign_in('Noor', NOOR)

    def me(self, browser=None):
        return (browser or self.noor).get('/me')[1]


class WhoIAmTests(MineCase):
    def test_name_and_picture(self):
        self.assertEqual(self.noor.put('/me', {'name': '  Noortje ', 'shape': 'clover', 'tint': 5})[0], 200)
        self.assertEqual({k: self.me()[k] for k in ('name', 'shape', 'tint')}, {'name': 'Noortje', 'shape': 'clover', 'tint': 5})
        self.assertEqual(self.noor.put('/me', {'tint': 2})[1], self.me())  # the rest stays, and the answer is who I am now
        self.assertEqual((self.me()['name'], self.me()['shape'], self.me()['tint']), ('Noortje', 'clover', 2))
        before = self.me()
        for bad in ({'name': 'robin'}, {'name': ''}, {'name': None}, {'shape': 'x;}'}, {'shape': 3}, {'tint': 8}, {'tint': -1}, {'tint': '1'}, {'tint': True}, {'name': 'Fine', 'tint': 9}):
            self.assertEqual((self.noor.put('/me', bad)[0], self.me()), (400, before), bad)
        for nothing in ({}, {'role': 'admin', 'id': 1, 'photo': 7, 'asks': True, 'space_gb': 0, 'password': 'x'}):
            self.assertEqual((self.noor.put('/me', nothing)[0], self.me()), (200, before))
        self.assertEqual(people.card(self.conn, 1)['name'], 'Robin')

    def test_who_uses_this_device(self):
        self.noor.put('/me', {'shared': True})
        self.assertTrue(self.me()['shared'])
        self.noor.put('/me', {'shared': False})
        self.assertFalse(self.me()['shared'])
        self.noor.sign_in('Sam', SAM)  # now two people did
        self.noor.put('/me', {'shared': False}); me = self.me(); self.assertEqual((me['shared'], me['always']), (True, me['id']))  # several signed in, and it is always this one
        self.noor.post('/door/sign-out')
        phone = Browser(); phone.sign_in('Sam', SAM); phone.put('/me', {'shared': True}); phone.post('/door/leave')
        self.assertEqual(phone.door()['at'], 'who')
        script = Browser(); script.headers.update(kit.KEY)
        with mock.patch.object(backend, 'API_KEY', 'testkey'):
            self.assertEqual(script.put('/me', {'shared': True})[0], 400)  # it has no device

    def test_only_when_people_sign_in(self):
        alone = Browser(); robin = Browser(); robin.sign_in('Robin', ROBIN)
        for who in list(self.who.values())[1:]: self.conn.execute('DELETE FROM people WHERE id = ?', (who,))
        self.conn.commit(); robin.ask('DELETE', '/several')
        for method, path in (('PUT', '/me'), ('PUT', '/me/photo'), ('DELETE', '/me/photo'), ('DELETE', '/me/devices/1'), ('PUT', '/me/pin'), ('PUT', '/me/password')):
            self.assertEqual(alone.ask(method, path), (409, {'error': 'Nobody signs in here.'}), path)


class LanguageTests(MineCase):
    def test_everybody_has_their_own(self):
        self.assertEqual(self.me()['language'], 'auto')
        self.assertEqual(self.noor.put('/settings', {'language': 'nl'})[0], 200)
        robin = Browser(); robin.sign_in('Robin', ROBIN)
        self.assertEqual((self.me()['language'], self.me(robin)['language']), ('nl', 'auto'))


class PhotoTests(MineCase):
    def send(self, data, browser=None, name='me.png'):
        return (browser or self.noor).ask('PUT', '/me/photo', data={'file': (io.BytesIO(data), name)}, content_type='multipart/form-data')

    def face(self, who='Noor', browser=None):
        browser = browser or self.noor
        browser.ask('GET', f'/people/{self.who[who]}/face')
        return browser.last

    def probe(self, data):
        r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'csv=p=0', '-'], input=data, capture_output=True, text=False)
        return r.stdout.decode().strip()

    def test_my_photo(self):
        self.assertEqual((self.me()['photo'], self.face().status_code), (0, 404))
        numbers = [0]
        for data in (picture(), picture('jpg', '4000x3000'), picture('webp'), picture('gif', '64x64', 'blue', '-t', '1'), picture(size='10x500')):
            status, me = self.send(data)
            self.assertEqual((status, me), (200, self.me()))
            numbers.append(me['photo'])
            r = self.face()
            self.assertEqual((r.status_code, r.mimetype, self.probe(r.data)), (200, 'image/jpeg', 'mjpeg,256,256'))
            self.assertIn('private', r.headers['Cache-Control'])
        self.assertEqual(numbers, sorted(set(numbers)))  # each has a number of its own, so no browser shows the old one
        self.assertEqual([p.name for p in (backend.DATA_DIR / 'faces').iterdir()], [f"{self.who['Noor']}.jpg"])

        kept = self.face().data
        for bad in (b'', b'no picture at all', b'\x89PNG\r\n\x1a\n and then nothing', b'#EXTM3U\n#EXTINF:1,\nfile:///etc/passwd\n', b'<svg xmlns="http://www.w3.org/2000/svg"/>', picture()[:200]):
            self.assertEqual(self.send(bad), (400, {'error': 'UnTube cannot read this picture. Choose a JPEG, PNG, WebP or GIF.'}), bad[:20])
        self.assertEqual(self.send(picture() + bytes(faces.MOST)), (413, {'error': 'Choose a picture of at most 10 MB.'}))
        self.assertEqual(self.noor.put('/me/photo', {})[0], 400)
        with mock.patch.object(faces, 'PIXELS', 1000):  # small to send, endless to open
            self.assertEqual(self.send(picture())[0], 400)
        self.assertEqual((self.face().data, self.me()['photo']), (kept, numbers[-1]))

        self.assertEqual(self.noor.ask('DELETE', '/me/photo'), (200, self.me()))
        self.assertEqual((self.me()['photo'], self.face().status_code, list((backend.DATA_DIR / 'faces').iterdir())), (0, 404, []))
        self.assertEqual(self.noor.ask('DELETE', '/me/photo')[0], 200)  # once more
        self.assertGreater(self.send(picture())[1]['photo'], numbers[-1])

    def test_whose_face(self):
        self.send(picture())
        robin, stranger = Browser(), Browser()
        robin.sign_in('Robin', ROBIN)
        self.assertEqual((self.face(browser=robin).status_code, self.face(browser=stranger).status_code), (200, 404))
        robin.post('/door/leave')  # Robin's phone, on which Noor never signed in
        self.assertEqual(self.face(browser=robin).status_code, 404)
        self.noor.post('/door/leave')
        self.assertEqual(self.face().status_code, 200)  # "Who's watching?" shows her
        self.assertEqual([self.face(who, self.noor).status_code for who in ('Robin', 'Sam')], [404, 404])
        self.who['Nobody'] = 99
        self.assertEqual(self.face('Nobody', robin).status_code, 404)

    def test_a_photo_that_is_gone_from_the_disk(self):
        self.send(picture())
        (backend.DATA_DIR / 'faces' / f"{self.who['Noor']}.jpg").unlink()
        self.assertEqual(self.face().status_code, 404)


class DevicesTests(MineCase):
    def test_my_devices_only(self):
        tablet, sams = Browser(), Browser()
        self.later(minutes=5)
        tablet.post('/door/sign-in', {'name': 'Sam', 'password': SAM, 'stays': True, 'device': {'name': 'iPad', 'kind': 'tablet'}})
        tablet.post('/door/sign-in', {'name': 'Noor', 'password': NOOR, 'stays': True, 'device': {'name': 'iPad', 'kind': 'tablet'}})
        sams.sign_in('Sam', SAM)
        mine = self.noor.get('/me/devices')[1]
        self.assertEqual([{k: v for k, v in d.items() if k not in ('id', 'used')} for d in mine], [
            {'name': 'iPad', 'kind': 'tablet', 'shared': True, 'this': False}, {'name': 'iPhone', 'kind': 'phone', 'shared': False, 'this': True}])
        self.assertEqual(mine[0]['used'], self.moment.isoformat())
        theirs = next(d['id'] for d in sams.get('/me/devices')[1] if d['this'])
        for no in (theirs, 999):
            self.assertEqual(self.noor.ask('DELETE', f'/me/devices/{no}')[0], 404)
        self.assertEqual(self.noor.ask('DELETE', f"/me/devices/{mine[0]['id']}"), (200, {'ok': True}))
        self.assertEqual((tablet.door()['at'], [p['name'] for p in tablet.door()['people']]), ('who', ['Sam']))  # Sam still can
        self.assertEqual(sams.get('/me')[0], 200)
        self.assertEqual(self.noor.ask('DELETE', f"/me/devices/{mine[0]['id']}")[0], 404)  # it was signed out elsewhere meanwhile
        self.assertEqual(self.noor.ask('DELETE', f"/me/devices/{mine[1]['id']}"), (200, {'ok': True, 'at': 'sign-in'}))  # this one
        self.assertEqual((self.noor.cookie(), self.noor.get('/me')[0]), (None, 401))


class SpaceTests(MineCase):
    def test_my_space(self):
        noor, sam = self.who['Noor'], self.who['Sam']
        for vid, size, who in (('ours', 9000, (noor, sam, 1)), ('big', 5000, (noor,)), ('small', 10, (noor,)), ('hers', 70000, (sam,))):
            for person in who: kit.video(self.conn, vid, person, size=size)
        kit.video(self.conn, 'no', noor, 'rejected', size=40); kit.video(self.conn, 'gone', noor, 'removed', size=80000)
        self.conn.execute('UPDATE people SET space_gb = 25 WHERE id = ?', (noor,)); self.conn.commit()
        got = self.noor.get('/me/space')[1]
        self.assertEqual((got['used'], got['most']), (3000 + 5000 + 10 + 40, 25))
        self.assertEqual([(v['id'], v['part']) for v in got['videos']], [('big', 5000), ('ours', 3000), ('no', 40), ('small', 10)])
        self.assertEqual(set(got['videos'][0]), {'id', 'title', 'channel_name', 'part'})  # not how many others have it
        for n in range(60): kit.video(self.conn, f'more{n}', noor, size=100 + n)
        self.assertEqual(len(self.noor.get('/me/space')[1]['videos']), 50)


class DataTests(MineCase):
    def test_my_data_is_mine(self):
        noor = self.who['Noor']
        for name, who in self.who.items():
            if name == 'Finn': continue
            following.follow(self.conn, who, {'id': 'UCour', 'name': 'Ours', 'url': 'https://www.youtube.com/@ours'})
            following.follow(self.conn, who, {'id': 'UC' + name, 'name': f'{name} channel', 'url': f'https://www.youtube.com/@{name}'})
            kit.video(self.conn, f'{name}-one', who, title=f'{name} video', channel_id='UCour'); kit.video(self.conn, 'shared', who, title='For all', channel_id='UCour')
            watching.set_time(self.conn, who, f'{name}-one', 61.5); watching.saw(self.conn, who, 'shared'); watching.later(self.conn, who, 'shared', 'today')
            pl = playlists.make(self.conn, who, f'{name} list', 'about it')['id']; playlists.put_in(self.conn, who, pl, ['shared', f'{name}-one'])
            tag = rules.make_tag(self.conn, who, f'{name} tag', '#123456'); rules.tag_channel(self.conn, who, 'UCour', tag)
            rules.make_rule(self.conn, who, name=f'{name} rule', pattern='for all', tag_id=tag); rules.apply(self.conn, who, 'shared')
            people.save_settings(self.conn, who, {'ntfy_url': f'https://ntfy.invalid/{name}', 'accent': 'teal'}, server=False)
        status, got = self.noor.get('/me/data')
        self.assertIn(f'attachment; filename=untube-', self.noor.last.headers['Content-Disposition'])
        text = json.dumps(got)
        self.assertNotRegex(text, 'Robin|Sam|ntfy|scrypt')
        self.assertEqual((got['version'], got['name']), (1, 'Noor'))
        self.assertEqual([(c['id'], c['name'], c['url']) for c in got['channels']], [('UCour', 'Ours', 'https://www.youtube.com/@ours'), ('UCNoor', 'Noor channel', 'https://www.youtube.com/@Noor')])
        self.assertEqual([(v['id'], v['title'], v['channel'], v['seconds']) for v in got['history']], [('Noor-one', 'Noor video', 'Channel A', 61.5), ('shared', 'For all', 'Channel A', 0)])
        self.assertTrue(got['history'][0]['when'] and not got['history'][1]['when'])
        self.assertEqual([(v['id'], v['title'], v['bucket']) for v in got['watch_later']], [('shared', 'For all', 'today')])
        self.assertEqual([(p['name'], p['description'], [v['id'] for v in p['videos']]) for p in got['playlists']], [('Noor list', 'about it', ['shared', 'Noor-one'])])
        self.assertEqual(got['tags'], [{'name': 'Noor tag', 'color': '#123456', 'channels': ['UCour'], 'videos': ['shared']}])
        self.assertEqual([(r['name'], r['pattern'], r['tag']) for r in got['rules']], [('Noor rule', 'for all', 'Noor tag')])
        self.assertEqual(library.states(self.conn, noor), {'shared': 'active', 'Noor-one': 'active'})



class SkippedTests(MineCase):
    """What somebody skipped is theirs. What YouTube gives nobody is for the admins, and stands apart."""

    def setUp(self):
        super().setUp()
        library.skip(self.conn, 1, 'robins-long', 'UCa', 'longer than 60 min (75 min)')
        library.skip(self.conn, 2, 'noors-long', 'UCa', 'longer than 60 min (90 min)')
        kit.fill(self.conn, 'skipped_ids', {'video_id': 'members', 'reason': 'Members only', 'channel_id': 'UCa', 'created_at': kit.ago(days=1)})
        self.robin = Browser(); self.robin.sign_in('Robin', ROBIN)

    def listed(self, browser):
        return {r['video_id']: r['refused'] for r in browser.get('/skipped/details')[1]}

    def test_each_says_whose_it_is(self):
        self.assertEqual(self.listed(self.robin), {'robins-long': False, 'members': True})
        self.assertEqual(self.listed(self.noor), {'noors-long': False})

    def test_allowing_all_of_one_kind_leaves_the_other(self):
        self.assertEqual(self.robin.post('/skipped/clear', {'of': 'nobody'})[1]['removed'], 1)
        self.assertEqual(self.listed(self.robin), {'robins-long': False})
        kit.fill(self.conn, 'skipped_ids', {'video_id': 'members', 'reason': 'longer than nothing', 'channel_id': 'UCa', 'created_at': ''})
        self.assertEqual(self.robin.post('/skipped/unskip-duration', {'of': 'me'})[1]['removed'], 1)
        self.assertEqual(self.listed(self.robin), {'members': True})
        library.skip(self.conn, 1, 'robins-long', 'UCa', 'private')
        self.assertEqual(self.robin.post('/skipped/clear', {'of': 'me'})[1]['removed'], 1)
        self.assertEqual(self.listed(self.robin), {'members': True})
        self.assertEqual(self.listed(self.noor), {'noors-long': False})

    def test_a_member_allows_nothing_of_the_server(self):
        self.assertEqual(self.noor.post('/skipped/clear', {'of': 'nobody'})[1]['removed'], 0)
        self.assertEqual(self.noor.post('/skipped/clear')[1]['removed'], 1)
        self.assertEqual(self.listed(self.robin), {'robins-long': False, 'members': True})
        self.assertEqual(self.robin.post('/skipped/clear')[1]['removed'], 2)  # without a word both, as in 2.3.0


if __name__ == '__main__':
    unittest.main()
