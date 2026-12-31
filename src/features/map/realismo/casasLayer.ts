/**
 * Casas modelo de los residenciales con tipologías conocidas (hoy Dos Aguas). Los modelos se generan en código
 * (casasModelos.ts) y se dibujan instanciados: casas.bin solo trae dónde va cada casa (8 bytes), ver
 * scripts/map/lib/casas.ts. Las huellas que reparte ya no salen en edificios.bin, así que esta capa es parte del
 * dibujo de edificios: si falla, el instalador devuelve las extrusiones nativas y quita esta capa.
 */
import type { CustomLayerInterface, Map as MapLibreMap } from 'maplibre-gl'
import { SHADOW_MIN_ZOOM, SUN } from './buildingsLayer.ts'
import { crearModelos, FLOATS_POR_VERTICE } from './casasModelos.ts'
import {
  type BinHeader,
  cameraPosition,
  compileProgram,
  fetchBin,
  matrixFor,
  NIEBLA_COLOR,
  NIEBLA_GLSL,
  type RenderArgs,
  setFog,
} from './gl.ts'
import type { Quality } from './quality.ts'

interface CasasHeader extends BinHeader {
  zonas: { id: string; bbox: number[]; origen: [number, number]; cuentas: number[] }[]
}

/** Por debajo de este zoom las casas se dibujan sin detalle. */
const DETALLE_MIN_ZOOM = 16

/** Ubicaciones fijas: el programa de la sombra comparte el VAO con el de color. */
const ATRIBUTOS = [
  'a_pos',
  'a_nrm',
  'a_col',
  'a_mat',
  'a_uv',
  'a_size',
  'a_rb',
  'a_i0',
  'a_i1',
  'a_prio',
]

/**
 * Pasa un modelo (frente a -y, origen en el centro de su borde delantero) al mundo: espejo, escala, giro, traslado.
 * `a_i1.x` trae el espejo en su primer bit y, en el resto, los cuartos de metro que se adelantan los cajones.
 * shortcut: todo vértice con y <= -50 se toma por cajón; un modelo que llegue tan lejos al frente necesita otra marca.
 */
const COLOCAR = `in vec4 a_i0; in vec3 a_i1; uniform float u_w;
vec3 modelo(vec3 p) { float c = step(p.y,-50.); if (mod(a_i1.x, 2.) > .5) p.x = u_w - p.x; p.x = (p.x - .5 * u_w) * a_i1.y; p.y = (p.y+100.*c) * a_i1.z - c*floor(a_i1.x/2.)/4.; return p; }
vec3 mundo(vec3 m) { return vec3(a_i0.xy + vec2(m.x * a_i0.z - m.y * a_i0.w, m.x * a_i0.w + m.y * a_i0.z), m.z); }
vec3 giro(vec3 n) { return vec3(n.x * a_i0.z - n.y * a_i0.w, n.x * a_i0.w + n.y * a_i0.z, n.z); }`

const VERTEX = `#version 300 es
in vec3 a_pos; in vec3 a_nrm; in vec3 a_col; in float a_mat; in vec2 a_uv; in vec2 a_size; in vec4 a_rb; in float a_prio;
${COLOCAR}
uniform mat4 u_matrix;
out vec3 v_w; out vec3 v_m; out vec3 v_nw; out vec3 v_nm; out vec3 v_col;
flat out float v_mat; out vec2 v_uv; flat out vec2 v_size; flat out vec4 v_rb;
void main() {
  vec3 m = modelo(a_pos);
  vec3 n = a_nrm;
  vec4 rb = a_rb;
  if (mod(a_i1.x, 2.) > .5) { n.x = -n.x; rb = vec4(u_w - rb.z, rb.y, u_w - rb.x, rb.w); }
  rb.xz = (rb.xz - 0.5 * u_w) * a_i1.y;
  rb.yw *= a_i1.z;
  v_w = mundo(m); v_m = m; v_nm = n; v_nw = giro(n); v_col = a_col;
  v_mat = a_mat; v_uv = a_uv; v_size = a_size; v_rb = rb;
  gl_Position = u_matrix * vec4(v_w, 1.0);
  // Entre caras encimadas gana la de más nivel: unos pasos del buffer de profundidad, iguales a cualquier distancia.
  gl_Position.z -= a_prio * 1.2e-6 * gl_Position.w;
}`

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 v_w; in vec3 v_m; in vec3 v_nw; in vec3 v_nm; in vec3 v_col;
flat in float v_mat; in vec2 v_uv; flat in vec2 v_size; flat in vec4 v_rb; out vec4 o;
uniform vec3 u_sun;
${NIEBLA_COLOR}
${NIEBLA_GLSL}
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Parte de un píxel que cae en la franja [0, d) de un patrón de periodo 1: de cerca es el borde nítido y, cuando el
// patrón no cabe en la pantalla, su media. Sin esto las texturas finas hormiguean al moverse.
float franja(float x, float d) {
  float w = max(1.5 * fwidth(x), 1e-4); float a = x - 0.5 * w; float b = x + 0.5 * w;
  return (floor(b) * d + min(fract(b), d) - floor(a) * d - min(fract(a), d)) / w;
}
// 1 cuando el grano de un patrón (su coordenada en celdas) ya es menor que un par de píxeles.
float fino(float x) { return smoothstep(0.35, 0.9, fwidth(x)); }
// Cobertura de un marco de ancho g a distancia d del borde.
float linea(float d, float g) { float w = max(fwidth(d), 1e-4); return 1.0 - smoothstep(g - w, g + w, d); }
void main() {
  vec3 n = normalize(v_nw); vec3 c = v_col; int m = int(v_mat + 0.5);
  float along = abs(v_nm.y) > 0.5 ? v_m.x : v_m.y;
  bool roof = n.z > 0.9;
  if (m == 1) { float row = floor(v_m.z / 0.3); float j = h(vec2(row, floor((along + mod(row, 2.0) * 0.35) / 0.7)));
    c *= mix(0.86 + 0.26 * j, 0.99, max(fino(v_m.z / 0.3), fino(along / 0.7))); c *= 1.0 - 0.2 * franja(v_m.z / 0.3, 0.07); }
  else if (m == 2) { vec2 d = min(v_uv, v_size - v_uv); float marco = linea(min(d.x, d.y), 0.07);
    if (v_size.x > 1.05) marco = max(marco, linea(abs(v_uv.x - v_size.x * 0.5), 0.03));
    c = mix(mix(v_col * 0.82, v_col * 1.06, v_uv.y / v_size.y), vec3(0.13, 0.14, 0.16), marco); }
  else if (m == 3) {
    // Tablones de 17 cm con tono propio, una junta a tope cada 2,6 m (escalonada por hilera) y una raya oscura entre hileras.
    float tab = roof ? v_m.y : v_m.z; float lado = roof ? v_m.x : along;
    float row = floor(tab / 0.17); float cut = floor((lado + 3.0 * h(vec2(row, 7.0))) / 2.6);
    float j = h(vec2(row, cut));
    float grano = mix(0.78 + 0.4 * j, 1.0, max(fino(tab / 0.17), fino(lado / 2.6)));
    c *= grano * (1.0 - 0.42 * franja(tab / 0.17, 0.07)) * (1.0 - 0.3 * franja((lado + 3.0 * h(vec2(row, 7.0))) / 2.6, 0.012));
  }
  else if (m == 4) { c *= mix(0.9 + 0.2 * h(floor(v_m.xy * 5.0)), 1.0, max(fino(v_m.x * 5.0), fino(v_m.y * 5.0))); }
  else if (m == 5) { c *= 1.0 - 0.22 * (1.0 - (1.0 - franja(v_m.x / 0.5, 0.05)) * (1.0 - franja(v_m.y / 0.9, 0.04))); }
  else if (m == 6) { bool barras = fwidth(along / 0.13) < 0.5; bool riel = v_uv.y >= v_size.y - 0.06;
    if (barras && !riel && fract(along / 0.13) > 0.3) discard; c = vec3(barras || riel ? 0.12 : 0.4); }
  else if (m == 7) { c *= mix(0.55, 1.0, franja(v_m.z / 0.14, 0.55)); }
  else if (m == 8) { c *= mix(0.5, 1.0, franja(v_m.x / 0.22, 0.6)); }
  float d = max(dot(n, normalize(u_sun)), 0.0);
  vec3 sky = vec3(0.76, 0.76, 0.82) * (0.74 + 0.10 * n.z);
  vec3 sun = vec3(1.0, 0.89, 0.69) * 0.66 * d;
  float foot = roof ? 1.0 : mix(0.88, 1.04, smoothstep(0.0, 6.0, v_m.z));
  vec3 lit = c * (sky + sun) * foot;
  if (m == 9) { vec4 r = v_rb; float dW = v_m.x - r.x; float dE = r.z - v_m.x; float dS = v_m.y - r.y; float dN = r.w - v_m.y;
    float sh = max(1.0 - smoothstep(0.0, 0.75, dW), 1.0 - smoothstep(0.0, 0.75, dS));
    float ao = max(1.0 - smoothstep(0.0, 0.35, dE), 1.0 - smoothstep(0.0, 0.35, dN));
    lit *= 1.0 - 0.42 * sh - 0.15 * ao; }
  o = vec4(mix(lit, NIEBLA, bruma(v_w)), 1.0);
}`

// Las caras planas pegadas al suelo (césped, adoquín) no dan sombra: se colapsan fuera de la pantalla.
const SHADOW_VERTEX = `#version 300 es
in vec3 a_pos; in vec3 a_nrm;
${COLOCAR}
uniform mat4 u_matrix; uniform vec3 u_sun;
void main() {
  if (a_nrm.z > 0.99 && a_pos.z < 0.2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = mundo(modelo(a_pos));
  p.xy -= u_sun.xy / u_sun.z * p.z; p.z = 0.05;
  gl_Position = u_matrix * vec4(p, 1.0);
}`

const SHADOW_FRAGMENT = `#version 300 es
precision mediump float; out vec4 o;
void main() { o = vec4(0.18, 0.12, 0.24, 0.36); }`

export interface CasasHooks {
  quality: Quality
  resetStencil: (() => void) | null
  /** La capa falló al montarse o al dibujar: el instalador la quita y devuelve las extrusiones nativas. */
  onFail: (error: unknown) => void
}

interface Grupo {
  vao: WebGLVertexArrayObject
  modelo: number
  instancias: number
}

export function createCasasLayer(id: string, url: string, hooks: CasasHooks): CustomLayerInterface {
  let mapRef: MapLibreMap | null = null
  let program: WebGLProgram | null = null
  let shadowProgram: WebGLProgram | null = null
  let header: CasasHeader | null = null
  const grupos: Grupo[] = []
  const buffers: WebGLBuffer[] = []
  const anchos: number[] = []
  const vertices: number[] = []
  const esenciales: number[] = []
  let failed = false

  const fail = (error: unknown): void => {
    if (failed) return
    failed = true
    hooks.onFail(error)
  }

  const lugares = new Map<string, WebGLUniformLocation | null>()
  /** `getUniformLocation` busca por nombre: se pide una vez por programa y nombre, no en cada cuadro. */
  const lugar = (g: WebGL2RenderingContext, p: WebGLProgram, nombre: string) => {
    const clave = `${p === program ? 'c' : 's'}${nombre}`
    if (!lugares.has(clave)) lugares.set(clave, g.getUniformLocation(p, nombre))
    return lugares.get(clave) ?? null
  }

  /** Con `detalle` falso solo se dibuja el volumen esencial (muros, azoteas y parapetos). */
  const dibujar = (g: WebGL2RenderingContext, p: WebGLProgram, detalle: boolean): void => {
    const uw = lugar(g, p, 'u_w')
    for (const grupo of grupos) {
      // El banco (38) no da sombra: caía sobre su banqueta y parecía asfalto.
      if (p !== program && grupo.modelo === 38) continue
      g.uniform1f(uw, anchos[grupo.modelo] as number)
      g.bindVertexArray(grupo.vao)
      g.drawArraysInstanced(
        g.TRIANGLES,
        0,
        (detalle ? vertices : esenciales)[grupo.modelo] as number,
        grupo.instancias,
      )
    }
  }

  return {
    id,
    type: 'custom',
    renderingMode: '3d',
    async onAdd(map: MapLibreMap, context) {
      try {
        mapRef = map
        const g = context as WebGL2RenderingContext
        program = compileProgram(g, VERTEX, FRAGMENT)
        shadowProgram = compileProgram(g, SHADOW_VERTEX, SHADOW_FRAGMENT)
        ATRIBUTOS.forEach((nombre, k) => {
          g.bindAttribLocation(program as WebGLProgram, k, nombre)
          g.bindAttribLocation(shadowProgram as WebGLProgram, k, nombre)
        })
        g.linkProgram(program)
        g.linkProgram(shadowProgram)
        const { buffer, header: h, offset } = await fetchBin<CasasHeader>(url)
        header = h
        const modelos = crearModelos()
        const subir = (datos: ArrayBufferView): WebGLBuffer => {
          const b = g.createBuffer() as WebGLBuffer
          g.bindBuffer(g.ARRAY_BUFFER, b)
          g.bufferData(g.ARRAY_BUFFER, datos, g.STATIC_DRAW)
          buffers.push(b)
          return b
        }
        const vboModelos = modelos.map((m) => {
          anchos.push(m.ancho)
          vertices.push(m.datos.length / FLOATS_POR_VERTICE)
          esenciales.push(m.esenciales)
          return subir(m.datos)
        })
        const vista = new DataView(buffer)
        let en = offset
        h.zonas.forEach((zona) => {
          zona.cuentas.forEach((cuantas, modelo) => {
            if (!cuantas) return
            const filas = new Float32Array(cuantas * 7)
            for (let k = 0; k < cuantas; k++, en += 8) {
              const giro = (vista.getUint8(en + 4) / 256) * 2 * Math.PI
              filas.set(
                [
                  zona.origen[0] + vista.getInt16(en, true) / 10,
                  zona.origen[1] + vista.getInt16(en + 2, true) / 10,
                  Math.cos(giro),
                  Math.sin(giro),
                  vista.getUint8(en + 5),
                  vista.getUint8(en + 6) / 100,
                  vista.getUint8(en + 7) / 100,
                ],
                k * 7,
              )
            }
            const vao = g.createVertexArray() as WebGLVertexArrayObject
            g.bindVertexArray(vao)
            g.bindBuffer(g.ARRAY_BUFFER, vboModelos[modelo] as WebGLBuffer)
            const paso = FLOATS_POR_VERTICE * 4
            // posición, normal, color, material, uv, tamaño, límites de azotea y nivel entre caras encimadas.
            for (const [loc, tam, desde] of [
              [0, 3, 0],
              [1, 3, 3],
              [2, 3, 6],
              [3, 1, 9],
              [4, 2, 10],
              [5, 2, 12],
              [6, 4, 14],
              [9, 1, 18],
            ] as const) {
              g.enableVertexAttribArray(loc)
              g.vertexAttribPointer(loc, tam, g.FLOAT, false, paso, desde * 4)
            }
            subir(filas)
            g.enableVertexAttribArray(7)
            g.vertexAttribPointer(7, 4, g.FLOAT, false, 28, 0)
            g.vertexAttribDivisor(7, 1)
            g.enableVertexAttribArray(8)
            g.vertexAttribPointer(8, 3, g.FLOAT, false, 28, 16)
            g.vertexAttribDivisor(8, 1)
            grupos.push({ vao, modelo, instancias: cuantas })
          })
        })
        g.bindVertexArray(null)
        map.triggerRepaint()
      } catch (error) {
        fail(error)
      }
    },
    render(g, args) {
      if (failed || !grupos.length || !program || !shadowProgram || !header || !mapRef) return
      try {
        const gl2 = g as WebGL2RenderingContext
        const matrix = matrixFor(args as unknown as RenderArgs, header)
        const sun = new Float32Array(SUN)
        gl2.useProgram(program)
        gl2.uniformMatrix4fv(lugar(gl2, program, 'u_matrix'), false, matrix)
        gl2.uniform3fv(lugar(gl2, program, 'u_sun'), sun)
        setFog(gl2, program, cameraPosition(mapRef, header), hooks.quality.level)
        gl2.enable(gl2.DEPTH_TEST)
        gl2.depthFunc(gl2.LEQUAL)
        gl2.depthMask(true)
        gl2.disable(gl2.CULL_FACE)
        // Jardín, ventanas y adornos solo con calidad 3 y de cerca: de lejos o en un teléfono lento no se distinguen.
        dibujar(gl2, program, hooks.quality.level >= 3 && mapRef.getZoom() >= DETALLE_MIN_ZOOM)
        if (hooks.quality.level >= 2 && hooks.resetStencil && mapRef.getZoom() >= SHADOW_MIN_ZOOM) {
          gl2.useProgram(shadowProgram)
          gl2.uniformMatrix4fv(lugar(gl2, shadowProgram, 'u_matrix'), false, matrix)
          gl2.uniform3fv(lugar(gl2, shadowProgram, 'u_sun'), sun)
          gl2.depthMask(false)
          gl2.enable(gl2.BLEND)
          gl2.blendFuncSeparate(gl2.SRC_ALPHA, gl2.ONE_MINUS_SRC_ALPHA, gl2.ZERO, gl2.ONE)
          gl2.enable(gl2.STENCIL_TEST)
          gl2.stencilMask(0xff)
          gl2.clearStencil(0)
          gl2.clear(gl2.STENCIL_BUFFER_BIT)
          gl2.stencilFunc(gl2.NOTEQUAL, 1, 0xff)
          gl2.stencilOp(gl2.KEEP, gl2.KEEP, gl2.REPLACE)
          dibujar(gl2, shadowProgram, false)
          gl2.disable(gl2.STENCIL_TEST)
          gl2.disable(gl2.BLEND)
          gl2.depthMask(true)
          hooks.resetStencil()
        }
        gl2.bindVertexArray(null)
      } catch (error) {
        fail(error)
      }
    },
    onRemove(_map, context) {
      for (const b of buffers) context.deleteBuffer(b)
      for (const grupo of grupos) context.deleteVertexArray(grupo.vao)
    },
  }
}
