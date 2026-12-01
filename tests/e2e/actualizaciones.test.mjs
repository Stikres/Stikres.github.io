/**
 * Pruebas de aceptación de BRIEF.md, sección 10.1 (T1–T3, N1–N5, E1–E2).
 * Cada caso trabaja sobre una copia en .tmp/ (DATA_ROOT y PUBLIC_DIR) y
 * no modifica los datos reales; la última prueba lo comprueba.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium } from '@playwright/test';
import { compilar, copiarDatos, intentarCompilar, servir } from './sitio.mjs';

const raiz = path.resolve(import.meta.dirname, '../..');

function huellaDatosReales() {
  const h = createHash('sha256');
  for (const carpeta of ['src/data', 'src/content', 'public']) {
    const archivos = readdirSync(path.join(raiz, carpeta), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.join(e.parentPath, e.name))
      .sort();
    for (const f of archivos) h.update(path.relative(raiz, f)).update(readFileSync(f));
  }
  return h.digest('hex');
}

/** Copia los datos y aplica cambios a sus JSON. */
function copiaCon(nombre, cambios = {}) {
  const env = copiarDatos(nombre);
  const json = (relativo, cambiar) => {
    const ruta = path.join(env.DATA_ROOT, relativo);
    const datos = JSON.parse(readFileSync(ruta, 'utf8'));
    writeFileSync(ruta, `${JSON.stringify(cambiar(datos) ?? datos, null, 2)}\n`);
  };
  const nuevo = (relativo, datos) =>
    writeFileSync(path.join(env.DATA_ROOT, relativo), `${JSON.stringify(datos, null, 2)}\n`);
  cambios.preparar?.({ env, json, nuevo });
  return env;
}

const htmlDe = (dist) =>
  readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => ({ archivo: path.relative(dist, path.join(e.parentPath, e.name)), html: readFileSync(path.join(e.parentPath, e.name), 'utf8') }));

const ARTICULO_PRUEBA = {
  titulo: 'Warming and water deficit impact leaf photosynthesis and decrease forage quality and digestibility of a C4 tropical grass',
  doi: '10.1111/ppl.12891',
  autores: ['Habermann, Eduardo', 'Dias de Oliveira, Eduardo Augusto', 'Contin, Daniele Ribeiro', 'Delvecchio, Gustavo', 'Viciedo, Dilier Olivera', 'de Moraes, Marcela Aparecida', 'de Mello Prado, Renato', 'de Pinho Costa, Kátia Aparecida', 'Braga, Marcia Regina', 'Martinez, Carlos Alberto'],
  anio: 2019,
  tipo: 'articulo',
  fuente: 'Physiologia Plantarum',
  volumen: '165',
  numero: '2',
  paginas: '383-402',
  temas: ['cambio-climatico', 'forrajeras'],
  correspondencia: false,
  destacada: false,
  incluir_en_cv: true,
  visible: true,
};

const principalDe = (trayectoria) => trayectoria.find((h) => h.principal);

describe('Sección 10.1', () => {
  const huellaInicial = huellaDatosReales();
  let navegador;

  before(async () => {
    navegador = await chromium.launch();
  });

  after(async () => {
    await navegador?.close();
  });

  /** Compila la copia, la sirve y abre una página. */
  const conSitio = async (env, nombre, uso) => {
    const sitio = await servir(compilar(nombre, env));
    const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      return await uso({ url: sitio.url, contexto });
    } finally {
      await contexto.close();
      sitio.cerrar();
    }
  };

  test('T1: cambiar el cargo principal actualiza Inicio, CV y línea de tiempo', async () => {
    let anterior;
    const env = copiaCon('t1', {
      preparar: ({ json }) =>
        json('data/trayectoria.json', (d) => {
          anterior = principalDe(d).titulo;
          principalDe(d).titulo = 'Cargo de prueba';
        }),
    });
    await conSitio(env, 't1-sitio', async ({ url, contexto }) => {
      const p = await contexto.newPage();
      await p.goto(url);
      assert.match(await p.locator('.hero__cargo').innerText(), /^Cargo de prueba/);
      assert.doesNotMatch(await p.locator('.hero__cargo').innerText(), new RegExp(anterior));
      assert.equal(await p.locator('.hito__titulo', { hasText: 'Cargo de prueba' }).count(), 1);
      assert.match(await p.locator('.pie').innerText(), /Cargo de prueba/);
      await p.goto(`${url}cv/`);
      assert.equal(await p.locator('.cv__cargo').innerText(), 'Cargo de prueba');
      assert.equal(await p.locator('#cargos ~ * .entrada__titulo, .seccion-cv:has(#cargos) .entrada__titulo', { hasText: 'Cargo de prueba' }).count(), 1);
    });
  });

  test('T2: añadir el artículo de prueba lo muestra en Publicaciones y CV, con DOI y filtros', async () => {
    const env = copiaCon('t2', {
      preparar: ({ nuevo }) => nuevo('content/publicaciones/10-1111-ppl-12891.json', ARTICULO_PRUEBA),
    });
    await conSitio(env, 't2-sitio', async ({ url, contexto }) => {
      const p = await contexto.newPage();
      await p.goto(`${url}publicaciones/`);
      const entrada = p.locator('[data-pub]', { hasText: ARTICULO_PRUEBA.titulo });
      assert.equal(await entrada.count(), 1);
      assert.equal(await entrada.locator('a[href^="https://doi.org/"]').getAttribute('href'), 'https://doi.org/10.1111/ppl.12891');
      await p.goto(`${url}publicaciones/?anio=2019&tema=forrajeras`);
      assert.equal(await entrada.isVisible(), true);
      await p.goto(`${url}publicaciones/?anio=2019`);
      assert.equal(await entrada.isVisible(), true);
      await p.goto(`${url}publicaciones/?tema=forrajeras`);
      assert.equal(await entrada.isVisible(), true);
      await p.goto(`${url}cv/`);
      const ref = p.locator('.referencia', { hasText: ARTICULO_PRUEBA.titulo });
      assert.equal(await ref.count(), 1);
      assert.match(await ref.innerText(), /https:\/\/doi\.org\/10\.1111\/ppl\.12891/);
    });
  });

  test('T3: un PDF asignado a cv_pdf muestra el botón y se descarga', async () => {
    const env = copiaCon('t3', {
      preparar: ({ env: rutas, json }) => {
        writeFileSync(path.join(rutas.PUBLIC_DIR, 'documentos', 'prueba-cv.pdf'), '%PDF-1.4\n% prueba T3\n%%EOF\n');
        json('data/perfil.json', (d) => {
          d.cv_pdf = '/documentos/prueba-cv.pdf';
        });
      },
    });
    await conSitio(env, 't3-sitio', async ({ url, contexto }) => {
      const p = await contexto.newPage();
      await p.goto(`${url}cv/`);
      const boton = p.getByRole('link', { name: 'Descargar CV (PDF)' });
      assert.equal(await boton.isVisible(), true);
      const respuesta = await p.request.get(new URL(await boton.getAttribute('href'), url).href);
      assert.equal(respuesta.status(), 200);
      assert.ok((await respuesta.body()).subarray(0, 4).toString() === '%PDF');
    });
  });

  const negativos = [
    {
      id: 'N1',
      nombre: 'un DOI mal escrito',
      mensaje: /DOI no válido: "https:\/\/doi\.org\/10\.1002\/jsfa\.10587"/,
      preparar: ({ json }) =>
        json('content/publicaciones/10-1002-jsfa-10587.json', (d) => {
          d.doi = `https://doi.org/${d.doi}`;
        }),
    },
    {
      id: 'N2',
      nombre: 'un DOI repetido',
      mensaje: /DOI repetido: 10\.1002\/JSFA\.10587/,
      preparar: ({ nuevo, env }) => {
        const original = JSON.parse(
          readFileSync(path.join(env.DATA_ROOT, 'content/publicaciones/10-1002-jsfa-10587.json'), 'utf8'),
        );
        nuevo('content/publicaciones/duplicado.json', { ...original, doi: original.doi.toUpperCase() });
      },
    },
    {
      id: 'N3',
      nombre: 'dos cargos principales',
      mensaje: /exactamente un cargo principal y hay 2/,
      preparar: ({ json }) =>
        json('data/trayectoria.json', (d) => {
          d.find((h) => !h.principal).principal = true;
        }),
    },
    {
      id: 'N4',
      nombre: 'un PDF referido que no existe',
      mensaje: /«pdf» apunta a "\/documentos\/no-existe\.pdf", que no existe/,
      preparar: ({ json }) =>
        json('content/publicaciones/10-1002-jsfa-10587.json', (d) => {
          d.pdf = '/documentos/no-existe.pdf';
        }),
    },
  ];

  for (const { id, nombre, mensaje, preparar } of negativos) {
    test(`${id}: ${nombre} detiene la compilación con un mensaje claro`, () => {
      const resultado = intentarCompilar(`${id.toLowerCase()}-sitio`, copiaCon(id.toLowerCase(), { preparar }));
      assert.equal(resultado.ok, false, 'la compilación debía fallar');
      assert.match(resultado.salida, mensaje);
      assert.match(resultado.salida, /No se compiló el sitio/);
    });
  }

  test('N5: lo marcado visible: false no aparece en ningún HTML', () => {
    const marcas = {
      trayectoria: 'MARCA-N5-TRAYECTORIA',
      publicacion: 'MARCA-N5-PUBLICACION',
      docencia: 'MARCA-N5-DOCENCIA',
      proyecto: 'MARCA-N5-PROYECTO',
      red: 'MARCA-N5-RED',
      premio: 'MARCA-N5-RECONOCIMIENTO',
      servicio: 'MARCA-N5-SERVICIO',
    };
    const env = copiaCon('n5', {
      preparar: ({ json, nuevo }) => {
        json('data/trayectoria.json', (d) => {
          d.push({ id: 'n5-oculto', tipo: 'estancia', titulo: marcas.trayectoria, institucion: marcas.trayectoria, pais: 'EC', inicio: '2020', actual: false, principal: false, en_linea_de_tiempo: true, visible: false });
        });
        nuevo('content/publicaciones/n5.json', { ...ARTICULO_PRUEBA, doi: '10.9999/n5', titulo: marcas.publicacion, destacada: true, visible: false });
        json('data/cv.json', (d) => {
          d.docencia.push({ curso: marcas.docencia, visible: false });
          d.proyectos.push({ titulo: marcas.proyecto, visible: false });
          d.redes.push({ nombre: marcas.red, visible: false });
          d.reconocimientos.push({ titulo: marcas.premio, visible: false });
          d.servicio.push({ funcion: marcas.servicio, visible: false });
        });
      },
    });
    const dist = compilar('n5-sitio', env);
    const paginas = htmlDe(dist);
    assert.ok(paginas.length >= 4);
    for (const { archivo, html } of paginas) {
      for (const marca of Object.values(marcas)) assert.ok(!html.includes(marca), `${marca} en ${archivo}`);
      // Ecuador solo tiene entradas ocultas: no debe asomar ni en la ruta ni en el filtro.
      assert.ok(!html.includes('Ecuador'), `Ecuador en ${archivo}`);
    }
  });

  test('E1: el CV en modo impresión es A4, sin navegación y sin nada invisible', async () => {
    await conSitio(copiaCon('e1'), 'e1-sitio', async ({ url, contexto }) => {
      const p = await contexto.newPage();
      await p.goto(`${url}cv/`, { waitUntil: 'networkidle' });
      await p.emulateMedia({ media: 'print' });
      const estado = await p.evaluate(() => ({
        navegacion: [...document.querySelectorAll('nav, header.cabecera, footer, button, .cv__acciones')].filter((e) => e.checkVisibility()).length,
        invisibles: [...document.querySelectorAll('main *')].filter((e) => {
          const s = getComputedStyle(e);
          return e.checkVisibility() && (Number(s.opacity) < 1 || s.visibility === 'hidden');
        }).length,
      }));
      assert.deepEqual(estado, { navegacion: 0, invisibles: 0 });
      const pdf = (await p.pdf({ preferCSSPageSize: true })).toString('latin1');
      const paginas = [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)];
      assert.ok(paginas.length > 0);
      for (const [, ancho, alto] of paginas) assert.deepEqual([Math.round(ancho), Math.round(alto)], [595, 842]);
    });
  });

  test('E2: con movimiento reducido y sin JavaScript todo el contenido es legible', async () => {
    await conSitio(copiaCon('e2'), 'e2-sitio', async ({ url }) => {
      for (const javaScriptEnabled of [true, false]) {
        const contexto = await navegador.newContext({ javaScriptEnabled, reducedMotion: 'reduce', viewport: { width: 360, height: 800 } });
        const p = await contexto.newPage();
        for (const ruta of ['', 'cv/', 'cv-completo/', 'publicaciones/']) {
          await p.goto(url + ruta, { waitUntil: 'networkidle' });
          const estado = await p.evaluate(() => ({
            animaciones: document.getAnimations().filter((a) => a.playState === 'running').length,
            tapados: [...document.querySelectorAll('main h1, main h2, main h3, main h4, main p, main li')].filter((e) => {
              if (e.closest('[hidden], .visualmente-oculto')) return false;
              return !e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
            }).length,
          }));
          assert.deepEqual(estado, { animaciones: 0, tapados: 0 }, `${ruta || 'inicio'} con JS=${javaScriptEnabled}`);
        }
        await contexto.close();
      }
    });
  });

  test('los datos reales quedaron sin cambios', () => {
    assert.equal(huellaDatosReales(), huellaInicial);
  });
});
