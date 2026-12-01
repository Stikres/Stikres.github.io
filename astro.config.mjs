// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://dilierolivera.github.io',
  // Las dos variables permiten compilar sobre copias temporales en las pruebas.
  publicDir: process.env.PUBLIC_DIR || './public',
  cacheDir: process.env.CACHE_DIR || './node_modules/.astro',
});
