# 由原稿產生路面材質與路邊石塊：python build.py <原稿目錄> <public 目錄>
# 高解析圖寫進 detail/terrain/，載入失敗時的備援圖寫進 art/terrain/（長寬各半）。
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
src, public = sys.argv[1:3]

def write(image, name):
    image.save(f'{public}/detail/terrain/{name}.png', optimize=True)
    image.resize((image.width // 2, image.height // 2), Image.LANCZOS).save(f'{public}/art/terrain/{name}.png', optimize=True)
SIZE, OVERLAP = 384, 30   # 384 px 代表遊戲裡 256 世界像素（密度 1.5）

def stitch(a):
    """右緣多出的一段接回左緣：沿色差最小的縫切開，石塊不會疊影。"""
    w = a.shape[1] - OVERLAP
    head, tail = a[:, :OVERLAP], a[:, w:]
    cost = ((head - tail) ** 2).sum(2)
    for y in range(1, len(cost)):
        prev = cost[y - 1]
        cost[y] += np.minimum(prev, np.minimum(np.r_[np.inf, prev[:-1]], np.r_[prev[1:], np.inf]))
    seam = np.zeros(len(cost), int)
    seam[-1] = cost[-1].argmin()
    for y in range(len(cost) - 2, -1, -1):
        x = seam[y + 1]; lo = max(x - 1, 0)
        seam[y] = lo + cost[y, lo:x + 2].argmin()
    keep = np.clip((np.arange(OVERLAP)[None, :] - seam[:, None]) / 3 + .5, 0, 1)[..., None]
    res = a[:, :w].copy()
    res[:, :OVERLAP] = head * keep + tail * (1 - keep)
    return res

for name, target in (('paving', 'trail-paving'), ('gravel', 'trail-gravel')):
    im = Image.open(f'{src}/{name}.png').convert('RGB').resize((SIZE + OVERLAP,) * 2, Image.LANCZOS)
    a = stitch(np.asarray(im).astype(float))
    a = stitch(a.transpose(1, 0, 2)).transpose(1, 0, 2)
    write(Image.fromarray(a.clip(0, 255).astype('uint8')), target)

# 路邊石塊：洋紅底去背，取扁石板（第一列）與小礫石（第三列），排成 4 × 2、每格 64 × 48。
c = np.asarray(Image.open(f'{src}/stones.png').convert('RGB')).astype(float)
bg = np.median(np.concatenate([c[:6].reshape(-1, 3), c[-6:].reshape(-1, 3)]), 0)
spill = np.minimum(c[..., 0], c[..., 2]) - c[..., 1]
solid = nd.binary_opening((np.linalg.norm(c - bg, axis=2) > 120) & (spill < 70))
alpha = np.clip(nd.gaussian_filter(nd.binary_erosion(solid).astype(float), .8), 0, 1)
rgb = c.copy()
for i in (0, 2):
    rgb[..., i] = np.where(spill > 2, np.maximum(rgb[..., 1] + 2, rgb[..., i] - spill), rgb[..., i])
H, W = alpha.shape
sheet = Image.new('RGBA', (256, 96))
for row, source_row in enumerate((0, 2)):
    for col in range(4):
        box = (slice(source_row * H // 3, (source_row + 1) * H // 3), slice(col * W // 4, (col + 1) * W // 4))
        al = alpha[box]; ys, xs = np.where(al > .3)
        cut = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
        cell = Image.fromarray(np.dstack([rgb[box][cut], al[cut] * 255]).clip(0, 255).astype('uint8'), 'RGBA')
        k = min(60 / cell.width, 44 / cell.height)
        cell = cell.convert('RGBa').resize((round(cell.width * k), round(cell.height * k)), Image.LANCZOS).convert('RGBA')
        sheet.paste(cell, (col * 64 + (64 - cell.width) // 2, row * 48 + (48 - cell.height) // 2))
write(sheet, 'trail-stones')
