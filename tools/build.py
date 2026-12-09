"""src/ 의 페이지 본문에 공통 head·머리말·꼬리말·SEO 태그를 붙여 루트에 HTML을 만든다.
문구·제목·FAQ는 data/site.json, 분야는 data/categories.json 에서 읽는다.
실행: python3 tools/build.py
"""
import json, html
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
site = json.loads((ROOT / 'data/site.json').read_text())
cats = json.loads((ROOT / 'data/categories.json').read_text())['categories']
D = site['domain']
esc = lambda s: html.escape(s, quote=True)
icon = lambda i: f'<svg class="ico" aria-hidden="true"><use href="img/icons.svg#{i}"/></svg>'

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' https://cdn.jsdelivr.net; "
       "font-src https://cdn.jsdelivr.net; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co; "
       "object-src 'none'; base-uri 'self'; form-action 'self'")

SCRIPTS = {'index': 'page-home', 'browse': 'page-browse', 'item': 'page-item', 'sell': 'page-sell',
           'my': 'page-my', 'cart': 'page-cart', 'privacy': 'page-static', '404': 'page-static'}


def jsonld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace('</', '<\\/') + '</script>'


def page_ld(name, meta):
    org = {'@type': 'Organization', '@id': f'{D}/#org', 'name': site['name'], 'url': f'{D}/',
           'logo': f'{D}/img/icon-512.png'}
    if name == 'index':
        web = {'@type': 'WebSite', '@id': f'{D}/#website', 'name': site['name'], 'url': f'{D}/', 'inLanguage': 'ko',
               'description': meta['description'], 'publisher': {'@id': f'{D}/#org'},
               'potentialAction': {'@type': 'SearchAction',
                                   'target': {'@type': 'EntryPoint', 'urlTemplate': f'{D}/browse.html?q={{search_term_string}}'},
                                   'query-input': 'required name=search_term_string'}}
        faq = {'@type': 'FAQPage', 'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in site['faq']]}
        return jsonld({'@context': 'https://schema.org', '@graph': [org, web, faq]})
    if name == 'browse':
        return jsonld({'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': meta['title'],
                       'url': f'{D}/browse.html', 'isPartOf': {'@id': f'{D}/#website'},
                       'breadcrumb': {'@type': 'BreadcrumbList', 'itemListElement': [
                           {'@type': 'ListItem', 'position': 1, 'name': '홈', 'item': f'{D}/'},
                           {'@type': 'ListItem', 'position': 2, 'name': '둘러보기', 'item': f'{D}/browse.html'}]}})
    return ''


def head(name, meta):
    path = '' if name == 'index' else f'{name}.html'
    url = f'{D}/{path}'
    robots = meta.get('robots', 'index, follow, max-image-preview:large')
    canonical = '' if name == '404' else f'<link rel="canonical" href="{url}">\n'
    return f'''<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="{site['themeColor']}">
<meta http-equiv="Content-Security-Policy" content="{CSP}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>{esc(meta['title'])}</title>
<meta name="claude:search" content="{esc(meta['search'])}">
<meta name="description" content="{esc(meta['description'])}">
<meta name="robots" content="{robots}">
{canonical}<meta property="og:type" content="website">
<meta property="og:site_name" content="{site['name']}">
<meta property="og:locale" content="ko_KR">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{esc(meta['title'])}">
<meta property="og:description" content="{esc(meta['description'])}">
<meta property="og:image" content="{D}/img/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{site['name']} — {esc(site['tagline'])}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(meta['title'])}">
<meta name="twitter:description" content="{esc(meta['description'])}">
<meta name="twitter:image" content="{D}/img/og.png">
<link rel="icon" href="img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="img/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="img/apple-touch-icon.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="css/style.css">
{page_ld(name, meta)}
<script src="js/vendor/supabase.js" defer></script>
<script type="module" src="js/{SCRIPTS[name]}.js"></script>
</head>'''


def header(name):
    cur = ' aria-current="page"'
    links = ''.join(f'<li><a href="{h}"{cur if h == name + ".html" else ""}>{t}</a></li>' for h, t in site['nav'])
    return f'''<body>
<a class="skip" href="#main">본문 바로가기</a>
<header class="site-header">
  <div class="header-inner">
    <a class="logo" href="index.html" aria-label="{site['name']} 홈"><img src="img/favicon.svg" width="30" height="30" alt=""><span>{site['name']}</span></a>
    <nav aria-label="주요 메뉴"><ul>{links}</ul></nav>
    <a class="cart-link" href="cart.html" aria-label="장바구니"{cur if name == "cart" else ""}><svg class="ico" aria-hidden="true"><use href="img/icons.svg#cart"/></svg><span id="cart-count" hidden>0</span></a>
    <a class="btn primary small header-cta" href="sell.html">판매 등록</a>
  </div>
</header>'''


def footer():
    cat_links = ''.join(f'<li><a href="browse.html?cat={c["id"]}">{esc(c["name"])}</a></li>' for c in cats)
    svc = ''.join(f'<li><a href="{h}">{t}</a></li>' for h, t in site['nav'][1:]) + '<li><a href="cart.html">장바구니</a></li><li><a href="privacy.html">개인정보 처리 안내</a></li>'
    return f'''<footer class="site-footer">
  <div class="wrap footer-grid">
    <div class="footer-brand">
      <a class="logo" href="index.html"><img src="img/favicon.svg" width="30" height="30" alt=""><span>{site['name']}</span></a>
      <p>{esc(site['tagline'])}. 올리면 자동 분류·비밀키 검사·가격 추천까지.</p>
      <div class="footer-actions">
        <button type="button" class="btn ghost small" id="share-btn">공유하기</button>
        <button type="button" class="btn ghost small" id="feedback-btn">의견 보내기</button>
      </div>
    </div>
    <nav aria-labelledby="f-cat"><h2 id="f-cat">분야</h2><ul>{cat_links}</ul></nav>
    <nav aria-labelledby="f-svc"><h2 id="f-svc">서비스</h2><ul>{svc}</ul></nav>
  </div>
  <div class="wrap footer-bottom">
    <span>© 2026 {site['name']} · 체험판(MVP)</span>
    <a href="privacy.html">개인정보 처리 안내</a>
  </div>
</footer>
</body>
</html>
'''


def fill(body):
    chips = ''.join(f'<a href="browse.html?cat={c["id"]}">{icon(c["id"])}{esc(c["name"])}</a>' for c in cats)
    chips_data = ''.join(f'<a href="browse.html?cat={c["id"]}" data-cat="{c["id"]}">{icon(c["id"])}{esc(c["name"])}</a>' for c in cats)
    cards = ''.join(
        f'<li><a href="browse.html?cat={c["id"]}"><span class="ico-box">{icon(c["id"])}</span><b>{esc(c["name"])}</b><small>{esc(c["desc"])}</small></a></li>'
        for c in cats)
    tabs = ''.join(f'<button type="button" role="tab" id="tab-{c["id"]}" data-cat="{c["id"]}" aria-selected="false" aria-controls="rec-panel" tabindex="-1">{icon(c["id"])}{esc(c["name"])}</button>' for c in cats)
    faq = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in site['faq'])
    return (body.replace('{{CAT_CHIPS}}', chips).replace('{{CAT_CHIPS_DATA}}', chips_data)
            .replace('{{CAT_CARDS}}', cards).replace('{{CAT_TABS}}', tabs).replace('{{FAQ}}', faq))


for name, meta in site['pages'].items():
    body = fill((ROOT / f'src/{name}.html').read_text().strip())
    (ROOT / f'{name}.html').write_text(head(name, meta) + '\n' + header(name) + '\n' + body + '\n' + footer())

# sitemap.xml · robots.txt · manifest
urls = ['', 'browse.html', 'sell.html', 'privacy.html'] + [f'browse.html?cat={c["id"]}' for c in cats]
sm = ''.join(f'  <url><loc>{html.escape(f"{D}/{u}")}</loc><changefreq>{"daily" if "browse" in u or u == "" else "monthly"}</changefreq></url>\n' for u in urls)
(ROOT / 'sitemap.xml').write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{sm}</urlset>\n')
(ROOT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\nDisallow: /my.html\nDisallow: /cart.html\n\nSitemap: {D}/sitemap.xml\n')
(ROOT / 'manifest.webmanifest').write_text(json.dumps({
    'name': f"{site['name']} — {site['tagline']}", 'short_name': site['name'], 'lang': 'ko', 'start_url': 'index.html',
    'display': 'standalone', 'background_color': site['themeColor'], 'theme_color': site['themeColor'],
    'icons': [{'src': 'img/icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
              {'src': 'img/icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
              {'src': 'img/favicon.svg', 'sizes': 'any', 'type': 'image/svg+xml'}]}, ensure_ascii=False, indent=2))
print('built', len(site['pages']), 'pages')
