"""Round logos in trade/logos/ (owner, 30 Dec 2026: the real logo of every stock and coin, in its own colours; before that the companies were one-colour signs on a disc).
Every picture stands in the app itself, the phone asks no other site. The logos stay trademarks of their owners and only name the company. Sources per name: trade/logos/SOURCES.md
Run:  python3 logos.py <folder with source pictures T.png>     writes T.webp (96 px, a disc) and prints the list for LGS in trade/index.html
A name is left out (it gets the grey badge with its letters) when only a cut piece of the logo, an old logo or another firm of the same name was found."""
import os, sys
from PIL import Image, ImageDraw
S = 96; Q = 4 * S; O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'logos')


def disc(im):
    """The logo whole inside a disc: white behind it, or its own colour when the picture is a filled tile."""
    im = im.convert('RGBA'); w, h = im.size; c = [im.getpixel(p) for p in ((1, 1), (w - 2, 1), (1, h - 2), (w - 2, h - 2))]
    tile = all(p[3] > 250 for p in c) and all(max(abs(a - b) for a, b in zip(c[0], p)) < 12 for p in c)
    if tile:      # a filled tile whose sign is cut out (see-through) needs the white behind it
        n = sum(im.getchannel('A').histogram()[:40]); tile = n < w * h * .01
    bg = c[0][:3] if tile else (255, 255, 255)
    im = im.crop(im.getbbox()); a = im.getchannel('A'); w, h = im.size; r = 0; px = a.load()
    for y in range(0, h):      # the furthest painted point from the middle decides the size, so nothing is cut by the edge
        for x in range(0, w):
            if px[x, y] > 40: r = max(r, ((x - w / 2) ** 2 + (y - h / 2) ** 2) ** .5)
    full = not tile and abs(w - h) <= 3 and r <= w / 2 * 1.04      # it is a disc already
    wide = not tile and w > 2 * h      # a written name is small in a disc: it gets nearly the whole width
    k = Q / 2 * (1 if full else .74 if tile and max(w, h) else .94 if wide else .8) / (w / 2 if tile or full else r)
    if tile: k = Q / 2 / (((w / 2) ** 2 + (h / 2) ** 2) ** .5) * 1.18
    im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS); o = Image.new('RGBA', (Q, Q), bg + (255,)); o.alpha_composite(im, ((Q - im.width) // 2, (Q - im.height) // 2)) if im.width <= Q else o.alpha_composite(im.crop(((im.width - Q) // 2, (im.height - Q) // 2, (im.width + Q) // 2, (im.height + Q) // 2)))
    m = Image.new('L', (Q, Q), 0); ImageDraw.Draw(m).ellipse((0, 0, Q - 1, Q - 1), fill=255); o.putalpha(m); return o.resize((S, S), Image.LANCZOS)


if __name__ == '__main__':
    done = []
    for f in sorted(os.listdir(sys.argv[1])):
        if f.endswith('.png'): disc(Image.open(os.path.join(sys.argv[1], f))).save(f'{O}/{f[:-4]}.webp', quality=88, method=6); done.append(f[:-4])
    print(len(done), ' '.join(done))
