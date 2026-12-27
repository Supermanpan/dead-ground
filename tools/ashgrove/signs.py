"""Paints the picture sheet for Ashgrove: shop signs, posters, screens, labels and blood. All drawn here by us."""
import json, math, random, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
S = 2048
R = random.Random(11)
sheet = Image.new('RGBA', (S, S), (0, 0, 0, 0))
regions, cur, row, done = {}, [0, 0], [0], []
FD = '/usr/share/fonts/truetype/'
def font(size, kind='sans'):
    for f in {'sans': ['liberation/LiberationSansNarrow-Bold.ttf', 'liberation/LiberationSans-Bold.ttf', 'dejavu/DejaVuSans-Bold.ttf'],
              'serif': ['liberation/LiberationSerif-Bold.ttf', 'dejavu/DejaVuSerif-Bold.ttf'], 'mono': ['liberation/LiberationMono-Bold.ttf', 'dejavu/DejaVuSansMono-Bold.ttf']}[kind]:
        try: return ImageFont.truetype(FD + f, size)
        except OSError: pass
    return ImageFont.load_default(size)
def text(d, x, y, s, size, fill, kind='sans', anchor='mm', maxw=None):
    f = font(size, kind)
    while maxw and d.textlength(s, font=f) > maxw and size > 8:
        size -= 2; f = font(size, kind)
    d.text((x, y), s, font=f, fill=fill, anchor=anchor)
def wear(im, amount=0.5, stain=(60, 45, 30)):
    """Dirt, scratches and fading, so nothing looks freshly printed."""
    w, h = im.size
    n = Image.effect_noise((max(4, w // 10), max(4, h // 10)), 90).resize((w, h), 3)
    dirt = Image.new('RGBA', (w, h), (*stain, 0)); dirt.putalpha(n.point(lambda v: int(max(0, v - 118) * 1.7 * amount)))
    a = im.getchannel('A'); im = Image.alpha_composite(im, dirt); d = ImageDraw.Draw(im)
    for _ in range(int(w * h / 2600 * amount)):
        x, y = R.random() * w, R.random() * h; k = R.randint(120, 200)
        d.line((x, y, x + R.uniform(-9, 9), y + R.uniform(-3, 14)), fill=(k, k - 10, k - 24, 70), width=1)
    for k in range(int(10 * amount)):
        d.rectangle((0, h - k - 1, w, h - k - 1), fill=(*stain, 14 * (10 - k)))
    im.putalpha(a); return im
def put(name, w, h, paint, dirt=0.5, bg=(0, 0, 0, 255)):
    im = Image.new('RGBA', (w, h), bg); paint(ImageDraw.Draw(im), w, h, im)
    if dirt: im = wear(im, dirt)
    done.append((name, im))
def pack():
    """Tallest first, in rows."""
    for name, im in sorted(done, key=lambda q: (-q[1].height, -q[1].width)):
        w, h = im.size
        if cur[0] + w + 4 > S: cur[0] = 0; cur[1] += row[0] + 4; row[0] = 0
        assert cur[1] + h <= S, name
        sheet.paste(im, tuple(cur)); x, y = cur
        regions[name] = [(x + .5) / S, (y + .5) / S, (x + w - .5) / S, (y + h - .5) / S]
        cur[0] += w + 4; row[0] = max(row[0], h)
def sign(bg, fg, s, kind='sans', edge=None, sub=None):
    def p(d, w, h, im):
        d.rectangle((0, 0, w, h), fill=bg)
        if edge: d.rectangle((6, 6, w - 7, h - 7), outline=edge, width=5)
        text(d, w / 2, h * (.42 if sub else .52), s, int(h * (.62 if sub else .72)), fg, kind, maxw=w * .88)
        if sub: text(d, w / 2, h * .82, sub, int(h * .2), fg, kind, maxw=w * .85)
    return p
# ---- big signs ----
put('orpheum', 640, 150, sign('#5a1016', '#ffdf9a', 'ORPHEUM', 'serif', '#e8b04a'))
put('diner', 512, 150, sign('#0f5c5c', '#ffe9c4', "MAE'S DINER", 'serif', '#e4574a'))
put('police', 512, 110, sign('#16274d', '#f0f2f5', 'ASHGROVE POLICE', edge='#c9a84a'))
put('mart', 640, 130, sign('#c23a22', '#fff3d0', 'VALUE MART', edge='#ffd45a'))
put('clinic', 512, 110, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill='#e9ece8'), d.rectangle((28, 45, 92, 65), fill='#c42a22'), d.rectangle((50, 23, 70, 87), fill='#c42a22'), text(d, 300, 58, 'ASHGROVE CLINIC', 54, '#20556a', maxw=380)))
put('school', 640, 110, sign('#2f4a2c', '#f2e8c8', 'ASHGROVE SCHOOL', 'serif', '#d9c98e'))
put('garage', 512, 120, sign('#e0a21c', '#1d1d1d', "HANK'S AUTO", edge='#1d1d1d', sub='REPAIRS · TYRES · FUEL'))
put('motel', 512, 170, sign('#23324f', '#ff9d5c', 'STARLITE MOTEL', 'serif', '#ff9d5c', sub='COLOR TV · VACANCY'))
put('gas', 200, 260, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill='#e9e4d6'), d.rectangle((0, 0, w, 66), fill='#b52c20'), text(d, 100, 34, 'FUEL', 54, 'white'), text(d, 100, 104, 'REG  1.19', 31, '#222', 'mono'), text(d, 100, 160, 'SUP  1.32', 31, '#222', 'mono'), text(d, 100, 216, 'DSL  1.07', 31, '#222', 'mono')))
def town(d, w, h, im):
    d.rounded_rectangle((0, 0, w, h), 16, fill='#1f5134'); d.rounded_rectangle((8, 8, w - 9, h - 9), 12, outline='#e9ecdf', width=5)
    text(d, w / 2, 58, 'ASHGROVE', 74, '#eef0e4', maxw=w * .85); text(d, w / 2, 124, 'POP. 2,140', 40, '#eef0e4'); d.line((w * .3, 126, w * .72, 118), fill='#a51a12', width=9); text(d, w * .78, 150, '0', 60, '#a51a12')
put('town', 360, 180, town)
put('stop', 128, 128, lambda d, w, h, im: (d.regular_polygon((64, 64, 63), 8, 22.5, fill='#a8231d', outline='white', width=5), text(d, 64, 66, 'STOP', 46, 'white')), bg=(0, 0, 0, 0))
put('exit', 128, 56, sign('#0d3b22', '#c9ffd8', 'EXIT'), .2)
put('pharmacy', 256, 64, sign('#1f7a56', '#effff4', 'PHARMACY'))
put('surgery', 256, 64, sign('#dfe5e2', '#a62a22', 'OPERATING ROOM'))
put('cells', 256, 64, sign('#2b2f36', '#e6d9a8', 'HOLDING CELLS'))
put('gym', 256, 64, sign('#7a2222', '#f3e6c0', 'GYMNASIUM'))
put('office', 200, 64, sign('#cfc7b2', '#2c2a26', 'RECEPTION'))
for i, t in enumerate(['PRODUCE', 'CANNED GOODS', 'HOUSEHOLD', 'FROZEN']):
    put(f'aisle{i + 1}', 256, 64, lambda d, w, h, im, t=t, i=i: (d.rectangle((0, 0, w, h), fill='#f1ead2'), d.rectangle((0, 0, 54, h), fill='#c23a22'), text(d, 27, 34, str(i + 1), 50, 'white'), text(d, 155, 34, t, 40, '#23221f', maxw=180)))
# ---- walls: menus, boards, posters ----
def menu(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#1c1f1c'); d.rectangle((0, 0, w, h), outline='#6b4a2c', width=12); text(d, w / 2, 42, 'TODAY', 48, '#f1e3b3', 'serif')
    for i, (a, b) in enumerate([('Meatloaf', '4.50'), ('Hash & eggs', '3.25'), ('Cherry pie', '1.75'), ('Chili bowl', '2.95'), ('Coffee', '.60'), ('Pot roast', '5.10')]):
        text(d, 34, 92 + i * 36, a, 31, '#e8e6da', 'serif', 'lm'); text(d, w - 34, 92 + i * 36, b, 31, '#e8e6da', 'serif', 'rm')
put('menu', 330, 320, menu)
def chalk(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#23382c'); d.rectangle((0, 0, w, h), outline='#7a5a38', width=12)
    for _ in range(60): x, y = R.random() * w, R.random() * h; d.ellipse((x - 60, y - 9, x + 60, y + 9), fill=R.choice(['#263c30', '#2a4134', '#21352a']))
    text(d, 40, 56, 'Monday, October 14', 34, '#e6ebe2', 'serif', 'lm'); text(d, 40, 112, '3 x 12 = 36', 36, '#dfe6da', 'serif', 'lm'); text(d, 40, 160, '7 x  8 = 56', 36, '#dfe6da', 'serif', 'lm')
    text(d, 40, 210, '9 x  6 = ', 36, '#dfe6da', 'serif', 'lm'); text(d, w * .68, 130, 'STAY IN', 60, '#efd9d2', 'serif'); text(d, w * .68, 195, 'THE GYM', 60, '#efd9d2', 'serif')
put('chalk', 640, 260, chalk)
def poster(a, b, c, t, sub, art):
    def p(d, w, h, im):
        for y in range(h): k = y / h; d.line((0, y, w, y), fill=tuple(int(a[i] * (1 - k) + b[i] * k) for i in range(3)))
        art(d, w, h); text(d, w / 2, h * .80, t, 50, c, 'serif', maxw=w * .9); text(d, w / 2, h * .91, sub, 20, c, maxw=w * .85); d.rectangle((0, 0, w - 1, h - 1), outline=(20, 16, 12), width=5)
    return p
def moonart(d, w, h): d.ellipse((w * .28, h * .12, w * .78, h * .46), fill='#e9dfb8'); d.polygon([(0, h * .7), (w * .25, h * .42), (w * .5, h * .62), (w * .75, h * .38), (w, h * .66), (w, h * .72), (0, h * .72)], fill='#17131c')
def carart(d, w, h): d.polygon([(w * .1, h * .6), (w * .25, h * .45), (w * .62, h * .43), (w * .8, h * .54), (w * .93, h * .6)], fill='#a3261c'); [d.ellipse((x * w - 20, h * .56, x * w + 20, h * .56 + 40), fill='#15120f') for x in (.28, .75)]
def eyeart(d, w, h): d.ellipse((w * .14, h * .2, w * .86, h * .55), fill='#e6e0d2'); d.ellipse((w * .36, h * .22, w * .64, h * .52), fill='#8a1a14'); d.ellipse((w * .45, h * .31, w * .55, h * .43), fill='#0c0a0a')
def shipart(d, w, h): d.polygon([(w * .5, h * .1), (w * .62, h * .52), (w * .38, h * .52)], fill='#cdd3d8'); d.polygon([(w * .42, h * .52), (w * .58, h * .52), (w * .5, h * .7)], fill='#f29a35')
put('poster1', 220, 320, poster((24, 28, 60), (70, 40, 60), '#f1e3b8', 'WOLF RIDGE', 'IT KNOWS THE WAY HOME', moonart))
put('poster2', 220, 320, poster((214, 160, 74), (150, 70, 40), '#2a1510', 'DUST & CHROME', 'NO BRAKES. NO MERCY.', carart))
put('poster3', 220, 320, poster((20, 18, 18), (60, 16, 14), '#f0d9c8', 'THE WATCHER', 'DO NOT BLINK', eyeart))
put('poster4', 220, 320, poster((14, 34, 44), (20, 80, 92), '#e6f2ee', 'ORBIT NINE', 'NOBODY IS ABOARD', shipart))
def film(d, w, h, im):
    for y in range(h): k = 150 - abs(y - h * .45) * .35; d.line((0, y, w, y), fill=(int(k), int(k * .96), int(k * .86)))
    d.polygon([(0, h), (0, h * .62), (w * .3, h * .5), (w * .6, h * .66), (w, h * .52), (w, h)], fill='#2b2824'); d.rectangle((w * .62, h * .3, w * .76, h * .62), fill='#1e1b18'); d.polygon([(w * .59, h * .3), (w * .69, h * .16), (w * .79, h * .3)], fill='#1e1b18')
    [d.rectangle((w * .645 + i * 30, h * .38, w * .665 + i * 30, h * .45), fill='#e9e2c8') for i in range(2)]; text(d, w * .3, h * .3, 'The End?', 66, '#efe8d6', 'serif')
put('film', 640, 300, film, .35)
def notice(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#8a6a42'); d.rectangle((0, 0, w, h), outline='#4c3622', width=10)
    for i, (x, y, t) in enumerate([(30, 30, 'MISSING'), (150, 24, 'WANTED'), (270, 40, 'MISSING'), (40, 160, 'CURFEW 6PM'), (170, 150, 'MISSING'), (285, 165, 'SHELTER: GYM')]):
        d.rectangle((x, y, x + 100, y + 112), fill=R.choice(['#efe9d8', '#e4dcc4', '#f3efe4'])); text(d, x + 50, y + 16, t, 24, '#8e1d16', maxw=92); d.rectangle((x + 24, y + 32, x + 76, y + 82), fill='#8d877c'); d.ellipse((x + 38, y + 38, x + 62, y + 66), fill='#4e4a44'); [d.line((x + 12, y + k, x + 88, y + k), fill='#777', width=2) for k in (92, 100)]
put('notice', 400, 300, notice)
def eye(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#f2f0e8'); y = 34
    for s, t in [(60, 'E'), (44, 'F P'), (34, 'T O Z'), (26, 'L P E D'), (20, 'P E C F D'), (15, 'E D F C Z P')]: text(d, w / 2, y, t, s, '#161616', 'serif'); y += s * .85 + 14
put('eyechart', 170, 260, eye)
def xray(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#0a1318'); [d.arc((w * .16, 34 + i * 25, w * .84, 84 + i * 25), 200, 340, fill='#a9c6cf', width=6) for i in range(7)]; [d.rectangle((w * .47, 30 + i * 22, w * .53, 46 + i * 22), fill='#d3e6ea') for i in range(9)]; d.rectangle((0, 0, w, h), outline='#cfd8da', width=6)
put('xray', 200, 240, xray, .1)
def world(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#9fc0c8')
    for x, y, r in [(80, 70, 44), (110, 150, 30), (205, 70, 34), (215, 130, 36), (290, 70, 58), (330, 165, 24)]: d.polygon([(x + math.cos(a / 9 * 6.28) * r * R.uniform(.6, 1.2), y + math.sin(a / 9 * 6.28) * r * R.uniform(.6, 1.1)) for a in range(9)], fill=R.choice(['#c9b06a', '#a9b56a', '#c98f62']))
    d.rectangle((0, 0, w, h), outline='#5c4630', width=7)
put('world', 380, 220, world)
def glassart(cols):
    def p(d, w, h, im):
        d.rectangle((0, 0, w, h), fill='#141210'); n = 6
        for i in range(n):
            for j in range(12):
                x0, y0 = 8 + i * (w - 16) / n, 8 + j * (h - 16) / 12; q = R.choice(cols); o = R.uniform(-3, 3); d.polygon([(x0 + 3, y0 + 3), (x0 + (w - 16) / n - 3, y0 + 3 + o), (x0 + (w - 16) / n - 3 - o, y0 + (h - 16) / 12 - 3), (x0 + 3 + o, y0 + (h - 16) / 12 - 3)], fill=q)
        d.rectangle((w * .44, h * .18, w * .56, h * .82), fill='#f3dfa0'); d.rectangle((w * .22, h * .32, w * .78, h * .41), fill='#f3dfa0')
    return p
put('stained1', 160, 400, glassart(['#8e2430', '#28538c', '#c98a28', '#3a7a56', '#6a3a86']), .15)
put('stained2', 160, 400, glassart(['#28538c', '#2f8a94', '#d9b34a', '#7a2a58', '#456ab0']), .15)
def spines(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#17120e'); x = 0
    while x < w: k = R.randint(9, 22); t = R.randint(0, 34); c = R.choice(['#6e2a22', '#2c4a5c', '#59643a', '#7a6236', '#3c3450', '#8a8270', '#2a2a2a']); d.rectangle((x, t, x + k - 2, h), fill=c); d.rectangle((x + 2, t + 18, x + k - 4, t + 24), fill='#d9c58a'); x += k
put('books', 512, 128, spines, .3)
def stock(shape):
    def p(d, w, h, im):
        d.rectangle((0, 0, w, h), fill='#12100e'); x = 3
        while x < w - 20:
            if R.random() < .2: x += R.randint(20, 60); continue
            k = 24 if shape == 'can' else R.randint(30, 52); t = 60 if shape == 'can' else R.randint(6, 40); c = R.choice(['#b3322a', '#d9a832', '#2f6a8a', '#4a7a3a', '#d8d2c0', '#c96a2a', '#6a3a6a'])
            d.rectangle((x, t, x + k, h), fill=c); d.rectangle((x + 3, t + (h - t) * .35, x + k - 3, t + (h - t) * .65), fill='#f1ead6'); d.line((x + 1, t, x + 1, h), fill='#e9e4da', width=2); d.rectangle((x + k - 4, t, x + k, h), fill='#2a2522')
            if shape == 'can': d.rectangle((x, t, x + k, t + 5), fill='#b9b9b4')
            x += k + 3
    return p
put('cans', 512, 128, stock('can'), .3); put('boxes', 512, 128, stock('box'), .3)
def meds(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#d8dedb'); x = 6
    while x < w - 24: k = R.randint(14, 26); t = R.randint(30, 80); c = R.choice(['#7a3f1a', '#e8ece8', '#4d86a0', '#b9552f']); d.rounded_rectangle((x, t, x + k, h - 2), 4, fill=c); d.rectangle((x + 2, t - 9, x + k - 2, t + 3), fill='#f4f4f0'); d.rectangle((x + 2, t + 18, x + k - 2, t + 34), fill='#f6f3e6'); x += k + R.randint(3, 16)
put('meds', 256, 128, meds, .2)
put('crt', 128, 100, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill='#07140c'), [d.text((8, 6 + i * 11), t, font=font(11, 'mono'), fill='#5fe08a') for i, t in enumerate(['> 911 QUEUE: 214', '> UNIT 4 NO REPLY', '> UNIT 7 NO REPLY', '> EVAC ROUTE CLOSED', '> _'])]), 0)
def static(d, w, h, im): [d.point((x, y), fill=(k := R.randint(30, 190), k, k)) for x in range(w) for y in range(h)]
put('static', 128, 96, static, 0)
put('paper', 160, 200, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill='#d2cbb6'), text(d, 80, 20, 'THE ASHGROVE HERALD', 22, '#222', 'serif', maxw=150), text(d, 80, 52, 'ROADS CLOSED', 30, '#1a1a1a', 'serif', maxw=150), d.rectangle((14, 74, 146, 130), fill='#77736a'), [d.line((14, y, 74, y), fill='#77736a', width=2) for y in range(140, 194, 7)], [d.line((86, y, 146, y), fill='#77736a', width=2) for y in range(140, 194, 7)]))
put('hazard', 256, 40, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill='#d8a21c'), [d.polygon([(x, 0), (x + 20, 0), (x, 40), (x - 20, 40)], fill='#191816') for x in range(0, 300, 40)]))
put('tape', 512, 32, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill='#e2b51e'), [text(d, 80 + i * 175, 17, 'DO NOT CROSS', 24, '#191816') for i in range(3)]), .2)
put('flag', 200, 120, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill='#24406a'), d.rectangle((0, h * .36, w, h * .64), fill='#e3dcc6'), d.regular_polygon((w / 2, h / 2, 34), 6, fill='#c9a23a')))
def graf(t, col):
    def p(d, w, h, im):
        f = font(int(h * .62)); 
        while d.textlength(t, font=f) > w * .92: f = font(f.size - 2)
        for k in range(3): d.text((w / 2 + R.uniform(-3, 3), h / 2 + R.uniform(-3, 3)), t, font=f, fill=(*col, 215), anchor='mm')
        for _ in range(9): x = R.uniform(w * .1, w * .9); d.line((x, h * .6, x, h * R.uniform(.7, .98)), fill=(*col, 215), width=3)
    return p
for n, t, c in [('graf1', 'THEY COME AT NIGHT', (122, 16, 12)), ('graf2', 'GOD LEFT', (20, 18, 18)), ('graf3', 'NO SAFE PLACE', (120, 14, 10)), ('graf4', 'ALIVE INSIDE', (210, 205, 190))]: put(n, 460, 120, graf(t, c), 0, (0, 0, 0, 0))
# ---- blood ----
def splat(kind):
    def p(d, w, h, im):
        m = Image.new('L', (w, h), 0); q = ImageDraw.Draw(m); cx, cy = w / 2, h / 2
        if kind == 'pool':
            for _ in range(70): a, r = R.random() * 6.28, R.random() ** .6 * w * .3; s = R.uniform(8, w * .16); q.ellipse((cx + math.cos(a) * r - s, cy + math.sin(a) * r - s, cx + math.cos(a) * r + s, cy + math.sin(a) * r + s), fill=255)
            for _ in range(80): a, r = R.random() * 6.28, R.uniform(.3, .48) * w; s = R.uniform(1, 6); q.ellipse((cx + math.cos(a) * r - s, cy + math.sin(a) * r - s, cx + math.cos(a) * r + s, cy + math.sin(a) * r + s), fill=230)
        if kind == 'spray':
            for _ in range(260): t = R.random() ** 1.6; x, y = w * (.08 + .86 * t), h * (.5 + R.gauss(0, .06 + .2 * t)); s = R.uniform(1, 13) * (1.15 - t); q.ellipse((x - s * 1.6, y - s, x + s * 1.6, y + s), fill=R.randint(170, 255))
        if kind == 'drag':
            for i in range(26): y = h * R.uniform(.2, .8); q.line([(w * k / 12, y + math.sin(k * .8 + i) * 5) for k in range(R.randint(0, 3), R.randint(7, 13))], fill=R.randint(80, 230), width=R.randint(2, 9))
        if kind == 'hand':
            q.ellipse((w * .3, h * .45, w * .72, h * .8), fill=240)
            for i in range(4): x = w * (.34 + i * .11); q.line((x, h * .5, x + (i - 1.5) * 5, h * (.2 + abs(i - 1.5) * .05)), fill=235, width=int(w * .075))
            q.line((w * .36, h * .66, w * .18, h * .5), fill=235, width=int(w * .08)); [q.line((w * (.36 + i * .1), h * .78, w * (.36 + i * .1), h * R.uniform(.85, .99)), fill=190, width=3) for i in range(4)]
        if kind == 'run':
            for _ in range(9): x = R.uniform(w * .1, w * .9); l = R.uniform(.3, .95) * h; s = R.uniform(3, 8); q.line((x, 0, x, l), fill=220, width=int(s)); q.ellipse((x - s * .8, l - s, x + s * .8, l + s), fill=235)
            q.rectangle((0, 0, w, h * .08), fill=235)
        m = m.filter(ImageFilter.GaussianBlur(1.3)); n = Image.effect_noise((w // 3, h // 3), 60).resize((w, h), 3)
        c = Image.merge('RGB', (n.point(lambda v: 46 + v // 5), n.point(lambda v: 5 + v // 40), n.point(lambda v: 4 + v // 48))); im.paste(c, (0, 0)); im.putalpha(m)
    return p
for n, k, w, h in [('pool1', 'pool', 220, 220), ('pool2', 'pool', 220, 220), ('spray', 'spray', 256, 200), ('drag', 'drag', 320, 110), ('hand', 'hand', 110, 120), ('run', 'run', 200, 150)]: put(n, w, h, splat(k), 0, (0, 0, 0, 0))
pack()
json.dump(regions, open('regions.json', 'w'))
sheet.save('/tmp/ashgrove_signs.png'); print(cur, row, len(regions))
sheet.save('../../src/assets/surfaces/ashgrove_signs.webp', quality=88)
bg = Image.new('RGBA', (S, S), (90, 120, 130, 255)); bg.alpha_composite(sheet); bg.convert('RGB').resize((1280, 1280)).save('/tmp/signs.jpg')
