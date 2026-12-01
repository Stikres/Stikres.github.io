/**
 * Esquemas y validación de todo el contenido editable.
 * Si cambia un esquema: actualizar .pages.yml, scripts/validar.mjs y las pruebas.
 */
import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ICONOS, NIVELES, PAISES, TEMAS, TIPOS_PUBLICACION, TIPOS_TRAYECTORIA } from './lib/catalogos.ts';

const raizDatos = path.resolve(process.env.DATA_ROOT || './src');
const enDatos = (ruta: string) => pathToFileURL(path.join(raizDatos, ruta));

/** El CMS puede guardar campos vacíos como "" o null: se tratan como ausentes. */
const vacio = (v: unknown) => v === '' || v === null;
const opcional = <T extends z.ZodType>(s: T) =>
  z.preprocess((v) => (vacio(v) ? undefined : v), s.optional());
const lista = <T extends z.ZodType>(s: T) =>
  z.preprocess(
    (v) => (v === undefined || vacio(v) ? [] : Array.isArray(v) ? v.filter((x) => !vacio(x)) : v),
    z.array(s),
  );
/** Un interruptor sin marcar equivale a "no": nada se publica por omisión. */
const siNo = z.preprocess((v) => (vacio(v) ? undefined : v), z.boolean().default(false));

const texto = z.string().trim().min(1, 'No puede estar vacío');
const fecha = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/, 'La fecha debe ser AAAA o AAAA-MM');
const doi = z.string().regex(/^10\.\d{4,9}\/\S+$/, 'DOI no válido: use 10.xxxx/..., sin https://');
const enlace = z.url({ protocol: /^https?$/, error: 'Debe ser una URL que empiece por http:// o https://' });
const rutaPdf = z.string().regex(/^\/documentos\/[^?#]+\.pdf$/i, 'Debe ser un PDF de /documentos/');
const rutaImagen = z
  .string()
  .regex(/^\/imagenes\/[^?#]+\.(avif|gif|jpe?g|png|svg|webp)$/i, 'Debe ser una imagen de /imagenes/');

/** Convierte un archivo con un solo objeto en una colección de una entrada. */
const objetoUnico = (id: string) => (contenido: string) => [{ ...JSON.parse(contenido), id }];

const perfil = defineCollection({
  loader: file(enDatos('data/perfil.json').href, { parser: objetoUnico('perfil') }),
  schema: z.object({
    nombre: texto,
    nombres_publicacion: lista(texto).pipe(z.array(z.string()).min(1)),
    titular: texto,
    biografia: texto,
    foto: opcional(rutaImagen),
    correo: opcional(z.email('Correo no válido')),
    cv_pdf: opcional(rutaPdf),
    orcid: opcional(enlace),
    scopus: opcional(enlace),
    google_scholar: opcional(enlace),
    idiomas: lista(texto).pipe(z.array(z.string()).min(1)),
    lineas: lista(
      z.object({
        titulo: texto,
        descripcion: opcional(texto),
        icono: opcional(z.enum(ICONOS)),
      }),
    ),
  }),
});

const trayectoria = defineCollection({
  loader: file(enDatos('data/trayectoria.json').href),
  schema: z.object({
    id: z.string().regex(/^[a-z0-9-]+$/, 'El identificador solo admite a-z, 0-9 y guiones'),
    tipo: z.enum(TIPOS_TRAYECTORIA),
    titulo: texto,
    institucion: texto,
    sigla: opcional(texto),
    ciudad: opcional(texto),
    descripcion: opcional(texto),
    enlace: opcional(enlace),
    pais: z.enum(PAISES),
    inicio: fecha,
    fin: opcional(fecha),
    actual: siNo,
    principal: siNo,
    en_linea_de_tiempo: siNo,
    visible: siNo,
  }),
});

const publicaciones = defineCollection({
  // El id es la ruta del archivo: así dos nombres parecidos nunca se pisan entre sí.
  loader: glob({ pattern: '**/*.json', base: enDatos('content/publicaciones'), generateId: ({ entry }) => entry }),
  schema: z.object({
    doi,
    titulo: texto,
    autores: lista(texto).pipe(z.array(z.string()).min(1, 'Falta al menos un autor')),
    anio: z.number().int().min(1900).max(2100),
    tipo: z.enum(TIPOS_PUBLICACION),
    fuente: texto,
    volumen: opcional(texto),
    numero: opcional(texto),
    paginas: opcional(texto),
    temas: lista(z.enum(TEMAS)),
    correspondencia: siNo,
    pdf: opcional(rutaPdf),
    destacada: siNo,
    incluir_en_cv: siNo,
    visible: siNo,
  }),
});

const cv = defineCollection({
  loader: file(enDatos('data/cv.json').href, { parser: objetoUnico('cv') }),
  schema: z.object({
    docencia: lista(
      z.object({
        curso: texto,
        codigo: opcional(texto),
        institucion: opcional(texto),
        nivel: opcional(z.enum(NIVELES)),
        rol: opcional(texto),
        periodo: opcional(texto),
        visible: siNo,
      }),
    ),
    proyectos: lista(
      z.object({
        titulo: texto,
        rol: opcional(texto),
        financiador: opcional(texto),
        codigo: opcional(texto),
        institucion: opcional(texto),
        periodo: opcional(texto),
        descripcion: opcional(texto),
        enlace: opcional(enlace),
        visible: siNo,
      }),
    ),
    redes: lista(
      z.object({
        nombre: texto,
        codigo: opcional(texto),
        periodo: opcional(texto),
        rol: opcional(texto),
        enlace: opcional(enlace),
        visible: siNo,
      }),
    ),
    reconocimientos: lista(
      z.object({
        anio: opcional(texto),
        titulo: texto,
        entidad: opcional(texto),
        visible: siNo,
      }),
    ),
    servicio: lista(
      z.object({
        periodo: opcional(texto),
        funcion: texto,
        entidad: opcional(texto),
        visible: siNo,
      }),
    ),
  }),
});

export const collections = { perfil, trayectoria, publicaciones, cv };
