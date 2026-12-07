"""MusicBrainz metadata collection. Community records require editorial review."""
import json
import re
import sqlite3
import time
from contextlib import closing
from datetime import date
from pathlib import Path
from urllib.parse import urlencode

from .news import ROOT, atomic_json, clean_text, read_json, request_bytes, utc_now

ARCHIVE = ROOT / 'public/data/bts_music.json'
DATABASE = ROOT / 'var/music.sqlite3'
# IDs checked against BTS's MusicBrainz membership relationships. Agust D is
# a separate MusicBrainz performing identity, grouped with SUGA in the UI.
ARTISTS = [
    ('0d79fe8e-ba27-4859-bb8c-2f255f346853', 'BTS', 'BTS'),
    ('58f1e354-ecbc-4fd3-aa25-97eb1d9bd8b9', 'RM', 'RM'),
    ('09720eec-3871-49d5-932d-eb7542768cd3', 'Jin', '진'),
    ('b629da42-c668-49d2-be67-498605ee2a13', 'SUGA', '슈가'),
    ('f09d2950-e3c6-47b2-b21c-2bad2cd3f616', 'Agust D', '슈가'),
    ('b3977da4-f899-4328-921b-ecc599a5618a', 'j-hope', '제이홉'),
    ('d2582c77-6b0f-4b2f-802f-8f3cad1a5fec', 'Jimin', '지민'),
    ('83096042-3785-481e-8843-dee69f1aad12', 'V', '뷔'),
    ('23c8056b-ee13-4cfc-a772-2f5292e35bb5', 'Jung Kook', '정국'),
]
UUID = re.compile(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}')


def valid_id(value):
    return isinstance(value, str) and UUID.fullmatch(value) is not None


def source_date(value):
    """Keep year/month precision; never invent January 1 for a year-only date."""
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}(?:-\d{2})?(?:-\d{2})?', value):
        return None
    try:
        date.fromisoformat(value + ('-01-01' if len(value) == 4 else '-01' if len(value) == 7 else ''))
        return value
    except ValueError:
        return None


class MusicBrainzClient:
    def __init__(self, requester=request_bytes, sleep=time.sleep, clock=time.monotonic):
        self.requester, self.sleep, self.clock = requester, sleep, clock
        self.last_request = None

    def get(self, entity, identifier='', **params):
        if entity not in {'release-group', 'release'} or (identifier and not valid_id(identifier)):
            raise ValueError('invalid_music_request')
        if self.last_request is not None:
            self.sleep(max(0, 1.1 - (self.clock() - self.last_request)))
        self.last_request = self.clock()
        url = 'https://musicbrainz.org/ws/2/' + entity + ('/' + identifier if identifier else '')
        raw = self.requester(url + '?' + urlencode({'fmt': 'json', **params}),
                             {'User-Agent': 'BTS-Trio/1.0 (https://github.com/BTS-Trio/bts-trio)'})
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError('invalid_music_response')
        return data


def collect_groups(client, artist):
    artist_id, name, member = artist
    rows, complete = [], False
    for offset in range(0, 500, 100):
        data = client.get('release-group', artist=artist_id, limit=100, offset=offset, inc='artist-credits')
        groups = data.get('release-groups')
        total = data.get('release-group-count')
        if not isinstance(groups, list) or not isinstance(total, int) or total < 0:
            raise ValueError('invalid_group_list')
        for group in groups:
            gid, title = group.get('id'), clean_text(group.get('title'))
            # Browse by artist establishes the link; do not merge on title.
            if not valid_id(gid) or not title or group.get('primary-type') not in {'Album', 'EP', 'Single'}:
                continue
            rows.append({'id': gid, 'title': title, 'primary_type': group['primary-type'],
                         'secondary_types': group.get('secondary-types', []),
                         'artist_ids': [artist_id], 'artist_name': clean_text(''.join(c.get('name', '') + c.get('joinphrase', '') for c in group.get('artist-credit', []))) or name, 'member': member,
                         'first_release_date': source_date(group.get('first-release-date')),
                         'url': 'https://musicbrainz.org/release-group/' + gid,
                         'source': 'MusicBrainz', 'review_status': 'pending',
                         'track_status': 'pending', 'tracks': [], 'selected_release': None,
                         'cover_url': 'https://coverartarchive.org/release-group/' + gid + '/front-250'})
        if offset + len(groups) >= total:
            complete = True
            break
        if not groups:
            break
    return rows, complete


def collect_tracks(client, album):
    data = client.get('release', **{'release-group': album['id'], 'status': 'official', 'limit': 100})
    if not isinstance(data.get('releases'), list):
        raise ValueError('invalid_release_list')
    releases = [r for r in data.get('releases', [])
                if valid_id(r.get('id')) and r.get('status') == 'Official']
    if not releases:
        return {**album, 'track_status': 'no_official_edition'}
    releases.sort(key=lambda r: (r.get('country') != 'KR', not bool(source_date(r.get('date'))), r.get('date') or '9999', r['id']))
    edition = releases[0]
    detail = client.get('release', edition['id'], inc='recordings')
    if detail.get('id') != edition['id'] or not isinstance(detail.get('media'), list):
        raise ValueError('invalid_release_detail')
    tracks = []
    for disc in detail['media']:
        for track in disc.get('tracks', []):
            recording = track.get('recording', {})
            title = clean_text(track.get('title') or recording.get('title'))
            if not title or not valid_id(track.get('id')):
                continue
            length = track.get('length')
            tracks.append({'id': track['id'], 'recording_id': recording.get('id') if valid_id(recording.get('id')) else None,
                           'disc': disc.get('position'), 'number': str(track.get('number', ''))[:20],
                           'title': title, 'length_ms': length if isinstance(length, int) and not isinstance(length, bool) and length > 0 else None})
    counts = [m.get('track-count') for m in detail['media']]
    if any(not isinstance(n, int) or isinstance(n, bool) or n < 0 for n in counts):
        raise ValueError('invalid_track_count')
    expected = sum(counts)
    return {**album, 'track_status': 'ready' if tracks and len(tracks) == expected else 'partial',
            'tracks': tracks, 'tracks_collected_at': utc_now(),
            'selected_release': {'id': edition['id'], 'title': clean_text(edition.get('title')),
                                 'date': source_date(edition.get('date')), 'country': edition.get('country'),
                                 'url': 'https://musicbrainz.org/release/' + edition['id']}}


def save_database(payload, path=DATABASE):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=30)) as db, db:
        db.executescript('''
            CREATE TABLE IF NOT EXISTS music_albums(id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS music_tracks(album_id TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL,
                PRIMARY KEY(album_id,id));
            CREATE TABLE IF NOT EXISTS music_collection(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
        ''')
        for album in payload['albums']:
            db.execute('INSERT INTO music_albums VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body',
                       (album['id'], album['title'], json.dumps(album, ensure_ascii=False)))
            db.execute('DELETE FROM music_tracks WHERE album_id=?', (album['id'],))
            for track in album['tracks']:
                db.execute('INSERT INTO music_tracks VALUES(?,?,?)', (album['id'], track['id'], json.dumps(track, ensure_ascii=False)))
        db.execute('INSERT OR REPLACE INTO music_collection VALUES(1,?)', (json.dumps({k:v for k,v in payload.items() if k != 'albums'}, ensure_ascii=False),))


def build_archive(path=ARCHIVE, database=DATABASE, client=None, details_per_artist=1, artists=ARTISTS):
    client = client or MusicBrainzClient()
    path = Path(path)
    previous = read_json(path)
    saved = {a['id']: a for a in previous.get('albums', []) if valid_id(a.get('id'))}
    states, groups_by_artist = {}, {}
    for artist in artists:
        aid, name, member = artist
        try:
            groups, complete = collect_groups(client, artist)
            groups_by_artist[aid] = groups
            for album in groups:
                old = saved.get(album['id'], {})
                owners = sorted(set(old.get('artist_ids', []) + album['artist_ids']))
                saved[album['id']] = {**old, **album, 'artist_ids': owners,
                                     **{k:old[k] for k in ['tracks', 'track_status', 'selected_release', 'tracks_collected_at'] if k in old}}
            states[aid] = {'name': name, 'member': member, 'status': 'ok' if complete else 'limited',
                           'listed': len(groups), 'details_failed': 0}
        except (RuntimeError, ValueError, OSError):
            states[aid] = {'name': name, 'member': member, 'status': 'error', 'listed': 0, 'details_failed': 0}
    for artist in artists:
        aid = artist[0]
        groups = sorted(groups_by_artist.get(aid, []), key=lambda a: a.get('first_release_date') or '', reverse=True)
        groups.sort(key=lambda a: a['primary_type'] == 'Single')
        pending = [saved[a['id']] for a in groups if saved[a['id']].get('track_status') not in {'ready', 'no_official_edition'}]
        for album in pending[:details_per_artist]:
            try:
                saved[album['id']] = collect_tracks(client, album)
            except (RuntimeError, ValueError, OSError):
                states[aid]['details_failed'] += 1
    success = sum(s['status'] in {'ok', 'limited'} for s in states.values())
    partial = any(s['status'] != 'ok' or s['details_failed'] for s in states.values())
    albums = sorted(saved.values(), key=lambda a: a.get('first_release_date') or '', reverse=True)
    payload = {'schema_version': 1, 'status': 'error' if not success else 'partial' if partial else 'ok',
               'source': 'MusicBrainz', 'source_kind': 'community_metadata_not_official_approval',
               'last_attempt_at': utc_now(), 'last_successful_fetch_at': utc_now() if success else previous.get('last_successful_fetch_at'),
               'sources': states, 'total_count': len(albums),
               'track_count': sum(len(a.get('tracks', [])) for a in albums),
               'detailed_album_count': sum(bool(a.get('tracks')) for a in albums),
               'coverage': 'BTS_and_members_including_Agust_D_not_full_catalogue',
               'albums': albums}
    if database is not None:
        save_database(payload, database)
    atomic_json(path, payload)
    return payload


def served_music():
    for path in (ARCHIVE, ROOT / 'dist/data/bts_music.json'):
        if path.exists():
            data = read_json(path)
            if isinstance(data.get('albums'), list):
                return data
    return {'status': 'not_collected', 'total_count': 0, 'track_count': 0, 'albums': [], 'sources': {}}
