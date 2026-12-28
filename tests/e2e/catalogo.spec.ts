/**
 * El catálogo de interactuables, fijado contra la guía de verdad.
 *
 * Las reglas de docs/CATALOGO.md se pueden deshacer sin que nada se queje: basta un
 * `border-radius` escrito a mano en un módulo, o un botón donde tocaba un enlace. Estas pruebas
 * miran lo que el navegador calcula, no lo que el CSS dice, así que también atrapan el caso que
 * costó encontrar: una regla compartida ganándole a la del módulo por el orden del paquete.
 */
import { expect, type Page, type Route, test } from './base.ts'
import {
  dataset,
  esc,
  isMobile,
  medirEsquinas,
  openApp,
  rutaZona,
  waitForMap,
  waitForSheet,
  ZONA_GRANDE,
} from './helpers.ts'

/** Las cinco formas que el catálogo permite en lo que se pulsa, más las dos que no son un radio. */
const FORMAS_PERMITIDAS = new Set([
  '999px', // cápsula: elegir de un conjunto
  '8px', // control: ejecutar y escribir
  '50%', // redondo: perilla, identidad y atajos de ratón
  '0px', // sin caja: navegar, y lo que recorta su contenedor
])

/** Lo que mide un control, en píxeles. Nada que se pulse puede quedar por debajo de los 24 de WCAG. */
const ALTOS_PERMITIDOS = new Set([24, 32, 36, 40])

test.describe('catálogo de interactuables', () => {
  test('todo lo que se pulsa lleva una de las cinco formas del catálogo', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)

    const sueltos = await page.evaluate(
      (permitidas) => {
        const fuera: { pieza: string; radio: string }[] = []
        for (const el of document.querySelectorAll('button, a[href], input, select, textarea')) {
          // El panel de depuración solo existe en desarrollo y queda fuera del catálogo.
          if (el.closest('[class*="debug"]')) continue
          const c = getComputedStyle(el)
          const esquinas = [
            c.borderTopLeftRadius,
            c.borderTopRightRadius,
            c.borderBottomRightRadius,
            c.borderBottomLeftRadius,
          ]
          // Una silueta (la gota, el banderín) no es un radio: se recorta, y eso se mira aparte.
          if (c.clipPath !== 'none') continue
          for (const esquina of new Set(esquinas)) {
            if (!permitidas.includes(esquina)) {
              fuera.push({ pieza: el.className || el.tagName.toLowerCase(), radio: esquina })
            }
          }
        }
        return fuera
      },
      [...FORMAS_PERMITIDAS],
    )

    expect(sueltos, 'piezas con una esquina que no está en el catálogo').toEqual([])
  })

  test('ningún control queda por debajo del objetivo mínimo de WCAG', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)

    const pequenos = await page.evaluate(
      (permitidos) => {
        const fuera: { pieza: string; alto: number }[] = []
        for (const el of document.querySelectorAll('button, [role="switch"], select')) {
          if (el.closest('[class*="debug"]')) continue
          // Los marcadores del mapa tienen vocabulario propio: no son controles de la interfaz.
          if (el.className.includes('_marker_')) continue
          // El avatar mide lo que la barra superior, a propósito, y eso se mira en su propia prueba.
          if (el.className.includes('_avatar_')) continue
          const caja = el.getBoundingClientRect()
          // Lo que no se ve no se puede pulsar, y el velo de los diálogos ocupa la pantalla entera.
          if (caja.height === 0 || caja.height > 64) continue
          if (!permitidos.includes(Math.round(caja.height))) {
            fuera.push({
              pieza: el.className || el.tagName.toLowerCase(),
              alto: Math.round(caja.height),
            })
          }
        }
        return fuera
      },
      [...ALTOS_PERMITIDOS],
    )

    expect(pequenos, 'controles con un alto que no es del catálogo').toEqual([])
  })

  test('el avatar mide lo que la barra que lo contiene', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)

    /*
     * La única pieza con un alto propio, y es deliberado: la barra superior calcula su alto una
     * sola vez (el alto de control más el aire de la tarjeta) y el círculo del perfil lo hereda, de
     * forma que los dos miden lo mismo en cualquier pantalla. Si alguna vez dejan de coincidir, la
     * fila se ve torcida sin que se sepa por qué.
     */
    const avatar = page.getByRole('button', { name: /Tu Zibatá/ })
    const tarjeta = page.locator('[class*="_searchCard_"]')
    const a = await avatar.boundingBox()
    const t = await tarjeta.boundingBox()
    expect(Math.round(a?.height ?? 0)).toBe(Math.round(t?.height ?? -1))
  })

  test('todo control lleva la letra de su papel, no la de lo que lo rodea', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)

    /*
     * La tipografía de control vive dentro de cada familia, no en `.base`, y esta prueba es la que
     * lo sostiene. Vivió en `.base`, y un módulo que compusiera `boton principal` sin componer
     * también `base` heredaba la letra del texto que lo rodeaba: "Cómo llegar" salía a 15 px y peso
     * 400 en vez de 13 y 600. Se veía a simple vista y no lo cazó ninguna puerta, porque ninguna
     * miraba la letra.
     */
    const sueltos = await page.evaluate(() => {
      const fuera: { pieza: string; letra: number; peso: string }[] = []
      /*
       * Solo las familias que cargan tipografía. Quedan fuera `zonaPulsable` (la tarjeta de un
       * lugar, el renglón del índice: son composiciones, y cada trozo de dentro lleva su papel) y
       * `enlace` (un enlace de texto hereda el cuerpo del párrafo donde vive, que es lo correcto).
       */
      const familias = ['_pildora_', '_boton_', '_botonIcono_', '_dia_', '_campo_']
      for (const el of document.querySelectorAll('button, a[href], select, input, textarea')) {
        if (el.closest('[class*="debug"]')) continue
        const clases = String(el.className)
        if (!familias.some((f) => clases.includes(f))) continue
        const c = getComputedStyle(el)
        const letra = Math.round(Number.parseFloat(c.fontSize))
        const esCampo = clases.includes('_campo_')
        const bien = esCampo ? letra === 16 : letra === 13 && c.fontWeight === '500'
        if (!bien) fuera.push({ pieza: clases, letra, peso: c.fontWeight })
      }
      return fuera
    })

    expect(sueltos, 'controles con una letra que no es la de su papel').toEqual([])
  })

  test('los dos estados del interruptor se distinguen entre sí', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)

    const interruptor = page.getByRole('switch').first()
    await expect(interruptor).toBeVisible()
    const via = interruptor.locator('> *').first()

    /*
     * WCAG 1.4.11 pide que los estados de un control se distingan, y aquí el que los lleva es la
     * **vía**: pasa de arena apagada a olivo. La perilla refuerza con su posición y con el color de
     * su icono, pero no carga el contraste.
     *
     * Esta prueba midió antes la perilla contra la vía, y era medir lo que no tocaba: obligaba a
     * una vía oscura o a un filete en la perilla, y las dos cosas hacían que el estado de reposo se
     * viera más fuerte que el de puesto, que es lo contrario de lo que debe pasar.
     *
     * El color se lee con `expect.poll` y no tras una espera fija: la vía cambia con una transición
     * y, además, React reemplaza el nodo al cambiar de estado. Una referencia tomada antes del clic
     * se queda apuntando a un nodo desconectado que nunca cambia de color, que es como esta misma
     * prueba llegó a dar un contraste de 1 estando todo bien.
     */
    const lum = (c: string) => {
      const [r = 0, g = 0, b = 0] = (c.match(/\d+/g) ?? []).slice(0, 3).map(Number)
      const canal = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b)
    }
    const color = async () => via.evaluate((e) => getComputedStyle(e).backgroundColor)
    const apagado = lum(await color())

    await interruptor.click()
    await expect(interruptor).toHaveAttribute('aria-checked', 'true')

    /*
     * Se espera al contraste y no a "que el color cambie": la vía va con transición, y preguntar
     * por el primer color distinto devuelve un tono a medio camino. Así la espera y la aserción son
     * la misma cosa.
     */
    await expect
      .poll(
        async () => {
          const puesto = lum(await color())
          return (Math.max(apagado, puesto) + 0.05) / (Math.min(apagado, puesto) + 0.05)
        },
        { timeout: 5000 },
      )
      .toBeGreaterThanOrEqual(3)
  })

  test('lo que tiene dirección propia es un enlace, no un botón', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)
    await waitForSheet(page)

    /*
     * Cinco piezas eran botones teniendo ruta, y mientras lo fueron no se podían abrir en otra
     * pestaña, ni copiar, ni encontrar desde fuera. Aquí se comprueban las dos que se alcanzan
     * desde la portada en cualquier tamaño.
     *
     * En móvil la hoja llega asomada y el índice no está pintado: se abre como lo abriría
     * cualquiera, con el botón que lo dice.
     */
    const abrir = page.getByRole('button', {
      name: isMobile(page) ? 'Ver las zonas' : 'Explora Zibatá',
    })
    if (await abrir.isVisible()) {
      await abrir.click()
      await waitForSheet(page)
    }

    const renglon = page.getByRole('link', {
      name: new RegExp(`^${esc(ZONA_GRANDE.name)}, \\d+ lugares`),
    })
    await expect(renglon).toHaveAttribute('href', new RegExp(`/${rutaZona(ZONA_GRANDE)}$`))

    /*
     * Y las páginas de información. Van en el pie de Tu Zibatá, que existe en los dos tamaños; la
     * franja de la guía lleva las mismas pero solo se dibuja en escritorio.
     */
    await page.getByRole('button', { name: /Tu Zibatá/ }).click()
    const acerca = page.getByRole('link', { name: 'Acerca' }).first()
    await expect(acerca).toHaveAttribute('href', /\/info\/acerca$/)
  })

  test('una superficie apoyada en la esquina de otra resta su relleno', async ({ page }) => {
    await openApp(page, { path: 'info/tutorial' })
    // Se mide la tarjeta real, no el esqueleto que la sustituye mientras llega su fragmento.
    await expect(page.getByRole('dialog', { name: '¿Cómo me muevo por el mapa?' })).toBeVisible()
    await expect(page.getByRole('status', { name: 'Cargando…' })).toHaveCount(0)

    /*
     * La concentricidad de Apple, y lo que Material pide en el fondo: dos curvas concéntricas con
     * el mismo radio se ven mal, y es de lo poco que el ojo detecta sin saber por qué. El radio de
     * dentro es el de fuera menos el relleno.
     *
     * Solo aplica donde **se ve**, que es cuando la superficie de dentro se apoya en una esquina de
     * la de fuera. Una tarjeta a mitad de una lista que se desplaza no toca ninguna esquina, así
     * que ahí manda el tamaño y no la resta. Y no aplica a los controles: su forma la decide el
     * tipo de acción, que es una regla más fuerte que esta.
     */
    const fuera = await page.evaluate(() => {
      const radio = (e: Element) =>
        Math.round(Number.parseFloat(getComputedStyle(e).borderTopLeftRadius))
      const esSuperficie = (el: Element) => {
        const c = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        const opaca =
          c.backgroundColor !== 'rgba(0, 0, 0, 0)' && !/\/\s*0\)/.test(c.backgroundColor)
        // Menos de 60 deja fuera los círculos de identidad, que no entran en la regla del tamaño.
        return opaca && radio(el) > 3 && radio(el) < 60 && r.width > 60 && r.height > 24
      }
      const esControl = (el: Element) =>
        el.matches('button, a[href], input, select, textarea') ||
        el.closest('button, a[href]') !== null

      const malas: string[] = []
      for (const el of document.querySelectorAll('*')) {
        if (!esSuperficie(el) || esControl(el)) continue
        let p = el.parentElement
        let padre: Element | null = null
        while (p && p !== document.body) {
          if (esSuperficie(p) && !esControl(p)) {
            padre = p
            break
          }
          p = p.parentElement
        }
        if (!padre) continue

        const rp = padre.getBoundingClientRect()
        const re = el.getBoundingClientRect()
        const lateral = Math.min(re.left - rp.left, rp.right - re.right)
        const vertical = Math.min(re.top - rp.top, rp.bottom - re.bottom)
        // Solo las que se apoyan en una esquina: dentro de los dos lados y cerca de arriba o abajo.
        if (!(lateral >= 0 && vertical >= 0 && vertical <= radio(padre) + 8)) continue

        const ideal = Math.max(0, radio(padre) - Math.round(lateral))
        if (radio(el) !== ideal) {
          malas.push(`${el.className}: ${radio(el)} donde tocaba ${ideal}`)
        }
      }
      return malas
    })

    expect(fuera, 'superficies anidadas que no restan su relleno').toEqual([])
  })

  test('un control apoyado en la esquina de una superficie queda a esquina menos control', async ({
    page,
  }) => {
    /*
     * La misma concentricidad, vista desde el control: con el control en 8 px, la cruz de una hoja
     * de 28 queda a 20 de cada canto, y el botón de la tarjeta de búsqueda (14) a 6. Si un margen se
     * escribe a mano y se desvía, o una barra de desplazamiento ensancha un lado, falla aquí.
     *
     * Cada escena dice qué esquina tiene que haberse medido: sin eso, una hoja que todavía no
     * montó daría una lista vacía y la prueba pasaría sin mirar nada. Las barras de 8 px se miden
     * de verdad: Chromium sin pantalla las reserva donde hay `scrollbar-gutter: stable`.
     */
    const escritorio = (page.viewportSize()?.width ?? 0) >= 1024
    const escenas: {
      nombre: string
      abrir: () => Promise<void>
      esperada: RegExp | null
      sinDesbordar?: boolean
    }[] = [
      {
        nombre: 'tutorial',
        sinDesbordar: true,
        abrir: () => openApp(page, { path: 'info/tutorial' }),
        esperada: /_card_.* TR .*Cerrar/,
      },
      {
        nombre: 'privacidad',
        abrir: () => openApp(page, { path: 'info/privacidad' }),
        esperada: /_sheet_.* TR .*Cerrar/,
      },
      {
        nombre: 'contacto',
        abrir: () => openApp(page, { path: 'info/sugerir' }),
        esperada: /_sheet_.* TR .*Cerrar/,
      },
      {
        nombre: 'ficha',
        abrir: () => openApp(page, { path: 'lugar/heb' }),
        esperada: escritorio ? /_panel_.* TR .*Cerrar panel/ : null,
      },
      {
        nombre: 'Tu Zibatá',
        abrir: async () => {
          await openApp(page)
          await page.getByRole('button', { name: 'Tu Zibatá', exact: true }).click()
          await expect(page.getByRole('dialog', { name: 'Tu Zibatá' })).toBeVisible()
        },
        esperada: /TR .*Cerrar/,
      },
      {
        nombre: 'buscador',
        abrir: () => openApp(page),
        // En el teléfono la tarjeta no lleva ningún control de 8 px en su esquina.
        esperada: escritorio ? /_searchCard_.* TR / : null,
      },
    ]
    for (const escena of escenas) {
      await escena.abrir()
      if (escena.sinDesbordar && (await omitirSiNoReservaHueco(page, escena.nombre))) continue
      await expect(page.getByRole('status', { name: 'Cargando…' })).toHaveCount(0)
      // Las hojas y el panel entran con una transición: se reintenta hasta que quedan quietos.
      const medir = () =>
        page.evaluate(() => {
          const num = (v: string) => Number.parseFloat(v) || 0
          const visible = (e: Element) => {
            const r = e.getBoundingClientRect()
            const s = getComputedStyle(e)
            return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
          }
          const controlR = 8
          const nombreDe = (b: Element) =>
            (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 24)
          const cajas = [...document.querySelectorAll('div,section,aside,dialog,header')].filter(
            (e) => {
              const s = getComputedStyle(e)
              const r = e.getBoundingClientRect()
              return (
                [num(s.borderTopLeftRadius), num(s.borderTopRightRadius)].some((x) => x >= 14) &&
                visible(e) &&
                r.width > 200 &&
                r.height > 40 &&
                s.backgroundColor !== 'rgba(0, 0, 0, 0)'
              )
            },
          )
          const botones = [...document.querySelectorAll('button')].filter(
            (b) =>
              visible(b) && Math.round(num(getComputedStyle(b).borderTopLeftRadius)) === controlR,
          )
          const medidas: string[] = []
          const malas: string[] = []
          for (const caja of cajas) {
            const rc = caja.getBoundingClientRect()
            const cs = getComputedStyle(caja)
            const esquinas = {
              TL: num(cs.borderTopLeftRadius),
              TR: num(cs.borderTopRightRadius),
              BL: num(cs.borderBottomLeftRadius),
              BR: num(cs.borderBottomRightRadius),
            }
            for (const b of botones) {
              if (!caja.contains(b)) continue
              const rb = b.getBoundingClientRect()
              const g = {
                l: rb.left - rc.left,
                r: rc.right - rb.right,
                t: rb.top - rc.top,
                b: rc.bottom - rb.bottom,
              }
              const lados: [keyof typeof esquinas, number, number][] = [
                ['TL', g.l, g.t],
                ['TR', g.r, g.t],
                ['BL', g.l, g.b],
                ['BR', g.r, g.b],
              ]
              for (const [k, gx, gy] of lados) {
                const R = esquinas[k]
                if (R < 14 || gx < 0 || gy < 0 || gx > R || gy > R) continue
                const ideal = R - controlR
                const linea = `${caja.className} ${k} R${R} ${nombreDe(b)}`
                medidas.push(linea)
                if (Math.abs(gx - ideal) > 0.6 || Math.abs(gy - ideal) > 0.6) {
                  malas.push(
                    `${linea}: margen ${gx.toFixed(1)} x ${gy.toFixed(1)}, tocaba ${ideal}`,
                  )
                }
              }
            }
          }
          return { medidas, malas }
        })
      // Una lista vacía no es un pase: si la esquina esperada no está entre las medidas, falla igual.
      await expect
        .poll(
          async () => {
            const { medidas, malas } = await medir()
            const esperada = escena.esperada
            if (esperada && !medidas.some((m) => esperada.test(m))) {
              return [`no se midió la esquina esperada, solo ${medidas.join(' | ') || 'nada'}`]
            }
            return malas
          },
          {
            message: `${escena.nombre}: controles que no son concéntricos con su esquina`,
            timeout: 8000,
          },
        )
        .toEqual([])
    }
  })
  const TEXTOS_DEL_BARRIDO = {
    es: {
      siguiente: /Siguiente/,
      perfil: 'Tu Zibatá',
      explora: /Explora Zibat/,
      zona: /Filtrar por zona/,
      rutas: {
        ficha: 'lugar/heb',
        acerca: 'info/acerca',
        privacidad: 'info/privacidad',
        contacto: 'info/sugerir',
        tutorial: 'info/tutorial',
        plaza: 'plaza/xentric-anahuac',
      },
    },
    en: {
      siguiente: /Next/,
      perfil: 'Your Zibatá',
      explora: /Explore Zibat/,
      zona: /Filter by area/,
      rutas: {
        ficha: 'en/place/heb',
        acerca: 'en/info/about',
        privacidad: 'en/info/privacy',
        contacto: 'en/info/suggest',
        tutorial: 'en/info/tutorial',
        plaza: 'en/plaza/xentric-anahuac',
      },
    },
  } as const

  /*
   * Las escenas del barrido, en el idioma que se pide. Las comparten el barrido de esquinas y la
   * prueba de que el cursor y el foco no mueven nada.
   */
  type Escena = {
    nombre: string
    abrir: () => Promise<void>
    /** Dónde vive lo de la escena: solo lo de dentro cuenta como esquina medida. */
    raiz: string
    vacia?: boolean
    /** Una hoja que casi nunca se desplaza: ver `omitirSiNoReservaHueco`. */
    sinDesbordar?: boolean
  }
  /*
   * Las hojas descuentan de su relleno derecho el hueco de la barra, que `scrollbar-gutter: stable`
   * reserva siempre. WebKit (la versión de Playwright, con barras clásicas) solo lo reserva si la
   * hoja se desplaza de verdad, así que en una que cabe entera el margen derecho sale `--barra-w`
   * menos. Es un límite conocido (docs/CATALOGO.md, §2): se anota y no se mide ahí, en vez de
   * apagar la prueba entera en ese navegador.
   */
  const omitirSiNoReservaHueco = async (page: Page, nombre: string): Promise<boolean> => {
    const reserva = await page.evaluate(() => {
      const caja = document.createElement('div')
      caja.style.cssText =
        'position:absolute;visibility:hidden;width:50px;height:50px;overflow-y:auto;scrollbar-gutter:stable'
      document.body.append(caja)
      const reservado = caja.offsetWidth - caja.clientWidth
      caja.remove()
      const barra =
        Number.parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--barra-w'),
        ) || 0
      return reservado >= barra
    })
    if (!reserva) {
      test.info().annotations.push({
        type: 'omitida',
        description: `${nombre}: este navegador no reserva el hueco de la barra en una hoja que no se desplaza`,
      })
    }
    return !reserva
  }
  const VENTANA = ':is(dialog, [role="dialog"])'
  const PANEL = '[data-panel]'
  const escenasDelBarrido = (page: Page, idioma: 'es' | 'en'): Escena[] => {
    const t = TEXTOS_DEL_BARRIDO[idioma]
    const escritorio = (page.viewportSize()?.width ?? 0) >= 1024
    const cargando = () => page.getByRole('status', { name: /Cargando…|Loading…/ })
    const siguiente = async (veces: number) => {
      for (let i = 0; i < veces; i += 1) {
        await page.getByRole('button', { name: t.siguiente }).click()
        await page.waitForTimeout(400)
      }
    }
    // La última escena de una serie que se recorre sin recargar (tutorial, hojas de Tu Zibatá).
    let ultima = ''
    const abrirPerfil = async () => {
      await openApp(page, { path: idioma === 'en' ? 'en' : '' })
      await page.getByRole('button', { name: t.perfil, exact: true }).click()
      await expect(page.getByRole('dialog', { name: t.perfil })).toBeVisible()
    }
    const escenas: Escena[] = [
      // En el teléfono la tarjeta de búsqueda solo lleva el logo en su esquina: no hay nada que medir.
      {
        nombre: 'inicio',
        raiz: 'body',
        vacia: !escritorio,
        abrir: () => openApp(page, { path: idioma === 'en' ? 'en' : '' }),
      },
      // La lista que se abre con el selector de zona: lo hallaba el rastreo de controles.
      {
        nombre: 'selector de zona',
        raiz: '[role="listbox"]',
        abrir: async () => {
          await openApp(page, { path: idioma === 'en' ? 'en' : '' })
          await page.getByRole('button', { name: t.zona }).click()
          await expect(page.getByRole('listbox')).toBeVisible()
        },
      },
      {
        nombre: 'ficha',
        raiz: PANEL,
        abrir: () => openApp(page, { path: t.rutas.ficha }),
      },
      // La lista de locales de una plaza. Sus tarjetas solo tienen caja con el cursor encima, así que
      // las mide la prueba del cursor de más abajo; aquí se mide lo que el panel lleva en reposo
      // (en el teléfono, la hoja a media pantalla no lleva nada en una esquina).
      {
        nombre: 'plaza',
        raiz: PANEL,
        vacia: !escritorio,
        abrir: () => openApp(page, { path: t.rutas.plaza }),
      },
      // Los resultados de una búsqueda son las mismas tarjetas de local, en el mismo panel.
      {
        nombre: 'búsqueda',
        raiz: PANEL,
        vacia: !escritorio,
        abrir: async () => {
          await openApp(page, { path: idioma === 'en' ? 'en' : '' })
          await page.getByRole('searchbox').fill('ca')
        },
      },
      {
        nombre: 'acerca',
        raiz: VENTANA,
        abrir: () => openApp(page, { path: t.rutas.acerca }),
      },
      {
        nombre: 'privacidad',
        raiz: VENTANA,
        abrir: () => openApp(page, { path: t.rutas.privacidad }),
      },
      {
        nombre: 'contacto',
        raiz: VENTANA,
        abrir: () => openApp(page, { path: t.rutas.contacto }),
      },
      // Cada paso sigue al anterior: se pasa de página sin recargar la app, que con el mapa por
      // software es lo que más cuesta.
      ...[0, 1, 2, 3, 4, 5].map((paso) => ({
        nombre: `tutorial, paso ${paso + 1}`,
        raiz: VENTANA,
        sinDesbordar: true,
        abrir: async () => {
          if (paso > 0 && ultima === `tutorial ${paso - 1}`) {
            await siguiente(1)
          } else {
            await openApp(page, { path: t.rutas.tutorial })
            await expect(cargando()).toHaveCount(0)
            await siguiente(paso)
          }
          ultima = `tutorial ${paso}`
        },
      })),
      // Las cuatro hojas de Tu Zibatá: sellos, podio, gustos y lugares.
      ...[0, 1, 2, 3].map((hoja) => ({
        nombre: `Tu Zibatá, hoja ${hoja + 1}`,
        raiz: VENTANA,
        abrir: async () => {
          if (hoja === 0 || ultima !== `perfil ${hoja - 1}`) await abrirPerfil()
          await page.getByRole('dialog', { name: t.perfil }).getByRole('tab').nth(hoja).click()
          ultima = `perfil ${hoja}`
        },
      })),
    ]
    if (escritorio) {
      escenas.push({
        nombre: 'lista de zonas',
        raiz: PANEL,
        abrir: async () => {
          await openApp(page, { path: idioma === 'en' ? 'en' : '' })
          await page.getByRole('button', { name: t.explora }).click()
        },
      })
    }
    return escenas
  }

  for (const idioma of ['es', 'en'] as const) {
    test(`toda pieza apoyada en una esquina sigue la regla de esquina menos margen (${idioma})`, async ({
      page,
    }, testInfo) => {
      // Recorre todas las escenas seguidas, cada una con el mapa dibujado por software: en local son
      // 66 s y en un corredor de dos CPU pasa de 5 minutos.
      test.setTimeout(300_000)
      // El idioma solo cambia los textos, no la geometría: en inglés basta el escritorio.
      test.skip(
        idioma === 'en' && testInfo.project.name !== 'desktop',
        'el inglés se mide en escritorio',
      )
      /*
       * El barrido general, el que no mira solo botones. Por cada superficie redondeada y cada pieza
       * (botón, campo, imagen, otra superficie) que tiene al lado de una de sus esquinas menos que el
       * radio de esa esquina, el radio de la pieza tiene que ser el de fuera menos el margen, y el
       * margen tiene que ser igual por los dos lados.
       *
       * No hay exenciones, hay tres casos con su propia regla (ver `medirEsquinas` en helpers.ts):
       * lo redondo pide el mismo hueco por los dos lados, una imagen recortada pide estar a un borde,
       * y lo girado no tiene caja que medir.
       */
      for (const escena of escenasDelBarrido(page, idioma)) {
        await escena.abrir()
        if (escena.sinDesbordar && (await omitirSiNoReservaHueco(page, escena.nombre))) continue
        await expect(page.getByRole('status', { name: /Cargando…|Loading…/ })).toHaveCount(0)
        await expect
          .poll(
            async () => {
              const { malas, medidas } = await medirEsquinas(page, escena.raiz)
              if (medidas === 0 && !escena.vacia) return ['no se midió ninguna esquina']
              return malas
            },
            { message: `${escena.nombre}: piezas que rompen la regla de esquina`, timeout: 8000 },
          )
          .toEqual([])
        // Y con lo que se desplaza llevado al final, que es donde las piezas de abajo están en reposo.
        await expect
          .poll(async () => (await medirEsquinas(page, escena.raiz, true)).malas, {
            message: `${escena.nombre}, desplazada al final`,
            timeout: 8000,
          })
          .toEqual([])
      }
    })
  }

  test('el cursor encima y el foco no sacan a ninguna pieza de su esquina', async ({
    page,
  }, testInfo) => {
    // Sin cursor en lo táctil, y el foco es el mismo CSS en todos: basta el escritorio.
    test.skip(testInfo.project.name !== 'desktop', 'el cursor y el foco se miden en escritorio')
    /*
     * La regla vale en reposo, y un `:hover` o un `:focus-visible` que cambiara el radio, el borde
     * o el tamaño (un escalón de escala, un borde que engorda) la rompería sin que el barrido de
     * reposo lo viera. Por cada escena se pasa el ratón por todo lo que se pulsa y se recorre el
     * foco con el teclado, y después de cada paso se vuelve a medir.
     */
    test.setTimeout(300_000)
    // Las demostraciones del tutorial entran y salen en un ciclo de 10 s; con el movimiento reducido
    // se quedan en su estado final, y lo que se mide es el diseño y no un fotograma de la animación.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    // La tarjeta de un local solo tiene caja (y por tanto esquina) con el cursor encima: por eso la
    // lista de una plaza está aquí y no basta con el barrido en reposo.
    const elegidas = new Set([
      'privacidad',
      'tutorial, paso 1',
      'Tu Zibatá, hoja 1',
      'ficha',
      'plaza',
      'selector de zona',
    ])
    for (const escena of escenasDelBarrido(page, 'es').filter((e) => elegidas.has(e.nombre))) {
      await escena.abrir()
      if (escena.sinDesbordar && (await omitirSiNoReservaHueco(page, escena.nombre))) continue
      await expect(page.getByRole('status', { name: /Cargando…|Loading…/ })).toHaveCount(0)
      // Reposo: el panel de una ficha tarda en asentarse, así que se espera a que haya esquinas.
      await expect
        .poll(
          async () => {
            const { malas, medidas } = await medirEsquinas(page, escena.raiz)
            return medidas > 0 || escena.vacia ? malas : ['no se midió ninguna esquina']
          },
          { message: `${escena.nombre}, en reposo`, timeout: 8000 },
        )
        .toEqual([])
      // El panel de una ficha todavía se desliza al entrar: se mide cuando ya no se mueve.
      await page.waitForTimeout(1200)

      // Solo lo que está dentro de la ventana o del panel: los marcadores del mapa llenan el principio
      // de la lista y no tienen esquina que cuidar.
      const pulsables = `${escena.raiz} :is(button, a[href], input, select, textarea, [role="tab"], [role="option"])`
      const centros = await page.evaluate(
        (selector) =>
          [...document.querySelectorAll(selector)]
            .map((e) => e.getBoundingClientRect())
            .filter((r) => r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight)
            .slice(0, 40)
            .map((r) => [r.left + r.width / 2, r.top + r.height / 2] as const),
        pulsables,
      )
      expect(centros.length, `${escena.nombre}: nada que pasar con el cursor`).toBeGreaterThan(0)
      for (const [x, y] of centros) {
        await page.mouse.move(x, y)
        await page.waitForTimeout(220)
        const { malas } = await medirEsquinas(page)
        expect(
          malas,
          `${escena.nombre}, con el cursor en ${Math.round(x)},${Math.round(y)}`,
        ).toEqual([])
      }
      await page.mouse.move(0, 0)
      // El panel de una ficha no atrapa el foco: se empieza dentro de la escena para que los Tab la
      // recorran y no los marcadores del mapa.
      await page.locator(pulsables).first().focus()
      for (let paso = 0; paso < 14; paso += 1) {
        await page.keyboard.press('Tab')
        await page.waitForTimeout(120)
        const { malas } = await medirEsquinas(page)
        expect(malas, `${escena.nombre}, con el foco en el paso ${paso + 1}`).toEqual([])
      }
    }
  })

  test('los avisos de error siguen la regla de esquina menos margen', async ({ page }) => {
    // Lo que se ve cuando algo no descarga: el mapa sin su código y los datos sin su paquete.
    const casos = [
      // Sus avisos son franjas con un botón en medio: se vigilan por si algún día llevan algo en la esquina.
      { nombre: 'el mapa no descarga', ruta: /\/assets\/MapView-[\w-]+\.js$/ },
      { nombre: 'los datos no descargan', ruta: /\/assets\/places-[\w-]+\.js$/ },
    ]
    for (const caso of casos) {
      const cortar = (r: Route) => r.abort()
      await page.route(caso.ruta, cortar)
      await openApp(page)
      await expect(page.getByRole('alert').first()).toBeVisible()
      await expect
        .poll(
          async () => {
            const { malas } = await medirEsquinas(page, '[role="alert"]')
            return malas
          },
          { message: caso.nombre, timeout: 8000 },
        )
        .toEqual([])
      await page.unroute(caso.ruta, cortar)
    }
  })
  test('toda línea de icono mide lo mismo, sea de la guía o de la interfaz', async ({ page }) => {
    // Los de línea: los de Lucide y los propios de 24 sin relleno. Los rellenos se miden por su dibujo
    // (grosor.test.tsx) y las marcas de punto y las líneas de adorno no son iconos.
    const mirar = () =>
      page.evaluate(() => {
        const lineas = [...document.querySelectorAll('svg')].filter(
          (s) =>
            s.classList.contains('lucide') ||
            (s.getAttribute('viewBox') === '0 0 24 24' && s.getAttribute('fill') === 'none'),
        )
        return {
          total: lineas.length,
          fuera: lineas
            .filter((s) => getComputedStyle(s).strokeWidth !== '1.75px')
            .map((s) => `${s.outerHTML.slice(0, 120)} ${getComputedStyle(s).strokeWidth}`),
        }
      })
    const local = dataset.places.find((p) => p.active && p.plazaId)
    for (const path of ['', `lugar/${local?.slug}`, 'info/privacidad']) {
      await openApp(page, { path })
      await waitForMap(page)
      await expect.poll(async () => (await mirar()).total).toBeGreaterThan(3)
      expect((await mirar()).fuera, `iconos con otro grosor en /${path}`).toEqual([])
    }
  })

  test('nada de lo que flota sobre el mapa es transparente', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)

    const transparentes = await page.evaluate(() => {
      const fuera: string[] = []
      // La barra de búsqueda, las cápsulas de categoría, el selector de zona y los controles del mapa.
      const sobreMapa = document.querySelectorAll(
        '[class*="_searchCard_"], [class*="_chip_"], [class*="_zone_"], [class*="_stack_"], [class*="_arrow_"]',
      )
      for (const el of sobreMapa) {
        const fondo = getComputedStyle(el).backgroundColor
        const alfa = Number(fondo.match(/[\d.]+\)$/)?.[0].slice(0, -1) ?? '1')
        if (fondo === 'rgba(0, 0, 0, 0)' || alfa < 1) fuera.push(`${el.className}: ${fondo}`)
      }
      return fuera
    })

    expect(transparentes, 'superficies translúcidas encima del mapa').toEqual([])
  })
})
