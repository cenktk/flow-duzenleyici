"""Render the bilingual README headers using a real Flow sample and offline, simulated account data.

Run after building. Requires local Chrome and Python Playwright.
"""
from base64 import b64encode
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]

def data(mime, contents):
    return 'data:' + mime + ';base64,' + b64encode(contents).decode('ascii')

def render(browser, fixture, photo, language, social=False):
    zh = language == 'zh-CN'
    context = browser.new_context(
        locale=language, offline=True, service_workers='block', accept_downloads=False,
        viewport={'width':480, 'height':920}, device_scale_factor=2)
    try:
        uri = (ROOT / 'dist/app.html').as_uri()
        context.route('**/*', lambda r: r.continue_() if r.request.url == uri
                      or r.request.url.startswith('data:') else r.abort())
        page = context.new_page()
        page.set_default_timeout(8000)
        page.add_init_script(fixture)
        page.goto(uri)
        prompt = ('一只蓝色折纸帆船停在海边浅水里，阳光照亮了贝壳和海玻璃。'
                  if zh else 'A blue origami sailboat in shallow water, with seashells and sea glass lit by the morning sun.')
        page.evaluate("""([prompt,title]) => {
          const a = accountFixture;
          a.draft = prompt;
          Object.assign(a.accounts[0], {title, email:'studio@example.com', credits:50});
        }""", [prompt, '海边的纸船' if zh else 'Paper boats'])
        page.locator('#btn-open-flow').click()
        panel = page.locator('.cf-flow-panel')
        expect(panel).to_contain_text('studio@example.com')
        page.locator('#flow-draft').fill(prompt)
        page.locator('#flow-confirm').click()
        expect(page.locator('.cf-flow-price strong')).to_be_visible()
        assert page.evaluate('accountFixture.calls') == ['status','quote']
        shot = panel.screenshot(animations='disabled')
        panel_uri = data('image/png', shot)
        if not social:
            suffix = 'zh' if zh else 'en'
            (ROOT / 'docs/screenshots' / (suffix + '-flow-price.png')).write_bytes(shot)
            page.evaluate('''() => {
                const [a,b,c] = accountFixture.accounts;
                b.credits = 200;
                b.title = navigator.language.startsWith("zh") ? "河畔" : "Riverside";
                c.title = navigator.language.startsWith("zh") ? "旧时光" : "Back in time";
            }''')
            page.locator('[data-flow-accounts]').click()
            expect(page.locator('[data-flow-add-account]')).to_be_enabled()
            panel.screenshot(path=ROOT/'docs/screenshots'/(suffix+'-flow-accounts.png'), animations='disabled')
            assert page.evaluate('accountFixture.calls') == ['status','quote','macAccounts']
        page.close()
        width, height = (1280,640) if social else (1440,780)
        screen = browser.new_page(viewport={'width':width,'height':height}, offline=True)
        screen.route('**/*', lambda r: r.abort())
        sky = data('image/jpeg',photo)
        logo = data('image/svg+xml',(ROOT/'assets/logo.svg').read_bytes())
        title = '用你的 Google Flow 积分创作' if zh else 'Create with your Google Flow credits'
        detail = '生图和生视频，无需 API Key 或浏览器扩展。' if zh else 'Images and video. No API key or extension needed.'
        foot = '示例账号与报价' if zh else 'Example account and quote'
        screen.set_content(f"""<html lang="{language}"><meta charset="utf-8"><style>
        * {{box-sizing:border-box}}
        body {{margin:0;background:#19212a;color:white;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue','PingFang SC',sans-serif}}
        main {{height:100vh;isolation:isolate;position:relative;overflow:hidden}}
        .sky {{position:absolute;z-index:-2;width:90%;height:90%;top:-3%;object-fit:cover;object-position:50% 50%;left:-12%;mask-image:linear-gradient(#000 75%,transparent 100%)}}
        .fade {{position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,transparent 50%,#12161948 64%,#11151a 78%,#101319),linear-gradient(180deg,#04081065 0%,transparent 25%,transparent 43%,#080d1870 60%,#0b121cf2 100%)}}
        .brand {{display:flex;align-items:center;position:absolute;top:5.3%;left:4.25%;gap:14px;font-size:23px;letter-spacing:-.6px;font-weight:570;text-shadow:0 1px 10px #09152f60}}
        .brand img {{height:62px;margin-left:-6px}}
        section {{position:absolute;left:4.25%;bottom:7%}}
        h1 {{font-size:7.3vw;letter-spacing:-.046em;word-spacing:.06em;font-weight:680;line-height:1.07;margin:0 0 1.35vw -0.35vw}}
        h2 {{font-weight:570;font-size:{'3.12' if zh else '2.78'}vw;letter-spacing:-.024em;line-height:1.25;margin:0 0 .75vw}}
        p {{font-size:1.89vw;color:#f3eee6;letter-spacing:-.02em;margin:0}}
        aside {{position:absolute;top:0;bottom:0;right:4.4%;width:32%;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px}}
        aside img {{max-height:85vh;max-width:100%;border-radius:1.05vw;box-shadow:0 30px 86px #090f1ba0,0 0 0 1px #ffffff24}}
        aside span {{color:#ece7dfa8;font-size:16px;letter-spacing:.02em}}
        </style><main><img class="sky" src="{sky}"><div class="fade"></div>
        <div class="brand"><img src="{logo}">{"Antigravity 插件" if zh else "Plugin for Antigravity"}</div>
        <section><h1>Craft Flow</h1><h2>{title}</h2><p>{detail}</p></section>
        <aside><img src="{panel_uri}"><span>{foot}</span></aside></main>""")
        screen.evaluate("async () => Promise.all([...document.images].map(img=>img.decode()))")
        assert screen.evaluate("document.querySelector('section').getBoundingClientRect().right < document.querySelector('aside').getBoundingClientRect().left")
        filename = 'social-preview.png' if social else 'hero-preview-zh.png' if zh else 'hero-preview.png'
        screen.screenshot(path=ROOT/'docs'/filename)
        screen.close()
    finally:
        context.close()

if __name__ == '__main__':
    if len(sys.argv)!=2:
        raise SystemExit('Usage: python3 scripts/render-readme.py sample.jpg')
    photo=Path(sys.argv[1]).read_bytes()
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        fixture = subprocess.check_output(['node','tests/flow-accounts-ui.test.mjs','--fixture'],
            cwd=ROOT,text=True,env={'PATH':os.environ['PATH'],'HOME':tmp})
        browser = pw.chromium.launch(channel='chrome', headless=True, args=['--disable-background-networking','--disable-sync','--no-first-run'])
        try:
            render(browser,fixture,photo,'zh-CN')
            render(browser,fixture,photo,'en-US')
            render(browser,fixture,photo,'en-US',True)
        finally:
            browser.close()
