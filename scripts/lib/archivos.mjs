/** Lectura de los archivos de contenido, compartida por los scripts. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** Carpetas configurables para poder trabajar sobre copias temporales. */
export function carpetas(env = process.env) {
  return {
    dataRoot: path.resolve(env.DATA_ROOT || './src'),
    publicDir: path.resolve(env.PUBLIC_DIR || './public'),
  };
}

/** Devuelve `{ datos }` o `{ error }`; nunca lanza. */
export function leerJson(ruta) {
  if (!existsSync(ruta)) return { error: 'el archivo no existe' };
  const contenido = readFileSync(ruta, 'utf8');
  if (contenido.charCodeAt(0) === 0xfeff) {
    return { error: 'empieza con una marca BOM; guárdelo como UTF-8 sin BOM' };
  }
  try {
    return { datos: JSON.parse(contenido) };
  } catch (error) {
    return { error: `JSON mal escrito (${error.message})` };
  }
}

/** Todos los JSON de publicaciones, con la misma búsqueda que el sitio (incluye subcarpetas). */
export function leerPublicaciones(dataRoot) {
  const base = path.join(dataRoot, 'content', 'publicaciones');
  if (!existsSync(base)) return [];
  return readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.json'))
    .map((e) => {
      const ruta = path.join(e.parentPath, e.name);
      return { archivo: path.relative(base, ruta).replaceAll('\\', '/'), ruta, ...leerJson(ruta) };
    })
    .sort((a, b) => a.archivo.localeCompare(b.archivo));
}
