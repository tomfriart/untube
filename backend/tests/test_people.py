import json
import sqlite3
import unittest

import kit
import people

backend = kit.backend

# Where every setting belongs. A new one needs a decision here.
OF_THE_SERVER = '''door_skin door_theme door_accent codec_preference check_interval max_concurrent check_fetch_count downloads_paused download_rate_limit_kbps
    quiet_hours_enabled quiet_hours_start quiet_hours_end verify_downloads latest_recover_hours subtitle_langs subtitle_backfill min_free_gb
    notify_failures notify_disk notify_channel_errors auto_pause_failed_channels auto_pause_after stale_part_days auto_cleanup_parts
    backup_enabled backup_keep webhook_url app_url highest_quality bin_days take_turns ntfy_server space_new skip_shorts max_video_duration pieces_folder convert_with together_links'''.split()
OF_A_PERSON = '''quality new_badge_days feed_filter feed_sort ntfy_url auto_delete_days card_density feed_add_button
    view_mode thumbnail_size subtitle_size subtitle_bg loop_video player_rounded watched_style theme accent accent_custom skin glass_tint glass_colours glass_strength expressive_colours dot_colours
    dot_accent dot_mono incognito autoplay show_subtitles subtitle_lang playback_rate player_mode sponsorblock_enabled sponsorblock_categories
    dearrow_enabled dearrow_titles dearrow_thumbnails comments_enabled smart_retention_days smart_retention_protect_liked rejected_retention_days
    playlist_countdown language intro_skip ending_skip auto_quality playback_quality_mobile wifi_networks'''.split()


class SettingsTests(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.noor = people.add(self.conn, 'Noor')

    def test_every_setting_has_its_place(self):
        self.assertEqual(sorted(people.DEFAULTS), sorted(OF_THE_SERVER + OF_A_PERSON))
        self.assertEqual(sorted(people.SERVER), sorted(OF_THE_SERVER + ['cookie_file']))
        self.assertEqual((people.DEFAULTS['highest_quality'], people.DEFAULTS['bin_days'], people.DEFAULTS['take_turns'], people.DEFAULTS['space_new']), ('', 0, True, 50))

    def test_two_people_two_looks(self):
        mine, hers = people.settings(self.conn, 1), people.settings(self.conn, self.noor)
        self.assertEqual(mine, hers)
        people.save_settings(self.conn, 1, {**mine, 'accent': 'violet', 'quality': '1080', 'volume': 0.4, 'check_interval': 60})
        mine, hers = people.settings(self.conn, 1), people.settings(self.conn, self.noor)
        self.assertEqual([mine[k] for k in ('accent', 'quality', 'volume', 'check_interval')], ['violet', '1080', 0.4, 60])
        self.assertEqual([hers.get(k) for k in ('accent', 'quality', 'volume', 'check_interval')], ['blue', '720', None, 60])
        self.assertEqual(people.server_settings(self.conn)['check_interval'], 60)
        self.assertEqual(set(people.server_settings(self.conn)), set(OF_THE_SERVER))

    def test_saving_keeps_the_others(self):
        people.save_settings(self.conn, 1, {'cookie_file': 'mine.txt', 'accent': 'teal', 'something_new': 1})
        people.save_settings(self.conn, self.noor, {'accent': 'pink'})
        mine = people.settings(self.conn, 1)
        self.assertEqual([mine[k] for k in ('cookie_file', 'accent', 'something_new')], ['mine.txt', 'teal', 1])
        self.assertEqual(people.settings(self.conn, self.noor)['cookie_file'], 'mine.txt')
        self.assertNotIn('something_new', people.settings(self.conn, self.noor))

    def test_the_old_names_for_sponsors_follow(self):
        people.save_settings(self.conn, 1, {'skip_sponsors': True, 'sponsor_categories': ['intro', 'sponsor']})
        s = people.settings(self.conn, 1)
        self.assertEqual((s['sponsorblock_enabled'], s['sponsorblock_categories'], s['skip_sponsors'], s['sponsor_categories']), (True, 'intro,sponsor', True, ['intro', 'sponsor']))

    def test_broken_settings_are_the_defaults(self):
        self.conn.execute("UPDATE people SET settings = '{ broken' WHERE id = 1")
        self.conn.execute("INSERT INTO settings VALUES ('settings', '[]')"); self.conn.commit()
        self.assertEqual({k: v for k, v in people.settings(self.conn, 1).items() if k in people.DEFAULTS}, people.DEFAULTS)

    def test_the_admin_for_the_longest_time_is_asked(self):
        second = people.add(self.conn, 'Second', role='admin')
        self.assertEqual((people.first_admin(self.conn), people.everyone(self.conn)), (1, [1, self.noor, second]))


class SplitTests(unittest.TestCase):
    OLD = {'quality': '1080', 'accent': 'violet', 'volume': 0.4, 'check_interval': 60, 'player_mode': 'custom', 'skip_sponsors': True, 'sponsor_categories': ['intro'],
           'ntfy_url': 'https://ntfy.invalid/me', 'webhook_url': 'https://hook.invalid/all', 'cookie_file': 'c.txt'}

    def moved(self, value):
        conn = kit.empty_library(self)
        conn.close(); backend._local.conn = None
        backend.DB_PATH.unlink()
        kit.old_library(backend.DB_PATH)
        c = sqlite3.connect(str(backend.DB_PATH))
        c.execute('UPDATE settings SET value = ?', (value,)); c.commit(); c.close()
        backend.init_db()
        return backend._get_conn()

    def test_the_player_is_that_of_untube_until_someone_chooses_the_browsers(self):
        conn = kit.empty_library(self)
        noor = people.add(conn, 'Noor')
        self.assertEqual([people.settings(conn, p)['player_mode'] for p in (1, noor)], ['custom', 'custom'])
        people.save_settings(conn, noor, {**people.settings(conn, noor), 'player_mode': 'default'})
        self.assertEqual([people.settings(conn, p)['player_mode'] for p in (1, noor)], ['custom', 'default'])

    def test_move_splits_the_settings(self):
        conn = self.moved(json.dumps(self.OLD))
        self.assertEqual(json.loads(conn.execute("SELECT value FROM settings WHERE key = 'settings'").fetchone()[0]),
                         {k: self.OLD[k] for k in ('check_interval', 'webhook_url', 'cookie_file')})
        own = json.loads(conn.execute('SELECT settings FROM people').fetchone()[0])
        self.assertEqual(own, {k: v for k, v in self.OLD.items() if k not in ('check_interval', 'webhook_url', 'cookie_file')})
        client = backend.app.test_client()
        s = client.get('/api/settings', headers=kit.KEY).get_json()
        self.assertEqual({k: s[k] for k in self.OLD}, self.OLD)
        self.assertEqual((s['sponsorblock_enabled'], s['sponsorblock_categories'], s['theme']), (True, 'intro', 'auto'))
        hidden = client.get('/api/settings').get_json()
        self.assertEqual((hidden['ntfy_url'], hidden['webhook_url'], hidden['secrets_hidden']), ('', '', True))

    def test_settings_that_can_not_be_read_do_not_stop_the_move(self):
        for value in ('{ broken', '[1]', ''):
            with self.subTest(value):
                conn = self.moved(value)
                self.assertEqual(people.settings(conn, 1)['quality'], '720')


if __name__ == '__main__':
    unittest.main()
