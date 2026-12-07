import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { searchIndex } from '../src/knowledge-search.js';

const root = fileURLToPath(new URL('../',import.meta.url));
const venvPython = path.join(root,'.venv',process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const python = fs.existsSync(venvPython) ? venvPython : process.platform === 'win32' ? 'python' : 'python3';
const index = JSON.parse(fs.readFileSync(path.join(root,'public/data/bts_knowledge.json'),'utf8'));
const queries = ['GOLDEN 수록곡은?','골든 수록곡은?','BTS 최근 영상','BTS 최근 기사','Butter','Butterfly','zzzzmissing 수록곡','D-DAY 수록곡'];
const code = 'from server.knowledge import load_index,retrieve; import json,sys; i=load_index(); print(json.dumps({q:[r["id"] for r in retrieve(q,i)] for q in json.loads(sys.argv[1])},ensure_ascii=True))';
const expected = JSON.parse(execFileSync(python,['-c',code,JSON.stringify(queries)],{cwd:root,encoding:'utf8'}));
for (const q of queries) assert.deepEqual(searchIndex(index,q).map(r=>r.id),expected[q],q);
console.log('Browser/server retrieval parity passed:',queries.length,'queries');
