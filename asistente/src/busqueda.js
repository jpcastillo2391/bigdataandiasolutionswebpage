// Búsqueda por significado: cada fragmento es un vector int8 de DIM componentes.
export const DIM = 1024; // dimensión de bge-m3

/** Escala cada vector a int8. La similitud coseno no depende de la escala, así que no hace falta guardarla. */
export function quantize(vectors) {
  const out = new Int8Array(vectors.length * DIM);
  vectors.forEach((v, row) => {
    if (v.length !== DIM) throw new Error(`Vector de ${v.length} componentes; se esperaban ${DIM}`);
    let max = 0;
    for (const x of v) max = Math.max(max, Math.abs(x));
    const scale = max ? 127 / max : 0;
    for (let i = 0; i < DIM; i++) out[row * DIM + i] = Math.round(v[i] * scale);
  });
  return out;
}

/** Los `k` fragmentos más parecidos a la consulta entre todos los documentos: [{doc, chunk, score}]. */
export function topK(query, docs, k) {
  const norm = Math.hypot(...query) || 1;
  const hits = [];
  docs.forEach(({vectors}, doc) => {
    for (let chunk = 0; chunk * DIM < vectors.length; chunk++) {
      let dot = 0, sq = 0;
      for (let i = 0, p = chunk * DIM; i < DIM; i++, p++) {
        dot += query[i] * vectors[p];
        sq += vectors[p] * vectors[p];
      }
      hits.push({doc, chunk, score: sq ? dot / (norm * Math.sqrt(sq)) : 0});
    }
  });
  return hits.sort((a, b) => b.score - a.score).slice(0, k);
}
