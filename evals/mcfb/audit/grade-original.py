import json,sys,pathlib
p=pathlib.Path(__file__).parent
key=json.loads((p/'answer-key.json').read_text())
cases={c['id']:c for c in json.loads((p/'cases.json').read_text())}
if len(sys.argv)!=2: raise SystemExit('Usage: python grade.py responses.jsonl')
responses={}
for line in pathlib.Path(sys.argv[1]).read_text().splitlines():
 if not line.strip():continue
 obj=json.loads(line);cid=obj['case_id']
 if cid in responses:raise SystemExit('Duplicate response: '+cid)
 responses[cid]=obj['answer']
results=[]
for cid,want in key.items():
 got=responses.get(cid)
 if got is None: status='NOT_RUN'; mismatches=[]
 else:
  mismatches=[{'field':k,'expected':v,'actual':got.get(k)} for k,v in want.items() if k not in got or got[k]!=v or type(got[k])!=type(v)]
  status='FAIL' if mismatches else 'PASS_STRUCTURAL'
 results.append({'case_id':cid,'skill':cases[cid]['skill'],'status':status,'mismatches':mismatches,'manual_review_required':cases[cid]['manual_review']})
print(json.dumps({'summary':{s:sum(x['status']==s for x in results) for s in ['PASS_STRUCTURAL','FAIL','NOT_RUN']},'results':results},indent=2,ensure_ascii=False))
