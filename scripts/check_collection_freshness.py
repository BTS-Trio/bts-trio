"""Check saved collection timestamps; this does not prove GitHub cron execution."""
import argparse
import json
from datetime import datetime,timedelta,timezone
from pathlib import Path

KST=timezone(timedelta(hours=9))
ROOT=Path(__file__).resolve().parent.parent


def check(now=None,grace_minutes=120):
    now=now or datetime.now(KST)
    slots=[now.replace(hour=h,minute=0,second=0,microsecond=0) for h in (9,18)]
    due=max([s for s in slots if s<=now] or [slots[-1]-timedelta(days=1)])
    rows=[]
    for name in ('news','videos','music'):
        payload=json.loads((ROOT/f'public/data/bts_{name}.json').read_text(encoding='utf-8-sig'))
        raw=payload.get('last_successful_fetch_at')
        try:
            last=datetime.fromisoformat(raw.replace('Z','+00:00'))
            if last.tzinfo is None:raise ValueError('timezone_required')
            state='fresh' if last>=due else 'within_grace' if now<due+timedelta(minutes=grace_minutes) else 'stale'
        except (AttributeError,TypeError,ValueError):last=None;state='unknown_timestamp'
        rows.append({'source':name,'last_success_kst':last.astimezone(KST).isoformat() if last else None,'state':state})
    return {'checked_at_kst':now.isoformat(),'expected_slot_kst':due.isoformat(),
        'grace_minutes':grace_minutes,'sources':rows,
        'status':'needs_attention' if any(r['state'] in ('stale','unknown_timestamp') for r in rows) else 'ok',
        'scheduled_event_confirmed':False,
        'note':'Fresh data may come from a manual run. Check GitHub schedule events separately. No job was triggered.'}


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path);args=p.parse_args()
    result=check()
    if args.output:
        args.output.parent.mkdir(parents=True,exist_ok=True)
        args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(result,ensure_ascii=True))
    raise SystemExit(1 if result['status']=='needs_attention' else 0)
