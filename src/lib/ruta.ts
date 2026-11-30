/**
 * Funciones puras para la ruta entre países y los identificadores.
 * También las usan las pruebas de Node: solo sintaxis de TypeScript borrable.
 */

interface HitoRuta<P extends string> {
  pais: P;
  tipo: string;
  inicio: string;
  fin?: string;
  actual?: boolean;
}

export interface Parada<P extends string> {
  pais: P;
  desde: number;
  /** `null` si sigue vigente. */
  hasta: number | null;
  /** Países con cargos o formación; los demás son ramas secundarias. */
  principal: boolean;
}

const anio = (fecha: string) => Number(fecha.slice(0, 4));

/** Una parada por país, en orden de llegada. */
export function calcularRuta<P extends string>(hitos: readonly HitoRuta<P>[]): Parada<P>[] {
  const paradas = new Map<P, Parada<P>>();
  for (const h of hitos) {
    const fin = h.actual ? null : anio(h.fin || h.inicio);
    const previa = paradas.get(h.pais);
    const principal = h.tipo === 'cargo' || h.tipo === 'formacion';
    if (!previa) {
      paradas.set(h.pais, { pais: h.pais, desde: anio(h.inicio), hasta: fin, principal });
      continue;
    }
    previa.desde = Math.min(previa.desde, anio(h.inicio));
    previa.hasta = previa.hasta === null || fin === null ? null : Math.max(previa.hasta, fin);
    previa.principal ||= principal;
  }
  return [...paradas.values()].sort((a, b) => a.desde - b.desde || Number(b.principal) - Number(a.principal));
}

export function periodoParada({ desde, hasta }: { desde: number; hasta: number | null }): string {
  if (hasta === null) return `desde ${desde}`;
  return hasta === desde ? `${desde}` : `${desde}–${hasta}`;
}

export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .map((palabra) => palabra[0]?.toUpperCase())
    .join('')
    .slice(0, 3);
}

export interface Identificador {
  nombre: string;
  url: string;
  valor: string;
}

/** Texto legible para cada perfil externo, sacado de su propia URL. */
export function identificadores(perfil: { orcid?: string; scopus?: string; google_scholar?: string }): Identificador[] {
  const lista: Identificador[] = [];
  if (perfil.orcid) {
    const id = /\d{4}-\d{4}-\d{4}-\d{3}[\dX]/.exec(perfil.orcid)?.[0];
    lista.push({ nombre: 'ORCID', url: perfil.orcid, valor: id ?? 'Ver perfil' });
  }
  if (perfil.scopus) {
    const id = /authorId=(\d+)/i.exec(perfil.scopus)?.[1];
    lista.push({ nombre: 'Scopus', url: perfil.scopus, valor: id ? `Author ID ${id}` : 'Ver perfil' });
  }
  if (perfil.google_scholar) {
    lista.push({ nombre: 'Google Scholar', url: perfil.google_scholar, valor: 'Ver perfil' });
  }
  return lista;
}
