// Decode meshopt + dequantize so Godot can import the models.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [src, dst] = process.argv.slice(2);
fs.mkdirSync(dst, { recursive: true });
for (const f of fs.readdirSync(src).filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(path.join(src, f));
  await doc.transform(dequantize());
  for (const e of doc.getRoot().listExtensionsUsed()) {
    if (e instanceof EXTMeshoptCompression || e instanceof KHRMeshQuantization) e.dispose();
  }
  await io.write(path.join(dst, f), doc);
}
console.log('decoded', fs.readdirSync(dst).length, 'models');
