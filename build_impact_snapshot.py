"""Build a local integration snapshot; never writes to the shared database."""
import json
import os
from pathlib import Path
from datetime import datetime, timezone

SPECS = (
    ('UNICEF','unicef','impact_unicef_candidates.json',6),
    ('HYBE','hybe_rss','impact_hybe_rss_candidates.json',6),
    ('LOVE MYSELF','lovemyself','impact_lovemyself_candidates.json',6),
    ('KOSIS','kosis_tourism','impact_kosis_candidates.json',24),
    ('KOSIS','kosis_culture','impact_kosis_culture_candidates.json',24),
    ('KSIF','ksif','impact_ksif_candidates.json',24),
    ('TOUR','tour','impact_tour_candidates.json',24),
)

def load(path):
    d=json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(d,dict) or not isinstance(d.get('candidates'),list) or not isinstance(d.get('history'),list) or not isinstance(d.get('latest'),dict):
        raise ValueError('invalid_snapshot')
    return d

def run_fields(run):
    return {k:run[k] for k in ('checked_at','status','count','dated_count','matches','new_count','changed_count','total_count','latest_period','error_type','error_code','direct_collection') if k in run}

def build(folder):
    datasets=[]; records=[]; keys=set()
    def add(source,dataset,d,rows,latest,history,hours,method,kind):
        for row in rows:
            if not isinstance(row,dict) or not isinstance(row.get('id'),str) or not row['id']:
                raise ValueError('invalid_record_id')
            key=(dataset,row['id'])
            if key in keys: raise ValueError('duplicate_record_id')
            keys.add(key)
            records.append(dict(dataset=dataset,source=source,record_id=row['id'],record_type=kind,payload=row))
        datasets.append(dict(source=source,dataset=dataset,method=method,interval_hours_planned=hours,stored_count=len(rows),latest=latest,history=history))
    un=load(folder/'impact_candidates.json')
    for source,dataset in [('UN Geneva','un_geneva'),('UN News','un_news')]:
        def state(run):
            s=run.get('sources',{}).get(source)
            if not isinstance(s,dict): raise ValueError('missing_un_source')
            return dict(run_fields(s),checked_at=run.get('checked_at'))
        add(source,dataset,un,[r for r in un['candidates'] if r.get('source')==source],state(un['latest']),[state(h) for h in un['history']],1,'rss','article_candidate')
    if any(r.get('source') not in ('UN Geneva','UN News') for r in un['candidates']): raise ValueError('unknown_un_source')
    for source,dataset,name,hours in SPECS:
        d=load(folder/name)
        add(source,dataset,d,d['candidates'],run_fields(d['latest']),[run_fields(h) for h in d['history']],hours,d['latest'].get('method'), 'statistic' if source in ('KOSIS','KSIF','TOUR') else 'article_candidate')
    blocked=load(folder/'impact_hybe_candidates.json')
    return dict(built_at=datetime.now(timezone.utc).isoformat(),datasets=datasets,records=records,policy_diagnostics=[dict(dataset='hybe_direct',latest=run_fields(blocked['latest']),history=[run_fields(h) for h in blocked['history']])])

def main():
    folder=Path(__file__).resolve().parent/'var'
    try:
        result=build(folder)
        target=folder/'impact_integrated_snapshot.json'
        tmp=target.with_suffix('.tmp')
        tmp.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8'); os.replace(tmp,target)
        print('INTEGRATION OK')
        for d in result['datasets']: print(d['dataset'],d['latest'].get('status'),d['stored_count'],len(d['history']))
        print('DATASETS:',len(result['datasets']))
        print('STATISTICS:',sum(r['record_type']=='statistic' for r in result['records']))
        print('ARTICLE CANDIDATES:',sum(r['record_type']=='article_candidate' for r in result['records']))
    except Exception as e:
        print('INTEGRATION FAILED:',type(e).__name__)
        return 1
    return 0
if __name__=='__main__': raise SystemExit(main())
