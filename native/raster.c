// AFTERFALL software renderer. No imports, allocator, threads or system dependencies.
// Memory belongs to one renderer. JS prepares the static atlas and triangle buffers.
typedef unsigned int U;
typedef struct { U *data; int w,h; } Mip;
typedef struct { float x,y,z,u,v,r,g,b; } V;
static inline float min(float a,float b){return __builtin_fminf(a,b);}
static inline float max(float a,float b){return __builtin_fmaxf(a,b);}
static inline float sat(float a){return min(1,max(0,a));}
static inline float sq(float a){return a*a;}
#define ABS __builtin_fabsf
#define FLOOR __builtin_floorf
#define CEIL __builtin_ceilf
#define EXPORT(fn) __attribute__((export_name(#fn))) void fn
static int W,H,fast,lamp,fire;
static float *D,*S,*P,*world,cx,cy,focal,ix,iy;
static U *frame,*ao;
static Mip *levels;
static int count,alpha;
static float shade;

EXPORT(begin)(int w,int h,float f,U *rgba,float *depth,float *shadow,U *contact,float *params,int flags){
 W=w;H=h;cx=w*.5f;cy=h*.5f;focal=f;ix=cx/f;iy=cy/f;
 frame=rgba;D=depth;S=shadow;ao=contact;P=params;world=P+16;
 fast=flags&1;lamp=flags&2;fire=flags&4;
}
static inline int wrap(int n,int size){
 if(!(size&(size-1)))return n&(size-1);
 int r=n%size;
 return r<0?r+size:r;
}
static inline float compress(float a){
 float d=max(0,a-205);
 return min(a,205)+d*50/(50+d);
}
static inline U channel(float a,float fog,float sky){
 return (U)(a+(sky-a)*fog);
}
static void raster(V a,V b,V c){
 float iz=1/a.z,jz=1/b.z,kz=1/c.z;
 float ax=cx+a.x*iz*focal,ay=cy-a.y*iz*focal,bx=cx+b.x*jz*focal,by=cy-b.y*jz*focal,dx=cx+c.x*kz*focal,dy=cy-c.y*kz*focal;
 int x0=max(0,CEIL(min(ax,min(bx,dx)))),x1=min(W-1,FLOOR(max(ax,max(bx,dx))));
 int y0=max(0,CEIL(min(ay,min(by,dy)))),y1=min(H-1,FLOOR(max(ay,max(by,dy))));
 if(x0>x1||y0>y1)return;
 float l=bx-ax,t=by-ay,r=dx-ax,q=dy-ay,det=l*q-r*t;
 if(ABS(det)<(fast?.52f:.075f))return;
 float ratio=ABS(((b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u))*levels->w*levels->h/det);
 int lod=0;
 while(ratio>5&&lod<count-1){ratio*=.25f;lod++;}
 Mip mip=levels[lod];
 int tw=mip.w,th=mip.h;
 float inv=1/det;
 l*=inv;t*=inv;r*=inv;q*=inv;
 float u0=a.u*iz*tw,u1=b.u*jz*tw,u2=c.u*kz*tw,v0=a.v*iz*th,v1=b.v*jz*th,v2=c.v*kz*th;
 float dr=(b.r-a.r)*jz,er=(c.r-a.r)*kz,dg=(b.g-a.g)*jz,eg=(c.g-a.g)*kz,db=(b.b-a.b)*jz,eb=(c.b-a.b)*kz;
 float rx=world[0]/focal,ry=world[1]/focal,rz=world[2]/focal;
 float kr=1+P[6]*.31f,kb=.95f-.38f*P[6];
 for(int y=y0;y<=y1;y++){
  float sy=(cy-y)/focal,ox=sy*world[4]-world[8],oy=sy*world[5]-world[9],oz=sy*world[6]-world[10];
  float e=(x0-ax)*q-(y-ay)*r,f=(y-ay)*l-(x0-ax)*t;
  int at=y*W+x0,inside=0;
  for(int x=x0;x<=x1;x++,at++,e+=q,f-=t){
   float d=1-e-f;
   if(d<-.00002f||e<-.00002f||f<-.00002f){if(inside)break;continue;}
   inside=1;
   float z=d*iz+e*jz+f*kz;
   if(z<=D[at])continue;
   float dist=1/z;
   int u=FLOOR((d*u0+e*u1+f*u2)*dist),v=FLOOR((d*v0+e*v1+f*v2)*dist);
   U rgba=mip.data[wrap(v,th)*tw+wrap(u,tw)];
   if((rgba>>24)<(U)alpha)continue;
   float X=x-cx,py=P[1]+(oy+X*ry)*dist;
   if(py<-.48f)continue;
   float px=P[0]+(ox+X*rx)*dist,pz=P[2]+(oz+X*rz)*dist;
   int sx=(px-P[7]*py+P[9])*16,sz=(pz-P[8]*py+P[10])*16;
   float light=shade;
   if((U)sx<2047&&(U)sz<2047){
    float eps=py+.067f,*s=S+sz*2048+sx;
    light*=.25f*((s[0]<eps)+(s[1]<eps)+(s[2048]<eps)+(s[2049]<eps));
   }
   float flame=fire?3.1f/(1+sq(px+6)+sq(pz+2)+sq(py-.6f)):0;
   float torch=lamp?6/((1+.15f*sq(dist))*sq(1+13*(sq(X/focal)+sq(sy)))):0;
   float R=(rgba&255)*(a.r+(e*dr+f*er)*dist)*(.61f+kr*light+flame+torch);
   float G=((rgba>>8)&255)*(a.g+(e*dg+f*eg)*dist)*(.67f+.93f*light+.39f*flame+torch);
   float B=((rgba>>16)&255)*(a.b+(e*db+f*eb)*dist)*(.765f+kb*light+.11f*flame+torch);
   float amount=1;
   if(py<1.15f&&ABS(px)<31.98f&&ABS(pz)<31.98f){
    float factor=(ao[(int)((pz+32)*16)*1024+(int)((px+32)*16)]&255)/255.f;
    amount=1-(1-factor)*sat((1.15f-py)*1.45f);
   }else if(py<.18f&&pz>70){
    float hull=sat(1-sq((px-9)/8)-sq((pz-185)/43));
    float wing=sat(1-sq((px-9)/40)-sq((pz-184)/8));
    float small=sat(1-sq((px-158)/5.6f)-sq((pz-90)/2.6f));
    amount-=.39f*hull+.22f*wing+.37f*small;
   }
   float fog=min(.89f,dist*(.0028f+.000016f*dist));
   frame[at]=0xff000000|channel(compress(R*amount),fog,P[11])|(channel(compress(G*amount),fog,P[12])<<8)|(channel(compress(B*amount),fog,P[13])<<16);
   D[at]=z;
  }
 }
}
EXPORT(batch)(float *a,float *u,float *n,float *k,int size,Mip *mips,int len,int flags,float *m){
 const float near=.045f;
 levels=mips;count=len;alpha=(flags&1)?63:94;
 V verts[3],out[4];
 for(int i=0,j=0;i<size;i+=9,j+=6){
  if(fast&&(flags&2)&&(i%36>=18))continue;
  int code=31,clip=0;
  for(int h=0;h<3;h++){
   int idx=i+h*3;
   float x=a[idx],y=a[idx+1],z=a[idx+2];
   float X=x*m[0]+y*m[4]+z*m[8]+m[12],Y=x*m[1]+y*m[5]+z*m[9]+m[13],Z=-(x*m[2]+y*m[6]+z*m[10]+m[14]);
   verts[h].x=X;verts[h].y=Y;verts[h].z=Z;
   code&=(X<-Z*ix)|((X>Z*ix)<<1)|((Y<-Z*iy)<<2)|((Y>Z*iy)<<3)|((Z<near)<<4);
   clip|=Z<near;
  }
  if(code)continue;
  for(int h=0;h<3;h++){
   V *p=verts+h;
   p->u=u[j+h*2];p->v=u[j+h*2+1];p->r=k[i+h*3];p->g=k[i+h*3+1];p->b=k[i+h*3+2];
  }
  shade=.3f+1.5f*max(0,P[3]*n[i]+P[4]*n[i+1]+P[5]*n[i+2]);
  if(!clip){raster(verts[0],verts[1],verts[2]);continue;}
  int total=0;
  for(int h=0;h<3;h++){
   V p=verts[h],q=verts[(h+1)%3];
   if(p.z>=near)out[total++]=p;
   if((p.z>=near)!=(q.z>=near)){
    float t=(near-p.z)/(q.z-p.z);
    #define LERP(v) (p.v+(q.v-p.v)*t)
    out[total++]=(V){LERP(x),LERP(y),near,LERP(u),LERP(v),LERP(r),LERP(g),LERP(b)};
    #undef LERP
   }
  }
  for(int h=2;h<total;h++)raster(out[0],out[h-1],out[h]);
 }
}
