"""Run the saved-source pipeline once, or on an explicitly started local interval."""

import argparse
import json
import time
import uuid
from .research_core import ResearchStore, now


def run_job(store=None, attempts=3):
    store = store or ResearchStore()
    job = {"id": uuid.uuid4().hex, "started_at": now(), "status": "running", "source": "saved_team_snapshot"}
    for attempt in range(1, attempts+1):
        try:
            job.update(imported=store.bootstrap(), candidates=len(store.detect()), status="completed", attempts=attempt)
            break
        except (OSError, ValueError) as error:
            job.update(status="failed", attempts=attempt, error=type(error).__name__)
            if attempt < attempts:
                time.sleep(min(attempt, 2))
    job["finished_at"] = now()
    with store.connect() as db:
        db.execute("INSERT INTO jobs VALUES(?,?)", (job["id"], json.dumps(job, ensure_ascii=False)))
        store.audit(db, "job_finished", job)
    return job


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--watch", action="store_true", help="Start explicit local recurring execution; stop with Ctrl+C")
    parser.add_argument("--interval", type=int, default=3600)
    args = parser.parse_args()
    if args.interval < 60:
        parser.error("Interval must be at least 60 seconds")
    while True:
        print(json.dumps(run_job(), ensure_ascii=True), flush=True)
        if not args.watch:
            break
        time.sleep(args.interval)
