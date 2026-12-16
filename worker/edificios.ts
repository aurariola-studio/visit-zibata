/**
 * Quitar un ajuste de edificio desde el panel. Los ajustes (ocultar uno o fijarle la altura) se escriben a mano en
 * `data/geographic/ajustes-edificios.json`.
 *
 * Como el resto de escrituras del panel, va en dos pasos. Sin `confirmar` solo se calcula lo que cambiaría; con
 * `confirmar` se manda a la PR del panel. Lo único que toca el commit es ese archivo.
 */
import { z } from 'zod'
import { type AjusteEdificio, leerAjustes } from '../src/data/ajustes-edificios.ts'
import { type Cargado, cargar } from './contenido.ts'
import { type EntornoGitHub, type Publicacion, publicar } from './github.ts'

export const EntradaEdificioSchema = z.strictObject({
  operacion: z.literal('quitar'),
  punto: z.strictObject({ lat: z.number().finite(), lng: z.number().finite() }),
  /** Sin esto, solo se calcula el impacto. */
  confirmar: z.boolean().optional().default(false),
})

export interface ResumenEdificio {
  operacion: 'quitar'
  ajuste: AjusteEdificio
  /** Cuántos ajustes habrá en el archivo después. */
  total: number
  avisos: string[]
}

export type PreparadoEdificio =
  | { ok: true; resumen: ResumenEdificio; archivo: { ajustes: AjusteEdificio[] } }
  | { ok: false; problemas: string[] }

const seis = (n: number) => Math.round(n * 1e6) / 1e6
const mismoPunto = (a: AjusteEdificio, p: { lat: number; lng: number }) =>
  a.punto.lat === seis(p.lat) && a.punto.lng === seis(p.lng)

/** La parte pura: valida y deja el archivo de ajustes listo. */
export function prepararQuitar(crudo: Cargado['crudo'], cuerpo: unknown): PreparadoEdificio {
  const entrada = EntradaEdificioSchema.safeParse(cuerpo)
  if (!entrada.success) {
    return {
      ok: false,
      problemas: entrada.error.issues.map(
        (problema) => `${problema.path.join('.') || 'datos'}: ${problema.message}`,
      ),
    }
  }
  const actual = leerAjustes(crudo.ajustesEdificios)
  if (!actual.valido) {
    return {
      ok: false,
      problemas: [
        'El archivo de ajustes de edificios no pasa el esquema: arréglalo en git antes de editarlo desde el panel.',
      ],
    }
  }
  const quitar = actual.ajustes.find((ajuste) => mismoPunto(ajuste, entrada.data.punto))
  if (!quitar) return { ok: false, problemas: ['Ese ajuste ya no existe'] }
  return {
    ok: true,
    resumen: {
      operacion: 'quitar',
      ajuste: quitar,
      total: actual.ajustes.length - 1,
      avisos: [
        quitar.accion === 'ocultar'
          ? 'El edificio vuelve a aparecer en el mapa.'
          : 'El edificio vuelve a la altura estimada de los datos.',
        'Se revierte con git, no con un botón.',
      ],
    },
    archivo: { ajustes: actual.ajustes.filter((ajuste) => ajuste !== quitar) },
  }
}

export type ResultadoEdificio =
  | {
      ok: true
      /** `true` si esta llamada guardó; `false` si solo calculó el impacto. */
      confirmado: boolean
      seco: boolean
      pr: Publicacion | null
      mensaje: string
      resumen: ResumenEdificio
    }
  | { ok: false; problemas: string[] }

/** Calcula lo que cambiaría y, con `confirmar`, lo manda a la PR del panel. */
export async function quitarAjuste(
  entorno: EntornoGitHub & { PANEL_ABIERTO?: string },
  cuerpo: unknown,
): Promise<ResultadoEdificio> {
  const cargado = await cargar(entorno)
  const preparado = prepararQuitar(cargado.crudo, cuerpo)
  if (!preparado.ok) return preparado

  if (!EntradaEdificioSchema.parse(cuerpo).confirmar) {
    return {
      ok: true,
      confirmado: false,
      seco: cargado.seco,
      pr: null,
      mensaje: 'Esto es lo que cambiaría. No se ha guardado nada.',
      resumen: preparado.resumen,
    }
  }
  if (cargado.seco) {
    return {
      ok: true,
      confirmado: true,
      seco: true,
      pr: null,
      mensaje: 'Ajuste validado. En desarrollo no se commitea.',
      resumen: preparado.resumen,
    }
  }

  const { ajuste } = preparado.resumen
  const pr = await publicar(
    entorno,
    [
      {
        ruta: 'data/geographic/ajustes-edificios.json',
        contenido: `${JSON.stringify(preparado.archivo, null, 2)}\n`,
      },
    ],
    `Panel: quitar un ajuste de edificio (${ajuste.accion})`,
  )
  return {
    ok: true,
    confirmado: true,
    seco: false,
    pr,
    mensaje: 'Ajuste quitado en la PR.',
    resumen: preparado.resumen,
  }
}
