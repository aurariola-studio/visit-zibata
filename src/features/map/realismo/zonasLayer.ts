/**
 * Detalle decorativo de las piezas de las zonas: ventanas y sombra en los edificios, líneas en las canchas y
 * ruedas, mostrador y toldo en los food trucks. El cuerpo y su tinte los pintan las extrusiones nativas (ver
 * zonasTinte.ts), que siguen mandando en selección y toque. La malla sale al vuelo del mismo GeoJSON que usa el
 * mapa y sigue la altura que crece con el zoom y la elevación de la zona.
 */
import type { CustomLayerInterface, Map as MapLibreMap } from 'maplibre-gl'
import { SOURCE } from '../style/ids.ts'
import { type LayerHooks, SHADOW_MIN_ZOOM, SUN } from './buildingsLayer.ts'
import { compileProgram, matrixFor, type RenderArgs } from './gl.ts'
import { VENTANAS_GLSL } from './ventanas.ts'

const MAX_ZONAS = 32
/** shortcut: la clase de pieza sale de su altura. Con una pieza baja de otro tipo, declararla en los datos. */
export const ALTO_CANCHA = 1
export const ALTO_EDIFICIO = 2.8
/** Lo que un food truck va levantado del piso, en metros. */
export const BAJO_FOODTRUCK = 0.45
/** Qué líneas lleva cada cancha: 0 pickleball, 1 pádel, 2 fútbol americano. */
const DEPORTES: Readonly<Record<string, number>> = {
  'foodtrucks-pickleball': 0,
  intercepta: 1,
  'anahuac-queretaro': 2,
}
/** Por vértice: posición (3), coordenadas del dibujo (2), zona, alto, modelo y tipo (4), medidas (2). */
const CAMPOS = 11
const MURO = 0
const CANCHA = 1
const FOODTRUCK = 2

const COMUN = `
in vec3 a_pos; in vec2 a_uv; in vec4 a_meta; in vec2 a_medidas;
uniform mat4 u_matrix; uniform float u_crece;
uniform vec2 u_zona[${MAX_ZONAS}];`

const VERTEX = `#version 300 es${COMUN}
out vec2 v_uv; flat out vec2 v_medidas; flat out float v_pisos; flat out int v_estilo;
flat out int v_tipo; flat out int v_zona; flat out float v_alfa;
void main() {
  int zona = int(a_meta.x);
  int tipo = int(a_meta.w);
  vec2 estado = u_zona[zona]; // elevación, opacidad
  float alto = a_meta.y + min(a_meta.y * 0.5, estado.x);
  float z = a_pos.z * alto;
  v_uv = tipo == ${CANCHA} ? a_uv : vec2(a_uv.x, z);
  gl_Position = u_matrix * vec4(a_pos.xy, z * u_crece + (tipo == ${CANCHA} ? 0.05 : 0.0), 1.0);
  v_medidas = a_medidas;
  v_pisos = floor((a_meta.y + 0.4) / 3.0);
  v_estilo = int(a_meta.z);
  v_tipo = tipo;
  v_zona = zona;
  v_alfa = estado.y * smoothstep(0.6, 1.0, u_crece);
}`

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv; flat in vec2 v_medidas; flat in float v_pisos; flat in int v_estilo;
flat in int v_tipo; flat in int v_zona; flat in float v_alfa; out vec4 o;
uniform vec3 u_color[${MAX_ZONAS}];
${VENTANAS_GLSL}
// Cuánto de un píxel cae dentro de una caja de medio tamaño "medio" centrada en el origen.
float caja(vec2 d, vec2 medio, vec2 px) {
  vec2 c = clamp((medio - abs(d)) / px + 0.5, 0.0, 1.0);
  return c.x * c.y;
}
// Raya de ancho w a distancia d de su eje. De lejos se queda en un píxel y pierde fuerza.
float raya(float d, float w, float px) {
  float ancho = max(w, px);
  return clamp((ancho * 0.5 - abs(d)) / px + 0.5, 0.0, 1.0) * mix(1.0, w / ancho, 0.7);
}
float marco(vec2 p, vec2 a, float w, vec2 px) {
  float dentroU = step(abs(p.x), a.x + w * 0.5);
  float dentroV = step(abs(p.y), a.y + w * 0.5);
  return max(raya(abs(p.x) - a.x, w, px.x) * dentroV, raya(abs(p.y) - a.y, w, px.y) * dentroU);
}
vec4 cancha(vec2 p, vec2 medio, int deporte, vec2 px) {
  float lineas = 0.0;
  float sombra = 0.0;
  if (deporte == 2) {
    // Campo de 120 yardas con sus dos zonas de anotación, ajustado al rectángulo disponible.
    vec2 a = vec2(medio.x * 0.94, min(medio.y * 0.9, medio.x * 0.42));
    float yarda = a.x / 60.0;
    float yu = p.x / yarda;
    float dentro = step(abs(p.x), a.x) * step(abs(p.y), a.y);
    sombra = dentro * (abs(yu) > 50.0 ? 0.24 : 0.09 * step(1.0, mod(floor((yu + 60.0) / 5.0), 2.0)));
    float cada = raya(mod(yu + 5.0, 10.0) - 5.0, 0.45 / yarda, px.x / yarda) * step(abs(yu), 50.4) * dentro;
    lineas = max(marco(p, a, 0.55, px), cada);
  } else {
    vec2 a = medio - (deporte == 0 ? 0.22 : 0.18);
    float saque = deporte == 0 ? 2.13 : a.x * 0.695;
    float dentroV = step(abs(p.y), a.y);
    // La línea central va fuera de la zona de no volea en pickleball y dentro del saque en pádel.
    float tramo = deporte == 0 ? step(saque, abs(p.x)) * step(abs(p.x), a.x) : step(abs(p.x), saque);
    lineas = max(marco(p, a, 0.1, px), raya(abs(p.x) - saque, 0.1, px.x) * dentroV);
    lineas = max(lineas, raya(p.y, 0.1, px.y) * tramo);
    lineas = max(lineas, raya(p.x, 0.22, px.x) * dentroV);
  }
  float a = lineas * 0.9 + sombra * (1.0 - lineas);
  return vec4(vec3(lineas * 0.9 / max(a, 0.001)), a);
}
vec4 pinta(vec4 base, vec3 color, float c) { return mix(base, vec4(color, 1.0), c); }
vec4 foodtruck(vec2 p, vec2 medidas, int frente, vec3 zona, vec2 px) {
  float largo = medidas.x;
  vec4 c = vec4(0.0);
  vec3 vidrio = vec3(0.17, 0.23, 0.34);
  if (largo > 4.0) {
    float x = p.x - largo * 0.47;
    float ancho = largo * 0.25;
    c = pinta(c, vidrio, caja(vec2(x, p.y - 1.55), vec2(ancho, 0.42), px));
    c = pinta(c, vec3(0.99, 0.98, 0.95), caja(vec2(x, p.y - 1.08), vec2(ancho + 0.12, 0.07), px));
    float listas = step(0.5, fract(x / 0.6));
    c = pinta(c, mix(vec3(0.99, 0.98, 0.95), zona, listas), caja(vec2(x, p.y - 2.14), vec2(ancho + 0.22, 0.17), px));
    for (int i = 0; i < 2; i++) {
      float r = length(vec2(p.x - (i == 0 ? 1.05 : largo - 1.05), p.y - 0.42));
      c = pinta(c, vec3(0.13, 0.13, 0.15), clamp((0.42 - r) / px.x + 0.5, 0.0, 1.0));
      c = pinta(c, vec3(0.72, 0.73, 0.75), clamp((0.16 - r) / px.x + 0.5, 0.0, 1.0));
    }
  } else if (frente == 1) {
    c = pinta(c, vidrio, caja(vec2(p.x - largo * 0.5, p.y - 1.75), vec2(largo * 0.4, 0.45), px));
  }
  return c;
}
void main() {
  vec2 px = max(fwidth(v_uv), vec2(0.001));
  vec4 c;
  if (v_tipo == ${CANCHA}) c = cancha(v_uv, v_medidas, v_estilo, px);
  else if (v_tipo == ${FOODTRUCK}) c = foodtruck(v_uv, v_medidas, v_estilo, u_color[v_zona], px);
  else {
    // La planta baja de una plaza son escaparates; arriba, el modelo de la pieza.
    c = vec4(0.16, 0.22, 0.38, 0.66 * ventana(v_uv, v_medidas.x, 0.5, v_pisos, v_uv.y < 3.0 ? 3 : v_estilo, px));
  }
  if (c.a < 0.01) discard;
  o = vec4(c.rgb, c.a * v_alfa);
}`

const SOMBRA_VERTEX = `#version 300 es${COMUN}
uniform vec3 u_sun;
out float v_alfa;
void main() {
  vec2 estado = u_zona[int(a_meta.x)];
  float z = a_pos.z * (a_meta.y + min(a_meta.y * 0.5, estado.x)) * u_crece;
  gl_Position = u_matrix * vec4(a_pos.xy - u_sun.xy / u_sun.z * z, 0.07, 1.0);
  v_alfa = 0.36 * estado.y;
}`

const SOMBRA_FRAGMENT = `#version 300 es
precision mediump float; in float v_alfa; out vec4 o;
void main() { o = vec4(0.18, 0.12, 0.24, v_alfa); }`

interface Pieza {
  properties: { plazaId: string; height: number }
  geometry: { coordinates: [number, number][][] }
}

type Punto = [number, number]

const CIRCUNFERENCIA = 40075016.686
/** Las zonas cuyos volúmenes llevan fachada o tapa de cancha, con el color de sus piezas pintadas (los food trucks). No es un color de zona en el mapa. */
const COLOR_DE_PIEZA: Readonly<Record<string, string>> = {
  'anahuac-queretaro': '#ff5900',
  'xentric-anahuac': '#007e8e',
  'xentric-zibata': '#6e3b14',
  'centro-zibata': '#078450',
  'paseo-zibata': '#cf403f',
  condesa: '#248411',
  'plaza-loop': '#4b2fb5',
  'plaza-luna': '#021f4f',
  'mol-pitahaya': '#3b1548',
  'campo-de-golf': '#02467d',
  'plaza-zielo': '#189ad2',
  intercepta: '#b3175f',
  'foodtrucks-pickleball': '#8a7000',
}

const mercator = (lng: number, lat: number): Punto => [
  (lng + 180) / 360,
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI),
]

/** Muros apenas por fuera de la extrusión y tapas de cancha, en metros locales. Solo las zonas de `COLOR_DE_PIEZA`. */
export function mallaDeZonas(todas: readonly Pieza[]) {
  const piezas = todas.filter((pieza) => pieza.properties.plazaId in COLOR_DE_PIEZA)
  const primero = piezas[0]?.geometry.coordinates[0]?.[0] ?? [0, 0]
  const origin = { lng0: primero[0], lat0: primero[1] }
  const [mx0, my0] = mercator(origin.lng0, origin.lat0)
  const escala = CIRCUNFERENCIA * Math.cos((origin.lat0 * Math.PI) / 180)
  const zonas: string[] = []
  const muros: number[] = []
  const canchas: number[] = []
  piezas.forEach((pieza, indice) => {
    const { plazaId, height } = pieza.properties
    if (!zonas.includes(plazaId)) zonas.push(plazaId)
    const zona = Math.min(zonas.indexOf(plazaId), MAX_ZONAS - 1)
    const anillo = (pieza.geometry.coordinates[0] ?? []).slice(0, -1).map(([lng, lat]) => {
      const [mx, my] = mercator(lng, lat)
      return [(mx - mx0) * escala, -(my - my0) * escala] as Punto
    })
    const n = anillo.length
    const en = (i: number) => anillo[(i + n) % n] as Punto
    const doble = anillo.reduce((s, p, i) => s + p[0] * en(i + 1)[1] - en(i + 1)[0] * p[1], 0)
    if (doble < 0) anillo.reverse()
    const largos = anillo.map((a, i) => Math.hypot(en(i + 1)[0] - a[0], en(i + 1)[1] - a[1]))
    const vertice = (
      destino: number[],
      p: Punto,
      z: number,
      uv: Punto,
      estilo: number,
      tipo: number,
      medidas: Punto,
    ) =>
      destino.push(p[0], p[1], z, uv[0], uv[1], zona, height, estilo, tipo, medidas[0], medidas[1])

    if (height < ALTO_CANCHA) {
      const deporte = DEPORTES[plazaId]
      // Las líneas suponen un rectángulo; otra forma se queda como césped liso.
      if (n !== 4 || deporte === undefined) return
      const largoDe = (i: number) => largos[i] ?? 0
      const lado = largoDe(0) >= largoDe(1) ? 0 : 1
      const eje: Punto = [
        (en(lado + 1)[0] - en(lado)[0]) / largoDe(lado),
        (en(lado + 1)[1] - en(lado)[1]) / largoDe(lado),
      ]
      const centro: Punto = [
        anillo.reduce((s, p) => s + p[0] / n, 0),
        anillo.reduce((s, p) => s + p[1] / n, 0),
      ]
      const local = (p: Punto): Punto => [
        (p[0] - centro[0]) * eje[0] + (p[1] - centro[1]) * eje[1],
        (p[1] - centro[1]) * eje[0] - (p[0] - centro[0]) * eje[1],
      ]
      const medio: Punto = [largoDe(lado) / 2, largoDe(1 - lado) / 2]
      for (const k of [0, 1, 2, 0, 2, 3])
        vertice(canchas, en(k), 1, local(en(k)), deporte, CANCHA, medio)
      return
    }

    const tipo = height < ALTO_EDIFICIO ? FOODTRUCK : MURO
    // En un food truck, el primer costado corto es la cabina.
    const cabina = largos.findIndex((largo) => largo <= 4)
    anillo.forEach((a, i) => {
      const b = en(i + 1)
      const largo = largos[i] ?? 0
      if (largo < 0.05) return
      const fuera: Punto = [((b[1] - a[1]) / largo) * 0.07, (-(b[0] - a[0]) / largo) * 0.07]
      const A: Punto = [a[0] + fuera[0], a[1] + fuera[1]]
      const B: Punto = [b[0] + fuera[0], b[1] + fuera[1]]
      const estilo = tipo === FOODTRUCK ? Number(i === cabina) : ([3, 2, 0, 1][indice % 4] ?? 0)
      const esquinas: [Punto, number, number][] = [
        [A, 0, 0],
        [B, 0, largo],
        [B, 1, largo],
        [A, 1, 0],
      ]
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [p, z, u] = esquinas[k] as [Punto, number, number]
        vertice(muros, p, z, [u, 0], estilo, tipo, [largo, 0])
      }
    })
  })
  return {
    origin,
    zonas,
    datos: new Float32Array([...muros, ...canchas]),
    /** Vértices de cada tramo, en ese orden. */
    muros: muros.length / CAMPOS,
    canchas: canchas.length / CAMPOS,
  }
}

export function createZonasLayer(id: string, url: string, hooks: LayerHooks): CustomLayerInterface {
  let mapRef: MapLibreMap | null = null
  let program: WebGLProgram | null = null
  let shadowProgram: WebGLProgram | null = null
  let vao: WebGLVertexArrayObject | null = null
  let buffer: WebGLBuffer | null = null
  let malla: ReturnType<typeof mallaDeZonas> | null = null
  const colores = new Float32Array(MAX_ZONAS * 3)
  let failed = false
  const fail = (error: unknown): void => {
    if (failed) return
    failed = true
    hooks.onFail(error)
  }

  return {
    id,
    type: 'custom',
    renderingMode: '3d',
    async onAdd(map: MapLibreMap, context) {
      try {
        mapRef = map
        const g = context as WebGL2RenderingContext
        const response = await fetch(url)
        if (!response.ok) throw new Error(`${url}: ${response.status}`)
        malla = mallaDeZonas(((await response.json()) as { features: Pieza[] }).features)
        malla.zonas.slice(0, MAX_ZONAS).forEach((zona, i) => {
          const valor = Number.parseInt(COLOR_DE_PIEZA[zona]?.slice(1) ?? '0', 16)
          colores.set([(valor >> 16) / 255, ((valor >> 8) & 255) / 255, (valor & 255) / 255], i * 3)
        })
        program = compileProgram(g, VERTEX, FRAGMENT)
        shadowProgram = compileProgram(g, SOMBRA_VERTEX, SOMBRA_FRAGMENT)
        const campos = [
          ['a_pos', 3, 0],
          ['a_uv', 2, 3],
          ['a_meta', 4, 5],
          ['a_medidas', 2, 9],
        ] as const
        // Mismas ubicaciones en los dos programas: comparten el arreglo de vértices.
        for (const p of [program, shadowProgram]) {
          campos.forEach(([name], loc) => {
            g.bindAttribLocation(p, loc, name)
          })
          g.linkProgram(p)
        }
        vao = g.createVertexArray()
        g.bindVertexArray(vao)
        buffer = g.createBuffer()
        g.bindBuffer(g.ARRAY_BUFFER, buffer)
        g.bufferData(g.ARRAY_BUFFER, malla.datos, g.STATIC_DRAW)
        campos.forEach(([, size, desde], loc) => {
          g.enableVertexAttribArray(loc)
          g.vertexAttribPointer(loc, size, g.FLOAT, false, CAMPOS * 4, desde * 4)
        })
        g.bindVertexArray(null)
        map.triggerRepaint()
        hooks.onReady()
      } catch (error) {
        fail(error)
      }
    },
    render(context, args) {
      const map = mapRef
      if (failed || !map || !vao || !program || !shadowProgram || !malla) return
      try {
        const g = context as WebGL2RenderingContext
        const matrix = matrixFor(args as unknown as RenderArgs, malla.origin)
        const zoom = map.getZoom()
        // Mismo crecimiento que `growingHeight` en las extrusiones nativas.
        const crece = Math.min(1, Math.max(0, (zoom - 13) / 1.2))
        if (crece === 0) return
        const estado = new Float32Array(MAX_ZONAS * 2)
        malla.zonas.slice(0, MAX_ZONAS).forEach((zona, i) => {
          const s = map.getSource(SOURCE.plazaBuildings)
            ? map.getFeatureState({ source: SOURCE.plazaBuildings, id: zona })
            : {}
          estado[i * 2] = s.selected ? 2.5 : s.hover ? 1.5 : 0
          estado[i * 2 + 1] = s.dimmed && !s.selected && !s.hover ? 0.35 : 1
        })
        const comunes = (p: WebGLProgram) => {
          g.useProgram(p)
          g.uniformMatrix4fv(g.getUniformLocation(p, 'u_matrix'), false, matrix)
          g.uniform1f(g.getUniformLocation(p, 'u_crece'), crece)
          g.uniform2fv(g.getUniformLocation(p, 'u_zona'), estado)
        }
        g.bindVertexArray(vao)
        g.enable(g.DEPTH_TEST)
        g.depthFunc(g.LEQUAL)
        g.depthMask(false)
        g.disable(g.CULL_FACE)
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE)
        comunes(program)
        g.uniform3fv(g.getUniformLocation(program, 'u_color'), colores)
        g.enable(g.POLYGON_OFFSET_FILL)
        g.polygonOffset(-1, -4)
        g.drawArrays(g.TRIANGLES, 0, malla.muros + malla.canchas)
        g.disable(g.POLYGON_OFFSET_FILL)
        if (hooks.quality.level >= 2 && zoom >= SHADOW_MIN_ZOOM) {
          comunes(shadowProgram)
          g.uniform3fv(g.getUniformLocation(shadowProgram, 'u_sun'), new Float32Array(SUN))
          // La sombra se estarce para no sumar opacidad donde dos muros se solapan.
          if (hooks.resetStencil) {
            g.enable(g.STENCIL_TEST)
            g.stencilMask(0xff)
            g.clearStencil(0)
            g.clear(g.STENCIL_BUFFER_BIT)
            g.stencilFunc(g.NOTEQUAL, 1, 0xff)
            g.stencilOp(g.KEEP, g.KEEP, g.REPLACE)
            g.drawArrays(g.TRIANGLES, 0, malla.muros)
            g.disable(g.STENCIL_TEST)
            hooks.resetStencil()
          }
        }
        g.disable(g.BLEND)
        g.depthMask(true)
        g.bindVertexArray(null)
      } catch (error) {
        fail(error)
      }
    },
    onRemove(_map, context) {
      if (buffer) context.deleteBuffer(buffer)
    },
  }
}
