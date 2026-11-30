/** Convierte los metadatos de Crossref en la ficha de una publicación. No completa nada de memoria. */

const FORMATO_DOI = /^10\.\d{4,9}\/\S+$/;
/** Research Square y SSRN. */
const PREFIJOS_PREPRINT = ['10.21203/', '10.2139/'];
const ETIQUETAS =
  /<\/?(?:i|b|u|em|strong|sub|sup|inf|sc|scp|small|span|br|italic|bold|math|mi|mn|mo|mrow|msub|msup|tex-math|(?:mml|jats):[\w-]+)\b[^<>]*>/gi;
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—' };

export function normalizarDoi(entrada) {
  let doi = String(entrada ?? '').trim();
  if (/^https?:\/\/(dx\.)?doi\.org\//i.test(doi)) {
    doi = decodeURIComponent(doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''));
  }
  doi = doi.replace(/^doi:\s*/i, '');
  if (!FORMATO_DOI.test(doi)) throw new Error(`DOI no válido: "${entrada ?? ''}"`);
  return doi;
}

export const esDoiDePreprint = (doi) => PREFIJOS_PREPRINT.some((p) => doi.toLowerCase().startsWith(p));

export function nombreArchivo(doi) {
  return `${doi.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}.json`;
}

function decodificar(texto) {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (todo, codigo) => {
    if (codigo[0] !== '#') return ENTIDADES[codigo.toLowerCase()] ?? todo;
    const numero = codigo[1].toLowerCase() === 'x' ? parseInt(codigo.slice(2), 16) : Number(codigo.slice(1));
    return numero <= 0x10ffff ? String.fromCodePoint(numero) : todo;
  });
}

/** Quita las etiquetas HTML o MathML que traen algunos títulos. */
export function limpiarTexto(texto) {
  return decodificar(String(texto ?? ''))
    .replace(/\s*\n\s*(?=<\/?su[bp]\b)/gi, '')
    .replace(/(<su[bp]\b[^<>]*>)\s*\n\s*/gi, '$1')
    .replace(ETIQUETAS, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `null` si el tipo necesita revisión manual (congresos, datos, informes…). */
export function tipoDePublicacion(obra, doi) {
  if (esDoiDePreprint(doi) || obra.type === 'posted-content') return 'preprint';
  if (obra.type === 'book-chapter') return 'capitulo';
  if (obra.type === 'journal-article') {
    return /^editorial\b/i.test(limpiarTexto(obra.title?.[0])) ? 'editorial' : 'articulo';
  }
  return null;
}

export function fichaDesdeCrossref(obra, doi, { preprint = false } = {}) {
  const tipo = preprint ? 'preprint' : tipoDePublicacion(obra, doi);
  if (!tipo) throw new Error(`el tipo "${obra.type}" de Crossref requiere revisión manual`);

  const fechas = [
    obra['published-print'],
    obra['journal-issue']?.['published-print'],
    obra['published-online'],
    obra.published,
    obra.issued,
    obra.posted,
  ];
  const anio = fechas.map((f) => f?.['date-parts']?.[0]?.[0]).find(Number.isInteger);

  const revistas = obra['container-title'] ?? [];
  // En los capítulos, Crossref puede listar primero la colección y al final el libro.
  const contenedor = tipo === 'capitulo' ? revistas.at(-1) : revistas[0];
  const fuente = limpiarTexto(
    contenedor ??
      (tipo === 'preprint' ? obra.institution?.[0]?.name ?? obra['group-title'] ?? obra.publisher : ''),
  );

  const autores = (obra.author ?? [])
    .map((a) => limpiarTexto(a.family ? [a.family, a.given].filter(Boolean).join(', ') : a.name))
    .filter(Boolean);
  const titulo = limpiarTexto(obra.title?.[0]);

  const faltan = Object.entries({ título: titulo, autores: autores.length, año: anio, 'revista o libro': fuente })
    .filter(([, valor]) => !valor)
    .map(([campo]) => campo);
  if (faltan.length) throw new Error(`Crossref no entrega: ${faltan.join(', ')}`);

  const opcionales = {
    volumen: obra.volume,
    numero: obra.issue ?? obra['journal-issue']?.issue,
    paginas: obra.page ?? obra['article-number'],
  };

  return {
    doi,
    titulo,
    autores,
    anio,
    tipo,
    fuente,
    ...Object.fromEntries(Object.entries(opcionales).filter(([, valor]) => valor)),
    temas: [],
    correspondencia: false,
    destacada: false,
    incluir_en_cv: true,
    visible: false,
  };
}

export async function consultarCrossref(doi) {
  let respuesta;
  try {
    respuesta = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'sitio-academico-script' },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    throw new Error(`Crossref no responde (${error.message})`);
  }
  if (respuesta.status === 404) throw new Error('Crossref no encuentra ese DOI');
  if (!respuesta.ok) throw new Error(`Crossref respondió con el error ${respuesta.status}`);
  return (await respuesta.json()).message;
}
