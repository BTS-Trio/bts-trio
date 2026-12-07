import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from server.main import app
from server.music import ARTISTS, MusicBrainzClient, build_archive, collect_groups, collect_tracks, source_date

GROUP = '11111111-1111-1111-1111-111111111111'
EDITION = '22222222-2222-2222-2222-222222222222'
TRACK = '33333333-3333-3333-3333-333333333333'


class FakeClient:
    def get(self, entity, identifier='', **params):
        if entity == 'release-group':
            return {'release-group-count': 1, 'release-groups': [
                {'id': GROUP, 'title': 'Proof', 'primary-type': 'Album', 'first-release-date': '2022-06-10'}]}
        if not identifier:
            return {'releases': [{'id': EDITION, 'title': 'Proof', 'status': 'Official', 'country': 'KR', 'date': '2022-06-10'}]}
        return {'id': identifier, 'media': [{'position': 1, 'track-count': 1, 'tracks': [
            {'id': TRACK, 'number': '1', 'title': 'Yet To Come', 'length': 193000}]}]}


class MusicTests(unittest.TestCase):
    def test_date_precision_and_invalid_dates(self):
        self.assertEqual(source_date('2022'), '2022')
        self.assertEqual(source_date('2022-06'), '2022-06')
        self.assertIsNone(source_date('2022-02-30'))
        self.assertIsNone(source_date('not a date'))

    def test_browse_paginates_without_merging_by_title(self):
        class Pages(FakeClient):
            def get(self, entity, identifier='', **params):
                d = super().get(entity, identifier, **params)
                d['release-group-count'] = 101
                if params['offset'] == 0:
                    d['release-groups'] *= 100
                else:
                    d['release-groups'][0]['id'] = EDITION
                return d
        rows, complete = collect_groups(Pages(), ARTISTS[0])
        self.assertTrue(complete)
        self.assertEqual(len(rows), 101)
        self.assertNotEqual(rows[0]['id'], rows[-1]['id'])

    def test_edition_tracklist_and_unverified_state(self):
        album = collect_groups(FakeClient(), ARTISTS[0])[0][0]
        result = collect_tracks(FakeClient(), album)
        self.assertEqual(result['track_status'], 'ready')
        self.assertEqual(result['tracks'][0]['title'], 'Yet To Come')
        self.assertEqual(result['selected_release']['id'], EDITION)
        self.assertEqual(result['review_status'], 'pending')

    def test_bootleg_edition_not_selected(self):
        class Bootleg(FakeClient):
            def get(self, *args, **kwargs):
                return {'releases': [{'id': EDITION, 'status': 'Bootleg'}]}
        album = collect_groups(FakeClient(), ARTISTS[0])[0][0]
        self.assertEqual(collect_tracks(Bootleg(), album)['track_status'], 'no_official_edition')

    def test_missing_tracks_not_marked_complete(self):
        class Missing(FakeClient):
            def get(self, entity, identifier='', **params):
                d = super().get(entity, identifier, **params)
                if identifier:
                    d['media'][0]['track-count'] = 2
                return d
        album = collect_groups(FakeClient(), ARTISTS[0])[0][0]
        self.assertEqual(collect_tracks(Missing(), album)['track_status'], 'partial')

    def test_repeated_import_and_failure_preserve_database(self):
        with tempfile.TemporaryDirectory() as directory:
            archive, dbpath = Path(directory)/'music.json', Path(directory)/'music.db'
            first = build_archive(archive, dbpath, FakeClient(), artists=ARTISTS[:1])
            second = build_archive(archive, dbpath, FakeClient(), artists=ARTISTS[:1])
            self.assertEqual(second['track_count'], 1)
            with closing(sqlite3.connect(dbpath)) as db:
                self.assertEqual(db.execute('SELECT count(*) FROM music_albums').fetchone()[0], 1)
                self.assertEqual(db.execute('SELECT count(*) FROM music_tracks').fetchone()[0], 1)
            with patch.object(FakeClient, 'get', side_effect=RuntimeError('offline')):
                failed = build_archive(archive, dbpath, FakeClient(), artists=ARTISTS[:1])
            self.assertEqual(failed['status'], 'error')
            self.assertEqual(failed['track_count'], first['track_count'])
            self.assertEqual(failed['last_successful_fetch_at'], second['last_successful_fetch_at'])

    def test_rate_limit_and_identification(self):
        delays, headers = [], []
        def requester(url, hdr):
            headers.append(hdr)
            return b'{}'
        client = MusicBrainzClient(requester, delays.append, lambda: 0)
        client.get('release-group', artist=ARTISTS[0][0])
        client.get('release-group', artist=ARTISTS[0][0])
        self.assertGreaterEqual(delays[0], 1)
        self.assertIn('BTS-Trio', headers[0]['User-Agent'])

    def test_api_uses_saved_data_not_external_requests(self):
        with patch('server.music.MusicBrainzClient.get', side_effect=AssertionError('live collection forbidden')):
            response = TestClient(app).get('/api/music')
        self.assertEqual(response.status_code, 200)
        self.assertIsInstance(response.json()['albums'], list)


if __name__ == '__main__':
    unittest.main()
