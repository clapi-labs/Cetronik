import base64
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
PIXEL = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")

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

# ONLY_DEVICES=fold-280,se-320 revisa solo esos (para repartir la revisión en varios procesos). Sin ella, los 12.
if os.environ.get("ONLY_DEVICES"):
    only = os.environ["ONLY_DEVICES"].split(",")
    unknown = set(only) - {d[0] for d in DEVICES}
    assert not unknown, f"tamaños desconocidos: {unknown}"
    DEVICES = [d for d in DEVICES if d[0] in only]

# Script que se ejecuta en la página: busca desbordes y elementos que se salen de la pantalla.
CHECK = """
() => {
  const vw = document.documentElement.clientWidth;
  const out = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > vw + 1) out.push(`la página se desborda en horizontal (${doc.scrollWidth} > ${vw})`);
  const skip = (el) => el.closest('.chips, .no-scrollbar:not(main), svg, [data-allow-scroll], nextjs-portal, #__next-build-watcher') ;
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || el.offsetParent === null && cs.position !== 'fixed') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (skip(el)) continue;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue; // recogido: no se ve
    if (el.closest('.sr-only')) continue; // solo para lectores de pantalla: está recortado a propósito
    // Se sale por la derecha o la izquierda de la pantalla
    if (r.right > vw + 1 || r.left < -1) {
      const tag = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').join('.') : '');
      out.push(`se sale de la pantalla: ${tag} [${Math.round(r.left)}..${Math.round(r.right)}] "${(el.textContent||'').trim().slice(0,40)}"`);
    }
    // Texto cortado dentro de su caja sin elipsis intencional
    if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && el.tagName !== 'INPUT' && cs.textOverflow !== 'ellipsis' && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll' && el.clientWidth > 0 && cs.display !== 'inline') {
      out.push(`texto cortado: ${el.tagName.toLowerCase()}.${el.className} "${(el.textContent||'').trim().slice(0,40)}" (${el.scrollWidth}>${el.clientWidth})`);
    }
  }
  // Objetivos táctiles pequeños
  for (const el of document.querySelectorAll('a, button, input, select, textarea')) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (el.closest('nextjs-portal')) continue;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue;
    if (el.type === 'checkbox' && el.closest('label')) continue; // se toca toda la etiqueta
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
      if (r.height > 0 && getComputedStyle(el).position !== 'fixed' && !el.closest('nextjs-portal, .sr-only, details:not([open]) > :not(summary)')) lowest = Math.max(lowest, r.bottom);
    }
    if (lowest > tb + 1 && main.classList.contains('flush') === false) out.push(`al final de la pantalla, el contenido (${Math.round(lowest)}) queda tapado por la barra inferior (${Math.round(tb)})`);
    main.scrollTop = 0;
  }
  return out;
}
"""

# Las fechas cambian de ancho con la hora en que corre la prueba («5:07 p. m.» o «12:00 a. m.»): se pone siempre la más
# larga posible, para que el resultado no dependa del reloj.
WIDEST_DATE = """() => { for (const el of document.querySelectorAll('.sp-when')) el.textContent = '22 de sept, 12:00 a. m.'; }"""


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

        def check(label, shot=True, full=False):
            page.wait_for_timeout(350)
            page.evaluate(WIDEST_DATE)
            dev[label] = page.evaluate(CHECK)
            if shot:
                if full:  # la pantalla se desplaza por dentro: para verla entera se estira un momento
                    page.set_viewport_size({"width": w, "height": page.evaluate("Math.min(4000, document.querySelector('main').scrollHeight + 200)")})
                page.screenshot(path=str(OUT / f"{name}__{label}.png"))
                if full:
                    page.set_viewport_size({"width": w, "height": h})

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
        # Registrar un equipo: vacío, con todo abierto y un cliente ya registrado, y con un error.
        page.goto(f"{BASE}/equipos/nuevo")
        page.wait_for_selector("form.reg")
        check("3b-registrar")
        page.get_by_label("Número de celular").fill("3001234567")
        page.wait_for_selector(".known")
        page.click(".known button:has-text('Otra persona')")
        # La ✕ de las cajas de texto y su confirmación («Borrar · No») sobre el campo.
        page.get_by_label("Nombre", exact=True).fill("Nombre largo de prueba para el campo")
        page.get_by_role("button", name="Borrar el nombre").click()
        page.wait_for_selector(".clear-ask")
        check("3a-borrar-confirmar")
        page.get_by_role("group", name="¿Borrar el nombre?").get_by_role("button", name="No").click()
        page.click(".pick button:has-text('Ventilador')")
        page.click(".pick.work button >> nth=0")
        check("3b2-registrar-lista")
        page.click(".pick button:has-text('Otros')")
        page.click("[aria-label='Fallas frecuentes'] button:has-text('Otra')")
        page.get_by_label("¿Cuánto se le cobra al cliente?").fill("1250000")
        page.set_input_files("input[aria-label='Elegir fotos del equipo']", [{"name": f"{i}.png", "mimeType": "image/png", "buffer": PIXEL} for i in range(3)])
        for summary in page.locator(".more summary").all():
            summary.click()
        page.get_by_label("¿Cuánto dejó?").fill("150000")
        page.get_by_label("Quien lo deja no es el dueño").check()
        check("3c-registrar-todo", full=True)
        page.click("button:has-text('Registrar y avisar')")
        page.wait_for_selector("form .error")
        check("3d-registrar-error")
        # Cada etapa del equipo con el paso siguiente abierto (sin guardar nada).
        page.goto(f"{BASE}/")
        page.wait_for_selector(".order")
        orders = page.evaluate("fetch('/api/orders').then(r => r.json()).then(l => l.map(o => [o.id, o.status]))")
        steps = {"RECEIVED": "Dar el precio", "QUOTE_SENT": "Ya pagó", "IN_REPAIR": "Ya está reparado", "READY": "Entregar al cliente"}
        for status, button in steps.items():
            order_id = next((i for i, st in orders if st == status), None)
            assert order_id, f"la demostración no tiene un equipo en {status}"
            page.goto(f"{BASE}/equipos/{order_id}")
            page.wait_for_selector(".next-step")
            more = page.locator("button.step-more")
            if more.count():
                more.click()
                check(f"3e-etapa-{status.lower()}")
            page.click(f".next-step button:has-text('{button}')")
            page.click("button[aria-label='Editar cliente']")
            page.click("button[aria-label='Editar equipo']")
            check(f"3f-paso-{status.lower()}", full=True)
        page.goto(f"{BASE}/recordatorios")
        page.wait_for_selector("h1")
        page.wait_for_timeout(500)
        check("3g-avisos", full=True)
        page.goto(f"{BASE}/por-enviar")
        page.wait_for_selector("h1")
        page.wait_for_timeout(500)
        check("3h-por-enviar", full=True)
        page.goto(f"{BASE}/conversaciones")
        page.wait_for_selector(".crow")
        check("4-chats")
        page.click(".crow.help >> nth=0")
        page.wait_for_selector(".bubble")
        check("5-chat")
        page.click("button[aria-label='Agregar fotos o archivos']")
        page.wait_for_selector(".attach-menu")
        check("5b-chat-adjuntar")
        page.click(".msg-menu >> nth=-1")
        page.wait_for_selector(".sheet")
        check("5c-chat-opciones")
        page.click(".sheet .cancel")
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
        # Lista de precios: la lista, cambiar un precio y subir un porcentaje (con la vista previa).
        page.goto(f"{BASE}/precios")
        page.wait_for_selector(".price-row")
        check("9c-precios")
        page.click("button.price-row >> nth=0")
        page.wait_for_selector(".sheet")
        check("9d-precios-cambiar")
        page.keyboard.press("Escape")
        page.get_by_role("button", name="Subir o bajar precios").click()
        page.get_by_label("¿Cuánto? (%)").fill("10")
        check("9e-precios-subir")
        page.keyboard.press("Escape")
        page.goto(f"{BASE}/cuenta/usuarios")
        page.wait_for_selector(".user-list li")
        page.click("text=+ Agregar a una persona")
        page.wait_for_selector("input[name=username]")
        check("13-usuarios")
        page.goto(f"{BASE}/cuenta")
        page.wait_for_selector("h1")
        page.wait_for_timeout(300)
        check("14-cuenta")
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
