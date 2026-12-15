# えんぴつくんとけしごむちゃん：音源演奏用。VSCO 2 CE (CC0) を使用。
from pathlib import Path
import re, math, random, subprocess
from functools import lru_cache
import numpy as np
import scipy.signal as sig
from scipy.ndimage import maximum_filter1d, uniform_filter1d
import soundfile as sf, pyloudnorm as pyln, imageio_ffmpeg
S=44100
rng=random.Random(8217)
noise=np.random.default_rng(105)
def midi(n):
 if type(n)!=str:return n
 return (1+int(n[-1]))*12+'C D EF G A B'.index(n[0])+n.count('#')-n.count('b')
def filt(x,cut,kind='low',order=2):
 return sig.sosfilt(sig.butter(order,cut,btype=kind,fs=S,output='sos'),x,axis=0).astype('f')
def db(x):return 10**(x/20)
def log(x):return 20*np.log10(np.maximum(1e-8,x))
def rms(x):return np.mean(x*x)**.5
def secs(samples):return int(round(samples*S))
def time(b,t):
 n=b*bar+t
 return math.floor(n/total)*L/S+np.interp(n%total,timeline,times)
def prepare(world,style,bars):
 global bar,total,times,timeline,L,tracks,rng,noise
 rng=random.Random(8217+world*10+style)
 noise=np.random.default_rng(744+world*10+style)
 bar=6 if world==1 else 8
 tempo={1:[77,108,116],2:[109,144,157],3:[108,139,154]}[world][style]
 unit=(20 if bar==6 else 30)/tempo
 groove=([1.018,1,.982,1.018,1.001,.981] if world==1 else
    ([1.0,.992,1.014,.994,1.018,.982,1.008,.992] if world==2 else
     ([1.15,.85,1.14,.86,1.15,.85,1.18,.82] if style!=1 else [1.026,.974]*4)))
 pulses=[]
 for b in range(bars):
  rel=[1,.997,1.006,1.012,.996,1,1.012,1.034][b%8]
  rel*=1.035 if b==bars-1 else 1.017 if 8<=b<16 else .983 if 16<=b<24 else 1
  pulses.extend([unit*rel*g for g in groove])
 total=bar*bars;timeline=np.arange(total+1);times=np.cumsum([0]+pulses);L=round(times[-1]*S)
 tracks={k:np.zeros((L,2),dtype=np.float32) for k in ('主旋律','木管','ピアノ','低音','弦','ハープ','打楽器','きらめき','伴奏')}
# 主音の実測補正。ライブラリは中央のドが C3、ハープだけ C4。
banks={};fx={}
for f in sorted(Path('wav').glob('*.wav')):
 k=f.name[:2]
 if k=='fx': fx[f.stem[3:]]=f;continue
 name=re.search(r'_([A-G]#?\d)(?:_|\.)',f.name)[1]
 n=midi(name)+(0 if k=='hp' else 12)
 if k=='bs' and n in (43,45,40):continue
 if k in ("vn","sp") and n==57:continue
 banks.setdefault(k,{})[n]=f
@lru_cache(None)
def load(k,src):
 f=fx[src] if k=='fx' else banks[k][src]
 a,r=sf.read(f,dtype='float32',always_2d=True,frames=S*4)
 if r!=S:
  d=math.gcd(S,r);a=sig.resample_poly(a,S//d,r//d,axis=0)
 if a.shape[1]==1:a=np.repeat(a,2,axis=1)
 cut={'bs':36,'vc':53,'pf':47,'pp':52,'vn':135,'st':155,'fl':240,'fs':240,'cl':145,'cs':156,'gl':560,'ma':114,'hp':90}.get(k,160)
 if k in ('tr','ts','hm','hn','hs','fg','sp'):cut=95 if k in ('hs','hn','fg') else 155
 if k=='fx' and ('bdrum' in src or 'nosnare' in src):cut=42
 if k=='fx' and ('shake' in src or 'maraca' in src or 'tamb' in src):cut=3900
 a=filt(a,cut,'high');a=filt(a,{'bs':1400,'gl':6500,'cl':7500,'cs':6900,'st':6800,'vc':4900,'ma':5900,'pp':7600,'tr':6400,'ts':5500,'hm':3900,'xy':5600,'sp':6900,'hn':5700}.get(k,13900))
 env=np.sqrt(np.mean(a[:len(a)//132*132].reshape(-1,264)**2,axis=1))
 first=np.argmax(env>max(env)*(.29 if k in ('st','cl','fl') else .115))*132
 pre=min(first,secs({'st':.27,'cl':.076,'fl':.09,'cs':.045,'fs':.04}.get(k,.016)))
 a=a[first-pre:]
 # 短い窓の平均二乗を基準に強弱をそろえる
 width=min(len(a)//2,secs(.115 if k!='fx' else .056))
 ref=np.sqrt(uniform_filter1d((a*a).mean(axis=1),width,mode='constant').max())
 a/=max(.0000001,ref)
 side=(a[:,0]-a[:,1])*.5*dict(pf=.61,pp=.64,fl=.5,fs=.46,st=.85,bs=.21,vc=.5,gl=.52,hp=.8,ma=.45).get(k,.65)
 mid=a.mean(axis=1)
 a=np.stack((mid+side,mid-side),1)
 # 音程は基音または倍音から検出
 det=0.
 if k!='fx':
  n0=440*2**((src-69)/12)
  section=mid[pre+secs(.023):pre+secs(.41 if k in ('cs','fs','vn','vc') else .82)]
  z=np.abs(np.fft.rfft(section*np.hanning(len(section)),S*3))
  cand=[]
  for h in (1,2,3):
   val=n0*h*3; m=max(1,int(val*.97)); end=int(val*1.03)+2
   peak=m+z[m:end].argmax()
   cand.append((z[peak]/(h**1.4),12*np.log2(peak/val)))
  det=np.clip(max(cand)[1],-.4,.4)*(.64 if k in ('fl','st','vn','cs','fs','cl','vc') else .91)
 return a,pre,det
def put(stem,k,b,t,n,d,v,pan=None,delay=0,art=1):
 n=midi(n) if k!='fx' else n
 src=min(banks[k],key=lambda x:abs(x-n)) if k!='fx' else n
 a,pre,det=load(k,src)
 human=rng.uniform(-.0055,.0055)
 rate=2**(((n-src if k!='fx' else 0)-det+rng.gauss(0,.016 if k!='fx' else .47))/12)
 st=secs(time(b,t)+delay+human)-round(pre/rate)
 hold=(time(b,t+d)-time(b,t))*art
 rel={'pp':.3,'pf':.265,'hp':.44,'vc':.14,'vn':.10,'cl':.075,'cs':.062,'fl':.105,'fs':.068,'st':.32,'gl':.57,'ma':.21,'bs':.125,'fx':.1,'tr':.093,'ts':.065,'hm':.1,'hn':.13,'hs':.08,'fg':.095,'sp':.078,'xy':.19}[k]
 N=min(int((len(a)-1)/rate),int(pre/rate)+secs(hold+rel))
 ip=np.arange(N)*rate;ix=ip.astype('i');frac=(ip-ix).astype('f')[:,None]
 y=a[ix]*(1-frac)+a[ix+1]*frac
 att=min(N//3,secs(.0025 if k not in ('cl','fl','st','hm','tr','hn') else (.16 if k=='st' else .021)))
 y[:att]*=np.linspace(0,1,att,dtype='f')[:,None]
 tt=(np.arange(N,dtype='f')-pre/rate)/S
 if k in ('fl','cl','st','hm','tr','hn'):
  env=(.87+.16*np.sin(np.pi*np.clip(tt/max(.06,hold),0,1)))
  if k=='st':env*=np.interp(tt,[-.3,0,.4,1,3],[0,.14,.72,1,.81])
  y*=env[:,None]
 if k=='gl':y*=np.exp(-np.maximum(tt,0)*1.36)[:,None]
 tail=min(N//2,secs(rel));y[-tail:]*=np.cos(np.linspace(0,np.pi/2,tail,dtype='f')[:,None])**2
 if pan is None:pan={'pp':-.22,'pf':-.10,'hp':.36,'gl':.22,'cl':-.15,'cs':-.15,'fl':.16,'fs':.16,'bs':.02,'vc':.17,'vn':-.32,'ma':.28,'st':-.35,'hm':.15,'tr':-.14,'ts':-.18,'hn':.21,'hs':.21,'fg':.1,'xy':-.25,'sp':-.25}.get(k,0)
 pan+=rng.uniform(-.036,.036)
 y*=np.array([math.sqrt(1-pan),math.sqrt(1+pan)],dtype='f')*v*rng.uniform(.943,1.058)
 st%=L;end=min(st+N,L);arr=tracks[stem];arr[st:end]+=y[:end-st]
 if end<st+N:arr[:st+N-end]+=y[end-st:]
# 小さな木のホールを想定した初期反射と拡散残響。周回をまたぐ成分も保持する
def loopEQ(x,cut,kind='high',order=2):
 pad=secs(.13);return filt(np.vstack((x[-pad:],x)),cut,kind,order)[pad:]
def reverb(send):
 irlen=secs(2.1);tt=np.arange(irlen)/S
 ret=np.zeros_like(send)
 for j in [0,1]:
  a=noise.normal(size=irlen)
  late=(filt(a,4900)*np.exp(-5.9*tt)+filt(a,2300)*np.exp(-4.15*tt)+.35*filt(a,11000)*np.exp(-9.4*tt))
  late*=np.clip((tt-.023)*64,0,1)
  late/=np.linalg.norm(late)
  for ms,level in [(17,.20),(23,.32),(35,.28),(43,.17),(49,.17),(62,.1)]:
   late[secs(.001*ms+rng.uniform(-.004,.004))]+=level*rng.choice([-1,1])
  ir=filt(late,204,'high')
  tail=sig.oaconvolve(.73*send[:,j]+.27*send[:,1-j],ir)
  ret[:,j]=tail[:L];ret[:len(tail)-L,j]+=tail[L:]
 return ret
def master(name,title):
 mix=np.zeros((L,2),'f');send=mix.copy()
 gains={'主旋律':(.7,.20),'木管':(.4,.27),'低音':(-2.3,.08),'ピアノ':(-1,.23),'ハープ':(-.85,.32),'打楽器':(.4,.13),'弦':(.6,.20),'きらめき':(-.8,.36),'伴奏':(-.9,.4)}
 meter=pyln.Meter(S)
 for k,x in tracks.items():
  gain,rev=gains[k];x*=db(gain)
 
  mix+=x;send+=rev*x
 mix+=reverb(send)
 mix=loopEQ(mix,34)
 mix-=.115*loopEQ(loopEQ(mix,245),460,'low')
 mix+=.082*loopEQ(mix,7700)
 # ゆるやかなバスコンプレッション
 def circular(x,fn,pad):return fn(np.r_[x[-pad:],x,x[:pad]])[pad:-pad]
 env=circular(np.mean(mix**2,axis=1),lambda a:uniform_filter1d(a,secs(.085)),S)
 reduct=np.maximum(log(np.sqrt(np.clip(env,1e-8,None)))-log(rms(mix))+.6,0)*.39
 reduct=circular(reduct,lambda a:uniform_filter1d(a,secs(.105)),S)
 mix*=db(-reduct[:,None])
 # 冒頭と終端の傾きをそろえ、最後のリフレインへ向けて緩やかに広げる
 from scipy.interpolate import CubicSpline
 phrase=CubicSpline(times[::bar][[0,3,5,7,10,12,15,18,21,23,25,28,30,32]], [0,.3,-.3,-.96,-1.1,-.7,-.3,.25,.63,-.14,.8,1.12,.12,0],bc_type='periodic')
 mix*=db(phrase(np.arange(L)/S))[:,None]
 mix*=db(-18.1-meter.integrated_loudness(mix))
 # ピークをなだらかに抑える
 p=np.max(np.abs(mix),axis=1)
 hold=circular(p,lambda x:maximum_filter1d(x,secs(.034)),S)
 gain=circular(np.minimum(1,.794/(hold+1e-6)),lambda x:uniform_filter1d(x,secs(.024)),S)
 mix*=gain[:,None]
 
 
 out=Path('新曲');out.mkdir(exist_ok=True)
 assert np.isfinite(mix).all() and np.max(abs(mix))<1
 stem=out/name
 sf.write(str(stem)+'.wav',mix,S,subtype='PCM_24')
 ff=imageio_ffmpeg.get_ffmpeg_exe()
 subprocess.run([ff,'-loglevel','error','-y','-i',str(stem)+'.wav','-c:a','libvorbis','-q:a','4','-metadata','title='+title,str(stem)+'.ogg'],check=True)
 y,r=sf.read(str(stem)+'.ogg')
 assert r==S and len(y)==L
 print(name, title, '秒',round(L/S,2), 'LUFS', round(meter.integrated_loudness(y),2),'ピーク',round(log(np.abs(y).max()),2),'ループ境界',np.round(y[0]-y[-1],5),flush=True)

