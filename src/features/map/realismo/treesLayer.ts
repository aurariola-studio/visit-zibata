/**
 * Capa propia de plantas, una instancia por planta (x, y, altura, radio de copa, azar, base), agrupadas por especie:
 *  - de lejos (menos de zoom 16,3) o con calidad 1, puntos sombreados como esfera;
 *  - de cerca, la malla de su especie (floraMallas.ts): copa de 20 caras, de 80 desde zoom 17 y en racimos desde
 *    17,8 con la calidad completa;
 *  - solo las celdas de 250 m a menos de 450 m de la cámara llevan malla y sombra; el resto, puntos.
 */
import type { CustomLayerInterface, Map as MapLibreMap } from 'maplibre-gl'
import { type LayerHooks, SHADOW_MIN_ZOOM, SUN } from './buildingsLayer.ts'
import { type Especie, FLORA } from './flora.ts'
import { FLOATS_DE_PLANTA, mallaDePlanta } from './floraMallas.ts'
import {
  type BinHeader,
  type Cell,
  cameraPosition,
  compileProgram,
  conCaja,
  fetchBin,
  matrixFor,
  NIEBLA_COLOR,
  NIEBLA_GLSL,
  type RenderArgs,
  setFog,
  visibleRanges,
} from './gl.ts'

const POINTS_BELOW_ZOOM = 16.3
const SMOOTH_FROM_ZOOM = 17
const CLUMPS_FROM_ZOOM = 17.8
const MESH_DISTANCE_M = 450
/** Seis flotantes por planta: x, y, altura, radio, azar y base (la altura de su suelo, casi siempre 0). */
const STRIDE = 24
/** Lo que una planta se asoma fuera de su punto: radio de hasta 3 m y ramas que llegan a 1,24 radios. */
const COPA_MAXIMA_M = 4

interface TreesHeader extends BinHeader {
  instancias: number
  grupos: { especie: Especie; celdas: Cell[] }[]
}

const CROWN_VERTEX = `#version 300 es
in vec3 a_p; in vec3 a_n; in vec3 a_c; in vec4 a_i0; in float a_azar; in float a_base;
uniform mat4 u_matrix; uniform vec3 u_sun;
out vec3 v_col;
void main() {
  float g = a_azar * 6.283;
  mat2 giro = mat2(cos(g), sin(g), -sin(g), cos(g));
  gl_Position = u_matrix * vec4(a_i0.xy + giro * a_p.xy * a_i0.w, a_base + a_p.z * a_i0.z, 1.0);
  vec3 n = normalize(vec3(giro * a_n.xy / a_i0.w, a_n.z / a_i0.z));
  float d = max(dot(n, normalize(u_sun)), 0.0);
  v_col = a_c * (0.58 + 0.7 * d) * (0.68 + 0.32 * a_p.z) * (0.92 + 0.16 * fract(a_azar * 7.13));
}`

const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 v_col; out vec4 o;
void main() { o = vec4(v_col, 1.0); }`

const POINT_VERTEX = `#version 300 es
in vec4 a_i0; in float a_azar; in float a_base;
uniform mat4 u_matrix; uniform vec2 u_vp; uniform float u_max; uniform float u_centro;
out float v_n; out float v_f;
${NIEBLA_GLSL}
void main() {
  float zc = a_base + a_i0.z * u_centro;
  vec4 c = u_matrix * vec4(a_i0.xy, zc, 1.0);
  vec4 e = u_matrix * vec4(a_i0.x + a_i0.w, a_i0.y, zc, 1.0);
  vec2 d = (e.xy / e.w - c.xy / c.w) * 0.5 * u_vp;
  gl_Position = c;
  gl_PointSize = clamp(1.7 * length(d) + 1.0, 2.0, u_max);
  v_n = fract(a_azar * 7.13);
  v_f = bruma(vec3(a_i0.xy, zc));
}`

const POINT_FRAGMENT = `#version 300 es
precision mediump float;
uniform vec3 u_col; in float v_n; in float v_f; out vec4 o;
${NIEBLA_COLOR}
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  vec3 n = vec3(q, sqrt(1.0 - r2));
  float d = max(dot(n, normalize(vec3(-0.45, 0.5, 0.75))), 0.0);
  float top = 0.62 + 0.38 * (n.y * 0.5 + 0.5);
  o = vec4(mix(u_col * (0.56 + 0.76 * d) * top * (0.88 + 0.24 * v_n) * 1.1, NIEBLA, v_f), 1.0);
}`

const SHADOW_VERTEX = `#version 300 es
in vec2 a_q; in vec4 a_i0; in float a_base;
uniform mat4 u_matrix; uniform vec3 u_sun;
out vec2 v_q;
void main() {
  v_q = a_q;
  vec2 c = a_i0.xy - u_sun.xy / u_sun.z * a_i0.z * 0.6;
  vec2 d = normalize(-u_sun.xy);
  vec2 q = vec2(a_q.x * a_i0.w * 1.6, a_q.y * a_i0.w * 1.1);
  vec2 w = c + d * q.x + vec2(-d.y, d.x) * q.y;
  // Una planta de azotea no proyecta sombra en el suelo.
  gl_Position = a_base > 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : u_matrix * vec4(w, 0.06, 1.0);
}`

const SHADOW_FRAGMENT = `#version 300 es
precision mediump float; in vec2 v_q; out vec4 o;
void main() { float d = dot(v_q, v_q); if (d > 1.0) discard; o = vec4(0.14, 0.09, 0.18, 0.34 * smoothstep(1.0, 0.35, d)); }`

interface InstancedMesh {
  vao: WebGLVertexArrayObject
  count: number
}

const rgb = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]

export function createTreesLayer(id: string, url: string, hooks: LayerHooks): CustomLayerInterface {
  let mapRef: MapLibreMap | null = null
  let header: TreesHeader | null = null
  let instances: WebGLBuffer | null = null
  let crownProgram: WebGLProgram | null = null
  let pointProgram: WebGLProgram | null = null
  let shadowProgram: WebGLProgram | null = null
  let pointVao: WebGLVertexArrayObject | null = null
  let shadowVao: WebGLVertexArrayObject | null = null
  const mallas = new Map<string, InstancedMesh>()
  let maxPointSize = 64
  const buffers: WebGLBuffer[] = []
  let failed = false

  const fail = (error: unknown): void => {
    if (failed) return
    failed = true
    hooks.onFail(error)
  }

  /** Enlaza un atributo por planta al búfer de instancias. */
  function instancia(
    g: WebGL2RenderingContext,
    program: WebGLProgram,
    name: string,
    size: number,
    offsetBytes: number,
    divisor: number,
  ): void {
    const loc = g.getAttribLocation(program, name)
    if (loc < 0) return
    g.enableVertexAttribArray(loc)
    g.vertexAttribPointer(loc, size, g.FLOAT, false, STRIDE, offsetBytes)
    g.vertexAttribDivisor(loc, divisor)
  }

  /** La malla de una especie a un nivel de detalle: se genera la primera vez que hace falta. */
  function malla(g: WebGL2RenderingContext, especie: Especie, nivel: 0 | 1 | 2): InstancedMesh {
    const clave = `${especie}:${nivel}`
    let m = mallas.get(clave)
    if (m || !crownProgram) return m as InstancedMesh
    const datos = mallaDePlanta(FLORA[especie], nivel)
    const vao = g.createVertexArray()
    g.bindVertexArray(vao)
    const vertices = g.createBuffer()
    buffers.push(vertices)
    g.bindBuffer(g.ARRAY_BUFFER, vertices)
    g.bufferData(g.ARRAY_BUFFER, datos, g.STATIC_DRAW)
    ;['a_p', 'a_n', 'a_c'].forEach((name, i) => {
      const loc = g.getAttribLocation(crownProgram as WebGLProgram, name)
      if (loc < 0) return
      g.enableVertexAttribArray(loc)
      g.vertexAttribPointer(loc, 3, g.FLOAT, false, FLOATS_DE_PLANTA * 4, i * 12)
    })
    g.bindBuffer(g.ARRAY_BUFFER, instances)
    instancia(g, crownProgram, 'a_i0', 4, 0, 1)
    instancia(g, crownProgram, 'a_azar', 1, 16, 1)
    instancia(g, crownProgram, 'a_base', 1, 20, 1)
    g.bindVertexArray(null)
    m = { vao, count: datos.length / FLOATS_DE_PLANTA }
    mallas.set(clave, m)
    return m
  }

  return {
    id,
    type: 'custom',
    renderingMode: '3d',
    async onAdd(map: MapLibreMap, context) {
      try {
        mapRef = map
        const g = context as WebGL2RenderingContext
        crownProgram = compileProgram(g, CROWN_VERTEX, FRAGMENT)
        pointProgram = compileProgram(g, POINT_VERTEX, POINT_FRAGMENT)
        shadowProgram = compileProgram(g, SHADOW_VERTEX, SHADOW_FRAGMENT)
        maxPointSize = g.getParameter(g.ALIASED_POINT_SIZE_RANGE)[1]
        const { buffer, header: h, offset } = await fetchBin<TreesHeader>(url)
        header = h
        const data = new Float32Array(buffer, offset, h.instancias * 6)
        for (const grupo of h.grupos) grupo.celdas = conCaja(grupo.celdas, data, 6)
        instances = g.createBuffer()
        buffers.push(instances)
        g.bindBuffer(g.ARRAY_BUFFER, instances)
        g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW)

        shadowVao = g.createVertexArray()
        g.bindVertexArray(shadowVao)
        const quad = g.createBuffer()
        buffers.push(quad)
        g.bindBuffer(g.ARRAY_BUFFER, quad)
        g.bufferData(
          g.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
          g.STATIC_DRAW,
        )
        const q = g.getAttribLocation(shadowProgram, 'a_q')
        g.enableVertexAttribArray(q)
        g.vertexAttribPointer(q, 2, g.FLOAT, false, 0, 0)
        g.bindBuffer(g.ARRAY_BUFFER, instances)
        instancia(g, shadowProgram, 'a_i0', 4, 0, 1)
        instancia(g, shadowProgram, 'a_base', 1, 20, 1)
        g.bindVertexArray(null)

        pointVao = g.createVertexArray()
        g.bindVertexArray(pointVao)
        g.bindBuffer(g.ARRAY_BUFFER, instances)
        instancia(g, pointProgram, 'a_i0', 4, 0, 0)
        instancia(g, pointProgram, 'a_azar', 1, 16, 0)
        instancia(g, pointProgram, 'a_base', 1, 20, 0)
        g.bindVertexArray(null)
        map.triggerRepaint()
        hooks.onReady()
      } catch (error) {
        fail(error)
      }
    },
    render(g, args) {
      if (failed || !header || !mapRef || !instances) return
      try {
        draw(g as WebGL2RenderingContext, args as unknown as RenderArgs, header, mapRef)
      } catch (error) {
        fail(error)
      }
    },
    onRemove(_map, context) {
      for (const b of buffers) context.deleteBuffer(b)
      mallas.clear()
    },
  }

  function draw(
    g: WebGL2RenderingContext,
    args: RenderArgs,
    h: TreesHeader,
    map: MapLibreMap,
  ): void {
    if (!pointProgram || !shadowProgram || !crownProgram) return
    if (!pointVao || !shadowVao) return
    const matrix = matrixFor(args, h)
    const sun = new Float32Array(SUN)
    const zoom = map.getZoom()
    g.enable(g.DEPTH_TEST)
    g.depthFunc(g.LEQUAL)
    g.depthMask(true)
    g.disable(g.CULL_FACE)
    const camera = cameraPosition(map, h)

    const points = (filter: ((cell: Cell) => boolean) | null): void => {
      if (!pointProgram) return
      g.useProgram(pointProgram)
      g.uniformMatrix4fv(g.getUniformLocation(pointProgram, 'u_matrix'), false, matrix)
      setFog(g, pointProgram, camera, hooks.quality.level)
      g.uniform2f(
        g.getUniformLocation(pointProgram, 'u_vp'),
        g.drawingBufferWidth,
        g.drawingBufferHeight,
      )
      g.uniform1f(g.getUniformLocation(pointProgram, 'u_max'), maxPointSize)
      g.bindVertexArray(pointVao)
      const color = g.getUniformLocation(pointProgram, 'u_col')
      const centro = g.getUniformLocation(pointProgram, 'u_centro')
      for (const grupo of h.grupos) {
        const planta = FLORA[grupo.especie]
        g.uniform3fv(color, rgb(planta.color))
        g.uniform1f(centro, planta.altura[1] <= 2.5 ? 0.5 : 0.72)
        for (const r of visibleRanges(matrix, grupo.celdas, h.celda, 20, COPA_MAXIMA_M, filter)) {
          g.drawArrays(g.POINTS, r.from, r.to - r.from)
        }
      }
      g.bindVertexArray(null)
    }
    if (zoom < POINTS_BELOW_ZOOM || hooks.quality.level <= 1) {
      points(null)
      return
    }

    // Solo las celdas a menos de MESH_DISTANCE_M de la cámara llevan malla y sombra; el resto, puntos.
    const half = h.celda / 2
    const reach2 = MESH_DISTANCE_M * MESH_DISTANCE_M
    const near = (c: Cell): boolean => {
      const dx = Math.max(Math.abs((c.i + 0.5) * h.celda - camera[0]) - half, 0)
      const dy = Math.max(Math.abs((c.j + 0.5) * h.celda - camera[1]) - half, 0)
      return dx * dx + dy * dy + camera[2] * camera[2] <= reach2
    }
    points((c) => !near(c))

    if (hooks.quality.level >= 2 && zoom >= SHADOW_MIN_ZOOM) {
      g.useProgram(shadowProgram)
      g.uniformMatrix4fv(g.getUniformLocation(shadowProgram, 'u_matrix'), false, matrix)
      g.uniform3fv(g.getUniformLocation(shadowProgram, 'u_sun'), sun)
      g.depthMask(false)
      g.enable(g.BLEND)
      g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE)
      g.bindVertexArray(shadowVao)
      g.bindBuffer(g.ARRAY_BUFFER, instances)
      const a0 = g.getAttribLocation(shadowProgram, 'a_i0')
      const suelo = g.getAttribLocation(shadowProgram, 'a_base')
      for (const grupo of h.grupos) {
        for (const r of visibleRanges(matrix, grupo.celdas, h.celda, 20, 30, near)) {
          g.vertexAttribPointer(a0, 4, g.FLOAT, false, STRIDE, r.from * STRIDE)
          g.vertexAttribPointer(suelo, 1, g.FLOAT, false, STRIDE, r.from * STRIDE + 20)
          g.drawArraysInstanced(g.TRIANGLES, 0, 6, r.to - r.from)
        }
      }
      g.bindVertexArray(null)
      g.disable(g.BLEND)
      g.depthMask(true)
    }

    const nivel =
      zoom >= CLUMPS_FROM_ZOOM && hooks.quality.level >= 3 ? 2 : zoom >= SMOOTH_FROM_ZOOM ? 1 : 0
    g.useProgram(crownProgram)
    g.uniformMatrix4fv(g.getUniformLocation(crownProgram, 'u_matrix'), false, matrix)
    g.uniform3fv(g.getUniformLocation(crownProgram, 'u_sun'), sun)
    const posicion = g.getAttribLocation(crownProgram, 'a_i0')
    const azar = g.getAttribLocation(crownProgram, 'a_azar')
    const base = g.getAttribLocation(crownProgram, 'a_base')
    for (const grupo of h.grupos) {
      const ranges = visibleRanges(matrix, grupo.celdas, h.celda, 20, COPA_MAXIMA_M, near)
      if (!ranges.length) continue
      const m = malla(g, grupo.especie, nivel)
      g.bindVertexArray(m.vao)
      g.bindBuffer(g.ARRAY_BUFFER, instances)
      for (const r of ranges) {
        g.vertexAttribPointer(posicion, 4, g.FLOAT, false, STRIDE, r.from * STRIDE)
        g.vertexAttribPointer(azar, 1, g.FLOAT, false, STRIDE, r.from * STRIDE + 16)
        g.vertexAttribPointer(base, 1, g.FLOAT, false, STRIDE, r.from * STRIDE + 20)
        g.drawArraysInstanced(g.TRIANGLES, 0, m.count, r.to - r.from)
      }
      g.bindVertexArray(null)
    }
  }
}
