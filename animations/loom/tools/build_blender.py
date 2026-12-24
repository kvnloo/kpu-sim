import bpy,math,json,random,sys
from mathutils import Vector
from pathlib import Path
from collections import defaultdict
from math import pi,sin,cos
p=Path(__file__).parent.resolve(); random.seed(25); bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.unit_settings.system='METRIC';s.unit_settings.scale_length=.001;s.unit_settings.length_unit='MILLIMETERS';data=json.loads((p.parent/'src/scene.json').read_text());parts=data['parts'];mats={};groups={};acc=defaultdict(lambda: [[],[]]);objects={}
def col(n):
 if n not in groups:groups[n]=bpy.data.collections.new(n);s.collection.children.link(groups[n])
 return groups[n]
def rgb(h):return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])+(1,)
def mat(n,c,metal,rough,pic=None,emit=0):
 m=bpy.data.materials.new(n);m.use_nodes=True;m.diffuse_color=rgb(c);bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough;bs.inputs['Base Color'].default_value=rgb(c)
 if pic:
  t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(p/(pic+'.jpg')));m.node_tree.links.new(t.outputs[0],bs.inputs['Base Color'])
 if emit:bs.inputs['Emission Color'].default_value=rgb(c);bs.inputs['Emission Strength'].default_value=emit
 mats[n]=m
mat('Black ceramic','162332',.4,.26);mat('Anodized titanium','435365',.81,.31);mat('Cut nickel','8697a5',.92,.235);mat('Warm gold','d69955',.89,.21);mat('Copper','b4663a',.84,.28);mat('Polished blue silicon','123b59',.66,.17);mat('L1 cobalt','367e96',.65,.23);mat('Amber glass','fc9532',.42,.24,emit=.54);mat('Cyan glass','47dcfa',.48,.22,emit=.56);mat('Underfill','08101b',.12,.53);mat('Routing surface','ffffff',.52,.36,'interposer');mat('Logic mask','ffffff',.58,.28,'array');mat('Memory mask','ffffff',.71,.28,'sram');mat('Carrier mask','ffffff',.38,.48,'board')
M='Anodized titanium';K='Black ceramic';N='Cut nickel';G='Warm gold';C='Copper';B='Polished blue silicon';E='Cyan glass';A='Amber glass';U='Underfill';cb='00  /  Carrier';di='01  /  Simulated floorplan';de='04  /  Surface detail'
def build(n,m,g,v,f,loc=(0,0,0),bevel=0,uv=None):
 mesh=bpy.data.meshes.new(n);mesh.from_pydata(v,[],f);mesh.update();ob=bpy.data.objects.new(n,mesh);col(g).objects.link(ob);ob.location=loc;ob.data.materials.append(mats[m]);objects[n]=ob
 if uv:
  l=mesh.uv_layers.new(name='Mask');
  for i,a in enumerate(mesh.loops):l.data[i].uv=uv[a.vertex_index]
 if bevel:
  md=ob.modifiers.new('Milled edges','BEVEL');md.width=bevel;md.segments=3 if bevel>=.009 else 2;md.harden_normals=True;md.limit_method='ANGLE';ob.modifiers.new('Facet normals','WEIGHTED_NORMAL')
 return ob
def cube(w,h,t):
 a,b,c=w/2,h/2,t/2;return [(-a,-b,-c),(a,-b,-c),(a,b,-c),(-a,b,-c),(-a,-b,c),(a,-b,c),(a,b,c),(-a,b,c)],[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
def box(n,m,x,y,z,w,h,t,b,g=cb):return build(n,m,g,*cube(w,h,t),(x,y,z+t/2),min(b,t*.42,w*.4,h*.4))
def stamp(n,m,x,y,z,w,h,tile=1):
 return build(n,m,de,[(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[(0,1,2,3)],(x,y,z),uv=[(0,0),(tile,0),(tile,tile),(0,tile)])
def add(m,v,f):
 verts,faces=acc[m];u=len(verts);verts.extend(v);faces.extend([tuple(u+i for i in row) for row in f])
def chip(m,x,y,z,w,h,t,angle=0):
 v,f=cube(w,h,t);add(m,[(x+a*cos(angle)-b*sin(angle),y+a*sin(angle)+b*cos(angle),z+c+t/2)for a,b,c in v],f)
def ring(m,x,y,z,w,h,r,t):
 for e in (-1,1):chip(m,x,y+e*(h-r)/2,z,w,r,t);chip(m,x+e*(w-r)/2,y,z,r,h-r*2,t)
def tube(m,path,r,ns=6):
 v=[];f=[];a=[Vector(q)for q in path];normal=Vector((0,0,1)) if abs((a[1]-a[0]).normalized().z)<.8 else Vector((0,1,0))
 for i,q in enumerate(a):
  tangent=(a[min(i+1,len(a)-1)]-a[max(0,i-1)]).normalized();aux=tangent.cross(normal).normalized();normal=aux.cross(tangent).normalized()
  for j in range(ns):v.append(tuple(q+r*(cos(2*pi*j/ns)*normal+sin(2*pi*j/ns)*aux)))
  if i:
   for j in range(ns):u=(i-1)*ns+j;t=(i-1)*ns+(j+1)%ns;f.append((u,t,t+ns,u+ns))
 add(m,v,f)
def pin(m,x,y,z,r,h,n=14):
 v=[(x+r*cos(i*2*pi/n),y+r*sin(i*2*pi/n),z+u*h)for u in (0,1)for i in range(n)];add(m,v,[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
# Carrier, underfill and metallic edge laminations are illustrative.
box('Circuit board',U,0,0,-.95,52,52,.42,.09);stamp('Solder resist','Carrier mask',0,0,-.529,51.98,51.98,4)
for i,(w,h,z,t,m) in enumerate([(13.05,8.25,-.528,.18,K),(12.96,8.16,-.348,.025,C),(12.98,8.18,-.323,.07,M),(12.88,8.08,-.253,.045,U),(11.04,6.24,-.208,.068,G),(10.89,6.09,-.14,.14,K)]):box('Package %02d'%i,m,0,0,z,w,h,t,.035)
ring(G,0,0,-.207,12.74,7.94,.016,.003);ring(N,0,0,-.207,11.22,6.42,.027,.004)
for u in (-1,1):
 for j in range(84):
  x=(j-41.5)*.139
  if abs(j-41.5)%21>18:continue
  for y in [3.45,3.78]:
   if random.random()<.16:continue
   chip(N,x,u*y,-.206,.086,.206,.061);chip(random.choice([K,K,U,'L1 cobalt']),x,u*y,-.204,.089,.134,.072)
 for j in range(42):
  y=(j-20.5)*.144
  for x in [5.91,6.22]:
   chip(C,u*x,y,-.204,.238,.094,.049);chip(N,u*x,y,-.155,.223,.092,.025);chip(K,u*x,y,-.154,.145,.098,.051)
 for v in (-1,1):
  x=u*6.08;y=v*3.6;pin(G,x,y,-.206,.27,.022,40);pin(M,x,y,-.182,.204,.052,32);pin(U,x,y,-.129,.12,.009,6)
  for j in range(11):
   tx=u*(6.9+j*.24);ty=v*(2.9+.085*j);pin(C,tx,ty,-.526,.058,.012);pin(U,tx,ty,-.512,.028,.006)
box('die',B,0,0,0,10.66,5.86,.098,.023,di);stamp('Die mask','Routing surface',0,0,.0985,10.625,5.825)
# Every physical block center below is taken from the same run, in model mm.
for key,q in parts.items():
 kind=q['kind'];x,y,w,h=q['rect'];x+=w/2-5.33;y+=h/2-2.93
 if kind in ['cluster','die','array']:continue
 grp=di
 if kind in ['l3_tile','compute_tile']:
  cf=kind=='compute_tile';o=box(key,B if cf else K,x,y,.099,w,h,.115,.019,di);ring(G if not cf else N,x,y,.214,w-.028,h-.028,.008,.005);ring('L1 cobalt' if cf else C,x,y,.188,w+.002,h+.002,.008,.008)
  if cf:
   fx=x+.103;fy=y+.15;box('Fabric '+key,K,fx,fy,.214,.515,.433,.051,.01,di);stamp('PE '+key,'Logic mask',fx,fy,.2655,.497,.414);ring(E,fx,fy,.2656,.509,.426,.004,.0015)
   for j in range(16):chip(G,x-.35+j*.01,y+.014,.215,.0035,.264,.008)
  else:
   for i in range(24):chip(C if i%5 else G,x-.294+i*.026,y-.299,.215,.012,.095,.009)
   for i in range(4):chip(A,x-.256+i*.16,y-.379,.216,.113,.008,.004)
 elif kind in ['l3_bank','l2_bank','l1_vector','block_mover','register_file']:
  g='02  /  Holding' if key.startswith('l3') else '03  /  Streaming';t={'l3_bank':.082,'l2_bank':.062,'l1_vector':.05,'block_mover':.041,'register_file':.045}[kind];material={'l3_bank':M,'l2_bank':B,'l1_vector':'L1 cobalt','block_mover':C,'register_file':K}[kind];o=box(key,material,x,y,.214,w,h,t,.007,g)
  if kind.endswith('bank'):
   stamp('Bank '+key,'Memory mask' if kind=='l3_bank' else 'Logic mask',x,y,.2145+t,w-.014,h-.014);ring(G if kind=='l3_bank' else N,x,y,.214+t,w-.009,h-.009,.003,.002)
  else:
   for j in range(5):chip((A if kind=='block_mover' else E)if j==0 else N,x+(j-2)*w*.15,y,.214+t,w*.044,h*.68,.002)
 elif kind in ['memory_controller','dram_phy','io','dma_engine','noc_port']:
  z=.221 if kind=='dma_engine' else .099;t=.122 if kind=='memory_controller' else .066 if kind=='dma_engine' else .082
  o=box(key,M if kind in ['memory_controller','io'] else B,x,y,z,w,h,t,.011,di);ring(G,x,y,z+t,w-.014,h-.014,.005,.002)
  if kind in ['io','dma_engine','noc_port','dram_phy']:stamp('Logic '+key,'Memory mask'if kind in ['io','dram_phy']else 'Logic mask',x,y,z+t+.0008,w-.022,h-.022)
  else:
   for u in [-1,1]:
    for j in range(32):chip(N if j%4 else G,x+u*.19,y+(j-15.5)*.022,z+t,.119,.006,.006)
 else:raise ValueError(kind)
 o['role']=kind;o['source_rect_mm']=q['rect']
# Bond wires on the periphery, schematic gold traces and external passives.
for side in [-1,1]:
 for j in range(108):
  x=(j-53.5)*.094
  if (j//9)%2:continue
  tube(G,[(x,side*(2.70+.474*t/8),.098*(1-t/8)-.205*t/8+.18*math.sin(t*pi/8))for t in range(9)],.005,6)
 for j in range(42):
  y=(j-20.5)*.115;tube(G,[(side*(5.1+.55*t/8),y,.1*(1-t/8)-.205*t/8+.18*math.sin(t*pi/8))for t in range(9)],.005,6)
 for j in range(34):
  x=(j-16.5)*.326;chip(N,x,side*4.54,-.526,.156,.361,.139);chip(K,x,side*4.54,-.523,.16,.24,.167)
# Via landings, passives and converging fan-outs on the illustrative redistribution layer.
for k,q in parts.items():
 if q['kind'] not in ['noc_port','memory_controller','dram_phy','io']:continue
 x,y,w,h=q['rect'];x+=w/2-5.33;y+=h/2-2.93
 ring(C,x,y,.099,w+.037,h+.037,.017,.006)
 if q['kind']!='noc_port':continue
 for a in [-1,1]:
  for j in range(5):
   off=(j-2)*.03;chip(N,x+off,y+a*.108,.106,.016,.039,.012)
   if abs(y)>1:
    sign=1 if y>0 else -1;xp=x+off;yp=y+sign*.13;end=yp+sign*.488
    if a==sign:tube(G if j==1 else C,[(xp,yp,.104),(xp,yp+sign*.15,.104),(xp+.17,end-sign*.12,.104),(xp+.17,end,.104)],.0032);pin(G,xp+.17,end,.099,.008,.006,9)
   elif (x>0 and a==1)or(x<0 and a==-1):
    xp=x+a*.12;yp=y+off;tube(C,[(xp,yp,.104),(xp+a*.065,yp,.104),(xp+a*.18,yp-(.102 if y>0 else -.102),.104)],.0038);pin(G,xp+a*.18,yp-(.102 if y>0 else -.102),.099,.007,.006,8)
for side in [-1,1]:
 for j in range(34):
  for end in [-1,1]:chip(G,(j-16.5)*.326,side*4.54+end*.17,-.528,.196,.135,.023)
 for j in range(42):
  for z in [5.91,6.22]:chip(G,side*z,(j-20.5)*.144,-.207,.277,.115,.016)
for i,(v,f) in acc.items():build('Detail · '+i,i,de,v,f)
for o in bpy.context.scene.objects:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(p.parent/'assets/loom.glb'),export_format='GLB',export_yup=True,export_apply=True,export_extras=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
# Separate studio rig for the editable Cycles master.
world=s.world=bpy.data.worlds.new('Softbox');world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.09,.14,.22,1);world.node_tree.nodes['Background'].inputs[1].default_value=.48
def face(obj,where):obj.rotation_euler=(Vector(where)-obj.location).to_track_quat('-Z','Y').to_euler()
def light(n,loc,power,color,w,h):
 a=bpy.data.lights.new(n,'AREA');a.energy=power;a.shape='RECTANGLE';a.size=w;a.size_y=h;a.color=color;obj=bpy.data.objects.new(n,a);col('Studio').objects.link(obj);obj.location=loc;face(obj,(1.4,0,0))
light('Northern strip',(-3,4,6),430,(.74,.9,1),7,2.3);light('Copper edge',(5,3,2.5),230,(1,.62,.32),3,1);light('Sky panel',(3,-4,5),200,(.6,.83,1),5,4);light('Knife',(-5,-1,3),240,(.4,.84,1),1,4)
camera=bpy.data.cameras.new('Macro');obj=bpy.data.objects.new('Macro',camera);col('Studio').objects.link(obj);s.camera=obj;obj.location=(4.36,-5.88,5.17);face(obj,(1.4,0,.15));camera.lens=55;camera.clip_start=.02;camera.dof.use_dof=True;camera.dof.focus_distance=(obj.location-Vector((1.4,0,.21))).length;camera.dof.aperture_fstop=.65
s.render.engine='CYCLES';s.cycles.samples=12;s.cycles.use_denoising=True;s.cycles.max_bounces=4;s.render.resolution_x=1440;s.render.resolution_y=900;s.render.resolution_percentage=100;s.view_settings.view_transform='AgX';s.render.image_settings.file_format='PNG';s.render.filepath='//Loom.png';s['note']='Source: simulator estimated DMM 2x2 floorplan. Z, mask textures, interposer, package and studio lighting are illustrative.';bpy.ops.file.pack_all();bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=str(p/'Loom.blend'),compress=True)
