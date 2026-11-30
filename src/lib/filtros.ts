/**
 * Funciones puras sobre publicaciones. También las usan los scripts de Node,
 * así que solo admiten sintaxis de TypeScript que se pueda borrar sin compilar.
 */
export function normalizarTexto(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** "Apellido, Nombre" y "Nombre Apellido" producen la misma clave. */
export function claveNombre(nombre: string): string {
  const [apellido = '', ...resto] = nombre.split(',');
  const directo = resto.length ? `${resto.join(' ')} ${apellido}` : apellido;
  return normalizarTexto(directo).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function esNombrePropio(autor: string, variantes: readonly string[]): boolean {
  const clave = claveNombre(autor);
  return variantes.some((variante) => claveNombre(variante) === clave);
}

export function esPrimerAutor(autores: readonly string[], variantes: readonly string[]): boolean {
  const primero = autores[0];
  return primero !== undefined && esNombrePropio(primero, variantes);
}

/** Agrupa por año, del más reciente al más antiguo. */
export function agruparPorAnio<T extends { anio: number }>(elementos: readonly T[]): [number, T[]][] {
  const grupos = new Map<number, T[]>();
  for (const elemento of elementos) {
    grupos.set(elemento.anio, [...(grupos.get(elemento.anio) ?? []), elemento]);
  }
  return [...grupos].sort(([a], [b]) => b - a);
}
