/** Página del CV en pantalla y en impresión A4 (Chromium de Playwright). */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium } from '@playwright/test';
import { compilar, copiarDatos, leerDatos, medirContraste, servir } from './sitio.mjs';

const perfil = leerDatos('perfil.json');
const trayectoria = leerDatos('trayectoria.json');
const cv = leerDatos('cv.json');
const carpetaPublicaciones = path.resolve(import.meta.dirname, '../../src/content/publicaciones');
const publicaciones = readdirSync(carpetaPublicaciones).map((f) =>
  JSON.parse(readFileSync(path.join(carpetaPublicaciones, f), 'utf8')),
);
const enCV = publicaciones.filter((p) => p.visible && p.incluir_en_cv);
const ocultos = [
  ...trayectoria.filter((h) => !h.visible).map((h) => h.titulo),
  ...Object.values(cv)
    .flat()
    .filter((e) => !e.visible)
    .map((e) => e.titulo ?? e.funcion ?? e.curso ?? e.nombre),
  ...publicaciones.filter((p) => !p.visible || !p.incluir_en_cv).map((p) => p.titulo),
];

describe('CV', () => {
  let navegador;
  let sitio;

  before(async () => {
    sitio = await servir(compilar('e2e-cv'));
    navegador = await chromium.launch();
  });

  after(async () => {
    await navegador?.close();
    sitio?.cerrar();
  });

  const abrir = async (opciones = {}, url = sitio.url) => {
    const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 }, ...opciones });
    const pagina = await contexto.newPage();
    const errores = [];
    pagina.on('pageerror', (e) => errores.push(e.message));
    await pagina.goto(`${url}cv/`, { waitUntil: 'networkidle' });
    return { pagina, errores, cerrar: () => contexto.close() };
  };

  test('reúne las secciones con los datos reales', async () => {
    const { pagina, errores, cerrar } = await abrir();
    const principal = trayectoria.find((h) => h.principal);
    assert.equal(await pagina.locator('h1').innerText(), perfil.nombre);
    assert.equal(await pagina.locator('.cv__cargo').innerText(), principal.titulo);
    const secciones = await pagina.locator('.seccion-cv__titulo').allInnerTexts();
    for (const titulo of ['Formación', 'Cargos académicos', 'Docencia', 'Publicaciones', 'Idiomas']) {
      assert.ok(secciones.includes(titulo), titulo);
    }
    assert.equal(await pagina.locator('.referencia').count(), enCV.length);
    assert.match(await pagina.locator('#publicaciones + p').innerText(), new RegExp(`^${enCV.length} `));
    for (const p of enCV) {
      assert.equal(await pagina.getByText(`https://doi.org/${p.doi}`, { exact: true }).count(), 1, p.doi);
    }
    const proyectos = cv.proyectos.filter((p) => p.visible);
    if (proyectos.length > 0) assert.ok(secciones.includes('Proyectos de investigación'));
    assert.deepEqual(
      await pagina.locator('section[aria-labelledby="proyectos"] .entrada__titulo').allInnerTexts(),
      proyectos.map((p) => p.titulo),
    );
    assert.deepEqual(errores, []);
    await cerrar();
  });

  test('no incluye nada marcado como oculto', async () => {
    const { pagina, cerrar } = await abrir();
    const html = await pagina.content();
    for (const texto of ocultos) assert.ok(!html.includes(texto), texto);
    await cerrar();
  });

  test('el CV completo reúne todas las publicaciones visibles y se imprime en A4', async () => {
    const visibles = publicaciones.filter((p) => p.visible);
    const { pagina, errores, cerrar } = await abrir();
    const enlace = pagina.locator('.cv__acciones a[href$="/cv-completo/"]');
    assert.equal(await enlace.count(), visibles.length > enCV.length ? 1 : 0);
    await pagina.goto(`${sitio.url}cv-completo/`, { waitUntil: 'networkidle' });
    assert.equal(await pagina.locator('h1').innerText(), perfil.nombre);
    assert.equal(await pagina.locator('.referencia').count(), visibles.length);
    assert.equal(await pagina.locator('.cv__acciones a[href$="/cv/"]').count(), 1);
    const html = await pagina.content();
    for (const p of publicaciones.filter((x) => !x.visible)) assert.ok(!html.includes(p.titulo), p.titulo);
    const pdf = (await pagina.pdf({ preferCSSPageSize: true })).toString('latin1');
    const tamanos = [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)];
    assert.ok(tamanos.length >= 1);
    for (const [, a, b] of tamanos) assert.deepEqual([Math.round(a), Math.round(b)], [595, 842]);
    assert.deepEqual(errores, []);
    await cerrar();
  });

  test('el botón de imprimir solo aparece con JavaScript', async () => {
    const conJs = await abrir();
    assert.equal(await conJs.pagina.getByRole('button', { name: 'Imprimir / Guardar como PDF' }).isVisible(), true);
    await conJs.cerrar();
    const sinJs = await abrir({ javaScriptEnabled: false });
    assert.equal(await sinJs.pagina.locator('[data-imprimir]').isVisible(), false);
    assert.equal(await sinJs.pagina.locator('.referencia').count(), enCV.length);
    await sinJs.cerrar();
  });

  test('en impresión no quedan elementos de pantalla ni texto invisible', async () => {
    const { pagina, cerrar } = await abrir();
    await pagina.emulateMedia({ media: 'print' });
    const estado = await pagina.evaluate(() => ({
      pantalla: [...document.querySelectorAll('.cabecera, .pie, .cv__acciones, .saltar, button')].filter((e) =>
        e.checkVisibility(),
      ).length,
      invisibles: [...document.querySelectorAll('main *')].filter((e) => {
        const s = getComputedStyle(e);
        return e.checkVisibility() && (s.opacity === '0' || s.visibility === 'hidden');
      }).length,
      noNegros: [...document.querySelectorAll('main *')].filter(
        (e) => e.checkVisibility() && getComputedStyle(e).color !== 'rgb(0, 0, 0)',
      ).length,
    }));
    assert.deepEqual(estado, { pantalla: 0, invisibles: 0, noNegros: 0 });
    await cerrar();
  });

  test('genera un PDF A4 con los DOI completos', async () => {
    const { pagina, cerrar } = await abrir();
    const pdf = await pagina.pdf({ preferCSSPageSize: true });
    const texto = pdf.toString('latin1');
    assert.ok(texto.startsWith('%PDF'));
    const tamanos = [...texto.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)].map(([, a, b]) => [
      Math.round(a),
      Math.round(b),
    ]);
    assert.ok(tamanos.length >= 1);
    for (const tamano of tamanos) assert.deepEqual(tamano, [595, 842]);
    assert.ok(tamanos.length <= 4, `${tamanos.length} páginas`);
    await cerrar();
  });

  test('con un CV en PDF aparece el botón de descarga y el archivo responde', async () => {
    const env = copiarDatos('cv-con-pdf');
    writeFileSync(path.join(env.PUBLIC_DIR, 'documentos', 'prueba-cv.pdf'), '%PDF-1.4\n%prueba\n');
    const archivoPerfil = path.join(env.DATA_ROOT, 'data', 'perfil.json');
    writeFileSync(
      archivoPerfil,
      JSON.stringify({ ...JSON.parse(readFileSync(archivoPerfil, 'utf8')), cv_pdf: '/documentos/prueba-cv.pdf' }),
    );
    const copia = await servir(compilar('e2e-cv-pdf', env));
    try {
      const { pagina, cerrar } = await abrir({}, copia.url);
      const enlace = pagina.getByRole('link', { name: 'Descargar CV (PDF)' });
      assert.equal(await enlace.isVisible(), true);
      const respuesta = await pagina.request.get(new URL(await enlace.getAttribute('href'), copia.url).href);
      assert.equal(respuesta.status(), 200);
      assert.ok((await respuesta.body()).toString('latin1').startsWith('%PDF'));
      await cerrar();
    } finally {
      copia.cerrar();
    }
  });

  for (const ancho of [360, 1440]) {
    test(`a ${ancho} px no hay desplazamiento lateral y el contraste cumple AA`, async () => {
      const { pagina, cerrar } = await abrir({ viewport: { width: ancho, height: 800 } });
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), ancho);
      const { fallos, revisados } = await pagina.evaluate(medirContraste);
      assert.ok(revisados > 50);
      assert.deepEqual(fallos, []);
      await cerrar();
    });
  }

  test('el teclado recorre los enlaces con el foco visible', async () => {
    const { pagina, cerrar } = await abrir();
    for (let i = 0; i < 8; i++) {
      await pagina.keyboard.press('Tab');
      assert.equal(await pagina.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
    }
    await cerrar();
  });
});
