from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("path", type=Path, nargs="?", default=Path("dist/ArcWitness.html"))
parser.add_argument("--channel")
parser.add_argument("--screens", type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel)
    page = browser.new_page(offline=True, viewport={"width": 1400, "height": 950})
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
    page.goto(args.path.resolve().as_uri())
    loc = page.locator
    for width in (1400, 1024, 820, 320, 390):
        page.set_viewport_size({"width":width, "height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        if args.screens and width in (1400,390):
            args.screens.mkdir(exist_ok=True, parents=True)
            img = "preview.png" if width == 1400 else "mobile.png"
            page.screenshot(path=args.screens / img, full_page=True)
    import subprocess
    import sys
    def report():
        with page.expect_download() as dl:
            loc("#export").click()
        path=dl.value.path()
        subprocess.run([sys.executable,"tools/verify.py",str(path)],check=True)
        obj=json.loads(path.read_bytes())
        assert "data:image" not in str(obj)
        return obj
    assert report()["ranges"]==[[205,218]]
    loc("#seek").focus()
    page.keyboard.press("Home")
    assert "205" in loc("#diameter").inner_text()
    loc("#noisy").click()
    dirty=report()
    assert dirty["accepted"]==[] and dirty["review"][0]["point"]==4
    loc("#review button").first.click()
    assert page.evaluate("high")==4
    loc("#undo").click()
    assert "205" in loc("#answer").inner_text()
    with page.expect_download() as dl:
        loc("#image").click()
    assert dl.value.path().read_bytes().startswith(b"\x89PNG")
    page.set_viewport_size({"width":1400,"height":950})
    # A single custom image uses single-trace mode. Calibrate a 200 px length to 100 mm.
    import base64
    picture=page.evaluate("""()=>{
        const c=document.createElement('canvas')
        c.width=800;c.height=480
        const g=c.getContext('2d')
        g.fillStyle='#654321';g.fillRect(0,0,c.width,c.height)
        g.strokeStyle='white';g.beginPath();g.arc(400,240,150,0,Math.PI*2);g.stroke()
        return c.toDataURL().split(',')[1]
    }""")
    loc("#file").set_input_files({"name":"circle.png","mimeType":"image/png","buffer":base64.b64decode(picture)})
    page.wait_for_function("!current().sample")
    assert not loc("#pair").is_checked()
    loc("#mm").fill("100")
    loc("#mm").press("Tab")
    def tap(x,y):
        a=page.evaluate("({x:frame.x,y:frame.y,s:frame.s})")
        loc("#desk").click(position={"x":a["x"]+x*a["s"],"y":a["y"]+y*a["s"]})
    tap(80,410)
    tap(280,410)
    for x,y in [(250,240),(400,90),(550,240),(400,390)]:
        tap(x,y)
    assert loc("#export").is_enabled()
    data=report()
    assert any(q["d"]==150 for q in data["accepted"]),data["ranges"]
    loc("#remove").click()
    tap(250,240)
    assert page.evaluate("current().trace.points.length")==3
    loc("#undo").click()
    assert page.evaluate("current().trace.points.length")==4
    loc("#plus").click()
    assert page.evaluate("view.z>1")
    loc("#home").click()
    assert page.evaluate("view.z==1")
    loc("#clear").click()
    assert loc("#export").is_disabled()
    assert not errors, errors
    browser.close()
    print("PASS offline desktop, mobile, interactions and exports")
