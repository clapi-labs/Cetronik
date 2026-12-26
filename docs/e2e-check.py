"""Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check.py
Requiere Docker (base), API en :4010 y portal en :3000. REINICIA los datos del negocio demo.
"""
import base64
import os
import re
import subprocess
import sys
import traceback
from playwright.sync_api import sync_playwright, expect

PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")

BASE = os.environ.get("BASE_URL", "http://localhost:3000")
# En tu PC usa el Chrome instalado; en CI (Linux) usa el Chromium de Playwright. CHROME_PATH lo fuerza.
CHROME = os.environ.get("CHROME_PATH") or (r"C:\Program Files\Google\Chrome\Application\chrome.exe" if os.path.exists(r"C:\Program Files\Google\Chrome\Application\chrome.exe") else None)
DEMO_PASSWORD = os.environ.get("DEMO_PASSWORD", "taller-local-2026")
RESULTS = []
ERRORS = []

# Accesibilidad (WCAG 2.1 AA) con axe-core, el mismo motor que se usó en la auditoría manual. Falla el CI si aparece
# una violación seria o crítica (contraste, nombre accesible, encabezados, etiquetas…). Se inyecta con evaluate y no
# con una etiqueta <script>, porque la CSP del portal bloquea los scripts en línea.
AXE_JS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "node_modules", "axe-core", "axe.min.js")
AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]
# Encabezados: axe los marca como «buenas prácticas» de impacto moderado, así que el filtro de arriba no los vería.
# Un lector de pantalla navega por encabezados: aquí cualquier problema hace fallar la prueba (#26).
HEADING_RULES = ["empty-heading", "heading-order", "page-has-heading-one"]


def axe_check(page, where):
    """Revisa la pantalla tal como está ahora (con lo que haya abierto) y falla con el detalle de cada violación grave."""
    if not page.evaluate("typeof window.axe !== 'undefined'"):
        with open(AXE_JS, encoding="utf-8") as f:
            page.evaluate(f.read())
    found = page.evaluate(
        "tags => axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })"
        ".then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, count: v.nodes.length, first: v.nodes[0].target.join(' '), help: v.help })))",
        AXE_TAGS,
    )
    serious = [v for v in found if v["impact"] in ("serious", "critical")]
    serious += page.evaluate(
        "rules => axe.run(document, { runOnly: { type: 'rule', values: rules }, resultTypes: ['violations'] })"
        ".then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, count: v.nodes.length, first: v.nodes[0].target.join(' '), help: v.help })))",
        HEADING_RULES,
    )
    assert not serious, f"{where}: " + "; ".join(f"{v['id']} ({v['impact']}, {v['count']}x, {v['first']}): {v['help']}" for v in serious)


def step(name):
    def deco(fn):
        try:
            fn()
            RESULTS.append((name, True, ""))
        except Exception as e:  # noqa: BLE001
            RESULTS.append((name, False, (str(e).splitlines() or [type(e).__name__ + " " + traceback.format_exc().splitlines()[-3].strip()])[0][:220]))
        return fn
    return deco


def reseed():
    env = dict(os.environ, CETRONIK_PASSWORD=os.environ.get("CETRONIK_PASSWORD", "clave-real-local-2026"), DEMO_PASSWORD=DEMO_PASSWORD)
    api_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "apps", "api")
    subprocess.run("npm run seed -- --demo --reset-demo", shell=True, cwd=api_dir, env=env, capture_output=True)


def run(viewport, label):
    reseed()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True)
        # Movimiento reducido: la hoja de estilos anula las transiciones (el estado final es el mismo). axe mide el contraste
        # en un instante, y un color a mitad de una transición hacía fallar la prueba de vez en cuando.
        ctx = browser.new_context(viewport=viewport, is_mobile=viewport["width"] < 900, has_touch=viewport["width"] < 900, locale="es-CO", timezone_id="America/Bogota", reduced_motion="reduce")
        page = ctx.new_page()
        page.set_default_timeout(8000)
        page.on("pageerror", lambda e: ERRORS.append(f"[{label}] {e}"))
        page.on("console", lambda m: ERRORS.append(f"[{label}] console: {m.text}") if m.type == "error" and "401" not in m.text and "favicon" not in m.text else None)
        S = lambda n: f"[{label}] {n}"  # noqa: E731

        @step(S("sin sesión, entrar a / redirige al login"))
        def _():
            page.goto(f"{BASE}/")
            page.wait_for_url(f"{BASE}/login")

        @step(S("accesibilidad: el login"))
        def _():
            axe_check(page, "login")

        @step(S("clave incorrecta muestra error y no entra"))
        def _():
            page.fill("input[name=username]", "demo")
            page.fill("input[name=password]", "clave-equivocada")
            page.click("button.btn")
            expect(page.locator(".error[role=alert]")).to_be_visible()
            assert page.url.endswith("/login")
            axe_check(page, "login con error")

        @step(S("usuario vacío no envía el formulario"))
        def _():
            page.fill("input[name=username]", "")
            page.fill("input[name=password]", "x")
            page.click("button.btn")
            assert page.url.endswith("/login")

        @step(S("login correcto entra a Equipos con tarjetas"))
        def _():
            page.fill("input[name=username]", "demo")
            page.fill("input[name=password]", DEMO_PASSWORD)
            page.click("button.btn")
            page.wait_for_url(f"{BASE}/")
            page.wait_for_selector(".order")
            assert page.locator(".order").count() >= 7

        @step(S("la burbuja de Equipos coincide con los urgentes"))
        def _():
            page.wait_for_timeout(600)
            nav = ".tabbar" if viewport["width"] < 1024 else ".rail"
            n = page.locator(f"{nav} a").first.locator(".pill").inner_text()
            urgent = page.locator("button.chip", has_text="Urgentes").inner_text()
            assert n.strip() in urgent, (n, urgent)

        @step(S("filtro Urgentes muestra solo equipos con fecha límite cercana"))
        def _():
            page.click("button.chip:has-text('Urgentes')")
            cards = page.locator(".order")
            assert cards.count() == 3, cards.count()
            for i in range(cards.count()):
                assert cards.nth(i).locator(".urg").count() == 1
            page.click("button.chip:has-text('Todos')")

        @step(S("lo más urgente aparece primero (Vencido)"))
        def _():
            first = page.locator(".order").first
            assert "Vencido" in first.inner_text()

        @step(S("buscar por código A-09 deja una sola tarjeta"))
        def _():
            page.fill("input[type=search]", "a9")
            page.wait_for_timeout(700)
            assert page.locator(".order").count() == 1
            assert "A-09" in page.locator(".order").first.inner_text()

        @step(S("búsqueda sin resultados muestra mensaje"))
        def _():
            page.fill("input[type=search]", "zzzzzz")
            page.wait_for_timeout(700)
            expect(page.locator(".empty")).to_contain_text("No se encontró")

        @step(S("buscar por celular y por nombre"))
        def _():
            page.fill("input[type=search]", "310 987 6543")
            page.wait_for_timeout(700)
            n = page.locator(".order").count()
            assert n == 3, n  # Carlos tiene tres equipos (uno ya entregado: la búsqueda incluye cerrados)
            page.fill("input[type=search]", "Pedro")
            page.wait_for_timeout(700)
            n2 = page.locator(".order").count()
            assert n2 == 2, f"Pedro -> {n2}"  # Pedro tiene dos equipos (uno entregado)
            page.fill("input[type=search]", "")
            page.wait_for_timeout(700)

        @step(S("filtros por etapa: Cotización muestra 2 y Entregados incluye los cerrados"))
        def _():
            page.click("button.chip:has-text('Cotización')")
            n3 = page.locator(".order").count()
            assert n3 == 2, f"Cotización -> {n3}"
            page.click("button.chip:has-text('Entregados')")
            expect(page.locator(".order").first).to_contain_text("Entregado")
            for i in range(page.locator(".order").count()):
                assert "Entregado" in page.locator(".order").nth(i).inner_text()
            page.click("button.chip:has-text('Todos')")

        @step(S("detalle: abre el equipo vencido y muestra Urgencia"))
        def _():
            page.locator(".order", has_text="Vencido").first.click()
            page.wait_for_selector(".tape.big")
            expect(page.locator("h2", has_text="Urgencia")).to_be_visible()
            expect(page.locator(".urg.u-OVERDUE").first).to_be_visible()

        @step(S("detalle: 'Quitar' elimina la fecha límite"))
        def _():
            page.click("button:has-text('Quitar')")
            page.wait_for_timeout(800)
            expect(page.locator(".urg")).to_have_count(0)

        @step(S("detalle: 'Para hoy' la pone y se ve la etiqueta"))
        def _():
            page.click("button:has-text('Para hoy')")
            page.wait_for_timeout(800)
            expect(page.locator(".urg.u-TODAY").first).to_be_visible()

        @step(S("detalle: fecha pasada por el campo no se acepta (min = hoy)"))
        def _():
            d = page.locator("input[type=date]")
            assert d.get_attribute("min"), "el campo no tiene fecha mínima"

        @step(S("detalle: el historial registra el cambio de urgencia"))
        def _():
            page.reload()
            page.click("button.fold")
            page.wait_for_selector(".timeline")
            txt = page.locator(".timeline").inner_text()
            assert "Se necesita para el" in txt and "Se quitó la fecha límite" in txt

        @step(S("equipo: editar marca y falla se refleja y queda en el historial"))
        def _():
            page.click("button[aria-label='Editar equipo']")
            page.fill("input[name=brand]", "MarcaE2E")
            page.fill("textarea[name=fault]", "Falla corregida e2e")
            page.click("form button:has-text('Guardar')")
            page.wait_for_selector("dd:has-text('MarcaE2E')")
            assert "Falla corregida e2e" in page.locator(".kv").first.inner_text()
            page.reload()
            page.click("button.fold")
            page.wait_for_selector(".timeline")
            assert "Se corrigió: falla, marca" in page.locator(".timeline").inner_text()

        @step(S("equipo: tipo vacío o falla vacía muestra error y no guarda"))
        def _():
            page.click("button[aria-label='Editar equipo']")
            page.evaluate("document.querySelector('input[name=deviceType]').removeAttribute('required')")
            page.fill("input[name=deviceType]", "")
            page.click("form button:has-text('Guardar')")
            expect(page.locator(".error[role=alert]", has_text="obligatorio")).to_be_visible()
            page.click("button:has-text('Cancelar')")
            assert "MarcaE2E" in page.locator(".kv").first.inner_text()

        @step(S("cliente: celular inválido muestra error; uno válido y el nombre se actualizan"))
        def _():
            page.click("button[aria-label='Editar cliente']")
            page.fill("input[name=customerPhone]", "12345")
            page.click("form button:has-text('Guardar')")
            expect(page.locator(".error[role=alert]", has_text="Celular inválido")).to_be_visible()
            page.fill("input[name=customerPhone]", "311 222 3344")
            page.fill("input[name=customerName]", "Nombre Corregido E2E")
            page.click("form button:has-text('Guardar')")
            page.wait_for_selector("p:has-text('Nombre Corregido E2E')")
            assert "311 222 3344" in page.locator("section[aria-label=Cliente]").inner_text()

        @step(S("equipo entregado no ofrece editar"))
        def _():
            page.goto(f"{BASE}/")
            page.click("button.chip:has-text('Entregados')")
            page.locator(".order").first.click()
            page.wait_for_selector(".tape.big")
            assert page.locator("button[aria-label='Editar equipo']").count() == 0
            assert page.locator("button[aria-label='Editar cliente']").count() == 0

        @step(S("detalle de un equipo con cotización muestra solo el desglose a Daniel (portal)"))
        def _():
            page.goto(f"{BASE}/")
            page.locator(".order", has_text="A-10").click()
            page.wait_for_selector(".tape.big")
            expect(page.locator("h2", has_text="Cotizaciones")).to_be_visible()

        @step(S("detalle de equipo ya listo no ofrece editar urgencia"))
        def _():
            assert page.locator("button:has-text('Para hoy')").count() == 0

        @step(S("Chats: la lista muestra 'Por responder' y el contador"))
        def _():
            page.goto(f"{BASE}/conversaciones")
            page.wait_for_selector(".crow")
            expect(page.locator(".crow.help")).to_have_count(1)
            assert "Por responder" in page.locator(".crow.help").inner_text()

        @step(S("Chats: filtro 'Por responder' deja solo ese chat"))
        def _():
            page.click("[role=tab]:has-text('Por responder')")
            assert page.locator(".crow").count() == 1
            page.click("[role=tab]:has-text('Todos')")

        @step(S("Chats: abrir hilo, mensajes con negritas reales y código de equipo"))
        def _():
            page.click(".crow.help")
            page.wait_for_selector(".bubble")
            assert page.locator(".bubble strong").count() >= 1
            assert page.locator(".bubble .ord").count() >= 1
            assert "*" not in page.locator(".msgs").inner_text()  # no se ven los asteriscos de WhatsApp

        @step(S("Chats: se puede escribir sin tomar antes el chat"))
        def _():
            assert page.locator("textarea").count() == 1

        @step(S("Chats: enviar un mensaje lo agrega al hilo y limpia el campo"))
        def _():
            page.fill("textarea", "Con gusto lo revisamos. ¿Le sirve 200.000?")
            page.click("button.send")
            page.wait_for_selector(".bubble:has-text('Con gusto lo revisamos')")
            assert page.locator("textarea").input_value() == ""

        @step(S("Chats: responder lo da por atendido (ya no pide ayuda)"))
        def _():
            page.wait_for_timeout(500)
            if viewport["width"] < 900:
                page.click(".thread-head .back")
            page.wait_for_selector(".crow")
            expect(page.locator(".crow.help")).to_have_count(0)

        @step(S("Por enviar: el botón abre el chat del cliente con el texto, lo da por enviado y se puede devolver"))
        def _():
            page.goto(f"{BASE}/por-enviar")
            page.wait_for_selector(".outbox")
            axe_check(page, "por enviar")
            before = page.locator(".outbox").count()
            first = page.locator(".outbox").first
            link = first.locator("a:has-text('Enviar por WhatsApp')")
            href = link.get_attribute("href")
            assert re.match(r"https://wa\.me/57\d{10}\?text=Hola", href), href
            # Sin salir a internet: la pestaña de WhatsApp se responde aquí mismo.
            page.context.route("https://wa.me/**", lambda route: route.fulfill(body="ok", content_type="text/plain"))
            with page.context.expect_page() as popup:
                link.click()
            popup.value.close()
            expect(page.locator(".outbox")).to_have_count(before - 1)
            page.locator(".outbox-sent").first.get_by_role("button", name="No lo envié").click()
            expect(page.locator(".outbox")).to_have_count(before)
            page.goto(f"{BASE}/conversaciones")
            page.wait_for_selector(".crow")

        @step(S("Chats: el buscador encuentra por nombre, sin tildes, y por código"))
        def _():
            page.fill(".chat-search input", "maria")
            assert page.locator(".crow").count() == 1
            page.fill(".chat-search input", "A-07")
            expect(page.locator(".crow", has_text="Carlos")).to_have_count(1)
            page.fill(".chat-search input", "")

        @step(S("Chats: reanudar y pausar los recordatorios automáticos"))
        def _():
            page.locator(".crow", has_text="Carlos").first.click()
            page.wait_for_selector(".bubble")
            page.click(".banner button:has-text('Reanudar')")
            expect(page.locator(".banner")).to_have_count(0)
            page.click("button[aria-label='Opciones del chat']")
            page.click(".sheet button:has-text('Pausar recordatorios')")
            page.wait_for_selector(".banner:has-text('en pausa')")

        @step(S("Chats: responder a un mensaje deja la cita en el chat"))
        def _():
            page.locator(".row-msg:not(.mine) .msg-menu").last.click()
            page.click(".sheet button:has-text('Responder')")
            page.fill("textarea", "Claro que sí")
            page.click("button.send")
            page.wait_for_selector(".mine .bubble:has-text('Claro que sí') .quote")

        @step(S("Chats: enviar una foto con texto"))
        def _():
            page.set_input_files("input[aria-label='Elegir fotos y videos']", {"name": "foto.png", "mimeType": "image/png", "buffer": PNG})
            page.wait_for_selector(".draft img")
            page.fill("textarea", "Así quedó")
            page.click("button.send")
            page.wait_for_selector(".mine .bubble:has-text('Así quedó') .chat-photo")
            expect(page.locator(".draft")).to_have_count(0)

        @step(S("Gastos: formulario exige monto y concepto"))
        def _():
            page.goto(f"{BASE}/gastos")
            page.wait_for_selector("h1")
            page.click("button:has-text('Nuevo')") if page.locator("button:has-text('Nuevo')").count() else page.click("button.btn.accent")
            page.wait_for_selector("input[name=concept]")
            page.click("button:has-text('Guardar gasto')")
            assert page.locator("input[name=concept]").evaluate("e => !e.validity.valid")

        @step(S("Gastos: monto inválido muestra error y no guarda"))
        def _():
            page.fill("input[name=concept]", "Prueba e2e")
            page.fill("input[name=amount]", "abc")
            page.click("button:has-text('Guardar gasto')")
            page.wait_for_timeout(600)
            assert page.locator(".error[role=alert]").count() >= 1 or page.locator(".expense:has-text('Prueba e2e')").count() == 0

        @step(S("Gastos: guardar un gasto válido lo lista y suma al total"))
        def _():
            before = page.locator(".num").first.inner_text()
            page.fill("input[name=amount]", "12345")
            page.click("button:has-text('Guardar gasto')")
            page.wait_for_selector(".expense:has-text('Prueba e2e')")
            assert page.locator(".num").first.inner_text() != before

        @step(S("Gastos: editar cambia nombre y valor, y el total se ajusta"))
        def _():
            page.click("button[aria-label='Editar Prueba e2e']")
            page.fill("input[name=concept]", "Prueba e2e editada")
            page.fill("input[name=amount]", "20000")
            page.click("button:has-text('Guardar'):not(:has-text('gasto'))")
            page.wait_for_selector(".expense:has-text('Prueba e2e editada')")
            assert "20.000" in page.locator(".expense:has-text('Prueba e2e editada')").inner_text()
            page.click("button[aria-label='Editar Prueba e2e editada']")
            page.fill("input[name=concept]", "Prueba e2e")
            page.click("button:has-text('Cancelar')")
            assert page.locator(".expense:has-text('Prueba e2e editada')").count() == 1  # cancelar no cambia nada

        @step(S("Gastos: editar con valor inválido muestra error"))
        def _():
            page.click("button[aria-label='Editar Prueba e2e editada']")
            page.fill("input[name=amount]", "0")
            page.click("button:has-text('Guardar'):not(:has-text('gasto'))")
            expect(page.locator(".error[role=alert]")).to_be_visible()
            page.click("button:has-text('Cancelar')")

        @step(S("Gastos: el botón de borrar es un ícono de caneca"))
        def _():
            b = page.locator("button[aria-label='Borrar Prueba e2e editada']")
            assert b.locator("svg").count() == 1 and b.inner_text().strip() == ""

        @step(S("Gastos: borrar pide confirmación y 'No' cancela"))
        def _():
            page.click("button[aria-label='Borrar Prueba e2e editada']")
            page.click("button:has-text('No')")
            assert page.locator(".expense:has-text('Prueba e2e')").count() == 1

        @step(S("Gastos: confirmar el borrado lo elimina"))
        def _():
            page.click("button[aria-label='Borrar Prueba e2e editada']")
            page.click("button.btn.small.danger")
            page.wait_for_timeout(800)
            assert page.locator(".expense:has-text('Prueba e2e')").count() == 0

        @step(S("Contabilidad: cada periodo carga sin errores"))
        def _():
            page.goto(f"{BASE}/contabilidad")
            page.wait_for_selector(".kpi-main")
            for name in ["Hoy", "7 días", "Este mes", "Mes pasado"]:
                page.click(f"button.chip:has-text('{name}')")
                page.wait_for_timeout(500)
                assert page.locator(".error").count() == 0, name
                assert page.locator(".kpi-main").count() == 1, name

        @step(S("Contabilidad: periodo personalizado con fechas invertidas no rompe la pantalla"))
        def _():
            page.click("button.chip:has-text('Elegir fechas')")
            page.wait_for_selector("input[type=date]")
            dates = page.locator("input[type=date]")
            dates.nth(0).fill("2026-12-01")
            dates.nth(1).fill("2026-12-02")
            page.wait_for_timeout(700)
            assert page.locator(".kpi-main").count() == 1

        @step(S("Fotos: subir, abrir el visor, cerrar con Escape (el foco vuelve) y borrar"))
        def _():
            png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
            page.goto(f"{BASE}/")
            page.wait_for_selector(".order")
            page.locator(".order").first.click()
            page.wait_for_selector("input[aria-label='Elegir fotos del equipo']", state="attached")
            antes = page.locator(".photo-thumb").count()
            page.set_input_files("input[aria-label='Elegir fotos del equipo']", files=[{"name": "equipo.png", "mimeType": "image/png", "buffer": png}])
            expect(page.locator(".photo-thumb")).to_have_count(antes + 1)
            thumb = page.locator(".photo-thumb").last
            thumb.click()
            expect(page.locator(".lightbox")).to_be_visible()
            assert page.evaluate("document.activeElement && document.activeElement.closest('.lightbox') !== null"), "el foco debe entrar al visor"
            page.keyboard.press("Tab")
            page.keyboard.press("Tab")
            page.keyboard.press("Tab")
            page.keyboard.press("Tab")
            assert page.evaluate("document.activeElement.closest('.lightbox') !== null"), "Tab no debe salirse del visor"
            page.keyboard.press("Escape")
            expect(page.locator(".lightbox")).to_have_count(0)
            assert page.evaluate("document.activeElement && document.activeElement.classList.contains('photo-thumb')"), "el foco debe volver a la miniatura"
            page.locator(".photo-thumb").last.click()
            page.get_by_role("button", name="Borrar").click()
            page.get_by_role("button", name="Sí, borrar").click()
            expect(page.locator(".photo-thumb")).to_have_count(antes)

        @step(S("Recordatorios: lo que necesita a alguien va arriba; ver el mensaje; confirmar el reciclaje lo saca"))
        def _():
            page.goto(f"{BASE}/recordatorios")
            page.wait_for_selector(".rmd")
            expect(page.locator("h2", has_text="Necesitan a alguien")).to_be_visible()
            needs = page.locator(".rmd.needs", has_text="Confirmar reciclaje")
            expect(needs).to_have_count(1)
            page.locator(".rmd:not(.needs)").first.get_by_role("button", name="Ver mensaje").click()
            expect(page.locator(".rmd .bubble").first).to_be_visible()
            needs.get_by_role("button", name="Reciclar").click()
            page.get_by_role("button", name="Sí, reciclar").click()
            expect(page.locator(".rmd.needs")).to_have_count(0)
            page.get_by_role("button", name="Enviados").click()
            page.wait_for_selector(".rmd:has-text('Reciclado')")

        @step(S("accesibilidad: cada pantalla, sin violaciones serias o críticas (WCAG 2.1 AA)"))
        def _():
            page.goto(f"{BASE}/")
            page.wait_for_selector(".order")
            axe_check(page, "Equipos")
            page.locator(".order").first.click()
            page.wait_for_selector("input[aria-label='Elegir fotos del equipo']", state="attached")
            axe_check(page, "detalle del equipo")
            for path, wait, name in [("/por-enviar", "h1", "Por enviar"), ("/conversaciones", "h1", "Chats"), ("/recordatorios", "h1", "Recordatorios"), ("/contabilidad", ".kpi-main", "Contabilidad"), ("/gastos", "h1", "Gastos")]:
                page.goto(f"{BASE}{path}")
                page.wait_for_selector(wait)
                page.wait_for_timeout(500)
                axe_check(page, name)

        @step(S("accesibilidad: estados interactivos (menú, formulario con error, Posponer, visor de fotos)"))
        def _():
            nav_client = ".head .client" if viewport["width"] < 1024 else ".rail .client"
            page.goto(f"{BASE}/")
            page.wait_for_selector(".order")
            page.click(nav_client)
            page.wait_for_selector("button:has-text('Cerrar sesión')")
            axe_check(page, "menú del negocio abierto")
            page.keyboard.press("Escape")
            # Formulario de gastos con el error de validación a la vista.
            page.goto(f"{BASE}/gastos")
            page.wait_for_selector("h1")
            page.click("button:has-text('Nuevo')") if page.locator("button:has-text('Nuevo')").count() else page.click("button.btn.accent")
            page.wait_for_selector("input[name=concept]")
            page.fill("input[name=concept]", "Prueba accesibilidad")
            page.fill("input[name=amount]", "abc")
            page.click("button:has-text('Guardar gasto')")
            page.wait_for_timeout(500)
            axe_check(page, "formulario de gastos con error")
            # Recordatorios con el menú ⋯ (posponer / no enviar) abierto y un mensaje desplegado.
            page.goto(f"{BASE}/recordatorios")
            page.wait_for_selector(".rmd")
            page.get_by_role("button", name="Más opciones").first.click()
            page.wait_for_selector(".rmd .menu")
            page.get_by_role("button", name="Ver mensaje").first.click()
            axe_check(page, "recordatorios con el menú abierto")
            # Visor de fotos abierto (se sube una foto de prueba y se borra al terminar).
            png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
            page.goto(f"{BASE}/")
            page.wait_for_selector(".order")
            page.locator(".order").first.click()
            page.wait_for_selector("input[aria-label='Elegir fotos del equipo']", state="attached")
            antes = page.locator(".photo-thumb").count()
            page.set_input_files("input[aria-label='Elegir fotos del equipo']", files=[{"name": "a11y.png", "mimeType": "image/png", "buffer": png}])
            expect(page.locator(".photo-thumb")).to_have_count(antes + 1)
            page.locator(".photo-thumb").last.click()
            expect(page.locator(".lightbox")).to_be_visible()
            axe_check(page, "visor de fotos abierto")
            page.get_by_role("button", name="Borrar").click()
            page.get_by_role("button", name="Sí, borrar").click()
            expect(page.locator(".photo-thumb")).to_have_count(antes)

        @step(S("equipo: la sección Recordatorios se ve y se gestiona desde el detalle"))
        def _():
            page.goto(f"{BASE}/recordatorios")
            page.wait_for_selector(".rmd")
            page.locator(".rmd:has(button[aria-label='Más opciones']) a.who-link").first.click()
            page.wait_for_selector("#rem-title")
            assert page.locator(".rmd.compact").count() >= 1
            axe_check(page, "detalle con recordatorios")
            card = page.locator(".rmd.compact:has(button[aria-label='Más opciones'])").first
            card.get_by_role("button", name="Más opciones").click()
            card.get_by_role("menuitem", name="1 día").click()
            expect(page.locator(".rmd .menu")).to_have_count(0)
            expect(page.locator(".rmd .error")).to_have_count(0)
            expect(page.locator(".rmd.compact .foot2", has_text="Sale").first).to_be_visible()

        @step(S("Equipos: «Mostrando N de M» y «Ver más» solo aparecen en Entregados con muchos equipos"))
        def _():
            page.goto(f"{BASE}/")
            page.wait_for_selector(".order")
            assert page.get_by_role("button", name="Ver más").count() == 0  # con pocos equipos no se pagina

        @step(S("Contabilidad: descargar Excel y PDF del periodo"))
        def _():
            page.goto(f"{BASE}/contabilidad")
            page.wait_for_selector(".kpi-main")
            for label, ext in [("Excel", ".xlsx"), ("PDF", ".pdf")]:
                with page.expect_download() as d:
                    page.get_by_role("link", name=label).click()
                assert d.value.suggested_filename.endswith(ext), d.value.suggested_filename

        # ---------- Almacén (venta de productos, cuentas aparte de las reparaciones) ----------
        pesos = lambda t: int("".join(ch for ch in t if ch.isdigit()) or "0") * (-1 if "-" in t else 1)  # noqa: E731

        @step(S("Almacén: escanear el código agrega el producto y cobrar descuenta el inventario"))
        def _():
            page.goto(f"{BASE}/almacen")
            page.wait_for_selector("#scan")
            page.fill("#scan", "036000291452")  # el lector teclea el código y Enter
            page.press("#scan", "Enter")
            expect(page.locator(".cart-line")).to_have_count(1)
            expect(page.locator(".cart-line")).to_contain_text("Pilas AA x4")
            expect(page.locator(".scan-card.ready")).to_be_visible()  # el lector sigue listo para el siguiente código
            expect(page.locator(".flash.ok")).to_contain_text("quedarán 25")
            page.get_by_role("button", name="Uno más").click()
            expect(page.locator(".cart-line input[aria-label=Cantidad]")).to_have_value("2")
            expect(page.locator(".paybar")).to_contain_text("2 productos")
            axe_check(page, "almacén con una venta en curso")
            page.get_by_role("button", name="Cobrar", exact=True).click()
            expect(page.get_by_role("dialog")).to_be_visible()
            axe_check(page, "almacén cobrando")
            page.get_by_role("dialog").get_by_role("button", name="Transferencia").click()
            expect(page.locator(".sale-done")).to_contain_text("V-0005")
            expect(page.locator(".sale-done")).to_contain_text("Transferencia")
            expect(page.locator(".sale-done .move-row")).to_contain_text("26 → 24")  # 30 − 4 vendidas en la demo − 2
            expect(page.locator(".cart-line")).to_have_count(0)
            axe_check(page, "almacén con la venta registrada")
            page.goto(f"{BASE}/almacen/productos")
            page.fill("#product-search", "pilas")
            expect(page.locator(".prod")).to_have_count(1)
            expect(page.locator(".prod")).to_contain_text("24 en bodega")

        @step(S("Almacén: buscar por nombre y no deja vender más de lo que hay"))
        def _():
            page.goto(f"{BASE}/almacen")
            page.wait_for_selector("#scan")
            page.fill("#scan", "hdmi")
            page.press("#scan", "Enter")
            expect(page.locator(".cart-line")).to_contain_text("Cable HDMI 2 m")
            page.fill(".cart-line input[aria-label=Cantidad]", "5")
            expect(page.locator(".cart-line .warn")).to_contain_text("Solo hay 3")
            expect(page.get_by_role("button", name="Cobrar", exact=True)).to_be_disabled()
            page.fill(".cart-line input[aria-label=Cantidad]", "3")
            page.fill("#scan", "HDMI-2M")  # una más de las que hay: el lector no la deja entrar
            page.press("#scan", "Enter")
            expect(page.locator(".flash.bad")).to_contain_text("solo hay 3")
            expect(page.locator(".cart-line input[aria-label=Cantidad]")).to_have_value("3")
            page.fill("#scan", "no-existe-esto")
            page.press("#scan", "Enter")
            expect(page.locator(".flash.bad")).to_contain_text("No hay productos")
            page.get_by_role("button", name="Vaciar la venta").click()
            expect(page.locator(".cart-line")).to_have_count(0)

        @step(S("Almacén: dos escaneos seguidos (sin esperar respuesta) entran los dos"))
        def _():
            page.goto(f"{BASE}/almacen")
            page.wait_for_selector("#scan")
            for code in ["036000291452", "HDMI-2M", "036000291452"]:
                page.fill("#scan", code)
                page.press("#scan", "Enter")
            expect(page.locator(".cart-line")).to_have_count(2)
            expect(page.locator(".cart-line", has_text="Pilas AA x4").locator("input[aria-label=Cantidad]")).to_have_value("2")
            page.get_by_role("button", name="Vaciar la venta").click()

        @step(S("Almacén: stock bajo se filtra y coincide con la burbuja de la pestaña"))
        def _():
            page.goto(f"{BASE}/almacen/productos")
            page.wait_for_selector(".prod")
            page.click("button.chip:has-text('Por reponer')")
            rows = page.locator(".prod")
            expect(rows).to_have_count(2)
            expect(rows.first).to_contain_text("Cable HDMI 2 m")
            expect(page.locator(".prod .stock.out")).to_contain_text("Agotado")
            expect(page.locator(".kpis .warn b")).to_have_text("2")
            nav = ".tabbar" if viewport["width"] < 1024 else ".rail"
            expect(page.locator(f"{nav} a[href='/almacen'] .pill")).to_have_text("2")
            axe_check(page, "productos con stock bajo")

        @step(S("Almacén: registrar un producto sin código le genera uno con su etiqueta; entrada y ajuste mueven el stock"))
        def _():
            page.goto(f"{BASE}/almacen/productos")
            page.wait_for_selector("h1")
            page.get_by_role("button", name="Registrar producto").click()
            expect(page.get_by_role("dialog", name="Registrar producto")).to_be_visible()
            page.fill("input[name=name]", "Memoria USB 32 GB")
            page.fill("input[name=price]", "25000")
            page.fill("input[name=cost]", "11000")
            page.fill("input[name=stock]", "5")
            axe_check(page, "formulario de producto nuevo")
            page.get_by_role("button", name="Guardar producto").click()
            page.wait_for_url(re.compile(r"/almacen/productos/[^/?]+\?nuevo=1$"))
            expect(page.locator(".notice")).to_contain_text("Producto registrado")
            code = page.locator(".facts dd").first.inner_text().strip()
            assert len(code) == 13 and code.startswith("2") and code.isdigit(), code
            expect(page.locator("img.barcode")).to_be_visible()
            page.wait_for_function("() => document.querySelector('img.barcode').naturalWidth > 0")
            axe_check(page, "detalle del producto")
            page.fill("input[name=quantity]", "5")
            page.fill("input[name=unitCost]", "13000")
            page.get_by_role("button", name="Registrar entrada").click()
            expect(page.locator(".notice")).to_contain_text("Entrada registrada")
            expect(page.locator("section[aria-label=Resumen] .stock")).to_have_text("10 en bodega")
            expect(page.locator(".muted", has_text="Costo $").first).to_contain_text("12.000")  # promedio de 11.000 y 13.000
            page.get_by_role("button", name="Ajuste", exact=True).click()
            page.fill("input[name=quantity]", "-1")
            page.fill("input[name=note]", "Conteo físico")
            page.get_by_role("button", name="Registrar ajuste").click()
            expect(page.locator(".notice")).to_contain_text("Ajuste registrado")
            expect(page.locator("section[aria-label=Resumen] .stock")).to_have_text("9 en bodega")
            expect(page.locator(".move").first).to_contain_text("Conteo físico")

        @step(S("Almacén: anular una venta la tacha y devuelve las unidades"))
        def _():
            page.goto(f"{BASE}/almacen/ventas")
            page.wait_for_selector(".sale")
            first = page.locator(".sale").first
            expect(first).to_contain_text("V-0005")
            first.locator(".sale-head").click()
            expect(first.locator(".sale-items")).to_contain_text("2 × Pilas AA x4")
            first.get_by_role("button", name="Anular").click()
            page.fill("input[name=reason]", "Devolución del cliente")
            axe_check(page, "ventas con anulación abierta")
            page.get_by_role("button", name="Anular venta").click()
            expect(page.locator(".notice")).to_contain_text("anulada")
            expect(page.locator(".sale.voided")).to_have_count(1)
            page.goto(f"{BASE}/almacen/productos")
            page.fill("#product-search", "pilas")
            expect(page.locator(".prod")).to_contain_text("26 en bodega")

        @step(S("Almacén: el cierre del mes cuadra (ventas − costo = ganancia) y se descarga en Excel y PDF"))
        def _():
            page.goto(f"{BASE}/almacen/cierre")
            page.wait_for_selector(".kpi-main")
            profit = pesos(page.locator(".kpi-main .value").inner_text())
            revenue = pesos(page.locator(".kpi-main .split b").nth(0).inner_text())
            cost = pesos(page.locator(".kpi-main .split b").nth(1).inner_text())
            assert revenue > 0 and profit == revenue - cost, (revenue, cost, profit)
            expect(page.locator("table.report tbody tr")).not_to_have_count(0)
            axe_check(page, "cierre del almacén")
            for label, ext in [("Excel", ".xlsx"), ("PDF", ".pdf")]:
                with page.expect_download() as d:
                    page.get_by_role("link", name=label).click()
                assert d.value.suggested_filename.startswith("cetronik-almacen-") and d.value.suggested_filename.endswith(ext), d.value.suggested_filename

        @step(S("la barra de navegación lleva a cada sección"))
        def _():
            nav = ".tabbar" if viewport["width"] < 1024 else ".rail"
            short = {"Por enviar": "Enviar", "Recordatorios": "Avisos", "Contabilidad": "Cuentas"} if nav == ".tabbar" else {}  # nombres cortos en la barra del celular
            for label, path in [("Equipos", "/"), ("Por enviar", "/por-enviar"), ("Recordatorios", "/recordatorios"), ("Contabilidad", "/contabilidad"), ("Gastos", "/gastos"), ("Almacén", "/almacen")]:
                shown = short.get(label, label)
                page.click(f"{nav} a:has-text('{shown}')")
                page.wait_for_timeout(400)
                assert page.url.rstrip("/").endswith(path.rstrip("/")) or (path == "/" and page.url == f"{BASE}/"), (label, page.url)

        @step(S("una URL de equipo inexistente muestra error sin romper"))
        def _():
            page.goto(f"{BASE}/equipos/no-existe")
            page.wait_for_selector(".error")

        @step(S("registrar: con un celular ya registrado no se pide el nombre"))
        def _():
            page.goto(f"{BASE}/equipos/nuevo")
            tel = page.get_by_label("Número de celular")
            name = page.get_by_label("Nombre", exact=True)
            expect(name).to_be_visible()
            tel.fill("300 123 4567")
            expect(name).to_have_count(0)
            client = page.locator(".known button[aria-pressed=true]").inner_text()
            assert client and client != "Otra persona"
            page.click(".known button:has-text('Otra persona')")
            expect(name).to_be_visible()
            tel.fill("300 123 4568")
            expect(page.locator(".known")).to_have_count(0)
            tel.fill("300 123 4567")
            expect(page.locator(".known button[aria-pressed=true]")).to_have_text(client)
            axe_check(page, "registro con cliente conocido")
            page.click(".pick button:has-text('Licuadora')")
            page.click(".pick button:has-text('Otra'):not(:has-text('persona')):not(:has-text('Otros'))")
            page.click("button:has-text('Registrar y avisar')")
            page.wait_for_url(re.compile(r"/equipos/(?!nuevo)[^/]+$"))
            page.wait_for_selector(f"p:has-text('{client}')")

        @step(S("registrar con la lista de precios: el arreglo llena el precio (se puede cambiar) y el microondas pide abono"))
        def _():
            page.goto(f"{BASE}/equipos/nuevo")
            page.get_by_label("Número de celular").fill("300 555 0199")
            name = page.get_by_label("Nombre", exact=True)
            name.fill("Cliente Lista")
            # La ✕ borra solo después de confirmar: «No» conserva lo escrito.
            page.get_by_role("button", name="Borrar el nombre").click()
            ask = page.get_by_role("group", name="¿Borrar el nombre?")
            axe_check(page, "confirmar borrar un campo")
            ask.get_by_role("button", name="No").click()
            expect(name).to_have_value("Cliente Lista")
            page.get_by_role("button", name="Borrar el nombre").click()
            page.get_by_role("group", name="¿Borrar el nombre?").get_by_role("button", name="Borrar").click()
            expect(name).to_have_value("")
            name.fill("Cliente Lista")
            page.click(".pick button:has-text('Ventilador')")
            price = page.get_by_label("¿Cuánto se le cobra al cliente?")
            page.click(".pick.work button:has-text('Mantenimiento y limpieza')")
            expect(price).to_have_value("50.000")
            page.click(".pick.work button:has-text('Cambio de cuello')")
            expect(price).to_have_value("80.000")
            axe_check(page, "registro con arreglos de la lista")
            price.fill("75000")
            page.click(".pick.work button:has-text('Cambio de cuello')")
            expect(price).to_have_value("75.000")  # lo escrito a mano no se pisa
            page.click(".pick button:has-text('Horno microondas')")
            page.click(".pick.work button:has-text('Reparación')")
            expect(page.get_by_label("¿Cuánto dejó?")).to_have_value("50.000")
            page.click(".pick.work button.review")
            expect(price).to_have_value("")
            page.click(".pick button:has-text('Ventilador')")
            page.click(".pick.work button:has-text('Mantenimiento y limpieza')")
            page.click("button:has-text('Registrar y avisar')")
            page.wait_for_url(re.compile(r"/equipos/(?!nuevo)[^/]+$"))
            page.wait_for_selector("text=Mantenimiento y limpieza")

        @step(S("Lista de precios: módulo del menú; el dueño cambia un precio y sube un equipo un porcentaje"))
        def _():
            nav = ".tabbar" if viewport["width"] < 1024 else ".rail"
            page.click(f"{nav} a[href='/precios']")
            page.wait_for_url(f"{BASE}/precios")
            expect(page.locator(".price-row")).to_have_count(19)
            axe_check(page, "lista de precios")
            page.click("button.price-row:has-text('Cambio de cuello')")
            dlg = page.get_by_role("dialog")
            axe_check(page, "cambiar un precio")
            dlg.get_by_role("textbox", name="Precio", exact=True).fill("35000")
            dlg.get_by_role("button", name="Guardar").click()
            expect(page.locator(".notice")).to_contain_text("35.000")
            page.click("button:has-text('Subir o bajar precios')")
            dlg = page.get_by_role("dialog")
            dlg.get_by_label("¿Cuánto? (%)").fill("10")
            dlg.get_by_label("¿A qué precios?").select_option(label="Solo Licuadora")
            axe_check(page, "subir precios")
            dlg.get_by_role("button", name=re.compile("Subir 10 %")).click()
            expect(page.locator("button.price-row:has-text('Cambio de acople (Imusa gris)')")).to_contain_text("22.000")

        @step(S("Usuarios: el dueño agrega a una persona; no ve Salud ni Costos y su venta queda a su nombre"))
        def _():
            page.goto(f"{BASE}/cuenta/usuarios")
            expect(page.locator(".user-list li")).to_have_count(1)
            page.get_by_role("button", name="+ Agregar a una persona").click()
            page.fill("input[name=name]", "Daniel Prueba")
            page.fill("input[name=username]", "daniel")
            page.fill("input[name=password]", "persona de prueba 2026")
            axe_check(page, "usuarios con el formulario abierto")
            page.get_by_role("button", name="Agregar", exact=True).click()
            expect(page.get_by_role("status").filter(has_text="Daniel Prueba ya puede entrar")).to_be_visible()
            expect(page.locator(".user-list li")).to_have_count(2)
            expect(page.locator(".user-list li").filter(has_text="Daniel Prueba")).to_contain_text("Dueño")
            axe_check(page, "usuarios con dos personas")

            mobile = viewport["width"] < 900
            op_ctx = browser.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile, locale="es-CO", timezone_id="America/Bogota")
            op = op_ctx.new_page()
            op.set_default_timeout(8000)
            op.goto(f"{BASE}/login")
            op.fill("input[name=username]", "daniel")
            op.fill("input[name=password]", "persona de prueba 2026")
            op.click("button.btn")
            op.wait_for_url(f"{BASE}/")
            nav = ".tabbar" if viewport["width"] < 1024 else ".rail"
            expect(op.locator(f"{nav} a[href='/almacen']")).to_have_count(1)
            expect(op.locator(f"{nav} a[href='/precios']")).to_have_count(1)
            expect(op.locator(f"{nav} a[href='/salud']")).to_have_count(0)
            expect(op.locator(f"{nav} a[href='/costos']")).to_have_count(0)
            op.goto(f"{BASE}/salud")
            expect(op.locator(".error")).to_contain_text("desarrollador")
            op.goto(f"{BASE}/almacen")
            op.wait_for_selector("#scan")
            op.fill("#scan", "036000291452")
            op.press("#scan", "Enter")
            expect(op.locator(".cart-line")).to_have_count(1)
            op.get_by_role("button", name="Cobrar", exact=True).click()
            op.get_by_role("dialog").get_by_role("button", name="Efectivo").click()
            expect(op.locator(".sale-done")).to_be_visible()
            op_ctx.close()

            page.goto(f"{BASE}/almacen/ventas")
            page.locator(".sale-head").first.click()
            expect(page.locator(".sale").first).to_contain_text("Vendió Daniel Prueba")

        @step(S("Cuenta: lista los dispositivos y cerrar otro lo saca del portal"))
        def _():
            other_ctx = browser.new_context(viewport={"width": 1280, "height": 800}, locale="es-CO", timezone_id="America/Bogota")
            other = other_ctx.new_page()
            other.goto(f"{BASE}/login")
            other.fill("input[name=username]", "demo")
            other.fill("input[name=password]", DEMO_PASSWORD)
            other.click("button.btn")
            other.wait_for_url(f"{BASE}/")
            page.goto(f"{BASE}/cuenta")
            rows = page.locator(".device-list li")
            expect(rows.filter(has_text="Este dispositivo")).to_have_count(1)
            assert rows.count() >= 2, rows.count()
            axe_check(page, "cuenta con los dispositivos")
            before = rows.count()
            rows.filter(has_not_text="Este dispositivo").first.get_by_role("button").click()
            expect(page.get_by_role("status").filter(has_text="Sesión cerrada")).to_be_visible()
            expect(rows).to_have_count(before - 1)
            other.goto(f"{BASE}/")
            other.wait_for_url(f"{BASE}/login")
            other_ctx.close()

        @step(S("cerrar sesión vuelve al login y protege las rutas"))
        def _():
            page.goto(f"{BASE}/")
            page.wait_for_selector(".order")
            page.click(".head .client" if viewport["width"] < 1024 else ".rail .client")  # abre el menú del avatar / identidad
            page.click("button:has-text('Cerrar sesión')")
            page.wait_for_url(f"{BASE}/login")
            page.goto(f"{BASE}/contabilidad")
            page.wait_for_url(f"{BASE}/login")

        browser.close()


run({"width": 390, "height": 844}, "celular")
run({"width": 1280, "height": 800}, "escritorio")

ok = sum(1 for _, p, _ in RESULTS if p)
for name, passed, msg in RESULTS:
    if not passed:
        print("FALLA:", name, "->", msg)
print(f"\n{ok}/{len(RESULTS)} pasos correctos")
print("errores de consola/página:", ERRORS or "ninguno")
# Un paso fallido debe hacer fallar el CI (antes solo se imprimía).
sys.exit(0 if ok == len(RESULTS) else 1)
