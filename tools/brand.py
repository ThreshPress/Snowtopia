#!/usr/bin/env python3
"""Snowtopia brand art (v0.20): the snowball buddy mascot, the app icon and the wordmark, written as plain SVG
(no fonts needed: the wordmark's letters are Poppins Bold outlines, an OFL font, turned into paths here).
Run: python3 tools/brand.py   -> assets/brand/*.svg and client/js/ui/brand.js (the same art for the game's
title screen). Then node tools/brand-png.mjs renders the PNG icons."""
import math, os, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'brand')
os.makedirs(OUT, exist_ok=True)

NAVY = '#1b2552'

def mascot_defs(p):
    """Gradients the mascot uses; p prefixes the ids so several copies can share a page."""
    return f'''
  <radialGradient id="{p}ball" cx="0.36" cy="0.3" r="0.8">
    <stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#f1f8ff"/>
    <stop offset="0.8" stop-color="#c9e2fb"/><stop offset="1" stop-color="#94bdea"/>
  </radialGradient>
  <linearGradient id="{p}hat" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ff5a68"/><stop offset="1" stop-color="#c81f3c"/>
  </linearGradient>
  <radialGradient id="{p}pom" cx="0.38" cy="0.32" r="0.75">
    <stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#f3f7ff"/><stop offset="1" stop-color="#c5d8ef"/>
  </radialGradient>
  <radialGradient id="{p}cheek" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#ff8fa6" stop-opacity="0.85"/><stop offset="1" stop-color="#ff8fa6" stop-opacity="0"/>
  </radialGradient>'''

def mascot(p, cx, cy, r, streaks=True):
    """The snowball buddy: a round snowball with a big grin, rosy cheeks and a red knit beanie with a
    snowflake and a pom-pom, flying left to right (speed streaks behind). Centre cx,cy, radius r."""
    s = r / 300.0
    out = [f'<g transform="translate({cx} {cy}) scale({s:.5f})">']
    if streaks:
        # speed streaks and puffs of snow behind it
        for (y, x0, x1, w, o) in [(-120, -620, -330, 34, 0.55), (-10, -700, -345, 44, 0.75), (105, -600, -320, 34, 0.55)]:
            out.append(f'<line x1="{x0}" y1="{y}" x2="{x1}" y2="{y}" stroke="#ffffff" stroke-opacity="{o}" stroke-width="{w}" stroke-linecap="round"/>')
        for (x, y, rr, o) in [(-390, -200, 26, 0.7), (-460, 190, 20, 0.6), (-300, 215, 16, 0.5), (-520, 50, 14, 0.5)]:
            out.append(f'<circle cx="{x}" cy="{y}" r="{rr}" fill="#ffffff" fill-opacity="{o}"/>')
    # the snowball, its soft shadow side and a little snow texture
    out.append(f'<circle cx="0" cy="0" r="300" fill="url(#{p}ball)" stroke="#5f8fd0" stroke-opacity="0.45" stroke-width="10"/>')
    out.append('<path d="M -250 170 A 300 300 0 0 0 250 170 A 330 330 0 0 1 -250 170 Z" fill="#a9cbef" fill-opacity="0.35"/>')
    for (x, y, rr) in [(-180, -60, 16), (190, 40, 12), (-120, 210, 14), (130, 210, 10), (220, -120, 11), (-235, 90, 9)]:
        out.append(f'<circle cx="{x}" cy="{y}" r="{rr}" fill="#cfe4fa" fill-opacity="0.9"/>')
    out.append('<ellipse cx="-110" cy="-150" rx="70" ry="38" transform="rotate(-30 -110 -150)" fill="#ffffff" fill-opacity="0.9"/>')
    # face: eyes looking ahead (to the right), brows up, cheeks, a big open grin
    for (x, y) in [(-70, 20), (100, 15)]:
        out.append(f'<ellipse cx="{x}" cy="{y}" rx="34" ry="46" fill="{NAVY}"/>')
        out.append(f'<circle cx="{x + 11}" cy="{y - 17}" r="13" fill="#ffffff"/><circle cx="{x - 10}" cy="{y + 16}" r="6" fill="#ffffff" fill-opacity="0.8"/>')
    out.append(f'<path d="M -110 -52 Q -72 -78 -36 -56" fill="none" stroke="{NAVY}" stroke-width="15" stroke-linecap="round"/>')
    out.append(f'<path d="M 66 -60 Q 102 -82 138 -58" fill="none" stroke="{NAVY}" stroke-width="15" stroke-linecap="round"/>')
    out.append(f'<ellipse cx="-150" cy="100" rx="58" ry="40" fill="url(#{p}cheek)"/><ellipse cx="190" cy="92" rx="54" ry="38" fill="url(#{p}cheek)"/>')
    out.append(f'<path d="M -60 92 Q 20 104 110 86 Q 100 200 30 202 Q -50 202 -60 92 Z" fill="{NAVY}"/>')
    out.append('<path d="M -18 168 Q 30 140 78 166 Q 62 198 28 199 Q -6 198 -18 168 Z" fill="#ff7a8f"/>')
    out.append('<path d="M -44 100 Q 22 110 94 96 L 90 118 Q 22 128 -40 120 Z" fill="#ffffff"/>')
    # the beanie, tipped back a little: knit dome, ribbed cuff, snowflake, pom-pom
    out.append('<g transform="rotate(-10 0 -220)">')
    out.append(f'<path d="M -232 -150 C -230 -330 -90 -420 10 -420 C 120 -420 236 -330 232 -150 Z" fill="url(#{p}hat)"/>')
    for x in (-150, -75, 0, 75, 150):
        out.append(f'<path d="M {x} -160 C {x * 0.9} -260 {x * 0.6} -360 {x * 0.3} -405" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="16" stroke-linecap="round"/>')
    # snowflake on the front
    fx, fy = 10, -280
    for k in range(3):
        a = k * 60
        # an arm each way, each with a little V of branches opening outward (a proper snowflake, not a web)
        out.append(f'<g transform="translate({fx} {fy}) rotate({a})"><line x1="-56" y1="0" x2="56" y2="0" stroke="#ffffff" stroke-width="13" stroke-linecap="round"/>'
                   f'<path d="M 26 0 L 44 -15 M 26 0 L 44 15 M -26 0 L -44 -15 M -26 0 L -44 15" fill="none" stroke="#ffffff" stroke-width="9" stroke-linecap="round"/></g>')
    out.append(f'<circle cx="{fx}" cy="{fy}" r="12" fill="#ffffff"/>')
    out.append('<rect x="-262" y="-185" width="524" height="92" rx="46" fill="#fff4ea"/>')
    for x in range(-220, 240, 40):
        out.append(f'<line x1="{x}" y1="-170" x2="{x}" y2="-108" stroke="#e6d4c3" stroke-width="11" stroke-linecap="round"/>')
    out.append('<rect x="-262" y="-185" width="524" height="92" rx="46" fill="none" stroke="#e8d6c6" stroke-width="6"/>')
    # pom-pom: fluffy edge of little circles
    px, py = 18, -440
    for k in range(14):
        a = k / 14 * 2 * math.pi
        out.append(f'<circle cx="{px + math.cos(a) * 62:.1f}" cy="{py + math.sin(a) * 62:.1f}" r="30" fill="#eef4fc"/>')
    out.append(f'<circle cx="{px}" cy="{py}" r="74" fill="url(#{p}pom)"/>')
    out.append('</g></g>')
    return '\n'.join(out)

def sparkle(x, y, s, col='#ffffff', o=1):
    return (f'<path transform="translate({x} {y}) scale({s})" d="M 0 -50 C 6 -12 12 -6 50 0 C 12 6 6 12 0 50 C -6 12 -12 6 -50 0 C -12 -6 -6 -12 0 -50 Z" fill="{col}" fill-opacity="{o}"/>')

def icon_svg(full=True, size=1024):
    """The app icon. full=True: the whole square is painted (maskable icons, iPhone; the phone rounds it).
    full=False: our own rounded square with clear corners (computers, the browser's install dialog)."""
    p = 'i'
    clip = '' if full else '<clipPath id="icl"><rect width="1024" height="1024" rx="230"/></clipPath>'
    body = f'''
  <rect width="1024" height="1024" fill="url(#isky)"/>
  <path d="M -80 330 C 180 200 360 380 600 250 C 820 130 960 230 1110 140 L 1110 300 C 960 390 820 300 600 420 C 360 550 180 380 -80 500 Z" fill="url(#iaur)" opacity="0.55" filter="url(#iblur)"/>
  {''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#ffffff" fill-opacity="{o}"/>' for (x, y, r, o) in [(150, 150, 9, 0.9), (300, 95, 6, 0.7), (820, 120, 10, 0.9), (905, 300, 7, 0.7), (720, 220, 5, 0.6), (110, 420, 6, 0.6), (240, 260, 5, 0.6), (950, 520, 6, 0.6)])}
  {sparkle(850, 210, 0.9)}{sparkle(180, 300, 0.55, '#dff3ff', 0.9)}
  <path d="M -20 880 C 180 800 380 830 540 870 C 720 915 880 850 1050 800 L 1050 1050 L -20 1050 Z" fill="#dcecff"/>
  <path d="M -20 930 C 220 880 420 900 620 930 C 800 958 920 920 1050 890 L 1050 1050 L -20 1050 Z" fill="#ffffff"/>
  <ellipse cx="560" cy="905" rx="200" ry="26" fill="#9cc0e8" fill-opacity="0.5"/>
  {mascot(p, 560, 560, 232)}'''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 1024 1024">
<defs>{mascot_defs(p)}
  <linearGradient id="isky" x1="0" y1="0" x2="0.3" y2="1">
    <stop offset="0" stop-color="#16246a"/><stop offset="0.5" stop-color="#2d62d8"/><stop offset="1" stop-color="#7fc6ff"/>
  </linearGradient>
  <linearGradient id="iaur" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#4dffc3"/><stop offset="0.55" stop-color="#5fd8ff"/><stop offset="1" stop-color="#b48cff"/>
  </linearGradient>
  <filter id="iblur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="26"/></filter>
  {clip}
</defs>
<g{'' if full else ' clip-path="url(#icl)"'}>{body}</g>
</svg>'''

with open(os.path.join(OUT, 'icon.svg'), 'w') as f: f.write(icon_svg(full=False))
with open(os.path.join(OUT, 'icon-full.svg'), 'w') as f: f.write(icon_svg(full=True))
with open(os.path.join(OUT, 'mascot.svg'), 'w') as f:
    f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-760 -560 1100 900"><defs>{mascot_defs("m")}</defs>{mascot("m", 0, 0, 300)}</svg>')
print('wrote icon.svg, icon-full.svg, mascot.svg')

# ---------------- the wordmark ----------------
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
FONT = '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'

def glyphs(font_path):
    f = TTFont(font_path); gs = f.getGlyphSet(); cmap = f.getBestCmap()
    def g(ch):
        name = cmap[ord(ch)]
        pen = SVGPathPen(gs); gs[name].draw(pen)
        bp = BoundsPen(gs); gs[name].draw(bp)
        return pen.getCommands(), gs[name].width, bp.bounds
    return g

def wordmark(p='w'):
    """'Snowtopia' in chunky icy letters with a navy outline and snow on their tops, the snowball buddy as the
    first o, and a red 'SNOWBALL SHOWDOWN' ribbon under it. Returns (svg body, defs, viewBox)."""
    g = glyphs(FONT)
    word = 'Sn*wtopia'                      # * = the mascot
    x, parts, defs = 0, [], []
    bounce = [(-4, 0), (3, -14), (0, 0), (-3, -10), (4, 6), (-3, -12), (3, 0), (-2, -8), (4, 4)]
    for i, ch in enumerate(word):
        rot, dy = bounce[i % len(bounce)]
        if ch == '*':
            w = 600
            parts.append(('m', x + w / 2 - 10, -262 + dy, 262))
            x += w + 20
            continue
        d, adv, (x0, y0, x1, y1) = g(ch)
        cx, cy = x + (x0 + x1) / 2, -(y0 + y1) / 2
        parts.append(('g', d, x, dy, rot, cx, cy, y1, x0, x1, i))
        x += adv + 26
    W = x
    body, under, over = [], [], []
    for pt in parts:
        if pt[0] == 'm':
            _, mx, my, r = pt
            over.append(mascot(p + 'm', mx, my, r, streaks=False))
            continue
        _, d, gx, dy, rot, cx, cy, top, x0, x1, i = pt
        tf = f'translate({gx} {dy}) rotate({rot} {cx - gx} {cy}) scale(1 -1)'
        gid = f'{p}g{i}'
        defs.append(f'<path id="{gid}" d="{d}"/><clipPath id="{gid}c"><use href="#{gid}"/></clipPath>')
        # a deep blue block shadow, then the outline, then the icy letter, then snow resting on top
        under.append(f'<use href="#{gid}" transform="translate({gx} {dy + 34}) rotate({rot} {cx - gx} {cy}) scale(1 -1)" fill="#21357f" stroke="#21357f" stroke-width="70" stroke-linejoin="round"/>')
        body.append(f'<use href="#{gid}" transform="{tf}" fill="url(#{p}ice)" stroke="{NAVY}" stroke-width="44" stroke-linejoin="round" paint-order="stroke"/>')
        # snow: a wavy white cap over the top 110 units of this letter (glyph space is y-up)
        waves = []
        n = 6
        for k in range(n + 1):
            t = k / n; xx = x0 - 20 + (x1 - x0 + 40) * t
            yy = top - 125 + (26 if k % 2 else -10) + (22 if k in (2, 5) else 0)
            waves.append(f'{xx:.0f} {yy:.0f}')
        cap = f'M {x0 - 40} {top + 60} L {x1 + 40} {top + 60} L {x1 + 40} {top - 100} L ' + ' L '.join(reversed(waves)) + ' Z'
        body.append(f'<g transform="{tf}" clip-path="url(#{gid}c)"><path d="{cap}" fill="#ffffff"/></g>')
        # a little gleam on each letter
        body.append(f'<g transform="{tf}" clip-path="url(#{gid}c)"><path d="M {x0} {top - 150} L {x1} {top - 120} L {x1} {top - 160} L {x0} {top - 190} Z" fill="#ffffff" fill-opacity="0.35"/></g>')
    # the ribbon
    rw, ry = W * 0.8, 175
    rx = (W - rw) / 2
    sub = 'SNOWBALL SHOWDOWN'
    sx, sp = 0, []
    for ch in sub:
        if ch == ' ':
            sx += 260; continue
        d, adv, bb = g(ch)
        sp.append((d, sx)); sx += adv + 60
    sc = 0.165
    tw = sx * sc
    ribbon = f'''
  <path d="M {rx - 120} {ry + 30} L {rx + 40} {ry + 30} L {rx + 40} {ry + 210} L {rx - 120} {ry + 210} L {rx - 60} {ry + 120} Z" fill="#a51a33" stroke="#1b2552" stroke-width="14" stroke-linejoin="round"/>
  <path d="M {rx + rw + 120} {ry + 30} L {rx + rw - 40} {ry + 30} L {rx + rw - 40} {ry + 210} L {rx + rw + 120} {ry + 210} L {rx + rw + 60} {ry + 120} Z" fill="#a51a33" stroke="#1b2552" stroke-width="14" stroke-linejoin="round"/>
  <path d="M {rx} {ry} Q {W / 2} {ry + 170} {rx + rw} {ry} L {rx + rw} {ry + 215} Q {W / 2} {ry + 385} {rx} {ry + 215} Z" fill="url(#{p}rib)" stroke="{NAVY}" stroke-width="18" stroke-linejoin="round"/>
  <g transform="translate({(W - tw) / 2} {ry + 107 + 85 + 58}) scale({sc} {-sc})">{''.join(f'<path d="{d}" transform="translate({ox} 0)" fill="#fff6e8"/>' for d, ox in sp)}</g>'''
    defs_s = mascot_defs(p + 'm') + f'''
  <linearGradient id="{p}ice" x1="0" y1="1" x2="0" y2="0">
    <stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#d9f0ff"/><stop offset="1" stop-color="#6db8ff"/>
  </linearGradient>
  <linearGradient id="{p}rib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a68"/><stop offset="1" stop-color="#d42642"/></linearGradient>
  ''' + ''.join(defs)
    vb = (-200, -930, W + 400, 1520)
    return ''.join(under) + ''.join(body) + ''.join(over) + ribbon, defs_s, vb

def logo_svg(p='w'):
    body, defs, vb = wordmark(p)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(str(round(v)) for v in vb)}"><defs>{defs}</defs>{body}</svg>'

with open(os.path.join(OUT, 'logo.svg'), 'w') as f: f.write(logo_svg())
print('wrote logo.svg')

# ---------------- favicon, social preview, and the copy the game uses ----------------
def favicon_svg():
    """Small sizes (browser tabs): just the buddy, big, on the blue."""
    p = 'f'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>{mascot_defs(p)}
  <linearGradient id="fsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d3590"/><stop offset="1" stop-color="#4f9bff"/></linearGradient></defs>
  <rect width="1024" height="1024" rx="230" fill="url(#fsky)"/>{mascot(p, 512, 640, 330, streaks=False)}</svg>'''

def poppins_text(txt, x, y, size, fill, g, spacing=0):
    """Text as Poppins Bold outlines (no font needed), left edge x, baseline y."""
    sc = size / 1000; out, cx = [], 0
    for ch in txt:
        if ch == ' ': cx += 280 + spacing; continue
        d, adv, bb = g(ch); out.append(f'<path d="{d}" transform="translate({cx} 0)"/>'); cx += adv + spacing
    return f'<g transform="translate({x} {y}) scale({sc} {-sc})" fill="{fill}">{"".join(out)}</g>', cx * sc

def social_svg():
    """The picture shown when the game's link is shared (1200x630)."""
    g = glyphs(FONT)
    body, defs, vb = wordmark('s')
    lw = 700; ls = lw / vb[2]; lh = vb[3] * ls
    tag, tw = poppins_text('A cosy snowball adventure for the whole family', 0, 0, 27, '#eaf4ff', g, 6)
    tag2, tw2 = poppins_text('No ads · No purchases · No strangers', 0, 0, 24, '#ffd36b', g, 6)
    p = 'q'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><defs>{mascot_defs(p)}{defs}
  <linearGradient id="qsky" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="#14215f"/><stop offset="0.6" stop-color="#2a5ccf"/><stop offset="1" stop-color="#76c0ff"/></linearGradient>
  <linearGradient id="qaur" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4dffc3"/><stop offset="0.55" stop-color="#5fd8ff"/><stop offset="1" stop-color="#b48cff"/></linearGradient>
  <filter id="qblur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="30"/></filter></defs>
  <rect width="1200" height="630" fill="url(#qsky)"/>
  <path d="M -100 200 C 200 100 420 260 700 150 C 960 50 1100 160 1300 90 L 1300 220 C 1100 290 960 190 700 300 C 420 410 200 250 -100 340 Z" fill="url(#qaur)" opacity="0.5" filter="url(#qblur)"/>
  {''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" fill-opacity="{o}"/>' for (x, y, r, o) in [(80, 70, 5, .9), (210, 40, 4, .7), (600, 60, 6, .8), (1100, 50, 5, .9), (1150, 260, 4, .6), (480, 140, 3, .6), (930, 120, 4, .7)])}
  {sparkle(1110, 140, 0.7)}{sparkle(70, 250, 0.45, '#dff3ff', 0.9)}
  <path d="M -20 520 C 220 470 420 500 640 520 C 860 540 1020 500 1220 470 L 1220 650 L -20 650 Z" fill="#dcecff"/>
  <path d="M -20 560 C 260 530 480 545 700 565 C 900 582 1050 560 1220 540 L 1220 650 L -20 650 Z" fill="#ffffff"/>
  <ellipse cx="270" cy="545" rx="140" ry="18" fill="#9cc0e8" fill-opacity="0.5"/>
  {mascot(p, 285, 345, 160)}
  <g transform="translate(455 {130 - vb[1] * ls}) scale({ls}) translate({-vb[0]} 0)">{body}</g>
  <g transform="translate({455 + (lw - tw) / 2} {130 + lh + 58})">{tag}</g>
  <g transform="translate({455 + (lw - tw2) / 2} {130 + lh + 100})">{tag2}</g>
</svg>'''

with open(os.path.join(OUT, 'favicon.svg'), 'w') as f: f.write(favicon_svg())
with open(os.path.join(OUT, 'social.svg'), 'w') as f: f.write(social_svg())
# the title screen's logo, inlined into the game's code (so it also works in the one-file version)
logo = logo_svg().replace('<svg ', '<svg class="logo-art" aria-hidden="true" focusable="false" ', 1)
with open(os.path.join(ROOT, 'client', 'js', 'ui', 'brand.js'), 'w') as f:
    f.write('// Generated by tools/brand.py (v0.20): the Snowtopia wordmark with the snowball buddy as its o. Do not edit.\n')
    f.write('export const LOGO_SVG = ' + json.dumps(logo) + ';\n')
# ...and on the loading screen, which shows before any code has run (its own ids, as both can be on the page)
idx = os.path.join(ROOT, 'client', 'index.html')
html = open(idx).read()
a, b = '<!--brand:logo-->', '<!--/brand:logo-->'
if a in html:
    i, j = html.index(a) + len(a), html.index(b)
    html = html[:i] + logo_svg('L').replace('<svg ', '<svg class="logo-art" role="img" aria-label="Snowtopia: Snowball Showdown" ', 1) + html[j:]
    open(idx, 'w').write(html)
print('wrote favicon.svg, social.svg, client/js/ui/brand.js', len(logo), 'bytes, and the loading screen logo')
