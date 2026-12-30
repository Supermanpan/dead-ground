"""Sharpens the map's small pictures: python3 upscale.py de_dust2.glb RealESRGAN_x4plus.pth out_folder
Each picture is enlarged by Real-ESRGAN (BSD-3, github.com/xinntao/Real-ESRGAN) with its edges wrapped round, so it still tiles."""
import io, json, os, struct, sys
import numpy as np, torch
from PIL import Image
from torch import nn
from torch.nn import functional as F

class Dense(nn.Module):
    def __init__(s, f=64, g=32):
        super().__init__()
        for i in range(5): setattr(s, f'conv{i+1}', nn.Conv2d(f + i * g, g if i < 4 else f, 3, 1, 1))
    def forward(s, x):
        c = [x]
        for i in range(4): c.append(F.leaky_relu(getattr(s, f'conv{i+1}')(torch.cat(c, 1)), .2))
        return s.conv5(torch.cat(c, 1)) * .2 + x
class Block(nn.Module):
    def __init__(s):
        super().__init__(); s.rdb1, s.rdb2, s.rdb3 = Dense(), Dense(), Dense()
    def forward(s, x): return s.rdb3(s.rdb2(s.rdb1(x))) * .2 + x
class Net(nn.Module):
    def __init__(s):
        super().__init__()
        c = lambda a, b: nn.Conv2d(a, b, 3, 1, 1)
        s.conv_first, s.body, s.conv_body = c(3, 64), nn.Sequential(*[Block() for _ in range(23)]), c(64, 64)
        s.conv_up1, s.conv_up2, s.conv_hr, s.conv_last = c(64, 64), c(64, 64), c(64, 64), c(64, 3)
    def forward(s, x):
        f = s.conv_first(x); f = f + s.conv_body(s.body(f))
        for u in (s.conv_up1, s.conv_up2): f = F.leaky_relu(u(F.interpolate(f, scale_factor=2)), .2)
        return s.conv_last(F.leaky_relu(s.conv_hr(f), .2))

src, weights, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
net = Net(); net.load_state_dict(torch.load(weights, weights_only=True)['params_ema']); net.eval()
def big(a, pad=12):
    a = np.pad(a, ((pad, pad), (pad, pad), (0, 0)), 'wrap')
    with torch.no_grad(): r = net(torch.from_numpy(a.transpose(2, 0, 1)[None].astype('f4') / 255))[0].clamp(0, 1).numpy().transpose(1, 2, 0) * 255
    return r[pad * 4:-pad * 4, pad * 4:-pad * 4]
raw = open(src, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; g = json.loads(raw[20:20 + n]); data = raw[28 + n:]
SMALL = {'material_2', 'material_20', 'material_21', 'material_31'}      # 64 pixels: enlarged twice, kept at 512
LARGE = {'material_1', 'material_10', 'material_5', 'material_6', 'material_22', 'material_4', 'material_11'}
for m in g['materials']:
    im = g['images'][g['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]; v = g['bufferViews'][im['bufferView']]
    a = np.asarray(Image.open(io.BytesIO(data[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB'))
    if a.std() < 1 or os.path.exists(f"{out}/{m['name']}.png"): continue
    b = big(a)
    if m['name'] in SMALL: b = np.asarray(Image.fromarray(np.round(big(b)).astype('u1')).resize((512, 512), Image.LANCZOS))
    if m['name'] in LARGE:
        w = b.shape[:2]
        if max(w) < 1024: b = big(b)
        s = 1024 / max(b.shape[:2]); b = np.asarray(Image.fromarray(np.round(b).astype('u1')).resize((round(b.shape[1] * s), round(b.shape[0] * s)), Image.LANCZOS))
    Image.fromarray(np.round(b).astype('u1')).save(f"{out}/{m['name']}.png"); print(m['name'], a.shape, b.shape, flush=True)
