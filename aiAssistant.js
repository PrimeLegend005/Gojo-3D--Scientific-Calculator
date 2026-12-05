// Lightweight client-side NLP: English math phrases -> math.js expressions, plus voice input.
const NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20 };
const FN = 'sin|cos|tan|asin|acos|atan|sqrt|cbrt|ln|log|abs|exp';
// "function of ATOM": a number, variable, x^2, f(...) call or parenthesised group
const ATOM = `(?:-?[a-z0-9.]+\\([^()]*\\)|-?(?!(?:${FN})\\b)[a-z0-9.]+(?:\\^-?[0-9.]+)?|\\([^()]*\\))`;
const CALL = new RegExp(`\\b(${FN})(?!\\()\\s*(?:of\\s+)?(${ATOM})`, 'g');
const OK = new Set(['x', 'y', 'e', 'pi', 'ans', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'cbrt', 'log', 'abs', 'exp']);

const WORDS = [
  [/\b(?:what'?s|what is|calculate|compute|evaluate|find|solve|please|show me|plot|graph|draw|visuali[sz]e|derivative of|differentiate|function|surface|value of|the)\b/g, ' '],
  [/\b(?:to the power of|to the power|raised to|power of)\b/g, '^'],
  [/\bsquared\b/g, '^2'], [/\bcubed\b/g, '^3'],
  [/\b(?:times|multiplied by|into)\b/g, '*'],
  [/\b(?:divided by|over)\b/g, '/'],
  [/\b(?:plus|add)\b/g, '+'], [/\b(?:minus|subtract|less)\b/g, '-'], [/\bnegative\b/g, '-'],
  [/\b(?:mod|modulo)\b/g, '%'],
  [/\b(?:inverse sine|arc ?sine|arcsin)\b/g, 'asin'],
  [/\b(?:inverse cosine|arc ?cosine|arccos)\b/g, 'acos'],
  [/\b(?:inverse tangent|arc ?tangent|arctan)\b/g, 'atan'],
  [/\b(?:sine|sin)\b/g, 'sin'], [/\b(?:cosine|cos)\b/g, 'cos'], [/\b(?:tangent|tan)\b/g, 'tan'],
  [/\bcube root\b/g, 'cbrt'], [/\b(?:square root|root)\b/g, 'sqrt'],
  [/\bnatural (?:log|logarithm)\b/g, 'ln'], [/\b(?:logarithm|log)(?: base 10)?\b/g, 'log'],
  [/\b(?:absolute value|absolute|abs)\b/g, 'abs'], [/\bexp(?:onential)?\b/g, 'exp'],
  [/\beuler'?s? number\b/g, 'e'],
];

/** @returns {{type:'eval'|'plot'|'derivative', expr:string}|null} */
export function parseNL(raw) {
  let s = ` ${raw.toLowerCase().replace(/[?!,;]+/g, ' ').replace(/\.\s*$/, '')} `;
  const type = /\b(derivative|differentiate)\b/.test(s) ? 'derivative'
    : /\b(plot|graph|draw|visuali[sz]e|surface)\b/.test(s) ? 'plot' : 'eval';

  s = s.replace(new RegExp(`\\b(${Object.keys(NUM).join('|')})\\b`, 'g'), (_, w) => NUM[w])
       .replace(/\b(\w+)\s+factorial\b|\bfactorial(?: of)?\s+(\w+)/g, (_, a, b) => `(${a || b})!`);
  for (const [re, to] of WORDS) s = s.replace(re, to);
  s = s.replace(/^\s*(?:z|y|f\(x(?:,\s*y)?\))\s*=/, ' ').replace(/\s*\^\s*/g, '^');

  for (let i = 0; i < 6; i++) {            // wrap "sin of x" -> "sin(x)", innermost first
    const n = s.replace(CALL, '$1($2)');
    if (n === s) break;
    s = n;
  }
  s = s.replace(/\blog\(/g, 'log10(').replace(/\bln\(/g, 'log(')   // calculator log = base 10, ln = natural
       .replace(/\b(?:of|and|is)\b/g, ' ').replace(/\s+/g, ' ').trim();

  const unknown = (s.match(/[a-z]+/g) || []).some(w => !OK.has(w));
  return !s || unknown ? null : { type, expr: s };
}

/** Start one-shot speech recognition. Returns the recognizer, or null if unsupported. */
export function listen(onText, onState) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const r = new SR();
  r.lang = 'en-US'; r.interimResults = false;
  r.onresult = e => onText(e.results[0][0].transcript);
  r.onstart = () => onState(true);
  r.onend = r.onerror = () => onState(false);
  r.start();
  return r;
}
