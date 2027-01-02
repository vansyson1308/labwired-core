"""Python 3.10+ standard library. Read-only, offline evidence audit, not an MCP runner."""
import argparse, hashlib, json, pathlib, sys
P=pathlib.Path
def check(ok, msg):
    if not ok: raise ValueError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def load(p): return json.loads(p.read_bytes())
def audit(a):
    d=a.folder
    r=load(d/'report.json')
    check(r['status']=='passed','report not passed')
    for role,expected in [('cad3d',a.cad),('labwired',a.lab)]:
        pair=r['pair'][role]
        print(role,pair['sha'])
        check(pair['unchanged'] is True,'modified tree: '+role)
        if expected: check(pair['sha']==expected,'wrong SHA: '+role)
    check(r['project']['before']==r['project']['after'],'project changed')
    expected={}
    cases={'len':[0,1,2,3,4,5,6,7,8,9,0],'xuong':[0,9,8,7,6,5,4,3,2,1,0],'hai-so-8':[1,8,8,1]}
    bars=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg']
    check(len(r['traces'])==3,'trace count')
    for t in r['traces']:
        name=t['name']
        check(name in cases,'unknown case')
        b=(d/('segment-'+name+'.json')).read_bytes()
        x=json.loads(b)
        check(sha(b)==t['traceSha256'],'trace checksum')
        check(x['source']=='labwired-wasm' and x['schema']=='hsa.segment-trace' and x['version']==1,'source/schema')
        check(x['board']=='arduino-nano' and x['timebase']=='sample-index','board/timebase')
        check(x['pins']==['PD2','PD3','PD4','PD5','PD6','PD7','PB0'] and x['order']=='abcdefg' and x['activeHigh'] is True,'pin order')
        for key in ['elfSha256','engineSha256','boardSha256','digits','masks']:
            check(x[key]==t[key],'mismatch: '+key)
        check(x['engineSha256']==r['pair']['labwired']['engine']['sha256'],'WASM identity')
        if a.elf: check(x['elfSha256']==sha(a.elf.read_bytes()),'firmware identity')
        check(x['digits']==cases[name] and len(x['masks'])==len(cases[name]),'input sequence')
        for i,num in enumerate(cases[name]):
            m=sum(1<<'abcdefg'.index(c) for c in bars[num])
            check(type(x['masks'][i]) is int and x['masks'][i]==m,'mask '+str((name,i+1)))
            expected[name,i+1]=m
    check(len(expected)==26,'missing runs')
    count=0
    for field in ['reads','pageReads']:
        left=dict(expected)
        for f in r[field]:
            key=f['run'],f['sample']
            check(key in left,'duplicate or unknown '+str(key))
            m=left.pop(key)
            check(f['expected']==f['seen']==m,field+' '+str(key))
            if field=='reads': check(f['stateOnly']==m,'state mismatch')
            name=f['picture']
            check(P(name).name==name and name.endswith('.png'),'bad image name')
            p=d/name
            if p.exists() or a.full:
                check(sha(p.read_bytes())==f['sha256'],'image checksum '+name)
                count+=1
        check(not left,'missing observations')
    check(r['forged']['labwired']['firstMismatch']==7 and r['forged']['labwired']['ok'] is False,'forgery test')
    print('OK: 26 masks, 52 report observations, %d/52 PNG checksums.'%count)
    print('This checks stored evidence only. Pixel recognition and live firmware require the original test runner.')
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder',type=P)
    p.add_argument('--elf',type=P)
    p.add_argument('--cad')
    p.add_argument('--lab')
    p.add_argument('--full',action='store_true',help='require all 52 PNG files from a fresh run')
    try: audit(p.parse_args())
    except (ValueError,KeyError,IndexError,TypeError,OSError) as e:sys.exit('FAIL: '+str(e))
