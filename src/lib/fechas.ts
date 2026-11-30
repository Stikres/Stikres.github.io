const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "2013-04" → "abr 2013"; "2013" → "2013". */
export function formatearFecha(fecha: string): string {
  const [anio, mes] = fecha.split('-');
  return mes ? `${MESES[Number(mes) - 1]} ${anio}` : `${anio}`;
}

/**
 * Sin `fin` y sin `actual` solo se muestra el inicio: la fecha de término
 * no está confirmada y no se debe dar a entender que sigue vigente.
 */
export function formatearPeriodo({ inicio, fin, actual }: { inicio: string; fin?: string; actual?: boolean }): string {
  if (actual) return `${formatearFecha(inicio)} – actualidad`;
  if (!fin || fin === inicio) return formatearFecha(inicio);
  return `${formatearFecha(inicio)} – ${formatearFecha(fin)}`;
}

export function fechaLarga(fecha: Date): string {
  return new Intl.DateTimeFormat('es-CL', { dateStyle: 'long', timeZone: 'America/Santiago' }).format(fecha);
}
