"""Read-only check of this P1 review. No server, database or sample file access."""
from pathlib import Path
import re, json, hashlib, runpy, contextlib, io, itertools

root=Path(__file__).resolve().parents[1]
phase=root/"docs/planning/P1"
titles="P1工程样本确认报告 基准变化与拒绝样本清单 A01-A07业务规则签认表 B02-B04_B08-B09技术条件确认表 正式项目环境与隔离方案 开发环境检查与验证记录 P1未决问题与风险清单 P1执行报告".split()
docs=[phase/"README.md"]+[phase/f"{n:02}_{title}.md" for n,title in enumerate(titles,1)]+[root/"总进度索引.md"]
def require(value,reason):
    if not value:
        raise ValueError(reason)
def members():
    old=runpy.run_path(str(root/"checks/verify_p0_003.py"))
    base=old["files"]()
    with contextlib.redirect_stdout(io.StringIO()):
        old["validate"](base)
    digest=hashlib.sha256()
    for name in sorted(base):
        digest.update(name.encode()+b"\0"+base[name].read_bytes())
    require(digest.hexdigest()=="8c67767213334c285827000ce6c94ce222ef864c74e12378b1cd403f5fd05e0a","prior release changed")
    extra=".gitignore config/dev.example.json config/test.example.json tests/local_probe.py tests/check_page.cjs tests/probe.html checks/verify_p1_001.py"
    files=[*docs,*(root/name for name in extra.split())]
    require(all(f.is_file() and f.resolve()==f for f in files),"project layout")
    return {**base,**{f.relative_to(root).as_posix():f for f in files}}
def main():
    registry=members()
    content=[p.read_text("utf8") for p in docs]
    require(all(p.name in content[0] for p in docs[1:9]),"index")
    links=tables=0
    decision_tables=[]
    for p,t in zip(docs,content):
        require(t.startswith("# ") and t.count(chr(96)*3)%2==0 and "\ufffd" not in t,"heading or encoding")
        require(not re.search(r"(?i)[a-z]:[\\/]|wxid_|-----BEGIN |sk-[\w-]{16,}",t),"sensitive path")
        for u in re.findall(r"\]\(([^)]+)\)",t):
            require((p.parent/u).resolve() in registry.values(),"link "+p.name)
            links+=1
        for is_table,lines in itertools.groupby(t.splitlines(),lambda s:s.startswith("|")):
            if not is_table: continue
            g=list(lines)
            require(len(g)>2 and all(s.endswith("|") and s.count("|")==g[0].count("|") for s in g)
                    and re.fullmatch(r"[|:-]+",g[1]),"table "+p.name)
            if p==docs[3] and g[0].split("|")[1].strip()=="决定编号":
                decision_tables.append(g[2:])
            tables+=1
    for i,s in {1:"S06 S07 S08 U1 U2 U3 138 200",2:"BASE-A-01 VAR-A-01 REJ-A-01 REJ-CODE-01 REJ-CFG-01 REJ-RULE-01",
                3:"Q31 Q34 Q35 D26 200 P1-B01 P1-BASE-01",4:"B02 B03 B04 B08 B09 密钥 设备 配额 续传 recovery_epoch 3～20",
                5:"main var/dev var/test PostgreSQL",6:"ENV07 未执行 9728",7:"Q02 Q33 Q36 Q37 Q38 Q39",8:"不通过 未进入 P2"}.items():
        require(all(w in content[i] for w in s.split()),"missing term "+str(i))
    rows=lambda n:[list(map(str.strip,line[1:-1].split("|"))) for line in content[n].splitlines() if line.startswith("| ")]
    require([r[0] for r in rows(3) if re.fullmatch(r"A\d\d",r[0])]==[f"A{i:02}" for i in range(1,8)],"A group")
    expected_ids={
        "P1-AUTH-01", "P1-B01", "P1-ROLE-01", "P1-BASE-01",
        "P1-ARCH-01", "P1-ORDER-01", "P1-OFF-01", "P1-SEL-01",
        "A-FACT-01", "Q31", "Q34", "Q35", "A-HOLD-01",
    }
    require(len(decision_tables)==1,"decision table")
    decisions=[[v.strip() for v in line[1:-1].split("|")] for line in decision_tables[0]]
    require(all(len(r)==7 and all(r) and r[4]=="项目负责人" and r[5]=="2026-12-29"
                for r in decisions),"decision fields")
    by_id={r[0]:r for r in decisions}
    require(len(by_id)==len(decisions),"duplicate decision id")
    require(len(decisions)==13,"decision count")
    require(by_id.keys()==expected_ids,"decision ids")
    require(by_id["A-HOLD-01"][1]=="D26 辅机暂定，不得记 0。处置规则未签","D26 pending")
    cases=[r for r in rows(2) if r[0].startswith(("VAR-","REJ-"))]
    require(len(cases)==5 and all("待补充真实资料" in r[-1] for r in cases),"pending templates")
    env=[r for r in rows(6) if r[0].startswith("ENV")]
    require([r[0] for r in env]==[f"ENV{i:02}" for i in range(1,8)] and all("未执行" in r[2] for r in env[2:4]),"environment scope")
    for label in ("dev","test"):
        cfg=json.loads((root/"config"/(label+".example.json")).read_text("utf8"))
        require(cfg["environment"]==label and cfg["database_configured"] is False and cfg["synthetic_only"] is True and cfg["bind"]=="127.0.0.1","db disabled")
        for key,part in [("storage","files"),("backup_db","backup/db"),("backup_files","backup/files"),("logs","logs")]:
            require(cfg[key]==f"var/{label}/{part}","isolation")
    print(f"P1 DOC PASS docs=8 indexes=2 decisions={len(decisions)} A=7 ENV=7 templates=5 links={links} tables={tables} baseline=30 package={len(registry)}")
if __name__=="__main__":
    main()
