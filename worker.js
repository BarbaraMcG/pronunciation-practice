// Speech recognition in the browser: Whisper (OpenAI, MIT licence) through Transformers.js.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.3.3';
env.allowLocalModels = false;
let asr;
const load = () => asr ??= pipeline('automatic-speech-recognition', 'Xenova/whisper-base.en', {
  dtype: 'q8', device: 'wasm',
  progress_callback: p => { if (p.status === 'progress') postMessage({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total }); }
}).catch(e => { asr = null; throw e; });
onmessage = async ({ data }) => {
  try {
    const run = await load();
    postMessage({ type: 'ready' });
    const out = await run(data.audio, data.audio.length > 29 * 16000 ? { chunk_length_s: 30, stride_length_s: 5 } : {});
    postMessage({ type: 'result', id: data.id, text: out.text });
  } catch (e) { postMessage({ type: 'error', id: data.id, message: String(e?.message || e) }); }
};
