import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from helpers import (  # noqa: E402
    duration_limit_raised,
    effective_max_duration,
    is_permanent_error,
    make_match_filter,
    normalize_channel_url,
    retry_delay,
    safe_filename,
    subtitle_glob_pattern,
    subtitle_lang,
    header_value,
    evaluate_rules,
    rule_matches,
)


class FilenameTests(unittest.TestCase):
    def test_strips_unsafe_characters(self):
        self.assertEqual(safe_filename('A/B: C? *D*'), 'AB C D')

    def test_keeps_unicode_and_whitespace(self):
        self.assertEqual(safe_filename('  Café  video  '), 'Café video')

    def test_fallback_and_length(self):
        self.assertEqual(safe_filename('???'), 'video')
        self.assertEqual(len(safe_filename('x' * 500)), 80)


class ErrorTests(unittest.TestCase):
    def test_permanent_errors(self):
        self.assertTrue(is_permanent_error('This video is members-only'))
        self.assertTrue(is_permanent_error('Private video. Sign in'))
        self.assertTrue(is_permanent_error('Video has been removed by the uploader'))

    def test_transient_errors(self):
        self.assertFalse(is_permanent_error('HTTP Error 429: Too Many Requests'))
        self.assertFalse(is_permanent_error('Read timed out'))


class ChannelUrlTests(unittest.TestCase):
    def test_handle_and_bare_domain(self):
        self.assertEqual(normalize_channel_url('@SomeHandle'),
                         'https://www.youtube.com/@SomeHandle')
        self.assertEqual(normalize_channel_url('youtube.com/@SomeHandle/videos'),
                         'https://www.youtube.com/@SomeHandle')

    def test_tab_suffixes(self):
        self.assertEqual(normalize_channel_url('https://www.youtube.com/@x/shorts'),
                         'https://www.youtube.com/@x')
        self.assertEqual(normalize_channel_url('https://m.youtube.com/channel/UC123/streams'),
                         'https://www.youtube.com/channel/UC123')

    def test_video_urls_return_none(self):
        self.assertIsNone(normalize_channel_url('https://www.youtube.com/watch?v=abc'))
        self.assertIsNone(normalize_channel_url('https://youtu.be/abc'))

    def test_channel_id_input(self):
        cid = 'UC' + 'a' * 22
        self.assertEqual(normalize_channel_url(cid),
                         'https://www.youtube.com/channel/' + cid)

    def test_non_youtube_url_unchanged(self):
        self.assertEqual(normalize_channel_url('https://example.com/feed'),
                         'https://example.com/feed')


class RetryTests(unittest.TestCase):
    def test_exponential_and_capped(self):
        self.assertEqual(retry_delay(1), 1800)
        self.assertEqual(retry_delay(2), 3600)
        self.assertEqual(retry_delay(1, base=10, cap=15), 10)
        self.assertEqual(retry_delay(5, base=10, cap=15), 15)


class FilterTests(unittest.TestCase):
    def test_duration_limit(self):
        f = make_match_filter(False, 60)
        self.assertIsNone(f({'duration': 3600, 'title': 'ok'}, incomplete=False))
        self.assertIn('longer than 60', f({'duration': 3601, 'title': 'long'}, incomplete=False))

    def test_short_filter(self):
        f = make_match_filter(True, 0)
        self.assertIn('Short', f({'duration': 30}, incomplete=False))
        self.assertIsNone(f({'duration': 90}, incomplete=False))

    def test_members_only(self):
        f = make_match_filter(False, 0)
        self.assertIsNotNone(f({'duration': 600, 'availability': 'premium'}, incomplete=False))

    def test_incomplete_is_ignored(self):
        f = make_match_filter(True, 10)
        self.assertIsNone(f({}, incomplete=True))


class DurationLimitTests(unittest.TestCase):
    def test_channel_without_its_own_limit_uses_the_global_one(self):
        self.assertEqual(effective_max_duration({'max_video_duration': None}, {'max_video_duration': 45}), 45)
        self.assertEqual(effective_max_duration({}, {'max_video_duration': 0}), 0)

    def test_global_default_is_60_minutes(self):
        self.assertEqual(effective_max_duration({}, {}), 60)

    def test_channel_limit_wins_over_the_global_one(self):
        self.assertEqual(effective_max_duration({'max_video_duration': 20}, {'max_video_duration': 45}), 20)
        self.assertEqual(effective_max_duration({'max_video_duration': 120}, {'max_video_duration': 45}), 120)

    def test_channel_zero_means_no_limit_even_with_a_global_limit(self):
        self.assertEqual(effective_max_duration({'max_video_duration': 0}, {'max_video_duration': 45}), 0)

    def test_limit_is_raised_when_longer_videos_get_through(self):
        self.assertTrue(duration_limit_raised(30, 60))
        self.assertTrue(duration_limit_raised(30, 0))   # 0 = no limit
        self.assertFalse(duration_limit_raised(60, 30))
        self.assertFalse(duration_limit_raised(30, 30))
        self.assertFalse(duration_limit_raised(0, 30))
        self.assertFalse(duration_limit_raised(0, 0))


class SubtitleTests(unittest.TestCase):
    def test_glob_escapes_brackets(self):
        pattern = subtitle_glob_pattern('/media/Title [abc].mp4')
        self.assertIn('[[]', pattern)
        self.assertTrue(pattern.endswith('*.vtt'))


class SubtitleLangTests(unittest.TestCase):
    STEM = 'My Video [abc123]'

    def test_language_codes(self):
        self.assertEqual(subtitle_lang(self.STEM, 'My Video [abc123].en.vtt'), 'en')
        self.assertEqual(subtitle_lang(self.STEM, 'My Video [abc123].en-orig.vtt'), 'en-orig')
        self.assertEqual(subtitle_lang(self.STEM, 'My Video [abc123].pt_BR.vtt'), 'pt_BR')

    def test_bare_file_has_empty_code(self):
        self.assertEqual(subtitle_lang(self.STEM, 'My Video [abc123].vtt'), '')

    def test_other_files_are_rejected(self):
        self.assertIsNone(subtitle_lang(self.STEM, 'My Video [abc123].mp4'))
        self.assertIsNone(subtitle_lang(self.STEM, 'Other [xyz].en.vtt'))
        self.assertIsNone(subtitle_lang(self.STEM, 'My Video [abc123]2.en.vtt'))
        self.assertIsNone(subtitle_lang(self.STEM, 'My Video [abc123].a/b.vtt'))
        self.assertIsNone(subtitle_lang(self.STEM, 'My Video [abc123].a b.vtt'))

class HeaderValueTests(unittest.TestCase):
    def test_ascii_passes_through(self):
        self.assertEqual(header_value('UnTube - test'), 'UnTube - test')

    def test_non_latin1_is_encoded_and_sendable(self):
        import base64
        v = header_value('UnTube — 日本語 🎬')
        v.encode('latin-1')  # must not raise (http.client requirement)
        self.assertTrue(v.startswith('=?UTF-8?B?'))
        self.assertEqual(base64.b64decode(v[10:-2]).decode(), 'UnTube — 日本語 🎬')

    def test_newlines_removed(self):
        self.assertEqual(header_value('a\r\nX-Evil: 1'), 'a X-Evil: 1')


def _rule(action, pattern, field='both', match_type='contains', tag_id=None):
    return {'action': action, 'pattern': pattern, 'field': field,
            'match_type': match_type, 'tag_id': tag_id}


class RuleTests(unittest.TestCase):
    def test_regex_both_searches_title_and_description(self):
        r = _rule('reject', r'^live', match_type='regex')
        self.assertTrue(rule_matches(r, 'Live stream', 'other'))
        self.assertTrue(rule_matches(_rule('reject', 'sponsor', match_type='regex'), 'x', 'has sponsor'))

    def test_keep_beats_reject_in_any_order(self):
        rules = [_rule('reject', 'stream'), _rule('keep', 'interview')]
        self.assertEqual(evaluate_rules(rules, 'Interview stream', '')[1], 'keep')
        self.assertEqual(evaluate_rules(rules[::-1], 'Interview stream', '')[1], 'keep')
        self.assertEqual(evaluate_rules(rules, 'Live stream', '')[1], 'reject')

    def test_tags_and_bad_regex(self):
        rules = [_rule('tag', 'cat', tag_id=3), _rule('reject', '(', match_type='regex')]
        self.assertEqual(evaluate_rules(rules, 'Cat video', ''), ([3], None))


if __name__ == '__main__':
    unittest.main()
