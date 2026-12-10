import { describe, expect, it } from 'vitest'
import {
  ESCALA_DE_VENTANA_MAX,
  ESCALA_DE_ZOOM_MAX,
  ESCALA_MAX,
  escalaDe,
  etapaDe,
  factorDeVentana,
  factorDeZoom,
  medidasDe,
  PIN,
  PIN_CHICO,
  PIN_VARS,
  pinesQueCaben,
  pinVars,
  posicionDeId,
  umbralDe,
  ZOOM_COMPLETO_PRIMERO,
  ZOOM_COMPLETO_ULTIMO,
  ZOOM_NOMBRE,
  ZOOM_PIN,
  ZOOM_PIN_ZONA,
  zoomDeEtapas,
} from './pinDims.ts'

describe('pinDims', () => {
  it('las variables CSS dicen lo mismo que los números que leen los dos repartos de sitio', () => {
    expect(PIN_VARS['--pin-cuerpo']).toBe(`${PIN.cuerpo}px`)
    expect(PIN_VARS['--pin-pico']).toBe(`${PIN.pico}px`)
    expect(PIN_VARS['--pin-icono']).toBe(`${PIN.icono}px`)
    expect(PIN_VARS['--pin-circulo']).toBe(`${PIN.circulo}px`)
    expect(PIN_VARS['--pin-toque']).toBe(`${PIN.toque}px`)
    expect(PIN_VARS['--pin-insignia-ancho']).toBe(`${PIN.insignia.ancho}px`)
    expect(PIN_VARS['--pin-insignia-alto']).toBe(`${PIN.insignia.alto}px`)
  })

  it('el área pulsable del círculo no baja de los 24 px de WCAG 2.2 AA', () => {
    expect(PIN.toque).toBeGreaterThanOrEqual(24)
    expect(PIN.toque).toBeGreaterThanOrEqual(PIN.circulo)
  })

  it('la escalera sube de círculo a pin pequeño y a pin completo, sin saltarse ninguna etapa', () => {
    expect(etapaDe(ZOOM_PIN - 0.01)).toBe('circulo')
    expect(etapaDe(ZOOM_PIN)).toBe('chico')
    expect(etapaDe(ZOOM_NOMBRE - 0.01)).toBe('chico')
    expect(etapaDe(ZOOM_NOMBRE)).toBe('completo')
  })

  it('el pin pequeño es de verdad más chico y sus variables CSS dicen lo mismo que sus números', () => {
    const v = pinVars('chico')
    expect(v['--pin-cuerpo']).toBe(`${PIN_CHICO.cuerpo}px`)
    expect(v['--pin-icono']).toBe(`${PIN_CHICO.icono}px`)
    expect(PIN_CHICO.cuerpo).toBeLessThan(PIN.cuerpo)
    // Que el salto del círculo al pin pequeño no pase de 2 veces su ancho.
    expect(PIN_CHICO.cuerpo / PIN.circulo).toBeLessThanOrEqual(2)
    expect(PIN_CHICO.toque).toBeGreaterThanOrEqual(24)
  })

  it('el umbral de cada marcador es fijo y cae entre el primero y el último, con la posición media en ZOOM_NOMBRE', () => {
    expect(umbralDe(0)).toBeCloseTo(ZOOM_COMPLETO_PRIMERO)
    expect(umbralDe(1)).toBeCloseTo(ZOOM_COMPLETO_ULTIMO)
    expect(umbralDe(0.5)).toBeCloseTo(ZOOM_NOMBRE)
    // La que más locales tiene pasa antes y la que menos, después.
    expect(etapaDe(14.8, 0)).toBe('completo')
    expect(etapaDe(14.8, 1)).toBe('chico')
    expect(etapaDe(15.09, 1)).toBe('chico')
    expect(etapaDe(15.1, 1)).toBe('completo')
  })

  it('no hay vaivén: la etapa depende solo del zoom, así que acercando y alejando por el mismo zoom sale lo mismo', () => {
    const subiendo: string[] = []
    const bajando: string[] = []
    const zooms = Array.from({ length: 61 }, (_, i) => 14.6 + i * 0.01)
    for (const z of zooms) subiendo.push(etapaDe(z, 0.3))
    for (const z of [...zooms].reverse()) bajando.unshift(etapaDe(z, 0.3))
    expect(bajando).toEqual(subiendo)
    // Y cambia una sola vez de pequeño a completo.
    expect(subiendo.filter((e, i) => e !== subiendo[i - 1]).length).toBeLessThanOrEqual(2)
  })

  it('de lejos todos son círculo, vayan por el escalón que vayan', () => {
    for (const p of [0, 0.5, 1]) expect(etapaDe(ZOOM_PIN - 0.01, p)).toBe('circulo')
  })

  it('la posición por id es estable, está entre 0 y 1 y reparte', () => {
    const ids = Array.from({ length: 200 }, (_, i) => `punto-${i}`)
    const ps = ids.map(posicionDeId)
    expect(ps.every((p) => p >= 0 && p <= 1)).toBe(true)
    expect(posicionDeId('a')).toBe(posicionDeId('a'))
    // Repartidas: ningún cuarto del recorrido se queda vacío.
    for (const [a, b] of [
      [0, 0.25],
      [0.25, 0.5],
      [0.5, 0.75],
      [0.75, 1.01],
    ] as const) {
      expect(ps.filter((p) => p >= a && p < b).length).toBeGreaterThan(20)
    }
  })

  describe('escala continua', () => {
    it('teléfonos y cuartos de pantalla se quedan como estaban y una pantalla de 1080 de alto llega al máximo', () => {
      expect(factorDeVentana(390, 844)).toBe(1)
      expect(factorDeVentana(960, 540)).toBe(1)
      expect(factorDeVentana(1920, 1080)).toBeCloseTo(ESCALA_DE_VENTANA_MAX)
      // Manda el lado corto: un 32:9 de 1080 de alto es igual que un 16:9.
      expect(factorDeVentana(3840, 1080)).toBeCloseTo(factorDeVentana(1920, 1080))
      expect(factorDeVentana(5120, 2160)).toBeCloseTo(ESCALA_DE_VENTANA_MAX)
    })

    it('crece sin saltos con la ventana y con el zoom, y no pasa de sus topes', () => {
      let anterior = 0
      for (let lado = 300; lado <= 1400; lado += 20) {
        const f = factorDeVentana(lado * 2, lado)
        expect(f).toBeGreaterThanOrEqual(anterior)
        anterior = f
      }
      expect(factorDeZoom(14)).toBe(1)
      expect(factorDeZoom(15.5)).toBe(1)
      expect(factorDeZoom(18)).toBeCloseTo(ESCALA_DE_ZOOM_MAX)
      expect(factorDeZoom(19)).toBeCloseTo(ESCALA_DE_ZOOM_MAX)
      expect(escalaDe(390, 844, 14)).toBe(1)
    })

    it('la ventana no empuja los pines más allá del tope, y en un teléfono manda solo el zoom', () => {
      for (let z = 14; z <= 19; z += 0.1) {
        const soloZoom = Math.round(factorDeZoom(z) / 0.025) * 0.025
        expect(escalaDe(390, 844, z)).toBeCloseTo(soloZoom)
        expect(escalaDe(5120, 2160, z)).toBeCloseTo(Math.max(ESCALA_MAX, soloZoom))
      }
    })

    it('va por pasos de 0,025 para no rehacer el reparto en cada fotograma', () => {
      for (let z = 14; z <= 19; z += 0.013) {
        const e = escalaDe(1440, 900, z)
        expect(Math.abs(e / 0.025 - Math.round(e / 0.025))).toBeLessThan(1e-6)
      }
    })

    it('las medidas siguen a la escala y el área de toque nunca baja de la base', () => {
      const m = medidasDe('completo', 1.5)
      expect(m.cuerpo).toBeCloseTo(PIN.cuerpo * 1.5)
      expect(m.icono).toBeCloseTo(PIN.icono * 1.5)
      expect(medidasDe('completo', 0.8).toque).toBeGreaterThanOrEqual(PIN.toque)
      // Las variables CSS dicen lo mismo que los números, a cualquier escala.
      const v = pinVars('chico', 1.25)
      expect(v['--pin-cuerpo']).toBe(`${PIN_CHICO.cuerpo * 1.25}px`)
      expect(v['--pin-escala']).toBe('1.25')
      expect(pinVars('completo')['--pin-escala']).toBe('1')
    })

    it('los saltos de etapa se adelantan con ventanas grandes y no se mueven en teléfonos', () => {
      expect(zoomDeEtapas(15, 390, 844)).toBe(15)
      expect(zoomDeEtapas(15, 1920, 1080)).toBeGreaterThan(15)
    })
  })
})

describe('etapa de una zona', () => {
  it('nunca es círculo a un zoom al que se llegue, también en un teléfono que abre en 12,8', () => {
    for (const zoom of [12.6, 12.82, 13.25, 14, 14.5]) {
      expect(etapaDe(zoom, 0.5, ZOOM_PIN_ZONA)).toBe('chico')
    }
    expect(etapaDe(16, 0.5, ZOOM_PIN_ZONA)).toBe('completo')
  })
  it('los puntos, en cambio, siguen la escalera: círculo de lejos', () => {
    expect(etapaDe(13.25)).toBe('circulo')
  })
})

describe('presupuesto de pines de la vista lejana', () => {
  // Área visible del mapa (sin controles ni barras) y área de un pin completo con holgura, como los calcula PlazaMarkers.
  const pin = PIN.cuerpo * 1.25 * (PIN.cuerpo + PIN.pico)
  it('crece con la pantalla: pocos en un teléfono, muchos en una pantalla grande', () => {
    const celular = pinesQueCaben((390 - 72) * 549, pin)
    const tableta = pinesQueCaben((768 - 72) * 800, pin)
    const laptop = pinesQueCaben((1440 - 72) * 700, pin)
    const grande = pinesQueCaben((1920 - 72) * 900, pin)
    expect([celular, tableta, laptop, grande]).toEqual(
      [...[celular, tableta, laptop, grande]].sort((a, b) => a - b),
    )
    expect(celular).toBeLessThanOrEqual(9)
    expect(grande).toBeGreaterThan(celular * 3)
  })
  it('nunca baja de tres, ni en una pantalla minúscula', () => {
    expect(pinesQueCaben(1000, pin)).toBe(3)
  })
})
