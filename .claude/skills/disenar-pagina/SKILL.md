---
name: disenar-pagina
description: Diseña y construye una página del sitio (inicio, cv o publicaciones) siguiendo la sección 5 de BRIEF.md.
argument-hint: "[inicio|cv|publicaciones]"
---

Página: $ARGUMENTS

1. Lee BRIEF.md, secciones 4, 5 y 6. Si existe la skill frontend-design, úsala.
2. Construye la página con los componentes y datos reales.
3. Revisa a 360 px y 1440 px con capturas de Playwright y míralas antes de dar el trabajo por hecho.
4. Comprueba teclado, contraste, movimiento reducido y uso sin JavaScript.
5. cv: genera el PDF A4 con page.pdf, revisa cortes y elementos ocultos.
   publicaciones: prueba filtros combinados, URL y enlaces DOI.
6. Escribe las pruebas de la página y ejecuta npm run build.
