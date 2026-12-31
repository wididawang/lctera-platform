"""LCTERA P0-003 样本 A 的只读交付核对。仅验证当前版本，不生成采购量或业务记录。"""
from pathlib import Path
from collections import Counter
from decimal import Decimal
from itertools import groupby
from hashlib import sha256
from xml.etree import ElementTree as ET
from datetime import date, timedelta
import argparse
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "docs/planning"
STAGE = PLAN / "P0-003_工程样本与业务规则确认"
COVER = ROOT / "00_P0-003_审阅与验证.md"
TITLES = "工程资料盘点报告 标准工程样本说明 塔型规格配置匹配规则 采购清单生成规则确认表 CAD与Inventor文件关系确认表 客户订单字段与状态确认表 待项目负责人签认问题清单 P0-003执行报告".split()
DOCS = [STAGE / "README.md"] + [STAGE / f"{i:02d}_{title}.md" for i, title in enumerate(TITLES, 1)]
SOURCE = "605a601609098cc32f0bbd00bc50de4dd8f038185cbfc9c93bbb819ac3365c27"
BASE = "c50a9dbd4bc5e50b98aa1737a64cd825e6122068ae668203f15408279171c3b9"
ROW_HASH = "febb44755c3db6e057f9f1408d74306ab68bb4ff3efb0e8ed1a30b5da18d2474"
ZERO_07 = {12,14,15,18,19,20,21,23,24}
ZERO_08 = {6,22}
DECISIONS = {"Q31":"S08", "Q34":"S07", "Q35":"S07"}

def check(value, message):
    if not value:
        raise ValueError(message)

def relative(path):
    return path.relative_to(ROOT).as_posix()

def files():
    parents = [ROOT/"README.md", ROOT/"LCTERA-P0-002_执行报告.md", ROOT/"checks/verify_p0_002.py", *PLAN.glob("*.md")]
    check(len(parents)==19, "P0-002 count")
    fingerprint = sha256(b"".join(relative(f).encode()+b"\0"+f.read_bytes() for f in sorted(parents, key=relative)))
    check(fingerprint.hexdigest()==BASE, "P0-002 changed")
    check(set(STAGE.glob("*.md"))==set(DOCS), "stage file list")
    members = [COVER, *DOCS, ROOT/"checks/verify_p0_003.py", *parents]
    check(len(set(members))==30 and all(f.is_file() and f.resolve()==f for f in members), "member list")
    return {relative(f):f for f in members}

def tables(doc):
    for yes, group in groupby(doc.splitlines(), lambda line: line.startswith("|")):
        if not yes:
            continue
        lines = list(group)
        check(len(lines)>=3 and all(x.endswith("|") and x.count("|")==lines[0].count("|") for x in lines), "table shape")
        rows = [[v.strip().strip(chr(96)) for v in x[1:-1].split("|")] for x in lines]
        check(all(re.fullmatch(r":?-{3,}:?",v) for v in rows[1]), "table separator")
        yield rows[0],rows[2:]

def validate(members):
    docs = [f.read_text(encoding="utf-8") for f in [*DOCS,COVER]]
    alltext = "\n".join(docs)
    links = table_count = 0
    for i,(f,doc) in enumerate(zip([*DOCS,COVER],docs)):
        check(doc.count("\n# ")==0 and doc.startswith("# ") and "P0-003" in doc, f"title {i}")
        if 0<i<9:
            check(doc.startswith(f"# {i:02} ") and f.name in docs[0], f"stage index {i}")
        check(not re.search(r"(?i)[A-Z]:[\\/]|\\\\[a-z]|wxid_|-----BEGIN |sk-[\w-]{16,}|[\w.-]+@[\w-]+\.\w+|\ufffd|待填写凭证",doc), f"privacy or encoding {i}")
        table_count += len(list(tables(doc)))
        for url in re.findall(r"\]\(([^)]+)\)",doc):
            target=(f.parent/url).resolve()
            check(target in members.values(), f"broken link {i}")
            links+=1
    check(SOURCE in docs[1], "source version")
    for k,n,doc in [("S",8,1),("E",8,1),("E",8,2)]:
        ids=[r[0].split()[0] for h,t in tables(docs[doc]) for r in t if re.match(k+r"\d\d\b",r[0])]
        check(ids==[f"{k}{i:02}" for i in range(1,n+1)], f"source register {k} {doc}")
    data = next(rows for h,rows in tables(docs[4]) if h[0]=="行")
    check([r[0] for r in data]==list(map(str,range(5,27))), "physical rows")
    check(len(set(r[1] for r in data))==19, "group count")
    check(sha256("\n".join("|".join(r[:6]) for r in data).encode()).hexdigest()==ROW_HASH, "raw transcription")
    keyed={int(r[0]):r for r in data}
    for n,r in keyed.items():
        if n in ZERO_07 | ZERO_08:
            check(r[4]=="空" and r[6]=="0" and ("S07" if n in ZERO_07 else "S08") in r[-1], f"zero decision {n}")
        elif n==26:
            check(r[3:7]==["暂定","空","空","待定"], "pending auxiliary")
        elif n==9:
            check(r[6]=="138", "D9 result")
        else:
            check(r[6]==r[4] and int(r[6])>0, f"original value changed {n}")
    check(keyed[11][6]=="200" and "净量" in keyed[11][-1], "D11 net")
    fields = "问题编号 所属业务 问题描述 当前资料依据 缺失内容 可选方案 影响范围 待确认人 确认状态".split()
    qs=[row for head,rows in tables(docs[7]) if head==fields for row in rows]
    check([r[0] for r in qs]==[f"Q{i:02}" for i in range(1,40)],"question register")
    check(set(re.findall(r"Q\d{2}",alltext))==set(r[0] for r in qs),"question links")
    for q in qs:
        check(all(q) and q[7]=="项目负责人" and q[8]==("已确认" if q[0] in DECISIONS else "待确认"),"question status "+q[0])
    record=[row for head,rows in tables(docs[7]) if head[1]=="决定或暂缓原因" for row in rows if row[0]]
    check(len(record)==3 and {r[0] for r in record}==set(DECISIONS),"decision records")
    check(all(all(r) and DECISIONS[r[0]] in r[4] and "项目负责人" in r[4] for r in record),"decision basis")
    states=next(rows for head,rows in tables(docs[6]) if head[0]=="订单界面状态")
    check([r[0] for r in states]=="本地草稿 本地待同步订单 同步处理中 服务器确认成功 同步冲突 同步失败 服务器拒绝".split(),"states")
    check([r[2] for r in states]==["否","否","否","是","否","否","否"],"server confirmation")
    for i, required in {
        0:"36 3 11 10 200 138", 2:"KBL-250T 1 2026-12-22", 3:"必须选择配置或规格 零命中 多命中",
        4:"采购项目名称 物料或零件编码 规格型号 计量单位 单台用量 塔数量 最终采购数量 损耗或备用 数量取整 数据来源 计算依据",
        5:"CAD Inventor 受控文件存储 元数据 依赖 禁止物理删除 当前权限 联合恢复",
        6:"订单编号 客户信息 塔型 规格及配置 塔数量 采购项目 最终采购数量 对应工程文件及版本 创建时间 订单状态 规则版本 IndexedDB op_id 请求摘要 I04 I17",
        8:"密钥生命周期 退出登录 账号切换 设备丢失 配额 未完整 暂存 身份认证 联合恢复 未启动 P1"
    }.items():
        check(all(k in docs[i] for k in required.split()), f"required terms {i}")
    print(f"DOC baseline=19 stage=8+index cover=1 tables={table_count} local_links={links} sources=8 evidence=8")
    print("SAMPLE 19 groups / 22 rows / 10 positive / 11 confirmed zero / 1 pending / D9=138 / D11=200")
    print("REVIEW 39 questions / 3 confirmed / 36 open / 0 deferred / 7 order states")
    return keyed

def original(path, rows):
    # Only the supplied snapshot is supported. No Excel automation or formula execution.
    check(path.is_file() and sha256(path.read_bytes()).hexdigest()==SOURCE,"source fingerprint")
    with zipfile.ZipFile(path) as z:
        check(z.testzip() is None, "xlsx CRC")
        w=ET.fromstring(z.read("xl/workbook.xml"))
        check([x.get("name") for x in w.findall(".//{*}sheet")]==["Sheet1"],"worksheet")
        sheet=ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        style=ET.fromstring(z.read("xl/styles.xml"))
    cells={c.get("r"):c for c in sheet.findall(".//{*}c")}
    merges={m.get("ref") for m in sheet.findall(".//{*}mergeCell")}
    check({"A5:A6","B5:B6","A9:A10","B9:B10","A15:A16","B15:B16","F5:F6","F9:F10"}<=merges and "F15:F16" not in merges,"merge regions")
    def get(addr):
        c=cells[addr]
        if c.get("t")=="inlineStr":
            return "".join(t.text or "" for t in c.findall(".//{*}t")).strip()
        return (c.findtext("{*}v") or "").strip()
    check(get("B2")=="KBL-250T" and get("E2")=="1台" and not get("E3"),"header")
    check(w.find("{*}workbookPr").get("date1904","0") in ("false","0"),"date system")
    check(style.find("{*}cellXfs")[int(cells["B27"].get("s"))].get("numFmtId")=="14","date format")
    check(date(1899,12,30)+timedelta(days=int(get("B27")))==date(2026,12,22),"order date")
    formulas={a:c.findtext("{*}f") for a,c in cells.items() if c.find("{*}f") is not None}
    check(set(formulas)=={"D9"} and not get("D9"),"formula or cache")
    match=re.fullmatch(r"(\d+)\s*-\s*(\d+)",formulas["D9"])
    check(match and int(match[1])-int(match[2])==int(rows[9][6]) and int(match[2])==6,"formula arithmetic")
    for n,row in rows.items():
        base=n-1 if n in (6,10,16) else n
        expected=[get(f"A{base}"),get(f"B{base}").replace("\n",""),get(f"C{n}") or "空",
                  "138（原式复核）" if n==9 else get(f"D{n}") or "空",get(f"E{n}") or "空"]
        check(row[1:6]==expected,f"worksheet row {n}")
    check({n for n in rows if not get(f"D{n}") and n!=9 and "使用库存" in get(f"F{n}")}==ZERO_07,"stock scope")
    check(all("已减去库存" in get(ref) for ref in ["F5","F22"]) and "16个" in get("F11"),"stock notes")
    check("A/B面各115张" in get("F8") and int(get("D8"))==115+115,"two faces")
    for n in (15,17,18,19,20,21):
        vals=[Decimal(x) for x in re.findall(r"\d+(?:\.\d+)?",get(f"F{n}"))]
        parts=2 if n in (17,18) else 1
        scale=1000 if n in (15,17,18) else 1
        check(vals[0]*sum(vals[1:parts+1])==vals[parts+1]*scale,f"length note {n}")
    print("SOURCE hash / CRC / merges / 22 rows A:E / D9 / B27 / face counts / 6 length notes PASS")

def verify_archive(path, members):
    with zipfile.ZipFile(path) as z:
        check(len(z.namelist())==len(members) and set(z.namelist())==set(members), "archive entries")
        check(z.testzip() is None and all(z.read(n)==f.read_bytes() for n,f in members.items()), "archive CRC or bytes")
    print("ZIP 30 members / CRC / byte comparison PASS")

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sample",type=Path,help="可选，仅核对指定的样本 A 原表")
    parser.add_argument("--archive",type=Path,help="可选，核对本阶段归档")
    args=parser.parse_args()
    try:
        members=files()
        rows=validate(members)
        if args.sample:
            original(args.sample,rows)
        else:
            print("SOURCE skipped (no --sample)")
        if args.archive:
            verify_archive(args.archive,members)
        else:
            print("ZIP skipped (no --archive)")
        print("PASS document checks only")
    except (ValueError, OSError, zipfile.BadZipFile, ET.ParseError, KeyError, StopIteration, IndexError) as ex:
        print("FAIL", str(ex) if type(ex) is ValueError else type(ex).__name__)
        raise SystemExit(1)
