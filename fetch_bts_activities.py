"""Run after fetch_bts_videos.py; classify official uploads without inventing event dates."""
import json
from server.activities import build_archive

if __name__ == '__main__':
    result = build_archive()
    print(json.dumps({key: result[key] for key in ('status', 'total_count', 'new_count', 'changed_count')}, ensure_ascii=True))
    raise SystemExit(0 if result['status'] in ('ok', 'partial') else 1)
