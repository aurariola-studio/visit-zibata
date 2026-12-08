import { describe, expect, it } from 'vitest'
import categories from '../../data/commercial/categories.json'
import { CLASES_DE_LUGAR, type ClaseDeLugar } from '../data/puntos.ts'
import { contraste, deltaE00, luminancia } from './color.ts'
import {
  COLOR_DE_CLASE,
  categoryTone,
  DEFAULT_PLAZA_TONE,
  ICONO_DE_CLASE,
  NEUTRAL_CATEGORY_TONE,
  plazaTones,
} from './palette.ts'

/*
 * Las puertas del color. Los marcadores son sólidos con el ícono y el nombre en arena, así que cada clase tiene que
 * sostener ese texto, y dos clases no pueden confundirse a tamaño de marcador.
 */
const PUERTA = { entreClases: 10, textoEnElMarcador: 4.5 }
const ARENA = '#fefdf9'
const PAPEL = '#faf7f1'
const AA = 4.5
const claves = Object.keys(COLOR_DE_CLASE) as ClaseDeLugar[]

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

  it('ninguna clase se lee como el tinte de una categoría', () => {
    for (const clase of claves) {
      for (const category of categories.categories) {
        expect(
          deltaE00(COLOR_DE_CLASE[clase], categoryTone(category).soft),
          `${clase} contra el tinte de ${category.id}`,
        ).toBeGreaterThanOrEqual(12)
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

describe('tonos de categoría', () => {
  it('cubre todas las categorías publicadas', () => {
    for (const category of categories.categories) {
      expect(categoryTone(category), category.id).not.toEqual(NEUTRAL_CATEGORY_TONE)
    }
  })

  it('una categoría sin tono declarado usa el neutro en vez de romper', () => {
    expect(categoryTone({})).toEqual(NEUTRAL_CATEGORY_TONE)
    expect(categoryTone(undefined)).toEqual(NEUTRAL_CATEGORY_TONE)
  })

  // Una zona y una categoría no significan lo mismo: aunque compartan familia de color, el tinte de
  // categoría siempre es más claro que cualquier superficie de zona, así que no se confunden.
  it('los tintes de categoría son más claros que el suelo de una zona', () => {
    const lightestPlaza = luminancia(DEFAULT_PLAZA_TONE.site)
    for (const category of categories.categories) {
      expect(luminancia(categoryTone(category).soft), category.id).toBeGreaterThan(lightestPlaza)
    }
  })
})
