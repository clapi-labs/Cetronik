import os
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

"""Prueba de diseño responsivo (Playwright): python docs/responsive-check.py <carpeta de salida>. Requiere portal en :3000 y usuario demo."""
OUT = Path(sys.argv[1])
OUT.mkdir(exist_ok=True, parents=True)
BASE = os.environ.get("BASE_URL", "http://localhost:3000")
# En tu PC usa el Chrome instalado; en CI (Linux) usa el Chromium de Playwright. CHROME_PATH lo fuerza.
CHROME = os.environ.get("CHROME_PATH") or (r"C:\Program Files\Google\Chrome\Application\chrome.exe" if os.path.exists(r"C:\Program Files\Google\Chrome\Application\chrome.exe") else None)
DEMO_PASSWORD = os.environ.get("DEMO_PASSWORD", "taller-local-2026")

# (nombre, ancho, alto, móvil)
DEVICES = [
    ("se-320", 320, 568, True),        # iPhone SE 1 / Android muy pequeño
    ("android-360", 360, 640, True),   # Android común
    ("iphone-375", 375, 667, True),    # iPhone 8 / SE 2
    ("iphone-390", 390, 844, True),    # iPhone 12-14
    ("android-412", 412, 915, True),   # Pixel / Galaxy
    ("iphone-430", 430, 932, True),    # iPhone Pro Max
    ("fold-280", 280, 653, True),      # Galaxy Fold cerrado
    ("tablet-768", 768, 1024, True),   # iPad mini / tablet vertical
    ("tablet-820", 820, 1180, True),   # iPad Air
    ("tablet-1024", 1024, 768, True),  # iPad horizontal
    ("tablet-land-1180", 1180, 820, True),
    ("celular-horizontal", 844, 390, True),  # celular acostado
]

# Script que se ejecuta en la página: busca desbordes y elementos que se salen de la pantalla.
CHECK = """
() => {
  const vw = document.documentElement.clientWidth;
  const out = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > vw + 1) out.push(`la página se desborda en horizontal (${doc.scrollWidth} > ${vw})`);
  const skip = (el) => el.closest('.chips, .no-scrollbar, svg, [data-allow-scroll], nextjs-portal, #__next-build-watcher') ;
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || el.offsetParent === null && cs.position !== 'fixed') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (skip(el)) continue;
    if (el.closest('.sr-only')) continue; // solo para lectores de pantalla: está recortado a propósito
    // Se sale por la derecha o la izquierda de la pantalla
    if (r.right > vw + 1 || r.left < -1) {
      const tag = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').join('.') : '');
      out.push(`se sale de la pantalla: ${tag} [${Math.round(r.left)}..${Math.round(r.right)}] "${(el.textContent||'').trim().slice(0,40)}"`);
    }
    // Texto cortado dentro de su caja sin elipsis intencional
    if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis' && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll' && el.clientWidth > 0 && cs.display !== 'inline') {
      out.push(`texto cortado: ${el.tagName.toLowerCase()}.${el.className} "${(el.textContent||'').trim().slice(0,40)}" (${el.scrollWidth}>${el.clientWidth})`);
    }
  }
  // Objetivos táctiles pequeños
  for (const el of document.querySelectorAll('a, button, input, select, textarea')) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (el.closest('nextjs-portal')) continue;
    if (el.tagName === 'A' && el.closest('.card, p, li, .menu, .muted') && r.height < 28) continue;
    if (Math.min(r.width, r.height) < 32) out.push(`objetivo táctil pequeño (${Math.round(r.width)}x${Math.round(r.height)}): ${el.tagName.toLowerCase()}.${el.className} "${(el.textContent||el.getAttribute('aria-label')||'').trim().slice(0,30)}"`);
  }
  // Contenido tapado por la barra inferior: se baja hasta el final y el último elemento debe quedar por encima de la barra
  const main = document.querySelector('main');
  const tab = document.querySelector('.tabbar');
  if (main && tab && getComputedStyle(tab).display !== 'none') {
    main.scrollTop = main.scrollHeight;
    const tb = tab.getBoundingClientRect().top;
    let lowest = 0;
    for (const el of main.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && getComputedStyle(el).position !== 'fixed' && !el.closest('nextjs-portal')) lowest = Math.max(lowest, r.bottom);
    }
    if (lowest > tb + 1 && main.classList.contains('flush') === false) out.push(`al final de la pantalla, el contenido (${Math.round(lowest)}) queda tapado por la barra inferior (${Math.round(tb)})`);
    main.scrollTop = 0;
  }
  return out;
}
"""


def login(page):
    page.goto(f"{BASE}/login")
    page.wait_for_selector("input[name=username]")
    page.fill("input[name=username]", "demo")
    page.fill("input[name=password]", DEMO_PASSWORD)
    page.click("button.btn")
    page.wait_for_url(f"{BASE}/")
    page.wait_for_selector(".order")


results = {}
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True)
    # Un solo inicio de sesión (el login limita los intentos por minuto) y se reutiliza.
    boot = browser.new_context(viewport={"width": 1000, "height": 800}, locale="es-CO")
    bp = boot.new_page()
    login(bp)
    STATE = boot.storage_state()
    boot.close()
    for name, w, h, mobile in DEVICES:
        ctx = browser.new_context(storage_state=STATE, viewport={"width": w, "height": h}, device_scale_factor=2 if w < 900 else 1, is_mobile=mobile, has_touch=mobile, locale="es-CO", timezone_id="America/Bogota")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        dev = {}

        def check(label, shot=True):
            page.wait_for_timeout(350)
            dev[label] = page.evaluate(CHECK)
            if shot:
                page.screenshot(path=str(OUT / f"{name}__{label}.png"))

        # Login (se ve sin sesión: se limpia la cookie un momento)
        ctx.clear_cookies()
        page.goto(f"{BASE}/login")
        page.wait_for_selector("input[name=username]")
        check("1-login")
        ctx.add_cookies(STATE["cookies"])
        page.goto(f"{BASE}/")
        page.wait_for_selector(".order")
        check("2-equipos")
        page.click(".order.hot >> nth=0")
        page.wait_for_selector(".tape.big")
        check("3-detalle")
        page.goto(f"{BASE}/conversaciones")
        page.wait_for_selector(".crow")
        check("4-chats")
        page.click(".crow.help >> nth=0")
        page.wait_for_selector(".bubble")
        check("5-chat")
        page.goto(f"{BASE}/contabilidad")
        page.wait_for_selector(".kpi-main")
        page.wait_for_timeout(500)
        check("6-contabilidad")
        page.goto(f"{BASE}/gastos")
        page.wait_for_selector("h1")
        page.wait_for_timeout(500)
        check("7-gastos")
        # Almacén: la venta con dos productos (la fila más ancha), la lista, el detalle, las ventas y el cierre.
        page.goto(f"{BASE}/almacen")
        page.wait_for_selector("#scan")
        for i, code in enumerate(["036000291452", "HDMI-2M"]):
            page.fill("#scan", code)
            page.press("#scan", "Enter")
            page.wait_for_selector(f".cart-line >> nth={i}")
        check("8-almacen-vender")
        page.get_by_role("button", name="Cobrar", exact=True).click()
        page.wait_for_selector(".sheet")
        check("8b-almacen-cobrar")
        page.goto(f"{BASE}/almacen/productos")
        page.wait_for_selector(".prod")
        check("9-almacen-productos")
        page.get_by_role("button", name="Registrar producto").click()
        page.wait_for_selector(".sheet")
        check("9b-almacen-registrar")
        page.keyboard.press("Escape")
        page.click(".prod-head >> nth=0")
        page.wait_for_selector("img.barcode")
        check("10-almacen-producto")
        page.goto(f"{BASE}/almacen/ventas")
        page.click("button.chip:has-text('Este mes')")
        page.wait_for_selector(".sale")
        page.click(".sale-head >> nth=0")
        check("11-almacen-ventas")
        page.goto(f"{BASE}/almacen/cierre")
        page.wait_for_selector(".kpi-main")
        page.wait_for_timeout(300)
        check("12-almacen-cierre")
        page.goto(f"{BASE}/cuenta/usuarios")
        page.wait_for_selector(".user-list li")
        page.click("text=+ Agregar a una persona")
        page.wait_for_selector("input[name=username]")
        check("13-usuarios")
        dev["_errores_js"] = errors
        results[name] = dev
        ctx.close()
    browser.close()

(OUT / "report.json").write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
total = 0
for name, dev in results.items():
    for label, issues in dev.items():
        if issues:
            total += len(issues)
            print(f"\n[{name}] {label}")
            for i in issues[:8]:
                print("  -", i)
print("\nTOTAL de problemas:", total)
sys.exit(1 if total else 0)
