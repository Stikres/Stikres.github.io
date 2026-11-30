---
name: agregar-publicacion
description: Añade una publicación a partir de su DOI, con metadatos verificados en Crossref.
argument-hint: "[doi]"
---

DOI: $ARGUMENTS

1. Normaliza el DOI y comprueba que no exista.
2. Ejecuta node scripts/doi.mjs con ese DOI. Si Crossref no responde o no lo encuentra, detente; no completes de memoria.
3. Comprueba que Dilier Olivera Viciedo figure entre los autores; si no, pregunta.
4. Propón temas. Deja correspondencia en false salvo confirmación.
5. Deja visible en false, muestra la ficha y pide aprobación antes de activarla.
6. Ejecuta npm run build.
