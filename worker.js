// Finds the sounds in a recording, on this device. Model: HuBERT phoneme model by Peacockery, exported by ron-jo (Apache 2.0).
import * as ort from 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.wasm.min.mjs';
import { phonemize } from 'https://cdn.jsdelivr.net/npm/phonemizer@1.2.1/dist/phonemizer.js';
import { target, score, fit } from './assess.js?v=7';
import { readings } from './numbers.js?v=1';
ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
ort.env.wasm.numThreads = 1;
const URL_ = 'https://huggingface.co/ron-jo/hubert-base-phoneme-en-onnx/resolve/main/hubert_phoneme_int8.onnx', SIZE = 121921968;
const model = async () => {
  let cache = null; try { cache = await caches.open('pronunciation-model-1'); const hit = await cache.match(URL_); if (hit) { const b = await hit.arrayBuffer(); if (b.byteLength === SIZE) return b; await cache.delete(URL_); } } catch {}
  const r = await fetch(URL_); if (!r.ok) throw Error('download ' + r.status);
  const buf = new Uint8Array(SIZE), rd = r.body.getReader(); let n = 0, last = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; if (n + value.length > SIZE) throw Error('model changed'); buf.set(value, n); n += value.length; if (n - last > 1e6) { last = n; postMessage({ type: 'progress', part: n / SIZE }); } }
  if (n !== SIZE) throw Error('download incomplete');
  try { await cache?.put(URL_, new Response(buf)); } catch {}
  return buf.buffer; };
let ses; const load = () => ses ??= model().then(b => ort.InferenceSession.create(b, { executionProviders: ['wasm'] })).catch(e => { ses = null; throw e; });
const strip = w => w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
const SMALL = { of: 'əv', the: 'ðə', and: 'ən', a: 'ə', oh: 'ˈəʊ' };
// One check at a time: overlapping runs can stall the model.
let queue = Promise.resolve();
onmessage = ({ data }) => { queue = queue.then(() => check(data)); };
const check = async data => {
  try {
    const s = await load(); postMessage({ type: 'ready' });
    const x = data.audio; let m = 0, v = 0; for (const q of x) m += q; m /= x.length; for (const q of x) v += (q - m) ** 2; v = Math.sqrt(v / x.length + 1e-7);
    const y = x.map(q => (q - m) / v), out = await s.run({ input_values: new ort.Tensor('float32', y, [1, y.length]) });
    const [, T, D] = out.logits.dims, z = out.logits.data, lp = new Float32Array(T * D);
    for (let i = 0; i < T; i++) { let mx = -1e9, u = 0; for (let k = 0; k < D; k++) mx = Math.max(mx, z[i * D + k]); for (let k = 0; k < D; k++) u += Math.exp(z[i * D + k] - mx); for (let k = 0; k < D; k++) lp[i * D + k] = z[i * D + k] - mx - Math.log(u); }
    const words = [], said = {}; for (const w of data.words) words.push([{ word: strip(w), ipa: strip(w) ? (await phonemize(strip(w), 'en-gb')).join(' ') : '' }]);
    // Each number is tried in every reading, and the one that fits the recording best is kept.
    const flat = q => target(q.flatMap((ps, w) => ps.map(p => ({ ...p, from: w }))));
    for (const [i, rs] of readings(data.words).entries()) { if (!rs) continue; let top = fit(lp, T, D, flat(words));
      for (const r of rs) { const ps = []; for (const p of r.split(' ')) ps.push({ word: p, ipa: SMALL[p] || (await phonemize(p, 'en-gb')).join(' ') }); const old = words[i]; words[i] = ps; const f = fit(lp, T, D, flat(words)); if (f > top) { top = f; said[i] = r; } else words[i] = old; } }
    const seq = flat(words); if (seq.length * 2 + 1 > T * 1.6) throw Error('short');
    const r = score(lp, T, D, seq);
    postMessage({ type: 'result', id: data.id, spans: r.spans, said, phones: r.phones.map(p => ({ p: p.p, w: p.w, gop: p.gop, as: p.as, weak: p.weak, tv: p.tv })) });
  } catch (e) { postMessage({ type: 'error', id: data.id, message: String(e?.message || e) }); }
};
