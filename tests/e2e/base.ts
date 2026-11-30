/**
 * El `test` de todas las E2E: el de Playwright, salvo que en Windows releva el navegador WebKit cada pocas pruebas.
 *
 * El WebKit de Playwright para Windows no libera en su proceso gráfico (`WebKitGPUProcess`) lo de las páginas ya
 * cerradas. Cada mapa retiene decenas de MB y, tras 13 a 40 en un mismo navegador, deja de pintar y unos 15 s después
 * registra "WebGL: context lost". La prueba abierta en ese momento agota su tiempo en lo que espere un cuadro (un clic,
 * un toque, `waitForMap`). Pasa con el mapa 3D y sin él, y no lo evita soltar el contexto WebGL ni salir de la página
 * antes de cerrarla. Un navegador nuevo empieza de cero.
 */
import { type Browser, test as base } from '@playwright/test'

export * from '@playwright/test'

/** Contextos que sirve cada navegador: con margen bajo la primera pérdida medida (el mapa número 13). */
const CONTEXTOS_POR_NAVEGADOR = 8

export const test = base.extend({
  browser: [
    async ({ browser, browserName }, use) => {
      if (browserName !== 'webkit' || process.platform !== 'win32') {
        await use(browser)
        return
      }
      let actual = browser
      let servidos = 0
      const newContext: Browser['newContext'] = async (opciones) => {
        // Con un contexto abierto no se releva: se cerraría debajo de quien lo usa.
        if (servidos >= CONTEXTOS_POR_NAVEGADOR && actual.contexts().length === 0) {
          await actual.close()
          // `launch()` sin argumentos toma las mismas opciones que el navegador original de Playwright.
          actual = await actual.browserType().launch()
          servidos = 0
        }
        servidos++
        return actual.newContext(opciones)
      }
      await use(
        new Proxy(browser, {
          get(_, propiedad) {
            if (propiedad === 'newContext') return newContext
            const valor = Reflect.get(actual, propiedad)
            return typeof valor === 'function' ? valor.bind(actual) : valor
          },
        }),
      )
      await actual.close()
    },
    { scope: 'worker' },
  ],
})
