"""Compose README images for A14 Pomodoro from unedited application captures.

Usage: python build_images.py [capture folder] [output folder]
Defaults: screenshots/readme-captures and this folder. Needs Pillow.
See screenshots/readme-captures/manifest.json.

Captures come from the current source run in an isolated fictional profile.
They are only cropped, scaled, given rounded corners and placed on a backdrop.
Pixels inside application windows are not edited.
"""
import sys, os
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "..", "screenshots", "readme-captures")
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE
os.makedirs(OUT, exist_ok=True)

NAVY = (14, 16, 21)          # Neutral Pro Dark canvas (#0E1015)
NAVY_DEEP = (8, 10, 15)      # Deep obsidian (#080A0F)
ROSE = (244, 63, 94)         # #F43F5E Rose Crimson accent
ROSE_DEEP = (190, 18, 60)    # #BE123C Light-mode deep rose
IVORY = (248, 249, 251)      # Clean neutral card backdrop
SAND = (238, 240, 244)       # Soft cool slate backdrop top
SAND2 = (227, 231, 238)      # Soft cool slate backdrop bottom
DARK_CARD = (20, 23, 31)     # Dark tile fill for dark-first grids
DARK_LINE = (42, 48, 61)     # Subtle border for dark windows (#2A303D)
LINE = (212, 217, 226)       # Subtle border for light cards
MUTED = (75, 85, 99)


def pick_font(*candidates):
    for p in candidates:
        ep = os.path.expanduser(p)
        if os.path.exists(ep):
            return ep
    raise FileNotFoundError(f"No usable font found in {candidates}")


FONT = pick_font(r"C:\Windows\Fonts\seguisb.ttf", "~/.fonts/selawksb.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
FONT_REG = pick_font(r"C:\Windows\Fonts\segoeui.ttf", "~/.fonts/selawk.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")


def src(name):
    return Image.open(os.path.join(SRC, name)).convert("RGBA")


def rounded(im, r, border=None, bw=2):
    im = im.convert("RGBA")
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    mask = ImageChops.multiply(mask, im.getchannel("A"))
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    if border:
        ImageDraw.Draw(out).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, outline=border, width=bw)
    return out


def fit(im, w=None, h=None):
    if w and h:
        s = min(w / im.width, h / im.height)
    elif w:
        s = w / im.width
    else:
        s = h / im.height
    return im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)


def shadow(canvas, box, r, blur=28, alpha=80, offset=(0, 14)):
    x0, y0, x1, y1 = box
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle(
        (x0 + offset[0], y0 + offset[1], x1 + offset[0], y1 + offset[1]), r, fill=(6, 10, 18, alpha)
    )
    canvas.alpha_composite(layer.filter(ImageFilter.GaussianBlur(blur)))


def place(canvas, im, xy, r, border=None, sh=True, bw=2, **kw):
    if sh:
        shadow(canvas, (xy[0], xy[1], xy[0] + im.width, xy[1] + im.height), r, **kw)
    canvas.alpha_composite(rounded(im, r, border, bw=bw), xy)


def backdrop(w, h, top, bottom, r=44):
    grad = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(grad)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,))
    return rounded(grad, r)


def save(im, name):
    path = os.path.join(OUT, name)
    im.convert("RGBA").save(path, optimize=True)
    print(name, im.size, os.path.getsize(path))


def panel(name):
    return src(name)


def hero():
    W, H = 2400, 1480
    c = backdrop(W, H, (24, 28, 38), NAVY_DEEP)
    ring = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ring)
    d.arc((1500, -560, 2700, 640), 0, 360, fill=(255, 255, 255, 16), width=26)
    d.arc((1500, -560, 2700, 640), 270, 360, fill=ROSE + (170,), width=26)
    c.alpha_composite(ring)
    home = fit(src("home-dark.png"), w=1720)
    place(c, home, (96, 140), 24, border=DARK_LINE, blur=42, alpha=140, offset=(0, 24))
    p = fit(panel("panel-circular-dark.png"), w=460)
    place(c, p, (1845, 515), 34, border=DARK_LINE, blur=38, alpha=160, offset=(0, 22))
    save(c, "hero.png")


def modes():
    W, H = 2400, 1000
    c = backdrop(W, H, SAND, SAND2)
    f = ImageFont.truetype(FONT, 44)
    d = ImageDraw.Draw(c)
    q = fit(src("quick.png"), w=1060)
    h = fit(src("home-dark.png"), w=1060)
    for i, (im, label) in enumerate(((q, "Quick Mode"), (h, "Full Mode"))):
        x = 100 + i * (1060 + 80)
        d.ellipse((x, 72, x + 24, 96), fill=ROSE if i == 0 else NAVY)
        d.text((x + 40, 52), label, font=f, fill=NAVY)
        place(c, im, (x, 146), 20, border=DARK_LINE, blur=26, alpha=65)
    save(c, "modes.png")


def timers():
    W, H = 2400, 900
    c = backdrop(W, H, SAND, SAND2)
    items = [
        (fit(panel("panel-digital.png"), w=540), "Digital"),
        (fit(panel("panel-circular-dark.png"), h=610), "Circular"),
        (fit(panel("panel-circular-light.png"), h=610), "Circular, light theme"),
        (fit(panel("panel-rest.png"), h=610), "Rest countdown"),
    ]
    gap = 64
    total = sum(i.width for i, _ in items) + gap * (len(items) - 1)
    x = (W - total) // 2
    f = ImageFont.truetype(FONT_REG, 36)
    d = ImageDraw.Draw(c)
    for im, label in items:
        y = (H - 96 - im.height) // 2 + 12
        is_light = "light" in label
        place(c, im, (x, y), 30, border=LINE if is_light else DARK_LINE, sh=True, blur=26, alpha=70)
        tw = d.textlength(label, font=f)
        d.text((x + (im.width - tw) / 2, H - 96), label, font=f, fill=MUTED)
        x += im.width + gap
    save(c, "timers.png")


def tile(c, d, box, n, label, sub, fonts):
    fnum, flab, fsub = fonts
    tx, ty, tw, th = box
    d.rounded_rectangle((tx, ty, tx + tw, ty + th), 30, fill=IVORY + (255,), outline=LINE, width=2)
    d.ellipse((tx + 44, ty + 42, tx + 108, ty + 106), fill=NAVY)
    nw = d.textlength(n, font=fnum)
    d.text((tx + 76 - nw / 2, ty + 46), n, font=fnum, fill=IVORY)
    d.text((tx + 132, ty + 38), label, font=flab, fill=NAVY)
    lw = d.textlength(label, font=flab)
    d.text((tx + 132 + lw + 24, ty + 52), sub, font=fsub, fill=MUTED)
    return tx, ty, tw, th


def workflow():
    W = 2400
    pad, gap = 60, 60
    TW, TH = (W - pad * 2 - gap) // 2, 900
    RH = 640
    H = pad * 2 + TH * 2 + RH + gap * 2
    c = backdrop(W, H, SAND, SAND2)
    d = ImageDraw.Draw(c)
    fonts = (ImageFont.truetype(FONT, 38), ImageFont.truetype(FONT, 48), ImageFont.truetype(FONT_REG, 34))
    # Exact unclipped crops verified against 2880x2000 & 1920x3000 2x captures:
    plan = src("home-dark.png").crop((480, 96, 1254, 922))
    recall = src("recall-narrow.png").crop((68, 170, 1852, 1685))
    log = src("log-narrow.png").crop((16, 180, 1904, 1540))
    rest = src("rest.png").crop((780, 620, 2100, 1420))
    tiles = [
        ("1", "Plan", "Subject, timer and optional goal", plan, 24),
        ("2", "Focus", "Floating timer beside your work", panel("panel-circular-dark.png"), 34),
        ("3", "Recall", "Write what you remember first", recall, 24),
        ("4", "Reflect", "A short, optional session log", log, 24),
    ]
    for i, (n, label, sub, im, r) in enumerate(tiles):
        tx = pad + (i % 2) * (TW + gap)
        ty = pad + (i // 2) * (TH + gap)
        tile(c, d, (tx, ty, TW, TH), n, label, sub, fonts)
        area_w, area_h = TW - 110, TH - 200
        im = fit(im, w=area_w, h=area_h)
        x = tx + (TW - im.width) // 2
        y = ty + 148 + (area_h - im.height) // 2
        place(c, im, (x, y), r, border=DARK_LINE, blur=20, alpha=60, offset=(0, 10))
    ty = pad + 2 * (TH + gap)
    tw = W - pad * 2
    tile(c, d, (pad, ty, tw, RH), "5", "Rest", "Timed break, recorded separately from focus", fonts)
    a = fit(rest, h=RH - 190)
    b = fit(panel("panel-rest.png"), h=RH - 190)
    total = a.width + 90 + b.width
    x = pad + (tw - total) // 2
    y = ty + 148
    place(c, a, (x, y), 24, border=DARK_LINE, blur=20, alpha=60, offset=(0, 10))
    place(c, b, (x + a.width + 90, y), 34, border=DARK_LINE, blur=20, alpha=70, offset=(0, 10))
    save(c, "workflow.png")


def themes():
    W, H = 2400, 1480
    dark = fit(src("home-dark.png"), w=2200)
    light = fit(src("home-light.png"), w=2200)
    mask = Image.new("L", dark.size, 0)
    ImageDraw.Draw(mask).polygon([(1280, 0), (dark.width, 0), (dark.width, dark.height), (960, dark.height)], fill=255)
    merged = dark.copy()
    merged.paste(light, (0, 0), mask)
    ImageDraw.Draw(merged).line([(1280, 0), (960, dark.height)], fill=ROSE + (255,), width=6)
    c = backdrop(W, H, SAND, SAND2)
    merged = merged.crop((0, 0, merged.width, min(merged.height, H - 200)))
    place(c, merged, (100, 100), 24, border=DARK_LINE, blur=30, alpha=65)
    save(c.crop((0, 0, W, merged.height + 200)), "themes.png")


def theme_gallery():
    # Show the Theme mode + full swatch card for both Neutral Pro Dark (main) and Neutral Pro Light.
    dark_raw = src("theme-gallery-darkslot.png")
    light_raw = src("theme-gallery.png")
    # Crop cleanly around the Theme section (excluding the App Icon card below, keeping full breathing room)
    dark_card = ImageOps.expand(dark_raw.crop((0, 0, dark_raw.width, 1055)).convert("RGB"), 28, fill=(14, 16, 21))
    light_card = ImageOps.expand(light_raw.crop((0, 0, light_raw.width, 1055)).convert("RGB"), 28, fill=(245, 246, 248))
    W = 2400
    pad = 80
    w = W - pad * 2
    a, b = fit(dark_card, w=w), fit(light_card, w=w)
    f = ImageFont.truetype(FONT, 42)
    H = pad + 70 + a.height + 70 + 70 + b.height + pad
    c = backdrop(W, H, SAND, SAND2)
    d = ImageDraw.Draw(c)
    y = pad
    for im, label, dot, bdr in (
        (a, "17 dark themes", ROSE, DARK_LINE),
        (b, "12 light themes", ROSE_DEEP, LINE),
    ):
        d.ellipse((pad, y + 14, pad + 24, y + 38), fill=dot)
        d.text((pad + 40, y - 6), label, font=f, fill=NAVY)
        y += 70
        place(c, im, (pad, y), 24, border=bdr, blur=24, alpha=55)
        y += im.height + 70
    save(c, "theme-gallery.png")


def history():
    W, H = 2400, 1460
    sessions = src("history.png").crop((450, 72, 2880, 1920))
    review = src("history-review.png").crop((486, 290, 2830, 1420))
    c = backdrop(W, H, SAND, SAND2)
    s = fit(sessions, w=1560)
    place(c, s, (70, 96), 22, border=DARK_LINE, blur=28, alpha=65)
    rv = fit(review, w=940)
    place(c, rv, (W - 70 - rv.width, 760), 22, border=DARK_LINE, blur=36, alpha=110, offset=(0, 18))
    save(c, "history.png")


def framed(name, out, box=None, width=2200, pad=0, border=DARK_LINE):
    im = src(name)
    if box:
        im = im.crop(box)
    if pad:
        im = ImageOps.expand(im.convert("RGB"), pad, fill=im.convert("RGB").getpixel((4, 4)))
    im = fit(im, w=width)
    save(rounded(im, 26, border=border, bw=3), out)


hero()
modes()
timers()
workflow()
themes()
theme_gallery()
history()
framed("stats-tall.png", "stats.png", box=(450, 72, 2880, 3130), width=2200)
framed("learn.png", "learn.png", box=(520, 92, 2780, 1790), width=1900)
framed("privacy.png", "privacy.png", width=2000, pad=28)
framed("backup-done.png", "backup.png", width=2000, pad=28)
