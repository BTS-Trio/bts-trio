import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from server.main import activity_archive, search_record
from server import activities
from server.search_catalog import catalog
from server.videos import CHANNELS


def video(title='BTS WORLD TOUR Sketch', vid='abcdefghijk'):
    return {'id': vid, 'title': title, 'channel_id': next(iter(CHANNELS)),
            'published_at': '2026-12-05T11:00:00Z', 'collected_at': '2026-12-09T01:00:00Z'}


class ActivityTests(unittest.TestCase):
    def setUp(self):
        configured = patch('server.database.is_configured', return_value=False)
        configured.start()
        self.addCleanup(configured.stop)

    def test_upload_is_not_invented_event_or_approved_evidence(self):
        row = activities.from_video(video())
        self.assertEqual(row['activity_section'], 'performance')
        self.assertEqual(row['date'], '2026-12-05')
        self.assertIsNone(row['event_date'])
        self.assertEqual(row['date_basis'], 'video_publication_not_event_date')
        self.assertEqual(row['human_review'], 'pending')
        self.assertEqual(row['source_url'], 'https://www.youtube.com/watch?v=abcdefghijk')

    def test_official_channels_only_and_no_untrusted_source_url(self):
        self.assertIsNone(activities.from_video(video() | {'channel_id': 'spoof'}))
        self.assertIsNone(activities.from_video(video() | {'is_demo': True}))
        self.assertIsNone(activities.from_video(video(vid='bad-url')))
        self.assertIsNone(activities.from_video(video() | {'published_at': None}))
        self.assertNotIn('secret', str(activities.from_video(video() | {'url': 'https://user:secret@evil.org'})))

    def test_classification_uses_title_only_with_explicit_video_labels(self):
        self.assertEqual(activities.classify('V’s VLOG'), ('content', '브이로그'))
        self.assertEqual(activities.classify('BTS POP-UP Preview')[0], 'popup')
        self.assertIn('영상', activities.classify('BTS Concert Trailer')[1])

    def test_repeat_deduplication_metadata_edit_and_failure_retention(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'activities.json'
            payload = {'status': 'ok', 'videos': [video()], 'last_successful_fetch_at': '2026-12-09T01:00:00Z'}
            first = activities.build_archive(path, payload)
            second = activities.build_archive(path, payload | {'videos': [video() | {'collected_at': '2026-12-09T03:00:00Z'}]})
            self.assertEqual(second['new_count'], 0)
            self.assertEqual(second['changed_count'], 0)
            self.assertEqual(first['records'], second['records'])
            changed = activities.build_archive(path, payload | {'videos': [video('BTS Concert Updated')]})
            self.assertEqual((changed['total_count'], changed['changed_count']), (1, 1))
            failed = activities.build_archive(path, {'status': 'error', 'videos': []})
            self.assertEqual(failed['records'], changed['records'])
            self.assertEqual(failed['status'], 'error')
            self.assertEqual(failed['last_successful_fetch_at'], changed['last_successful_fetch_at'])

    def test_database_activity_is_used_by_api_and_proof_with_same_id(self):
        row = activities.from_video(video())
        unrelated = {'id': 'OTHER', 'collection_provider': 'other'}
        with patch('server.activities.database.load_bodies', side_effect=lambda kind: [row, unrelated] if kind == 'reference' else []), \
             patch('server.search_catalog.read_catalog', return_value=([], 'connected')):
            api = activity_archive()
            found = next(r for r in api['records'] if r['id'] == row['id'])
            self.assertEqual(found['data_source'], 'database')
            self.assertNotIn('OTHER', {r['id'] for r in api['records']})
            proof = search_record(row['id'])
            self.assertEqual(proof['url'], row['source_url'])
            self.assertIsNone(proof['event_date'])

    def test_collection_never_runs_from_a_read_api(self):
        with patch('server.activities.build_archive', side_effect=AssertionError('must not collect')):
            self.assertIsInstance(activity_archive()['records'], list)


if __name__ == '__main__':
    unittest.main()
