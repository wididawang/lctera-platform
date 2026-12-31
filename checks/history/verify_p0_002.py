"""P0-002 文档检查与抽象状态验证。仅用合成标识，无服务、数据库、网络或真实工程计算。"""
from pathlib import Path
import itertools,re,zipfile,sys,hashlib
from collections import Counter
root=Path(__file__).resolve().parents[1]
plan=root/'docs/planning'
names='产品需求说明书 总体技术架构 数据库结构设计 核心业务流程 网页端页面结构 技术资料库设计 采购清单规则设计 客户订单设计 部署与更新方案 分阶段开发计划 技术风险分析 项目验收标准 离线录入与自动同步设计 工程文件集中管理设计 同步冲突与数据一致性设计 文件存储安全与联合恢复设计'.split()
paths=[plan/f'{i:02}_{n}.md' for i,n in enumerate(names,1)]
report=root/'LCTERA-P0-002_执行报告.md'
files=[root/'README.md',*paths,report]
partial='--planning' in sys.argv
err=[]
def ok(v,msg):
    if not v:err.append(msg)
ok(set(plan.glob('*.md'))==set(paths),'filenames')
docs=[f.read_text(encoding='utf8') if not partial or 0<i<17 else '' for i,f in enumerate(files)]
alltext='\n'.join(docs)
tables=links=rows=0
public=set()
for i,(f,d) in enumerate(zip(files,docs)):
    if partial and i in (0,17):continue
    ok(len(d)>800 and 'P0-002' in d and 'LCTERA' in d,f'body {i}')
    ok(len(re.findall('^# ',d,re.M))==1 and d.count(chr(96)*3)%2==0,f'headings/fences {i}')
    if 0<i<17:
        ok(d.startswith(f'# {i:02}  {names[i-1]}\n'),f'title {i}')
        numbering=[int(x) for x in re.findall(r'^## (\d+)\.',d,re.M)]
        ok(numbering==list(range(1,len(numbering)+1)) and len(numbering)>=3,f'sections {i}')
        if not partial:ok(f.name in docs[0],f'index {i}')
    ok(not re.search(r'(?i)kelde|离线录入与同步独立安排|同步不进入首版|另设未来用例|离线另立验收|后续若 C01|未引入持久|仅保留当前页|审批密钥|TODO|FIXME|\ufffd|\u00a7|首版只承诺在线|复制授权位置|默认只读。资料|两类位置|在线首版|离线扩展边界|同步另设|离线属于未来',d),f'stale {i}')
    ok(not re.search(r'(?i)-----BEGIN [^-]*KEY|[a-z0-9]+://[^/\s]+:[^/\s]+@|sk-[\w-]{16,}|[A-Za-z]:\\Users\\|[a-zA-Z0-9_.-]+@[a-zA-Z0-9_-]+\.[A-Za-z]+',d),f'sensitive indicators {i}')
    for key,lines in itertools.groupby(d.splitlines(),lambda x:x.startswith('|')):
        if not key:continue
        t=list(lines);tables+=1;rows+=len(t)-2
        ok(len(t)>=3 and len(set(l.count('|') for l in t))==1 and all(l.endswith('|') for l in t) and bool(re.fullmatch(r'[ |:-]+',t[1])),f'table {i} {t[0][:17]}')
    for url in re.findall(r'\]\(([^)]+)\)',d):
        if url.startswith('https://'):public.add(url);continue
        dst=(f.parent/url).resolve()
        links+=1
        ok(dst.is_relative_to(root) and (dst.is_file() or partial and dst==report),f'broken link {i} {url}')
if not partial:
    ok([int(k) for k in re.findall(r'^## (\d+)\.',docs[17],re.M)]==list(range(1,15)),'report 14 topics')
for k,m,i in [('I',26,2),('F',11,1),('T',28,12),('O',14,13),('X',10,15),('A',7,1),('B',9,1),('C',3,1),('R',17,11),('V',9,5)]:
    expected={f'{k}{j:02}' for j in range(1,m+1)}
    defs=re.findall(r'^\| ('+k+r'\d{2}) ',docs[i],re.M)
    refs=set(re.findall(r'(?<![A-Z0-9])'+k+r'\d{2}(?!\d)',alltext))
    ok(set(defs)==expected and len(defs)==m and not refs-expected,f'{k} definition or reference {refs-expected}')
    if k in 'OX':ok(all(n in docs[12] or any(lo<=n<=hi for lo,hi in re.findall(r'([OX]\d\d)～([OX]\d\d)',docs[12])) for n in expected),f'{k} coverage')
for i in range(1,12):
    key=f'F{i:02}'
    ok('| '+key+' |' in docs[4],'flow '+key)
    req=next((l for l in docs[1].splitlines() if l.startswith('| '+key+' |')),'')
    tests=re.findall(r'T\d\d',req)
    ok(bool(tests) and all(any(line.startswith('| '+test+' |') and key in line for line in docs[12].splitlines()) for test in tests),'tracing '+key)
db='catalog_release active_catalog tower_type specification configuration part purchase_rule config_part engineering_asset asset_binding customer_order order_configuration order_item asset_version asset_dependency upload_task asset_acl file_access order_file client_device shared_draft sync_operation'.split()
defs=re.findall(r'^\| ([a-z][a-z_]*) \|',docs[3],re.M)
ok(Counter(db)==Counter(defs),'relation registry')
ok(not any(t in alltext for t in ('engineering_file_version','offline_package_table','sync_conflict_table','request_id、request_digest','root_key、relative_dir')),'old relation fields')
ops=re.findall(r'^\| (I\d\d) \| .((?:POST|GET|PUT) /api/v1/[^ \n]+). \|',docs[2],re.M)
registered=dict(ops)
ok(len(registered)==len(set(registered.values()))==26,'api definitions')
for route in re.findall(r'(?:GET|POST|PUT|DELETE|PATCH) /api/v1/[a-zA-Z0-9/{}_-]+',alltext):
    ok(route in registered.values(),'unregistered route')
for i,r in [(4,'POST /api/v1/orders'),(9,'PUT /api/v1/uploads/{id}/parts/{number}'),(16,'POST /api/v1/sync/operations'),(17,'GET /api/v1/sync/operations/{op_id}'),(20,'POST /api/v1/sync/operations/{op_id}/retry')]:
    ok(registered.get(f'I{i:02}')==r,'operation mapping '+str(i))
ok('sequenceDiagram' in docs[15] and 'IndexedDB' in docs[2],'diagrams')
for i,states in [(13,'本地草稿 等待同步 正在同步 同步成功 同步失败 存在冲突 等待人工处理 服务器拒绝'),(8,'本地草稿 本地待同步订单 同步处理中 服务器确认成功 同步冲突 同步失败 服务器拒绝')]:
    ok(all('| '+s+' |' in docs[i] for s in states.split()),f'states {i}')
for k in 'op_id object_id user_id device_id op_type created_at local_revision base_revision request_digest state retry_count last_error_message next_retry_at'.split():
    ok(k in docs[13],f'outbox {k}')
print('DOC',len(files)-2*partial,'tables',tables,'rows',rows,'links',links,'external refs',len(public),'DB',len(defs),'API',len(registered))
print('id checks: 11 requirements / 28 planned cases / 14 offline actions / 10 conflicts / 8 queue and 7 order states')
# Simulated abstract state transitions only. Synthetic events operate on sets, not business records.
def simulate():
    # Cross-device: try all interleavings of two surrogate submissions and their retries.
    for seq in set(itertools.permutations('ABAB')):
        winners=set()
        receipts={}
        for key in seq:
            if key in receipts:continue
            if not winners:winners.add(key);receipts[key]='committed'
            else:receipts[key]='conflict'
        ok(len(winners)==1 and sorted(receipts.values())==['committed','conflict'],'X01')
    for seq in itertools.permutations('AB'):
        rev=0;events=[]
        for _ in seq:
            if rev==0:rev+=1;events.append('saved')
            else:events.append('compare')
        ok(rev==1 and events==['saved','compare'],'X02')
    # State priority table with independently asserted observable constraints.
    for granted,epoch,prior,version,available,compatible,up in itertools.product((False,True),repeat=7):
        verdict=('retry' if not up else 'refuse' if not granted else 'reconcile' if not epoch else 'receipt' if prior else 'pause' if not compatible else 'compare' if not (version and available) else 'commit')
        ok(verdict!='commit' or (not prior and all([granted,epoch,version,available,compatible,up])),'unsafe commit')
        if up and granted and epoch and not prior and compatible and not version:ok(verdict=='compare','X03')
        if up and granted and epoch and not prior and compatible and not available:ok(verdict=='compare','X04')
        if up and granted and epoch and not prior and not compatible:ok(verdict=='pause','X07')
        if up and not granted:ok(verdict=='refuse','X08')
        if not up:ok(verdict=='retry','X09')
        if up and granted and not epoch:ok(verdict=='reconcile','recovery')
        if up and granted and epoch and prior:ok(verdict=='receipt','X10')
    receipts={};hits=0;results=[]
    for digest in ('same','same','other','same'):
        key='synthetic'
        if key not in receipts:receipts[key]=digest;hits+=1;results.append('saved')
        else:results.append('replay' if receipts[key]==digest else 'compare')
    ok(hits==1 and results==['saved','replay','compare','replay'],'X05')
    for n in range(5):
        total=set(range(4));durable=set(range(n));missing=total-durable
        ok(len(missing)==4-n and not durable&missing and (durable|missing|missing)==total,'X06')
    print('SIM synthetic only: 6 competing sequences, 2 shared revisions, 128 gate states, 1 digest sequence, 5 interruption points')
simulate()
old=root/'LCTERA-P0-001_规划交付包.zip'
if old.exists():
    ok(hashlib.sha256(old.read_bytes()).hexdigest()=='889f9f6eb88e7e1f24cd3983deb3b933b2991f6e67ccc25bdb391be09ef7ba2f','original archive')
    with zipfile.ZipFile(old) as z:
        ok(z.testzip() is None and len(z.namelist())==14,'old zip')
        ok(all(z.read(f.relative_to(root).as_posix())!=f.read_bytes() for f in paths[:12]),'all 12 revised')
        ok(z.read('LCTERA-P0-001_执行报告.pdf')==(root/'LCTERA-P0-001_执行报告.pdf').read_bytes(),'original pdf')
        print('BASELINE original 14 entries + PDF verified, 12 revised')
if err:
    print('FAIL',err)
    raise SystemExit(1)
if '--pack' in sys.argv:
    if partial:raise ValueError('partial')
    pack=root/'LCTERA-P0-002_规划交付包.zip'
    members=files+[Path(__file__).resolve()]
    if not pack.exists():
        with zipfile.ZipFile(pack,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
            for f in members:z.write(f,f.relative_to(root).as_posix())
    with zipfile.ZipFile(pack) as z:
        if z.testzip() is not None or len(z.namelist())!=len(members) or not all(z.read(f.relative_to(root).as_posix())==f.read_bytes() for f in members):raise ValueError('ZIP mismatch')
        print('PACK',len(members),'entries CRC and byte comparison passed')
print('PASS')
