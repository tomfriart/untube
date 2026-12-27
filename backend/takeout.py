"""Everything of one person in one piece, to keep or to take along."""
import filmrows
import following
import playlists
import rules
import schema

_VIDEO = "COALESCE(v.title, '') AS title, COALESCE(v.channel_name, '') AS channel"


def of(conn, person):
    ask = lambda sql, *more: [dict(r) for r in conn.execute(sql, (person, *more)).fetchall()]  # noqa: E731
    ids = lambda sql, *more: [r[0] for r in conn.execute(sql, more)]  # noqa: E731
    names = {t['id']: t['name'] for t in rules.tags(conn, person)}
    return {
        'version': 1,
        'made': schema.now(),
        'name': conn.execute('SELECT name FROM people WHERE id = ?', (person,)).fetchone()[0],
        'channels': [{k: c[k] for k in ('id', 'name', 'url', *following.WISHES)} for c in following.channels(conn, person) if c['id'] != 'uncategorized'],
        'history': ask(f"""
            SELECT h.video AS id, {_VIDEO}, MAX(h.seconds) AS seconds, MAX(h.at) AS "when" FROM (
                SELECT person, video_id AS video, time AS seconds, updated_at AS at FROM watch_progress UNION ALL SELECT person, video_id, 0, '' FROM seen_videos
            ) h LEFT JOIN videos v ON v.id = h.video WHERE h.person = ? GROUP BY h.video ORDER BY "when" DESC, h.video"""),
        'watch_later': ask(f'SELECT w.video_id AS id, {_VIDEO}, w.bucket, w.scheduled_at AS "when" FROM watch_later w LEFT JOIN videos v ON v.id = w.video_id WHERE w.person = ? ORDER BY w.scheduled_at DESC'),
        'playlists': [{'name': p['name'], 'description': p['description'], 'videos': ask(
            f'SELECT i.video_id AS id, {_VIDEO} FROM playlist_videos i JOIN playlists p ON p.id = i.playlist_id LEFT JOIN videos v ON v.id = i.video_id WHERE p.person = ? AND p.id = ? ORDER BY i.position', p['id']),
                       'films': [{'title': v['title'], 'year': v['film']['year']} for *_, v in sorted(filmrows.in_list(conn, person, p['id']), key=lambda x: x[:2])]}
            for p in playlists.all_of(conn, person)],
        'tags': [{'name': t['name'], 'color': t['color'], 'channels': ids('SELECT channel_id FROM channel_tags WHERE tag_id = ? ORDER BY channel_id', t['id']),
                  'videos': ids('SELECT video_id FROM video_tags WHERE tag_id = ? ORDER BY video_id', t['id'])} for t in rules.tags(conn, person)],
        'rules': [{**{k: r[k] for k in ('name', 'pattern', 'match_type', 'field', 'action', 'enabled')}, 'tag': names.get(r['tag_id'], '')} for r in rules.all_of(conn, person)],
    }
