"""Opt-in LAN SOS proof of concept. No Internet, location, accounts or external APIs.
Only the laptop loopback interface may start an alert. Helpers join a random link.
This is local HTTP, not encrypted, not Bluetooth mesh or emergency dispatch.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from ipaddress import IPv4Address, IPv4Network
import argparse, json, secrets, threading, time

PORT=8770
TTL=120
PAGE='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UNVOX LIFELINE LAN</title><style>body{margin:0;background:#061c1d;color:#f1e9dc;font:16px/1.55 system-ui,sans-serif}main{max-width:680px;margin:auto;padding:24px}h1{font:400 clamp(2.5rem,9vw,4.5rem)/1.1 Georgia,serif}button{font:inherit;font-weight:700;border:1px solid #75928b;border-radius:12px;min-height:48px;padding:12px 16px;background:#153b39;color:inherit;cursor:pointer;margin:5px}button:disabled{opacity:.45}button:focus-visible,a:focus-visible{outline:3px solid #d9f05b;outline-offset:3px}a{color:#d9f05b;overflow-wrap:anywhere}.danger{background:#ff846d;color:#181111}.tag{letter-spacing:.14em;color:#d9f05b;font-weight:700}#state{border:1px solid #75928b;padding:18px;border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere}small{color:#b8cec6}</style><main><p class="tag">UNVOX / LIFELINE LAN</p><h1>Help, even offline.</h1><div id="content"></div><p id="state" role="status" aria-live="polite" aria-atomic="true">Connecting locally…</p><p><small>This is a local network prototype. Keep this page open. No internet, SIM, cloud or push service is used. No location or personal data is transmitted. Local HTTP is not encrypted; use a trusted private network. In immediate danger try calling 112 if a phone network is available.</small></p></main><script>__SCRIPT__</script></html>'''

REQUESTER='''const invite=__INVITE__;const csrf=__CSRF__;const out=document.getElementById('state'),c=document.getElementById('content');c.innerHTML='<p>Share this private session link with a helper on the same Wi-Fi or hotspot:</p><p><a id="join" target="_blank" rel="noopener"></a></p><button id="copy">Select link</button><button id="send" class="danger">Broadcast local SOS</button><button id="cancel">Cancel current alert</button><label style="display:block;margin:8px 0"><input type="checkbox" id="speak-status"> Speak changes in helper status (installed English voice)</label><p>Only enrolled, open helper pages can receive this alert. Nothing goes to emergency services.</p>';const a=document.getElementById('join');a.href=invite;a.textContent=invite;document.getElementById('copy').onclick=()=>{const s=getSelection(),r=document.createRange();r.selectNodeContents(a);s.removeAllRanges();s.addRange(r)};function announceStatus(text){if(out.textContent===text)return;out.textContent=text;if(!document.getElementById('speak-status').checked)return;const synth=window.speechSynthesis;const voice=synth?.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith('en'));if(!voice)return;const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.lang=voice.lang;synth.speak(u);}async function post(action){const r=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Lifeline-Token':csrf},body:'{}'});if(!r.ok)throw Error('Local request rejected');return r.json()}async function poll(){try{const r=await fetch('/api/status',{cache:'no-store',headers:{'X-Lifeline-Token':csrf}});if(!r.ok)throw Error();const s=await r.json();const nextStatus='Helper browsers active: '+s.helpers+'\\n'+(s.active?'SOS ACTIVE · '+s.acknowledged+' acknowledgement(s)':'No active SOS')+'\\nAcknowledgement means a helper clicked Respond, not that rescue is guaranteed.';announceStatus(nextStatus);}catch{announceStatus('Local host unavailable. No delivery confirmed.')}}document.getElementById('send').onclick=async()=>{if(!confirm('Send a generic SOS to joined local helper browsers?'))return;try{await post('send');await poll()}catch{out.textContent='SOS not confirmed by local host.'}};document.getElementById('cancel').onclick=async()=>{try{await post('cancel');await poll()}catch{out.textContent='Cancellation not confirmed.'}};poll();setInterval(poll,1000);'''
HELPER='''const id=__ID__,base=__BASE__,out=document.getElementById('state'),c=document.getElementById('content');c.innerHTML='<p>You joined as a nearby helper. Keep this tab open. Respond only if safe. No personal information is shown.</p><button id="ack" disabled class="danger">Acknowledge / I can respond</button>';const b=document.getElementById('ack');let current=null;async function poll(){try{const r=await fetch(base+'/poll?id='+encodeURIComponent(id),{cache:'no-store'});if(!r.ok)throw Error();const s=await r.json();current=s.alert;b.disabled=!s.active||s.ack;const nextStatus=s.active?(s.ack?'SOS acknowledged. Coordinate with the requester in person if safe.':'URGENT: A participant on this local network requests help. Acknowledge only if you can respond safely.'):'Connected locally. No active SOS.';if(out.textContent!==nextStatus)out.textContent=nextStatus;document.title=s.active?'SOS · UNVOX':'UNVOX LIFELINE LAN';}catch{current=null;b.disabled=true;if(out.textContent!=='Local host unavailable. Reconnect to the same Wi-Fi or hotspot.')out.textContent='Local host unavailable. Reconnect to the same Wi-Fi or hotspot.'}}b.onclick=async()=>{if(!current)return;try{const r=await fetch(base+'/ack',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,alert:current})});if(!r.ok)throw Error();await poll()}catch{out.textContent='Acknowledgement not confirmed.'}};poll();setInterval(poll,1000);'''

class State:
    def __init__(self, lan, port):
        self.lan=lan; self.port=port; self.invite=secrets.token_urlsafe(24); self.csrf=secrets.token_urlsafe(24); self.lock=threading.RLock();self.helpers={};self.alert=None;self.until=0;self.acks=set()
    def prune(self):
        now=time.monotonic();self.helpers={k:v for k,v in self.helpers.items() if now-v<90}
        if self.until<=now:self.alert=None;self.acks.clear()
    def status(self):
        self.prune();return {'active':bool(self.alert),'helpers':sum(time.monotonic()-v<6 for v in self.helpers.values()),'acknowledged':len(self.acks)}

class Handler(BaseHTTPRequestHandler):
    server_version='UNVOX-LAN';sys_version=''
    def log_message(self,*_): pass # never log invitation URLs
    @property
    def st(self):return self.server.state
    def valid_host(self):return self.headers.get('Host') in {f'127.0.0.1:{self.st.port}',f'{self.st.lan}:{self.st.port}'}
    def requester(self):return self.client_address[0]=='127.0.0.1' and self.headers.get('Host')==f'127.0.0.1:{self.st.port}'
    def token(self):return self.requester() and secrets.compare_digest(self.headers.get('X-Lifeline-Token',''),self.st.csrf)
    def respond(self,code,obj,html=False,embedded=False):
        data=(obj if html else json.dumps(obj)).encode('utf-8');self.send_response(code);self.send_header('Content-Type','text/html; charset=utf-8' if html else 'application/json');self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.send_header('Referrer-Policy','no-referrer');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'".replace("frame-ancestors 'none'","frame-ancestors http://127.0.0.1:5173 http://localhost:5173") if embedded else "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");self.end_headers();self.wfile.write(data)
    def reject(self,code=403):self.respond(code,{'error':'Request rejected'})
    def do_GET(self):
        if not self.valid_host():return self.reject()
        path=urlsplit(self.path).path;st=self.st;base='/h/'+st.invite
        if path in ('/','/embed') and self.requester():
            url=f'http://{st.lan}:{st.port}'+base
            script=REQUESTER.replace('__INVITE__',json.dumps(url)).replace('__CSRF__',json.dumps(st.csrf))
            page=PAGE
            if path=='/embed':
                # Cross-origin iframes may suppress native confirm dialogs. Use an explicit checkbox instead.
                script=script.replace('<button id="send" class="danger">','<label style="display:block;margin:8px 0"><input id="approve" type="checkbox"> Send a generic SOS to joined local helpers</label><button id="send" class="danger">')
                script=script.replace("if(!confirm('Send a generic SOS to joined local helper browsers?'))return;", "if(!document.getElementById('approve').checked){out.textContent='Confirm using the checkbox before broadcasting.';return;}document.getElementById('approve').checked=false;")
                page=page.replace('<h1>Help, even offline.</h1>','<h2>Local SOS</h2>').replace('padding:24px','padding:12px')
            return self.respond(200,page.replace('__SCRIPT__',script),True,embedded=path=='/embed')
        if path=='/api/status' and self.token():
            with st.lock:return self.respond(200,st.status())
        if path==base:
            with st.lock:
                st.prune()
                if len(st.helpers)>=100:return self.reject(429)
                ident=secrets.token_urlsafe(18);st.helpers[ident]=time.monotonic()
            return self.respond(200,PAGE.replace('__SCRIPT__',HELPER.replace('__ID__',json.dumps(ident)).replace('__BASE__',json.dumps(base))),True)
        if path==base+'/poll':
            from urllib.parse import parse_qs
            ident=parse_qs(urlsplit(self.path).query).get('id',[''])[0]
            with st.lock:
                st.prune()
                if ident not in st.helpers:return self.reject()
                st.helpers[ident]=time.monotonic();return self.respond(200,{'active':bool(st.alert),'alert':st.alert,'ack':ident in st.acks})
        self.reject(404)
    def do_POST(self):
        if not self.valid_host() or self.headers.get('Origin')!=f'http://{self.headers.get("Host")}' or self.headers.get('Content-Type')!='application/json':return self.reject()
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=2048:return self.reject(400)
            body=json.loads(self.rfile.read(n));assert isinstance(body,dict)
        except Exception:return self.reject(400)
        path=urlsplit(self.path).path;st=self.st
        with st.lock:
            st.prune()
            if path in ('/api/send','/api/cancel') and self.token():
                if path.endswith('send'):
                    if not st.alert:st.alert=secrets.token_urlsafe(18);st.until=time.monotonic()+TTL;st.acks.clear()
                else:st.alert=None;st.until=0;st.acks.clear()
                return self.respond(200,st.status())
            if path=='/h/'+st.invite+'/ack':
                ident=body.get('id');alert=body.get('alert')
                if not isinstance(ident,str) or ident not in st.helpers or not st.alert or alert!=st.alert:return self.reject()
                st.acks.add(ident);st.helpers[ident]=time.monotonic();return self.respond(200,{'ack':True})
        self.reject()

def serve(lan,port=PORT):
    ip=IPv4Address(lan)
    if not any(ip in IPv4Network(x) for x in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')):raise SystemExit('Choose a private Wi-Fi/hotspot IPv4 address (10.x, 172.16-31.x, 192.168.x).')
    st=State(lan,port);servers=[]
    try:
        for addr in ('127.0.0.1',lan):
            s=ThreadingHTTPServer((addr,port),Handler);s.state=st;servers.append(s)
        for s in servers:threading.Thread(target=s.serve_forever,daemon=True).start()
        print(f'LIFELINE LAN READY: http://127.0.0.1:{port}/',flush=True)
        print(f'Helper interface: {lan}:{port} (open requester page to get private join link)',flush=True)
        print('Use only a trusted private network. Ctrl+C to stop.',flush=True)
        while True:time.sleep(1)
    except KeyboardInterrupt:pass
    finally:
        for s in servers:s.server_close()

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--lan',required=True);p.add_argument('--port',type=int,default=PORT);a=p.parse_args();serve(a.lan,a.port)

# UNVOX LIFELINE ACCESS V1
