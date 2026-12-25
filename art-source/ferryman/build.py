# 由原稿產生四種尺寸的船夫圖：python build.py <原稿目錄> <動作圖集原稿> <輸出目錄>
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
A,raw,out=sys.argv[1:4]
def matte(im,bgc,tol,soft):
    a=np.asarray(im.convert('RGBA')).astype(float)
    # 原始輸出帶半透明霧底，先忽略 alpha 只看顏色
    c=a[...,:3]; bg=np.array(bgc,float) if bgc else np.median(np.concatenate([c[:6].reshape(-1,3),c[-6:].reshape(-1,3)]),0)
    d=np.linalg.norm(c-bg,axis=2)
    lab,n=nd.label(d<tol); edge=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
    sizes=nd.sum(np.ones_like(d),lab,range(n+1))
    b=np.isin(lab,[i for i in range(1,n+1) if i in edge or sizes[i]>=12])
    core=~nd.binary_dilation(b,iterations=soft)
    core=nd.binary_opening(core) | (core & (d>tol*3))
    idx=nd.distance_transform_edt(~core,return_distances=False,return_indices=True)
    F=c[idx[0],idx[1]]; v=F-bg
    al=np.clip(((c-bg)*v).sum(2)/np.maximum((v*v).sum(2),1),0,1)
    al[core]=1; al[b]=0
    band=~core&~b
    col=np.where(core[...,None],c,F)
    lab2,m=nd.label(al>0.05); s=nd.sum(np.ones_like(d),lab2,range(m+1)); al[(s<60)[lab2]]=0
    if bg[1]<60:   # 洋紅底：殘留的洋紅偏色壓回綠色通道的水準
        sp=np.minimum(col[...,0],col[...,2])-col[...,1]
        near=np.ones_like(b)   # 角色配色沒有洋紅，整張壓掉
        al=np.where(sp>90,0,al)
        fix=near&(sp>2)
        col=col.copy(); col[...,1]=np.minimum(col[...,1],np.maximum(col[...,0],col[...,2])+2)
        for i in (0,2): col[...,i]=np.where(fix,np.minimum(col[...,i],np.maximum(col[...,1]+2,col[...,i]-sp)),col[...,i])
    return np.dstack([col/255*al[...,None],al]),bg   # 預乘
def resize(p,w,h):
    return np.dstack([np.asarray(Image.fromarray(p[...,i].astype('f')).resize((w,h),Image.LANCZOS)) for i in range(4)])
def save(p,path):
    al=np.clip(p[...,3],0,1); rgb=np.where(al[...,None]>1e-3,p[...,:3]/np.maximum(al[...,None],1e-3),0)
    q=np.dstack([np.clip(rgb,0,1),al]); q[al<0.01]=0
    Image.fromarray((q*255+.5).astype('uint8'),'RGBA').save(path,optimize=True)
def paste(dst,src,x,y):
    H,W=dst.shape[:2];h,w=src.shape[:2];x0,y0=max(x,0),max(y,0);x1,y1=min(x+w,W),min(y+h,H)
    dst[y0:y1,x0:x1]=src[y0-y:y1-y,x0-x:x1-x]
im=Image.open(raw)
p,bg=matte(im,None,90,2)
W,H=im.size; k=1280/W*0.93
sheet=np.zeros((1152,1280,4))
for r in range(4):
  for c in range(4):
    cell=p[round(r*H/4):round((r+1)*H/4),round(c*W/4):round((c+1)*W/4)]
    ys,xs=np.where(cell[...,3]>.3)
    cell=cell[max(ys.min()-2,0):ys.max()+3,max(xs.min()-2,0):xs.max()+3]
    s=resize(cell,round(cell.shape[1]*k),round(cell.shape[0]*k))
    # 腳底對齊 252，左右以整格原本的位置縮放
    cx=160+((xs.min()+xs.max())/2-W/8)*k
    paste(sheet[r*288:(r+1)*288,c*320:(c+1)*320],s,round(cx-s.shape[1]/2),252-s.shape[0]+2)
    assert 180<=s.shape[0]<=215,(r,c,s.shape)
save(sheet,out+'/frames-hd.png'); save(resize(sheet,640,576),out+'/frames.png')
q,bg=matte(Image.open(A+'/boatman-still.png'),None,90,2)
ys,xs=np.where(q[...,3]>.3); q=q[ys.min():ys.max()+1,xs.min():xs.max()+1]
for n,hh,bot,f in((288,266,281,'motion'),(96,88,94,'illustrations')):
    s=resize(q,round(q.shape[1]*hh/q.shape[0]),hh); d=np.zeros((n,n,4)); paste(d,s,(n-s.shape[1])//2,bot-hh); save(d,f'{out}/{f}.png')
