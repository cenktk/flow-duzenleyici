"""Verify the local demo and its internal download without network access."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, sys
root=Path(__file__).resolve().parents[1]
version=json.loads((root/'plugin.json').read_text())['version']
dir=Path(sys.argv[1]).resolve()
screens=dir/'验收'
screens.mkdir(exist_ok=True)
doc=dir/'Craft-Flow-Mac.html'
zipfile=dir/f'Craft-Flow-{version}-Mac.zip'
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    try:
        for w in [1440,375,320,900]:
            page=browser.new_page(viewport={'width':w,'height':900},offline=True)
            page.set_default_timeout(7500)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('console',lambda m:errors.append(m.text[:115]) if m.type=='error' else None)
            page.route('**://**/*',lambda r:r.abort() if r.request.url.startswith(('http','https')) else r.continue_())
            page.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s;}}});")
            page.goto(doc.as_uri())
            assert page.locator("#pic").evaluate("async img=>{await img.decode();return img.naturalWidth}") == 2720
            page.screenshot(path=screens/f'Mac-{w}.png')
            assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),w
            page.locator('#movie').click()
            for _ in range(32):
                page.wait_for_timeout(140)
                if page.locator('video').evaluate("v=>v.currentTime>0.12"):break
            assert page.locator('video').evaluate('v=>v.currentTime>0.12'),errors
            assert page.evaluate("document.querySelector('video').videoWidth==640")
            page.locator('#still').click()
            assert page.locator('video').evaluate('v=>v.paused && v.hidden')
            if w==1440:
                with page.expect_download() as downloaded:page.locator('.zip').click()
                file=downloaded.value
                assert file.suggested_filename==zipfile.name and file.path().read_bytes()==zipfile.read_bytes()
                print('Byte-identical ZIP downloaded',file.suggested_filename)
            for choice in ['accounts','price']:
                page.locator('#see-'+choice).click()
                assert page.locator('#'+choice).is_visible()
                assert page.locator('#'+choice).evaluate('async img=>{await img.decode();return img.naturalWidth>0}')
                assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
            page.locator('#copy').click()
            assert page.evaluate('window.copied')=='~/.gemini/config/plugins/'
            page.locator('summary').first.click()
            assert page.locator('details').first.evaluate('e=>e.open')
            print(w,'play, pause, path, FAQ, width',errors)
            assert not errors
            page.close()
    finally:browser.close()
