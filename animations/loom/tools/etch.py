from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageFilter
import sys,random,math,numpy as np
p=Path(__file__).resolve().parent;random.seed(124);rng=np.random.default_rng(55);font=lambda n:ImageFont.truetype(sys.argv[1],n)
def finish(i,n,amp=4):
 a=np.array(i).astype(np.float32);h,w=a.shape[:2];a+=rng.normal(0,amp,(h,w,1));a+=rng.normal(0,amp*.38,(h,1,1));Image.fromarray(a.clip(0,255).astype('uint8')).save(p/(n+'.jpg'),quality=94,subsampling=0)
def traceboard(w,h,density,bg):
 im=Image.new('RGB',(w,h),bg);d=ImageDraw.Draw(im)
 for j in range(density):
  x=random.randrange(-140,w+60);y=random.randrange(-80,h+40);u=random.choice([-1,1]);v=random.choice([-1,1]);q=random.randint(32,240);s=random.randint(20,100);m=random.randint(12,180);step=random.choice([6,9,11]);col=random.choice(['#274556','#314254','#253b42','#253743','#25333b','#15202b','#796043','#474234']);
  for k in range(random.randint(2,12)):
   b=y+step*k*v;pts=[(x,b),(x+q*u,b),(x+(q+s)*u,b+s*v),(x+(q+s+m)*u,b+s*v)]
   if j%2:pts=[(int(a*h/w),int(z*w/h))for z,a in pts]
   d.line(pts,fill=col,width=random.choice([1,2,2,3]));xx,yy=pts[-1];d.ellipse((xx-3,yy-3,xx+3,yy+3),fill=col);d.point((xx,yy),fill='#06101d')
 return im
im=traceboard(3198,1758,380,'#142531');d=ImageDraw.Draw(im)
for i in range(6):d.rectangle((18+6*i,18+6*i,3179-6*i,1739-6*i),outline=['#5d523d','#253847','#526572'][i%3],width=2)
for x in range(129,3090,30):
 for y in [70,1688]:d.rectangle((x-7,y-11,x+7,y+11),fill='#bd935b',outline='#ecd2a2',width=2)
for y in range(126,1648,30):
 for x in [72,3126]:d.rectangle((x-11,y-7,x+11,y+7),fill='#bd935b',outline='#ecd2a2',width=2)
for x,y,w,h in [(112,1180,720,380),(113,120,718,308),(1100,130,1710,164),(1110,1460,1666,152)]:
 d.rounded_rectangle((x,y,x+w,y+h),12,fill='#11232e',outline='#6d7579',width=2)
 for b in range(x+18,x+w-30,23):
  for c in range(y+18,y+h-24,21):d.rectangle((b,c,b+14,c+12),fill=random.choice(['#233f49','#223946','#415364','#344558','#142733']))
d.rounded_rectangle((127,1184,825,1553),18,fill='#142330',outline='#8f805e',width=3);d.text((171,1218),'KPU',font=font(143),fill='#d3d9cd');d.text((180,1400),'DMM   /   02 × 02',font=font(48),fill='#cea973');d.text((180,1482),'DOMAIN FLOW     +     SIMULATION',font=font(27),fill='#98adaf')
for q in range(55):
 x=558+4*q;d.line((x,1262,x,1366),fill='#829696',width=random.randint(0,3))
for x in [1430,2680]:
 for y in [403,1335]:
  for u,v in [(1,0),(0,1)]:d.line((x-20*u,y-20*v,x+20*u,y+20*v),fill='#ffd89c',width=3)
finish(im,'interposer',4)
for fn,w,h,nx,ny in [('array',1536,1536,64,64),('sram',768,512,16,8)]:
 im=Image.new('RGB',(w,h),'#081826');d=ImageDraw.Draw(im);dx=w//nx;dy=h//ny
 for x in range(nx):
  for y in range(ny):
   a=x*dx;b=y*dy;ix=a+dx;iy=b+dy;d.rectangle((a+1,b+1,ix-2,iy-2),fill=random.choice(['#224863','#2d5b70','#275267','#234158'] if fn=='array' else ['#684831','#714e34','#644732','#473e36']),outline='#638c94'if fn=='array' else '#b58b54',width=1)
   if fn=='array':
    d.rectangle((a+5,b+5,a+16,b+16),fill='#347482');d.line((a+4,b+6,a+17,b+6,a+17,b+14),fill='#8fcdd2',width=2);d.rectangle((a+16,b+16,a+20,b+20),fill='#c7a060')
   else:
    for t in range(5,dy-4,4):d.line((a+4,b+t,ix-6,b+t),fill='#d09c65',width=1)
    d.rectangle((a+dx//2-3,b+4,a+dx//2+3,iy-5),fill='#332e2a')
 for a in range(0,w,8*dx):d.line((a,0,a,h),fill='#081522',width=4)
 for b in range(0,h,8*dy):d.line((0,b,w,b),fill='#081522',width=4)
 finish(im,fn,3)
finish(traceboard(2048,2048,275,'#0c1a20'),'board',4)
print('Seeded interposer, board, 64 by 64 grid, SRAM')
