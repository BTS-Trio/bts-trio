"""Repository copy of the weekly chart evidence used by search and local review."""

import json
from pathlib import Path


def load_weekly_observations(root: Path):
    for directory in ('public', 'dist'):
        path = root / directory / 'data' / 'bts_chart_observations.json'
        if path.is_file():
            return json.loads(path.read_text(encoding='utf-8-sig'))
    return []


def weekly_observation_text(row):
    rank = row.get('rank')
    position = f'{rank}위' if type(rank) is int and rank > 0 else '순위 미확인'
    week = row.get('event_date') or row.get('date') or row.get('week')
    parts = [row.get('chart'), f'기준일 {week}' if week else None]
    if row.get('period_start') and row.get('period_end'):
        parts.append(f"{row['period_start']}~{row['period_end']} 집계")
    return ' · '.join(part for part in [*parts, position] if part)
