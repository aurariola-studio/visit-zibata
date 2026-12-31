import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import categories from '../../data/commercial/categories.json'
import { CLASES_DE_LUGAR, type ClaseDeLugar } from '../data/puntos.ts'
import { contraste, deltaE00, hslDe } from './color.ts'
import {
  COLOR_DE_CLASE,
  DEFAULT_PLAZA_TONE,
  ICONO_DE_CLASE,
  NEUTRAL_CATEGORY_TONE,
  plazaTones,
  TINTA_DE_CLASE,
} from './palette.ts'
import { COLOR_DE_SECTOR, colorDeSector } from './sectorColors.ts'

/*
 * Las puertas del color. Los marcadores son sólidos con el ícono y el nombre en arena, así que cada clase tiene que
 * sostener ese texto, y dos clases no pueden confundirse a tamaño de marcador.
 */
const PUERTA = { entreClases: 10, textoEnElMarcador: 4.5 }
const ARENA = '#fefdf9'
const PAPEL = '#faf7f1'
const AA = 4.5
const claves = Object.keys(COLOR_DE_CLASE) as ClaseDeLugar[]
const tokens = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8')

describe('colores de clase', () => {
  it('cada clase de lugar tiene color e ícono', () => {
    for (const clase of CLASES_DE_LUGAR) {
      expect(COLOR_DE_CLASE[clase], clase).toMatch(/^#[0-9a-f]{6}$/)
      expect(ICONO_DE_CLASE[clase], clase).toBeTruthy()
    }
    expect(claves.sort()).toEqual([...CLASES_DE_LUGAR].sort())
  })

  it('el texto y el ícono en arena se leen sobre cada clase', () => {
    for (const clase of claves) {
      expect(contraste(COLOR_DE_CLASE[clase], ARENA), clase).toBeGreaterThanOrEqual(
        PUERTA.textoEnElMarcador,
      )
    }
  })

  it('dos clases no se confunden entre sí', () => {
    for (const [i, uno] of claves.entries()) {
      for (const otro of claves.slice(i + 1)) {
        expect(
          deltaE00(COLOR_DE_CLASE[uno], COLOR_DE_CLASE[otro]),
          `${uno} contra ${otro}`,
        ).toBeGreaterThanOrEqual(PUERTA.entreClases)
      }
    }
  })

  it('el nombre de la clase en tinta legible no hace falta: el marcador lleva arena', () => {
    expect(contraste(DEFAULT_PLAZA_TONE.ink, PAPEL)).toBeGreaterThanOrEqual(AA)
  })

  it('toda zona usa el mismo tono, el verde de marca', () => {
    const tonos = plazaTones(['una', 'otra'])
    expect(tonos.get('una')).toEqual(DEFAULT_PLAZA_TONE)
    expect(tonos.get('otra')).toEqual(DEFAULT_PLAZA_TONE)
  })
})

describe('el pastel de sector', () => {
  it('ninguna clase se lee como el pastel de un sector', () => {
    for (const clase of claves) {
      for (const [sector, { fondo }] of Object.entries(COLOR_DE_SECTOR)) {
        expect(
          deltaE00(COLOR_DE_CLASE[clase], fondo),
          `${clase} contra el pastel de ${sector}`,
        ).toBeGreaterThanOrEqual(12)
      }
    }
  })

  it('la tinta de cada sector se lee sobre su pastel y sobre la tarjeta', () => {
    for (const [sector, { fondo, tinta }] of Object.entries(COLOR_DE_SECTOR)) {
      expect(contraste(tinta, fondo), sector).toBeGreaterThanOrEqual(AA)
      expect(contraste(tinta, ARENA), sector).toBeGreaterThanOrEqual(AA)
    }
  })

  it('todo sector publicado tiene su color', () => {
    for (const sector of categories.sectors) {
      expect(COLOR_DE_SECTOR[sector.id], sector.id).toBeDefined()
    }
  })
})

describe('colores del estado en la tarjeta', () => {
  // El valor sale de tokens.css: lo que se mide es lo que se pinta, no una copia que pueda desviarse.
  const valor = (nombre: string): string => {
    const hallado = new RegExp(`--${nombre}:\\s*(#[0-9a-f]{6})`, 'i').exec(tokens)
    if (!hallado?.[1]) throw new Error(`Falta --${nombre} en tokens.css`)
    return hallado[1]
  }
  const abierto = valor('estado-abierto')
  const temporal = valor('estado-temporal')
  const apoyo = valor('ink-500')
  const FONDOS = { tarjeta: ARENA, 'tarjeta con el cursor': '#f3f8ea' }
  // 14 es lo que el propio archivo acepta entre comunidad y escuela (14,5): ahí separa el ícono, y aquí
  // separa el texto. Por debajo de 10 palabras de color se confunden (es la puerta entre clases).
  const PUERTA_CON_CLASES = 14

  it('el texto de estado se lee sobre la tarjeta y sobre la tarjeta con el cursor', () => {
    for (const [nombre, color] of Object.entries({ abierto, temporal, apoyo })) {
      for (const [fondo, hex] of Object.entries(FONDOS)) {
        expect(contraste(color, hex), `${nombre} sobre ${fondo}`).toBeGreaterThanOrEqual(AA)
      }
    }
  })

  it('abierto y cerrado temporalmente no se confunden con ningún color de clase', () => {
    for (const clase of claves) {
      for (const [nombre, color] of Object.entries({ abierto, temporal })) {
        // Contra el color pleno (el pin y el marcador) y contra la tinta de texto de la zona.
        for (const otro of [COLOR_DE_CLASE[clase], TINTA_DE_CLASE[clase]]) {
          expect(deltaE00(color, otro), `${nombre} contra ${clase}`).toBeGreaterThanOrEqual(
            PUERTA_CON_CLASES,
          )
        }
      }
    }
  })

  it('abierto sigue siendo verde y cerrado temporalmente sigue siendo cálido', () => {
    // Que no se confundan no vale si dejan de significar lo que significan.
    expect(hslDe(abierto).h).toBeGreaterThanOrEqual(120)
    expect(hslDe(abierto).h).toBeLessThanOrEqual(170)
    expect(hslDe(temporal).h).toBeGreaterThanOrEqual(15)
    expect(hslDe(temporal).h).toBeLessThanOrEqual(45)
  })

  it('la zona en la tarjeta se lee con el color de su clase, también con el cursor encima', () => {
    for (const clase of claves) {
      for (const [fondo, hex] of Object.entries(FONDOS)) {
        expect(
          contraste(TINTA_DE_CLASE[clase], hex),
          `${clase} sobre ${fondo}`,
        ).toBeGreaterThanOrEqual(AA)
      }
      // Es el mismo color, oscurecido lo justo: no otro.
      expect(deltaE00(TINTA_DE_CLASE[clase], COLOR_DE_CLASE[clase]), clase).toBeLessThan(6)
    }
  })
})

describe('color de las categorías', () => {
  it('toda categoría publicada pertenece a un sector con color', () => {
    for (const category of categories.categories) {
      expect(COLOR_DE_SECTOR[category.sectorId ?? ''], category.id).toBeDefined()
    }
  })

  it('un sector sin color usa el neutro en vez de romper', () => {
    expect(colorDeSector(undefined)).toEqual({
      fondo: NEUTRAL_CATEGORY_TONE.soft,
      tinta: NEUTRAL_CATEGORY_TONE.ink,
    })
    expect(colorDeSector('no-existe').fondo).toBe(NEUTRAL_CATEGORY_TONE.soft)
  })
})
