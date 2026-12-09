"""수집 JSON 자료를 공동 PostgreSQL의 bts_trio.records 표에 넣습니다.

기본은 미리보기(아무것도 쓰지 않음)입니다. 실제로 넣으려면 --apply를 붙입니다.
    .\\.venv\\Scripts\\python.exe scripts\\import_json_to_db.py            # 미리보기
    .\\.venv\\Scripts\\python.exe scripts\\import_json_to_db.py --apply    # 실제 저장
    ... --only music,news                                                # 일부만

- 같은 번호(id)의 자료는 한 번만 들어갑니다. 다시 실행해도 내용이 같으면 그대로 둡니다.
- 내용이 바뀐 자료는 새 버전으로 저장되고, 이전 값은 record_versions에 남습니다.
- records의 자료는 지울 수 없습니다(변경 기록 보존 규칙). 넣기 전에 미리보기를 확인하세요.
- 가사·기사 전문은 넣지 않습니다. 이 파일들에는 제목·출처·짧은 기록만 있습니다.
"""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from server import database  # noqa: E402  (server 패키지가 .env를 먼저 읽습니다)


def _load(path, key=None):
    data = json.loads((ROOT / path).read_text(encoding="utf-8"))
    return data if key is None else data[key]


def music():
    for item in _load("public/data/bts_music.json", "albums"):
        yield "MUSIC-" + item["id"], item["title"], "music", item.get("source") or "MusicBrainz", item["url"], item


def news():
    for item in _load("public/data/bts_news.json", "articles"):
        yield item["id"], item["title"], "news", item.get("publisher") or "unknown", item["url"], item


def video():
    for item in _load("public/data/bts_videos.json", "videos"):
        yield "VIDEO-" + item["id"], item["title"], "video", item.get("channel_name") or "YouTube", item["url"], item


def activity():
    from server.activities import served_activities
    for item in served_activities(include_database=False)['records']:
        body = {k: v for k, v in item.items() if k != 'data_source'}
        yield item['id'], item['title'], 'reference', item['source'], item['url'], body


def reference():
    for item in _load("server/evidence.json"):
        yield "EVIDENCE-" + item["id"], item["title"], "reference", item["source"], item["url"], item


def chart():
    """Existing team summaries and source-linked weekly observations; no scraping."""
    seen = set()
    for item in _load("public/data/bts_song_catalog.json", "charts"):
        seen.add(item['id'])
        yield item['id'], item['title'], 'chart', item.get('source') or item.get('chart') or 'Team chart record', item.get('source_url') or '', item
    from scripts.build_bts_chart_radar import build_report
    for series in build_report()['series']:
        for observation in series['observations']:
            body = {**observation, 'id': observation['evidence_id'], 'kind': 'chart',
                    'title': series['title'], 'chart': series['chart'], 'market': series['market'],
                    'review_status': 'pending', 'human_review': 'pending'}
            yield body['id'], body['title'], 'chart', 'Billboard', body['source_url'], body
            seen.add(body['id'])
    from server.radar_evidence import load_radar_evidence
    for item in load_radar_evidence():
        if item['id'] in seen:
            continue
        body = {k: v for k, v in item.items() if k != 'data_source'}
        yield item['id'], item['title'], 'chart', item['source'], item['url'], body


def award():
    """Team Grammy/award notes stay pending until a current-version review exists."""
    for item in _load('public/data/bts_song_catalog.json', 'research_records'):
        text = ' '.join(str(item.get(key) or '') for key in ('title', 'note', 'record_type', 'source')).casefold()
        if not any(word in text for word in ('grammy', '그래미')):
            continue
        body = {**item, 'kind': 'grammy', 'human_review': 'pending', 'review_status': 'pending'}
        yield item['id'], item['title'], 'reference', item.get('source') or 'Team award record', item.get('source_url') or '', body


DEFAULT_SOURCES = ('music', 'news', 'video', 'reference')
SOURCES = {"music": music, "news": news, "video": video, "reference": reference, "activity": activity,
           "chart": chart, "award": award}

UPSERT = """
INSERT INTO bts_trio.records (id, title, kind, source_name, source_url, body)
VALUES (%s, %s, %s, %s, %s, %s)
ON CONFLICT (id) DO UPDATE SET
    title = EXCLUDED.title, kind = EXCLUDED.kind, source_name = EXCLUDED.source_name,
    source_url = EXCLUDED.source_url, body = EXCLUDED.body
RETURNING revision
"""


def collect(names):
    rows, skipped = [], []
    for name in names:
        for record_id, title, kind, source, url, body in SOURCES[name]():
            title, url, source = str(title).strip(), str(url).strip(), str(source).strip()
            if not title or not url.startswith(("http://", "https://")) or not source:
                skipped.append(record_id)
                continue
            rows.append((record_id, title, kind, source, url, body))
    ids = [row[0] for row in rows]
    if len(ids) != len(set(ids)):
        raise SystemExit("같은 번호(id)가 두 번 나옵니다. 자료 파일을 확인하세요.")
    return rows, skipped


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--apply", action="store_true", help="실제로 DB에 저장")
    parser.add_argument("--only", default=",".join(DEFAULT_SOURCES), help="music,news,video,reference,activity,chart,award 중 고르기. chart,award는 명시 선택")
    args = parser.parse_args(argv)
    names = [n.strip() for n in args.only.split(",") if n.strip()]
    unknown = [n for n in names if n not in SOURCES]
    if unknown:
        parser.error("알 수 없는 종류: " + ", ".join(unknown))

    rows, skipped = collect(names)
    counts = {}
    for row in rows:
        counts[row[2]] = counts.get(row[2], 0) + 1
    print("넣을 자료:", ", ".join(f"{k} {v}개" for k, v in counts.items()), f"(합계 {len(rows)}개)")
    if skipped:
        print(f"제목·주소·출처가 없어 건너뜀: {len(skipped)}개")

    if not database.is_configured():
        print("DATABASE_URL이 비어 있습니다. .env를 확인하세요.")
        return 2
    from psycopg.types.json import Jsonb

    with database.connect() as conn:
        existing = {r[0]: r[1] for r in conn.execute(
            "SELECT id, revision FROM bts_trio.records WHERE id = ANY(%s)", ([r[0] for r in rows],))}
        new = sum(1 for r in rows if r[0] not in existing)
        print(f"DB에 없는 새 자료: {new}개 · 이미 있는 자료: {len(rows) - new}개(내용이 바뀐 것만 새 버전)")
        if not args.apply:
            print("미리보기만 했습니다. 실제로 넣으려면 --apply를 붙여 다시 실행하세요.")
            return 0
        inserted = updated = 0
        with conn.transaction():  # 하나라도 실패하면 전부 취소
            for record_id, title, kind, source, url, body in rows:
                result = conn.execute(UPSERT, (record_id, title, kind, source, url, Jsonb(body))).fetchone()
                if result is None:
                    continue  # 내용이 같아 그대로 둠
                if record_id in existing:
                    updated += 1
                else:
                    inserted += 1
        total = conn.execute("SELECT count(*) FROM bts_trio.records").fetchone()[0]
    print(f"저장 완료: 새로 {inserted}개 · 새 버전 {updated}개 · 그대로 {len(rows) - inserted - updated}개")
    print(f"records 표 전체: {total}개")
    return 0


if __name__ == "__main__":
    sys.exit(main())
