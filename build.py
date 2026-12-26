#!/usr/bin/env python3
"""Builds bykevincheung.com into the dist/ folder.

All the words and the list of jobs live in content/site.json.
Images live in static/img/<job-id>/ (card.jpg, hero.jpg, 1.jpg, 2.jpg ...).
Run:  python3 build.py
"""
import json
import os
import re
import shutil
from html import escape as e

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "dist")
SITE_URL = "https://bykevincheung.com"

with open(os.path.join(ROOT, "content", "site.json"), encoding="utf-8") as f:
    S = json.load(f)

JOBS = S["jobs"]

# Where each hover clip should start so it picks up from the exact frame the tile still was taken from.
# Only jobs whose still came from the film are listed; photo stills just fade into the clip.
try:
    with open(os.path.join(ROOT, "content", "clip_starts.json"), encoding="utf-8") as f:
        CLIP_STARTS = json.load(f)
except FileNotFoundError:
    CLIP_STARTS = {}


# Tiny blurred stand-ins shown behind each picture while it loads (made by lqip.py, run from optimise.py)
try:
    with open(os.path.join(ROOT, "content", "lqip.json"), encoding="utf-8") as f:
        LQIP = json.load(f)
except FileNotFoundError:
    LQIP = {}


def agent_mail():
    """Agent email link with the subject already filled in, so booking is one tap."""
    from urllib.parse import quote
    return f"mailto:{S['agent']['email']}?subject=" + quote(f"{S['name']}, availability")


def agent_name():
    ag = S["agent"]
    return (f'<a href="{e(ag["url"])}" target="_blank" rel="noopener" data-ev="Chapters site">{e(ag["name"])} ↗</a>'
            if ag.get("url") else e(ag["name"]))


def clip_start(jid, clip):
    t = CLIP_STARTS.get(jid, {}).get(clip)
    return None if t is None else f"{t:g}"


def _version(path):
    import hashlib
    with open(os.path.join(ROOT, path), "rb") as fh:
        return hashlib.md5(fh.read()).hexdigest()[:8]


CSS_V = _version("static/site.css")
JS_V = _version("static/site.js")
# Google Analytics 4: only on the real domain, ads features off, visitors can switch it off in the footer.
GA = S.get("ga_id", "")
ANALYTICS = ("""<script>
(function(){var id='%s',h=location.hostname;window.__gaId=id;
if(!/(^|\\.)bykevincheung\\.com$/.test(h))return;
try{if(localStorage.getItem('ga-off')==='1'){window['ga-disable-'+id]=true;return;}}catch(e){}
var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+id;document.head.appendChild(s);
window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments);};
gtag('js',new Date());gtag('config',id,{allow_google_signals:false,allow_ad_personalization_signals:false});})();
</script>""" % GA) if GA else ""
FONTS = ('<link rel="preload" href="/static/fonts/archivo-wdth.woff2" as="font" type="font/woff2" crossorigin>'
         '<link rel="preload" href="/static/fonts/plex-mono-400.woff2" as="font" type="font/woff2" crossorigin>')


def picture(folder, name, sizes, alt, cls="", lazy=True, fallback=None, w=None, h=None, fetch=None):
    """<picture> with AVIF and WebP at every width optimise.py made, JPG fallback."""
    import glob
    d = os.path.join(ROOT, "static", "img", folder)
    widths = sorted({int(m.group(1)) for f in glob.glob(os.path.join(d, f"{name}-*.avif"))
                     for m in [re.search(r"-(\d+)\.avif$", f)] if m})
    fb = fallback or f"{name}.jpg"
    srcs = ""
    for ext, typ in (("avif", "image/avif"), ("webp", "image/webp")):
        if widths:
            ss = ", ".join(f"/static/img/{folder}/{name}-{w_}.{ext} {w_}w" for w_ in widths)
            srcs += f'<source type="{typ}" srcset="{ss}" sizes="{sizes}">'
    lq = LQIP.get(f"{folder}/{name}")
    if lq and not (w and h) and "job-hero" in cls:
        w, h = lq[1], lq[2]   # real size, so the space (and its blurred stand-in) is there before the picture arrives
    dims = f' width="{w}" height="{h}"' if w and h else ""
    attrs = (' loading="lazy" decoding="async"' if lazy else ' fetchpriority="high"' if fetch else "")
    cls = (cls + " lq").strip() if lq else cls
    c = f' class="{cls}"' if cls else ""
    bg = f' style="background-image:url(&quot;{lq[0]}&quot;)"' if lq else ""
    return f'<picture>{srcs}<img{c} src="/static/img/{folder}/{fb}" alt="{e(alt)}"{dims}{attrs}{bg}></picture>'


def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace("</", "<\\/") + '</script>'


def head(title, desc, image, path, kind="website", schema=""):
    return f"""<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="expect" href="#vt-ready" blocking="render">
<script>(function(){{try{{var p=location.pathname;if(p.indexOf('/work/')<0&&(p.slice(-1)==='/'||p.slice(-10)==='index.html')&&!sessionStorage.getItem('intro-done')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){{document.documentElement.classList.add('intro');var l=document.createElement('link');l.rel='preload';l.as='script';l.href='/static/vendor/gsap.min.js?v=3.15.1';document.head.appendChild(l);}}}}catch(e){{}}}})();</script>
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE_URL}{path}">
<meta property="og:site_name" content="Kevin Cheung">
<meta property="og:locale" content="en_GB">
<meta property="og:type" content="{kind}">
<meta property="og:url" content="{SITE_URL}{path}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{SITE_URL}{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{e(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{SITE_URL}{image}">
{schema}
<link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#F1F1EF">
<meta name="apple-mobile-web-app-title" content="Kevin Cheung">
{FONTS}
<link rel="stylesheet" href="/static/site.css?v={CSS_V}">
{ANALYTICS}
<script type="speculationrules">{{"prerender":[{{"where":{{"href_matches":"/work/*"}},"eagerness":"moderate"}}],"prefetch":[{{"where":{{"href_matches":"/"}},"eagerness":"moderate"}}]}}</script>
</head>
<body>
"""


def header(on_home):
    work = "#work" if on_home else "/#work"
    credits = "#credits" if on_home else "/#credits"
    about = "#about" if on_home else "/#about"
    contact = "#about" if on_home else "/#about"
    ag = S["agent"]
    links = [(work, "Work", ""), (credits, "Credits", ""), (e(S['cv']), "CV ↗", ' target="_blank" rel="noopener" data-ev="CV"'), (contact, "About", "")]
    items = "".join(f'<li style="--i:{i}"><a href="{h}"{x}><span class="mm-dash" aria-hidden="true">–</span><span class="mm-t">{t}</span></a></li>' for i, (h, t, x) in enumerate(links))
    menu = f"""<div class="mmenu" id="mmenu" aria-hidden="true">
<button class="mm-btn mm-x mono" type="button" aria-controls="mmenu" aria-label="Close menu"><span class="mm-dot" aria-hidden="true"></span><span>Close</span></button>
<div class="mm-in">
<span class="mono mm-k">Navigation</span>
<ul class="mm-list">{items}</ul>
<div class="mm-foot mono">
<span class="mm-k">Represented by</span>
<span>{agent_name()}</span>
<a href="{e(agent_mail())}" data-ev="Email Chapters">{e(ag['email'])}</a>
<a href="tel:{e(ag['phone'].replace(' ', ''))}" data-ev="Call Chapters">{e(ag['phone'])}</a>
<span class="mm-k mm-gap">Direct</span>
<a href="mailto:{e(S['email'])}" data-ev="Email Kevin">{e(S['email'])}</a>
<a href="{e(S['instagram'])}" target="_blank" rel="noopener" data-ev="Instagram">Instagram ↗</a>
</div>
</div>
</div>
"""
    return menu + f"""<div class="page">
<header class="top">
<div class="wrap top-in">
<a class="logo" href="/">{e(S['name'])}<span class="logo-role"> | Production Manager · Producer · Fixer</span></a>
<button class="mm-btn mono" type="button" aria-controls="mmenu" aria-expanded="false"><span class="mm-dot" aria-hidden="true"></span><span class="mm-lab">Menu</span></button>
<nav aria-label="Main">
<a href="{work}">Work</a>
<a href="{credits}">Credits</a>
<a href="{e(S['cv'])}" target="_blank" rel="noopener" data-ev="CV">CV ↗</a>
<a href="{contact}">About</a>
</nav>
</div>
</header>
"""


def footer():
    return FOOT.replace("JSV", JS_V)


FOOT = """<footer class="foot">
<div class="wrap"><a class="wordmark" href="/#top" aria-label="Kevin Cheung, back to the top">Kevin Cheung</a></div>
<div class="wrap foot-in">
<span>© 2026 Gweilo Prod Ltd</span>
<span>gwei.lo studios 鬼佬工作室</span>
<span class="clock" aria-label="Time in London">London <span class="clock-t">--:--</span></span>
<span class="ga-note" hidden>Visits counted with Google Analytics, no ad tracking. <button type="button" class="ga-toggle">Turn off</button></span>
<a href="#top">Back to top ↑</a>
</div>
</footer>
</div>
<script src="/static/vendor/lenis.min.js?v=1.1.20"></script>
<script src="/static/site.js?v=JSV"></script>
<div id="vt-ready" hidden></div>
</body>
</html>
"""


def meta_line(j):
    parts = []
    if j["director"]:
        parts.append("Dir. " + j["director"])
    parts += [j["role"], j["production"]]
    return " · ".join(parts)


def credit_pairs(j):
    pairs = []
    if j["director"]:
        pairs.append((j.get("director_label", "Director"), j["director"]))
    pairs.append(("Role", j["role"]))
    return '<span class="tile-credits">' + "".join(
        f'<span class="tc"><span class="tc-l">{e(l)}</span><span class="tc-v">{short_role(v) if l == "Role" else e(v)}</span></span>' for l, v in pairs) + "</span>"


def title_units(name):
    """Rough width of the longest word in a campaign title, in average letters, so phones can size it to fit."""
    wide = {"M": 1.35, "W": 1.35, "I": .45, ".": .4, "'": .3, "\u2019": .3}
    words = name.upper().replace("\u2011", "- ").split()
    return round(max(sum(wide.get(c, 1) for c in w) for w in words), 2)


def short_role(v):
    # "Production Manager" becomes "Prod Manager" on phones
    return e(v).replace("Production Manager", 'Prod<span class="long">uction</span> Manager')


def film_cinema(j, src):
    """A cover that opens the film full screen. Plays a silent loop until clicked."""
    jid = j["id"]
    loop = next((c for c in ("preview-wide.mp4", "preview.mp4")
                 if os.path.exists(os.path.join(ROOT, "static", "img", jid, c))), None)
    sep = "&" if "?" in src else "?"
    play = src + sep + ("autoplay=1&title=0&byline=0&portrait=0&dnt=1" if "vimeo" in src else "autoplay=1")
    vid = (f'<video class="cine-loop" src="/static/img/{jid}/{loop}" muted loop playsinline autoplay preload="auto" aria-hidden="true"></video>'
           if loop else "")
    return (f'<div class="film film-cinema" data-play="{e(play)}">'
            f'<button class="cine-cover" type="button" aria-label="Play film: {e(j["client"])}, {e(j["project"])}" data-ev="Play film" data-ev-job="{e(j["client"])}, {e(j["project"])}">'
            f'{picture(jid, "hero", "(max-width: 900px) 100vw, 1280px", "", lazy=False)}{vid}'
            f'<span class="cine-play"><span class="cine-dot" aria-hidden="true"></span>Play film</span>'
            f'</button></div>')


def film_embed(url, j=None):
    if not url:
        return ""
    if url.endswith(".mp4"):
        return (f'<div class="film film-file"><video src="{e(url)}" controls playsinline preload="metadata" '
                f'poster="{e(url.rsplit("/", 1)[0])}/hero.jpg"></video></div>')
    m = re.search(r"vimeo\.com/(?:video/)?(\d+)(?:/(\w+))?", url)
    if m:
        src = f"https://player.vimeo.com/video/{m.group(1)}" + (f"?h={m.group(2)}" if m.group(2) else "")
        if j:
            return film_cinema(j, src)
    else:
        m = re.search(r"(?:youtu\.be/|v=|embed/)([\w-]{11})", url)
        if not m:
            return ""
        src = f"https://www.youtube-nocookie.com/embed/{m.group(1)}"
        if j:
            return film_cinema(j, src + "?enablejsapi=1&rel=0")
    return (f'<div class="film"><iframe src="{e(src)}" title="Film" loading="lazy" '
            'allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>')


def work_filters():
    from collections import Counter
    c = Counter("Fashion" if j["type"] == "Editorial" else j["type"] for j in JOBS)
    cats = [("All", sum(1 for j in JOBS if not j.get("filter_only")))] + [(k, c[k]) for k in ("Commercial", "Fashion", "Music", "Live") if c[k]]
    btns = "".join(f'<button type="button" class="wf" data-cat="{k}" aria-pressed="{"true" if k == "All" else "false"}" data-ev="Filter" data-ev-category="{k}">'
                   f'{k}<sup>{n}</sup></button>' for k, n in cats)
    return f'<div class="work-filters mono" role="group" aria-label="Show work by category">{btns}<span class="wf-bar" aria-hidden="true"></span></div>'


def build_home():
    tiles = []
    for n, j in enumerate(JOBS):
        feat = bool(j.get("feature"))
        clip = "preview-wide.mp4" if feat else "preview.mp4"
        tall = ""
        if feat and not os.path.exists(os.path.join(ROOT, "static", "img", j["id"], clip)):
            clip, tall = "preview.mp4", ' class="tall"'   # no wide clip yet: crop the portrait one to fit the big tile
        has_clip = os.path.exists(os.path.join(ROOT, "static", "img", j["id"], clip))
        st = clip_start(j["id"], clip)
        start_attr = f' data-s="{st}"' if st is not None else ""
        video = (f'<video{tall} src="/static/img/{j["id"]}/{clip}"{start_attr} muted loop playsinline preload="none" aria-hidden="true"></video>'
                 if has_clip else "")
        alt = f"{j['client']}, {j['project']}"
        if feat:
            img = picture(j["id"], "feat", "(max-width: 900px) 100vw, 50vw", alt, lazy=n > 3, fallback="feat-800.jpg", w=1600, h=1000)
        else:
            img = picture(j["id"], "card", "(max-width: 600px) 50vw, (max-width: 900px) 50vw, 25vw", alt, lazy=n > 3, w=900, h=1125)
        cat = "Fashion" if j["type"] == "Editorial" else j["type"]
        only = ' data-only="1"' if j.get("filter_only") else ''
        # "feature_in": small tile normally, big tile once one of these categories is picked
        grow = ""
        if not feat and j.get("feature_in"):
            grow = f' data-feat-in="{e(" ".join(j["feature_in"]))}"'
            wide = picture(j["id"], "feat", "(max-width: 900px) 100vw, 50vw", alt, fallback="feat-800.jpg", w=1600, h=1000)
            img = img.replace("<picture>", '<picture class="pic-card">', 1) + wide.replace("<picture>", '<picture class="pic-feat">', 1)
            if has_clip and os.path.exists(os.path.join(ROOT, "static", "img", j["id"], "preview-wide.mp4")):
                sw, sn = clip_start(j["id"], "preview-wide.mp4"), clip_start(j["id"], "preview.mp4")
                extra = (f'data-s-wide="{sw}" ' if sw is not None else "") + (f'data-s-narrow="{sn}" ' if sn is not None else "")
                video = video.replace("<video ", f'<video data-wide="/static/img/{j["id"]}/preview-wide.mp4" data-narrow="/static/img/{j["id"]}/preview.mp4" {extra}', 1)
        tiles.append(f"""<a class="tile{' feature' if feat else ''}{' is-out' if only else ''}" href="/work/{j['id']}/" data-cat="{e(cat)}"{only}{grow}>
<span class="tile-media">{img}{video}</span>
<span class="tile-client">{e(j['client'])}</span>
<span class="tile-project">{e(j['project'])}</span>
<span class="tile-prod">{e(j['production'])}</span>
{credit_pairs(j)}
</a>""")

    credits = []
    for j in JOBS:
        credits.append(dict(year=j["year"], client=j["client"], project=j["project"], director=j["director"],
                            production=j["production"], role=j["role"], type=j["type"], href=f"/work/{j['id']}/",
                            img=f"/static/img/{j['id']}/card-450.webp" if os.path.exists(os.path.join(ROOT, "static", "img", j["id"], "card-450.webp")) else ""))
    for c in S["other_credits"]:
        credits.append(dict(c, href="", img=""))
    credits.sort(key=lambda c: c["year"], reverse=True)
    types = ["Commercial", "Fashion", "Music", "Live"]
    pills = [f'<button type="button" class="pill" aria-pressed="true" data-filter="All">All <span>{len(credits)}</span></button>']
    for t in types:
        n = sum(1 for c in credits if c["type"] == t)
        pills.append(f'<button type="button" class="pill" aria-pressed="false" data-filter="{t}">{t} <span>{n}</span></button>')
    rows = []
    for c in credits:
        tag = "a" if c["href"] else "div"
        href = f' href="{c["href"]}"' if c["href"] else ""
        href += f' data-img="{c["img"]}"' if c["img"] else ""
        arrow = "  →" if c["href"] else ""
        rows.append(f"""<{tag} class="row" data-type="{e(c['type'])}"{href}>
<span class="c-client">{e(c['client'])}</span>
<span>{e(c['project'])}{arrow}</span>
<span class="muted">{e(c['director'] or '')}</span>
<span class="muted">{e(c['production'])}</span>
<span class="mono">{e(c['role'])}</span>
</{tag}>""")

    services = "".join(f"""<div class="service"><span class="service-t">{e(s['title'])}</span>
<span class="service-d">{e(s['text'])}</span></div>""" for s in S["services"])
    photo = (picture("about", "kevin", "(max-width: 900px) 100vw, 420px", "Kevin Cheung on set, on a rooftop in east London",
                     cls="about-photo", fallback="kevin.jpg", w=836, h=836)
             if S.get("about_photo") else "")
    about_lead, *about_rest = S["about"]
    agent = S["agent"]
    clients = "".join(f"<span>{e(c)}</span>" for c in S["clients"])

    person = {"@context": "https://schema.org", "@type": "Person", "name": S["name"], "url": SITE_URL + "/",
              "image": SITE_URL + "/static/share.jpg", "jobTitle": ["Production Manager", "Producer", "Fixer"],
              "description": "London-based Production Manager, Producer and Fixer working across commercials, fashion, music and live events.",
              "address": {"@type": "PostalAddress", "addressLocality": "London", "addressCountry": "GB"},
              "email": "mailto:" + S["email"], "sameAs": [S["instagram"]],
              "knowsAbout": ["Commercial production", "Fashion campaigns", "Music videos", "Live events"],
              "worksFor": {"@type": "Organization", "name": "Gweilo Prod Ltd"}}
    html = head(f"{S['name']} · Production Manager, Producer & Fixer, London",
                "London-based Production Manager, Producer and Fixer working across commercials, fashion, music and live events, for Nike, Chanel, adidas, Apple and Jaeger-LeCoultre.",
                "/static/share.jpg", "/", schema=ld(person))
    html += header(True)
    html += f"""<main id="top">
<h1 class="visually-hidden">{e(S['name'])}, Production Manager, Producer and Fixer, London</h1>
<section class="reel" aria-label="Showreel" data-stack="adidas-predator lucozade-aj adidas-originals-sport levis-mclaren jungle-gap gentle-monster skepta-pandoras-box">
<link rel="preload" as="image" href="/static/reel/poster-v8-m.jpg" media="(max-width: 700px)" fetchpriority="high">
<link rel="preload" as="image" href="/static/reel/poster-v8.jpg" media="(min-width: 701px)" fetchpriority="high">
<video class="reel-v" autoplay muted loop playsinline preload="auto" aria-hidden="true">
<source src="/static/reel/reel-v8-600x750-av1.mp4" type='video/mp4; codecs="av01.0.04M.08"' media="(max-width: 700px)">
<source src="/static/reel/reel-v8-600x750.mp4" type="video/mp4" media="(max-width: 700px)">
<source src="/static/reel/reel-v8-1280-av1.mp4" type='video/mp4; codecs="av01.0.05M.08"'>
<source src="/static/reel/reel-v8-1280.mp4" type="video/mp4">
</video>
<script>(function(v){{v.poster=matchMedia('(max-width: 700px)').matches?'/static/reel/poster-v8-m.jpg':'/static/reel/poster-v8.jpg';}})(document.currentScript.previousElementSibling);</script>
<div class="reel-cap wrap"><span class="reel-name">Kevin Cheung</span><span class="reel-role">Production Manager, Producer <em>&amp;</em> Fixer, London</span></div>
<a class="reel-down mono" href="#work">Selected work ↓</a>
</section>


<section id="work" class="wrap section" aria-labelledby="work-h">
<h2 id="work-h" class="visually-hidden">Selected work</h2>
{work_filters()}
<div class="grid">
{chr(10).join(tiles)}
</div>
</section>

<section id="credits" class="wrap section" aria-labelledby="credits-h">
<div class="credits-head">
<div>
<h2 id="credits-h" class="h2">Selected credits</h2>
<span class="mono muted small">Full list on request, or in the <a class="u" href="{e(S['cv'])}" target="_blank" rel="noopener" data-ev="CV">CV</a></span>
</div>
<div class="pills" role="group" aria-label="Filter by category">{''.join(pills)}</div>
</div>
<div class="table-scroll">
<div class="table">
<div class="row row-head mono"><span>Client</span><span>Project</span><span>Director</span><span>Production company</span><span>Role</span></div>
{chr(10).join(rows)}
</div>
</div>
</section>

<section id="about" class="about" aria-labelledby="about-h">
<div class="wrap about-in">
<div class="about-text">
<h2 id="about-h" class="mono about-label">About &amp; contact</h2>
<p class="about-lead">{e(about_lead)}</p>
{''.join(f'<p class="about-body">{e(p)}</p>' for p in about_rest)}
</div>
<div class="about-side">{photo}<div class="services">{services}</div></div>
</div>
<div class="wrap">
<div class="contact-cols">
<div><span class="mono label">Representation</span>
<strong>{agent_name()}</strong>
<a class="u" href="{e(agent_mail())}" data-ev="Email Chapters">{e(agent['email'])}</a>
<a href="tel:{e(agent['phone'].replace(' ', ''))}" data-ev="Call Chapters">{e(agent['phone'])}</a></div>
<div><span class="mono label">Direct</span>
<a class="u" href="mailto:{e(S['email'])}" data-ev="Email Kevin">{e(S['email'])}</a>
<a href="{e(S['instagram'])}" target="_blank" rel="noopener" data-ev="Instagram">Instagram ↗</a></div>
<div><span class="mono label">Studio</span>
<span>{'<br>'.join(e(l) for l in S['studio'])}</span></div>
</div>
</div>
</section>
</main>
"""
    html += footer()
    return html


def build_job(i):
    j = JOBS[i]
    chain = [x for x in JOBS if not x.get("filter_only")] if not j.get("filter_only") else JOBS
    n = chain[(chain.index(j) + 1) % len(chain)]
    pv = chain[(chain.index(j) - 1) % len(chain)]
    note = f"{j['client']}, {j['project']}. " + (
        f"{'Shot by' if j.get('director_label') == 'Photographer' else 'Directed by'} {j['director']} with {j['production']}." if j["director"] else f"With {j['production']}.")
    gallery = "".join(
        picture(j["id"], os.path.splitext(g["src"])[0], "(max-width: 900px) 100vw, " + ("66vw" if g["shape"] == "landscape" else "33vw"),
                f"{j['client']}, {j['project']}", cls=f"g-{g['shape']}", fallback=g["src"])
        for g in j["gallery"])
    about = f'<p class="note">{e(j["about"])}</p>' if j.get("about") else ""
    producer_row = (f'<div class="dl-row"><dt>Producer</dt><dd>{e(j["producer"])}</dd></div>' if j.get("producer") else "")
    director_row = (f'<div class="dl-row"><dt>{e(j.get("director_label", "Director"))}</dt><dd>{e(j["director"])}</dd></div>' if j["director"] else "")
    # Extra credits, shown only when filled: agency sits with the company lines, the rest after the director
    cr = j.get("credits", {})
    def crow(key, label):
        return f'<div class="dl-row"><dt>{label}</dt><dd>{e(cr[key])}</dd></div>' if cr.get(key) else ""
    agency_row = crow("agency", "Agency")
    crew_rows = "".join(crow(k, l) for k, l in (("talent", "Talent"), ("dp", "DP"), ("production_designer", "Production designer"),
                                                ("first_ad", "1st AD"), ("stylist", "Stylist")))
    work = {"@context": "https://schema.org", "@type": "CreativeWork", "name": f"{j['client']}, {j['project']}",
            "description": j.get("about") or note, "image": f"{SITE_URL}/static/img/{j['id']}/share.jpg",
            "url": f"{SITE_URL}/work/{j['id']}/", "dateCreated": j["year"], "genre": j["type"],
            "contributor": {"@type": "Person", "name": S["name"], "url": SITE_URL + "/", "jobTitle": j["role"]}}
    html = head(f"{j['client']}, {j['project']} · {S['name']}, {j['role']}",
                f"{note} {S['name']}, {j['role']}.",
                f"/static/img/{j['id']}/share.jpg", f"/work/{j['id']}/", kind="article", schema=ld(work))
    html += header(False)
    html += f"""<main id="top" class="job-page" data-prev="/work/{pv['id']}/" data-next="/work/{n['id']}/">
<section class="wrap job-head">
<div class="mono muted">{e(j['type'])} · {e(j['year'])}</div>
<h1 class="job-title" style="--ch:{title_units(j['client'])}">{e(j['client']).replace(chr(0x2011), '-')}</h1>
<p class="job-sub">{e(j['project'])}</p>
<div class="job-meta mono"><span><span class="muted">Production company </span>{e(j['production'])}</span>{f'<span><span class="muted">Producer </span>{e(j["producer"])}</span>' if j.get('producer') else ''}<span><span class="muted">Role </span>{e(j['role'])}</span></div>
</section>
{('<section class="wrap">' + film_embed(j.get('film'), j) + '</section>') if j.get('film') else ''}
<section class="wrap job-main">
{picture(j['id'], 'hero', '(max-width: 900px) 100vw, 66vw', j['client'] + ', ' + j['project'], cls='job-hero' + ('' if j.get('film') else ' first-media'), lazy=bool(j.get('film')), fetch=True)}
<div class="job-panel">
<dl>
<div class="dl-row first"><dt>Role</dt><dd class="b">{e(j['role'])}</dd></div>
<div class="dl-row"><dt>Production company</dt><dd class="b">{e(j['production'])}</dd></div>
{agency_row}
{producer_row}
{director_row}
{crew_rows}
<div class="dl-row last"><dt>Year</dt><dd>{e(j['year'])}</dd></div>
</dl>
{about or f'<p class="note">{e(note)}</p>'}
</div>
</section>
<section class="wrap gallery" aria-label="Gallery">{gallery}</section>
<section class="wrap job-contact" aria-label="Contact">
<span class="mono jc-k">Work together</span>
<div class="jc-row">
<span class="jc-item"><span class="mono muted">Represented by</span> {agent_name()}</span>
<a class="jc-item u" href="{e(agent_mail())}" data-ev="Email Chapters">{e(S['agent']['email'])}</a>
<a class="jc-item" href="tel:{e(S['agent']['phone'].replace(' ', ''))}" data-ev="Call Chapters">{e(S['agent']['phone'])}</a>
<span class="jc-item"><span class="mono muted">Direct</span> <a class="u" href="mailto:{e(S['email'])}" data-ev="Email Kevin">{e(S['email'])}</a></span>
</div>
</section>
<section class="next" aria-label="Next project">
<a class="next-in" href="/work/{n['id']}/">
<span class="next-media">{picture(n['id'], 'hero', '100vw', n['client'] + ', ' + n['project'])}</span>
<span class="wrap next-cap"><span class="mono next-k">Next project<span class="next-keys" aria-hidden="true"> · <kbd>←</kbd> <kbd>→</kbd> to browse</span></span><span class="next-t">{e(n['client']).replace('\u2011', '-')}</span><span class="next-s">{e(n['project'])}</span></span>
</a>
</section>
</main>
"""
    html += footer()
    return html


def main():
    if os.path.isdir(DIST):
        shutil.rmtree(DIST)
    os.makedirs(DIST)
    shutil.copytree(os.path.join(ROOT, "static"), os.path.join(DIST, "static"))
    for f in ("apple-touch-icon.png", "site.webmanifest"):   # phones look for these at the top level
        shutil.copy(os.path.join(ROOT, "static", f), os.path.join(DIST, f))
    with open(os.path.join(DIST, "index.html"), "w", encoding="utf-8") as f:
        f.write(build_home())
    for i, j in enumerate(JOBS):
        d = os.path.join(DIST, "work", j["id"])
        os.makedirs(d)
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
            f.write(build_job(i))
    with open(os.path.join(DIST, "404.html"), "w", encoding="utf-8") as f:
        f.write(head("Page not found · " + S["name"], "Page not found", "/static/share.jpg", "/404")
                + header(False)
                + '<main id="top" class="lost">'
                '<video class="lost-v" autoplay muted loop playsinline poster="/static/reel/poster-v8.jpg" aria-hidden="true">'
                '<source src="/static/reel/reel-v8-600x750.mp4" type="video/mp4" media="(max-width: 700px)">'
                '<source src="/static/reel/reel-v8-1280.mp4" type="video/mp4"></video>'
                '<div class="wrap lost-in"><span class="mono lost-k">Error 404 · Scene missing</span>'
                '<h1 class="lost-t">Cut.</h1>'
                '<p class="lost-s">This page has moved, or it was never in the edit.</p>'
                '<p class="lost-l mono"><a href="/#work">Back to the work →</a><a href="/#about">About</a></p></div></main>'
                + footer())
    with open(os.path.join(DIST, "sitemap.xml"), "w", encoding="utf-8") as f:
        urls = [SITE_URL + "/"] + [f"{SITE_URL}/work/{j['id']}/" for j in JOBS]
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                + "".join(f"<url><loc>{u}</loc></url>\n" for u in urls) + "</urlset>\n")
    with open(os.path.join(DIST, "robots.txt"), "w", encoding="utf-8") as f:
        f.write(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n")
    print(f"Built {len(JOBS)} campaign pages into dist/")


if __name__ == "__main__":
    main()
