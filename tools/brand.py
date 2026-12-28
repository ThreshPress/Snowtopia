#!/usr/bin/env python3
"""Snowball Kingdom brand art (v0.38, the new name v0.48): the logo, the app icon, the browser tab icon and the link preview picture.
The logo is Titan One (an open-licence font, tools/fonts) turned into shapes, bent into an arch, given an edge, a
back and a face like cut candy, and then snowed on: the snow is worked out from the letters (every edge that faces
up gets some): SNOWBALL over KINGDOM, with a crown that has a snowball on every point.
The icon's character is a cut-out of the game's own Jingle (assets/brand/hero.png); the pictures of the gang are
the real title screen (tools/keyart.mjs takes them).
  python3 tools/brand.py          (needs: pip install fonttools brotli shapely numpy pillow)
  node tools/brand-png.mjs        then makes the PNGs and JPEGs"""
import math, os, json, io, base64
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from shapely.geometry import Polygon, Point as shPoint
from shapely.ops import unary_union
from shapely import affinity
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'assets', 'brand')
f=TTFont(os.path.join(ROOT,'tools','fonts','titan-one.woff2')); gs=f.getGlyphSet(); cm=f.getBestCmap(); UPM=f['head'].unitsPerEm
def glyph(ch, n=14):
    pen=DecomposingRecordingPen(gs); gs[cm[ord(ch)]].draw(pen); rings=[]; cur=[]
    for op,a in pen.value:
        if op=='moveTo': cur=[a[0]]
        elif op=='lineTo':
            p=cur[-1]; q=a[0]; L=math.dist(p,q); k=max(1,int(L/40)); cur+= [(p[0]+(q[0]-p[0])*i/k,p[1]+(q[1]-p[1])*i/k) for i in range(1,k+1)]
        elif op=='curveTo':
            p=cur[-1]; b,c,d=a
            for i in range(1,n+1):
                t=i/n;u=1-t; cur.append(tuple(u**3*p[j]+3*u*u*t*b[j]+3*u*t*t*c[j]+t**3*d[j] for j in (0,1)))
        elif op=='qCurveTo':
            pts=list(a)
            if pts[-1] is None:
                pts=pts[:-1]; m=((pts[-1][0]+pts[0][0])/2,(pts[-1][1]+pts[0][1])/2); cur=[m]; pts=pts+[m]
            p=cur[-1]
            for i in range(len(pts)-1):
                c=pts[i]; e=pts[i+1] if i==len(pts)-2 else ((pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2)
                for k in range(1,n+1):
                    t=k/n;u=1-t; cur.append(tuple(u*u*p[j]+2*u*t*c[j]+t*t*e[j] for j in (0,1)))
                p=e
        elif op in('closePath','endPath'):
            if len(cur)>2: rings.append(cur)
    out=None
    for r in rings:
        P=Polygon(r).buffer(0); out=P if out is None else out.symmetric_difference(P)
    return out, gs[cm[ord(ch)]].width
from shapely import transform
import numpy as np
CAP=-min(affinity.scale(glyph(c)[0],1,-1,origin=(0,0)).bounds[1] for c in 'SNOWBALKIGDM')
def line(word, kern=-6):
    x=0; L=[]
    for ch in word:
        g,w=glyph(ch); L.append((ch,affinity.translate(affinity.scale(g,1,-1,origin=(0,0)),x,0))); x+=w+kern
    return L,x-kern
def stack():
    # SNOWBALL over KINGDOM, both on the same bow, the bottom line the bigger one. (up: how much taller than the font has them)
    A,wa=line('SNOWBALL'); B,wb=line('KINGDOM'); W=4250; ka=W*0.965/wa; kb=W/wb; ha=ka*1.24; hb=kb*1.16; out=[]
    def wB(p):
        x=p[0]*kb; u=(x-W/2)/(W/2); h=-p[1]/CAP; return (x+u*26*h, CAP*0.13*u*u - h*CAP*hb*(1.0+0.15*abs(u)**1.8))
    def wA(p):
        x=(p[0]-wa/2)*ka; u=x/(W/2); h=-p[1]/CAP; return (W/2+x*(1+0.02*h), -CAP*hb-92 + CAP*0.02*u*u*5 - h*CAP*ha*(1.0-0.08*abs(u)**2))
    out+=[(c,transform(g,lambda a:np.array([wA(p) for p in a])).buffer(2).buffer(0)) for c,g in A]
    out+=[(c,transform(g,lambda a:np.array([wB(p) for p in a])).buffer(2).buffer(0)) for c,g in B]
    return out
def polys(g): return [g] if g.geom_type=='Polygon' else [p for p in getattr(g,'geoms',[]) if p.geom_type=='Polygon']
def d(g, tol=2.6):
    s=[]
    for p in polys(g):
        p=p.simplify(tol)
        for r in [p.exterior,*p.interiors]:
            c=list(r.coords)[:-1]; s.append('M'+'L'.join(f'{a:.0f} {b:.0f}' for a,b in c)+'Z')
    return ''.join(s)
def smooth(g,r): return g.buffer(r).buffer(-2*r).buffer(r)
OUT=26; DEPTH=74
# --- snow on everything that faces up
def snowcap(g, i):
    ph=i*1.9
    def drop(a):
        o=[]
        for p in a: o.append((p[0], p[1]+44+13*math.sin(p[0]/27+ph)+9*math.sin(p[0]/13+ph*2)))
        return np.array(o)
    g2=transform(g, drop)
    band=g.difference(g2)
    band=unary_union([q for q in polys(band.buffer(-5)) if q.area>700])
    s=band.buffer(17).buffer(-6)
    return smooth(s,5)
# --- the crown: gold, with a snowball on every point. Drawn standing on (0,0), then put on a letter
CW,CH=560,330
TIPS=[(-CW*.5,-CH*.80),(-CW*.27,-CH*.93),(0,-CH*1.06),(CW*.27,-CH*.93),(CW*.5,-CH*.80)]
def crown():
    q=[(-CW*.40,0)]
    for i,t in enumerate(TIPS):
        q.append(t)
        if i<4: u=TIPS[i+1]; q.append(((t[0]+u[0])/2*.96, -CH*(.42 if i in(1,2) else .38)))
    q+=[(CW*.40,0)]; q+=[(CW*.40*math.cos(a),30*math.sin(a)) for a in [math.pi*k/14 for k in range(1,14)]]
    band=Polygon([(-CW*.425,-74)]+[(CW*.425*math.cos(math.pi-a),-74+30*math.sin(a)) for a in [math.pi*k/14 for k in range(1,14)]]+[(CW*.425,-74),(CW*.40,0)]+[(CW*.40*math.cos(a),30*math.sin(a)) for a in [math.pi*k/14 for k in range(1,14)]]+[(-CW*.40,0)])
    return Polygon(q).buffer(10).buffer(-4), band.buffer(5)
OUT=26; DEPTH=74
def build(style, p='w'):
    letters=stack(); allp=unary_union([g for _,g in letters])
    outline=allp.buffer(OUT, join_style=1); rim=allp.buffer(OUT+16, join_style=1)
    ext=unary_union([affinity.translate(rim,0,k) for k in range(0,DEPTH+1,6)]).buffer(16).buffer(-16) # (one solid piece)
    snow=[snowcap(g,i) for i,(_,g) in enumerate(letters)]; snowall=unary_union(snow)
    # it sits on the B, tipped back a bit: a king who's been hit by a few
    bb=[g for c,g in letters if c=='B'][0].bounds; sx=(bb[0]+bb[2])/2-34; sy=bb[1]+22; turn=9
    K=1.2; put=lambda g: affinity.translate(affinity.rotate(affinity.scale(g,K,K,origin=(0,0)),turn,origin=(0,0)),sx,sy)
    C0,B0=crown(); C=put(C0); Bd=put(B0); r0=[47,50,58,50,47]; r_=[r*K for r in r0]
    balls=[put(shPoint(x,y-8).buffer(r)) for (x,y),r in zip(TIPS,r0)]; S=unary_union([C,Bd,*balls])
    A={'ice':('#ffffff','#bfe6ff','#4aa3ff','#1f5fd6'),'red':('#ff8a78','#f8384f','#d01336','#93062a')}[style]
    o=[]; defs=f'''<linearGradient id="{p}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{A[0]}"/><stop offset=".38" stop-color="{A[1]}"/><stop offset=".8" stop-color="{A[2]}"/><stop offset="1" stop-color="{A[3]}"/></linearGradient>
<linearGradient id="{p}e" gradientUnits="userSpaceOnUse" x1="0" y1="{ext.bounds[1]:.0f}" x2="0" y2="{ext.bounds[3]:.0f}"><stop offset="0" stop-color="#23307c"/><stop offset="1" stop-color="#0c1240"/></linearGradient>
<linearGradient id="{p}s" x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stop-color="#ffffff"/><stop offset="1" stop-color="#cfe6fb"/></linearGradient>
<linearGradient id="{p}g" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#ffd23f"/><stop offset="1" stop-color="#f08c00"/></linearGradient>
<radialGradient id="{p}b" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#eaf4ff"/><stop offset="1" stop-color="#9dc0ee"/></radialGradient>
<radialGradient id="{p}h"><stop offset="0" stop-color="#ffe58a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></radialGradient>'''
    hx,hy=S.centroid.x,S.centroid.y; o.append(f'<circle cx="{hx:.0f}" cy="{hy:.0f}" r="{hy-ext.union(S.buffer(24)).bounds[1]+24:.0f}" fill="url(#{p}h)"/>')
    so=S.buffer(24,join_style=1); sext=unary_union([affinity.translate(so,0,k) for k in range(0,44,6)])
    o.append(f'<path d="{d(ext.union(sext))}" fill="url(#{p}e)"/>')
    o.append(f'<path d="{d(rim)}" fill="#f4faff"/><path d="{d(outline.buffer(4))}" fill="#16225f"/>')
    for i,(c,g) in enumerate(letters):
        o.append(f'<path d="{d(g)}" fill="url(#{p}f)"/>')
        lite=g.buffer(-7).difference(affinity.translate(g.buffer(-7),10,13)); dark=g.difference(affinity.translate(g,-7,-15))
        o.append(f'<path d="{d(dark.buffer(-1))}" fill="#0b1a66" fill-opacity=".30"/>')
        o.append(f'<path d="{d(lite.buffer(-1.5).buffer(1.5))}" fill="#fff" fill-opacity=".7"/>')
        sh=affinity.translate(snow[i],2,15).intersection(g); o.append(f'<path d="{d(sh)}" fill="#0c2a86" fill-opacity=".33"/>')
    for s in snow:
        for q in polys(s): o.append(f'<path d="{d(q)}" fill="url(#{p}s)"/>')
    lo=snowall.difference(affinity.translate(snowall,0,-9)); o.append(f'<path d="{d(lo.buffer(-1.5))}" fill="#9cc6ee" fill-opacity=".75"/>')
    o.append(f'<path d="{d(so)}" fill="#f4faff"/><path d="{d(S.buffer(11,join_style=1))}" fill="#16225f"/><path d="{d(C)}" fill="url(#{p}g)"/>')
    lit=C.buffer(-9).difference(affinity.translate(C.buffer(-9),9,12)); o.append(f'<path d="{d(lit.buffer(-1.5).buffer(1.5))}" fill="#fff" fill-opacity=".75"/>')
    o.append(f'<path d="{d(C.difference(affinity.translate(C,-9,-15)).buffer(-1))}" fill="#a84a00" fill-opacity=".38"/>')
    o.append(f'<path d="{d(Bd.buffer(7))}" fill="#16225f" fill-opacity=".55"/><path d="{d(Bd)}" fill="url(#{p}g)"/><path d="{d(Bd.difference(affinity.translate(Bd,0,-16)).buffer(-1))}" fill="#a84a00" fill-opacity=".4"/>')
    for x,col,hi,r in [(-138,'#19b98f','#b8ffe9',25),(0,'#f8384f','#ffc9c2',30),(138,'#2f86ff','#cfe6ff',25)]:
        r=round(r*K); j=put(shPoint(x,-37+math.sqrt(max(0,1-(x/(CW*.42))**2))*28-4).buffer(10)); q=j.centroid
        o.append(f'<circle cx="{q.x:.0f}" cy="{q.y:.0f}" r="{r+6}" fill="#8a3c00" fill-opacity=".55"/><circle cx="{q.x:.0f}" cy="{q.y:.0f}" r="{r}" fill="{col}"/><circle cx="{q.x-r*.3:.0f}" cy="{q.y-r*.34:.0f}" r="{r*.32:.0f}" fill="{hi}"/>')
    for g,r in zip(balls,r_):
        q=g.centroid; o.append(f'<circle cx="{q.x:.0f}" cy="{q.y:.0f}" r="{r+8}" fill="#16225f"/><circle cx="{q.x:.0f}" cy="{q.y:.0f}" r="{r}" fill="url(#{p}b)"/>')
    def spk(x,y,s,o_=1): return f'<path transform="translate({x:.0f} {y:.0f}) scale({s})" d="M0 -50C6 -12 12 -6 50 0C12 6 6 12 0 50C-6 12 -12 6 -50 0C-12 -6 -6 -12 0 -50Z" fill="#fff" fill-opacity="{o_}"/>'
    b=allp.bounds; o.append(spk(b[0]+70,b[1]+150,1.5)); o.append(spk(b[2]-60,b[1]+330,1.15)); q=balls[3].centroid; o.append(spk(q.x+150,q.y-30,1.0))
    e=ext.union(sext).bounds; pad=26; vb=(e[0]-pad,e[1]-pad,e[2]-e[0]+2*pad,e[3]-e[1]+2*pad)
    return ''.join(o),defs,vb
def svg(style,p='w'):
    b,df,vb=build(style,p); return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(str(round(v)) for v in vb)}"><defs>{df}</defs>{b}</svg>'

def png64(im, fmt='PNG', **k):
    b = io.BytesIO(); im.save(b, fmt, **k); return 'data:image/%s;base64,%s' % (fmt.lower(), base64.b64encode(b.getvalue()).decode())
from PIL import Image
HERO = Image.open(os.path.join(OUT_DIR, 'hero.png'))

def sky(p, size=1024):
    """The icon's night: deep blue to violet, northern lights, soft snow."""
    dots = [(120,150,11,.95),(250,70,7,.7),(905,170,12,.95),(800,70,7,.7),(960,430,8,.7),(60,430,8,.7),(935,640,10,.8),(90,700,9,.75),(880,330,5,.6),(700,40,5,.6),(40,280,5,.6)]
    return f"""<defs><radialGradient id="{p}n" cx=".5" cy=".42" r=".78"><stop offset="0" stop-color="#6d8bff"/><stop offset=".42" stop-color="#3b4fd8"/><stop offset=".8" stop-color="#23237f"/><stop offset="1" stop-color="#171552"/></radialGradient>
<linearGradient id="{p}a" x1="0" x2="1"><stop offset="0" stop-color="#36ffd0"/><stop offset=".5" stop-color="#5cc8ff"/><stop offset="1" stop-color="#d56bff"/></linearGradient>
<radialGradient id="{p}w"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<filter id="{p}b" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="30"/></filter><filter id="{p}d" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="10" stdDeviation="16" flood-color="#0b0f45" flood-opacity=".55"/></filter></defs>
<rect width="1024" height="1024" fill="url(#{p}n)"/>
<path d="M-90 300C170 110 330 330 560 190 780 60 930 170 1120 60L1120 300C950 420 800 270 600 400 380 520 190 340-90 520Z" fill="url(#{p}a)" opacity=".62" filter="url(#{p}b)"/>
<circle cx="520" cy="470" r="470" fill="url(#{p}w)"/>
""" + ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" fill-opacity="{o}"/>' for x,y,r,o in dots)

def icon_ball(p):
    """The snowball in Jingle's hand, painted over the cut-out's plain one (units: the cut-out's own pixels)."""
    r = 172; x, y = 168, 474
    # patted together by hand: a slightly lumpy edge, and real snow's fine lumps, lit from the top left
    edge = 'M' + 'L'.join(f'{math.cos(t)*q:.1f} {math.sin(t)*q:.1f}' for t, q in [(i*math.pi/90, r*(1 + .014*math.sin(5*i*math.pi/90 + .6) + .010*math.sin(9*i*math.pi/90 + 2))) for i in range(180)]) + 'Z'
    return f"""<g transform="translate({x} {y})"><clipPath id="{p}bc"><path d="{edge}"/></clipPath><path d="{edge}" fill="url(#{p}sb)"/>
<g clip-path="url(#{p}bc)"><rect x="-190" y="-190" width="380" height="380" filter="url(#{p}sf)" style="mix-blend-mode:multiply" opacity=".42"/></g></g>"""

def icon_svg(kind):
    """The app icon: Jingle, snowball ready, as big as the shape allows. kind: 'round' has its own rounded corners,
    'ios' is the same picture to the edges (iPhones round it themselves), 'mask' keeps everything that matters inside
    the circle Android may cut it to."""
    w, h = HERO.size; W, x, y, turn = {'round': (1090, 46, -14, -5), 'ios': (1090, 46, -14, -5), 'mask': (880, 112, 104, -5)}[kind]
    k = W / w; clip = '<clipPath id="cl"><rect width="1024" height="1024" rx="228"/></clipPath>' if kind == 'round' else ''
    # (the round cut shows more of the right arm, so the snow drifts up over the mitten there)
    back, front = ('M-20 930C150 862 330 902 520 912 690 916 800 838 1050 806', 'M-20 958C190 900 400 952 610 940 780 930 860 862 1050 838') if kind == 'mask' else ('M-20 930C150 862 330 902 520 912 720 922 860 858 1050 890', 'M-20 958C190 900 400 952 610 940 800 930 920 900 1050 926')
    rays = ''.join(f'<path d="M512 470L{512+math.cos(a-.095)*1100:.0f} {470+math.sin(a-.095)*1100:.0f}L{512+math.cos(a+.095)*1100:.0f} {470+math.sin(a+.095)*1100:.0f}Z"/>' for a in [i*math.pi/8+.1 for i in range(16)])
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>{clip}
<radialGradient id="isb" cx=".36" cy=".3" r=".82"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#f1f7ff"/><stop offset=".82" stop-color="#bfd6fb"/><stop offset="1" stop-color="#8fb0ee"/></radialGradient>
<radialGradient id="iry" gradientUnits="userSpaceOnUse" cx="512" cy="470" r="720"><stop offset=".2" stop-color="#fff" stop-opacity=".30"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<filter id="isf" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".017" numOctaves="2" seed="7" result="n"/><feDiffuseLighting in="n" surfaceScale="13" diffuseConstant="1.27" lighting-color="#dce8ff"><feDistantLight azimuth="228" elevation="52"/></feDiffuseLighting></filter>
<linearGradient id="isn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c4dafb"/></linearGradient>
<filter id="irim" x="-12%" y="-12%" width="124%" height="124%"><feMorphology in="SourceAlpha" operator="dilate" radius="11" result="f"/><feGaussianBlur in="f" stdDeviation="2.2" result="g"/><feComponentTransfer in="g" result="h"><feFuncA type="linear" slope="3" intercept="-1"/></feComponentTransfer><feFlood flood-color="#fff"/><feComposite in2="h" operator="in" result="r"/><feDropShadow in="r" dx="0" dy="14" stdDeviation="17" flood-color="#0b0f45" flood-opacity=".6" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<g{' clip-path="url(#cl)"' if clip else ''}>{sky('i')}<g fill="url(#iry)">{rays}</g>
<g filter="url(#irim)"><g transform="rotate({turn} 512 560) translate({x} {y}) scale({k:.4f})"><image href="{png64(HERO)}" width="{w}" height="{h}"/>{icon_ball('i')}</g></g>
<path d="{back}L1050 1060-20 1060Z" fill="#a9c8f6"/><path d="{front}L1050 1060-20 1060Z" fill="url(#isn)"/></g></svg>"""

def favicon_svg():
    """Browser tabs: only the face, as big as it goes."""
    w, h = HERO.size; f = HERO.crop((int(w * .26), int(w * .2), int(w * .84), int(w * .78))); f.thumbnail((144, 144), Image.LANCZOS)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f7dff"/><stop offset="1" stop-color="#23237f"/></linearGradient><clipPath id="c"><rect width="128" height="128" rx="28"/></clipPath></defs><g clip-path="url(#c)"><rect width="128" height="128" fill="url(#g)"/><image href="{png64(f.quantize(128))}" x="-3" y="-3" width="134" height="{134*f.size[1]/f.size[0]:.0f}"/></g></svg>"""

def social_svg():
    """The picture people see when the game's link is shared (1200x630): the title screen, with the logo on it."""
    im = Image.open(os.path.join(OUT_DIR, 'keyart-wide.jpg')).convert('RGB'); w, h = im.size; nh = int(w * 630 / 1200); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh)); im.thumbnail((1200, 630), Image.LANCZOS)
    b, df, vb = build('red', 's'); W = 600; k = W / vb[2]
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><defs>{df}<linearGradient id="v" x1="0" x2="1"><stop offset="0" stop-color="#0a1040" stop-opacity=".72"/><stop offset=".55" stop-color="#0a1040" stop-opacity="0"/></linearGradient></defs>
<image href="{png64(im, 'JPEG', quality=88)}" width="1200" height="630"/><rect width="1200" height="630" fill="url(#v)"/><g transform="translate({40 - vb[0]*k:.1f} {120 - vb[1]*k:.1f}) scale({k:.5f})">{b}</g></svg>"""

def write(name, s):
    with open(os.path.join(OUT_DIR, name), 'w') as fh: fh.write(s)
    print('wrote', name, len(s) // 1024, 'KB')

if __name__ == '__main__':
    write('logo.svg', svg('red', 'w'))
    write('icon.svg', icon_svg('round')); write('icon-ios.svg', icon_svg('ios')); write('icon-full.svg', icon_svg('mask')); write('favicon.svg', favicon_svg())
    if os.path.exists(os.path.join(OUT_DIR, 'keyart-wide.jpg')): write('social.svg', social_svg())
    # the copies the game draws (inlined, so the one-file version has them too); the loading screen has its own ids
    art = lambda s: s.replace('<svg ', '<svg class="logo-art" aria-hidden="true" focusable="false" ', 1)
    with open(os.path.join(ROOT, 'client', 'js', 'ui', 'brand.js'), 'w') as fh:
        fh.write('// Generated by tools/brand.py: the Snowball Kingdom logo. Do not edit.\n')
        fh.write('export const LOGO_SVG = ' + json.dumps(art(svg('red', 't'))) + ';\n')
    idx = os.path.join(ROOT, 'client', 'index.html'); html = open(idx).read(); a, b = '<!--brand:logo-->', '<!--/brand:logo-->'
    i, j = html.index(a) + len(a), html.index(b)
    html = html[:i] + svg('red', 'L').replace('<svg ', '<svg class="logo-art" role="img" aria-label="Snowball Kingdom" ', 1) + html[j:]
    with open(idx, 'w') as fh: fh.write(html)
