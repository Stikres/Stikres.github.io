/**
 * Propone publicaciones a partir del ORCID del perfil. Cada candidata se crea con
 * `visible: false` y con los metadatos de Crossref.
 *
 *   node scripts/importar-orcid.mjs --simular    solo informa
 *   node scripts/importar-orcid.mjs              crea los archivos
 *
 * Atención: en un repositorio público, los archivos con `visible: false` también se ven.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { esNombrePropio } from '../src/lib/filtros.ts';
import { carpetas, leerJson, leerPublicaciones } from './lib/archivos.mjs';
import {
  consultarCrossref,
  esDoiDePreprint,
  fichaDesdeCrossref,
  limpiarTexto,
  nombreArchivo,
  normalizarDoi,
} from './lib/crossref.mjs';

const TIPOS_ADMITIDOS = new Set(['journal-article', 'book-chapter', 'preprint']);

function doiPropio(identificadores) {
  for (const id of identificadores?.['external-id'] ?? []) {
    // "part-of" es el DOI del libro o de la revista que contiene el trabajo.
    if (id['external-id-type'] !== 'doi' || (id['external-id-relationship'] ?? 'self') !== 'self') continue;
    try {
      return normalizarDoi(id['external-id-value']);
    } catch {
      // DOI mal escrito en ORCID: se prueba con el siguiente.
    }
  }
  return undefined;
}

/** Decide, sin consultar nada, qué registros de ORCID se proponen. */
export function seleccionarCandidatas(respuesta, doisExistentes = []) {
  const vistos = new Set(doisExistentes.map((d) => d.toLowerCase()));
  const candidatas = [];
  const omitidas = [];

  for (const grupo of respuesta.group ?? []) {
    const resumenes = [...(grupo['work-summary'] ?? [])].sort(
      (a, b) => Number(b['display-index'] ?? 0) - Number(a['display-index'] ?? 0),
    );
    const preferido = resumenes[0];
    if (!preferido) continue;
    const titulo = limpiarTexto(preferido.title?.title?.value) || '(sin título)';
    const doi = doiPropio(preferido['external-ids']) ?? doiPropio(grupo['external-ids']);

    if (!doi) {
      omitidas.push({ titulo, motivo: 'sin DOI' });
      continue;
    }
    // Un grupo puede reunir varias versiones: basta con que alguna ya esté en el sitio.
    const todos = [doi, ...resumenes.map((r) => doiPropio(r['external-ids']))].filter(Boolean);
    if (todos.some((d) => vistos.has(d.toLowerCase()))) {
      omitidas.push({ titulo, doi, motivo: 'ya existe' });
      continue;
    }
    if (!TIPOS_ADMITIDOS.has(preferido.type) && !esDoiDePreprint(doi)) {
      omitidas.push({ titulo, doi, motivo: `tipo "${preferido.type}": requiere revisión` });
      continue;
    }
    for (const d of todos) vistos.add(d.toLowerCase());
    candidatas.push({ titulo, doi, preprint: preferido.type === 'preprint' || esDoiDePreprint(doi) });
  }
  return { candidatas, omitidas };
}

async function consultarOrcid(id) {
  const respuesta = await fetch(`https://pub.orcid.org/v3.0/${id}/works`, {
    headers: { Accept: 'application/vnd.orcid+json', 'User-Agent': 'sitio-academico-script' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!respuesta.ok) throw new Error(`ORCID respondió con el error ${respuesta.status}`);
  return respuesta.json();
}

async function principal(argumentos) {
  if (argumentos.some((a) => a !== '--simular')) {
    throw new Error('Uso: node scripts/importar-orcid.mjs [--simular]');
  }
  const simular = argumentos.includes('--simular');
  const { dataRoot } = carpetas();
  const perfil = leerJson(path.join(dataRoot, 'data', 'perfil.json'));
  if (perfil.error) throw new Error(`data/perfil.json: ${perfil.error}`);
  const id = /\d{4}-\d{4}-\d{4}-\d{3}[\dX]/.exec(perfil.datos.orcid ?? '')?.[0];
  if (!id) throw new Error('data/perfil.json no tiene una URL de ORCID válida');

  const publicaciones = leerPublicaciones(dataRoot);
  const ilegible = publicaciones.find((p) => p.error);
  if (ilegible) throw new Error(`content/publicaciones/${ilegible.archivo}: ${ilegible.error}`);

  const { candidatas, omitidas } = seleccionarCandidatas(
    await consultarOrcid(id),
    publicaciones.map((p) => p.datos.doi).filter(Boolean),
  );

  const creadas = [];
  for (const { doi, titulo, preprint } of candidatas) {
    try {
      const ficha = fichaDesdeCrossref(await consultarCrossref(doi), doi, { preprint });
      if (!ficha.autores.some((a) => esNombrePropio(a, perfil.datos.nombres_publicacion ?? []))) {
        omitidas.push({ titulo, doi, motivo: 'su firma no figura entre los autores: revisar' });
        continue;
      }
      if (!simular) {
        const destino = path.join(dataRoot, 'content', 'publicaciones', nombreArchivo(doi));
        mkdirSync(path.dirname(destino), { recursive: true });
        writeFileSync(destino, `${JSON.stringify(ficha, null, 2)}\n`, { flag: 'wx' });
      }
      creadas.push(ficha);
    } catch (error) {
      omitidas.push({ titulo, doi, motivo: error.message });
    }
  }

  console.log(`\n${simular ? 'Candidatas (simulación)' : 'Candidatas creadas con visible: false'}: ${creadas.length}`);
  for (const f of creadas) console.log(`  + ${f.anio} [${f.tipo}] ${f.doi} — ${f.titulo}`);
  console.log(`\nOmitidas: ${omitidas.length}`);
  for (const o of omitidas) console.log(`  - ${o.motivo} — ${o.doi ? `${o.doi} — ` : ''}${o.titulo}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal(process.argv.slice(2)).catch((error) => {
    console.error(`\n✗ ${error.message}`);
    process.exitCode = 1;
  });
}
