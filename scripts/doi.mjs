/**
 * Crea una publicación a partir de su DOI, con `visible: false`.
 *
 *   node scripts/doi.mjs 10.xxxx/...              crea el archivo
 *   node scripts/doi.mjs 10.xxxx/... --simular    solo muestra la ficha
 *   --sin-firma    crearla aunque su nombre no figure entre los autores
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { esNombrePropio } from '../src/lib/filtros.ts';
import { carpetas, leerJson, leerPublicaciones } from './lib/archivos.mjs';
import { consultarCrossref, fichaDesdeCrossref, nombreArchivo, normalizarDoi } from './lib/crossref.mjs';

async function principal(argumentos) {
  const opciones = new Set(argumentos.filter((a) => a.startsWith('--')));
  const desconocida = [...opciones].find((o) => o !== '--simular' && o !== '--sin-firma');
  const [entrada, sobrante] = argumentos.filter((a) => !a.startsWith('--'));
  if (desconocida || !entrada || sobrante) {
    throw new Error('Uso: node scripts/doi.mjs <doi> [--simular] [--sin-firma]');
  }

  const doi = normalizarDoi(entrada);
  const { dataRoot } = carpetas();
  const repetida = leerPublicaciones(dataRoot).find(
    (p) => p.datos?.doi?.toLowerCase?.() === doi.toLowerCase(),
  );
  if (repetida) throw new Error(`Ese DOI ya existe en content/publicaciones/${repetida.archivo}`);

  const ficha = fichaDesdeCrossref(await consultarCrossref(doi), doi);
  console.log(JSON.stringify(ficha, null, 2));

  const perfil = leerJson(path.join(dataRoot, 'data', 'perfil.json'));
  if (perfil.error) throw new Error(`data/perfil.json: ${perfil.error}`);
  const firma = ficha.autores.some((autor) => esNombrePropio(autor, perfil.datos.nombres_publicacion ?? []));
  if (!firma) {
    console.warn('\nATENCIÓN: ninguna firma de perfil.json figura entre los autores.');
    if (!opciones.has('--sin-firma')) {
      throw new Error('No se creó el archivo. Si la publicación es suya, repita con --sin-firma.');
    }
  }

  if (opciones.has('--simular')) {
    console.log('\nSimulación: no se creó ningún archivo.');
    return;
  }

  const destino = path.join(dataRoot, 'content', 'publicaciones', nombreArchivo(doi));
  mkdirSync(path.dirname(destino), { recursive: true });
  writeFileSync(destino, `${JSON.stringify(ficha, null, 2)}\n`, { flag: 'wx' });
  console.log(`\nCreada ${path.relative(process.cwd(), destino)} con visible: false.`);
  console.log('Revise los datos y asigne los temas antes de hacerla visible.');
}

principal(process.argv.slice(2)).catch((error) => {
  console.error(`\n✗ ${error.message}`);
  process.exitCode = 1;
});
