"""Collect album metadata and a bounded batch of track lists per artist."""
import argparse
from server.music import build_archive

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--details-per-artist', type=int, choices=range(0, 6), default=1)
    args = parser.parse_args()
    result = build_archive(details_per_artist=args.details_per_artist)
    print('Music collection:', result['status'], '| albums:', result['total_count'], '| tracks:', result['track_count'])
    for state in result['sources'].values():
        print(state['name'], state['status'], state['listed'], 'detail_errors:', state['details_failed'])
    raise SystemExit(1 if result['status'] == 'error' else 0)
