/* Number and time formatting. Works in the browser and in Node. */
(function (root) {
  'use strict';
  const NNW = (root.NNW = root.NNW || {});

  const SMALL = ['million', 'billion', 'trillion', 'quadrillion', 'quintillion',
    'sextillion', 'septillion', 'octillion', 'nonillion'];
  const UNITS = ['', 'un', 'duo', 'tre', 'quattuor', 'quin', 'sex', 'septen', 'octo', 'novem'];
  const TENS = ['', 'dec', 'vigint', 'trigint', 'quadragint', 'quinquagint',
    'sexagint', 'septuagint', 'octogint', 'nonagint'];

  // n = 1 is million, 2 is billion, ... 100 is centillion.
  function illion(n) {
    if (n <= 9) return SMALL[n - 1];
    if (n === 100) return 'centillion';
    return UNITS[n % 10] + TENS[Math.floor(n / 10)] + 'illion';
  }

  // Splits a number into a display figure and a scale word.
  function parts(x, smallDecimals) {
    if (!Number.isFinite(x)) return { num: '∞', unit: '' };
    if (x < 0) x = 0;
    if (x < 1e6) {
      if (smallDecimals && x < 999.995) return { num: x.toFixed(2), unit: '' };
      return { num: Math.floor(x + 0.005).toLocaleString('en-US'), unit: '' };
    }
    let group = Math.floor(Math.log10(x) / 3);
    let mantissa = x / Math.pow(10, group * 3);
    if (mantissa < 1) { mantissa *= 1000; group -= 1; }      // log10 rounding
    if (mantissa >= 999.995) { mantissa = 1; group += 1; }   // would print as 1000.00
    const n = group - 1;
    if (n > 100) return { num: x.toExponential(2).replace('e+', 'e'), unit: '' };
    return { num: mantissa.toFixed(2), unit: illion(n) };
  }

  function number(x) {
    const p = parts(x, false);
    return p.unit ? p.num + ' ' + p.unit : p.num;
  }

  function money(x) {
    const p = parts(x, true);
    return '$' + (p.unit ? p.num + ' ' + p.unit : p.num);
  }

  function multiplier(x) {
    if (x < 1000) return '×' + (Number.isInteger(x) ? x : x.toFixed(2));
    return '×' + number(x);
  }

  function duration(sec) {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    if (sec < 10) return sec.toFixed(1) + 's';
    if (sec < 60) return Math.round(sec) + 's';
    const s = Math.round(sec);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + String(m).padStart(2, '0') + 'm';
    return m + 'm ' + String(r).padStart(2, '0') + 's';
  }

  NNW.fmt = { parts, number, money, multiplier, duration, illion };
})(typeof globalThis !== 'undefined' ? globalThis : this);
