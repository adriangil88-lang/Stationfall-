import re,sys,hashlib,json
def clauses(path):
    L=open(path,encoding='utf8',errors='ignore').read().split('\n')
    out=[];cur=None
    for ln in L:
        m=re.match(r'^\s*(\d+(?:\.\d+)*)\.?\s{1,}(\S.*)$',ln)
        if m and re.match(r'^\d+(\.\d+)+$',m.group(1)) :
            if cur:out.append(cur)
            cur={'id':m.group(1),'text':m.group(2)}
        elif m and re.match(r'^\d+$',m.group(1)) and ln.strip().split()[1:] and ln[0]!=' ' and m.group(2).isupper():
            if cur:out.append(cur)
            cur={'id':m.group(1),'text':m.group(2)}
        elif cur and ln.strip() and not re.match(r'^\s*\d+\s*$',ln):
            cur['text']+=' '+ln.strip()
    if cur:out.append(cur)
    for c in out:
        c['text']=re.sub(r'\s+',' ',c['text']).strip()
        c['sent']=len([s for s in re.split(r'(?<=[.!?])\s+(?=[A-Z“"(])',c['text']) if len(s)>3])
        c['sha']=hashlib.sha1(re.sub(r'[^a-z0-9]','',c['text'].lower()).encode()).hexdigest()[:12]
    return out
if __name__=='__main__':
    c=clauses(sys.argv[1]);json.dump(c,open(sys.argv[2],'w'),ensure_ascii=False,indent=0)
    print(len(c),'cláusulas',sum(x['sent'] for x in c),'frases')
