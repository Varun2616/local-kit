import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import {
  SPEECH_MODEL_ID,
  SPEECH_SAMPLE_RATE,
  SPEECH_WINDOW_SECONDS,
  appendSegments,
  findSpeech,
  readWindow,
  type RawSpeechChunk,
  type TranscribeEvent,
  type TranscribeRequest,
  type TranscriptSegment,
} from './transcribe';

/** Encoder plus decoder file size, for the loading bar. */
const MODEL_WEIGHT_BYTES = 23_201_314 + 53_693_315;

const send = (event: TranscribeEvent) => self.postMessage(event);

/** Reports how much of the model has arrived. The library's own progress option loads each file twice. */
function trackModelLoading(): void {
  const load = env.fetch;
  let bytes = 0;
  let reported = -1;
  env.fetch = async (input, init) => {
    const response = await load(input, init);
    if (!response.body || !String(input).endsWith('.onnx')) return response;
    const counter = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        const percent = Math.floor((bytes / MODEL_WEIGHT_BYTES) * 100);
        if (percent !== reported) send({ type: 'loading', ratio: Math.min(1, percent / 100) });
        reported = percent;
        controller.enqueue(chunk);
      },
    });
    return new Response(response.body.pipeThrough(counter), response);
  };
}

async function loadModel(request: TranscribeRequest): Promise<AutomaticSpeechRecognitionPipeline> {
  // Everything comes from this app's own origin; the service worker keeps it for offline use.
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = request.modelRoot;
  env.useBrowserCache = false;
  env.useWasmCache = false;
  const wasm = env.backends.onnx.wasm;
  if (!wasm) throw new Error('This browser cannot run the speech engine.');
  wasm.wasmPaths = request.wasmPaths;
  trackModelLoading();
  return pipeline('automatic-speech-recognition', SPEECH_MODEL_ID, { device: 'wasm', dtype: 'q8' });
}

/** Whisper's first predicted token names the language it hears. */
async function detectLanguage(asr: AutomaticSpeechRecognitionPipeline, audio: Float32Array): Promise<string> {
  const { input_features } = await asr.processor(audio);
  const config = asr.model.generation_config as unknown as {
    decoder_start_token_id: number;
    lang_to_id: Record<string, number>;
  };
  const output = (await asr.model.generate({
    inputs: input_features,
    decoder_input_ids: [config.decoder_start_token_id],
    max_new_tokens: 1,
    return_timestamps: false,
  } as never)) as unknown as { tolist(): bigint[][] };
  const token = Number(output.tolist()[0].at(-1));
  const match = Object.entries(config.lang_to_id).find(([, id]) => id === token);
  return match ? match[0].replace(/[<|>]/g, '') : 'en';
}

async function run(request: TranscribeRequest): Promise<void> {
  const { pcm } = request;
  const segments: TranscriptSegment[] = [];
  let position = findSpeech(pcm, 0);
  if (position >= pcm.length) return;

  const asr = await loadModel(request);
  let language = request.language;

  while (position < pcm.length) {
    const slice = pcm.subarray(position, position + SPEECH_WINDOW_SECONDS * SPEECH_SAMPLE_RATE);
    const audio = Float32Array.from(slice, (sample) => sample / 32768);
    if (!language) {
      language = await detectLanguage(asr, audio);
      send({ type: 'language', language });
    }
    const output = (await asr(audio, {
      language,
      task: request.translate ? 'translate' : 'transcribe',
      return_timestamps: true,
      // An explicit limit also stops the library from re-running each window by itself.
      max_new_tokens: 224,
    })) as { chunks?: RawSpeechChunk[] };

    const offset = position / SPEECH_SAMPLE_RATE;
    const isLast = position + slice.length >= pcm.length;
    const result = readWindow(output.chunks ?? [], slice.length / SPEECH_SAMPLE_RATE, isLast);
    appendSegments(
      segments,
      result.segments.map((s) => ({ ...s, start: s.start + offset, end: s.end + offset }))
    );
    position += Math.max(1, Math.round(result.advance * SPEECH_SAMPLE_RATE));
    // Less than half a second left cannot hold a new sentence.
    if (pcm.length - position < SPEECH_SAMPLE_RATE / 2) position = pcm.length;
    position = findSpeech(pcm, position);
    send({ type: 'progress', ratio: position / pcm.length, segments: [...segments] });
  }
}

self.onmessage = ({ data }: MessageEvent<TranscribeRequest>) => {
  run(data).then(
    () => send({ type: 'done' }),
    (e: unknown) => send({ type: 'error', message: e instanceof Error ? e.message : 'Transcription failed.' })
  );
};
