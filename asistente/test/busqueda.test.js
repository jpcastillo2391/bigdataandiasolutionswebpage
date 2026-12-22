import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DIM, quantize, topK} from '../src/busqueda.js';

const vector = (...values) => Float32Array.from({length: DIM}, (_, i) => values[i] ?? 0);

test('ordena por parecido sin importar la escala ni el documento', () => {
  const docs = [
    {vectors: quantize([vector(0, 1), vector(1, 1)])},
    {vectors: quantize([vector(.001, 0)])},
  ];
  const hits = topK(vector(5, 0), docs, 2);
  assert.deepEqual(hits.map(h => [h.doc, h.chunk]), [[1, 0], [0, 1]]);
  assert.ok(Math.abs(hits[0].score - 1) < 1e-6 && Math.abs(hits[1].score - Math.SQRT1_2) < 1e-6);
});

test('tolera documentos vacíos y vectores nulos', () => {
  assert.deepEqual(topK(vector(1), [{vectors: new Int8Array(0)}], 5), []);
  assert.equal(topK(vector(1), [{vectors: quantize([vector()])}], 5)[0].score, 0);
});

test('rechaza vectores de otra dimensión', () => {
  assert.throws(() => quantize([[1, 2, 3]]), /1024/);
});
