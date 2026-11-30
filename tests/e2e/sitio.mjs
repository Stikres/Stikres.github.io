/**
 * Compila el sitio en .tmp/ (sin tocar dist/) y lo sirve en un puerto libre.
 * Acepta DATA_ROOT y PUBLIC_DIR para trabajar sobre copias temporales.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '../..');
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

/**
 * Ejecuta los mismos pasos que `npm run build` (validar y compilar) sin lanzar
 * errores: devuelve si terminó bien y toda la salida, para comprobar los mensajes.
 */
export function intentarCompilar(nombre, env = {}) {
  const salida = path.join(raiz, '.tmp', nombre);
  rmSync(salida, { recursive: true, force: true });
  mkdirSync(salida, { recursive: true });
  const opciones = {
    cwd: raiz,
    encoding: 'utf8',
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', CACHE_DIR: path.join(salida, 'cache'), ...env },
  };
  const dist = path.join(salida, 'dist');
  const validar = spawnSync(process.execPath, ['scripts/validar.mjs'], opciones);
  if (validar.status !== 0) return { ok: false, dist, salida: validar.stdout + validar.stderr };
  const astro = spawnSync(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build', '--outDir', dist], opciones);
  return { ok: astro.status === 0 && existsSync(dist), dist, salida: astro.stdout + astro.stderr };
}

export function compilar(nombre, env = {}) {
  const resultado = intentarCompilar(nombre, env);
  if (!resultado.ok) throw new Error(resultado.salida);
  return resultado.dist;
}

export async function servir(dist) {
  const servidor = createServer((req, res) => {
    let ruta = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!ruta.startsWith(dist)) return res.writeHead(403).end();
    if (existsSync(ruta) && statSync(ruta).isDirectory()) ruta = path.join(ruta, 'index.html');
    if (!existsSync(ruta)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TIPOS[path.extname(ruta)] ?? 'application/octet-stream' });
    createReadStream(ruta).pipe(res);
  });
  await new Promise((listo) => servidor.listen(0, '127.0.0.1', listo));
  return { url: `http://127.0.0.1:${servidor.address().port}/`, cerrar: () => servidor.close() };
}

/** Copia datos y archivos públicos a .tmp/ para modificarlos sin tocar los reales. */
export function copiarDatos(nombre) {
  const base = path.join(raiz, '.tmp', nombre);
  rmSync(base, { recursive: true, force: true });
  for (const carpeta of ['data', 'content']) {
    cpSync(path.join(raiz, 'src', carpeta), path.join(base, 'src', carpeta), { recursive: true });
  }
  cpSync(path.join(raiz, 'public'), path.join(base, 'public'), { recursive: true });
  return { DATA_ROOT: path.join(base, 'src'), PUBLIC_DIR: path.join(base, 'public') };
}

/**
 * Contraste WCAG de cada texto visible contra su fondo efectivo.
 * Se ejecuta dentro de la página: `pagina.evaluate(medirContraste)`.
 */
export const medirContraste = () => {
  const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (color) => {
    lienzo.clearRect(0, 0, 1, 1);
    lienzo.fillStyle = '#000';
    lienzo.fillStyle = color;
    lienzo.fillRect(0, 0, 1, 1);
    return [...lienzo.getImageData(0, 0, 1, 1).data];
  };
  const luminancia = ([r, g, b]) => {
    const c = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const fondo = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const color = rgba(getComputedStyle(n).backgroundColor);
      if (color[3] > 250) return color;
    }
    return rgba(getComputedStyle(document.body).backgroundColor);
  };
  const fallos = [];
  const recorrido = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const vistos = new Set();
  while (recorrido.nextNode()) {
    const el = recorrido.currentNode.parentElement;
    if (!recorrido.currentNode.textContent.trim() || vistos.has(el)) continue;
    vistos.add(el);
    const estilo = getComputedStyle(el);
    if (el.closest('[hidden], .visualmente-oculto, svg') || estilo.visibility === 'hidden') continue;
    const tamano = parseFloat(estilo.fontSize);
    const grande = tamano >= 24 || (tamano >= 18.66 && Number(estilo.fontWeight) >= 700);
    const [a, b] = [luminancia(rgba(estilo.color)), luminancia(fondo(el))].sort((x, y) => y - x);
    const razon = (a + 0.05) / (b + 0.05);
    if (razon < (grande ? 3 : 4.5)) fallos.push(`${razon.toFixed(2)} «${el.textContent.trim().slice(0, 40)}»`);
  }
  return { fallos, revisados: vistos.size };
};

export const leerDatos =(archivo, dataRoot = path.join(raiz, 'src')) =>
  JSON.parse(readFileSync(path.join(dataRoot, 'data', archivo), 'utf8'));
