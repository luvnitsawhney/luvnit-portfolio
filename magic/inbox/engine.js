/* Narrows the word bank from what was noticed.
   Nothing is ever ruled out completely: a clue that does not fit only pushes
   a word down the list, so one miscounted letter does not lose the word. */
(() => {
  const clean = s => s.toLowerCase().replace(/[^a-z]/g, '');
  const READY = 0.6;                            // shown confidence at which the last letter is not needed

  // First letter as a capital: 1 straight, 2 curved, 3 a mix of both.
  // Its letter's key works too: Straight 7, Curved 2, Mix 6.
  const FORM = { 1: 1, 7: 1, 2: 2, 3: 3, 6: 3 };
  const shape = c => 'cos'.includes(c) ? 2 : 'bdgjpqru'.includes(c) ? 3 : 1;

  /* Vowel positions, with the ways people really count them:
     Y may or may not be a vowel, and two vowels side by side (the EA in
     speaker) sound like one, so the second of them is often skipped. */
  function readings(key) {
    const at = vowels => [...key].flatMap((c, i) => vowels.includes(c) ? [i + 1] : []);
    const plain = at('aeiou'), withY = at('aeiouy');
    const heard = plain.filter((v, i) => !i || v !== plain[i - 1] + 1);
    return [[plain, 1], [withY, 0.5], [heard, 0.2]].map(([v, trust]) => ({ v1: v[0] || 0, v2: v[1] || 0, trust }));
  }

  // The category digit is the key its letter is on: Object 6, Animal 2, Place 7.
  const KEYS = '627';

  // How well a word suits each category, in that order.
  function category(tags) {
    if (tags.includes('a')) return [0.05, 1, 0.05];
    if (tags === 'mbo' || tags === 'ob') return [0.4, 0.05, 1];        // a bridge or the moon could be called either
    if (tags === 'bo' || tags === 'mdi' || (tags.includes('b') && tags.includes('i'))) return [0.05, 0.05, 1];
    return [1, 0.05, 0.05];
  }

  // extra: words added on this phone, as [word, 1 object 2 animal 3 place].
  function build(groups, extra = []) {
    const bank = new Map();
    const add = (text, tags, prior, cats) => {
      const word = text.trim(), key = clean(word);
      if (key.length < 2) return;
      const had = bank.get(key);
      if (had) {
        had.senses.push(tags); had.prior = Math.max(had.prior, prior);
        had.cats = had.cats.map((c, i) => Math.max(c, cats[i]));
        return;
      }
      bank.set(key, { word, key, prior, cats, senses: [tags], shape: shape(key[0]), readings: readings(key) });
    };
    extra.forEach(([w, c]) => add(w, null, 1, [1, 2, 3].map(n => n === c ? 1 : 0.05)));   // null: nothing else is known
    for (const [tags, weight, list] of groups) {
      list.split('|').forEach((words, tier) =>
        words.split(',').forEach(w => add(w, tags, weight * [1, 0.6, 0.2][tier], category(tags))));
    }
    return [...bank.values()];
  }

  const near = (want, got) => {                 // got: the digit typed, 0 means "none, or 10 and over"
    if ((want > 9 ? 0 : want) === got) return 1;
    return Math.abs((want || 99) - (got || 10)) === 1 ? 0.04 : 0.0005;
  };

  /* clue.code: category, length, first vowel, second vowel, first letter's shape.
     Any other category or shape digit means "not sure" and is ignored. */
  function score(e, clue) {
    let p = e.prior;
    if (clue.code) {
      const [cat, len, a, b, last] = [...clue.code].map(Number), form = FORM[last];
      p *= e.cats[KEYS.indexOf(cat)] ?? 1;
      p *= len ? near(e.key.length, len) : e.key.length > 9 ? 1 : e.key.length === 9 ? 0.04 : 0.0005;
      p *= Math.max(...e.readings.map(r => r.trust * near(r.v1, a) * near(r.v2, b)));
      if (form && form !== e.shape) p *= form !== 1 && e.shape !== 1 ? 0.3 : 0.08;
    }
    if (clue.last && e.key.at(-1) !== clue.last) p *= 0.02;
    return p;
  }

  function rank(bank, clue) {
    const list = bank.map(e => ({ e, word: e.word, p: score(e, clue) })).sort((x, y) => y.p - x.p);
    const total = list.reduce((n, x) => n + x.p, 0);
    list.forEach(x => { x.p /= total; });
    return list;
  }

  // The four digits after the category, and the category if the word is known.
  function codeFor(text, bank = []) {
    const key = clean(text), r = readings(key)[0], d = n => n > 9 ? 0 : n;
    const e = bank.find(x => x.key === key);
    return { cat: e ? KEYS[e.cats.indexOf(Math.max(...e.cats))] : '', rest: `${d(key.length)}${d(r.v1)}${d(r.v2)}${'726'[shape(key[0]) - 1]}` };
  }

  globalThis.Engine = { READY, build, rank, codeFor, clean };
})();
