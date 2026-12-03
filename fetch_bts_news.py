"""BTS 뉴스 제목·출처·발행일을 모읍니다. 비밀키는 환경변수로만 읽습니다."""
import argparse
import json
from pathlib import Path
from server.news import ARCHIVE, build_news_archive, build_song_catalog


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ARCHIVE)
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--song", help="특정 곡 추가 검색. 생략하면 BTS 전체 뉴스 검색")
    parser.add_argument("--catalog-only", action="store_true", help="팀 곡 목록을 두 곡 제한 없이 다시 만듭니다")
    args = parser.parse_args()
    if args.catalog_only:
        catalog = build_song_catalog()
        print(json.dumps({"catalog_count": catalog["count"], "distinct_titles": catalog["distinct_titles"], "complete_discography_verified": False}))
        raise SystemExit(0)
    result = build_news_archive(args.output, args.limit, args.song)
    print(json.dumps({"status": result["status"], "total_count": result["total_count"], "sources": result["sources"]}, ensure_ascii=True))
    raise SystemExit(1 if result["status"] == "error" else 0)
