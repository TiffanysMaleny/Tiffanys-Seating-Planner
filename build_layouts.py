import json, re, cv2, numpy as np, os, sys
raw=json.load(open('raw.json'))
OUT=sys.argv[1]; os.makedirs(OUT+'/plans',exist_ok=True)
S=3.0
sections=[(5,15,'No bridal table'),(17,18,'Bridal table – middle'),(20,34,'Bridal table – sash window'),
          (36,42,'Bridal table – fireplace'),(44,55,'Bridal table – back deck'),(59,60,'Custom dining experience')]
def section(n):
    for a,b,s in sections:
        if a<=n<=b: return s
layouts=[]
for pg in raw:
    n=pg['page']; words=pg['words']
    if n==57: continue
    m=re.search(r'MAX (\d+)\s*(?:GUESTS|guests)(\s*\+\s*(?:BRIDAL|Bridal|BRIDA))?',words)
    if n==59: maxg, bridalflag = 33, False
    elif n==60: maxg, bridalflag = 30, False
    else: maxg=int(m.group(1)); bridalflag=bool(m.group(2))
    paxm=re.search(r'Max (\d+)\s*pax',words)
    tables=[]; erase=[]
    for s in pg['shapes']:
        x0,t,x1,b=s['b']; w=x1-x0; h=b-t; txt=s['text']
        erase.append((s['kind'],x0,t,x1,b))
        if min(w,h)<10: continue
        T={'x':round(x0,1),'y':round(t,1),'w':round(w,1),'h':round(h,1)}
        if s['kind']=='curve':
            T.update(type='round',seats=10)
            if 'packed' in txt: T['note']='Will need to be packed up for dancing'
        else:
            isB = s['bridal'] or ('Bridal' in txt) or (not re.search(r'per side|Chairs|outside|DOUBLE|charge|per table',txt) and n not in (36,))
            if n==36 and w<40: isB=True
            if isB:
                T.update(type='bridal',seats=int(paxm.group(1)) if paxm else {17:6,36:14,37:10,38:10,39:10,40:10,41:10,42:8,55:10}[n])
                if h>w: T['side']='right' if x0>300 else 'left'
                else: T['side']='top' if t<270 else 'bottom'
            else:
                ps=re.search(r'(\d+)\s*(?:per side|chairs per side)',txt)
                per= int(ps.group(1)) if ps else None
                if n==36: per=9
                T['type']='long'
                if h>w: T['sides']={'left':per,'right':per}
                else: T['sides']={'top':per,'bottom':per}
                if n==42:
                    out_top = t<150
                    T['sides']={'top':13 if out_top else 12,'bottom':12 if out_top else 13}
                if n==59:
                    c=int(re.search(r'(\d+) Chairs',txt).group(1))
                    T['sides']={'top':8,'bottom':8} if t<200 else {'top':8,'bottom':9}
                if 'DOUBLE' in txt or n==54: T['double']=True
                T['seats']=sum(T['sides'].values()) if None not in T['sides'].values() else None
        tables.append(T)
    if n==41:  # double-width table drawn as two rects -> merge
        longs=[t for t in tables if t['type']=='long']
        a,b=longs
        merged={'type':'long','x':a['x'],'y':a['y'],'w':a['w'],'h':round(b['y']+b['h']-a['y'],1),'sides':{'top':12,'bottom':12},'seats':24,'double':True}
        tables=[t for t in tables if t['type']!='long']+[merged]
    if n==59:
        for t in tables: t['type']='long'
    for t in tables:
        assert t.get('seats'), (n,t)
    notes=[]
    for k in ['Buffet/Grazing Table On Back Deck (if applicable)','Buffet/Grazing Table Inside (if applicable)','MAX 3 TABLES ON BACK DECK',
              'No room for buffet table set up','No table for grazing and buffet','CANNOT HAVE BUFFET/GRAZING BOARD TABLE',
              'Doors may need to be removed','Extra charge incurred for tables and linen','Max 15 pax per side for feasting',
              'There is more space in reception hall','Lounge Suite Location']:
        if k.split(' (')[0] in words: notes.append(k)
    notes=[x.replace('MAX 3 TABLES ON BACK DECK','Buffet/grazing option – max 3 tables on back deck').replace('Doors may need to be removed','Doors may need to be removed depending on size of back-deck tables (management discretion)').replace('Extra charge incurred for tables and linen','Extra charge for tables and linen with this layout').replace('Lounge Suite Location','Lounge suite location (if applicable)').replace('There is more space in reception hall','More space in reception hall for this layout') for x in notes]
    kinds=set(t['type'] for t in tables if t['type']!='bridal')
    style='Round tables' if kinds=={'round'} else 'Long tables' if kinds=={'long'} else 'Round + long tables'
    if any(t.get('double') for t in tables): style='Double-width long table' if kinds=={'long'} else style
    hasB=any(t['type']=='bridal' for t in tables)
    seatsG=sum(t['seats'] for t in tables if t['type']!='bridal'); seatsB=sum(t['seats'] for t in tables if t['type']=='bridal')
    lid='L%02d'%n
    layouts.append({'id':lid,'page':n,'section':section(n),'style':style,'maxGuests':maxg,'plusBridal':hasB,
        'bridalSeats':seatsB,'tables':[dict(t,id='t%d'%i) for i,t in enumerate(tables)],'notes':notes,
        'name':f"{section(n)} · {style} · Max {maxg}{' + bridal' if hasB else ''}"})
    # images
    img=cv2.imread('render/p-%02d.png'%n)
    thumb=cv2.resize(img,(480,360),interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{OUT}/plans/{lid}-thumb.jpg',thumb,[cv2.IMWRITE_JPEG_QUALITY,80])
    H,W=img.shape[:2]
    for kind,x0,t,x1,b in erase:
        X0,Y0,X1,Y1=[int(round(v*S)) for v in (x0,t,x1,b)]
        pad=6
        ring=np.concatenate([img[max(Y0-pad-3,0):max(Y0-pad,1),X0:X1].reshape(-1,3),img[min(Y1+pad,H-1):min(Y1+pad+3,H),X0:X1].reshape(-1,3),
                             img[Y0:Y1,max(X0-pad-3,0):max(X0-pad,1)].reshape(-1,3),img[Y0:Y1,min(X1+pad,W-1):min(X1+pad+3,W)].reshape(-1,3)])
        col=tuple(int(c) for c in np.median(ring,axis=0)) if len(ring) else (255,255,255)
        if kind=='curve':
            cv2.ellipse(img,((X0+X1)//2,(Y0+Y1)//2),((X1-X0)//2+pad,(Y1-Y0)//2+pad),0,0,360,col,-1,cv2.LINE_AA)
        else:
            cv2.rectangle(img,(X0-pad,Y0-pad),(X1+pad,Y1+pad),col,-1)
    cv2.imwrite(f'{OUT}/plans/{lid}.jpg',img,[cv2.IMWRITE_JPEG_QUALITY,82])
json.dump(layouts,open(f'{OUT}/layouts.json','w'),indent=0)
for l in layouts: print(l['id'],l['name'],'| seats',sum(t['seats'] for t in l['tables']),'tables',len(l['tables']))
