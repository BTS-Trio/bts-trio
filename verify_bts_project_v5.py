"""BTS_TRIO local verification runner. Python 3.10+. No deploy/push/apply."""
import argparse
import ast
import hashlib
import datetime
import json
import os
from pathlib import Path
import re
import shutil
import shlex
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parent
GROUPS = ('quick', 'security', 'data', 'database', 'ai', 'radar', 'web', 'git')
# Keep the previously verified suites intact; each suite runs once in full mode.
SUITES = {
    'data': [('catalog', ['scripts.test_catalog_regression', 'server.test_catalog_database', 'server.test_radar_sources', 'server.test_radar_evidence_catalog', 'server.test_impact_metadata']), ('offline delivery', ['-m', 'scripts.check_heum_delivery', '--output', '@delivery'])],
    'database': [('activities and sync', ['server.test_activities', 'server.test_radar_candidate_sync', 'server.test_db_sync']), ('API contract', ['-m', 'scripts.check_api_contract', '--output', '@api-contract'])],
    'ai': [('BERT', ['server.test_bert_adapter', 'scripts.test_bert_evaluation']), ('hosted summary', ['server.test_hosted_summary'])],
    'security': [('review security', ['-m', 'scripts.check_review_security', '--output', '@review-security.json'])],
}
RADAR = ('test-radar-evidence.mjs', 'test-radar.mjs', 'test-radar-activities.mjs', 'test-radar-polling.mjs')
SENSITIVE = re.compile(r'(?i)(?:^|/)(?:\.env(?:\.[^/]+)?(?:/|$)|var/|node_modules/|dist/)|\.(?:enc|pem|key|p12|pfx)$|credentials[^/]*\.json$')
LITERAL = re.compile(r'''(?i)(?:postgres(?:ql)?://[^\s/:'"<>]+:[^\s@'"<>]+@|(?:api[_-]?key|service[_-]?key|password|access[_-]?token|secret[_-]?key)\s*["']?\s*[:=]\s*["'][^"'\r\n]{12,}["']|-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|(?:ghp_|github_pat_|AIza)[A-Za-z0-9_-]{20,})''')

def sensitive_path(path):
    # Only the exact template basename is exempt from the filename rule.
    return bool(SENSITIVE.search(path)) and not (Path(path).name == '.env.example' and not SENSITIVE.search(str(Path(path).parent)+'/'))


def template_findings(text):
    findings = []
    for i, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if '=' not in line:
            findings.append(i)
            continue
        key, value = line.split('=', 1)
        value = value.strip().strip('"\'')
        if re.search(r'(?i)key|secret|password|token|database_url|credential|request_url|dsn|authorization', key):
            # Only empty values or exact, explicit placeholders are accepted.
            if value not in ('', 'YOUR_API_KEY', 'YOUR_PASSWORD', 'YOUR_TOKEN', 'YOUR_SECRET', 'YOUR_DATABASE_URL', 'YOUR_SERVICE_KEY', 'CHANGE_ME', 'REPLACE_ME'):
                findings.append(i)
        elif LITERAL.search(line):
            findings.append(i)
    return findings


# Reviewed synthetic fixtures at main commits 8db74bb and d532d74.
# Only these lines, in byte-verified files, may be exempted in the working tree.
REVIEWED = {
    'experiments/heum_agent/test_lab.py': ('abf3de69f50e8fe00cedc3b3864c37971a52fd1a', (82,)),
    'scripts/check_review_security.py': ('f52fd0ea034eb224a5a41520b1c7175059c0c2ad', (28,)),
    '.github/workflows/hosted-review.yml': ('e7cad8ec0eaeca42d42fea1a4e3eacafcbd44fed', (31,)),
    'server/test_hosted_research.py': ('7b338974eccb1f438ac2c73c1e4e12db53655749', (127,)),
    'scripts/test_catalog_regression.py': ('77bed4d6b943a4577a606e1c1860d098efc743d8', (89,)),
    'server/test_ai_workbench.py': ('9c036a58418cf93a6935a7146db5964e73b2ea7a', (69,)),
    'server/test_config.py': ('90dffbff406d71463b5c4a0429359c4d97829c11', (16,25)),
    'server/test_database.py': ('91c1271fc129de4f960c1d8ffb75e7b43e016e47', (20,93,147,154,155,156)),
    'server/test_hosted_summary.py': ('51409f1b3a10cfb6afaf1fdff67218f44202a3ad', (110,112)),
    'server/test_knowledge.py': ('e9c4503303d8f9eaafeda651422117bb1999c031', (75,82,94,108)),
    'server/test_search_execution.py': ('33c2a6ab463023b171ffc21cbfc791baa96efe1f', (104,)),
}

def reviewed_lines(path, raw):
    entry = REVIEWED.get(path)
    if not entry:
        return set()
    for content in (raw, raw.replace(b'\r\n', b'\n')):
        digest = hashlib.sha1(b'blob ' + str(len(content)).encode() + b'\0' + content).hexdigest()
        if digest == entry[0]:
            return set(entry[1])
    return set()

def safe_env():
    # Do not inherit API keys, database URLs, cloud credentials or user PYTHONPATH.
    allowed = {'PATH','PATHEXT','SYSTEMROOT','WINDIR','COMSPEC','TEMP','TMP','TMPDIR','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','PROGRAMDATA','SYSTEMDRIVE','OS','PROCESSOR_ARCHITECTURE','NUMBER_OF_PROCESSORS','LANG','LC_ALL'}
    env = {k:v for k,v in os.environ.items() if k.upper() in allowed}
    env.update(PYTHONUTF8='1', PYTHON_DOTENV_DISABLED='1', DATABASE_URL='', BTS_TRIO_DATABASE_URL='', CI='true')
    return env

class Runner:
    def __init__(self, report):
        self.report = report
        self.env = safe_env()
        self.results = []
    def record(self, name, ok, detail='', seconds=0):
        self.results.append(dict(name=name, status='PASS' if ok else 'FAIL', detail=detail, seconds=round(seconds,2)))
        print(('PASS' if ok else 'FAIL') + ' | ' + name + (' | '+detail if detail else ''), flush=True)
    def call(self, args, timeout=180):
        return subprocess.run(args, cwd=ROOT, env=self.env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace', timeout=timeout)
    def run(self, name, args, timeout=180, json_check=False):
        start=time.monotonic()
        try:
            p=self.call(args, timeout)
            ok=p.returncode==0
            detail='exit='+str(p.returncode)
            if json_check:
                summaries=[]
                for line in p.stdout.splitlines():
                    try: obj=json.loads(line)
                    except ValueError: continue
                    if isinstance(obj,dict) and 'status' in obj: summaries.append(obj)
                ok=ok and bool(summaries) and summaries[-1].get('status')=='passed'
                if summaries:
                    for key in ('check_count','path_count','catalog_record_count'):
                        val=summaries[-1].get(key)
                        if isinstance(val,int): detail+=f' {key}={val}'
            else:
                for pat in (r'Ran (\d+) tests?',r'(?m)^\s*[ℹi]?\s*tests\s+(\d+)\s*$',r'(?m)^\s*[ℹi]?\s*fail\s+(\d+)\s*$'):
                    m=re.search(pat,p.stdout)
                    if m: detail+=' '+m.group(0).strip()
            # Raw subprocess output is deliberately not persisted: it can contain secrets.
            if not ok:
                failed_tests=re.findall(r'(?m)^(?:FAIL|ERROR): ([A-Za-z0-9_.]+)',p.stdout)
                if failed_tests: detail+=' tests='+','.join(failed_tests[:20])
            self.record(name,ok,detail,time.monotonic()-start)
        except (OSError,subprocess.TimeoutExpired) as e:
            self.record(name,False,type(e).__name__,time.monotonic()-start)
    def git(self,*args):
        p=subprocess.run(['git',*args], cwd=ROOT, env=self.env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace', timeout=180)
        if p.returncode: raise RuntimeError('git command failed')
        return p.stdout
    def preflight(self):
        if any((ROOT / n).exists() for n in ('.env','.env.local','.env.production','.env.development','.env.test')):
            self.record('DB isolation',False,'Local dotenv file exists; use a clean test worktree.'); return False
        try:
            p=self.call([sys.executable,'-c','from server.database import status; import json; print(json.dumps(status()))'])
            obj=json.loads(p.stdout.strip().splitlines()[-1]) if p.returncode==0 else {}
            ok=obj.get('configured') is False and obj.get('connected') is False
        except (ValueError,IndexError,OSError,subprocess.TimeoutExpired): ok=False
        self.record('DB isolation preflight',ok,'DB must be unconfigured and disconnected')
        return ok
    def paths(self):
        return set(self.git('ls-files','-z').split('\0')+self.git('ls-files','--others','--exclude-standard','-z').split('\0'))-{''}
    def quick(self):
        paths=[ROOT/p for p in self.paths() if p.endswith('.py') and (ROOT/p).is_file()]
        bad=[]
        for p in paths:
            try: ast.parse(p.read_bytes(),filename=str(p),feature_version=(3,10)); compile(p.read_bytes(),str(p),'exec')
            except (SyntaxError,ValueError,OSError): bad.append(str(p.relative_to(ROOT)))
        self.record('Python syntax (3.10 grammar)',not bad,f'{len(paths)} files; errors={len(bad)}'+(' '+', '.join(bad) if bad else ''))
    def security(self):
        tracked=set(self.git('ls-files','-z').split('\0'))-{''}
        bad=sorted(p for p in tracked if sensitive_path(p))
        self.record('Sensitive tracked filenames',not bad,', '.join(bad) if bad else 'none matched')
        for p in ('.env','var/impact_integrated_snapshot.json','node_modules/','dist/'):
            result=self.call(['git','check-ignore','-q','--',p]); self.record('Git ignore: '+p,result.returncode==0)
        hits=[]
        reviewed=0
        for p in sorted(self.paths()):
            f=ROOT/p
            if not f.is_file(): continue
            if f.name == '.env.example':
                try:
                    hits.extend(f'{p}:{i}' for i in template_findings(f.read_text(encoding='utf-8-sig')))
                except (OSError,UnicodeError): hits.append(p+': unreadable')
                continue
            if f.suffix.lower() not in ('.py','.yml','.yaml','.json','.js','.jsx','.mjs','.ts','.tsx','.md','.sql','.txt','.toml','.ini'): continue
            try:
                raw=f.read_bytes()
                approved=reviewed_lines(p,raw)
                for i,line in enumerate(raw.decode('utf-8-sig').splitlines(),1):
                    if LITERAL.search(line):
                        if i in approved: reviewed+=1
                        else: hits.append(f'{p}:{i}')
            except (OSError,UnicodeError): hits.append(p+': unreadable')
        self.record('Credential literal heuristic (manual review on match)',not hits,f'{len(hits)} locations; reviewed synthetic lines={reviewed}'+(' '+', '.join(hits) if hits else ''))
        self.outgoing_history()
    def outgoing_history(self):
        # Scan added lines in commits not yet in the fetched main branch.
        # Existing main ancestry is NOT certified by this limited check.
        approved = {}
        for path in REVIEWED:
            raw = (ROOT/path).read_bytes()
            nums = reviewed_lines(path,raw)
            if nums:
                lines = raw.decode('utf-8-sig').splitlines()
                approved[path] = {lines[n-1] for n in nums}
        output = self.git('-c','core.quotePath=false','log','--format=COMMIT:%H','--no-ext-diff','--no-textconv','--no-renames','-m','-p','origin/main..HEAD')
        commit = ''
        path = ''
        hits = set()
        for line in output.splitlines():
            if re.fullmatch(r'COMMIT:[0-9a-f]{40}',line):
                commit=line[7:]; path=''
            elif line.startswith('+++ b/'):
                path=line[6:]
            elif line.startswith('+++ '):
                path=''
            elif path and line.startswith('+') and LITERAL.search(line[1:]):
                if line[1:] not in approved.get(path,set()):
                    hits.add((commit[:12],path))
        self.record('Outgoing Git history heuristic',not hits,
                    f'{len(hits)} commit/file locations; scope=origin/main..HEAD' +
                    (' '+', '.join(c+':'+p for c,p in sorted(hits)) if hits else ''))

    def coverage(self):
        # Compare the existing CI unittest/module/node commands to our fixed suite list.
        # Never execute newly discovered commands automatically.
        path = ROOT / '.github/workflows/heum-catalog-regression.yml'
        expected = set()
        for suites in SUITES.values():
            for _, args in suites:
                if args[0] == '-m': expected.add(args[1])
                else: expected.update(args)
        expected.update('scripts/' + name for name in RADAR)
        found = set()
        unknown = []
        for i, line in enumerate(path.read_text(encoding='utf-8-sig').splitlines(), 1):
            line = line.strip()
            if line.startswith('run:'): line = line[4:].strip()
            if line.startswith('python -m ') or line.startswith('node '):
                try: words = shlex.split(line)
                except ValueError:
                    unknown.append(str(i)); continue
                if words[:3] == ['python','-m','unittest']:
                    found.update(w for w in words[3:] if not w.startswith('-'))
                elif words[:3] == ['python','-m','pip']: continue
                elif words[:2] == ['python','-m'] and len(words)>2: found.add(words[2])
                elif words[0]=='node' and len(words)>1: found.add(words[1])
                else: unknown.append(str(i))
        missing = sorted(found - expected)
        self.record('CI suite coverage (recognized commands)', bool(found) and not missing and not unknown,
                    f'{len(found)} CI targets; missing={len(missing)}' + (' '+', '.join(missing) if missing else '') + (' unparsed lines='+','.join(unknown) if unknown else ''))
    def history(self):
        entries=self.git('ls-files','--unmerged','-z')
        conflicts=set()
        for entry in entries.split('\0'):
            if not entry: continue
            metadata, sep, path=entry.partition('\t')
            if not sep or not path or not re.fullmatch(r'[0-7]+ [0-9a-f]+ [123]',metadata):
                raise RuntimeError('invalid unmerged index entry')
            conflicts.add(path)
        self.record('Git conflicts',not conflicts,'unmerged files='+str(len(conflicts)))
        for ref in ('origin/main','origin/feat/heum-agent-history'):
            counts=self.git('rev-list','--left-right','--count',ref+'...HEAD').split()
            self.record('Git history '+ref,int(counts[0])==0,f'remote-only={counts[0]} local-only={counts[1]} (last fetched refs)')
    def group(self,g):
        if g=='quick': self.quick(); self.coverage()
        if g=='security': self.security()
        if g=='git': self.history()
        for name,args in SUITES.get(g,[]):
            direct=args[0]=='-m'
            args=[str(self.report/x[1:]) if x.startswith('@') else x for x in args]
            self.run(name,[sys.executable]+(args if direct else ['-m','unittest']+args+['-v']),json_check=direct)
        if g=='radar':
            for name in RADAR: self.run(name,['node','scripts/'+name])
        if g=='web':
            npm=shutil.which('npm.cmd' if os.name=='nt' else 'npm')
            if npm:
                args=[os.environ.get('COMSPEC','cmd.exe'),'/d','/c',npm,'run','build'] if os.name=='nt' else [npm,'run','build']
                self.run('Web build',args,timeout=300)
            else: self.record('Web build',False,'npm not found')

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--mode',choices=(*GROUPS,'full'),default='quick')
    p.add_argument('--groups',nargs='+',choices=GROUPS)
    a=p.parse_args(); groups=list(dict.fromkeys(a.groups or (GROUPS if a.mode=='full' else [a.mode])))
    report=Path(tempfile.mkdtemp(prefix='bts-verify-'))
    r=Runner(report)
    print('BTS_TRIO VERIFY | '+', '.join(groups),flush=True)
    blocked=False
    if not (ROOT/'.git').exists():
        r.record('Project location',False,'Place script at Git project root'); blocked=True
    elif not r.preflight(): blocked=True
    if blocked:
        for g in groups: r.results.append(dict(name=g,status='BLOCKED',detail='Preflight failed',seconds=0)); print('BLOCKED | '+g)
    else:
        for g in groups:
            try: r.group(g)
            except (RuntimeError,OSError,ValueError,subprocess.TimeoutExpired) as e: r.record(g+' runner',False,type(e).__name__)
    failed=sum(x['status']=='FAIL' for x in r.results)
    summary=dict(groups=groups, python=sys.version.split()[0], results=r.results, failed=failed, status='FAIL' if failed else 'PASS', limitations=['No live API collection, production DB writes, deployment or Git push is requested by this runner.', 'DB preflight is not an OS/network sandbox.', 'Credential heuristic and outgoing history scan are not a complete secret audit; existing main ancestry and other refs are not scanned.', 'CI coverage compares recognized single-line commands only; other workflow steps require review.', 'Browser UI, model accuracy and scheduled server execution need separate verification.'])
    (report/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
    print(f"RESULT: {summary['status']} | PASS={sum(x['status']=='PASS' for x in r.results)} FAIL={failed}")
    print('REPORT: '+str(report/'summary.json'))
    return int(bool(failed))
if __name__=='__main__': raise SystemExit(main())
