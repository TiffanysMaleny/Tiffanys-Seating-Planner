import pdfplumber, json, sys, re
pdf=pdfplumber.open(sys.argv[1]); L=json.load(open(sys.argv[2]))
def words(p): return p.extract_words(keep_blank_chars=True, x_tolerance=2)
for lay in L:
    p=pdf.pages[lay['page']-1]; W=words(p); txt=' '.join(w['text'] for w in W)
    M=[]
    def add(t,x,y,kind='room',anchor='middle'): M.append({'t':t,'x':round(x,1),'y':round(y,1),'k':kind,'a':anchor})
    def find(pat):
        return [w for w in W if re.search(pat,w['text'])]
    # dance floor = pale yellow room rectangle
    for r in p.rects:
        c=r.get('non_stroking_color')
        if r.get('fill') and isinstance(c,(list,tuple)) and tuple(round(v,2) for v in c)==(1.0,0.95,0.8) and r['width']>100:
            add('DANCE FLOOR', r['x0']+r['width']/2, r['top']+168, 'feature')
            add('CAKE TABLE', 172, 48, 'feature')
    for w in find(r'^Entrance$'): add('ENTRANCE', w['x0']+20, w['top']-8, 'door')
    for w in find(r'^Sash'): add('SASH WINDOWS', w['x0']+20, w['top']+18, 'feature')
    for w in find(r'Toilets|^s$'):
        pass
    if 'Toilets' in txt or re.search(r'T\s*o\s*i\s*l\s*e\s*t\s*s', txt) or 'lio' in txt: add('TOILETS', 52, 312, 'door', 'start')
    if 'Kitchen' in txt or 'iK' in txt: add('KITCHEN', 52, 152, 'door', 'start')
    # fireplace icon on right wall
    for im in p.images:
        if im['x0']>640 and im['width']<100 and im['top']<200: add('FIREPLACE', im['x0']-4, im['top']+(im['bottom']-im['top'])/2+2, 'feature', 'end'); break
    # main room / back deck divider and its door openings
    segs=sorted([(l['x0'],l['x1']) for l in p.lines if 262<l['top']<278 and l['x1']-l['x0']>20])
    if len(segs)>=3:
        add('MAIN ROOM', 714, 259, 'zone', 'end'); add('BACK DECK', 714, 287, 'zone', 'end')
        for (a,b),(c,d) in zip(segs,segs[1:]):
            if c-b>25: add('DOORS', (b+c)/2, 273, 'door')
    for w in find(r'Fairy Lights'): add('UNDER FAIRY LIGHTS', 590, 522, 'zone')
    # custom dining room
    if lay['page'] in (59,60):
        add('GAZEBO', 403, 104, 'feature')
        add('BAR & BATHROOMS', 355, 50, 'door', 'end')
        add('GAZEBO AREA', 382, 175, 'door', 'start')
        add('GARDEN PARTY AREA \u2192', 714, 128, 'door', 'end')
    lay['markers']=M
json.dump(L,open(sys.argv[2],'w'),indent=0)
for l in L[:3]+L[-2:]: print(l['id'],[m['t'] for m in l['markers']])
print(sum(1 for l in L if not any(m['t']=='FIREPLACE' for m in l['markers'])),'without fireplace')
