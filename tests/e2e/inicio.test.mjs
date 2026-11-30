/** Página de Inicio en un navegador real (Chromium de Playwright). */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium } from '@playwright/test';
import { compilar, leerDatos, medirContraste, servir } from './sitio.mjs';

const perfil = leerDatos('perfil.json');
const trayectoria = leerDatos('trayectoria.json');
const principal = trayectoria.find((h) => h.principal);
const enLinea = trayectoria.filter((h) => h.visible && h.en_linea_de_tiempo);
const ocultos = trayectoria.filter((h) => !h.visible);

describe('Inicio', () => {
  let navegador;
  let sitio;

  before(async () => {
    sitio = await servir(compilar('e2e-inicio'));
    navegador = await chromium.launch();
  });

  after(async () => {
    await navegador?.close();
    sitio?.cerrar();
  });

  const abrir = async (opciones = {}) => {
    const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 }, ...opciones });
    const pagina = await contexto.newPage();
    const errores = [];
    pagina.on('pageerror', (e) => errores.push(e.message));
    pagina.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    await pagina.goto(sitio.url, { waitUntil: 'networkidle' });
    return { pagina, errores, cerrar: () => contexto.close() };
  };

  test('muestra los datos de los archivos, no texto fijo', async () => {
    const { pagina, errores, cerrar } = await abrir();
    assert.equal((await pagina.locator('h1').innerText()).replace(/\s+/g, ' ').trim(), perfil.nombre);
    assert.match(await pagina.locator('.hero__cargo').innerText(), new RegExp(principal.titulo));
    assert.equal(await pagina.locator('.linea').count(), perfil.lineas.length);
    assert.equal(await pagina.locator('.hito').count(), enLinea.length);
    assert.equal(await pagina.title(), perfil.nombre);
    assert.ok(await pagina.locator('meta[name="description"]').getAttribute('content'));
    assert.ok(await pagina.locator('meta[property="og:title"]').getAttribute('content'));
    assert.deepEqual(errores, []);
    await cerrar();
  });

  test('no publica entradas con visible: false', async () => {
    const { pagina, cerrar } = await abrir();
    const html = await pagina.content();
    for (const h of ocultos) assert.ok(!html.includes(h.titulo), h.id);
    await cerrar();
  });

  test('sin JavaScript se ve la línea de tiempo completa y no el filtro', async () => {
    const { pagina, cerrar } = await abrir({ javaScriptEnabled: false });
    assert.equal(await pagina.locator('[data-filtro-pais]').isVisible(), false);
    const visibles = await pagina.locator('.hito').evaluateAll((els) =>
      els.filter((el) => el.checkVisibility({ opacityProperty: true })).length,
    );
    assert.equal(visibles, enLinea.length);
    await cerrar();
  });

  test('con movimiento reducido nada queda oculto ni animado', async () => {
    const { pagina, cerrar } = await abrir({ reducedMotion: 'reduce' });
    const estado = await pagina.evaluate(() => ({
      clase: document.documentElement.classList.contains('con-movimiento'),
      invisibles: [...document.querySelectorAll('[data-revelar]')].filter((el) => getComputedStyle(el).opacity !== '1')
        .length,
      animando: document.getAnimations().length,
    }));
    assert.deepEqual(estado, { clase: false, invisibles: 0, animando: 0 });
    await cerrar();
  });

  test('el filtro por país funciona con teclado y anuncia el resultado', async () => {
    const { pagina, cerrar } = await abrir({ reducedMotion: 'reduce' });
    const brasil = pagina.getByRole('button', { name: 'Brasil' });
    await brasil.focus();
    await pagina.keyboard.press('Enter');
    const esperados = enLinea.filter((h) => h.pais === 'BR').length;
    assert.equal(await brasil.getAttribute('aria-pressed'), 'true');
    assert.equal(await pagina.locator('.hito:visible').count(), esperados);
    assert.equal(await pagina.locator('[data-filtro-estado]').innerText(), `Mostrando ${esperados} de ${enLinea.length}`);
    await pagina.getByRole('button', { name: 'Todos' }).press('Space');
    assert.equal(await pagina.locator('.hito:visible').count(), enLinea.length);
    await cerrar();
  });

  test('el teclado empieza por el salto al contenido y el foco se ve', async () => {
    const { pagina, cerrar } = await abrir();
    await pagina.keyboard.press('Tab');
    const foco = await pagina.evaluate(() => {
      const el = document.activeElement;
      const r = el.getBoundingClientRect();
      return { texto: el.textContent, contorno: getComputedStyle(el).outlineStyle, enPantalla: r.top >= 0 };
    });
    assert.deepEqual(foco, { texto: 'Saltar al contenido', contorno: 'solid', enPantalla: true });
    await pagina.keyboard.press('Tab');
    assert.equal(await pagina.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
    await cerrar();
  });

  for (const ancho of [360, 1440]) {
    test(`a ${ancho} px no hay desplazamiento lateral y el contraste cumple AA`, async () => {
      const { pagina, cerrar } = await abrir({ viewport: { width: ancho, height: 800 }, reducedMotion: 'reduce' });
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), ancho);
      const { fallos, revisados } = await pagina.evaluate(medirContraste);
      assert.ok(revisados > 50, `solo se revisaron ${revisados} textos`);
      assert.deepEqual(fallos, []);
      await cerrar();
    });
  }
});
