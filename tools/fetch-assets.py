# Downloads CC0 assets from Poly Haven (polyhaven.com, CC0 1.0) and converts them for the game.
# Runs in GitHub Actions (see .github/workflows/assets.yml); the plan lives in tools/assets.json.
#   textures: ground materials -> dist/art/NAME.webp and NAME-n.webp
#   skies:    pure-sky HDRIs   -> dist/art/sky/NAME.webp (upper hemisphere, normalised) + skies.json
#   meshes:   scanned models   -> decimated dist/models/NAME.bin + models.json + webp materials
#   bake:     heavy models     -> full detail into bake/ for tools/bake.py to render texture cards
import json,os,sys,urllib.request,io,math
import numpy as np
from PIL import Image
UA={'User-Agent':'afterfall-asset-fetch'}
def get(u,raw=False):
    for attempt in range(4):
        try:
            r=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=300).read()
            return r if raw else json.loads(r)
        except Exception as e:
            if attempt==3:raise
            print('retry',u,e,flush=True)
cfg=json.load(open('tools/assets.json'))
cache='/tmp/ph';os.makedirs(cache,exist_ok=True)
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
credits=[]

def fetch(url,path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path),exist_ok=True)
        open(path,'wb').write(get(url,True))
    return path

def urls(files):
    out={}
    def walk(o):
        if isinstance(o,dict):
            if 'url' in o:out[o['url'].split('/')[-1]]=o['url'];return
            for v in o.values():walk(v)
    walk(files);return out

def webp(img,path,q=86,size=None):
    if size and img.size[0]>size:img=img.resize((size,round(img.size[1]*size/img.size[0])),Image.LANCZOS)
    os.makedirs(os.path.dirname(path),exist_ok=True)
    img.save(path,'WEBP',quality=q,method=6)
    print('WROTE',path,os.path.getsize(path),flush=True)

# ---------- ground textures ----------
for name,out in cfg.get('textures',[]):
    f=urls(get('https://api.polyhaven.com/files/'+name))
    d=Image.open(fetch(f[name+'_diff_1k.jpg'],cache+'/t/'+name+'_d.jpg')).convert('RGB')
    n=Image.open(fetch(f[name+'_nor_gl_1k.jpg'],cache+'/t/'+name+'_n.jpg')).convert('RGB')
    webp(d,'dist/art/%s.webp'%out,88);webp(n,'dist/art/%s-n.webp'%out,88)
    credits.append((name,'texture',out))

# ---------- skies ----------
skies=[]
if cfg.get('skies'):
    import cv2
for name,out,width in cfg.get('skies',[]):
    f=urls(get('https://api.polyhaven.com/files/'+name))
    p=fetch(f[name+'_4k.hdr'],cache+'/h/'+name+'.hdr')
    img=cv2.imread(p,cv2.IMREAD_UNCHANGED)[...,::-1].astype(np.float32)
    H,W=img.shape[:2];up=img[:H//2]
    lum=up@np.array([.2126,.7152,.0722],np.float32)
    blur=cv2.GaussianBlur(lum,(0,0),3)
    sy,sx=np.unravel_index(np.argmax(blur),blur.shape)
    el=(1-(sy+.5)/(H//2))*math.pi/2;az=(sx+.5)/W*2*math.pi
    rows=(1-(np.arange(H//2)+.5)/(H//2))*math.pi/2
    E=np.repeat(rows[:,None],W,1);A=np.repeat(((np.arange(W)+.5)/W*2*math.pi)[None,:],H//2,0)
    cosang=np.sin(E)*math.sin(el)+np.cos(E)*math.cos(el)*np.cos(A-az)
    away=cosang<math.cos(math.radians(6))
    cap=np.percentile(lum[away],99.8)
    clipped=up*np.minimum(1,cap/np.maximum(lum,1e-6))[...,None]
    wgt=(np.cos(E)*np.sin(E))[...,None]
    amb=(clipped*wgt).sum((0,1))/wgt.sum()
    def band(a,b):
        m=(rows>=math.radians(a))&(rows<math.radians(b))
        return clipped[m].mean((0,1))
    norm=float(amb@np.array([.2126,.7152,.0722]))
    top=float(np.percentile(lum[away],99.95))/norm*1.08
    ang=np.degrees(np.arccos(np.clip(cosang,-1,1)))
    ring=(ang>7)&(ang<9)
    ringcol=up[ring].mean(0) if ring.any() else up[away].mean(0)
    w=np.clip((7-ang)/4,0,1)[...,None];w=w*w*(3-2*w)
    up=np.where(ang[...,None]<7,clipped*(1-w)+ringcol*w,up)
    ldr=np.clip(up/norm/top,0,1)**(1/2.2)
    small=cv2.resize(ldr,(width,width//4),interpolation=cv2.INTER_AREA)
    webp(Image.fromarray((small*255+.5).astype(np.uint8)),'dist/art/sky/%s.webp'%out,90)
    sun=float(lum[sy,sx])/norm
    skies.append({'name':out,'source':name,'range':round(top,4),'sunAz':round(az,4),'sunEl':round(el,4),'sun':round(sun,1),
        'amb':[round(float(v)/norm,4) for v in amb],'horizon':[round(float(v)/norm,4) for v in band(0,6)],
        'zenith':[round(float(v)/norm,4) for v in band(60,90)]})
    print('SKY',skies[-1],flush=True)
    credits.append((name,'hdri',out))
if skies:json.dump(skies,open('dist/art/sky/skies.json','w'),indent=1)

# ---------- models ----------
def load_gltf(name):
    files=get('https://api.polyhaven.com/files/'+name)
    g=files['gltf']['1k']['gltf']
    d=os.path.join(cache,'m',name);os.makedirs(d,exist_ok=True)
    fetch(g['url'],os.path.join(d,'m.gltf'))
    for p,v in g.get('include',{}).items():fetch(v['url'],os.path.join(d,p))
    return d,urls(files)

def read(d):
    j=json.load(open(os.path.join(d,'m.gltf')))
    bufs=[np.fromfile(os.path.join(d,b['uri']),np.uint8) for b in j['buffers']]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
        n=NC[a['type']];t=np.dtype(CT[a['componentType']])
        off=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',0) or t.itemsize*n
        raw=bufs[v['buffer']][off:]
        view=np.lib.stride_tricks.as_strided(raw,shape=(a['count'],t.itemsize*n),strides=(stride,1))
        out=np.ascontiguousarray(view).view(t).reshape(a['count'],n)
        if a.get('normalized'):out=out.astype(np.float32)/np.iinfo(t).max
        return out
    return j,acc

def node_mats(j):
    out=[]
    def mat(nd):
        if 'matrix' in nd:return np.array(nd['matrix'],np.float64).reshape(4,4).T
        T=np.eye(4);R=np.eye(4);S=np.eye(4)
        if 'translation' in nd:T[:3,3]=nd['translation']
        if 'rotation' in nd:
            x,y,z,w=nd['rotation']
            R[:3,:3]=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]
        if 'scale' in nd:S[0,0],S[1,1],S[2,2]=nd['scale']
        return T@R@S
    def walk(i,P):
        nd=j['nodes'][i];M=P@mat(nd)
        if 'mesh' in nd:out.append((nd['mesh'],M,nd.get('name','')))
        for c in nd.get('children',[]):walk(c,M)
    for r in j['scenes'][j.get('scene',0)]['nodes']:walk(r,np.eye(4))
    return out

def decimate(pos,uv,idx,target):
    import pymeshlab
    m=pymeshlab.Mesh(vertex_matrix=pos.astype(np.float64),face_matrix=idx.reshape(-1,3).astype(np.int32),v_tex_coords_matrix=uv.astype(np.float64))
    ms=pymeshlab.MeshSet();ms.add_mesh(m)
    ms.compute_texcoord_transfer_vertex_to_wedge()
    ms.meshing_decimation_quadric_edge_collapse_with_texture(targetfacenum=int(target),preserveboundary=True,preservenormal=True,qualitythr=.5,extratcoordw=1.)
    ms.meshing_remove_unreferenced_vertices()
    ms.compute_normal_per_vertex()
    o=ms.current_mesh()
    V=o.vertex_matrix();F=o.face_matrix();N=o.vertex_normal_matrix();W=o.wedge_tex_coord_matrix()
    cv=F.reshape(-1);cuv=W.reshape(-1,2)
    key=np.c_[cv,np.round(cuv*8192).astype(np.int64)]
    uniq,inv=np.unique(key,axis=0,return_inverse=True)
    inv=inv.reshape(-1)
    first=np.zeros(len(uniq),np.int64);first[inv[::-1]]=np.arange(len(cv))[::-1]
    return V[uniq[:,0]],N[uniq[:,0]],cuv[first],inv

def material_images(j,d,f,mi,outdir,lossless):
    m=j['materials'][mi];pbr=m.get('pbrMetallicRoughness',{})
    def img(tex):
        if tex is None:return None
        return os.path.join(d,j['images'][j['textures'][tex['index']]['source']]['uri'])
    diff=img(pbr.get('baseColorTexture'));nor=img(m.get('normalTexture'))
    name=m.get('name','mat%d'%mi)
    D=Image.open(diff).convert('RGB')
    has_alpha=False
    an=os.path.basename(diff).replace('_diff_','_alpha_').replace('.jpg','.png')
    for c in (an,an.replace('.png','.jpg')):
        if c in f:
            A=Image.open(fetch(f[c],os.path.join(d,'alpha',c))).convert('L').resize(D.size)
            D=Image.merge('RGBA',(*D.split(),A));has_alpha=True;break
    if m.get('alphaMode','OPAQUE')!='OPAQUE' and not has_alpha:print('WARN no alpha map for',name,flush=True)
    os.makedirs(outdir,exist_ok=True)
    if lossless:
        D.save(os.path.join(outdir,name+'.png'));maps={'map':name+'.png'}
    else:
        webp(D,os.path.join(outdir,name+'.webp'),86,1024);maps={'map':name+'.webp'}
        if nor:webp(Image.open(nor).convert('RGB'),os.path.join(outdir,name+'-n.webp'),86,1024);maps['normal']=name+'-n.webp'
    maps['alpha']=has_alpha
    return name,maps

def export(spec,outdir,full):
    name=spec['name'];d,f=load_gltf(name);j,acc=read(d)
    keep=spec.get('nodes');skipmat=spec.get('skip',[])
    blob=bytearray();variants=[];mats={};maps={}
    def put(arr):
        while len(blob)%4:blob.append(0)
        o=len(blob);blob.extend(np.ascontiguousarray(arr).tobytes());return o
    for mi,M,nn in node_mats(j):
        if keep and not any(k in nn for k in keep):continue
        parts=[]
        for p in j['meshes'][mi]['primitives']:
            mat=p.get('material',0);mname=j['materials'][mat].get('name','')
            if mname in skipmat:continue
            pos=acc(p['attributes']['POSITION']).astype(np.float64)
            pos=(np.c_[pos,np.ones(len(pos))]@M.T)[:,:3]
            nrm=acc(p['attributes']['NORMAL']).astype(np.float64)@M[:3,:3].T if 'NORMAL' in p['attributes'] else np.tile([0.,1.,0.],(len(pos),1))
            uv=acc(p['attributes']['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(pos),2))
            idx=acc(p['indices']).reshape(-1).astype(np.int64) if 'indices' in p else np.arange(len(pos))
            parts.append([mat,pos,nrm,uv,idx])
        if not parts:continue
        allp=np.concatenate([q[1] for q in parts]);lo=allp.min(0);hi=allp.max(0)
        center=np.array([(lo[0]+hi[0])/2,0,(lo[2]+hi[2])/2])
        total=sum(len(q[4])//3 for q in parts);target=spec.get('tris',0)
        out=[]
        for mat,pos,nrm,uv,idx in parts:
            pos=pos-center
            n=len(idx)//3
            if target and not full and total>target*1.15:
                pos,nrm,uv,idx=decimate(pos,uv,idx,max(60,target*n/total))
            nrm=nrm/np.maximum(np.linalg.norm(nrm,axis=1,keepdims=True),1e-9)
            nrm[np.linalg.norm(nrm,axis=1)<.5]=[0,1,0]
            if mat not in mats:
                mname,mm=material_images(j,d,f,mat,outdir,full);mats[mat]=mname;maps[mname]=mm
            big=len(pos)>65535
            rec={'mat':mats[mat],'count':int(len(idx)),'verts':int(len(pos)),'wide':big}
            rec['pos']=put(pos.astype(np.float32))
            if not full:rec['nrm']=put(np.c_[np.round(nrm*127),np.zeros(len(nrm))].astype(np.int8))
            rec['uv']=put(uv.astype(np.float32))
            rec['idx']=put(idx.astype(np.uint32 if big else np.uint16))
            out.append(rec)
        lo=lo-center;hi=hi-center
        variants.append({'name':nn,'min':np.round(lo,3).tolist(),'max':np.round(hi,3).tolist(),'tris':int(sum(r['count'] for r in out)//3),'parts':out})
        print('VARIANT',name,nn,'tris',variants[-1]['tris'],'of',total,flush=True)
    fn=spec.get('as',name)+'.bin'
    open(os.path.join(outdir,fn),'wb').write(bytes(blob))
    print('WROTE',os.path.join(outdir,fn),len(blob),flush=True)
    if not full:credits.append((name,'model',spec.get('as',name)))
    return {'file':fn,'variants':variants,'materials':maps}

if cfg.get('meshes'):
    manifest={}
    for spec in cfg['meshes']:
        try:manifest[spec.get('as',spec['name'])]=export(spec,'dist/models',False)
        except Exception as e:print('MODEL-ERROR',spec['name'],repr(e),flush=True)
    json.dump(manifest,open('dist/models/models.json','w'),separators=(',',':'))
if cfg.get('bake'):
    os.makedirs('bake',exist_ok=True)
    manifest={}
    for spec in cfg['bake']:
        try:
            manifest[spec.get('as',spec['name'])]=export(spec,'bake',True)
            credits.append((spec['name'],'card',spec.get('as',spec['name'])))
        except Exception as e:print('MODEL-ERROR',spec['name'],repr(e),flush=True)
    json.dump(manifest,open('bake/models.json','w'))
    json.dump(cfg.get('cards',[]),open('bake/cards.json','w'))

# ---------- register ----------
if credits:
    old=open('dist/credits.txt').read()
    add=sorted(set('https://polyhaven.com/a/'+n for n,_,_ in credits)-set(old.split()))
    if add:
        old=old.replace('Материалы Poly Haven, CC0\n','Материалы Poly Haven, CC0\n'+''.join(a+'\n' for a in add))
        open('dist/credits.txt','w').write(old)
    reg=open('ASSET_REGISTER.md').read()
    start='<!-- scans -->';end='<!-- /scans -->'
    kinds={'texture':'текстура поверхности','hdri':'панорама неба HDRI','model':'фотоскан, упрощённая модель','card':'фотоскан, запечён в карточку'}
    prev={}
    if start in reg:
        body=reg[reg.index(start)+len(start):reg.index(end)]
        for line in body.splitlines():
            if line.startswith('| ['):prev[line.split(']')[0][3:]]=line
        reg=reg[:reg.index(start)]+reg[reg.index(end)+len(end):]
    for n,k,o in credits:prev[n]='| [%s](https://polyhaven.com/a/%s) | %s | %s | CC0 1.0 |'%(n,n,kinds[k],o)
    table='\n'.join(prev[k] for k in sorted(prev))
    reg=reg.rstrip()+'\n\n'+start+'\n## Фотосканы Poly Haven (версия 0.3.0)\n\nСкачаны и преобразованы скриптом tools/fetch-assets.py в GitHub Actions. Модели упрощены, тяжёлые деревья и трава запечены в текстуры-карточки скриптом tools/bake.py.\n\n| Источник | Что это | Файл в игре | Лицензия |\n|---|---|---|---|\n'+table+'\n'+end+'\n'
    open('ASSET_REGISTER.md','w').write(reg)
