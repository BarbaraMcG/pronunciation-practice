// The ways a British speaker may read a number, a date, a year or a price aloud. The checker keeps the reading that fits the recording best.
const ONE = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TEN = ', , twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const MONTH = /^(January|February|March|April|May|June|July|August|September|October|November|December)$/, SCALE = /^(million|billion|trillion|m|bn|tn)$/i, BIG = { m: 'million', bn: 'billion', tn: 'trillion' };
const two = n => n < 20 ? ONE[n] : TEN[n / 10 | 0] + (n % 10 ? ' ' + ONE[n % 10] : '');
const three = (n, and = ' and ') => n < 100 ? two(n) : ONE[n / 100 | 0] + ' hundred' + (n % 100 ? and + two(n % 100) : '');
export const cardinal = (n, and = ' and ') => { if (n < 1000) return three(n, and); const out = []; for (const [v, w] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= v) { out.push(three(Math.floor(n / v), and) + ' ' + w); n %= v; } return out.join(' ') + (n ? (n < 100 ? and : ' ') + three(n, and) : ''); };
export const ordinal = n => cardinal(n).replace(/(\w+)$/, w => ORD[w] || (w.endsWith('y') ? w.slice(0, -1) + 'ieth' : w + 'th'));
const year = n => { const a = Math.floor(n / 100), b = n % 100, out = []; if (!(a % 10 === 0 && b < 10)) out.push(b === 0 ? two(a) + ' hundred' : b < 10 ? two(a) + ' oh ' + ONE[b] : two(a) + ' ' + two(b)); return [...out, cardinal(n), cardinal(n, ' ')]; };
const plain = s => { const [a, b] = s.replace(/,/g, '').split('.'), n = +a; let v = [cardinal(n), cardinal(n, ' ')]; if (/^1(00|000|\d\d|\d{3}|0{6})$/.test(a)) v.push(...v.map(x => x.replace(/^one /, 'a ')));
  if (n > 1000 && n < 10000 && n % 100 === 0 && n % 1000) v.push(two(n / 100) + ' hundred');
  if (b != null) { const d = [...b].map(x => ONE[+x]).join(' '); v = v.flatMap(x => [x + ' point ' + d, ...(b.includes('0') ? [x + ' point ' + d.replace(/zero/g, 'oh'), x + ' point ' + d.replace(/zero/g, 'nought')] : [])]); if (n === 0) v.push('nought point ' + d); } return v; };
const COIN = { '£': ['pounds', 'pound', 'pence'], '$': ['dollars', 'dollar', 'cents'], '€': ['euros', 'euro', 'cents'] };
const clean = w => w.replace(/^[("'“‘[]+|[)\]"'”’,;:!?.]+$/g, '');
// words: the words of the sentence. Returns, for each word, a list of readings, or null when the word has no number.
export const readings = words => { const cs = words.map(clean), out = words.map(() => null);
  cs.forEach((c, i) => { if (!/\d/.test(c)) return; const before = MONTH.test(cs[i - 1] || ''), after = MONTH.test(cs[i + 1] || ''); let m, v = [];
    if ((m = c.match(/^(\d{1,2})(st|nd|rd|th)?$/)) && +m[1] >= 1 && +m[1] <= 31 && (before || after)) { const o = ordinal(+m[1]); v = after ? [o + ' of', 'the ' + o + ' of', o, 'the ' + o] : ['the ' + o, o]; if (!m[2]) v.push(cardinal(+m[1])); }
    else if (m = c.match(/^(\d+)(?:st|nd|rd|th)$/)) v = [ordinal(+m[1])];
    else if (/^(1[1-9]|20)\d\d$/.test(c)) v = year(+c);
    else if (m = c.match(/^(1[1-9]|20)(\d0)s$/)) v = [two(+m[1]) + ' ' + (m[2] === '00' ? 'hundreds' : two(+m[2]).replace(/y$/, 'ies')), ...(m[2] === '00' && m[1] === '20' ? ['two thousands'] : [])];
    else if (m = c.match(/^((?:1[1-9]|20)\d\d)[–-](\d{2}|\d{4})$/)) { const a = year(+m[1]), b = m[2].length === 2 ? [two(+m[2])] : year(+m[2]); v = a.slice(0, 2).flatMap(x => b.slice(0, 2).flatMap(y => [x + ' to ' + y, x + ' ' + y])); }
    else if (m = c.match(/^(\d{1,3})[–-](\d{1,3})$/)) { const a = cardinal(+m[1]), b = cardinal(+m[2]); v = [a + ' ' + b, a + ' to ' + b, ...(+m[2] === 0 ? [a + ' nil'] : [])]; }
    else if (m = c.match(/^(\d{1,2})[:.](\d\d)$/) && +c.split(/[:.]/)[0] < 25 && c.includes(':') ? c.match(/^(\d{1,2}):(\d\d)$/) : null) { const h = +m[1], q = +m[2]; v = q === 0 ? [two(h) + " o'clock", two(h)] : [two(h) + ' ' + (q < 10 ? 'oh ' : '') + two(q), ...(q === 30 ? ['half past ' + two(h)] : q === 15 ? ['quarter past ' + two(h)] : q === 45 ? ['quarter to ' + two(h % 12 + 1)] : [])]; }
    else if (m = c.match(/^(?:US|A|C)?([£$€])(\d[\d,]*(?:\.\d+)?)(m|bn|tn)?$/i)) { const [many, single, small] = COIN[m[1]], p = plain(m[2]), next = cs[i + 1] || '';
      if (m[3]) v = p.map(x => x + ' ' + BIG[m[3].toLowerCase()] + ' ' + many);
      else if (SCALE.test(next)) { v = p; out[i + 1] = [next + ' ' + many, next]; }
      else if (/\.\d\d$/.test(m[2])) { const [a, b] = m[2].replace(/,/g, '').split('.'), x = cardinal(+a) + ' ' + (+a === 1 ? single : many); v = [x + ' ' + two(+b), x + ' ' + two(+b) + ' ' + small, x + ' and ' + two(+b) + ' ' + small]; }
      else v = p.flatMap(x => [x + ' ' + (m[2] === '1' ? single : many), ...(/^[a-z]+$/i.test(next) ? [x + ' ' + single] : [])]); }
    else if (m = c.match(/^(\d[\d,]*(?:\.\d+)?)%$/)) v = plain(m[1]).map(x => x + ' percent');
    else if (/^\d[\d,]*(\.\d+)?$/.test(c)) v = plain(c);
    if (v.length) out[i] = [...new Set(v)]; });
  return out; };
