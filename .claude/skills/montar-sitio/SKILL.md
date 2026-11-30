---
name: montar-sitio
description: Crea la base Astro, los esquemas, los datos iniciales y la configuración del CMS según BRIEF.md.
disable-model-invocation: true
---

1. Lee BRIEF.md (secciones 2 a 8 y Anexo A).
2. Crea package.json y la estructura a mano (la carpeta no está vacía). Instala astro@^7, flag-icons,
   las dos fuentes @fontsource-variable y, para desarrollo, @playwright/test y las herramientas de tipos.
3. Escribe content.config.ts, los JSON del Anexo A, scripts/validar.mjs, doi.mjs, importar-orcid.mjs,
   .pages.yml, deploy.yml y las páginas mínimas. Añade .gitkeep en public/documentos y public/imagenes.
4. Contrasta .pages.yml con https://pagescms.org/docs/ y anota cualquier cambio.
5. Ejecuta npm run build y corrige hasta que pase. No hagas push.
