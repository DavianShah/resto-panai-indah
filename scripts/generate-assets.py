"""Generate all pixel assets programmatically, one shared palette (docs/05).
Deterministic; rerun to regenerate. AI/programmatic generation noted in CREDITS.md.
"""
from PIL import Image, ImageDraw
import os
OUT = "public/assets"
os.makedirs(OUT, exist_ok=True)
PAL = {
    "merah": (168, 38, 29), "emas": (229, 168, 35), "hitam": (35, 26, 22),
    "krem": (246, 235, 211), "hijau": (79, 122, 53), "kayu": (106, 74, 46),
    "kulit": (201, 138, 90), "kulit2": (184, 122, 78), "kulit3": (214, 154, 104),
    "biru": (46, 95, 122), "ungu": (122, 79, 158), "toska": (46, 122, 106),
    "oranye": (184, 92, 46), "pink": (138, 46, 79), "putih": (255, 248, 230),
    "abu": (120, 110, 100), "langit": (135, 181, 214), "tanah": (154, 106, 66),
}

def person_frame(d, ox, oy, shirt, skin, hair=PAL["hitam"], skirt=False, hijab=None, leg=0):
    # head
    if hijab:
        d.rectangle([ox+8, oy+1, ox+23, oy+15], fill=hijab)
        d.rectangle([ox+11, oy+4, ox+20, oy+13], fill=skin)
    else:
        d.rectangle([ox+10, oy+2, ox+21, oy+13], fill=skin)
        d.rectangle([ox+10, oy+2, ox+21, oy+5], fill=hair)
    d.point([(ox+13, oy+9), (ox+18, oy+9)], fill=PAL["hitam"])
    # body
    d.rectangle([ox+8, oy+14, ox+23, oy+24], fill=shirt)
    d.rectangle([ox+6, oy+15, ox+7, oy+22], fill=skin)
    d.rectangle([ox+24, oy+15, ox+25, oy+22], fill=skin)
    if skirt:
        d.polygon([(ox+8, oy+24), (ox+23, oy+24), (ox+25, oy+31), (ox+6, oy+31)], fill=shirt)
    else:
        off = [0, 2, 0, -2][leg % 4]
        d.rectangle([ox+9+off, oy+25, ox+13+off, oy+31], fill=PAL["hitam"])
        d.rectangle([ox+18-off, oy+25, ox+22-off, oy+31], fill=PAL["hitam"])

def sheet(name, shirt, skin, **kw):
    img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for row in range(4):        # directions
        for col in range(4):    # walk frames
            person_frame(d, col*32, row*32, shirt, skin, leg=col, **kw)
    img.save(f"{OUT}/{name}.png")

sheet("chr-player", PAL["merah"], PAL["kulit"])
sheet("chr-amak", PAL["hijau"], PAL["kulit2"], skirt=True, hijab=PAL["krem"])
sheet("chr-uni", PAL["emas"], PAL["kulit3"], skirt=True, hijab=PAL["merah"])
sheet("chr-dajon", PAL["biru"], PAL["kulit2"])
for i, shirt in enumerate([PAL["ungu"], PAL["toska"], PAL["oranye"], PAL["hijau"], PAL["pink"]], 1):
    sheet(f"chr-customer-{i}", shirt, PAL["kulit"])

def bg(name, night=False, market=False):
    img = Image.new("RGB", (640, 360), (43, 53, 80) if night else PAL["langit"])
    d = ImageDraw.Draw(img)
    d.rectangle([0, 220, 640, 360], fill=PAL["tanah"])
    for x in range(0, 640, 64):
        d.line([(x, 220), (x-30, 360)], fill=(130, 88, 54), width=3)
    if market:
        for i, c in enumerate([PAL["merah"], PAL["emas"], PAL["hijau"], PAL["biru"]]):
            x = 30 + i*155
            d.polygon([(x, 90), (x+70, 40), (x+140, 90)], fill=c)
            d.rectangle([x+10, 90, x+130, 210], fill=PAL["kayu"])
            for j in range(6):
                d.ellipse([x+18+j*18, 150, x+32+j*18, 164], fill=[PAL["merah"], PAL["emas"], PAL["hijau"]][j % 3])
    else:
        d.rectangle([70, 60, 570, 230], fill=PAL["krem"])
        d.polygon([(50, 70), (320, 10), (590, 70)], fill=PAL["merah"])
        d.rectangle([70, 60, 570, 92], fill=PAL["hijau"])
        d.text((320, 76), "RESTO PANAI INDAH", fill=PAL["krem"], anchor="mm")
        # etalase with rendang trays
        d.rectangle([130, 150, 510, 225], fill=PAL["kayu"], outline=PAL["hitam"], width=3)
        d.rectangle([130, 128, 510, 152], fill=(191, 227, 234), outline=PAL["hitam"], width=2)
        for i, c in enumerate([PAL["merah"], PAL["emas"], PAL["oranye"], PAL["hijau"], PAL["ungu"]]):
            x = 150 + i*72
            d.ellipse([x, 132, x+52, 150], fill=PAL["putih"], outline=PAL["abu"])
            d.ellipse([x+8, 135, x+44, 147], fill=c)
        for x in (95, 545):
            d.rectangle([x, 100, x+34, 170], fill=PAL["biru"], outline=PAL["hitam"])
    img.save(f"{OUT}/{name}.png")

bg("bg-warung"); bg("bg-pasar", market=True)

def icon(name, draw_fn, size=32):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img); draw_fn(d, size); img.save(f"{OUT}/{name}.png")

def plate(color):
    def f(d, s):
        d.ellipse([2, 8, s-3, s-6], fill=PAL["putih"], outline=PAL["abu"], width=2)
        d.ellipse([8, 12, s-9, s-11], fill=color)
        d.ellipse([12, 10, 18, 15], fill=PAL["emas"])
    return f
icon("icon-rendang", plate((110, 52, 30)))
icon("icon-ayam-pop", plate((232, 200, 150)))
icon("icon-gulai-ikan", plate((220, 160, 60)))
icon("icon-dendeng", plate(PAL["merah"]))
icon("icon-telur-dadar", plate(PAL["emas"]))
def simple(color, shape):
    def f(d, s):
        if shape == "circle": d.ellipse([3, 3, s-4, s-4], fill=color, outline=PAL["hitam"])
        elif shape == "heart":
            d.ellipse([2, 3, 9, 10], fill=color); d.ellipse([7, 3, 14, 10], fill=color)
            d.polygon([(2, 7), (14, 7), (8, 15)], fill=color)
        else: d.rectangle([3, 3, s-4, s-4], fill=color, outline=PAL["hitam"])
    return f
icon("icon-hunger", simple(PAL["emas"], "circle"), 16)
icon("icon-energy", simple(PAL["hijau"], "rect"), 16)
icon("icon-mood", simple(PAL["merah"], "heart"), 16)
icon("icon-health", simple(PAL["pink"], "heart"), 16)
icon("icon-money", simple(PAL["emas"], "circle"), 16)
icon("icon-reputation", simple(PAL["ungu"], "circle"), 16)

def portrait(name, skin, hijab, expr):
    img = Image.new("RGBA", (96, 96), PAL["krem"] + (255,))
    d = ImageDraw.Draw(img)
    if hijab:
        d.rectangle([18, 6, 78, 80], fill=hijab)
        d.ellipse([30, 18, 66, 62], fill=skin)
    else:
        d.ellipse([28, 14, 68, 64], fill=skin)
        d.rectangle([28, 12, 68, 26], fill=PAL["hitam"])
    d.ellipse([38, 36, 44, 42], fill=PAL["hitam"]); d.ellipse([52, 36, 58, 42], fill=PAL["hitam"])
    if expr == "happy": d.arc([40, 44, 56, 60], 10, 170, fill=PAL["hitam"], width=3)
    elif expr == "upset": d.arc([40, 52, 56, 66], 190, 350, fill=PAL["hitam"], width=3)
    else: d.line([(42, 54), (54, 54)], fill=PAL["hitam"], width=3)
    d.rectangle([24, 78, 72, 96], fill=PAL["merah"])
    img.save(f"{OUT}/{name}.png")

for expr in ("neutral", "happy", "upset"):
    portrait(f"portrait-amak-{expr}", PAL["kulit2"], PAL["krem"], expr)
    portrait(f"portrait-uni-{expr}", PAL["kulit3"], PAL["merah"], expr)
    portrait(f"portrait-dajon-{expr}", PAL["kulit2"], None, expr)
print("assets:", len(os.listdir(OUT)))
