import pdfplumber, json, re, sys
pdf=pdfplumber.open(sys.argv[1])
BLUE=(0.18,0.46,0.71); BRIDAL=(0.27,0.45,0.77)
skip={1,2,3,4,16,19,35,43,56,58}
out=[]
for i,p in enumerate(pdf.pages):
    n=i+1
    if n in skip: continue
    words=p.extract_words(keep_blank_chars=False)
    shapes=[]
    for o in p.rects+p.curves:
        if not o.get('fill'): continue
        col=o.get('non_stroking_color')
        if not isinstance(col,(list,tuple)): continue
        col=tuple(round(x,2) for x in col)
        if col not in (BLUE,BRIDAL): continue
        b=(o['x0'],o['top'],o['x1'],o['bottom'])
        if any(abs(b[0]-s['b'][0])<1 and abs(b[1]-s['b'][1])<1 for s in shapes): continue
        shapes.append({'b':b,'kind':'curve' if o['object_type']=='curve' else 'rect','bridal':col==BRIDAL})
    for s in shapes:
        x0,t,x1,bt=s['b']
        txt=' '.join(w['text'] for w in words if x0-2<=(w['x0']+w['x1'])/2<=x1+2 and t-2<=(w['top']+w['bottom'])/2<=bt+2)
        s['text']=txt
    title=' '.join(w['text'] for w in words if w['top']<20 or 'MAX' in w['text'])
    out.append({'page':n,'shapes':shapes,'words':' '.join(w['text'] for w in words)})
json.dump(out,open('raw.json','w'))
for o in out:
    print('== p',o['page'], re.findall(r'MAX \d+[^a-z]*?(?:GUESTS|guests)[^|]{0,10}', o['words']))
    for s in o['shapes']:
        x0,t,x1,bt=s['b']; print('   ',s['kind'],'B' if s['bridal'] else ' ',round(x0),round(t),round(x1-x0),round(bt-t),'|',s['text'][:70])
