---
name: publicar
description: Prepara y publica el sitio en GitHub Pages, con confirmación en cada paso externo.
disable-model-invocation: true
---

1. Ejecuta npm test y npm run build. Si algo falla, detente.
2. Lista todos los archivos que se subirán y revisa que no haya datos privados, incluidos los visible:false.
3. Muestra los pendientes de la sección 11 y pide confirmación.
4. Pide el usuario de GitHub, ajusta site en astro.config.mjs y guía la creación de <usuario>.github.io.
   El usuario inicia sesión él mismo; nunca pidas contraseñas ni tokens en el chat.
5. Con autorización explícita, haz commit y push.
6. Indica: Settings > Pages > Source: GitHub Actions; conectar Pages CMS solo a este repositorio.
7. Verifica la URL publicada y entrega la lista 10.2.
