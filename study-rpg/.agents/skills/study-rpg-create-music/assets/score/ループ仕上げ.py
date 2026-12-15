import numpy as np, soundfile as sf, subprocess, imageio_ffmpeg, pyloudnorm
from pathlib import Path
from scipy.ndimage import uniform_filter1d
from 主題 import titles
S=44100
out=Path('完成');out.mkdir(exist_ok=True)
meter=pyloudnorm.Meter(S)
for i,w in enumerate(['desk','school','town']):
 for j,v in enumerate(['field','battle','boss']):
  f='bgm-'+w+'-'+v
  a,r=sf.read(Path('新曲')/(f+'.wav'),dtype='float32')
  # 穏やかな波形の近くに小節境界をずらし、立ち上がりを残してループする
  look=a[-7100:]
  sep=np.mean(look*look,axis=1)
  dif=np.sum(np.diff(look,axis=0,prepend=look[0:1])**2,axis=1)
  score=uniform_filter1d(sep,661)*.18+uniform_filter1d(dif,176)*6+dif*12+sep*.46
  offset=650+np.argmin(score[650:-2400])
  x=np.roll(a,7100-offset,axis=0)
  for cut in [0,64,116,160]:
   y=x.copy()
   if cut:
    window=np.sin(np.linspace(0,np.pi/2,cut))**2
    y[:cut]*=window[:,None];y[-cut:]*=window[::-1,None]
   dst=out/(f+'.ogg')
   subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','f32le','-ar','44100','-ac','2','-i','pipe:0','-c:a','libvorbis','-q:a','4','-metadata','title='+titles[i][j],str(dst)],input=y.tobytes(),check=True)
   z,r=sf.read(dst)
   step=abs(z[0]-z[-1]).max()
   if step<.002:break
  assert z.shape==x.shape and np.isfinite(z).all() and r==S and abs(z).max()<.90
  print(f,cut,round(len(x)/r,2),round(meter.integrated_loudness(z),2),round(abs(z).max(),3),round(step,6),dst.stat().st_size,flush=True)

