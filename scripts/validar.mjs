/**
 * Comprobaciones que los esquemas de Astro no cubren (o que Astro solo avisa sin
 * detener la compilación). Se ejecuta antes de `astro build`.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { carpetas, leerJson, leerPublicaciones } from './lib/archivos.mjs';

const FORMATO_DOI = /^10\.\d{4,9}\/\S+$/;
const FORMATO_FECHA = /^\d{4}(-(0[1-9]|1[0-2]))?$/;
const FORMATO_ID = /^[a-z0-9-]+$/;

const ausente = (v) => v === undefined || v === null || v === '';
const esObjeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `fin` anterior a `inicio`. Si a alguna le falta el mes, solo se comparan los años. */
function esAnterior(fin, inicio) {
  const largo = Math.min(fin.length, inicio.length);
  return fin.slice(0, largo) < inicio.slice(0, largo);
}

/**
 * Comprueba que el archivo exista distinguiendo mayúsculas: Windows no las
 * distingue, pero el servidor donde se publica el sitio sí.
 */
function existeExacto(publicDir, ruta) {
  const partes = ruta.split('/').filter(Boolean);
  if (partes.length === 0 || partes.includes('..') || partes.includes('.')) return false;
  let actual = publicDir;
  for (const [indice, parte] of partes.entries()) {
    let entradas;
    try {
      entradas = readdirSync(actual, { withFileTypes: true });
    } catch {
      return false;
    }
    const entrada = entradas.find((e) => e.name.normalize('NFC') === parte.normalize('NFC'));
    if (!entrada) return false;
    if (indice === partes.length - 1) return entrada.isFile();
    actual = path.join(actual, entrada.name);
  }
  return false;
}

export function validar({ dataRoot, publicDir } = carpetas()) {
  const errores = [];
  const anotar = (lugar, mensaje) => errores.push(`${lugar}: ${mensaje}`);

  const comprobarArchivo = (lugar, campo, valor) => {
    if (ausente(valor)) return;
    if (typeof valor !== 'string' || !valor.startsWith('/')) {
      anotar(lugar, `«${campo}» debe ser una ruta que empiece por "/" (por ejemplo /documentos/archivo.pdf)`);
    } else if (!existeExacto(publicDir, valor)) {
      anotar(lugar, `«${campo}» apunta a "${valor}", que no existe en la carpeta pública (revise también las mayúsculas)`);
    }
  };

  const abrir = (nombre, esperado, comprobar) => {
    const lugar = `data/${nombre}`;
    const { datos, error } = leerJson(path.join(dataRoot, 'data', nombre));
    if (error) return anotar(lugar, error);
    if (!comprobar(datos)) return anotar(lugar, `debe contener ${esperado}`);
    return datos;
  };

  const perfil = abrir('perfil.json', 'un objeto', esObjeto);
  if (perfil) {
    comprobarArchivo('data/perfil.json', 'foto', perfil.foto);
    comprobarArchivo('data/perfil.json', 'cv_pdf', perfil.cv_pdf);
  }

  abrir('cv.json', 'un objeto', esObjeto);

  const trayectoria = abrir('trayectoria.json', 'una lista', Array.isArray);
  if (trayectoria) {
    const ids = new Set();
    for (const [indice, hito] of trayectoria.entries()) {
      if (!esObjeto(hito)) {
        anotar('data/trayectoria.json', `la entrada ${indice + 1} no es un objeto`);
        continue;
      }
      const lugar = `data/trayectoria.json, «${hito.id || `entrada ${indice + 1}`}»`;

      if (typeof hito.id !== 'string' || !FORMATO_ID.test(hito.id)) {
        anotar(lugar, '«id» es obligatorio y solo admite a-z, 0-9 y guiones');
      } else if (ids.has(hito.id)) {
        anotar(lugar, `identificador repetido: "${hito.id}"`);
      } else {
        ids.add(hito.id);
      }

      const fechaValida = (v) => typeof v === 'string' && FORMATO_FECHA.test(v);
      if (!fechaValida(hito.inicio)) anotar(lugar, '«inicio» es obligatorio, con formato AAAA o AAAA-MM');
      if (!ausente(hito.fin)) {
        if (!fechaValida(hito.fin)) anotar(lugar, '«fin» debe tener formato AAAA o AAAA-MM');
        else if (fechaValida(hito.inicio) && esAnterior(hito.fin, hito.inicio)) {
          anotar(lugar, `«fin» (${hito.fin}) es anterior a «inicio» (${hito.inicio})`);
        }
        if (hito.actual === true) anotar(lugar, 'está marcado como actual y a la vez tiene «fin»');
      }
    }

    const principales = trayectoria.filter((h) => h?.principal === true);
    if (principales.length !== 1) {
      const cuales = principales.map((h) => h.id).join(', ');
      anotar(
        'data/trayectoria.json',
        `debe haber exactamente un cargo principal y hay ${principales.length}${cuales ? ` (${cuales})` : ''}`,
      );
    } else if (principales[0].visible !== true) {
      anotar('data/trayectoria.json', `el cargo principal «${principales[0].id}» tiene que estar visible`);
    }
  }

  const publicaciones = leerPublicaciones(dataRoot);
  const dois = new Map();
  for (const { archivo, datos, error } of publicaciones) {
    const lugar = `content/publicaciones/${archivo}`;
    if (error) {
      anotar(lugar, error);
      continue;
    }
    if (!esObjeto(datos)) {
      anotar(lugar, 'debe contener un objeto');
      continue;
    }
    if (typeof datos.doi !== 'string' || !FORMATO_DOI.test(datos.doi)) {
      anotar(lugar, `DOI no válido: "${datos.doi ?? ''}". Escríbalo como 10.xxxx/..., sin https://`);
    } else {
      const clave = datos.doi.toLowerCase();
      if (dois.has(clave)) anotar(lugar, `DOI repetido: ${datos.doi} ya está en ${dois.get(clave)}`);
      else dois.set(clave, archivo);
    }
    comprobarArchivo(lugar, 'pdf', datos.pdf);
  }

  return {
    errores,
    totales: { publicaciones: publicaciones.length, trayectoria: trayectoria?.length ?? 0 },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { errores, totales } = validar();
  if (errores.length > 0) {
    console.error(`\nLa validación encontró ${errores.length} problema(s):\n`);
    for (const error of errores) console.error(`  ✗ ${error}`);
    console.error('\nNo se compiló el sitio.\n');
    process.exit(1);
  }
  console.log(
    `Validación correcta: ${totales.publicaciones} publicaciones y ${totales.trayectoria} entradas de trayectoria.`,
  );
}
