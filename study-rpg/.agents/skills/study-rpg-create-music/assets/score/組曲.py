from 主題 import *
import 楽団 as O
import sys,math,re
N=O.midi
# 各和音は低音、支えの低音、内声4音の順。テンションは旋律の音域を避ける。
voicings="""
G6 G2 D3 B3 D4 E4 G4
D/F# F#2 A2 A3 D4 F#4 A4
Em7 E2 B2 G3 B3 D4 E4
Bm7 B1 F#2 F#3 A3 B3 D4
Cmaj7 C2 G2 E3 B3 D4 G4
G/B B1 D2 G3 B3 D4 G4
Am7 A1 E2 G3 A3 C4 E4
D7 D2 A2 F#3 C4 D4 A4
Em E2 B2 G3 B3 E4 G4
B7 B1 F#2 A3 B3 D#4 F#4
G7/D D2 G2 F3 G3 B3 D4
A7 A1 E2 G3 A3 C#4 E4
C6 C2 G2 G3 A3 C4 E4
Cm6 C2 G2 G3 A3 C4 Eb4
G/D D2 G2 B3 D4 G4 B4
D/C C2 A2 F#3 A3 D4 F#4
G7 G2 D3 B3 D4 F4 G4
F6 F2 C3 A3 C4 D4 F4
C/E E2 G2 G3 C4 E4 G4
Dm7 D2 A2 F3 A3 C4 F4
Bbmaj7 Bb1 F2 A3 Bb3 D4 F4
F/A A1 C2 F3 A3 C4 F4
Gm7 G2 D3 F3 Bb3 D4 G4
C7 C2 G2 E3 G3 Bb3 D4
C/Bb Bb1 G2 G3 C4 E4 G4
F7/C C2 F2 A3 C4 Eb4 F4
Bb6 Bb1 F2 G3 Bb3 D4 F4
Bbm6 Bb1 F2 G3 Bb3 Db4 F4
F/C C2 F2 A3 C4 F4 A4
Cm7 C2 G2 Eb3 G3 Bb3 D4
F13 F2 C3 A3 Eb4 G4 D5
F7 F2 C3 A3 C4 Eb4 F4
Ebmaj7 Eb2 Bb2 G3 Bb3 D4 F4
Ebm6 Eb2 Bb2 Gb3 Bb3 C4 Eb4
Bb/D D2 Bb2 F3 Bb3 D4 A4
C7/E E2 C3 G3 Bb3 C4 E4
F9 F2 C3 A3 Eb4 G4 C5
C9 C2 G2 E3 Bb3 D4 G4
Gm G2 D3 Bb3 D4 G4 Bb4
Eb6 Eb2 Bb2 G3 Bb3 C4 Eb4
D7b D2 A2 F#3 A3 C4 Eb4
Cm C2 G2 G3 C4 Eb4 G4
Fm F2 C3 Ab3 C4 F4 Ab4
Db Db2 Ab2 F3 Ab3 C4 Db4
Ab/C C2 Ab2 Ab3 C4 Eb4 Ab4
Eb7 Eb2 Bb2 G3 Bb3 Db4 G4
Bb7 Bb1 F2 Ab3 Bb3 D4 F4
A7b A1 E2 G3 Bb3 C#4 E4
Gm/D D2 G2 G3 Bb3 D4 G4
F7/A A1 F2 F3 A3 C4 Eb4
Dm/A A1 D2 F3 A3 D4 F4
"""
ch={i[0]:list(map(N,i[1:])) for i in (s.split() for s in voicings.strip().splitlines())}
world=int(sys.argv[1]);style=int(sys.argv[2]);field=style==0;fight=style==1;boss=style==2
O.prepare(world,style,32)
bar=O.bar;beat=bar/2
song=[s.split() for s in (desk,school,town)[world-1].strip().splitlines()]
rand=O.rng
# 中盤の戦闘の掛け合い。最後の8小節で主題に戻る。
variations={
(1,1):{8:'Em E5 B4 G4 E4 G4 B4',9:'B7 D#5 F#5 B5 F#5 D#5 B4',10:'Em7 E5:1.5 D5:0.5 B4 G4 B4 D5',11:'G7 G5:2 F5 D5 B4 G4',
16:'G6 B4 A4 G4 D5:1.5 E5:0.5 G5',17:'D/F# F#5 D5 A4 D5 F#5 A5',31:'D7 D5 D5 A4 F#4 A4 D5'},
(1,2):{0:'Gm Bb4:1.5 A4:0.5 G4 D5:2 Bb4',1:'D7 A4 D5 C5 A4 F#4 D4',2:'Eb6 G4 Bb4 Eb5 G5:1.5 F5:0.5 Eb5',3:'Gm/D D5:2 Bb4 G4 A4 Bb4',4:'Cm7 C5:1.5 Bb4:0.5 G4 Eb5:2 C5',5:'Gm Bb4 D5 G5 A5:1.5 G5:0.5 D5',6:'Ebmaj7 G5:1.5 F5:0.5 Eb5 Bb4 C5 D5',7:'D7 F#5:2 D5 A4 F#4 D4',
24:'Cm Eb5:2 D5 C5 G4 Eb4',25:'D7b F#4 A4 D5 Eb5:1.5 D5:0.5 C5',26:'Gm Bb4 G4 D5 G5:2 F5',27:'Eb6 Eb5 D5 C5 Bb4:2 G4',28:'Cm7 C5 Eb5 G5 Bb5:2 G5',29:'Gm/D D5 Bb4 D5 G5:2 Bb4',30:'Ebmaj7 G4 Bb4 Eb5 D5:2 C5',31:'D7 A4:2 D5 F#5 D5 A4'},
(2,1):{0:'F6 C5 A4:1.5 F4:0.5 - G4 A4 C5:2',1:'C/E G4 E4 G4 C5 E5:2 - C5',2:'Dm7 D5 A4 D5 F5 A5:1.5 F5:0.5 D5 C5',
8:'Bbmaj7 D5 F5 Bb5 A5 G5 F5 D5 C5',9:'C7 E5:2 D5 C5 G4 C5 E5 G5',10:'Am7 A5 E5 C5 A4 E5:1.5 C5:0.5 A4 G4',11:'D7 F#4 A4 D5 F#5 A5:2 - D5'},
(2,2):{0:'Dm7 A4 F4:2 D4 E4:1.5 F4:0.5 A4:2',1:'A7 C#5:1.5 B4:0.5 A4 E4 A4 E5 C#5 A4',2:'Bbmaj7 Bb4 F4:2 D4 F4 A4 Bb4 D5',3:'F/A C5:2 A4 F4 A4:1.5 G4:0.5 F4 C4',4:'Gm7 D4 G4:2 Bb4 D5:2 C5 Bb4',5:'Dm/A A4 D5 F5 E5 D5:2 A4 F4',6:'Ebmaj7 G4 Bb4 D5 Eb5 G5:1.5 F5:0.5 Eb5 D5',7:'A7b C#5:2 Bb4 A4 G4 E4 C#4 A3',
24:'Dm7 A4 F4:2 D4 E4 F4 A4 C5',25:'F7/C Eb5:2 C5 A4 C5:1.5 D5:0.5 Eb5 F5',26:'Bbmaj7 F5 D5:2 Bb4 A4 Bb4 D5 F5',27:'D7 F#5:2 A5 G5 F#5 D5 C5 A4',28:'Gm7 Bb4 D5 F5 G5 Bb5:2 A5 G5',29:'Dm/A F5:2 E5 D5 A4 F4 E4 D4',30:'Gm7 G4 Bb4 D5 G5 F5 D5 Bb4 G4',31:'A7 A4:2 C#5 E5 A5 E5 C#5 A4'},
(3,1):{0:'Bb6 F4:0.5 G4:0.5 A4 Bb4:1.5 D5:1.5 C5 A4 F4',1:'G7 B4 D5 F5:1.5 E5:0.5 D5 G5:2 -',2:'Cm7 Eb5 C5 G4 Bb4 D5:2 Eb5 G5',3:'F13 F5:1.5 Eb5:0.5 C5 A4 G4 A4 C5 Eb5',
16:'Bb6 - F4 A4 Bb4 D5 F5 A5 F5',17:'G7 D5:2 B4 G4 B4 D5 G5 F5'},
(3,2):{0:'Bb7 F4:1.5 Ab4:0.5 Bb4 D5 F5:2 D5 Bb4',1:'G7 B4 G4 D5:1.5 F5:0.5 D5 B4 G4 -',2:'Cm7 G4 Bb4 C5 Eb5 G5:1.5 F5:0.5 Eb5 C5',3:'F13 A4 C5 Eb5:2 D5:1.5 C5:0.5 A4 F4',
8:'Gm7 D5 Bb4 G4 A4 Bb4 D5 F5 G5',9:'D7 F#5:2 A5 F#5 D5:1.5 C5:0.5 A4 F#4',10:'Gm7 G4 D5:2 F5 G5 Bb5 A5 G5',11:'G7 F5:2 D5 B4 G4 A4 B4 D5',16:'Bb7 F4:1.5 Ab4:0.5 Bb4 D5 F5:2 A5 F5',17:'Eb7 G5 Eb5:1.5 Db5:0.5 Bb4 G4:2 Bb4 Eb5',30:'Bb6 Bb4 D5 F5 G5 Bb5:1.5 A5:0.5 G5 F5',31:'F7 Eb5 C5 A4 F4 A4 C5 Eb5 C5'}
}
for i,s in variations.get((world,style),{}).items():song[i]=s.split()
def notes(seq):
 t=0.
 for z in seq:
  u=z.split(':');d=float(u[1]) if len(u)>1 else 1
  if u[0]!='-':yield t,N(u[0]),d
  t+=d
 assert abs(t-bar)<1e-6,(seq,t,bar)
for s in song:
 for k in s[0].split(','):assert k in ch
 list(notes(s[1:]))
if '--check' in sys.argv:quit()
# フレーズごとの担当と奏法。フィールド・通常戦・ボス戦で旋律を受け渡す。
main={
(1,0):['ma','cl','pf','fl'],(1,1):['cl','xy','fl','cl'],(1,2):['tr','cl','pf','tr'],
(2,0):['fl','pf','cl','fl'],(2,1):['xy','fl','cl','tr'],(2,2):['cl','tr','fl','tr'],
(3,0):['pf','cl','pf','hm'],(3,1):['pf','hm','cl','tr'],(3,2):['tr','pf','hm','tr']
}[(world,style)]
def tone(k,b,t,n,d,v,pan=None):
 short=d<1.25
 actual={'cl':'cs','fl':'fs','tr':'ts','hn':'hs'}.get(k,k) if short else k
 lag={'cl':-.03,'fl':-.031,'tr':-.012,'hn':-.03,'sp':-.032,'hm':-.01,'pf':.003}.get(k,0)
 g={'hm':.60,'tr':.69,'cl':.87,'fl':.85,'xy':.66,'pf':1,'ma':1.06,'hn':.73}.get(k,.9)
 if k in ('tr','hm') and n>79:n-=12
 if k=='fl' and n<66:n+=12
 O.put('主旋律',actual,b,t,n,d,v*g,pan,delay=lag,art=.9 if not short else .80)
def lead(b,s):
 k=main[b//8]
 for t,n,d in notes(s):
  strong=t==0 or t==beat
  a=(1 if strong else .92 if d>=1.35 else .8 if d>=1 else .61)*(.96+(.09 if b%8==6 else .02))
  if not field and d>=2.95 and b%8 in (3,7):
   tone(k,b,t,n,1.34,.89*a)
   tone(k,b,t+1.5,n,1,.74*a)
  else:tone(k,b,t,n,d,.84*a)
  if field:
   if world==1 and b<8:
    O.put('ハープ','hp',b,t,n,d,.44*a,pan=-.15)
    if strong or b%2==0 and t==2:O.put('きらめき','gl',b,t,n+12,d,.137*a)
   elif world==2:
    if b in [0,1,4,16,17,20,30] and (strong or d>=1.5):O.put('きらめき','gl',b,t,n+12,d,.133*a)
    if k!='pf':O.put('ピアノ','pf',b,t,n,d,.42*a,pan=-.10)
    elif strong:O.put('きらめき','xy',b,t,n,d,.29*a)
   elif world==3:
    if k=='pf':O.put('木管','ma',b,t,n,d,.23*a,pan=.15)
    else:O.put('ピアノ','pp',b,t,n,d,.4*a)
   else:
    O.put('ハープ','hp',b,t,n,d,.33*a)
    if b>=16 and strong and n<=79:O.put('きらめき','gl',b,t,n+12,1.7,.113*a)
  else:
   double='ma' if world==1 else 'pf' if k!='pf' else 'cl'
   if k in ('xy','ma'):double='cl'
   if k in ('tr','hm') and boss:double='pf'
   if strong or d>=1.25 or (fight and b%2==0):
    tone(double,b,t,n,d,.43*a,pan=.17 if k!='pf' else -.22)
   if boss and (strong or (t==bar-1 and b%2==1)):
    O.put('木管','hs',b,t,n-12,min(d,1.6),.26*a,pan=.24,delay=-.017)
   if strong and b%4 in (0,2) and n<=79:O.put('きらめき','gl',b,t,n+12,1.15,.089*a)
def fx(b,t,name,amp,d=1.4,pan=.0):
 O.put('打楽器','fx',b,t,name,d,amp,pan,delay=-.008)
def rhythm(b):
 v=.83 if b//8==1 else 1.08 if b>=24 else 1
 if b%8==0 and (not field or b>0):fx(b,0,'susp_hit_softmall_p' if field else 'cymbal-crash1_pp_rr1',v*(.071 if field else .116),bar*.76,-.27)
 if field:
  if world==1:
   if b<4 or b in (8,9,14,15,31):return
   for t in [0,2,3,5]:fx(b,t,rand.choice(['shake1','shake3','shake5']),.044*v*(1 if t in (2,5) else .63),.86,.42)
   if b%2==1:fx(b,3,'wood_click_pp_2',.07,1.1,-.39)
  if world==2:
   if b in (0,1,15,31):return
   for t in (0,2,3,4,6,7):
    fx(b,t,rand.choice(['shake1','shake2','shake5']),.048*v*(1 if t%2 else .66),1,.38)
   for t in [2,6]:fx(b,t,'wood_click_pp_1' if b<16 else 'snare1_click3',.09*v,1.3,-.35)
   for t in [0,4]:fx(b,t,'snare1_nosnare_pp_1',.16*v)
   if b%4==3:fx(b,7,'snare1_ppp_1',.078)
  if world==3:
   for t in range(8):
    fx(b,t,rand.choice(['shake2','shake3','shake5']),(.074 if t in [2,6] else .038 if t%2 else .052)*v,.71,.43)
   for t in ([0,3,5] if b%2==0 else [2,4,7]):fx(b,t,'snare1_click2',.087*v,1,-.22)
   for t in [0,4]:fx(b,t,'bdrum_muted_pp_1',.22*v,1.1)
   if b%2:fx(b,6,'snare1_ppp_1',.057*v,1.3,-.26)
   if b%4==2:fx(b,7,'HighBongo1',.079*v,1.35,.23)
  return
 # 戦闘のリズム：机は6/8、学校は行進曲、まちはシンコペーション
 for t in range(bar):
  a=(.046 if t%2==0 else .076)*v
  fx(b,t,rand.choice(['shake1','shake2','shake5']),a,.95,.39)
  if boss and b//8!=1 and t%2==1:fx(b,t,'tambourine_up_3',a*.65,.92,-.29)
 kicks={1:[0,2.5,5] if b%2 else [0,4],2:[0,3,4] if b%2 else [0,4,5.5],3:[0,3,4.5] if b%2 else [0,3.5,5]}[world]
 for t in kicks:
  fx(b,t,'bdrum_muted_mf_1' if boss else 'bdrum_muted_pp_1',(.5 if t==0 else .34)*v,1.67)
  fx(b,t,'snare1_nosnare_pp_1',.127*v,.98)
 for t in ([3] if world==1 else [2,6]):
  fx(b,t,'Snare2-HitSN_v3_rr1_Sum' if boss else 'snare1_mp_1',(.208 if boss else .152)*v,1.38,-.13)
  if world==2:fx(b,t-.26,'snare1_ppp_1',.071,.43,-.18)
  if world==1:fx(b,t,'claves_pp1',.093,.95,.28)
 if world==3:
  for t in ([1,4,7] if b%2==0 else [1.5,3,5,7.5]):fx(b,t,'HighBongo1' if t in (1,5) else 'LowBongo1',.095*v,1.2,-.3)
 if b%4==3:
  for j in range(3 if b%8==3 else 5):
   t=bar-1.5+j*.5 if b%8==3 else bar-2.5+j*.5
   fx(b,t,'snare1_ppp_1' if j%2==0 else 'snare1_nosnare_mf_1',(.08+.021*j)*v,.84,-.23+.10*j)
  if boss:fx(b,bar-1,'bdrum_muted_mf_1',.341,1.5)
def accompany(b,key,t,span):
 bass,alt,*q=ch[key]
 v=(.85 if b//8==1 else 1.035 if b>=16 else .965)
 if world==3 and not boss:v*=.96
 def inside(pos):return t<=pos<t+span
 def bassnote(at,n,vol,d=1.93):
  if not inside(at):return
  O.put('低音','bs',b,at,n,d,vol*v,delay=-.014)
  O.put('低音','vc',b,at,n+12,d*.89,.51*vol*v,delay=-.009)
  if boss:O.put('低音','fg',b,at,n+12,d*.9,.285*vol*v,pan=-.18,delay=-.01)
 def pad():
  for i,side in [(1,-.36),(2,.4)]:
   n=q[i]+(12 if q[i]<56 else 0)
   O.put('伴奏','st',b,t,n,span-.64,(.167 if field else .213)*v,pan=side,delay=-.049)
 def keys(at,idx,d,amp,bank='pp'):
  if not inside(at):return
  for z,i in enumerate(idx):
   n=q[i]
   if i==3 and n>72:n-=12
   O.put('ピアノ',bank,b,at+z*.038,n,d,v*amp*(1-.032*z),pan=-.29+.052*z)
 def punct(at,idx,d,amp,bank):
  if not inside(at):return
  for i in idx:
   n=q[i]
   if bank in ('vn','sp') and n<55:n+=12
   O.put('弦',bank,b,at,n,d,amp*v,delay=-.027 if bank=='sp' else 0,pan=-.36+i*.09)
 bassnote(t,bass,.91 if field else .94,2.5 if field else 1.72)
 if span==bar:
  if world==3:
   if field:
    bassnote(beat,alt,.665,2.25)
    if b%4!=3:bassnote(7,ch[song[(b+1)%32][0].split(',')[0]][0]-1,.365,.87)
   else:
    third=next((n for n in q if (n-bass)%12 in (3,4)),q[0])
    bassnote(2,third-12 if third>=50 else third,.54,1.15)
    bassnote(4,alt,.70,1.5)
    bassnote(6,ch[song[(b+1)%32][0].split(',')[0]][0]-1,.54,1.27)
  else:
   bassnote(beat,alt,.63,1.45 if not field else 2.04)
   if not field:
    bassnote(beat-1,bass+12,.42,.7)
    if b%2==0:bassnote(bar-1,alt,.48,.76)
 if b//8==1 or (b>=24 and b%4!=3) or (boss and b%2==0):pad()
 if field:
  if world==1:
   for pos,i in [(0,0),(1,1),(2,2),(3,3),(4,2),(5,1)]:
    if inside(pos):O.put('ハープ','hp',b,pos,q[i],2.24,v*(.367 if pos in (0,3) else .273))
   keys(t,[0,1],2.4,.25)
   if b%4 in [0,1]:punct(1.5,[1,2],.8,.223,'vn')
   punct(4.5,[1,3],1,.26,'vn')
  if world==2:
   keys(t,[0,1],2.1,.33)
   if span==bar:keys(4,[1,2],1.6,.286)
   for pos in ((2,5,6) if b%2 else (2,3.5,6)):
    punct(pos,[1,2] if pos in (2,6) else [3],1,.22,'vn')
   if b%4==0:punct(0,[0],1.41,.21,'fg')
  if world==3:
   for pos in ([0,3,6] if b%2==0 else [1,4,7]):
    keys(pos,[0,1,3] if pos!=6 else [1,2],1.37,.278)
   if b%2==1:punct(2,[1,2],1,.127,'vn')
   if b>=16:
    for pos in [2.5,5]:punct(pos,[0],1.7,.218,'vc')
 else:
  if world==1:
   for pos in [0,1,2,3,4,5]:
    punct(pos,[(0,1,2,1,3,2)[pos]],.82,.237 if boss else .271,'sp' if boss else 'vn')
   keys(t,[0,1],1.7,.32)
   keys(beat,[1,3],1.3,.27,'pf')
   if boss:punct(3,[0,2],1.05,.206,'hs')
  if world==2:
   for pos in (0,1,2.5,3,4,5,6,7):
    punct(pos,[1 if pos in (0,4,6) else 2],.83,.228,'sp')
   for pos in [0,3,6]:keys(pos,[0,1,3],1.32,.231,'pf')
   if boss:
    for pos in [2,6]:punct(pos,[0,1],1.35,.219,'hs')
  if world==3:
   for pos in ([0,3,5,7] if b%2 else [0,1.5,4,6.5]):
    keys(pos,[0,1,3] if pos in (0,4,5) else [1,2],1.1,.305,'pp')
   for pos in ([1,3,6] if b%2 else [2.5,5,7]):
    punct(pos,[0,2],1,.201,'hs' if boss else 'sp')
   if boss and b%4!=3:punct(4,[1,3],1.2,.113,'ts')
  if b%4==3:punct(bar-1,[1,2],.81,.192,'vn')
 # つなぎの走句
 if b%4==3 and t+span==bar:
  ns=[q[0],q[1],q[2],q[3]]
  if b%8==7:ns=[bass+12,alt+12]+ns
  for i,n in enumerate(ns):
   at=bar-.5*(len(ns)-i)
   O.put('ハープ','hp' if field else 'pf',b,at,n,1.43,.21+i*.018,pan=.40)
   if not field and i>=2:O.put('ハープ','ma',b,at,n+12,.91,.131)
 if b%8==0:
  for i,n in enumerate([bass+12]+q):
   O.put('ハープ','hp',b,t+i*.131,n,2.31,.253*v)
 # 歌の切れ目に短い合いの手を置く
 if span==bar and b%4 in (1,3) and b%8!=7:
  pitches=[q[3],q[2],q[1]] if b%4==1 else [q[1],q[2],q[3]]
  for i,n in enumerate(pitches):
   if world==3 and field:
    O.put('木管','pf' if main[b//8]!='pf' else 'cs',b,bar-3+i,n+12 if n<66 else n,1,.246,pan=.30)
   elif field:
    O.put('木管','ma' if world==2 else 'pf',b,bar-2+i*.64,n+12,.78,.27,pan=-.20)
   else:
    O.put('木管','sp' if boss else 'cs',b,bar-3+i,n+12 if n<63 else n,.84,.21,pan=.36)
for b,s in enumerate(song):
 lead(b,s[1:])
 keys=s[0].split(',')
 for j,key in enumerate(keys):accompany(b,key,j*bar/len(keys),bar/len(keys))
 rhythm(b)
name='bgm-'+['desk','school','town'][world-1]+'-'+['field','battle','boss'][style]
O.master(name,titles[world-1][style])

