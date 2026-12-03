"""Run from the repository root: python fetch_bts_videos.py."""
from server.videos import build_archive

if __name__ == '__main__':
    result = build_archive()
    print('Official video collection:', result['status'], '| stored:', result['total_count'])
    for source in result['sources'].values():
        print(source['name'], source['status'], source['fetched_count'])
    raise SystemExit(1 if result['status'] == 'error' else 0)
