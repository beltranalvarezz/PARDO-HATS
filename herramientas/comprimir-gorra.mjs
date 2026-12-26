// Comprime 3d/gorra-cruda.glb (lo que exporta Blender) en 3d/gorra.glb, que es lo que carga la web.
// Necesita, una sola vez:  npm install --prefix herramientas/.cache @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { statSync } from "node:fs";
const pide = createRequire(new URL("./.cache/package.json", import.meta.url));
const trae = (n) => import(pathToFileURL(pide.resolve(n)).href);
const { NodeIO } = await trae("@gltf-transform/core");
const { EXTMeshoptCompression, KHRMeshQuantization } = await trae("@gltf-transform/extensions");
const { quantize, reorder, weld } = await trae("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = await trae("meshoptimizer");
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const aqui = (r) => decodeURIComponent(new URL("../" + r, import.meta.url).pathname).replace(/^\/([A-Z]:)/i, "$1");
const doc = await io.read(aqui("3d/gorra-cruda.glb"));
await doc.transform(weld(), reorder({ encoder: MeshoptEncoder }),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 8, quantizeGeneric: 10 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(aqui("3d/gorra.glb"), doc);
console.log("3d/gorra.glb", (statSync(aqui("3d/gorra.glb")).size / 1024).toFixed(0), "KB");
