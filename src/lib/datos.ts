/**
 * Único acceso de las páginas al contenido. Aquí se descarta todo lo marcado
 * `visible: false`, para que no llegue a HTML, impresión ni metadatos.
 */
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';

export type Perfil = CollectionEntry<'perfil'>['data'];
export type Hito = CollectionEntry<'trayectoria'>['data'];
export type Publicacion = CollectionEntry<'publicaciones'>['data'];
export type CV = CollectionEntry<'cv'>['data'];

const soloVisibles = <T extends { visible: boolean }>(elementos: T[]) => elementos.filter((e) => e.visible);

export async function obtenerPerfil(): Promise<Perfil> {
  const entrada = await getEntry('perfil', 'perfil');
  if (!entrada) throw new Error('No se pudo leer data/perfil.json');
  return entrada.data;
}

/** En orden cronológico. */
export async function obtenerTrayectoria(): Promise<Hito[]> {
  const entradas = await getCollection('trayectoria');
  return soloVisibles(entradas.map((e) => e.data)).sort((a, b) => a.inicio.localeCompare(b.inicio));
}

export async function obtenerCargoPrincipal(): Promise<Hito> {
  const principal = (await obtenerTrayectoria()).find((hito) => hito.principal);
  if (!principal) throw new Error('Falta un cargo principal visible en data/trayectoria.json');
  return principal;
}

/** De la más reciente a la más antigua. */
export async function obtenerPublicaciones(): Promise<Publicacion[]> {
  const entradas = await getCollection('publicaciones');
  return soloVisibles(entradas.map((e) => e.data)).sort(
    (a, b) => b.anio - a.anio || a.titulo.localeCompare(b.titulo, 'es'),
  );
}

export async function obtenerCV(): Promise<CV> {
  const entrada = await getEntry('cv', 'cv');
  if (!entrada) throw new Error('No se pudo leer data/cv.json');
  const { docencia, proyectos, redes, reconocimientos, servicio } = entrada.data;
  return {
    docencia: soloVisibles(docencia),
    proyectos: soloVisibles(proyectos),
    redes: soloVisibles(redes),
    reconocimientos: soloVisibles(reconocimientos),
    servicio: soloVisibles(servicio),
  };
}
