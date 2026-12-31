/**
 * npm run perf:budget (después de npm run build)
 *
 * Presupuesto de rendimiento: falla si el build supera los límites de peso (gzip) acordados. Lo ejecuta la
 * CI para que una dependencia nueva o un dato inflado no degraden la carga sin que nadie lo note.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { ROOT } from '../data/lib/dataset.ts'

const DIST = `${ROOT}dist/`
const KB = 1024

/**
 * Límites en KB gzip (salvo teselas, ya comprimidas). Margen de ~10 % sobre la medición de v1.0.0.
 *
 * `initialJs` subió de 120 a 122 en la v4.2.0 por el botón de compartir de la ficha, y el comentario de
 * entonces dejaba escrito qué hacer cuando el paquete volviera a crecer: partir el catálogo de i18n
 * por idioma, no subir el número. En la v4.7.1 pasó justo eso (el aviso de privacidad del conteo de
 * visitas desbordó el límite por 0,1 KB) y se hizo: cada visita baja un idioma y el paquete quedó en
 * 119,3 KB. El límite se mantiene en 122 porque ahora sí hay margen, no porque sobre.
 *
 * Si vuelve a apretar, lo siguiente ya no es esta partición. Hay que medir antes: el reparto de
 * fragmentos es sensible (ver la nota sobre `await` de nivel superior en el registro de cambios), así
 * que conviene comprobar el desglose real de `dist/index.html` en vez de suponer dónde está el peso.
 *
 * Medición de la v4.6.0, para quien se tope con el techo: 121,7 de 122, es decir 0,3 KB de margen.
 * Son dos archivos, y el desglose dice dónde está la grasa:
 *
 *     110,9 KB  index-*.js   React 19 y la aplicación
 *      10,8 KB  i18n-*.js    los dos catálogos de idioma, de los que cada visita usa uno
 *
 * O sea que la partición de arriba sigue siendo la jugada, y ahora está medida. Su costo también:
 * `setLocale()` se llama de forma síncrona desde el efecto de layout de `useUrlSync` y desde el
 * botón de idioma, así que cargar el catálogo bajo demanda vuelve asíncrono el cambio de idioma y
 * toca la sincronización de URL. No es un cambio de una tarde, pero tampoco una reescritura.
 *
 * El número no se sube porque el paquete no ha crecido: la v4.6.0 añadió 232 páginas, un árbol de
 * rutas por idioma y las imágenes de vista previa sin mover `initialJs` ni un byte, porque todo eso
 * ocurre al compilar. El margen apretado es un problema del próximo cambio que toque el paquete
 * inicial, y entonces toca partir, no renumerar.
 *
 * De 122 a 126 en la rama del tutorial (v4.27). El tutorial pasó a montar las piezas reales de la
 * guía, y eso hace que `placeIcon`, `useVisits` y `createLucideIcon` compartan fragmento entre la
 * entrada y el tutorial diferido: 2,2 KB que son solo del troceado, porque el contenido ya estaba
 * dentro del paquete. El resto, 1,5 KB, es copia nueva: los cinco pasos y los nombres completos de
 * categoría ("Comida Italiana") en los metadatos. El código del tutorial **no** entra en el paquete
 * inicial: vive en su fragmento diferido. Medido antes de subir, 125,0 de 126.
 *
 * La partición por función sigue pendiente y es la jugada cuando esto vuelva a apretar: sacar del
 * catálogo las cadenas que solo necesita el tutorial (se cargan al abrirlo) y las que solo usa el
 * build. El costo es el mismo de la partición por idioma: el cambio de idioma y el arranque del
 * tutorial pasan a ser asíncronos.
 *
 * De 126 a 128 (2026-11-09, decisión del propietario), con el paquete medido en 125,9. Se midió antes de
 * subir, y lo que dijo la medición:
 *
 *     ~64 KB  react-dom          el marco
 *     ~24 KB  la aplicación      (filtros, paneles, tarjetas)
 *      ~8 KB  fuse.js            el buscador: `SearchIndex.search()` es síncrono y se usa en el primer pintado
 *                                y con `?q=`; diferirlo cambia esa interfaz y deja la guía sin resultados un instante
 *     ~12 KB  catálogo del idioma activo
 *     ~11 KB  iconos de categorías
 *    ~1,3 KB  runtimeValidation  capa de seguridad (enlaces, teléfonos, rutas de fotos): no se quita
 *
 * No hay código muerto: el empaquetador ya elimina lo no usado. El salto de 125,7 a 125,9 no fue código nuevo: llegó
 * al abrir el mapa del contorno en el panel (un módulo pasó a un fragmento compartido por la guía y el panel), el
 * mismo caso de "solo del troceado" de la subida anterior. Con un margen de 0,1 KB, un cambio del troceado que no
 * añade ni una línea basta para tumbar el CI. Con Brotli, que es lo que sirve Cloudflare, el paquete inicial
 * pesa 109 a 120 KB, y 2 KB más son unos 10 ms en 4G lento. Lo que siga apretando ya no se arregla subiendo el
 * número: hay que escoger entre diferir `fuse.js` y partir el catálogo por función, y las dos cambian cómo se
 * comporta la guía.
 *
 * `tiles` es el juego de teselas entero, que el navegador NO descarga: pide solo las que entran en
 * pantalla. Por eso el límite que de verdad afecta a la fluidez es `largestTile` (la tesela más pesada),
 * y el del conjunto cuida el peso del despliegue. Se miden **comprimidas**, que es como viajan: en
 * disco pesan el doble porque se escriben en crudo y las comprime el CDN (ver scripts/build/map-tiles.ts).
 * Hasta la v4.7.0 esto medía `dist/map/zibata.pmtiles`, un archivo único que se leía por rangos; el
 * límite se mantiene en 2100 KB porque el peso por la red no cambió al soltar las teselas.
 *
 * `dataJs` subió de 20 a 30 KB cuando el propietario verificó los
 * 103 locales y el dataset ganó horarios, descripciones y ubicaciones propias (v1.5.0), y de 30 a 34
 * al hacerse bilingüe la guía (v3.0.0): las etiquetas y las descripciones viajan en los dos idiomas.
 * De 34 a 40 con 103 locales: la medición estaba en 33,1 y cada local nuevo suma unos 0,3 KB, así
 * que el margen se acababa con uno o dos más. 40 deja sitio para unos veinte locales con el dato tal
 * como es hoy. Si vuelve a apretar, ahora sí toca partir el paquete por idioma, que no se hace porque
 * obligaría a recargar los datos al cambiar de idioma en caliente, y medir antes de subir otra vez.
 *
 * De 40 a 46 (2026-11-16): con 124 locales, 21 de ellos de Fitness con descripción en los dos idiomas,
 * la medición fue 40,1 KB, y los quince de Salud que esperan en otra rama suman unos 4,5 KB más. Es un
 * parche, no una solución: el techo vuelve a apretar con cada sector y lo que toca es partir el paquete
 * de datos (por sector o por idioma) en vez de subir otra vez.
 *
 * De 46 a 50 (2026-11-18): siete locales de Comida más el giro Té y Matcha dejaron la medición en 46,6 KB.
 * Otro parche, decidido por el propietario. El arreglo de fondo sigue pendiente: `verification.sources` viaja
 * al navegador y solo lo usa el panel (unos 4,3 KB comprimidos de los 36 del paquete de locales).
 *
 * `initialJs`: de 128 a 130 (2026-11-12, decisión del propietario). El filtro por sector, los iconos de
 * Salud y la cápsula fija dejaron el paquete en 128,1; se midió antes de subir y ya se había movido al
 * build el texto de las páginas de sector (de 128,2 a 128,1). Se sube en vez de recortar para no mezclar
 * una refactorización con la entrega del sector Salud.
 *
 * 2026-11-17: con Salud, Fitness, las píldoras de zona por sector y los iconos nuevos de Comida el paquete
 * llegó a 130,6 KB. En vez de subir el tope, los iconos de Dermatología, Dentista y Ortodoncia pasaron al
 * fragmento diferido de `iconos-deporte.tsx` (129,9). El propietario decidió no tocar el tope por ahora.
 *
 * Más tarde ese día, con los iconos de librerías para 16 categorías y giros el paquete subió a 131,3. El propietario
 * decidió el criterio: los iconos de sectores y categorías, que salen en la primera pantalla, se quedan en el paquete, y
 * todos los de subcategorías (giros) van al fragmento diferido `iconos-diferidos.tsx`, sea cual sea su sector (127,3).
 * `CategoryIcon` pide ese fragmento en cuanto hay un respiro tras el primer pintado para que las tarjetas no salgan en
 * blanco, y una prueba comprueba el reparto contra `categories.json`.
 *
 * 2026-11-19: hecho lo que estaba pendiente para recuperar margen. El catálogo de textos se partió en grupos
 * (`src/i18n/grupos`, ver docs/PLAN-PARTIR-CATALOGO.md): `about` y `onboarding` viajan con el diálogo que los
 * muestra y `seo-build` solo lo lee el build. El paquete bajó de 128,0 a 125,1 KB (menos de los 4 KB estimados).
 * El propietario decidió dejar el tope en 130, no bajarlo. Los esqueletos de las ventanas (+0,5 KB) salen de ahí.
 *
 * Sector Fitness y Deporte (2026-11-12): sus once iconos nuevos (Tabler, Hugeicons, Material
 * Design Icons y Material Symbols) sumaban 3,4 KB y dejaban el paquete en 131,5, por encima del límite. Ningún giro del sector
 * tiene locales todavía, así que se sacaron a su propio fragmento (`iconos-deporte-*.js`, 3,2 KB), que
 * `CategoryIcon` pide la primera vez que pinta uno y mientras tanto reserva la caja del icono. El
 * paquete queda en 129,4, con el de Lucide de este sector también diferido. `proteina`, de Comida y con locales hoy, se queda dentro para que no parpadee.
 * Cuando el sector tenga locales y su icono salga en el primer pintado, habrá que decidir entre
 * precargar el fragmento y volver a meterlo, y eso se mide con la cuenta de entonces.
 *
 * 2026-11-23 (decisión del propietario: una estructura que no haya que rehacer con cada categoría): TODOS los
 * dibujos de iconos (sectores, categorías y giros) salieron del paquete inicial a un solo fragmento,
 * `registro-de-iconos-*.js`, que `CategoryIcon` pide en cuanto arranca, en paralelo con los datos del catálogo.
 * Esto revierte el criterio del 2026-11-17 (los de la primera pantalla se quedan dentro), que era un parche de
 * presupuesto: ningún icono se puede pintar antes de que llegue el catálogo, que ya es un `import()`, así que
 * tenerlos dentro solo costaba peso. `initialJs` bajó de 129,4 a 119,6 KB y deja de depender de cuántas
 * categorías haya. El peso de los dibujos pasa a `iconosJs`, con su propio tope. Si ese tope aprieta, el
 * siguiente paso es partir el registro por sector (un fragmento por sector, que se pide con el sector activo),
 * no subir el número.
 *
 * 2026-11-23: con Tiendas y Mascotas `iconosJs` llegó a 26,1 de 26 (los cinco iconos de Mascotas, con dos de ellos
 * dibujados con un corte, sumaban algo más de 1 KB). Se hizo el paso que estaba previsto sin subir el número: el sector Mascotas tiene su propio
 * fragmento (`iconos-de-mascotas.tsx`, ver `src/components/icons/fragmentos.ts`), que `CategoryIcon` pide solo
 * cuando pinta uno de sus iconos, y `iconosDeSectorJs` mide todos esos fragmentos juntos (0,9). `iconosJs` se queda en
 * el registro general (24,9) y la huella del sector, que sale en la primera pantalla, se queda dentro.
 */
const BUDGET = {
  initialJs: 130,
  // Los dibujos de todos los iconos (ver la nota de 2026-11-23). Medido: 23,7 KB; unos 0,2 KB por icono nuevo.
  // 26 a 26,2 (2026-12-23, decisión del propietario): los íconos de Comida China y Fresas con Crema; medido en 26,1.
  // 26,2 a 26,4 (2026-12-23): el ícono de Waffles y Hotcakes que eligió es más pesado que el cuadrado que reemplaza;
  // medido en 26,3. Cifra confirmada por el propietario.
  iconosJs: 26.4,
  // Los fragmentos de iconos de un sector, que solo bajan cuando se pinta uno de sus iconos (Mascotas hoy: 0,9 KB).
  // Suman todos los sectores que tengan el suyo; 6 da para tres o cuatro más antes de pensar en otra cosa.
  // 6 a 6,5 (2026-12-23, el propietario pidió subirlo): los cinco íconos de Informes y Ventas, Administración y
  // Trámites, Ambulancias y Viveros pesan más que los dos que reemplazan; medido en 6,4.
  iconosDeSectorJs: 6.5,
  // 11 y no 10: el estilo del contenido escrito que trae cada página (v4.16) dejó la medida en 9,9
  // de 10, y un margen de cien bytes hace que el siguiente cambio honesto rompa la compilación sin
  // que haya pasado nada. El tope sigue existiendo para cazar un crecimiento descuidado, no para
  // discutir decimales. De 11 a 11,5 (2026-11-19): los esqueletos de las ventanas (DialogSkeleton) tienen
  // que estar en el arranque porque son lo que se ve mientras el resto llega, y pesan 0,4 KB. Antes se
  // quitaron tres reglas muertas de Experience.module.css.
  initialCss: 11.5,
  mapJs: 320,
  mapCss: 15,
  // Los datos de arranque: categorías, plazas y el RESUMEN de los locales (ver `src/data/placeFields.ts`). Era
  // 50 con 49,8 medidos y sin margen; partido el paquete por campo quedan unos 23 de 30 (2026-11-20, decisión
  // del propietario). Ojo: esto mide archivos, no cuándo se piden. El catálogo se construye solo con el resumen y
  // el detalle se pide después, en reposo o cuando algo lo necesita (fases 3 y 4 de `docs/PLAN-PARTIR-DATOS.md`),
  // de modo que este tope sí es lo que pesa el arranque de datos. Medido el 2026-11-21 contra la versión de un
  // solo paquete: de 47 a 22 KB de datos antes de poder usar la guía.
  // 30 a 36 (2026-11-25): los sectores Servicios y Entretenimiento y la categoría Fisioterapia suman siete categorías
  // y 22 giros con etiqueta en los dos idiomas (1,6 KB gzip en `categories`, 28,7 a 30,3), y los 31 locales que
  // vienen detrás suman unos 3 KB más al resumen. Es una subida por catálogo nuevo, no por descuido; lo que toca
  // vigilar es que `categories` no siga creciendo en el arranque (ver `docs/PLAN-PARTIR-DATOS.md`).
  // 36 a 37 (2026-12-08): cuatro categorías nuevas (Podología, Medicina Estética, Telefonía, Cosméticos y
  // Accesorios) con sus giros en los dos idiomas y doce locales cargados de golpe; medido en 36,5. Subida por
  // catálogo nuevo, no por descuido.
  // 37 a 37,8 (2026-12-22, decisión del propietario): tres categorías nuevas (Atención y Trámites, Ambulancias y
  // Viveros) con sus giros en los dos idiomas, la clase Comunidad y cinco locales; medido en 37,70. Subida por
  // catálogo nuevo, no por descuido.
  // 37,8 a 38,3 (2026-12-23, decisión del propietario): cuatro locales nuevos (Okame, VIRA Collective, Global
  // Express y La Carreta Culichi) y dos giros en los dos idiomas (Comida China y Fresas con Crema); medido en 38,2.
  // Subida por catálogo nuevo, no por descuido. Retirar `hue` de las 75 categorías lo bajó a 38,0: ese margen es para locales.
  dataJs: 38.3,
  // El DETALLE de los locales (descripción, enlaces, teléfono, ruta a la puerta): lo que solo lee la ficha y el
  // buscador. Hoy unos 28 de 45; cada local suma unos 0,16 KB, así que da para unos cien más antes de tener
  // que partirlo por sector o plaza.
  dataDetailJs: 45,
  // 2450 y no 2100 desde que la arboleda subió de densidad (v4.27): la separación media entre
  // árboles bajó de 19 a 15 metros, de 6 800 a 11 580 árboles, y el juego entero pasó de 2 095 a
  // 2 373 KB. Se sube este tope y **no** el de `largestTile`, que es el que mide lo que el
  // navegador descarga de verdad y que se queda en 113 de 140: el conjunto solo cuida el peso del
  // despliegue. Si alguna vez hay que recortar, el primer sitio son los árboles, no el código.
  //
  // 2600 desde Overture 2026-10-21.0: trae 16 020 edificios en el mapa (antes 14 028) y el juego
  // entero pasó de 2 373 a 2 448 KB, con 2,4 KB de margen. La tesela más pesada casi no cambió
  // (93,7 KB). Son datos nuevos de verdad, no descuido; se deja ~150 KB para la siguiente versión.
  //
  // 2650 (2026-12-10, aprobado por el propietario): los condominios modelados suman calles, suelos y pavimentos.
  // Plaza Luna (2026-12-12, estacionamiento y terreno de la siguiente fase): de 2650 a 2700, aprobado por el propietario.
  // Parque Jamadí (2026-12-14, margen que ya había aprobado el propietario): de 2700 a 2750.
  // Banquetas con luminarias, bancas y botes (2026-12-14, pedido y aprobado por el propietario): de 2750 a 2820.
  // Parque Nandú y las piezas de cancha (2026-12-14, aprobado por el propietario): de 2820 a 2870.
  // La reja de la Anáhuac (2026-12-15, aprobado por el propietario): de 2870 a 2890.
  // La Glorieta Ceiba (2026-12-15, aprobado por el propietario): de 2890 a 2900.
  // Las 13 glorietas genéricas (2026-12-15, aprobado por el propietario): de 2900 a 2910.
  // El campo de golf ajustado a las veredas y el monte entre hoyos (2026-12-15, aprobado por el propietario): de 2910 a 2930.
  tiles: 2930,
  largestTile: 140,
  // Lo que baja quien ve el realismo, comprimido: suelo, contexto, calles de la region, las mallas de
  // edificios y arboles y una tesela de relieve. Hoy ronda 935 KB medidos con gzip (con Brotli en el CDN
  // son unos 100 KB menos); los edificios son casi dos tercios. Sube solo si cambian los datos.
  // Vegetación de las banquetas y camellones (2026-12-14, mismo pedido): de 1000 a 1100, con 1075 medidos.
  realismoDatos: 1100,
  // El código de las capas propias (edificios, árboles, escultura, respaldo): un chunk aparte que solo baja quien ve el realismo.
  // La escultura de la rotonda y sus setos costaron 1,8 KB (12 pasó a 14): son mallas lisas generadas en el navegador.
  // Los encuadres de los dos conjuntos nuevos (Intercepta y la planta) pasaron realismoJs de 14,0 a 14,1 (medido): de 14 a 14,5.
  // La flora estandarizada (catálogo, mallas por especie y altura de suelo): realismoJs medido en 15,5, de 14,5 a 16 (autorizado por el propietario).
  // Esculturas de glorieta, tótems y la bugambilia (2026-12-15): realismoJs medido en 15,98, de 16 a 16,5 (autorizado por el propietario).
  realismoJs: 16.5,
  // Casas modelo de los residenciales con tipologías conocidas (Dos Aguas, Altana, Los Robles y Sabbia; de 6 y 1 KB a 8 y 1,8 al sumar Los Robles y Sabbia): sus propios topes, aparte de los del
  // realismo, porque son un trozo que solo baja quien mira una de esas zonas. El código trae los modelos (se
  // generan en el navegador) y los datos son la posición de cada casa, 8 bytes por casa. Con Zuri (98 casas) subió de 1,8 a 2,4.
  // Con Xentric Anáhuac (65 piezas y dos modelos, la bahía de cinco niveles y el pabellón) subió casasJs de 8 a 8,5 y casasDatos de 2,4 a 2,8.
  // Con los cinco portales de entrada de los condominios (un modelo cada uno) casasJs subió de 8,5 a 9,2.
  // Con Paseo Zibatá (dos modelos, el pabellón y la bahía del edificio de atrás) casasJs subió de 9,2 a 9,8 (medido 9,7) y casasDatos de 2,8 a 3,0 (medido 2,9). En cambio realismoJs bajó de 14,0 a 13,5: el cliente ya no empaqueta conjuntos.json y casas.json enteros, solo sus encuadres (data/geographic/zonas-bbox.json).
  // Con el piso único (`PISO`, las cotas de cada modelo en `fin`) casasJs subió de 9,8 a 10,1 (medido 10,0).
  // Con Xentric Zibatá (tres modelos: Anytime, las suites de cinco niveles y la torre de concreto) casasJs subió de 10,1 a 10,4 (medido 10,3) y casasDatos de 3,0 a 3,3 (medido 3,2).
  // 2026-12-10: el propietario aprobó las subidas anteriores y dio margen para dos o tres condominios más (cada uno
  // ha costado de 0,3 a 0,6 KB de código y de 0,2 a 0,3 de datos). casasJs de 10,4 a 11,5 y casasDatos de 3,3 a 4.
  // Con Centro Zibatá y el Colegio NWL (2026-12-11, el propietario pidió modelarlos al saber que el tope había que subirlo) de 11,5 a 13.
  // PickSpot (2026-12-11) llevó casasJs de 12,3 a 12,9. casasDatos bajó de 3,9 a 3,4 KB al guardar los encuadres de su
  // cabecera con un decimal.
  // Walmart Express, Plaza Loop y el OXXO Biznaga (2026-12-11, el propietario dijo que subiera los topes si no había
  // alternativa): casasJs medido en 13,6, de 13 a 14. casasDatos 3,6.
  // El Asturiano Ceiba y el Colegio Altus (2026-12-11, tres modelos más): casasJs medido en 14,3, de 14 a 15.
  // MOL Pitahaya (2026-12-11, cuatro modelos y las primitivas `prisma` y `tejado` de la cuña triangular): casasJs medido en 15,3, de 15 a 16.
  // Intercepta y la planta de tratamiento (2026-12-11, siete modelos: muro, portón, poste de luz, club, tanque de aireación, clarificador y caseta): casasJs medido en 16,6, de 16 a 17; casasDatos medido en 4,0, de 4 a 4,5.
  // Carvani (2026-12-11, cuatro modelos: dos torres revestidas y dos estructuras de acero con la misma función): casasJs medido en 17,1, de 17 a 18.
  // Entrada del golf (2026-12-12, dos modelos y la primitiva `techoLargo`) y Xënica con bahías de 3,2 m: casasJs medido en 17,9, de 18 a 19; casasDatos medido en 4,5, de 4,5 a 5 (autorizado por el propietario).
  // Distrito Nandú (2026-12-12, cuatro modelos): casasJs medido en 19,3, de 19 a 21; casasDatos medido en 5,0, de 5 a 6 (autorizado por el propietario).
  // La flora de los modelos (cada planta declarada con su especie): casasJs medido en 21,1, de 21 a 21,5 (autorizado por el propietario).
  // Campus Anáhuac (2026-12-13): con el Edificio B va en 21,9; de 21,5 a 28 para los siete edificios que faltan, sin las
  // casas de Condesa (autorizado por el propietario).
  // Con el ABI va en 26,5; de 28 a 30 para el estacionamiento, el polideportivo y los baños (autorizado por el propietario).
  // Sanitarios y domo del Parque Jamadí (2026-12-14, aprobado por el propietario): de 30 a 32.
  casasJs: 32,
  casasDatos: 6,
}

const gz = (file: string) => gzipSync(readFileSync(file)).byteLength / KB
const assets = readdirSync(`${DIST}assets`)
const html = readFileSync(`${DIST}index.html`, 'utf8')
const referenced = (ext: string) =>
  [...html.matchAll(/(?:src|href)="[^"]*assets\/([^"]+)"/g)]
    .map((match) => match[1] as string)
    .filter((name) => name.endsWith(ext))
const sum = (names: string[]) =>
  names.reduce((total, name) => total + gz(`${DIST}assets/${name}`), 0)
const matching = (pattern: RegExp) => assets.filter((name) => pattern.test(name))
/**
 * Los trozos de datos y el tope que los cuenta. Los nombres los fija `chunkFileNames` en `vite.config.ts`: si
 * Rollup los llamara de otra forma, el trozo no entraría en ninguna suma y el tope pasaría sin medirlo.
 */
const DATOS_DE_ARRANQUE = /^(categories|plazas|places-resumen)-.*\.js$/
const DATOS_DE_DETALLE = /^places-detalle-.*\.js$/
/** Todo lo que parece un trozo de datos, venga o no con un nombre que esperemos. */
const PARECE_DATOS = /^(categories|plazas|places|_?virtual_zibata-(places|plazas))[-_].*\.js$/
/** El registro de dibujos de iconos que carga `CategoryIcon` con `import('./registro-de-iconos.tsx')`. */
const ICONOS_CHUNK = /^registro-de-iconos-.*\.js$/
/** Los fragmentos de iconos por sector que carga `CategoryIcon` con `import('./iconos-de-<sector>.tsx')`. */
const ICONOS_DE_SECTOR_CHUNK = /^iconos-de-.*\.js$/
/** El chunk que carga `MapView` con `import('./realismo/install.ts')`. */
const REALISMO_CHUNK = /^install-.*\.js$/
/** El chunk que carga `install.ts` con `import('./casasLayer.ts')` la primera vez que la vista toca una zona con casas. */
const CASAS_CHUNK = /^casasLayer-.*\.js$/

/** Recorre `dist/map/tiles` y mide cada tesela comprimida, que es como la recibe el navegador. */
function medirTeselas(dir: string): { total: number; mayor: number } {
  let total = 0
  let mayor = 0
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const ruta = `${dir}/${entrada.name}`
    if (entrada.isDirectory()) {
      const hijo = medirTeselas(ruta)
      total += hijo.total
      mayor = Math.max(mayor, hijo.mayor)
    } else if (entrada.name.endsWith('.pbf')) {
      const peso = gz(ruta)
      total += peso
      mayor = Math.max(mayor, peso)
    }
  }
  return { total, mayor }
}

const teselas = medirTeselas(`${DIST}map/tiles`)

/** Peso comprimido de lo que siempre baja con el realismo, más la tesela de relieve más pesada. */
function medirRealismo(dir: string): number {
  const relieve = readdirSync(`${dir}/relieve`, { recursive: true })
    .filter((nombre): nombre is string => typeof nombre === 'string' && nombre.endsWith('.webp'))
    .map((nombre) => gz(`${dir}/relieve/${nombre}`))
  const fijos = ['suelo.webp', 'vias.geojson', 'edificios.bin', 'arboles.bin'].map((nombre) =>
    gz(`${dir}/${nombre}`),
  )
  return fijos.reduce((total, peso) => total + peso, 0) + Math.max(0, ...relieve)
}

const measured = {
  initialJs: sum(referenced('.js')),
  initialCss: sum(referenced('.css')),
  iconosJs: sum(matching(ICONOS_CHUNK)),
  iconosDeSectorJs: sum(matching(ICONOS_DE_SECTOR_CHUNK)),
  mapJs: sum(matching(/^MapView-.*\.js$/)),
  mapCss: sum(matching(/^MapView-.*\.css$/)),
  dataJs: sum(matching(DATOS_DE_ARRANQUE)),
  dataDetailJs: sum(matching(DATOS_DE_DETALLE)),
  tiles: teselas.total,
  largestTile: teselas.mayor,
  realismoJs: sum(matching(REALISMO_CHUNK)),
  realismoDatos: medirRealismo(`${DIST}map/realismo`),
  casasJs: sum(matching(CASAS_CHUNK)),
  casasDatos: gz(`${DIST}map/realismo/casas.bin`),
}

let failed = false
for (const [key, limit] of Object.entries(BUDGET) as [keyof typeof BUDGET, number][]) {
  const value = measured[key]
  const ok = value <= limit
  if (!ok) failed = true
  console.log(
    `${ok ? '✓' : '✗'} ${key.padEnd(10)} ${value.toFixed(1).padStart(8)} KB  (límite ${limit} KB)`,
  )
}
if (referenced('.js').length === 0) {
  console.error('✗ No se encontró el JS inicial en dist/index.html')
  failed = true
}
// Cada trozo de datos tiene que existir una vez, y ningún trozo de datos puede quedar sin tope: uno con otro
// nombre (`places-*`, o el `_virtual_*` que le daría Rollup) no entraría en ninguna suma.
for (const [nombre, patron] of [
  ['categories', /^categories-.*\.js$/],
  ['plazas', /^plazas-.*\.js$/],
  ['places-resumen', /^places-resumen-.*\.js$/],
  ['places-detalle', DATOS_DE_DETALLE],
] as const) {
  const hallados = matching(patron).length
  if (hallados !== 1) {
    console.error(`✗ Se esperaba un trozo de datos "${nombre}" en dist/assets y hay ${hallados}`)
    failed = true
  }
}
for (const nombre of matching(PARECE_DATOS)) {
  if (!DATOS_DE_ARRANQUE.test(nombre) && !DATOS_DE_DETALLE.test(nombre)) {
    console.error(`✗ El trozo de datos ${nombre} no entra en ningún presupuesto`)
    failed = true
  }
}
// Si el chunk de iconos se renombrara, la suma daría 0 y el límite pasaría sin medir nada.
if (matching(ICONOS_CHUNK).length !== 1) {
  console.error(
    '✗ Se esperaba un chunk de iconos (registro-de-iconos-*.js) en dist/assets y hay ' +
      matching(ICONOS_CHUNK).length,
  )
  failed = true
}
// Cada sector con fragmento propio (`fragmentos.ts`) tiene que dar un archivo `iconos-de-*.js`; si Rollup lo
// llamara de otra forma, el tope de arriba pasaría sin medirlo.
if (matching(ICONOS_DE_SECTOR_CHUNK).length === 0) {
  console.error(
    '✗ No se encontró ningún fragmento de iconos de sector (iconos-de-*.js) en dist/assets',
  )
  failed = true
}
// Si el chunk se renombrara, la suma daría 0 y el límite pasaría sin medir nada.
if (matching(REALISMO_CHUNK).length === 0) {
  console.error('✗ No se encontró el chunk de las capas de realismo (install-*.js) en dist/assets')
  failed = true
}
if (matching(CASAS_CHUNK).length !== 1) {
  console.error('✗ Se esperaba un chunk de casas modelo (casasLayer-*.js) en dist/assets')
  failed = true
}
process.exit(failed ? 1 : 0)
