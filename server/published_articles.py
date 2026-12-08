"""Serve only checked-in articles that have an explicit publication approval."""
import json
from pathlib import Path

PATH = Path(__file__).resolve().parents[1] / 'public/data/bts_approved_articles.json'
PACKAGED_PATH = Path(__file__).resolve().parents[1] / 'dist/data/bts_approved_articles.json'


def articles():
    path = PATH if PATH.is_file() else PACKAGED_PATH
    payload = json.loads(path.read_text(encoding='utf-8'))
    return [row for row in payload.get('articles', [])
            if row.get('status') == 'approved'
            and row.get('approval', {}).get('basis') == 'explicit_user_chat'
            and row.get('approval', {}).get('approved_by')
            and row.get('approval', {}).get('approved_on')
            and row.get('paragraphs') and row.get('sources')]
