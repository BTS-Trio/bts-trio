"""Compare public catalog snapshots without AI calls, network access or DB writes."""
import argparse
import hashlib
import json
import re
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit

VERSION = 1
FIELDS = ('title', 'kind', 'record', 'source', 'event_date', 'peak_position', 'weeks_on_chart',
          'award_date', 'award_year', 'award_category', 'chart', 'song_id')


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                    separators=(',', ':')).encode('utf-8')).hexdigest()


def source_digest(value):
    if not isinstance(value, str) or not value:
        return None
    parsed = urlsplit(value)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError('공개 출처 주소 형식을 확인하세요. 접속 정보는 저장하지 않습니다.')
    return digest(value)


def snapshot(rows):
    if not isinstance(rows, list):
        raise ValueError('공개 검색 목록 JSON 배열이 필요합니다.')
    records = {}
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError('자료 항목 형식을 확인하세요.')
        key = row.get('id')
        if not isinstance(key, str) or not re.fullmatch(r'[A-Za-z0-9_-]{2,150}', key) or key in records:
            raise ValueError('자료 번호 누락·중복 또는 잘못된 형식입니다.')
        fields = {name: digest(row[name]) for name in FIELDS
                  if row.get(name) is not None and row.get(name) != ''}
        history = row.get('chart_history')
        points = {}
        history_source = None
        if history is not None:
            if not isinstance(history, dict):
                raise ValueError('주간 순위 형식을 확인하세요.')
            start = date.fromisoformat(history['start_date'])
            ranks = history['positions']
            dates = history.get('dates')
            if dates is None:
                dates = [(start + timedelta(weeks=i)).isoformat() for i in range(len(ranks))]
            if not isinstance(ranks, list) or not 1 <= len(ranks) <= 600 or any(
                type(rank) is not int or not 1 <= rank <= 200 for rank in ranks
            ) or not isinstance(dates, list) or len(dates) != len(ranks):
                raise ValueError('주간 순위·날짜 범위를 확인하세요.')
            parsed = [date.fromisoformat(value) for value in dates]
            if (parsed != sorted(set(parsed)) or parsed[0] != start
                    or parsed[-1] != date.fromisoformat(history['end_date'])
                    or any((value-start).days % 7 for value in parsed)):
                raise ValueError('주간 순위·날짜 범위를 확인하세요.')
            points = dict(zip(dates, ranks))
            history_source = source_digest(history.get('source_url'))
        records[key] = {'fields': fields, 'source': source_digest(row.get('url') or row.get('source_url')),
                        'weekly': points, 'weekly_source': history_source,
                        'data_source': row.get('data_source') if row.get('data_source') in
                        {'database', 'json', 'supabase'} else 'unknown'}
    return {'version': VERSION, 'record_count': len(records), 'records': records}


def compare(before, after):
    for value in (before, after):
        if not isinstance(value, dict) or value.get('version') != VERSION or not isinstance(value.get('records'), dict):
            raise ValueError('검사 기록 버전·형식을 확인하세요.')
        if value.get('record_count') != len(value['records']):
            raise ValueError('검사 기록의 자료 수가 맞지 않습니다.')
        for key, row in value['records'].items():
            if not isinstance(key, str) or not isinstance(row, dict) or not isinstance(row.get('fields'), dict) or not isinstance(row.get('weekly'), dict):
                raise ValueError('검사 기록 항목 형식을 확인하세요.')
            for hashed in [*row['fields'].values(), row.get('source'), row.get('weekly_source')]:
                if hashed is not None and (not isinstance(hashed, str) or not re.fullmatch(r'[a-f0-9]{64}', hashed)):
                    raise ValueError('검사 지문 형식을 확인하세요.')
            if row.get('data_source') not in {'database', 'json', 'supabase', 'unknown'}:
                raise ValueError('자료 연결 종류를 확인하세요.')
            for week, rank in row['weekly'].items():
                date.fromisoformat(week)
                if type(rank) is not int or not 1 <= rank <= 200:
                    raise ValueError('검사 기록의 순위를 확인하세요.')
    old, new = before['records'], after['records']
    removed = sorted(old.keys()-new.keys())
    added = sorted(new.keys()-old.keys())
    issues = []
    for key in sorted(old.keys() & new.keys()):
        a, b = old[key], new[key]
        for field, value in a['fields'].items():
            if b['fields'].get(field) != value:
                issues.append({'id': key, 'part': field, 'reason': 'missing' if field not in b['fields'] else 'changed'})
        for part in ('source', 'weekly_source'):
            if a[part] and a[part] != b[part]:
                issues.append({'id': key, 'part': part, 'reason': 'missing' if not b[part] else 'changed'})
        for week, rank in a['weekly'].items():
            if b['weekly'].get(week) != rank:
                issues.append({'id': key, 'part': 'weekly', 'week': week,
                               'reason': 'missing' if week not in b['weekly'] else 'changed'})
        if a['data_source'] == 'database' and b['data_source'] != 'database':
            issues.append({'id': key, 'part': 'data_source', 'reason': 'database_read_unconfirmed'})
    return {'status': 'review_required' if removed or issues else 'passed',
            'before_count': len(old), 'after_count': len(new), 'added_ids': added,
            'removed_ids': removed, 'changes_to_review': issues,
            'note': '삭제·수정이 오류라는 확정은 아닙니다. 의도한 정정도 사람이 이유를 검토해야 합니다. 사실 인증·화면 검사는 별도입니다.'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    capture = sub.add_parser('snapshot', help='공개 검색 목록 JSON을 검사 기록으로 변환')
    capture.add_argument('catalog', type=Path)
    capture.add_argument('output', type=Path)
    diff = sub.add_parser('compare', help='변경 전·후 검사 기록 비교')
    diff.add_argument('before', type=Path)
    diff.add_argument('after', type=Path)
    diff.add_argument('output', type=Path)
    args = parser.parse_args()
    try:
        read = lambda path: json.loads(path.read_text(encoding='utf-8-sig'))
        result = snapshot(read(args.catalog)) if args.command == 'snapshot' else compare(read(args.before), read(args.after))
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    except (ValueError, KeyError, TypeError, OSError, OverflowError):
        parser.exit(2, '검사 입력·파일 저장을 확인하세요. 확인 실패를 자료 없음이나 성공으로 처리하지 않습니다.\n')
    print('검사 기록 저장' if args.command == 'snapshot' else result['status'])
    return 0 if args.command == 'snapshot' or result['status'] == 'passed' else 1


if __name__ == '__main__':
    raise SystemExit(main())
