# Downloads CC0 assets from Poly Haven (polyhaven.com, CC0 1.0) and reports or converts them.
# Mode comes from tools/assets.json: "inspect" prints mesh statistics only.
import json,os,sys,urllib.request,io
import numpy as np
UA={'User-Agent':'afterfall-asset-fetch'}
def get(u,raw=False):
    r=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=120).read()
    return r if raw else json.loads(r)
cfg=json.load(open('tools/assets.json'))
cache='/tmp/ph'
os.makedirs(cache,exist_ok=True)
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load_gltf(name,res):
    files=get('https://api.polyhaven.com/files/'+name)
    g=files['gltf'][res]['gltf']
    d=os.path.join(cache,name);os.makedirs(d,exist_ok=True)
    open(os.path.join(d,'m.gltf'),'wb').write(get(g['url'],True))
    for p,v in g.get('include',{}).items():
        fp=os.path.join(d,p);os.makedirs(os.path.dirname(fp),exist_ok=True)
        open(fp,'wb').write(get(v['url'],True))
    return d
def read(d):
    j=json.load(open(os.path.join(d,'m.gltf')))
    bufs=[open(os.path.join(d,b['uri']),'rb').read() for b in j['buffers']]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
        n=NC[a['type']];t=CT[a['componentType']]
        off=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',0)
        item=np.dtype(t).itemsize*n
        raw=bufs[v['buffer']]
        if stride and stride!=item:
            arr=np.frombuffer(raw,np.uint8,stride*(a['count']-1)+item,off).copy()
            out=np.zeros((a['count'],n),t)
            for k in range(a['count']):out[k]=np.frombuffer(raw,t,n,off+k*stride)
            return out
        return np.frombuffer(raw,t,a['count']*n,off).reshape(a['count'],n).copy()
    return j,acc
def node_mats(j):
    # world matrices for every node that has a mesh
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
    sc=j['scenes'][j.get('scene',0)]
    for r in sc['nodes']:walk(r,np.eye(4))
    return out
if cfg.get('mode')=='keys':
    def walk(o,pre,depth=0):
        if isinstance(o,dict):
            if 'url' in o:print('KEYS',pre,o['url'].split('/')[-1],o.get('size'));return
            for k,v in o.items():
                if depth<4:walk(v,pre+'/'+k,depth+1)
    for name in cfg['keys']:
        f=get('https://api.polyhaven.com/files/'+name)
        for k,v in f.items():
            if k in ('blend','fbx','usd','mtlx'):continue
            walk(v,name+'/'+k)
    sys.exit(0)
if cfg.get('mode')=='inspect':
    for name in cfg['models']:
        try:
            d=load_gltf(name,'1k');j,acc=read(d)
        except Exception as e:
            print('MODEL',name,'ERROR',e);continue
        total=0
        for mi,M,nn in node_mats(j):
            for p in j['meshes'][mi]['primitives']:
                n=j['accessors'][p['indices']]['count']//3 if 'indices' in p else j['accessors'][p['attributes']['POSITION']]['count']//3
                total+=n
                mat=j['materials'][p.get('material',0)] if 'materials' in j else {}
                pos=acc(p['attributes']['POSITION']).astype(np.float64)
                w=(np.c_[pos,np.ones(len(pos))]@M.T)[:,:3]
                print('MODEL',name,'node',nn,'mat',mat.get('name'),'tris',n,'alpha',mat.get('alphaMode','OPAQUE'),'min',np.round(w.min(0),2).tolist(),'max',np.round(w.max(0),2).tolist())
        imgs=[(i.get('uri'),os.path.getsize(os.path.join(d,i['uri']))) for i in j.get('images',[])]
        print('MODEL',name,'TOTAL',total,'images',imgs)
    sys.exit(0)
