// Downloads the Whisper speech-to-text model into public/ so the app can serve it from its own
// origin. Runs before `dev` and `build`; files already present are only re-verified.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REVISION = '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c';
const SOURCE = `https://huggingface.co/onnx-community/whisper-base/resolve/${REVISION}`;
// The folder name carries the revision so a new model never collides with a cached one.
// Keep it in step with SPEECH_MODEL_ID in src/engines/transcribe.ts.
const TARGET = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  `../public/models/whisper-base-${REVISION.slice(0, 8)}`
);

const FILES = {
  'config.json': 'f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b',
  'generation_config.json': '61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0',
  'preprocessor_config.json': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d',
  'tokenizer.json': '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566',
  'tokenizer_config.json': '2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573',
  'onnx/encoder_model_quantized.onnx': '5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46',
  'onnx/decoder_model_merged_quantized.onnx': 'fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b',
};

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

for (const [name, expected] of Object.entries(FILES)) {
  const target = path.join(TARGET, name);
  const existing = await readFile(target).catch(() => null);
  if (existing && sha256(existing) === expected) continue;

  console.log(`Downloading speech model file ${name}…`);
  const response = await fetch(`${SOURCE}/${name}`);
  if (!response.ok) throw new Error(`Could not download ${name}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  const actual = sha256(data);
  if (actual !== expected) throw new Error(`Checksum mismatch for ${name}: got ${actual}`);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(`${target}.part`, data);
  await rename(`${target}.part`, target);
}
