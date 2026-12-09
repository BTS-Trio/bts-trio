"""Serve only checked-in articles that have an explicit publication approval."""
import json
from pathlib import Path

PATH = Path(__file__).with_name('bts_approved_articles.json')


def articles():
    payload = json.loads(PATH.read_text(encoding='utf-8'))
    return [{**row, 'approval': {'approved_on': row['approval']['approved_on']}}
            for row in payload.get('articles', [])
            if row.get('status') == 'approved'
            and row.get('approval', {}).get('basis') == 'explicit_user_chat'
            and row.get('approval', {}).get('approved_by')
            and row.get('approval', {}).get('approved_on')
            and row.get('paragraphs') and row.get('sources')]
