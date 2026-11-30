/** Pruebas unitarias de las funciones puras. No consultan la red ni modifican datos. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fichaDesdeCrossref, limpiarTexto, normalizarDoi, nombreArchivo } from '../../scripts/lib/crossref.mjs';
import { seleccionarCandidatas } from '../../scripts/importar-orcid.mjs';
import { validar } from '../../scripts/validar.mjs';
import { formatearPeriodo } from '../../src/lib/fechas.ts';
import { esNombrePropio, esPrimerAutor } from '../../src/lib/filtros.ts';
import { calcularRuta, identificadores, iniciales, periodoParada } from '../../src/lib/ruta.ts';

const firmas = ['Dilier Olivera Viciedo', 'Dilier Olivera-Viciedo', 'D. Olivera-Viciedo'];

test('reconoce las variantes de la firma', () => {
  for (const autor of ['Olivera-Viciedo, Dilier', 'Olivera Viciedo, Dilier', 'Viciedo, Dilier Olivera', 'Olivera-Viciedo, D.']) {
    assert.ok(esNombrePropio(autor, firmas), autor);
  }
  assert.ok(!esNombrePropio('Oliveira, Kamilla Silva', firmas));
  assert.ok(esPrimerAutor(['Olivera Viciedo, Dilier', 'Otra, Persona'], firmas));
  assert.ok(!esPrimerAutor(['Otra, Persona', 'Olivera Viciedo, Dilier'], firmas));
});

test('un periodo sin fin confirmado no se presenta como vigente', () => {
  assert.equal(formatearPeriodo({ inicio: '2022' }), '2022');
  assert.equal(formatearPeriodo({ inicio: '2023-04', actual: true }), 'abr 2023 – actualidad');
  assert.equal(formatearPeriodo({ inicio: '2013', fin: '2015' }), '2013 – 2015');
});

test('normaliza DOI y construye el nombre del archivo', () => {
  assert.equal(normalizarDoi(' https://doi.org/10.1111/ppl.12891 '), '10.1111/ppl.12891');
  assert.equal(normalizarDoi('doi: 10.1002/jsfa.10587'), '10.1002/jsfa.10587');
  assert.throws(() => normalizarDoi('11.1111/mal'), /DOI no válido/);
  assert.equal(nombreArchivo('10.1007/978-3-031-69876-7_14'), '10-1007-978-3-031-69876-7-14.json');
});

test('limpia etiquetas de los títulos sin borrar signos "<"', () => {
  assert.equal(limpiarTexto('Elevated CO\n <sub>2</sub>\n in <i>Panicum</i> &amp; soils'), 'Elevated CO2 in Panicum & soils');
  assert.equal(limpiarTexto('&lt;i&gt;Beta&lt;/i&gt; with pH < 5 and > 3'), 'Beta with pH < 5 and > 3');
});

const obra = {
  type: 'journal-article',
  title: ['Título'],
  author: [{ family: 'Apellido', given: 'Nombre' }],
  'container-title': ['Revista'],
  issued: { 'date-parts': [[2020]] },
};

test('la ficha nueva queda oculta y marca los preprints', () => {
  const ficha = fichaDesdeCrossref(obra, '10.1234/abc');
  assert.equal(ficha.visible, false);
  assert.equal(ficha.correspondencia, false);
  assert.equal(ficha.tipo, 'articulo');
  assert.ok(!('volumen' in ficha));
  assert.equal(fichaDesdeCrossref(obra, '10.21203/rs.3.rs-1/v1').tipo, 'preprint');
});

test('no completa datos que Crossref no entrega ni admite congresos', () => {
  assert.throws(() => fichaDesdeCrossref({ ...obra, author: [] }, '10.1234/abc'), /autores/);
  assert.throws(() => fichaDesdeCrossref({ ...obra, type: 'proceedings-article' }, '10.1234/abc'), /revisión manual/);
});

test('ORCID: omite sin DOI, repetidos y tipos sin revisar', () => {
  const registro = (titulo, tipo, doi, relacion = 'self') => ({
    'work-summary': [
      {
        title: { title: { value: titulo } },
        type: tipo,
        'external-ids': {
          'external-id': doi
            ? [{ 'external-id-type': 'doi', 'external-id-value': doi, 'external-id-relationship': relacion }]
            : [],
        },
      },
    ],
  });
  const { candidatas, omitidas } = seleccionarCandidatas(
    {
      group: [
        registro('<i>Nuevo</i>', 'journal-article', '10.1234/nuevo'),
        registro('Ya está', 'journal-article', '10.1234/EXISTE'),
        registro('Repetido', 'journal-article', '10.1234/NUEVO'),
        registro('Sin DOI', 'journal-article'),
        registro('Solo DOI del libro', 'book-chapter', '10.1234/libro', 'part-of'),
        registro('Congreso', 'conference-paper', '10.1234/congreso'),
        registro('SSRN', 'journal-article', '10.2139/ssrn.1'),
      ],
    },
    ['10.1234/existe'],
  );
  assert.deepEqual(candidatas, [
    { titulo: 'Nuevo', doi: '10.1234/nuevo', preprint: false },
    { titulo: 'SSRN', doi: '10.2139/ssrn.1', preprint: true },
  ]);
  assert.equal(omitidas.length, 5);
});

test('la ruta agrupa por país, en orden de llegada, y separa las ramas', () => {
  const ruta = calcularRuta([
    { pais: 'CU', tipo: 'formacion', inicio: '2003-09', fin: '2008-06' },
    { pais: 'CA', tipo: 'estancia', inicio: '2013-04', fin: '2013-08' },
    { pais: 'CU', tipo: 'cargo', inicio: '2008', fin: '2019' },
    { pais: 'CL', tipo: 'cargo', inicio: '2023-04', actual: true },
  ]);
  assert.deepEqual(ruta, [
    { pais: 'CU', desde: 2003, hasta: 2019, principal: true },
    { pais: 'CA', desde: 2013, hasta: 2013, principal: false },
    { pais: 'CL', desde: 2023, hasta: null, principal: true },
  ]);
  assert.equal(periodoParada(ruta[2]), 'desde 2023');
  assert.equal(periodoParada(ruta[1]), '2013');
});

test('identificadores legibles a partir de las URL', () => {
  assert.deepEqual(
    identificadores({
      orcid: 'https://orcid.org/0000-0002-7975-9508',
      scopus: 'https://www.scopus.com/authid/detail.uri?authorId=57194546656',
    }).map((i) => i.valor),
    ['0000-0002-7975-9508', 'Author ID 57194546656'],
  );
  assert.equal(iniciales('Dilier Olivera Viciedo'), 'DOV');
});

test('los datos reales superan la validación', () => {
  assert.deepEqual(validar().errores, []);
});
