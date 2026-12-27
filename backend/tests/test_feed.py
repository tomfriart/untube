import unittest
from datetime import datetime, timedelta, timezone

import kit
from kit import backend
import feed
import following
import people
import playlists
import watching

CARD_FIELDS = {'id', 'title', 'channel_id', 'channel_name', 'duration', 'view_count',
               'upload_date', 'downloaded_at', 'height', 'ghost', 'there', 'time', 'watched', 'fresh', 'later'}


class FeedTestBase(unittest.TestCase):
    def setUp(self):
        backend.init_db()
        self.conn = backend._get_conn()
        self.clear()
        self.addCleanup(self.clear)

    def clear(self):
        with self.conn:
            for t in ('videos', 'library', 'watch_progress', 'seen_videos', 'playlists', 'playlist_videos',
                      'watch_later', 'channels'):
                self.conn.execute(f'DELETE FROM {t}')

    def video(self, vid, *, title=None, channel='c1', name='Slow Rails', duration=100, days=30,
              uploaded='', views=0, watched=None, seen=False, state='active', downloaded_at=None, person=1):
        when = downloaded_at or (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        kit.video(self.conn, vid, person, state, file=False, title=title or vid, description='long text', channel_id=channel, channel_name=name,
                  duration=duration, upload_date=uploaded, view_count=views, downloaded_at=when, since='')
        with self.conn:
            if watched is not None:
                self.conn.execute('INSERT INTO watch_progress VALUES (1,?,?,?)', (vid, watched, when))
            if seen:
                self.conn.execute('INSERT INTO seen_videos VALUES (1,?)', (vid,))

    def sql(self, *statement):
        with self.conn:
            self.conn.execute(*statement)

    def ids(self, **kw):
        return [v['id'] for v in feed.feed_page(self.conn, 1, **kw)['videos']]


class TwoPeopleTests(FeedTestBase):
    def test_two_people_two_lists(self):
        noor = people.add(self.conn, 'Noor')
        self.addCleanup(self.sql, 'DELETE FROM people WHERE id = ?', (noor,))
        kit.follow({'id': 'c1', 'name': 'Slow Rails', 'url': 'https://example.com/c1'})
        days = {'both': 1, 'mine': 2, 'hers': 3, 'i-deleted': 4, 'i-rejected': 5}
        for vid, n in days.items():
            self.video(vid, days=n, state={'i-deleted': 'removed', 'i-rejected': 'rejected'}.get(vid, 'active'), person=None if vid == 'hers' else 1)
            if vid != 'mine':
                self.video(vid, person=noor, channel='uncategorized' if vid == 'both' else 'c1', downloaded_at=kit.ago(days=9 + n))
        self.sql("UPDATE videos SET file_path = 'x/' || id || '.mp4'")
        page = lambda who, **kw: [(v['id'], v['channel_id'], v['ghost']) for v in feed.feed_page(self.conn, who, **kw)['videos']]  # noqa: E731
        self.assertEqual(page(1), [('both', 'c1', False), ('mine', 'c1', False), ('i-deleted', 'c1', True)])
        self.assertEqual(page(noor), [('both', 'uncategorized', False), ('hers', 'c1', False), ('i-deleted', 'c1', False), ('i-rejected', 'c1', False)])
        self.assertEqual((page(1, within='rejected'), page(noor, within='rejected')), ([('i-rejected', 'c1', False)], []))
        self.assertEqual([feed.counts(self.conn, who, 30)[k] for who in (1, noor) for k in ('new', 'rejected')], [{'c1': 2}, 1, {'uncategorized': 1, 'c1': 3}, 0])
        self.assertEqual([feed.video_page(self.conn, who, 'i-deleted')['file_path'] for who in (1, noor)], ['', 'x/i-deleted.mp4'])  # a file is there, but not for me
        self.assertEqual([feed.video_page(self.conn, 1, vid) for vid in ('hers', 'none')], [None, None])
        before = [feed.signatures(self.conn, who, {})['videos'] for who in (1, noor)]
        self.sql("UPDATE library SET state = 'removed' WHERE video = 'both' AND person = ?", (noor,))
        self.assertEqual([feed.signatures(self.conn, who, {})['videos'] == b for who, b in zip((1, noor), before)], [True, False])

    def test_two_people_see_their_own_marks(self):
        noor = people.add(self.conn, 'Noor')
        self.addCleanup(self.sql, f'DELETE FROM people WHERE id = {noor}')
        for who in (1, noor):
            self.video('a', days=1, person=who); self.video('b', days=1, person=who)
        card = lambda who: {k: v for k, v in next(c for c in feed.feed_page(self.conn, who)['videos'] if c['id'] == 'a').items() if k in ('watched', 'fresh', 'later', 'time')}  # noqa: E731
        topics = lambda who: feed.signatures(self.conn, who, {})  # noqa: E731
        untouched, was = card(1), (topics(1), topics(noor), feed.counts(self.conn, 1))
        self.assertEqual(untouched, {'watched': False, 'fresh': True, 'later': False, 'time': 0})
        for topic, act, field in (('later', lambda: watching.later(self.conn, noor, 'a', 'today'), {'later': True}),
                                  ('seen', lambda: watching.saw(self.conn, noor, 'a'), {'fresh': False}),
                                  ('progress', lambda: watching.set_time(self.conn, noor, 'a', 96), {'watched': True, 'time': 96})):
            with self.subTest(topic):
                before = topics(noor); act(); after = topics(noor)
                self.assertEqual({t for t in after if after[t] != before[t]}, {topic})
                self.assertEqual({k: card(noor)[k] for k in field}, field)
                self.assertEqual((card(1), topics(1), feed.counts(self.conn, 1)), (untouched, was[0], was[2]))
        hers = []
        for act in (lambda: hers.append(playlists.make(self.conn, noor, 'Hers')['id']), lambda: playlists.put_in(self.conn, noor, hers[0], ['a'])):
            before = topics(noor); act(); after = topics(noor)
            self.assertEqual({t for t in after if after[t] != before[t]}, {'playlists'})
            self.assertEqual(topics(1), was[0])
        self.assertEqual([len(feed.feed_page(self.conn, who, within=f'playlist:{hers[0]}')['videos']) for who in (noor, 1)], [1, 0])
        self.assertEqual([feed.video_page(self.conn, who, 'a')['playlists'] for who in (noor, 1)], [hers, []])
        self.assertEqual(feed.counts(self.conn, noor)['new'], {'c1': 1})  # the other one was opened
        self.assertEqual(feed.counts(self.conn, noor)['later'], 1)
        self.assertEqual(feed.mark_watched(self.conn, 1), 2)
        self.assertEqual(watching.times(self.conn, noor), {'a': 96})
        self.assertEqual((feed.video_page(self.conn, 1, 'a')['time'], feed.video_page(self.conn, noor, 'a')['time']), (100, 96))


class FeedPageTests(FeedTestBase):
    def test_card_fields_only(self):
        self.video('a', watched=95, duration=100)
        page = feed.feed_page(self.conn, 1)
        self.assertEqual(set(page), {'videos', 'total', 'ghosts', 'unwatched', 'page', 'pages'})
        v = page['videos'][0]
        self.assertEqual(set(v), CARD_FIELDS)
        self.assertEqual((v['time'], v['watched'], v['fresh'], v['ghost']), (95, True, False, False))

    def test_watched_filters(self):
        self.video('w95', watched=95)
        self.video('w94', watched=94)
        self.video('w2', watched=2)
        self.video('w1', watched=1.9)
        self.video('none')
        self.video('unknown-length', duration=0, watched=50)
        self.assertEqual(set(self.ids(flt='Unwatched')), {'w94', 'w2', 'w1', 'none', 'unknown-length'})
        self.assertEqual(set(self.ids(flt='In progress')), {'w94', 'w2'})

    def test_new_filter(self):
        self.video('new', days=1.9)
        self.video('old', days=2.1)
        self.video('seen', days=1, seen=True)
        self.video('watched', days=1, watched=96)
        self.video('deleted', days=1, state='removed')
        self.assertEqual(self.ids(flt='New', new_days=2), ['new'])
        self.assertEqual(self.ids(flt='New', new_days=0), [])

    def test_unseen_filter(self):
        self.video('plain')
        self.video('opened', seen=True)
        self.video('done', watched=100, duration=100)
        self.video('started', watched=50, duration=100)
        self.video('gone', state='removed')
        self.video('no', state='rejected')
        self.video('no-length', duration=0)
        self.assertEqual(set(self.ids(flt='Unseen')), {'plain', 'started', 'no-length'})

    def test_calendar_filters(self):
        for d in ('20261222', '20261221', '20261216', '20261215'):
            self.video(d, uploaded=d)
        self.video('no-upload-date', downloaded_at='2026-12-22T08:00:00+00:00')
        self.assertEqual(set(self.ids(flt='Today', day='20261222')), {'20261222', 'no-upload-date'})
        self.assertEqual(set(self.ids(flt='This week', day='20261222')),
                         {'20261222', '20261221', '20261216', 'no-upload-date'})

    def test_today_uses_the_viewers_day(self):
        self.video('late', downloaded_at='2026-12-21T23:30:00+00:00')
        self.assertEqual(self.ids(flt='Today', day='20261222', tz=60), ['late'])
        self.assertEqual(self.ids(flt='Today', day='20261222', tz=0), [])

    def test_search_is_literal(self):
        for i, t in enumerate(('100% wool', '100 wool', 'a_b', 'aXb', "ÉTÉ d'or")):
            self.video(str(i), title=t)
        self.video('ch', title='x', name='Harbour Workshop')
        self.assertEqual(self.ids(q='100%'), ['0'])
        self.assertEqual(self.ids(q='a_b'), ['2'])
        self.assertEqual(self.ids(q="été d'"), ['4'])
        self.assertEqual(self.ids(q='  harbour '), ['ch'])

    def test_rejected_never_shown_and_ghosts_optional(self):
        self.video('ok')
        self.video('rejected', state='rejected')
        self.video('ghost', state='removed')
        self.video('coming-back', state='wanted'); self.sql("UPDATE library SET was = 'removed' WHERE video = 'coming-back'")
        self.video('rejected-ghost', state='removed'); self.sql("UPDATE library SET was = 'rejected' WHERE video = 'rejected-ghost'")
        for state in ('wanted', 'gone', 'skipped', 'waiting'):
            self.video(state, state=state)
        self.assertEqual(set(self.ids()), {'ok', 'ghost', 'coming-back'})
        self.assertEqual(self.ids(ghosts=False), ['ok'])
        self.assertEqual(feed.feed_page(self.conn, 1, ghosts=False)['ghosts'], 2)

    def test_sorting(self):
        self.video('a', name='zeta', views=5, days=1)
        self.video('b', name='Alpha', views=50, days=3)
        self.video('c', name='émile', views=1, days=2)
        self.assertEqual(self.ids(sort='date'), ['a', 'c', 'b'])
        self.assertEqual(self.ids(sort='views'), ['b', 'a', 'c'])
        self.assertEqual(self.ids(sort='channel')[0], 'b')

    def test_channel(self):
        self.video('a')
        self.video('b', channel='c2')
        self.assertEqual(self.ids(channel_id='c2'), ['b'])

    def test_filters_cover_the_whole_library(self):
        for i in range(250):
            self.video(f'v{i}', days=i + 1, watched=None if i == 249 else 100)
        page = feed.feed_page(self.conn, 1, flt='Unwatched', per_page=100)
        self.assertEqual([v['id'] for v in page['videos']], ['v249'])
        self.assertEqual((page['total'], page['pages']), (1, 1))

    def test_pages_do_not_overlap(self):
        for i in range(250):
            self.video(f'v{i}', downloaded_at='2026-12-01T00:00:00+00:00')
        got = [i for p in (1, 2, 3) for i in self.ids(page=p, per_page=100)]
        self.assertEqual((len(got), len(set(got))), (250, 250))


class FeedRouteTests(FeedTestBase):
    def get(self, query=''):
        r = backend.app.test_client().get('/api/feed' + query)
        return r.status_code, r.get_json()

    def test_route(self):
        self.video('a')
        code, body = self.get('?filter=All&sort=date&per_page=9999&day=20261222&tz=60')
        self.assertEqual((code, body['total'], body['videos'][0]['id']), (200, 1, 'a'))
        for bad in ('?filter=Nope', '?sort=nope', '?day=tomorrow', '?day=20261399'):
            code, body = self.get(bad)
            self.assertEqual(code, 400, bad)
            self.assertIn('error', body)

    def test_route_limits_page_size(self):
        for i in range(205):
            self.video(f'v{i}')
        self.assertEqual(len(self.get('?per_page=9999')[1]['videos']), 200)
        self.assertEqual(len(self.get('?per_page=0')[1]['videos']), 1)

    def test_route_uses_the_badge_setting(self):
        self.video('a', days=5)
        saved = kit.settings()
        self.addCleanup(kit.save_settings, saved)
        kit.save_settings(dict(saved, new_badge_days=7))
        self.assertTrue(self.get()[1]['videos'][0]['fresh'])


class SignatureTests(FeedTestBase):
    TOPICS = {'videos', 'channels', 'progress', 'playlists', 'later', 'seen', 'sent', 'settings'}

    def sig(self):
        return feed.signatures(self.conn, 1, kit.settings())

    def changed_by(self, action):
        before = self.sig()
        action()
        after = self.sig()
        return {k for k in after if after[k] != before[k]}

    def test_a_channel_that_stays_out_of_the_feed(self):
        """What somebody only has for a child."""
        for cid in ('c1', 'c2'):
            following.follow(self.conn, 1, {'id': cid, 'name': cid})
        self.video('mine', days=1); self.video('theirs', channel='c2', name='Tide Pool', days=1); self.video('begun', channel='c2', name='Tide Pool', days=1, watched=50)
        self.sql("UPDATE videos SET file_path = 'begun.mp4' WHERE id = 'begun'"); before = self.sig(); self.assertTrue(following.channel(self.conn, 1, 'c2')['in_feed'])
        following.change(self.conn, 1, 'c2', {'in_feed': False}); self.assertIs(following.channel(self.conn, 1, 'c2')['in_feed'], False)
        page = lambda **which: sorted(v['id'] for v in feed.feed_page(self.conn, 1, **which)['videos'])  # noqa: E731
        for flt in ('All', 'New', 'Unseen', 'This week', 'Unwatched', 'In progress'):
            self.assertNotIn('theirs', page(flt=flt), flt); self.assertNotIn('begun', page(flt=flt), flt)
        self.assertEqual((page(), page(channel_id='c2'), page(q='tide'), page(within='continue')), (['mine'], ['begun', 'theirs'], ['begun', 'theirs'], []))
        self.assertEqual(feed.feed_page(self.conn, 1)['total'], 1); self.assertEqual(feed.counts(self.conn, 1)['new'], {'c1': 1})
        after = self.sig(); self.assertNotEqual(before['videos'], after['videos'])  # so every open page loads its list again
        feed.mark_watched(self.conn, 1); self.assertEqual(page(channel_id='c2', watched=False), ['begun', 'theirs'])
        following.change(self.conn, 1, 'c2', {'in_feed': True}); self.assertEqual((page(), page(within='continue')), (['begun', 'mine', 'theirs'], ['begun'])); self.assertEqual(self.sig()['videos'], before['videos'])

    def test_it_can_be_out_of_the_feed_from_the_start(self):
        following.follow(self.conn, 1, {'id': 'c3', 'in_feed': False}); self.assertIs(following.channel(self.conn, 1, 'c3')['in_feed'], False)

    def test_signatures_stay_equal_without_changes(self):
        self.video('a')
        first = self.sig()
        self.assertEqual(set(first), self.TOPICS)
        self.assertEqual(first, self.sig())

    def test_signature_changes_only_for_its_topic(self):
        kit.follow({'id': 'c1', 'name': 'Slow Rails', 'url': 'https://example.com/c1'})
        self.sql("INSERT INTO playlists VALUES ('p1', 1, 'Trains', '', '2026-01-01', '2026-01-01')")
        for v in ('a', 'b'):
            self.video(v)
        self.sql("INSERT INTO playlist_videos (playlist_id, video_id, position) VALUES ('p1', 'a', 0), ('p1', 'b', 1)")
        cases = [
            ('add video', {'videos'}, lambda: self.video('c')),
            ('delete to ghost', {'videos'}, lambda: self.sql(
                "UPDATE library SET state = 'removed', since = '2026-12-22' WHERE video = 'c'")),
            ('reject', {'videos'}, lambda: self.sql("UPDATE library SET state = 'rejected' WHERE video = 'a'")),
            ('new title', {'videos'}, lambda: self.sql("UPDATE videos SET title = 'Longer title' WHERE id = 'b'")),
            ('progress', {'progress'}, lambda: watching.set_time(self.conn, 1, 'a', 12)),
            ('progress again', {'progress'}, lambda: watching.set_time(self.conn, 1, 'a', 15)),
            ('reorder', {'playlists'}, lambda: self.sql(
                "UPDATE playlist_videos SET position = 1 - position WHERE playlist_id = 'p1'")),
            ('later', {'later'}, lambda: self.sql(
                "INSERT INTO watch_later (person, video_id) VALUES (1, 'b')")),
            ('seen', {'seen'}, lambda: self.sql("INSERT INTO seen_videos VALUES (1, 'b')")),
            ('pause channel', {'channels'}, lambda: self.sql("UPDATE subscriptions SET enabled = 0 WHERE channel = 'c1'")),
            ('setting', {'settings'}, lambda: kit.save_settings(
                dict(kit.settings(), loop_video=not kit.settings()['loop_video']))),
            ('volume', set(), lambda: kit.save_settings(dict(kit.settings(), volume=0.123))),
        ]
        saved = kit.settings()
        self.addCleanup(kit.save_settings, saved)
        for name, topics, action in cases:
            with self.subTest(name):
                self.assertEqual(self.changed_by(action), topics)

    def test_changes_route(self):
        kit.want({'id': 'v1'}, 'c1'); self.addCleanup(kit.forget, 'v1')
        backend.set_dl('v1', {'id': 'v1', 'status': 'downloading', 'progress': 50, 'channel_id': 'c1'})
        backend.set_dl('v2', {'id': 'v2', 'status': 'downloading', 'progress': 50, 'channel_id': 'c1'}); self.addCleanup(backend.remove_dl, 'v2')  # somebody else's
        body = backend.app.test_client().get('/api/changes').get_json()
        self.assertEqual(set(body), {'topics', 'downloads', 'counts'})
        self.assertEqual(set(body['counts']), {'new', 'later', 'rejected', 'sent'})
        self.assertEqual(set(body['topics']), self.TOPICS)
        self.assertEqual([d['id'] for d in body['downloads']], ['v1'])


class CountTests(FeedTestBase):
    def test_counts_match_the_lists_they_stand_for(self):
        for c in ('c1', 'c2'):
            kit.follow({'id': c, 'name': c, 'url': f'https://example.com/{c}'})
        for v in ('new', 'seen', 'watched', 'rejected', 'gone'):
            self.video(v, days=1)
        with self.conn:
            self.conn.execute("INSERT INTO seen_videos VALUES (1, 'seen')")
            self.conn.execute("UPDATE library SET state = 'rejected' WHERE video = 'rejected'")
            self.conn.execute("UPDATE library SET state = 'removed' WHERE video = 'gone'")
            self.conn.execute("INSERT INTO watch_later (person, video_id) VALUES (1, 'new'), (1, 'seen')")
        watching.set_time(self.conn, 1, 'watched', 100000)
        got = feed.counts(self.conn, 1, new_days=2)
        listed = feed.feed_page(self.conn, 1, flt='New')['videos']
        self.assertEqual([v['id'] for v in listed], ['new'])
        self.assertEqual(got, {'new': {listed[0]['channel_id']: 1}, 'later': 2, 'rejected': 1, 'sent': 0})
        self.assertEqual(feed.counts(self.conn, 1, new_days=0)['new'], {})


class ChannelOrderTests(FeedTestBase):
    def test_latest_upload_only_on_request(self):
        for c in ('c1', 'c2'):
            kit.follow({'id': c, 'name': c, 'url': f'https://example.com/{c}'})
        self.video('a', uploaded='20261201')
        self.video('b', uploaded='20261215')
        self.video('gone', uploaded='20261220', state='removed')
        client = backend.app.test_client()
        self.assertNotIn('latest_upload', client.get('/api/channels').get_json()[0])
        got = {c['id']: c['latest_upload'] for c in client.get('/api/channels?latest=1').get_json()}
        self.assertEqual(got, {'c1': '20261215', 'c2': ''})


class ThemeSettingTests(FeedTestBase):
    def setUp(self):
        super().setUp()
        self.addCleanup(kit.save_settings, kit.settings())

    def put(self, **values):
        r = backend.app.test_client().put('/api/settings', json=values, headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 200)
        return r.get_json()

    def test_defaults(self):
        d = people.DEFAULTS
        self.assertEqual((d['theme'], d['accent'], d['accent_custom']), ('auto', 'blue', ''))

    def test_theme_settings_are_validated(self):
        s = self.put(theme='dark', accent='custom', accent_custom='#33AAff')
        self.assertEqual((s['theme'], s['accent'], s['accent_custom']), ('dark', 'custom', '#33aaff'))
        s = self.put(theme='neon', accent='bordeaux', accent_custom='red;}')
        self.assertEqual((s['theme'], s['accent'], s['accent_custom']), ('dark', 'custom', '#33aaff'))
        self.assertEqual(self.put(accent_custom='')['accent_custom'], '')

    def test_themes(self):
        def of(s): return s['skin'], s['glass_tint'], s['dot_accent'], s['dot_mono']
        self.assertEqual(of(people.DEFAULTS), ('expressive', 55, 'none', False))
        self.assertEqual(of(self.put(skin='dot', glass_tint=0, dot_accent='blue', dot_mono=True)), ('dot', 0, 'blue', True))
        self.assertEqual(of(self.put(skin='ios', glass_tint=500, dot_accent='bordeaux')), ('dot', 100, 'blue', True))
        self.assertEqual(self.put(glass_tint=-3)['glass_tint'], 0)
        self.assertEqual(self.put(skin='glass')['skin'], 'glass')

    def test_colours_of_glass(self):
        def of(s): return s['glass_colours'], s['glass_strength']
        self.assertEqual(of(people.DEFAULTS), (True, 60))
        self.assertEqual(of(self.put(glass_colours=False, glass_strength=0)), (False, 0))
        self.assertEqual(of(self.put(glass_strength=500)), (False, 100))
        self.assertEqual(of(self.put(glass_colours=True, glass_strength=-3)), (True, 0))

    def test_the_corners_of_the_player_are_round_until_somebody_wants_them_square(self):
        self.assertIs(people.DEFAULTS['player_rounded'], True)
        self.assertIs(self.put(player_rounded=False)['player_rounded'], False)
        self.assertIs(self.put(glass_strength=60)['player_rounded'], False)

    def test_the_language_is_that_of_the_device_until_somebody_chooses_one(self):
        self.assertEqual(people.DEFAULTS['language'], 'auto')
        self.assertEqual(self.put(language='nl')['language'], 'nl')
        self.assertEqual(self.put(language='de')['language'], 'nl')
        self.assertEqual(self.put(language=None)['language'], 'nl')
        self.assertEqual(self.put(language='auto')['language'], 'auto')

    def test_the_other_themes_have_their_own_switch_which_is_off_at_first(self):
        def of(s): return s['expressive_colours'], s['dot_colours'], s['glass_colours']
        self.assertEqual(of(self.put(glass_strength=60)), (False, False, True))
        self.assertEqual(of(self.put(expressive_colours=1)), (True, False, True))
        self.assertEqual(of(self.put(dot_colours=True, expressive_colours=False)), (False, True, True))

    def test_watched_style_normal_is_saved(self):
        for style in ('strikethrough', 'normal', 'dim'):
            self.assertEqual(self.put(watched_style=style)['watched_style'], style)


class ListTests(FeedTestBase):
    """Watch Later, Rejected, Continue watching and playlists as light cards."""
    def setUp(self):
        super().setUp()
        self.client = backend.app.test_client()

    def later(self, vid, bucket, at):
        with self.conn:
            self.conn.execute('INSERT INTO watch_later VALUES (1,?,?,?)', (vid, bucket, at))

    def in_list(self, name):
        return [v['id'] for v in self.client.get(f'/api/feed?list={name}').get_json()['videos']]

    def test_later_rejected_continue_and_playlist(self):
        for n in range(8):
            self.video(f'v{n}', days=n + 1, duration=200, watched=[None, 40, 100, 199, 20, 60, None, None][n],
                       state={5: 'rejected', 6: 'rejected', 7: 'removed'}.get(n, 'active'))
        with self.conn:
            self.conn.execute("UPDATE videos SET file_path = 'x.mp4'")
            self.conn.execute("UPDATE library SET since = '2026-01-01' WHERE video = 'v5'")
            self.conn.execute("INSERT INTO playlists VALUES ('p1',1,'Evenings','','','')")
            self.conn.executemany("INSERT INTO playlist_videos VALUES ('p1',?,?,?)",
                                  [('v3', 1, 'b'), ('v7', 0, 'a'), ('v0', 1, 'a'), ('v5', 2, 'a')])
        self.later('v2', 'tomorrow', '2026-01-01'); self.later('v1', 'today', '2026-01-03'); self.later('v7', 'today', '2026-01-02')
        for name, ids in (('later', ['v7', 'v1', 'v2']), ('rejected', ['v6', 'v5']), ('continue', ['v1', 'v2', 'v5']), ('playlist:p1', ['v7', 'v0', 'v3', 'v5'])):
            with self.subTest(name):
                self.assertEqual(self.in_list(name), ids)

    def test_continue_holds_at_most_twelve(self):
        for n in range(15):
            self.video(f'v{n:02d}', days=n, duration=200, watched=50)
        with self.conn:
            self.conn.execute("UPDATE videos SET file_path = 'x.mp4'")
        page = self.client.get('/api/feed?list=continue').get_json()
        self.assertEqual((len(page['videos']), page['total'], page['pages']), (12, 12, 1))

    def test_unknown_list_is_refused(self):
        self.assertEqual(self.client.get('/api/feed?list=nonsense').status_code, 400)
        self.assertEqual(self.in_list('playlist:gone'), [])

    def test_card_says_when_it_is_in_watch_later(self):
        self.video('a'); self.video('b')
        self.later('a', 'today', '')
        self.assertEqual({v['id']: v['later'] for v in feed.feed_page(self.conn, 1)['videos']}, {'a': True, 'b': False})

    def test_watched_can_be_left_out(self):
        self.video('seen', watched=99); self.video('half', watched=50); self.video('new')
        self.assertEqual(set(self.ids(watched=False)), {'half', 'new'})
        self.assertEqual({v['id'] for v in self.client.get('/api/feed?watched=0').get_json()['videos']}, {'half', 'new'})

    def test_unwatched_counts_only_playable_videos_of_known_length(self):
        self.video('a'); self.video('b', watched=99); self.video('c', state='removed'); self.video('d', duration=0); self.video('e', state='rejected')
        self.assertEqual(feed.feed_page(self.conn, 1)['unwatched'], 1)
        self.assertEqual(feed.feed_page(self.conn, 1, ghosts=False)['unwatched'], 1)


class MarkWatchedTests(FeedTestBase):
    def setUp(self):
        super().setUp()
        self.client = backend.app.test_client()

    def post(self, key='testkey', **body):
        return self.client.post('/api/feed/watched', json=body, headers={'X-API-Key': key})

    def times(self):
        return {r[0]: r[1] for r in self.conn.execute('SELECT video_id, time FROM watch_progress')}

    def test_mark_watched_follows_the_filter_and_leaves_the_rest(self):
        self.video('a', title='Boat keel', watched=10); self.video('b', title='Boat oars'); self.video('c', title='Train')
        self.video('d', title='Boat gone', state='removed'); self.video('e', title='Boat live', duration=0); self.video('f', title='Boat done', watched=97)
        r = self.post(q='boat')
        self.assertEqual((r.status_code, r.get_json()), (200, {'marked': 2}))
        self.assertEqual(self.times(), {'a': 100, 'b': 100, 'f': 97})

    def test_mark_watched_keeps_to_the_channel_and_the_list(self):
        self.video('a', channel='c1'); self.video('b', channel='c2')
        self.assertEqual(self.post(channel_id='c2').get_json(), {'marked': 1})
        self.assertEqual(self.times(), {'b': 100})

    def test_mark_watched_covers_more_than_one_page(self):
        for n in range(230):
            self.video(f'v{n}')
        self.assertEqual(self.post().get_json(), {'marked': 230})

    def test_mark_watched_needs_the_key_and_a_known_filter(self):
        self.video('a')
        self.assertEqual(self.post(key='wrong').status_code, 401)
        self.assertEqual(self.post(filter='Nope').status_code, 400)
        self.assertEqual(self.client.post('/api/feed/watched', data='[1]', content_type='application/json', headers={'X-API-Key': 'testkey'}).status_code, 400)
        self.assertEqual(self.times(), {})


class VideoPageTests(FeedTestBase):
    def test_video_page_has_description_and_playlists(self):
        self.video('a', watched=95)
        with self.conn:
            self.conn.execute("INSERT INTO playlists VALUES ('p1',1,'Evenings','','','')")
            self.conn.execute("INSERT INTO playlist_videos VALUES ('p1','a',0,'')")
        v = backend.app.test_client().get('/api/watch/a').get_json()
        self.assertEqual(set(v), CARD_FIELDS | {'description', 'like_count', 'file_path', 'codec', 'status', 'playlists', 'sent'})
        self.assertEqual((v['description'], v['playlists'], v['watched'], v['ghost']), ('long text', ['p1'], True, False))

    def test_video_page_of_unknown_video(self):
        self.assertEqual(backend.app.test_client().get('/api/watch/none').status_code, 404)


if __name__ == '__main__':
    unittest.main()
