"""Carry checked impact context without changing DB facts or approval."""
from pathlib import Path
import json

FIELDS = ('reference_year', 'source_type', 'research_institution', 'methodology',
          'metric_type', 'publication_date')

def supplement_impact_metadata(record, original):
    if (record.get('kind') != 'impact' or original.get('kind') != 'impact'
            or any(not record.get(key) or record[key] != original.get(key)
                   for key in ('id', 'title', 'url'))):
        return record
    added = {key: original[key] for key in FIELDS
             if record.get(key) in (None, '') and original.get(key) not in (None, '')}
    if not added:
        return record
    return {**record, **added, 'impact_metadata_source': 'repository'}

def bundled_impact_metadata():
    rows = json.loads(Path(__file__).with_name('galaxy_evidence.json').read_text(encoding='utf-8-sig'))
    return {row['id']: row for row in rows if row.get('kind') == 'impact'}
