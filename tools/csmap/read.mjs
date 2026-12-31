/** Every triangle of a plain GLB (one node, no transform), corner after corner. */
export function readTriangles(file) {
  const n = file.readUInt32LE(12), doc = JSON.parse(file.subarray(20, 20 + n).toString()), data = file.subarray(28 + n), out = [];
  const place = (i) => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView]; return { a, at: (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride }; };
  for (const mesh of doc.meshes) for (const p of mesh.primitives) {
    const pos = place(p.attributes.POSITION), ix = place(p.indices), wide = ix.a.componentType === 5125 ? 4 : 2;
    for (let i = 0; i < ix.a.count; i++) {
      const q = pos.at + (wide === 4 ? data.readUInt32LE(ix.at + i * 4) : data.readUInt16LE(ix.at + i * 2)) * (pos.stride ?? 12);
      out.push(data.readFloatLE(q), data.readFloatLE(q + 4), data.readFloatLE(q + 8));
    }
  }
  return new Float32Array(out);
}

/** The name of the material on each of those triangles. */
export function readSurfaces(file) {
  const doc = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()), out = [];
  for (const mesh of doc.meshes) for (const p of mesh.primitives) for (let i = 0; i < doc.accessors[p.indices].count / 3; i++) out.push(doc.materials[p.material].name);
  return out;
}
