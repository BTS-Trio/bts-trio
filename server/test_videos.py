import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from server.main import app
from server.videos import CHANNELS, build_archive, fetch_channel

CID = next(iter(CHANNELS))
HYBE = list(CHANNELS)[1]


def feed(channel=CID, title='BTS new video', video='abcdefghijk', entry_channel=None):
    return f'''<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015">
    <yt:channelId>{channel}</yt:channelId><entry><yt:videoId>{video}</yt:videoId>
    <yt:channelId>{entry_channel or channel}</yt:channelId><title>{title}</title>
    <published>2026-12-01T01:00:00Z</published></entry></feed>'''.encode()


class VideoTests(unittest.TestCase):
    def test_official_metadata(self):
        row = fetch_channel(CID, lambda _: feed())[0]
        self.assertEqual(row['channel_name'], 'BANGTANTV')
        self.assertEqual(row['url'], 'https://www.youtube.com/watch?v=abcdefghijk')
        self.assertEqual(row['review_status'], 'unreviewed')

    def test_channel_spoof_rejected(self):
        with self.assertRaises(ValueError):
            fetch_channel(CID, lambda _: feed(channel=HYBE))
        self.assertEqual(fetch_channel(CID, lambda _: feed(entry_channel=HYBE)), [])

    def test_real_feed_short_channel_id(self):
        raw = feed().replace(('<yt:channelId>'+CID+'</yt:channelId>').encode(),
                             ('<yt:channelId>'+CID[2:]+'</yt:channelId>').encode(), 1)
        self.assertEqual(len(fetch_channel(CID, lambda _: raw)), 1)

    def test_invalid_video_and_xml(self):
        self.assertEqual(fetch_channel(CID, lambda _: feed(video='javascript:x')), [])
        with self.assertRaises(ValueError):
            fetch_channel(CID, lambda _: b'<!DOCTYPE x><feed/>')

    def test_hybe_relevance_filter(self):
        self.assertEqual(fetch_channel(HYBE, lambda _: feed(HYBE, 'Other artist video')), [])
        self.assertEqual(len(fetch_channel(HYBE, lambda _: feed(HYBE, 'Jung Kook new video'))), 1)

    def test_failure_keeps_previous_and_deduplicates(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'videos.json'
            first = build_archive(path, lambda url: feed(CID if CID in url else HYBE))
            self.assertEqual(first['total_count'], 1)
            def partial(url):
                if HYBE in url:
                    raise RuntimeError('network_error')
                return feed(video='12345678901')
            second = build_archive(path, partial)
            self.assertEqual(second['status'], 'partial')
            self.assertEqual(second['total_count'], 2)
            with patch('server.videos.fetch_channel', side_effect=RuntimeError('offline')):
                third = build_archive(path)
            self.assertEqual(third['last_successful_fetch_at'], second['last_successful_fetch_at'])
            self.assertEqual(third['total_count'], 2)

    def test_api_does_not_collect_on_page_load(self):
        with patch('server.videos.fetch_channel', side_effect=AssertionError('must not fetch')):
            response = TestClient(app).get('/api/videos')
        self.assertEqual(response.status_code, 200)
        self.assertIsInstance(response.json()['videos'], list)


if __name__ == '__main__':
    unittest.main()
