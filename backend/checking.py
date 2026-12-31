"""What someone's own limits say of a video, and which quality a download for several people gets."""
from collections import namedtuple

from helpers import effective_max_duration

MEMBERS = 'members-only video'


def skips_shorts(wish, settings):
    """For everybody, or only of this channel."""
    return bool(settings.get('skip_shorts', True) or (wish or {}).get('skip_shorts'))


def refusal(video, wish, settings, by_hand=False):
    """Why someone does not get this video; '' when they do, also when its length is not known.

    `wish` is its channel as this person has it. A single video was asked for by
    its link, and one that is ticked `by_hand` was seen, so those may be a Short.
    """
    seconds, most = int(video.get('duration') or 0), effective_max_duration(wish, settings)
    if most and seconds > most * 60:
        return f'longer than {most} min ({seconds // 60} min)'
    if 0 < seconds < 60 and not by_hand and skips_shorts(wish, settings) and (wish or {}).get('id') != 'uncategorized':
        return 'a Short'
    return ''


def for_members(video):
    """YouTube gives it only to who pays, so nobody gets it here."""
    availability = str(video.get('availability') or '').lower()
    return 'premium' in availability or 'subscriber' in availability


def _height(quality):
    return int(quality) if str(quality).isdigit() else float('inf')  # 'best', and '' for no limit


def best_quality(picks, highest):
    """The best that somebody picked, each at most their own highest and that of the server. `picks`: (pick, own highest) per person."""
    height = max(min(_height(pick), _height(own), _height(highest)) for pick, own in picks)
    return 'best' if height == float('inf') else str(height)


# ── What a check takes ──

NEVER = 'never: '  # how the error starts of a video that YouTube gives nobody
# What a look at one video says. `allowed`: not older than asked; `age` in days, -1 when not known; `error`: '' or why there is no answer.
Looked = namedtuple('Looked', 'stub allowed age error')
# `take`: wanted; `never`: (stub, why) of what YouTube gives nobody; `done`: from now on only the latest.
Choice = namedtuple('Choice', 'take never done')


def _look_back(settings):
    return float(settings.get('latest_recover_hours') or 0) / 24


def how_many(wish, settings, has_videos):
    """How many of the newest videos of a channel someone needs."""
    most = int(settings.get('check_fetch_count') or 100)
    if wish['download_mode'] == 'latest':
        return max(5, min(10, most)) if _look_back(settings) > 0 else 1  # a little back, for one that was missed
    return 1 if has_videos and (wish['max_days_old'] or 0) > 0 else most


def reach(wish):
    """How many days back a channel goes."""
    return 0 if wish['download_mode'] == 'latest' else int(wish['max_days_old'] or 0) or float('inf')


def worth(stubs, settings, age_of):
    """What "all videos" of a channel would come to: `{videos, minutes, monthly}`, the last in minutes and only when known. `age_of`: days since a video came, or None."""
    those = [s for s in stubs if s.get('duration') and not refusal(s, {'max_video_duration': None}, settings)]
    minutes = sum(s['duration'] for s in those) / 60
    if not those:
        return {'videos': 0, 'minutes': 0}
    last = min(20, len(those)) - 1
    age = age_of(those[last])
    return {'videos': len(those), 'minutes': round(minutes), **({} if age is None else {'monthly': round((last + 1) / max(age, 1) * 30 * minutes / len(those))})}


def choose(wish, stubs, known, settings, has_videos, look, look_all):
    """Which videos of a channel someone wants. `stubs`: the newest first, as many as `how_many` says; `known`: what is not new to them.

    `look(stub, days)` asks how old one is, `look_all(stubs, days)` does that for all of them.
    """
    days, back = max(0, wish['max_days_old'] or 0), _look_back(settings)
    latest, limited = wish['download_mode'] == 'latest', wish['download_mode'] == 'all' and days > 0
    if latest and not back > 0:
        stubs = stubs[:1]
    new = list({s['id']: s for s in reversed(stubs) if s['id'] not in known}.values())[::-1]
    if not new:
        return Choice([], [], limited and has_videos)
    if latest and back > 0:
        return _newest(new, min(days, back) if days else back, look)
    if not days:
        return Choice(new, [], False)
    looks = look_all(new, days)
    failed = any(seen.error and not seen.error.startswith(NEVER) for seen in looks)
    # After a look that failed "all" stays: "the latest" would never come back to that video.
    return Choice([seen.stub for seen in looks if seen.allowed], [(seen.stub, seen.error[len(NEVER):]) for seen in looks if seen.error.startswith(NEVER)], limited and not failed)


def together(choices):
    """What somebody takes of the videos and of the Shorts of a channel."""
    return Choice([s for c in choices for s in c.take], [n for c in choices for n in c.never], all(c.done for c in choices))


def _newest(new, days, look):
    """The newest that is not too old, so one that was missed still comes. What YouTube gives nobody can not hide one behind it."""
    never, tries = [], 0
    for stub in new:
        if tries == 3:
            break
        seen = look(stub, days)
        if seen.error.startswith(NEVER):
            never.append((stub, seen.error[len(NEVER):]))
            continue
        tries += 1
        if seen.allowed:
            return Choice([seen.stub], never, False)
        if seen.age > days:
            break  # and so is everything behind it
    return Choice([], never, False)
