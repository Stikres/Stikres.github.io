/** Página de Publicaciones: filtros combinados, URL y enlaces DOI (Chromium de Playwright). */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium } from '@playwright/test';
import { esPrimerAutor, normalizarTexto } from '../../src/lib/filtros.ts';
import { compilar, copiarDatos, leerDatos, medirContraste, servir } from './sitio.mjs';

const perfil = leerDatos('perfil.json');
const carpeta = path.resolve(import.meta.dirname, '../../src/content/publicaciones');
const visibles = readdirSync(carpeta)
  .map((f) => JSON.parse(readFileSync(path.join(carpeta, f), 'utf8')))
  .filter((p) => p.visible);
const total = visibles.length;
const contar = (condicion) => visibles.filter(condicion).length;

describe('Publicaciones', () => {
  let navegador;
  let sitio;

  before(async () => {
    sitio = await servir(compilar('e2e-publicaciones'));
    navegador = await chromium.launch();
  });

  after(async () => {
    await navegador?.close();
    sitio?.cerrar();
  });

  const abrir = async (consulta = '', opciones = {}, url = sitio.url) => {
    const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 }, ...opciones });
    const pagina = await contexto.newPage();
    const errores = [];
    pagina.on('pageerror', (e) => errores.push(e.message));
    await pagina.goto(`${url}publicaciones/${consulta}`, { waitUntil: 'networkidle' });
    const mostradas = () => pagina.locator('[data-pub]:visible').count();
    const contador = () => pagina.locator('[data-contador]').innerText();
    return { pagina, errores, mostradas, contador, cerrar: () => contexto.close() };
  };

  test('sin JavaScript se ve la lista completa y no los filtros', async () => {
    const { pagina, mostradas, contador, cerrar } = await abrir('', { javaScriptEnabled: false });
    assert.equal(await mostradas(), total);
    assert.equal(await pagina.locator('[data-filtros]').isVisible(), false);
    assert.equal(await contador(), `${total} publicaciones`);
    await cerrar();
  });

  test('cada DOI enlaza a https://doi.org/<doi>', async () => {
    const { pagina, cerrar } = await abrir();
    const enlaces = await pagina.locator('a[href^="https://doi.org/"]').evaluateAll((as) =>
      as.map((a) => a.getAttribute('href')),
    );
    assert.deepEqual(enlaces.toSorted(), visibles.map((p) => `https://doi.org/${p.doi}`).toSorted());
    await cerrar();
  });

  test('los filtros se combinan y quedan en la URL', async () => {
    const { pagina, errores, mostradas, contador, cerrar } = await abrir();
    await pagina.getByLabel('Año').selectOption('2024');
    await pagina.getByLabel('Tema', { exact: true }).selectOption('silicio');
    const esperadas = contar((p) => p.anio === 2024 && p.temas.includes('silicio'));
    assert.equal(await mostradas(), esperadas);
    assert.equal(await contador(), `Mostrando ${esperadas} de ${total}`);
    assert.equal(new URL(pagina.url()).search, '?anio=2024&tema=silicio');

    await pagina.getByLabel('Correspondencia').check();
    assert.equal(await mostradas(), contar((p) => p.anio === 2024 && p.temas.includes('silicio') && p.correspondencia));
    assert.match(pagina.url(), /corresp=1/);

    // Los años sin resultados desaparecen con su encabezado.
    assert.deepEqual(await pagina.locator('[data-grupo]:visible h2').allInnerTexts(), ['2024']);
    assert.deepEqual(errores, []);
    await cerrar();
  });

  test('primer autor y tipo se calculan desde los datos', async () => {
    const { pagina, mostradas, cerrar } = await abrir();
    await pagina.getByLabel('Primer autor').check();
    assert.equal(await mostradas(), contar((p) => esPrimerAutor(p.autores, perfil.nombres_publicacion)));
    await pagina.getByLabel('Primer autor').uncheck();
    await pagina.getByLabel('Tipo').selectOption('capitulo');
    assert.equal(await mostradas(), contar((p) => p.tipo === 'capitulo'));
    await cerrar();
  });

  test('la URL aplica los filtros al abrir y descarta valores desconocidos', async () => {
    const valida = await abrir('?anio=2019&tema=forrajeras');
    assert.equal(await valida.mostradas(), contar((p) => p.anio === 2019 && p.temas.includes('forrajeras')));
    assert.equal(await valida.pagina.getByLabel('Año').inputValue(), '2019');
    await valida.cerrar();

    const desconocida = await abrir('?anio=1999&tema=inventado');
    assert.equal(await desconocida.mostradas(), total);
    assert.equal(await desconocida.pagina.getByLabel('Año').inputValue(), '');
    await desconocida.cerrar();
  });

  test('la búsqueda ignora tildes y mayúsculas', async () => {
    const { pagina, mostradas, cerrar } = await abrir();
    await pagina.getByLabel('Buscar').fill('CASSIA piccolo');
    const esperadas = contar((p) =>
      ['cassia', 'piccolo'].every((w) => normalizarTexto([p.titulo, ...p.autores, p.fuente].join(' ')).includes(w)),
    );
    assert.ok(esperadas > 0);
    assert.equal(await mostradas(), esperadas);
    assert.match(new URL(pagina.url()).search, /q=CASSIA\+piccolo/);
    await cerrar();
  });

  test('sin resultados se explica y "Limpiar filtros" lo restablece todo', async () => {
    const { pagina, mostradas, contador, cerrar } = await abrir('?q=zzzz&corresp=1');
    assert.equal(await mostradas(), 0);
    assert.equal(await contador(), `Mostrando 0 de ${total}`);
    const aviso = pagina.locator('[data-sin-resultados]');
    assert.match(await aviso.innerText(), /Ninguna publicación coincide/);
    await aviso.getByRole('button', { name: 'Limpiar filtros' }).click();
    assert.equal(await mostradas(), total);
    assert.equal(await aviso.isVisible(), false);
    assert.equal(new URL(pagina.url()).search, '');
    await cerrar();
  });

  test('una etiqueta de tema filtra por ese tema', async () => {
    const { pagina, mostradas, cerrar } = await abrir();
    await pagina.locator('a[data-tema="forrajeras"]').first().click();
    assert.equal(await pagina.getByLabel('Tema', { exact: true }).inputValue(), 'forrajeras');
    assert.equal(await mostradas(), contar((p) => p.temas.includes('forrajeras')));
    await cerrar();
  });

  test('una publicación con visible: false no aparece', async () => {
    const env = copiarDatos('publicaciones-oculta');
    const destino = path.join(env.DATA_ROOT, 'content', 'publicaciones', 'oculta.json');
    writeFileSync(
      destino,
      JSON.stringify({ ...visibles[0], doi: '10.9999/oculta', titulo: 'TITULO-OCULTO-DE-PRUEBA', visible: false }),
    );
    const copia = await servir(compilar('e2e-publicaciones-oculta', env));
    try {
      const { pagina, contador, cerrar } = await abrir('', {}, copia.url);
      assert.ok(!(await pagina.content()).includes('TITULO-OCULTO-DE-PRUEBA'));
      assert.equal(await contador(), `${total} publicaciones`);
      await cerrar();
    } finally {
      copia.cerrar();
    }
  });

  test('los filtros se usan con el teclado y el foco se ve', async () => {
    const { pagina, mostradas, cerrar } = await abrir();
    await pagina.getByLabel('Buscar').focus();
    assert.equal(await pagina.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
    await pagina.keyboard.press('Tab');
    await pagina.keyboard.press('ArrowDown');
    await pagina.keyboard.press('Tab');
    await pagina.keyboard.press('Tab');
    await pagina.keyboard.press('Tab');
    await pagina.keyboard.press('Space');
    assert.equal(await pagina.getByLabel('Primer autor').isChecked(), true);
    assert.ok((await mostradas()) < total);
    await cerrar();
  });

  for (const ancho of [360, 1440]) {
    test(`a ${ancho} px no hay desplazamiento lateral y el contraste cumple AA`, async () => {
      const { pagina, cerrar } = await abrir('', { viewport: { width: ancho, height: 800 } });
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), ancho);
      const { fallos, revisados } = await pagina.evaluate(medirContraste);
      assert.ok(revisados > 50);
      assert.deepEqual(fallos, []);
      await cerrar();
    });
  }
});
