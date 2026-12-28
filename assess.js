// Pronunciation scoring: compares the sounds in a recording with the British sounds expected for a text.
// Method: goodness of pronunciation without fixed segment boundaries, on the frame outputs of a CTC phoneme model.
export const V = 'AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH'.split(' ');
const ID = Object.fromEntries(V.map((v, i) => [v, i])), BLANK = 40;
// Each British sound, and the model symbols that count as a correct rendering of it. The model has American symbols, so vowels need several.
const MAP = {
  'tʃ':'CH','dʒ':'JH','p':'P','b':'B','t':'T','d':'D','k':'K','ɡ':'G','g':'G','f':'F','v':'V','θ':'TH','ð':'DH','s':'S','z':'Z','ʃ':'SH','ʒ':'ZH','h':'HH','m':'M','n':'N','ŋ':'NG','l':'L','ɹ':'R','r':'R','j':'Y','w':'W',
  'iː':'IY','ɪ':'IH','i':'IY IH','e':'EH','ɛ':'EH','æ':'AE','a':'AE','ɑː':'AA AO','ɒ':'AA AO','ɔː':'AO','ʊ':'UH','uː':'UW','u':'UW UH','ʌ':'AH','ɜː':'ER','ə':'AH IH ER','ɐ':'AH IH ER',
  'eɪ':'EY','aɪ':'AY','ɔɪ':'OY','aʊ':'AW','əʊ':'OW','oʊ':'OW','ɪə':'IH IY','eə':'EH','ʊə':'UH AO UW' };
const SYM = Object.keys(MAP).sort((a, b) => b.length - a.length);
const VOWEL = /[aeiouæɑɒɔəɐɛɜɪʊʌ]/;
export const parse = ipa => { const out = []; let st = 0; let s = ipa.normalize('NFC').replace(/[\s\u200d|ʔ\u0329.,]/g, '').replace(/ɾ/g, 't').replace(/ɫ/g, 'l').replace(/ᵻ/g, 'ɪ').replace(/ɚ/g, 'ə').replace(/ɝ/g, 'ɜː');
  while (s) { if (s[0] === 'ˈ' || s[0] === 'ˌ') { st = s[0] === 'ˈ' ? 2 : 1; s = s.slice(1); continue; }
    const k = SYM.find(x => s.startsWith(x)); if (k) { out.push({ p: k, st: VOWEL.test(k) ? st : 0 }); if (VOWEL.test(k)) st = 0; s = s.slice(k.length); } else s = s.slice(1); } return out; };
const WEAK = new Set('a an the and but or of to for from at as than that them us was were is are am be been do does can could would should will shall has have had he her him his she we you your i me my in on it its there their they some not so by with into this'.split(' '));
// Words that eSpeak gives in their emphatic form when they stand alone.
const WEAKFORM = { a: 'ə', an: 'ən', the: 'ðə' };
export const target = words => words.map(q => ({ ...q, ipa: WEAKFORM[q.word.toLowerCase()] || q.ipa })).flatMap(({ word, ipa }, w, words) => parse(ipa).map(({ p, st }, k, all) => { const ids = MAP[p].split(' ').map(x => ID[x]); const weak = WEAK.has(word.toLowerCase().replace(/[^a-z]/g, ''));
  if (weak && VOWEL.test(p)) for (const x of ['AH', 'IH', 'UH', 'ER', 'EH']) if (!ids.includes(ID[x])) ids.push(ID[x]);
  if (!st && /^(ɪ|i|ə|ɐ|ʊ|ɛ)$/.test(p)) for (const x of ['AH', 'IH', ...(p === 'ɪ' && all.length - k < 3 ? ['IY'] : []), ...(p === 'ə' ? ['EH', 'UH', 'AO', 'AA'] : [])]) if (!ids.includes(ID[x])) ids.push(ID[x]);
  if (p === 'ɪ' && !st && k < 2 && /^(re|de|be|e|pre)/i.test(word)) ids.push(ID.IY);
  const next = words[w + 1], join = k === all.length - 1 && /^[td]$/.test(p) && next && !VOWEL.test((parse(next.ipa)[0] || { p: 'a' }).p[0]);
  // Sounds that native speakers often drop or merge: the weak vowel in 'natural', 'computer', 'higher', and 'r' after a weak vowel, which the model hears as one sound.
  const soft = (p === 'ə' && !st && (all.length > 2 || word.toLowerCase() === 'a')) || (p === 'ɹ' && k > 0 && /^(ə|ɜː|ɐ)$/.test(all[k - 1].p));
  return { p, st, soft: soft || join, ids, w, k, last: k === all.length - 1, weak }; }));
const NEG = -1e9;
// lp: Float32Array of log probabilities, T frames by D symbols.
export function score(lp, T, D, seq) {
  const N = seq.length, S = 2 * N + 1, at = (t, d) => lp[t * D + d];
  const em = (t, n) => { let m = NEG; for (const d of seq[n].ids) m = Math.max(m, at(t, d)); return m; };
  const E = Array.from({ length: S }, (_, s) => { const e = new Float32Array(T); for (let t = 0; t < T; t++) e[t] = s & 1 ? em(t, s >> 1) : at(t, BLANK); return e; });
  const same = n => n > 0 && seq[n].ids.some(d => seq[n - 1].ids.includes(d));
  const F = Array.from({ length: S }, () => new Float32Array(T).fill(NEG)), B = Array.from({ length: S }, () => new Float32Array(T).fill(NEG));
  F[0][0] = E[0][0]; if (S > 1) F[1][0] = E[1][0];
  for (let t = 1; t < T; t++) for (let s = 0; s < S; s++) { let m = F[s][t - 1]; if (s) m = Math.max(m, F[s - 1][t - 1]); if (s > 1 && s & 1 && !same(s >> 1)) m = Math.max(m, F[s - 2][t - 1]); F[s][t] = m + E[s][t]; }
  B[S - 1][T - 1] = 0; if (S > 1) B[S - 2][T - 1] = 0;
  for (let t = T - 2; t >= 0; t--) for (let s = S - 1; s >= 0; s--) { let m = B[s][t + 1] + E[s][t + 1]; if (s + 1 < S) m = Math.max(m, B[s + 1][t + 1] + E[s + 1][t + 1]); if (s + 2 < S && s & 1 && !same((s >> 1) + 1)) m = Math.max(m, B[s + 2][t + 1] + E[s + 2][t + 1]); B[s][t] = m; }
  const best = Math.max(F[S - 1][T - 1], S > 1 ? F[S - 2][T - 1] : NEG);
  // Frames where the best path visits each sound, used to find each word in the recording.
  const seen = Array.from({ length: N }, () => [T, 0]);
  { let st = S > 1 && F[S - 2][T - 1] > F[S - 1][T - 1] ? S - 2 : S - 1;
    for (let t = T - 1; t >= 0; t--) { if (st & 1) { const q = seen[st >> 1]; q[0] = Math.min(q[0], t); q[1] = Math.max(q[1], t); }
      if (!t) break; let b = st, m = F[st][t - 1]; if (st && F[st - 1][t - 1] > m) { m = F[st - 1][t - 1]; b = st - 1; } if (st > 1 && st & 1 && !same(st >> 1) && F[st - 2][t - 1] > m) b = st - 2; st = b; } }
  // Best path through "left context, one free symbol d, right context", with everything else fixed.
  const swap = (sl, sr, d) => { // sl: blank state before, sr: blank state after
    let cur = NEG, res = NEG; const pl = sl - 1, nr = sr + 1;
    for (let t = 0; t < T; t++) { let into = t ? Math.max(F[sl][t - 1], pl >= 0 ? F[pl][t - 1] : NEG) : (sl === 0 ? 0 : NEG); cur = Math.max(cur, into) + at(t, d);
      const out = t < T - 1 ? Math.max(B[sr][t + 1] + E[sr][t + 1], nr < S ? B[nr][t + 1] + E[nr][t + 1] : NEG) : (sr === S - 1 ? 0 : NEG); res = Math.max(res, cur + out); }
    return res; };
  const skip = (sl, sr) => { let r = NEG; for (let t = 0; t < T - 1; t++) { const a = Math.max(F[sl][t], sl ? F[sl - 1][t] : NEG); const b = Math.max(B[sr][t + 1] + E[sr][t + 1], sr + 1 < S ? B[sr + 1][t + 1] + E[sr + 1][t + 1] : NEG); r = Math.max(r, a + b); } return r; };
  const phones = seq.map((q, n) => { const sl = 2 * n, sr = 2 * n + 2; let ok = NEG, alt = NEG, as = null;
    for (let d = 0; d < 39; d++) { const v = swap(sl, sr, d); if (q.ids.includes(d)) ok = Math.max(ok, v); else if (v > alt) { alt = v; as = V[d]; } }
    const del = q.soft ? NEG : skip(sl, sr); if (del > alt) { alt = del; as = '-'; }
    if (q.soft) ok = Math.max(ok, skip(sl, sr));
    return { ...q, gop: ok - alt, as }; });
  const W = {}; seq.forEach((q, n) => { const w = W[q.w] ??= [T, 0]; w[0] = Math.min(w[0], seen[n][0]); w[1] = Math.max(w[1], seen[n][1]); });
  const ks = Object.keys(W).map(Number).sort((a, b) => a - b), spans = {}, sec = f => f * .02 + .0125;
  ks.forEach((k, i) => { const [a, b] = W[k], p = i ? W[ks[i - 1]][1] : -99, n = i < ks.length - 1 ? W[ks[i + 1]][0] : T + 99; spans[k] = [Math.max(0, sec(a) - Math.min(.14, (a - p) * .01)), sec(b) + Math.min(.2, (n - b) * .01)]; });
  return { best: best / T, phones, spans };
}
