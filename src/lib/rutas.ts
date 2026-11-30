/** Construye todas las rutas internas (páginas y archivos) respetando la ruta base del sitio. */
export function conBase(ruta: string, base: string = import.meta.env.BASE_URL): string {
  if (/^(https?:|mailto:|#)/i.test(ruta)) return ruta;
  return encodeURI(`${base.replace(/\/$/, '')}/${ruta.replace(/^\//, '')}`);
}

export function enlaceDoi(doi: string): string {
  return `https://doi.org/${encodeURI(doi).replace(/#/g, '%23').replace(/\?/g, '%3F')}`;
}
