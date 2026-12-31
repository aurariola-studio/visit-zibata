import { describe, expect, it } from 'vitest'
import {
  ANCHO_DE_MODELO,
  crearModelos,
  FLOATS_POR_VERTICE,
  FONDO_DE_CAJONES,
  Material,
  PISO,
} from './casasModelos.ts'

const modelos = crearModelos()

describe('modelos de casa', () => {
  it('declaran el mismo ancho que usa el generador de datos', () => {
    expect(modelos.map((m) => m.ancho)).toEqual([...ANCHO_DE_MODELO])
  })

  it.each(modelos.map((m, i) => [i, m] as const))('el modelo %i es una malla sana', (i, m) => {
    // Los modelos 0 a 2 son casas de Dos Aguas; el 3 y el 4 son las alas de Altana y el 5 su edificio de amenidades; del 6 al 9 son las casas de Los Robles y el 10 su casa club; el 11 es el módulo de Sabbia, de cuatro niveles, y el 12 su zona de fogatero, a ras de suelo; el 13 y el 14 son las casas de Zuri, de dos plantas, y el 15 su edificio de amenidades; el 16 es la bahía de Xentric Anáhuac, de cinco niveles, el 17 su pabellón y el 18 su caseta de acceso; del 19 al 23 son los portales de entrada de Los Robles, Altana, Sabbia, Dosaguas y Zuri; el 24 es el pabellón de Paseo Zibatá, el 25 la bahía de sus edificios y el 26 su OXXO, de un piso; el 27 es el bloque de Anytime Fitness de Xentric Zibatá, el 28 su módulo de suites, de cinco niveles, y el 29 su torre; el 31 es H-E-B, con su pilón de 13,5 m; del 32 al 35 son las bahías de Plaza Zielo (la de cristal, las dos con caja de piedra, más alta, y las losas sobre el pasillo), el 36 su letrero de casi 11 m y el 37 su almacén de un piso; el 38 es una sucursal bancaria con su tótem.
    const ala = i === 3 || i === 4
    const torre = i === 11
    const bahia = i === 16
    // El almacén de Zielo mide lo de un local de un piso.
    const oxxo = i === 26 || i === 37
    // Centro Zibatá: su bahía y su esquina, de dos niveles.
    const paseo = i === 24 || i === 25 || i === 30 || i === 39 || i === 40 || i === 42
    const nwl = i === 41
    // Plaza Condesa: locales y tres pisos de departamentos.
    const condesa = i === 43 || i === 44
    // PickSpot: la entrada con sus postes de luz y los dos foodtrucks, de un piso.
    const pickspot = i >= 45 && i <= 47
    // Walmart Express, el ala y la torre de Plaza Loop y el OXXO Biznaga.
    const lugares = i >= 48 && i <= 55
    // MOL Pitahaya: bahías de dos niveles comerciales con cinco de departamentos, y su extremo de basalto.
    const mol = i >= 56 && i <= 60
    // Intercepta (entrada, poste de luz y club) y la planta de tratamiento (tanque, clarificador y caseta).
    const intercepta = i >= 61 && i <= 67
    // Carvani: dos torres revestidas y dos estructuras de acero, de seis y siete pisos.
    const carvani = i >= 68 && i <= 71
    // La entrada de emergencias de Carvani, de un piso.
    const emergencias = i === 72
    // Contenedor y grúa torre de la obra de Carvani.
    const contenedor = i === 73
    const grua = i === 74
    // Esqueleto de dos pisos de Xënica, con vigas rojo vino.
    const xenica = i === 75
    // Salón y casa club de la entrada del campo de golf, de uno y dos niveles con tejado.
    const golf = i >= 76 && i <= 78
    // Condesa II: el módulo de cuatro pisos de departamentos y su caseta.
    const condesa2 = i === 83
    const casetaCondesa2 = i === 84
    const capilla = i === 89
    // Edificio A de la Anáhuac: 85 m de largo, con sus ventanas, arcadas y paneles solares.
    const anahuacA = i === 90
    // Edificio B: 53 m, con sus ventanas, la entrada y los paneles.
    const anahuacB = i === 91
    // Edificio C: 84 m, cuatro niveles al frente y cinco al fondo.
    const anahuacC = i === 92
    // Edificio IDEA: en U, cuatro niveles, con su patio sobre el primero y el volado.
    const anahuacIDEA = i === 93
    // Centro de Liderazgo: octágono de cuatro niveles con franjas, terrazas y escalinata.
    const liderazgo = i === 94
    // Edificio ABI: torre de cinco pisos con el quinto volado, nave baja y escalinata.
    const abi = i === 95
    // Estacionamiento techado: planta baja abierta y piel de paneles.
    const estacionamiento = i === 96
    // Polideportivo: gradas, cajas de vidrio, nave del gimnasio y costado volado.
    const poli = i === 97
    // Baños de las canchas: un piso.
    const banos = i === 98
    // Discovery Center, con su torre de piedra de 22 m, y el pabellón de oficinas de un piso.
    const discovery = i === 102
    const oficina = i === 103
    // El contenedor de dos pisos con terraza y la oficina de Querétaro Moderno, de dos plantas.
    const doble = i === 105 || i === 106
    // El cobertizo del vivero de Cactario: techo de lámina a 3,6 m.
    const vivero = i === 104
    const suites = i === 28
    const torre2 = i === 29
    const heb = i === 31
    const zielo = i === 33 || i === 34 || i === 36
    const caseta = i >= 18 && i < 24
    const fogatero = i === 12
    const amenidades = i === 5 || i === 15
    expect(m.datos.length % (FLOATS_POR_VERTICE * 3)).toBe(0)
    expect(m.datos.length / FLOATS_POR_VERTICE).toBeLessThan(
      // El muro de escalada lleva sus presas y su plataforma.
      i === 100 ||
        carvani ||
        emergencias ||
        contenedor ||
        grua ||
        xenica ||
        anahuacA ||
        anahuacB ||
        anahuacC ||
        anahuacIDEA ||
        liderazgo ||
        abi ||
        estacionamiento ||
        poli ||
        banos ||
        discovery ||
        oficina ||
        doble
        ? 9000
        : ala || torre || bahia
          ? 1800
          : i >= 6
            ? 1500
            : 1200,
    )
    let xmin = Number.POSITIVE_INFINITY
    let xmax = Number.NEGATIVE_INFINITY
    let zmax = 0
    for (let i = 0; i < m.datos.length; i += FLOATS_POR_VERTICE) {
      const d = m.datos.subarray(i, i + FLOATS_POR_VERTICE)
      expect(d.every(Number.isFinite)).toBe(true)
      expect(Math.hypot(d[3] as number, d[4] as number, d[5] as number)).toBeCloseTo(1, 4)
      expect(d[9]).toBeGreaterThanOrEqual(0)
      expect(d[9]).toBeLessThanOrEqual(Material.azotea)
      expect(d[18]).toBeLessThanOrEqual(7)
      xmin = Math.min(xmin, d[0] as number)
      xmax = Math.max(xmax, d[0] as number)
      zmax = Math.max(zmax, d[2] as number)
    }
    // El jardín y los salientes pueden pasar un poco del módulo; no más de un metro a cada lado.
    expect(xmin).toBeGreaterThanOrEqual(discovery ? -3 : -1)
    // La torre de Discovery sale 2,3 m del extremo.
    expect(xmax).toBeLessThanOrEqual(m.ancho + (discovery ? 4.5 : 1))
    // Casas de una planta alta con torre o pérgola de hasta unos 8 m, y alas de tres niveles de unos 10 m.
    // Sanitarios (con su chimenea) y domo de escalada del Parque Jamadí.
    expect(zmax).toBeGreaterThan(
      discovery
        ? 2 * PISO + 2
        : doble
          ? 2 * PISO
          : oficina || vivero
            ? 3
            : i === 99
              ? 5
              : i === 100
                ? 3
                : i === 101
                  ? 2.5
                  : banos
                    ? 3
                    : casetaCondesa2
                      ? 7
                      : mol
                        ? 5.5
                        : golf
                          ? 4.5
                          : xenica
                            ? 2 * PISO - 1
                            : grua
                              ? 40
                              : contenedor
                                ? 2.3
                                : emergencias
                                  ? 2.5
                                  : carvani
                                    ? 6 * PISO - 1
                                    : intercepta
                                      ? 2.5
                                      : lugares
                                        ? 4.5
                                        : pickspot
                                          ? 2.5
                                          : condesa || condesa2
                                            ? 4 * PISO
                                            : heb
                                              ? 13
                                              : suites
                                                ? 5 * PISO
                                                : torre2
                                                  ? 10
                                                  : bahia
                                                    ? 5 * PISO
                                                    : paseo
                                                      ? 2 * PISO
                                                      : oxxo
                                                        ? 3.5
                                                        : caseta
                                                          ? 5
                                                          : torre
                                                            ? 12
                                                            : fogatero
                                                              ? 0.3
                                                              : ala
                                                                ? 9
                                                                : amenidades
                                                                  ? 3.5
                                                                  : 6,
    )
    expect(zmax).toBeLessThan(
      discovery
        ? 23
        : oficina
          ? 4
          : doble
            ? 7.5
            : i >= 99
              ? 6
              : capilla
                ? 15
                : anahuacC
                  ? 16.5
                  : anahuacIDEA
                    ? 14
                    : liderazgo
                      ? 15
                      : abi
                        ? 17
                        : estacionamiento
                          ? 16
                          : poli
                            ? 20
                            : banos
                              ? 4
                              : anahuacA
                                ? 11
                                : condesa2
                                  ? 14
                                  : casetaCondesa2
                                    ? 9
                                    : mol
                                      ? 23
                                      : xenica
                                        ? 4 * PISO
                                        : grua
                                          ? 48
                                          : contenedor
                                            ? 3.5
                                            : emergencias
                                              ? 6
                                              : carvani
                                                ? 9 * PISO
                                                : intercepta
                                                  ? 10
                                                  : lugares
                                                    ? 15
                                                    : pickspot
                                                      ? 8
                                                      : nwl || condesa
                                                        ? 15
                                                        : zielo
                                                          ? 11
                                                          : heb
                                                            ? 14
                                                            : suites
                                                              ? 21
                                                              : torre2
                                                                ? 15
                                                                : bahia
                                                                  ? 20
                                                                  : paseo
                                                                    ? 11
                                                                    : oxxo
                                                                      ? 5
                                                                      : caseta
                                                                        ? 8
                                                                        : torre
                                                                          ? 19
                                                                          : fogatero
                                                                            ? 1
                                                                            : ala
                                                                              ? 14
                                                                              : amenidades
                                                                                ? 5.5
                                                                                : 10,
    )
  })

  // El shader toma por cajón todo vértice con y <= -50 y lo corre hasta la calle: solo el módulo de Sabbia los usa.
  it('solo los cajones de Sabbia caen en la marca del shader', () => {
    modelos.forEach((m, i) => {
      for (let k = 1; k < m.datos.length; k += FLOATS_POR_VERTICE) {
        const y = m.datos[k] as number
        if (y > -50) continue
        expect(i).toBe(11)
        expect(y).toBeLessThanOrEqual(-99.9)
        expect(y).toBeGreaterThanOrEqual(-100 - FONDO_DE_CAJONES - 0.1)
      }
    })
  })

  it('las azoteas llevan los límites del plano para la sombra del parapeto', () => {
    for (const m of modelos) {
      for (let i = 0; i < m.datos.length; i += FLOATS_POR_VERTICE) {
        if (m.datos[i + 9] !== Material.azotea) continue
        expect((m.datos[i + 16] as number) > (m.datos[i + 14] as number)).toBe(true)
        expect((m.datos[i + 17] as number) > (m.datos[i + 15] as number)).toBe(true)
      }
    }
  })

  it('el volumen esencial va primero y deja fuera jardín, ventanas y adornos', () => {
    for (const m of modelos) {
      expect(m.esenciales).toBeGreaterThan(0)
      expect(m.esenciales).toBeLessThan(m.datos.length / FLOATS_POR_VERTICE)
      expect(m.esenciales % 3).toBe(0)
      const prohibidos: number[] = [
        Material.pasto,
        Material.adoquin,
        Material.vidrio,
        Material.pergola,
        Material.persiana,
        Material.barandal,
      ]
      for (let i = 0; i < m.esenciales * FLOATS_POR_VERTICE; i += FLOATS_POR_VERTICE) {
        expect(prohibidos).not.toContain(m.datos[i + 9])
        // Ninguna cara plana pegada al suelo: eso es césped o adoquín.
        expect(m.datos[i + 5] === 1 && (m.datos[i + 2] as number) < 0.2).toBe(false)
      }
    }
  })

  // Un piso mide lo mismo en todos los edificios: el techo de cada cuerpo cae en un múltiplo de PISO.
  it.each([
    [3, 3],
    [4, 3],
    [11, 4],
    [16, 5],
    [17, 2],
    [24, 2],
    [25, 2],
    [27, 2],
    [28, 5],
    [6, 2],
    [13, 2],
    [68, 6],
    [69, 7],
    [70, 6],
    [71, 6],
    [72, 1],
    [75, 2],
    [90, 2],
    [91, 2],
    [92, 4],
    [92, 5],
    [93, 1],
    [93, 4],
    [94, 1],
    [94, 4],
    [95, 2],
    [95, 5],
    [96, 4],
    [97, 4],
    [97, 6],
    [98, 1],
  ] as const)('el modelo %i tiene un techo a %i pisos', (i, pisos) => {
    const m = modelos[i] as (typeof modelos)[number]
    let hay = false
    for (let k = 2; k < m.datos.length; k += FLOATS_POR_VERTICE)
      if (Math.abs((m.datos[k] as number) - pisos * PISO) < 0.01) hay = true
    expect(hay).toBe(true)
  })
})

describe('caras encimadas', () => {
  it('dos caras que miran igual, en el mismo plano y de distinto color, no comparten nivel', () => {
    for (const { datos } of crearModelos()) {
      const porPlano = new Map<string, { a: number[]; tinta: string; nivel: number }[]>()
      for (let i = 0; i < datos.length; i += 6 * FLOATS_POR_VERTICE) {
        const n = [3, 4, 5].map((k) => datos[i + k] as number)
        const eje = n.findIndex((c) => Math.abs(c) > 0.999)
        if (eje < 0) continue
        const a = [0, 1, 2]
          .filter((e) => e !== eje)
          .flatMap((e) => {
            const v = [0, 1, 2, 3, 4, 5].map((j) => datos[i + j * FLOATS_POR_VERTICE + e] as number)
            return [Math.min(...v), Math.max(...v)]
          })
        const plano = `${eje},${Math.sign(n[eje] as number)},${(datos[i + eje] as number).toFixed(2)}`
        const grupo = porPlano.get(plano) ?? []
        grupo.push({
          a,
          tinta: [6, 7, 8, 9].map((k) => datos[i + k]).join(),
          nivel: datos[i + 18] as number,
        })
        porPlano.set(plano, grupo)
      }
      for (const [plano, grupo] of porPlano)
        grupo.forEach((p, i) => {
          for (const q of grupo.slice(i + 1)) {
            const ancho =
              Math.min(p.a[1] as number, q.a[1] as number) -
              Math.max(p.a[0] as number, q.a[0] as number)
            const alto =
              Math.min(p.a[3] as number, q.a[3] as number) -
              Math.max(p.a[2] as number, q.a[2] as number)
            if (ancho < 0.05 || alto < 0.05 || p.tinta === q.tinta || p.nivel === 7) continue
            expect(p.nivel, plano).not.toBe(q.nivel)
          }
        })
    }
  })
})
