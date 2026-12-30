"""P1 本机合成探针。仅监听回环，临时文件位于测试区，不创建数据库。"""
import argparse, hashlib, json, os, subprocess, tempfile, threading, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = b"LCTERA-local-check\n"*512
DIGEST = hashlib.sha256(SAMPLE).hexdigest()

def require(test, label):
    if not test:
        raise RuntimeError(label)

def read_config(env):
    cfg=json.loads((ROOT/"config"/(env+".example.json")).read_text("utf-8"))
    require(cfg["environment"]==env and cfg["bind"]=="127.0.0.1" and cfg["synthetic_only"] is True,"scope")
    require(cfg["database_name"]=="lctera_"+env and cfg["database_configured"] is False,"DB disabled")
    for key,sub in [("storage","files"),("backup_db","backup/db"),("backup_files","backup/files"),("logs","logs")]:
        p=ROOT/cfg[key]
        require(p==ROOT/"var"/env/sub and p.resolve()==p,"storage boundary")
    for sub in ("db","files/staging","files/objects","backup/db","backup/files","logs"):
        p=ROOT/"var"/env/sub
        require(p.resolve()==p,"redirected folder")
        p.mkdir(parents=True,exist_ok=True)
    return ROOT/cfg["storage"]

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass
    def reply(self,code,data=b"",mime="application/octet-stream"):
        self.send_response(code)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.path=="/":
            self.reply(200,Path(__file__).with_name("probe.html").read_bytes(),"text/html; charset=utf-8")
        elif self.path=="/probe/health":
            self.reply(200,b'{"ready":true,"testOnly":true}',"application/json")
        elif self.path=="/probe/file" and self.server.final.is_file():
            self.reply(200,self.server.final.read_bytes())
        else:
            self.reply(404)
    def do_POST(self):
        if self.path!="/probe/file" or self.headers.get("Content-Length")!=str(len(SAMPLE)):
            return self.reply(400)
        content=self.rfile.read(len(SAMPLE))
        if content!=SAMPLE or self.headers.get("X-Probe-Digest")!=DIGEST:
            return self.reply(422)
        if self.server.final.exists():
            return self.reply(409)
        with self.server.temp.open("xb") as f:
            f.write(content)
        require(hashlib.sha256(self.server.temp.read_bytes()).hexdigest()==DIGEST,"staging")
        self.server.temp.rename(self.server.final)
        self.reply(201,DIGEST.encode())

def run(args):
    dev=read_config("dev")
    test=read_config("test")
    require(dev!=test and not dev.samefile(test),"overlap")
    print("Independent dev/test storage and backups checked. PostgreSQL disabled.")
    http=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with tempfile.TemporaryDirectory(dir=test/"staging") as a,tempfile.TemporaryDirectory(dir=test/"objects") as b:
        final=Path(b)/"synthetic.bin"
        for cycle in (1,2):
            with ThreadingHTTPServer(("127.0.0.1",0),Handler) as srv:
                srv.temp=Path(a)/"part"
                srv.final=final
                t=threading.Thread(target=srv.serve_forever,daemon=True)
                t.start()
                try:
                    base="http://127.0.0.1:"+str(srv.server_port)
                    with http.open(base+"/probe/health",timeout=5) as f:
                        require(json.load(f)=={"ready":True,"testOnly":True},"health")
                    if cycle==1:
                        req=urllib.request.Request(base+"/probe/file",data=SAMPLE,headers={"X-Probe-Digest":DIGEST})
                        with http.open(req,timeout=5) as f:
                            require(f.status==201 and f.read().decode()==DIGEST,"upload")
                    with http.open(base+"/probe/file",timeout=5) as f:
                        data=f.read()
                        require(data==SAMPLE and hashlib.sha256(data).hexdigest()==DIGEST,"download")
                    print("cycle",cycle,"health and file PASS",len(data),DIGEST,flush=True)
                    if args.node:
                        require(args.playwright is not None,"playwright path")
                        env=dict(os.environ,TEMP=a,TMP=a,TMPDIR=a)
                        subprocess.run([args.node,Path(__file__).with_name("check_page.cjs"),args.playwright,base],
                                       check=True,timeout=35,env=env,stdout=None)
                finally:
                    srv.shutdown()
                    t.join(5)
                    require(not t.is_alive(),"service stop")
            print("cycle",cycle,"listener closed",flush=True)
    print("temporary test bytes removed; no database or production endpoints")

if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--node",type=Path)
    ap.add_argument("--playwright",type=Path)
    try:
        run(ap.parse_args())
    except Exception as exc:
        print("Local probe FAIL",type(exc).__name__)
        raise SystemExit(1)
