# 由原稿產生城門圖集與燈塔礁岩（高解析與備援兩種尺寸），並寫出城門的切片位置。
# python build.py <專案根目錄>
import sys, numpy as np
from pathlib import Path
from PIL import Image
from scipy import ndimage as nd

A = Path(__file__).parent
ROOT = Path(sys.argv[1])
# 世界像素對圖檔像素：detail 是兩倍，illustrations 是一倍。
SCALE = 2
# 兩根門柱的格心相距三步（兩格寬的開口加兩側各半格柱身），每步 (32, 16)。
SPAN = (96, 48)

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

def unpremultiply(p):
    al = np.clip(p[..., 3], 0, 1)
    rgb = np.where(al[..., None] > 1e-3, p[..., :3] / np.maximum(al[..., None], 1e-3), 0)
    al[al < 0.01] = 0
    return (np.dstack([np.clip(rgb, 0, 1), al]) * 255 + .5).astype('uint8')

def crop(p):
    ys, xs = np.where(p[..., 3] > .3)
    return p[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

def base(mask, x0, x1):
    """柱腳的地面中心：取最低一段的左右緣，菱形中心在最低點上方四分之一寬。"""
    ys, xs = np.where(mask[:, x0:x1])
    bottom = ys.max()
    low = xs[ys > bottom - 40] + x0
    return np.array([(low.min() + low.max()) / 2, bottom - (low.max() - low.min()) / 4])

def gate(half, along):
    p = crop(half)
    mask = p[..., 3] > .5
    W = p.shape[1]
    left, right = base(mask, 0, W // 2), base(mask, W // 2, W)
    rear, front = (left, right) if along == 'x' else (right, left)
    d = front - rear
    s = SPAN[0] * SCALE / abs(d[0])
    # 生成圖的斜率只近似 2:1，用垂直錯切讓兩根柱腳正好落在格心。
    k = (SPAN[1] * SCALE - d[1] * s) / (front - rear)[0] / s
    h, w = p.shape[:2]
    size = (round(w * s), round((h + abs(k) * w) * s))
    lift = max(0, -k * w)
    q = np.dstack([np.asarray(Image.fromarray(p[..., i].astype('f')).transform(
        (w, int(h + abs(k) * w) + 1), Image.AFFINE, (1, 0, 0, -k, 1, -lift), Image.BICUBIC
    ).resize(size, Image.LANCZOS)) for i in range(4)])
    mid = (left + right) / 2
    anchor = (mid[0] * s, (mid[1] + k * mid[0] + lift) * s)
    ys, xs = np.where(q[..., 3] > .02)
    q = q[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    anchor = (round(float(anchor[0] - xs.min())), round(float(anchor[1] - ys.min())))
    return unpremultiply(q), anchor, parts(q[..., 3], anchor)

def parts(alpha, anchor):
    """切成兩根柱子與中間的拱（或橫樑），各自淡出：拱下沒有東西，不該跟著柱子擋人。"""
    h, w = alpha.shape
    # 後柱腳下 25 像素以下只剩柱身，拱碰不到；兩側再留招牌與燈籠的寬度。
    low = np.where((alpha[anchor[1] - SPAN[1] * SCALE // 2 - 25:] > .5).any(0))[0]
    gap = np.argmax(np.diff(low))
    left, right = int(low[gap]) + 14, int(low[gap + 1]) - 14
    ys = np.where((alpha[:, left:right] > .02).any(1))[0]
    return [(0, 0, left, h), (left, int(ys.min()), right - left, int(ys.max() - ys.min() + 1)), (right, 0, w - right, h)]

def write(image, name, atlas=False):
    hi = Image.fromarray(image, 'RGBA')
    hi.save(ROOT / 'public/detail/props' / name, optimize=True)
    # 圖集的切片位置是圖檔像素，兩套目錄放同一個檔案。
    low = hi if atlas else hi.resize((hi.width // 2, hi.height // 2), Image.LANCZOS)
    low.save(ROOT / 'public/illustrations/props' / name, optimize=True)

records = {}
for kind in ('stone', 'harbour'):
    im = Image.open(A / f'gates-{kind}.png')
    p, _ = matte(im, None, 90, 2)
    half = p.shape[1] // 2
    halves = [gate(p[:, :half], 'x'), gate(p[:, half:], 'y')]
    width = sum(q.shape[1] + 2 for q, _, _ in halves)
    height = max(q.shape[0] for q, _, _ in halves)
    width, height = width + width % 2, height + height % 2
    atlas = np.zeros((height, width, 4), 'uint8')
    u, frames = 0, []
    for q, anchor, slices in halves:
        h, w = q.shape[:2]
        atlas[:h, u:u + w] = q
        frames.append((u, anchor, slices))
        u += w + 2
    write(atlas, f'gate-{kind}.png', atlas=True)
    records[kind] = frames

# 燈塔：正方形畫布，礁岩底面中心放在高度 84%（海上標誌的原點）。
p, _ = matte(Image.open(A / 'reef-tower.png'), None, 90, 2)
q = crop(p)
h, w = q.shape[:2]
foot = h - w * .17
side = round(max(foot / .84, (h - foot) / .16, w))
canvas = np.zeros((side, side, 4))
top, left = round(side * .84 - foot), (side - w) // 2
canvas[top:top + h, left:left + w] = q
small = np.dstack([np.asarray(Image.fromarray(canvas[..., i].astype('f')).resize((416, 416), Image.LANCZOS)) for i in range(4)])
write(unpremultiply(small), 'reef-tower.png')

lines = ['// 由 art-source/landmarks/build.py 產生，不要手改。', '',
         '/** 圖檔像素對世界像素的倍率。 */', f'export const gateArtScale = {SCALE}', '',
         '/** 城門圖集：每種樣式依開口走向各一幅（x 是開口沿 x 軸排開、y 沿 y 軸）。u 是這一幅在圖集內的左緣，anchor 是兩根柱腳連線中點，parts 依序是左柱、拱、右柱（相對這一幅的 x、y、寬、高）。 */',
         'export const gateArt = {']
for kind, frames in records.items():
    lines.append(f'  {kind}: {{')
    for axis, (u, (ax, ay), slices) in zip('xy', frames):
        listed = ', '.join(f'[{x}, {y}, {w}, {h}]' for x, y, w, h in slices)
        lines.append(f'    {axis}: {{ u: {u}, anchor: {{ x: {ax}, y: {ay} }}, parts: [{listed}] }},')
    lines.append('  },')
lines.append('} as const')
(ROOT / 'src/data/gate-art.ts').write_text('\n'.join(lines) + '\n')
