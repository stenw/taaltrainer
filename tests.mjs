// Run from the project folder with: node --test tests.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import {
  evaluate, sides, listening, withoutHint, spokenText, practiceModes, exerciseFor, makeGap, gradeInput,
  readState, record, statistics, makeRound, mixedRound, combinedState, requeue, summarize, dailyTotals, goalStreak, dayKey
} from './trainer.js';
import { validateDeck, parseDeck, parseTable, validateProgress, makeDeckSearch, saveDeck, PROGRESS, CUSTOM } from './data.js';

const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const index = JSON.parse(file('decks.json'));
const lists = index.map(entry => validateDeck(JSON.parse(file(entry.file))));
const de = lists.find(d => d.id === 'hotel-de');
const fr = lists.find(d => d.id === 'hotel-fr');
const en = lists.find(d => d.id === 'hotel-en');
const defaultState = () => ({ box: 1, nextDue: 0 });
const today = new Date(2026, 6, 12, 14);
const now = today.getTime();

test('bundled decks match the index and have nonempty, stable IDs', () => {
  assert.ok(de && fr && en);
  assert.equal(new Set(index.map(d => d.id)).size, index.length);
  for (const [i, deck] of lists.entries()) {
    assert.equal(deck.id, index[i].id);
    assert.equal(deck.title, index[i].title);
    assert.ok(deck.items.every(w => w.prompt && w.answer && w.category && w.id));
    assert.equal(new Set(deck.items.map(w => w.id)).size, deck.items.length);
  }
  const cards = deck => deck.items.map(w => [w.id, w.category, w.prompt]);
  assert.deepEqual(cards(de), cards(fr));
  assert.deepEqual(cards(de), cards(en));
  assert.equal(new Set(de.items.map(w => w.prompt)).size, de.items.length);
});

test('grammar notes stay visible but are optional in answers and excluded from speech', () => {
  for (const [id, phrase] of [
    ['bed-linen', 'les draps'], ['toilet', 'les toilettes'], ['lift', "l'ascenseur"],
    ['luggage', 'les bagages'], ['playground', "l'aire de jeux"], ['staanplaats', "l'emplacement"]
  ]) {
    const { answer } = fr.items.find(w => w.id === id);
    assert.match(answer, /\([mf](?: pl)?\)$/);
    assert.equal(withoutHint(answer, 'fr'), phrase);
    assert.equal(evaluate(phrase, answer, 'fr'), 'correct');
  }
  assert.equal(withoutHint('de haring (tentpen)', 'nl'), 'de haring');
  assert.equal(evaluate('de haring (tent)', 'de haring (tentpen)', 'nl'), 'correct');
  assert.equal(withoutHint('le mot (important)', 'fr'), 'le mot (important)');
});

test('equivalent translations share one card and still accept the original wording', () => {
  const variants = [
    ['rekening', 'answer', 'la facture', 'la note'],
    ['luchtbed', 'answer', 'le matelas pneumatique', 'le matelas gonflable'],
    ['zin-uitchecken', 'answer', 'À quelle heure devons-nous libérer la chambre ?', 'À quelle heure faut-il libérer la chambre ?'],
    ['luchtbed', 'prompt', 'het luchtbed', 'de luchtmatras'],
    ['staanplaats', 'prompt', 'de staanplaats', 'de standplaats'],
    ['zin-kamer-vrij', 'prompt', 'Heeft u nog een kamer vrij?', 'Hebt u nog een kamer vrij?']
  ];
  for (const [id, side, ...forms] of variants) {
    for (const form of forms) {
      const matches = fr.items.filter(w => evaluate(form, w[side], side === 'answer' ? 'fr' : 'nl') === 'correct');
      assert.deepEqual(matches.map(w => w.id), [id]);
    }
  }
});

test('each alternative on each actual card works in both directions', () => {
  for (const deck of lists.filter(d => d.type === 'words')) for (const word of deck.items) for (const reverse of [false, true]) {
    const { question, answer } = sides(deck, word, reverse);
    assert.equal(answer.text, reverse ? word.prompt : word.answer);
    assert.equal(question.text, reverse ? word.answer : word.prompt);
    assert.equal(answer.voice, reverse ? 'nl-NL' : deck.speechLang);
    assert.equal(question.voice, reverse ? deck.speechLang : 'nl-NL');
    for (const part of answer.text.split('/')) {
      const typed = part.toUpperCase().replace(/\p{P}/gu, '').replace(/\s+/g, '   ').trim();
      assert.equal(evaluate(typed, answer.text, answer.lang), 'correct', part);
    }
  }
});

test('French question marks with a leading space and optional accents', () => {
  const questions = fr.items.filter(word => word.answer.endsWith(' ?'));
  assert.ok(questions.length >= 5);
  for (const word of questions) {
    const typed = word.answer.slice(0, -2).normalize('NFD').replace(/\p{M}/gu, '');
    assert.equal(evaluate(typed, word.answer, 'fr'), 'correct');
  }
  assert.equal(evaluate('Avez vous encore une chambre libre?', 'Avez-vous encore une chambre libre ?', 'fr'), 'correct');
  assert.equal(evaluate('LA CLE', 'la clé / la carte magnétique', 'fr'), 'correct');
  assert.equal(evaluate('l’arrivee', "l'arrivée", 'fr'), 'correct');
});

test('spelling, incorrect articles, unrelated answers and Dutch hints', () => {
  assert.equal(evaluate('das Fruehstueck.', 'das Frühstück', 'de'), 'correct');
  assert.equal(evaluate('aerger, oel, tueren, strasse', 'Ärger, Öl, Türen, Straße', 'de'), 'correct');
  assert.equal(evaluate('die Schluesselkarte', 'der Schlüssel / die Schlüsselkarte', 'de'), 'correct');
  assert.equal(evaluate('de sleutelkaart', 'de sleutel / sleutelkaart', 'nl'), 'correct');
  assert.equal(evaluate('de haring', 'de haring (tent)', 'nl'), 'correct');
  for (const error of ['das Zimer', 'das Zimmmer', 'das Zimemr', 'das Zimmar']) {
    assert.equal(evaluate(error, 'das Zimmer', 'de'), 'typo', error);
  }
  for (const error of ['das Haus', 'der Zimmer', 'Zimmer', '', '  !? ', '...']) {
    assert.equal(evaluate(error, 'das Zimmer', 'de'), 'wrong', error);
  }
  assert.equal(evaluate('le chambre', 'la chambre', 'fr'), 'wrong');
});

for (const length of [10, 20, 30]) {
  test(`${length} distinct cards, result totals and retry selection`, () => {
    const original = JSON.stringify(de.items);
    const round = makeRound(de.items, length, defaultState);
    assert.equal(round.words.length, length);
    assert.equal(new Set(round.words.map(w => w.id)).size, length);
    assert.equal(JSON.stringify(de.items), original);
    round.results = round.words.map((word, i) => ({ word, grade: ['typo', 'wrong'][i] || 'correct' }));
    assert.deepEqual(summarize(round.results), { correct: length - 2, typo: 1, wrong: 1 });
    const retry = round.results.filter(r => r.grade !== 'correct').map(r => r.word);
    assert.deepEqual(makeRound(retry, length, defaultState, now, () => 0).words, round.words.slice(0, 2));
  });
}

test('small categories are capped and due words take priority over future reviews', () => {
  const category = fr.items.filter(w => w.category === 'Handige zinnen');
  const short = makeRound(category, 30, defaultState);
  assert.equal(short.words.length, category.length);
  const items = [{ box: 1, nextDue: now + 800 }, { box: 4, nextDue: now }, { box: 2, nextDue: now - 1 }];
  assert.deepEqual(makeRound(items, 3, w => w, now).words, [items[2], items[1], items[0]]);
});

test('legacy exports, direction isolation, Leitner intervals and typo policy', () => {
  assert.equal(PROGRESS, 'taaltrainer_progress_v2');
  assert.equal(CUSTOM, 'taaltrainer_custom_decks_v1');
  const data = validateProgress({ 'hotel-de:kamer': { box: 3, nextDue: 100 } });
  const forward = () => readState(data, 'hotel-de', 'kamer', false);
  const reverse = () => readState(data, 'hotel-de', 'kamer', true);
  assert.deepEqual(reverse(), defaultState());
  let at = now;
  for (const [box, hours] of [[2, 4], [3, 24], [4, 72], [5, 168], [6, 336], [7, 720], [8, 1440], [8, 1440]]) {
    record(data, 'hotel-de', 'kamer', true, 'correct', at);
    assert.equal(reverse().box, box);
    assert.equal(reverse().nextDue, at + hours * 3600000);
    at = reverse().nextDue;
  }
  assert.equal(forward().box, 3);
  assert.equal(forward().nextDue, 100);
  record(data, 'hotel-de', 'kamer', false, 'typo', now);
  assert.equal(forward().box, 3);
  assert.equal(forward().nextDue, now);
  record(data, 'hotel-de', 'kamer', false, 'wrong', now);
  assert.equal(forward().box, 1);
  assert.equal(reverse().box, 8);
  assert.deepEqual(readState(data, 'hotel-fr', 'kamer', true), defaultState());
  assert.deepEqual(validateProgress(JSON.parse(JSON.stringify(data))), data);
});

test('the chart uses local days and excludes earlier events, totals include history', () => {
  const data = {};
  const ago = n => new Date(2026, 6, 12 - n, 0, 1).getTime();
  const add = (word, grade, days) => record(data, de.id, word, false, grade, ago(days));
  add('tent', 'wrong', 8);
  add('tent', 'typo', 6);
  add('tent', 'correct', 3);
  add('kamer', 'wrong', 0);
  add('kamer', 'correct', 0);
  record(data, de.id, 'kamer', true, 'wrong', now);
  record(data, fr.id, 'kamer', false, 'wrong', now);
  const stats = statistics(de.items, w => readState(data, de.id, w.id, false), today);
  assert.equal(stats.week.length, 7);
  assert.deepEqual(stats.week.map(d => d.correct + d.wrong + d.typo), [1, 0, 0, 1, 0, 0, 2]);
  assert.equal(stats.tries, 5);
  assert.equal(stats.correct, 2);
  assert.deepEqual(stats.difficult.map(d => [d.word.id, d.errors]), [['tent', 2], ['kamer', 1]]);
});

test('CSV supports semicolons, quoted commas, escaped quotes, headers and plain pairs', () => {
  const a = parseDeck('\uFEFFcategorie;woord;vertaling\r\nReis;de trein;der Zug', 'reis.csv');
  assert.equal(a.items[0].category, 'Reis');
  assert.equal(a.items[0].answer, 'der Zug');
  const b = parseDeck('prompt,answer\n"nee, bedankt","non, ""merci"""', 'woorden.csv', 'fr');
  assert.equal(b.items[0].prompt, 'nee, bedankt');
  assert.equal(b.items[0].answer, 'non, "merci"');
  assert.equal(b.toLang, 'fr');
  assert.equal(parseDeck('de kamer,das Zimmer', 'a.csv').items[0].category, 'Algemeen');
});

test('edits retain list and item IDs, imports with duplicate IDs never replace another list', () => {
  const copy = saveDeck([], de, null, index.map(d => d.id))[0];
  assert.notEqual(copy.id, de.id);
  const updated = structuredClone(copy);
  updated.items[0].answer = 'die Buchung';
  updated.items.push({ id: 'new', prompt: 'de brug', answer: 'die Brücke' });
  const edited = saveDeck([copy], updated, copy.id, []);
  assert.equal(edited[0].id, copy.id);
  assert.equal(edited[0].items[0].id, copy.items[0].id);
  assert.equal(edited[0].items[0].answer, 'die Buchung');
  const imported = parseDeck(JSON.stringify(edited[0]), 'copy.json');
  const appended = saveDeck(edited, imported, null, []);
  assert.equal(appended.length, 2);
  assert.notEqual(appended[0].id, appended[1].id);
  const simple = parseDeck('[{"prompt":"ja","answer":"oui"}]', 'nl-fr.json', 'fr');
  assert.equal(simple.items[0].answer, 'oui');
});

test('invalid input is rejected before writing and no imported text is rendered as HTML', () => {
  for (const value of ['woord,vertaling', 'cat;een;', 'invalid', '"de kamer,das Zimmer']) {
    assert.throws(() => parseDeck(value, 'bad.csv'));
  }
  for (const value of [null, [], [null], [de.items[0], de.items[0]], [{ prompt: {}, answer: 'a' }]]) {
    assert.throws(() => validateDeck(value));
  }
  for (const value of [null, [], { 'bad': {} }, { 'a:b': { box: 9, nextDue: 1 } },
    { 'a:b': { box: 3, nextDue: 1, reverse: {} } }, { 'a:b': { box: 2, nextDue: 1, history: { x: {} } } }]) {
    assert.throws(() => validateProgress(value));
  }
  assert.doesNotMatch(file('app.js'), /innerHTML|insertAdjacentHTML|document\.write/);
});

// The worker uses a subpath on static hosting. Emulate its lifecycle using only project files.
function worker() {
  const scope = 'https://test.invalid/taaltrainer/';
  const handlers = {}, cachesByName = new Map(), missing = new Set();
  const status = { online: true, activated: false, claimed: false };
  const full = value => new URL(value.url || value, scope).href;
  const fetch = async input => {
    const url = full(input);
    assert.ok(url.startsWith(scope));
    const name = url.slice(scope.length) || 'index.html';
    if (!status.online) throw new Error('Offline');
    if (status.slow) return new Promise(() => {});
    return missing.has(name) ? new Response('Missing', { status: 404 }) : new Response(file(name));
  };
  const caches = {
    keys: async () => [...cachesByName.keys()],
    delete: async key => cachesByName.delete(key),
    async open(key) {
      if (!cachesByName.has(key)) cachesByName.set(key, new Map());
      const store = cachesByName.get(key);
      return {
        async match(input, options) {
          const key = options?.ignoreSearch ? full(input).split('?')[0] : full(input);
          return store.get(key)?.clone();
        },
        async put(input, value) { store.set(full(input), value); },
        async addAll(inputs) {
          for (const input of inputs) {
            const response = await fetch(input);
            assert.ok(response.ok);
            await this.put(input, response);
          }
        }
      };
    }
  };
  const self = {
    registration: { scope },
    addEventListener(name, fn) { handlers[name] = fn; },
    skipWaiting: async () => { status.activated = true; },
    clients: { claim: async () => { status.claimed = true; } }
  };
  runInNewContext(file('sw.js'), { self, caches, fetch, Request, URL, setTimeout, clearTimeout });
  function fire(name, params = {}) {
    let result;
    const wait = promise => { result = promise; };
    handlers[name]({ ...params, waitUntil: wait, respondWith: wait });
    return result;
  }
  const get = path => fire('fetch', { request: new Request(full(path)) });
  return { scope, caches, get, fire, status, missing };
}

test('fresh install caches all bundled decks and the app at a subpath before going offline', async () => {
  const { scope, caches, fire, get, status } = worker();
  const other = 'taaltrainer:https://test.invalid/other-project/:v1';
  const previous = 'taaltrainer:' + scope + ':v0';
  await caches.open(previous);
  await caches.open(other);
  await fire('install');
  assert.equal(status.activated, true);
  await fire('activate');
  assert.equal(status.claimed, true);
  assert.ok((await caches.keys()).includes(other));
  assert.ok(!(await caches.keys()).includes(previous));
  status.online = false;
  let ready;
  await fire('message', { data: 'offline-status', ports: [{ postMessage: value => { ready = value; } }] });
  assert.equal(ready, 'ready');
  assert.equal(await (await get('./?launch=1')).text(), file('index.html'));
  const manifest = JSON.parse(file('manifest.json'));
  for (const path of ['index.html', 'app.js', 'data.js', 'trainer.js', 'manifest.json', 'icons.svg',
    'landscape.svg', manifest.icons[0].src, 'decks.json', ...index.map(d => d.file)]) {
    assert.equal(await (await get(path)).text(), file(path), path);
  }
  assert.equal(get('https://test.invalid/outside.json'), undefined);
});

test('online, the worker serves the newest files and falls back to the cache when offline', async () => {
  const { caches, fire, get, status, scope } = worker();
  await fire('install');
  await fire('activate');
  const cache = await caches.open((await caches.keys()).find(k => k.startsWith('taaltrainer:' + scope)));
  await cache.put(new URL('app.js', scope).href, new Response('old app'));
  assert.equal(await (await get('app.js')).text(), file('app.js'));
  status.online = false;
  assert.equal(await (await get('app.js')).text(), 'old app');
  assert.equal(await (await get('./?launch=2')).text(), file('index.html'));
});

test('missing deck prevents a partial update from taking control', async () => {
  const { scope, caches, fire, status, missing } = worker();
  const previous = 'taaltrainer:' + scope + ':v0';
  await caches.open(previous);
  missing.add('decks/hotel-fr.json');
  await assert.rejects(fire('install'), /Could not load a deck/);
  assert.equal(status.activated, false);
  assert.ok((await caches.keys()).includes(previous));
});

test('English answers accept contractions and British or American words', () => {
  const answer = id => en.items.find(w => w.id === id).answer;
  assert.equal(evaluate("it's very noisy", answer('problem-noise'), 'en'), 'correct');
  assert.equal(evaluate('it is very noisy', answer('problem-noise'), 'en'), 'correct');
  assert.equal(evaluate('the elevator', answer('lift'), 'en'), 'correct');
  assert.equal(evaluate('the lift', answer('lift'), 'en'), 'correct');
  assert.equal(evaluate('the elevater', answer('lift'), 'en'), 'typo');
  assert.equal(evaluate('the stairs', answer('lift'), 'en'), 'wrong');
});

test('grammar lists keep their type and every answer is accepted', () => {
  const grammar = lists.filter(d => d.type === 'grammar');
  assert.deepEqual(grammar.map(d => d.id), ['grammar-de-cases', 'grammar-fr-present', 'grammar-en-verbs']);
  for (const deck of grammar) {
    assert.equal(deck.fromLang, deck.toLang);
    for (const w of deck.items) {
      for (const part of w.answer.split('/')) assert.equal(evaluate(part, w.answer, deck.toLang, true), 'correct', w.id);
    }
  }
  for (const w of grammar.flatMap(d => d.items)) assert.ok((w.prompt.match(/___/g) || []).length <= 1, w.id);
  assert.equal(de.type, 'words');
  assert.equal(validateDeck({ items: [{ prompt: 'a', answer: 'b' }], type: 'other' }).type, 'words');
});

test('grammar answers are graded strictly', () => {
  assert.equal(evaluate('dem', 'den', 'de', true), 'wrong');
  assert.equal(evaluate('Den', 'den', 'de', true), 'correct');
  assert.equal(evaluate('prend', 'je prends / prends', 'fr', true), 'wrong');
  assert.equal(evaluate('prend', 'je prends / prends', 'fr'), 'typo');
  assert.equal(evaluate('j ecoute', "j'écoute / écoute", 'fr', true), 'correct');
  assert.equal(evaluate('nous finissons', 'nous finissons / finissons', 'fr', true), 'correct');
  assert.equal(evaluate("she's lived", "has lived / 's lived", 'en', true), 'wrong');
  assert.equal(evaluate("'ve never been", "have never been / 've never been", 'en', true), 'correct');
});

test('pasted word tables from documents, spreadsheets and plain text', () => {
  const options = { fromLang: 'nl', toLang: 'en', category: 'Unit 1' };
  const tabbed = parseTable('the dog\tde hond\r\nYes, please\tJa, graag\n\n', { ...options, swap: true });
  assert.deepEqual(tabbed.items.map(w => [w.category, w.prompt, w.answer]),
    [['Unit 1', 'de hond', 'the dog'], ['Unit 1', 'Ja, graag', 'Yes, please']]);
  assert.equal(tabbed.toLang, 'en');
  const equals = parseTable('de kat = the cat\nwelbekend = well-known', options);
  assert.deepEqual(equals.items.map(w => w.answer), ['the cat', 'well-known']);
  const dashes = parseTable('de kat - the cat\nhet huis – the house', options);
  assert.deepEqual(dashes.items.map(w => w.answer), ['the cat', 'the house']);
  const grouped = parseTable('Unit 2;de school;the school', options);
  assert.equal(grouped.items[0].category, 'Unit 2');
  assert.equal(parseTable('a,b', { toLang: 'en' }).items[0].category, 'Algemeen');
  assert.throws(() => parseTable('de kat = the cat\nzomaar een regel', options), /rij 2/);
});

test('daily goal counts every answer and tracks a streak', () => {
  const data = {};
  const at = (d, h = 10) => new Date(2026, 11, d, h).getTime();
  for (let i = 0; i < 3; i++) record(data, 'food-de', 'brood', false, 'correct', at(18));
  record(data, 'food-de', 'kaas', true, 'wrong', at(19));
  record(data, 'grammar-de-cases', 'x', false, 'typo', at(19));
  record(data, 'food-de', 'kaas', false, 'correct', at(20));
  const totals = dailyTotals(data);
  assert.deepEqual(totals, { '2026-12-18': 3, '2026-12-19': 2, '2026-12-20': 1 });
  assert.equal(goalStreak(totals, 2, new Date(at(20))), 2);
  assert.equal(goalStreak(totals, 1, new Date(at(20))), 3);
  assert.equal(goalStreak(totals, 3, new Date(at(20))), 0);
  assert.equal(goalStreak({}, 10, new Date(at(20))), 0);
});

const themes = [
  'hotel', 'food', 'travel', 'city', 'shopping', 'car', 'health', 'nature', 'trips', 'people', 'school', 'time'
];

test('themed lists have the same cards, order and categories in all three languages', () => {
  const shape = deck => deck.items.map(w => [w.id, w.category, w.prompt]);
  const voices = { de: 'de-DE', fr: 'fr-FR', en: 'en-GB' };
  const prompts = new Set();
  for (const theme of themes) {
    const base = lists.find(d => d.id === theme + '-de');
    assert.ok(base, theme);
    for (const { prompt } of base.items) {
      assert.ok(!prompts.has(prompt), prompt);
      prompts.add(prompt);
    }
    for (const [lang, voice] of Object.entries(voices)) {
      const id = `${theme}-${lang}`;
      const deck = lists.find(d => d.id === id);
      assert.ok(deck, id);
      assert.equal(deck.type, 'words');
      assert.equal(deck.fromLang, 'nl');
      assert.equal(deck.toLang, lang);
      assert.equal(deck.speechLang, voice);
      assert.deepEqual(shape(deck), shape(base), id);
    }
  }
});

test('each new category supports a ten-word round and every prompt works in both audio modes', () => {
  for (const theme of themes.slice(2)) for (const lang of ['de', 'fr', 'en']) {
    const deck = lists.find(d => d.id === `${theme}-${lang}`);
    assert.ok(deck.items.length >= 40, deck.id);
    for (const category of new Set(deck.items.map(w => w.category))) {
      const pool = deck.items.filter(w => w.category === category);
      assert.equal(makeRound(pool, 10, defaultState).words.length, 10, `${deck.id} ${category}`);
    }
    for (const word of deck.items) {
      const dictation = exerciseFor(deck, word, false, 'listen');
      const comprehension = exerciseFor(deck, word, false, 'comprehension');
      assert.equal(comprehension.question.text, spokenText(dictation.question));
      assert.equal(gradeInput(comprehension.question.text, dictation), 'correct', word.id);
      assert.equal(gradeInput(spokenText(comprehension.answer), comprehension), 'correct', word.id);
    }
  }
});

test('library search opens one matching category, or the whole theme for a broad search', () => {
  const search = id => makeDeckSearch(lists.find(d => d.id === id));
  const health = search('health-fr');
  assert.equal(health('  APOTHEEK  '), 'Bij de apotheek');
  assert.equal(health('medicament'), 'Bij de apotheek');
  assert.equal(health("l'oeil"), 'Het lichaam');
  assert.equal(health('docteur'), '');
  assert.equal(health('gezondheid'), '');
  assert.equal(health(''), '');
  assert.equal(health('onbekend woord'), null);
  assert.equal(search('time-en')('klokkijken'), 'Klokkijken');
  assert.equal(search('travel-de')('Strassenbahn'), 'Openbaar vervoer');
  assert.equal(search('people-fr')('soeur'), 'Familie');
  const custom = validateDeck({ title: 'Les', book: 'Klas één', items: [{ prompt: 'abc', answer: 'xyz' }] });
  assert.equal(makeDeckSearch(custom, ['Eigen lijst'])('klas een'), '');
  assert.equal(makeDeckSearch(custom, ['Eigen lijst'])('eigen lijst'), '');
});

test('theme answers accept common variants, French ligatures and international clock expressions', () => {
  function check(deckId, wordId, ...answers) {
    const deck = lists.find(d => d.id === deckId);
    const word = deck.items.find(w => w.id === wordId);
    for (const answer of answers) assert.equal(evaluate(answer, word.answer, deck.toLang), 'correct', answer);
  }
  check('travel-de', 'tram', 'die Strassenbahn', 'die Tram');
  check('car-en', 'tyre', 'the tyre', 'the tire');
  check('people-fr', 'sister', 'la sœur', 'la soeur');
  check('health-fr', 'eye', "l'oeil", 'l’œil');
  check('city-fr', 'where-are-we', 'ou sommes nous');
  check('time-de', 'half-past', 'Es ist halb drei');
  check('time-fr', 'half-past', 'Il est deux heures et demie');
  check('time-en', 'half-past', "It's half past two", 'It is two thirty');
});

test('lesson files keep an optional book name and an embedded cover picture', () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const lesson = parseDeck(JSON.stringify({
    title: 'Unit 1', book: ' New Interface VWO 1 ', cover: png, fromLang: 'nl', toLang: 'en',
    items: [{ id: 'u1-1', category: 'Unit 1 · A', prompt: 'de school', answer: 'the school' }]
  }), 'unit-1.json');
  assert.equal(lesson.book, 'New Interface VWO 1');
  assert.equal(lesson.cover, png);
  const saved = saveDeck([], lesson, null, []);
  assert.equal(saved[0].cover, png);
  assert.deepEqual(validateDeck({ ...lesson, book: '', cover: '' }), validateDeck({ ...lesson, book: undefined, cover: undefined }));
  assert.ok(!('cover' in validateDeck({ items: lesson.items })));
  for (const cover of ['https://example.com/a.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,<b>',
    'data:image/png;base64,' + 'A'.repeat(400_000), 42]) {
    assert.throws(() => validateDeck({ ...lesson, cover }), /omslag/i);
  }
});

test('a lesson link carries a whole list in the part after #, and broken links are refused', async () => {
  const { lessonLink, readLessonLink } = await import('./data.js');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const lesson = validateDeck({ id: 'ni-1', title: 'Unit 1', book: 'Boek', cover: png, fromLang: 'nl', toLang: 'en',
    items: [{ id: 'a', category: 'Lesson 1', prompt: 'geïnteresseerd', answer: 'interested' }] });
  const link = await lessonLink(lesson, 'https://example.org/app/?x=1#old');
  assert.match(link, /^https:\/\/example\.org\/app\/\?x=1#les=[A-Za-z0-9_-]+$/);
  assert.deepEqual(await readLessonLink(link), lesson);
  assert.deepEqual(await readLessonLink('Kijk: ' + link + ' \n'), lesson);
  assert.equal(await readLessonLink('https://example.org/app/'), null);
  await assert.rejects(readLessonLink(link.slice(0, -12)), /leslink/);
  await assert.rejects(readLessonLink('#les=!!!'), /leslink/);
});

test('a correct answer before the word is due keeps its box and date', () => {
  const data = {};
  record(data, 'food-de', 'brood', false, 'correct', now);
  const due = readState(data, 'food-de', 'brood', false).nextDue;
  assert.equal(due, now + 4 * 3600000);
  record(data, 'food-de', 'brood', false, 'correct', now + 60000);
  assert.equal(readState(data, 'food-de', 'brood', false).box, 2);
  assert.equal(readState(data, 'food-de', 'brood', false).nextDue, due);
  record(data, 'food-de', 'brood', false, 'correct', due);
  assert.equal(readState(data, 'food-de', 'brood', false).box, 3);
  record(data, 'food-de', 'brood', false, 'wrong', due + 1);
  assert.deepEqual([readState(data, 'food-de', 'brood', false).box, readState(data, 'food-de', 'brood', false).nextDue], [1, due + 1]);
});

test('missed words come back later in the round, at most twice, and only first answers count', () => {
  const words = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id }));
  const round = { words: words.slice(), results: [] };
  const answer = (grade) => {
    const word = round.words[round.results.length];
    const repeat = round.results.some(r => r.word === word);
    round.results.push({ word, grade, repeat });
    if (grade !== 'correct') requeue(round, word);
    return word.id;
  };
  assert.equal(answer('wrong'), 'a');
  assert.deepEqual(round.words.map(w => w.id), ['a', 'b', 'c', 'd', 'a', 'e']);
  answer('correct'); answer('correct'); answer('correct');
  assert.equal(answer('wrong'), 'a');
  assert.equal(answer('correct'), 'e');
  assert.equal(answer('typo'), 'a');
  assert.equal(round.results.length, round.words.length);
  assert.deepEqual(summarize(round.results), { correct: 4, typo: 0, wrong: 1 });
});

test('listening practice speaks the foreign word, keeps its own box and counts for the daily goal', () => {
  const word = en.items[0];
  const card = listening(en, word);
  assert.equal(card.question.text, word.answer);
  assert.equal(card.question.lang, 'en');
  assert.equal(card.answer, card.question);
  assert.equal(card.meaning.text, word.prompt);
  assert.equal(evaluate(word.answer.split('/')[0], card.answer.text, card.answer.lang), 'correct');
  const data = {};
  record(data, en.id, word.id, false, 'correct', now);
  record(data, en.id, word.id, 'listen', 'correct', now);
  record(data, en.id, word.id, 'listen', 'wrong', now);
  record(data, en.id, word.id, true, 'correct', now);
  assert.equal(readState(data, en.id, word.id, false).box, 2);
  assert.equal(readState(data, en.id, word.id, true).box, 2);
  assert.equal(readState(data, en.id, word.id, 'listen').box, 1);
  record(data, en.id, word.id, false, 'wrong', now);
  assert.equal(readState(data, en.id, word.id, 'listen').history[dayKey(today)].wrong, 1);
  assert.equal(dailyTotals(data)[dayKey(today)], 5);
  assert.deepEqual(validateProgress(JSON.parse(JSON.stringify(data))), data);
  assert.throws(() => validateProgress({ 'a:b': { box: 1, nextDue: 0, listen: { box: 0, nextDue: 0 } } }));
});

test('listening and dictation use the target voice but ask for different answers', () => {
  const deck = validateDeck({ fromLang: 'nl', toLang: 'fr', speechLang: 'fr-CA', items: [
    { prompt: 'de sleutel / sleutelkaart', answer: 'la clé / la carte magnétique' },
    { prompt: 'de lift', answer: "l'ascenseur (m)" }
  ] });
  const [key, lift] = deck.items;
  for (const reverse of [false, true]) {
    const translate = exerciseFor(deck, key, reverse, 'comprehension');
    const dictate = exerciseFor(deck, key, reverse, 'listen');
    assert.equal(translate.question.voice, 'fr-CA');
    assert.equal(spokenText(dictate.question), 'la clé');
    assert.equal(translate.question.text, 'la clé');
    assert.equal(translate.answer.lang, 'nl');
    assert.equal(gradeInput('de sleutelkaart', translate), 'correct');
    assert.equal(gradeInput('la clé', translate), 'wrong');
    assert.equal(gradeInput('la cle', dictate), 'correct');
    assert.equal(gradeInput('la carte magnétique', dictate), 'wrong');
    assert.equal(gradeInput('la carte magnétique', exerciseFor(deck, key, false, 'type')), 'correct');
    assert.equal(dictate.meaning.text, key.prompt);
    assert.equal(spokenText(exerciseFor(deck, lift, reverse, 'listen').question), "l'ascenseur");
  }
});

test('identical spoken questions accept every meaning without showing a written hint', () => {
  const deck = validateDeck({ toLang: 'en', items: [
    { prompt: 'de bank', answer: 'the bank' },
    { prompt: 'de oever', answer: 'the bank / the shore' },
    { prompt: 'de stoel', answer: 'the chair' }
  ] });
  const card = exerciseFor(deck, deck.items[0], false, 'comprehension');
  assert.equal(gradeInput('de bank', card), 'correct');
  assert.equal(gradeInput('de oever', card), 'correct');
  assert.equal(gradeInput('de stoel', card), 'wrong');
});

test('comprehension scores survive export, include daily counts and stay separate from dictation', () => {
  const progress = { 'd:w': { box: 4, nextDue: 17 } };
  record(progress, 'd', 'w', 'comprehension', 'correct', now);
  record(progress, 'd', 'w', 'listen', 'wrong', now);
  record(progress, 'd', 'w', true, 'correct', now);
  record(progress, 'd', 'w', false, 'typo', now);
  const restored = validateProgress(JSON.parse(JSON.stringify(progress)));
  assert.equal(readState(restored, 'd', 'w', 'comprehension').box, 2);
  assert.equal(readState(restored, 'd', 'w', 'listen').box, 1);
  assert.equal(readState(restored, 'd', 'w', false).box, 4);
  assert.equal(dailyTotals(restored)[dayKey(today)], 4);
  const combined = combinedState([false, 'listen', 'comprehension'].map(s => readState(restored, 'd', 'w', s)));
  assert.equal(combined.box, 1);
  assert.equal(combined.nextDue, now);
  assert.deepEqual(combined.history[dayKey(today)], { correct: 1, typo: 1, wrong: 1 });
  assert.equal(statistics([{}], () => combined, today).tries, 3);
  assert.throws(() => validateProgress({ 'd:w': { box: 1, nextDue: 0, comprehension: {} } }));
});

test('multiple choice avoids synonyms and ambiguous questions, even on small imported lists', () => {
  const deck = validateDeck({ toLang: 'fr', items: [
    { prompt: 'de sleutel', answer: 'la clé / la carte magnétique' },
    { prompt: 'de sleutel / sleutelkaart', answer: 'la clef' },
    { prompt: 'het pasje', answer: 'le badge / la carte magnetique' },
    { prompt: 'de kamer', answer: 'la chambre' },
    { prompt: 'het vertrek', answer: 'la CHAMBRE' },
    { prompt: 'het bed', answer: 'le lit', category: 'Andere' }
  ] });
  const card = exerciseFor(deck, deck.items[0], false, 'choice', () => 0.9);
  assert.equal(card.options.length, 3);
  assert.ok(card.options.includes(deck.items[0].answer));
  assert.ok(card.options.includes('le lit'));
  assert.equal(card.options.filter(o => o.toLowerCase() === 'la chambre').length, 1);
  const tooSmall = { ...deck, items: deck.items.slice(0, 3) };
  assert.equal(exerciseFor(tooSmall, tooSmall.items[0], false, 'choice').mode, 'type');
  const exact = exerciseFor(de, de.items[0], true, 'choice', () => 0);
  assert.equal(exact.options.length, 4);
  assert.equal(exact.answer.lang, 'nl');
  assert.ok(exact.options.every(option => de.items.some(w => w.prompt === option && w.category === de.items[0].category)));
  assert.notEqual(exact.options[0], de.items[0].prompt);
});

test('multiple choice always offers one valid answer for the bundled word lists in both directions', () => {
  for (const deck of lists.filter(d => d.type === 'words')) {
    for (const reverse of [false, true]) for (const word of deck.items) {
      const { options, answer } = exerciseFor(deck, word, reverse, 'choice', () => 0.34);
      assert.equal(options.length, 4, word.id);
      assert.equal(options.filter(o => evaluate(o.split('/')[0], answer.text, answer.lang) === 'correct').length, 1);
    }
  }
});

test('fill-in keeps context, gives single words a cue and accepts the missing text or the full answer', () => {
  const make = text => {
    const answer = { text, lang: 'fr' };
    return { answer, gap: makeGap(answer, () => 0.99) };
  };
  const phrase = make('Avez-vous une chambre libre ?');
  assert.deepEqual(phrase.gap, { before: 'Avez-vous une chambre ', missing: 'libre', after: ' ?', letters: false });
  assert.equal(gradeInput('libre', phrase), 'correct');
  assert.equal(gradeInput('liber', phrase), 'typo');
  assert.equal(gradeInput('liber', phrase, true), 'wrong');
  assert.equal(gradeInput('Avez vous une chambre libre?', phrase), 'correct');
  assert.equal(gradeInput('chambre', phrase), 'wrong');
  const noun = make("l'arrivée (f)");
  assert.equal(noun.gap.before, "l'");
  assert.equal(gradeInput('arrivee', noun), 'correct');
  assert.equal(gradeInput('note', make('la facture / la note')), 'correct');
  const single = make('réserver');
  assert.equal(single.gap.letters, true);
  assert.equal(gradeInput('eserver', single), 'correct');
  assert.equal(gradeInput('réserver', single), 'correct');
  assert.equal(gradeInput('!', single), 'wrong');
  assert.equal(make('…').gap, null);
  const german = makeGap({ text: 'der Tee', lang: 'de' }, () => 0);
  assert.equal(german.missing, 'Tee');
});

test('all bundled vocabulary gaps reconstruct the right phrase in either direction', () => {
  for (const deck of lists.filter(d => d.type === 'words')) {
    for (const reverse of [false, true]) for (const word of deck.items) {
      const card = exerciseFor(deck, word, reverse, 'gap', () => 0.5);
      const { before, missing, after } = card.gap;
      assert.equal(before + missing + after, spokenText(card.answer));
      assert.equal(gradeInput(missing, card), 'correct', word.id);
      assert.equal(gradeInput(spokenText(card.answer), card), 'correct', word.id);
    }
  }
});

test('mixed rounds balance available exercises, avoid duplicates and keep a retry in its original mode', () => {
  const all = practiceModes(de, true);
  assert.deepEqual(all, ['type', 'card', 'choice', 'gap', 'comprehension', 'listen']);
  assert.deepEqual(practiceModes(de, false), ['type', 'card', 'choice', 'gap']);
  assert.deepEqual(practiceModes(lists.find(d => d.type === 'grammar'), true), ['type', 'card', 'choice']);
  assert.equal(practiceModes({ items: [{}] }, true).includes('choice'), false);
  const round = mixedRound(de.items, 20, all, defaultState, now, () => 0.8);
  assert.equal(new Set(round.words).size, 20);
  const modes = [...round.plan.values()];
  for (let i = 0; i + all.length <= modes.length; i += all.length) {
    assert.deepEqual(new Set(modes.slice(i, i + all.length)), new Set(all));
  }
  assert.ok(modes.every((mode, i) => mode !== modes[i - 1]));
  const first = round.words[0];
  round.results.push({ word: first, grade: 'wrong', repeat: false });
  requeue(round, first);
  assert.equal(round.plan.get(round.words[4]), modes[0]);
  const tiny = mixedRound(de.items.slice(0, 2), 10, all, defaultState, now);
  assert.equal(tiny.words.length, 2);
});

test('mixed rounds prefer the words due for each particular exercise', () => {
  const [a, b, c] = de.items;
  const stateFor = (word, mode) => ({ box: 2, nextDue: word === (mode === 'listen' ? b : c) ? 0 : now + 10 });
  const round = mixedRound([a, b, c], 2, ['type', 'listen'], stateFor, now, () => 0.9);
  assert.deepEqual(round.words, [b, c]);
  assert.equal(round.plan.get(b), 'listen');
  assert.equal(round.plan.get(c), 'type');
});

test('a clue tells apart words that share a question, and a word hint is kept and shown', async () => {
  const { clue } = await import('./trainer.js');
  const deck = validateDeck({ fromLang: 'nl', toLang: 'en', items: [
    { id: 'perform', prompt: 'spelen / ten gehore brengen', answer: 'to perform / perform' },
    { id: 'play', prompt: 'spelen / optreden', answer: 'to play / play' },
    { id: 'show', prompt: 'optreden', answer: 'show' },
    { id: 'hard', prompt: 'moeilijk', answer: 'hard' },
    { id: 'difficult', prompt: 'moeilijk', answer: 'difficult / hard' },
    { id: 'loud', prompt: 'hard / luid', answer: 'loud', hint: 'van geluid' },
    { id: 'alone', prompt: 'alleen', answer: 'alone', hint: '  ' }
  ] });
  const item = id => deck.items.find(w => w.id === id);
  assert.match(clue(deck, item('perform'), false), /„pe”/);
  assert.match(clue(deck, item('play'), false), /„pl”/);
  assert.match(clue(deck, item('show'), false), /„s”/);
  // "hard" is a good answer for both, so there is nothing to tell apart.
  assert.equal(clue(deck, item('hard'), false), '');
  assert.equal(clue(deck, item('loud'), false), 'van geluid');
  assert.equal(clue(deck, item('alone'), false), '');
  assert.ok(!('hint' in item('alone')));
  // English to Dutch: "hard" is asked once as a word and once as moeilijk/hard.
  assert.equal(clue(deck, item('hard'), true), '');
  assert.equal(clue(deck, item('perform'), true), '');
  assert.equal(clue({ ...deck, type: 'grammar' }, item('perform'), false), '');
});

test('page, scripts, icons and offline cache refer to things that exist', () => {
  const html = file('index.html'), app = file('app.js'), icons = file('icons.svg');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  assert.equal(ids.size, [...html.matchAll(/\sid="/g)].length, 'Each id is used once');
  const used = [...app.matchAll(/\b(?:el|show|text|metrics)\('([a-z-]+)'/g)].map(m => m[1]);
  assert.ok(used.length > 100);
  assert.deepEqual([...new Set(used)].filter(id => !ids.has(id)), []);
  const symbols = [...html.matchAll(/icons\.svg#([a-z]+)/g), ...app.matchAll(/\bicon\('([a-z]+)'/g)].map(m => m[1]);
  assert.deepEqual([...new Set(symbols)].filter(name => !icons.includes(`id="${name}"`)), []);
  // A new app file that is missing from SHELL would only be noticed offline.
  const shell = file('sw.js').match(/const SHELL = \[([^\]]+)\]/)[1];
  const loaded = [...html.matchAll(/(?:src|href)="(\.\/[^"#]+)/g)].map(m => m[1]);
  for (const script of ['app.js', 'trainer.js', 'data.js']) {
    loaded.push(`./${script}`, ...[...file(script).matchAll(/from '(\.\/[^']+)'/g)].map(m => m[1]));
  }
  assert.deepEqual([...new Set(loaded)].filter(path => !shell.includes(`'${path}'`)), []);
});

test('the worker uses its copy when the server fails or takes too long', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { fire, get, missing, status } = worker();
  await fire('install');
  missing.add('app.js');
  assert.equal(await (await get('app.js')).text(), file('app.js'));
  status.slow = true;
  const answer = get('trainer.js');
  // Let the worker look in its cache and start the timer before time moves on.
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(4000);
  assert.equal(await (await answer).text(), file('trainer.js'));
});

test('unknown languages, unequal answers and words that start the same', async () => {
  const { clue, languageName } = await import('./trainer.js');
  assert.equal(languageName('de-AT'), 'Duits');
  assert.equal(languageName('sv'), 'SV');
  const deck = validateDeck({ toLang: 'en', items: [
    { id: 'a', prompt: 'de zon', answer: 'sun' }, { id: 'b', prompt: 'de zon', answer: 'sunshine' }
  ] });
  // "sun" is also how the other answer starts, so no letter can tell them apart.
  assert.equal(clue(deck, deck.items[0], false), 'Dit woord heeft in deze lijst meer vertalingen.');
  assert.match(clue(deck, deck.items[1], false), /„suns”/);
});

test('imported scores of any age keep working after an update', () => {
  // The formats that older versions of the app have saved or exported.
  const formats = {
    'hotel-de:first': { box: 5, nextDue: 0 },
    'hotel-de:directions': { box: 1, nextDue: 0, reverse: { box: 2, nextDue: 3 } },
    'hotel-de:history': { box: 2, nextDue: 3, history: { '2026-01-31': { correct: 1, typo: 0, wrong: 2 } } },
    'hotel-de:listening': { box: 1, nextDue: 0, listen: { box: 8, nextDue: 9 }, comprehension: { box: 3, nextDue: 4 } }
  };
  const copy = structuredClone(formats);
  assert.deepEqual(validateProgress(formats), copy);
  for (const word of ['first', 'directions', 'history', 'listening']) {
    for (const side of [false, true, 'listen', 'comprehension']) {
      const before = readState(formats, 'hotel-de', word, side).box;
      record(formats, 'hotel-de', word, side, 'correct', now);
      assert.equal(readState(formats, 'hotel-de', word, side).box, Math.min(8, before + 1), `${word} ${side}`);
    }
  }
  assert.doesNotThrow(() => validateProgress(formats));
});

test('another word from the list is wrong, not a spelling mistake', () => {
  const mixedUp = [];
  for (const deck of lists.filter(d => d.type === 'words')) for (const reverse of [false, true]) {
    for (const word of deck.items) {
      const card = exerciseFor(deck, word, reverse, 'type');
      for (const other of deck.items) {
        const typed = spokenText(sides(deck, other, reverse).answer);
        if (word !== other && gradeInput(typed, card) === 'typo') mixedUp.push(`${deck.id}: ${typed} for ${card.answer.text}`);
      }
    }
  }
  assert.deepEqual(mixedUp, []);
  const deck = validateDeck({ toLang: 'en', items: [
    { prompt: 'de hand', answer: 'the hand' }, { prompt: 'de tand', answer: 'the tooth' },
    { prompt: 'de ober', answer: 'the waiter' }, { prompt: 'het water', answer: 'the water' },
    { prompt: 'de kleur', answer: 'the color' }, { prompt: 'de kleur', answer: 'the colour' }
  ] });
  const [hand, , , water, color] = deck.items;
  const gap = exerciseFor(deck, hand, true, 'gap');
  assert.equal(gap.gap.missing, 'hand');
  assert.equal(gradeInput('tand', gap), 'wrong');
  assert.equal(gradeInput('hamd', gap), 'typo');
  const months = validateDeck({ items: [{ prompt: 'juni', answer: 'Juni' }, { prompt: 'juli', answer: 'Juli' }] });
  const june = exerciseFor(months, months.items[0], false, 'gap');
  assert.equal(june.gap.missing, 'uni');
  assert.equal(gradeInput('uli', june), 'wrong');
  assert.equal(gradeInput('the waiter', exerciseFor(deck, water, false, 'listen')), 'wrong');
  assert.equal(gradeInput('the watter', exerciseFor(deck, water, false, 'listen')), 'typo');
  assert.equal(gradeInput('de tand', exerciseFor(deck, hand, false, 'comprehension')), 'wrong');
  // Two cards with the same question: the other answer is not a mix-up of meanings.
  assert.equal(gradeInput('the colour', exerciseFor(deck, color, false, 'type')), 'typo');
});

test('leaving out umlaut dots is a spelling mistake, however many there are', () => {
  assert.equal(evaluate('die Brucke', 'die Brücke', 'de'), 'typo');
  assert.equal(evaluate('das Fruhstuck', 'das Frühstück', 'de'), 'typo');
  assert.equal(evaluate('das Fruehstuck', 'das Frühstück', 'de'), 'typo');
  assert.equal(evaluate('uber die Brucke für Fussganger', 'über die Brücke für Fußgänger', 'de'), 'typo');
  assert.equal(evaluate('der Fruhstuck', 'das Frühstück', 'de'), 'wrong');
  assert.equal(evaluate('das Fruhstuck', 'das Frühstück', 'de', true), 'wrong');
  assert.equal(evaluate('blau neu', 'blaue neue', 'de'), 'wrong');
});

test('pasted lines with = or a dash may contain commas', () => {
  const pairs = text => parseTable(text, { toLang: 'en' }).items.map(w => [w.prompt, w.answer]);
  assert.deepEqual(pairs('de hond = the dog\nja, graag = yes, please'), [['de hond', 'the dog'], ['ja, graag', 'yes, please']]);
  assert.deepEqual(pairs('nee, bedankt = no thanks'), [['nee, bedankt', 'no thanks']]);
  assert.deepEqual(pairs('ja, graag - yes, please\n\nde hond – the dog'), [['ja, graag', 'yes, please'], ['de hond', 'the dog']]);
  // A real table stays a table, also when a cell holds a dash.
  const table = text => parseTable(text).items.map(w => [w.category, w.prompt, w.answer]);
  assert.deepEqual(table('Unit 1 - A,de hond,der Hund'), [['Unit 1 - A', 'de hond', 'der Hund']]);
  assert.deepEqual(table('Unit 1 - A;ja, graag;gern'), [['Unit 1 - A', 'ja, graag', 'gern']]);
  assert.deepEqual(table('de hond, der Hund'), [['Algemeen', 'de hond', 'der Hund']]);
  assert.equal(parseDeck('Unit 1 - A, de hond, der Hund', 'les.csv').items[0].category, 'Unit 1 - A');
});

test('a lesson link still opens with text around it or broken over lines', async () => {
  const { lessonLink, readLessonLink } = await import('./data.js');
  const lesson = validateDeck({ id: 'les', items: [{ prompt: 'ja', answer: 'ja' }] });
  const link = await lessonLink(lesson, 'https://example.org/app/');
  const broken = link.slice(0, -20) + '\r\n' + link.slice(-20);
  for (const text of [`Hier is de les: ${link}.`, `${link}\nVeel succes!`, `<${link}>`, `${link} Groetjes`, broken]) {
    assert.deepEqual(await readLessonLink(text), lesson, text);
  }
});

test('the arrow keys walk through the accents of a letter, most used first', async () => {
  const { otherAccent } = await import('./trainer.js');
  const walk = (letter, lang, steps, step = 1) => {
    let shown = letter;
    for (let i = 0; i < steps; i++) { letter = otherAccent(letter, lang, step); shown += letter; }
    return shown;
  };
  assert.equal(walk('a', 'de', 2), 'aäa');
  assert.equal(walk('s', 'de-DE', 2), 'sßs');
  assert.equal(walk('e', 'fr', 5), 'eéèêëe');
  assert.equal(walk('e', 'fr', 5, -1), 'eëêèée');
  assert.equal(walk('O', 'fr', 3), 'OÔŒO');
  assert.equal(walk('S', 'de', 2), 'SẞS');
  for (const [letter, lang] of [['b', 'de'], ['e', 'de'], ['a', 'en'], ['a', 'sv'], [' ', 'fr'], ['', 'fr']]) {
    assert.equal(otherAccent(letter, lang), '', `${letter} ${lang}`);
  }
});

test('every special letter in the bundled answers can be typed with the arrow keys', async () => {
  const { otherAccent } = await import('./trainer.js');
  const missing = new Set();
  for (const deck of lists) for (const word of deck.items) for (const letter of word.answer.normalize('NFC')) {
    if (!/\p{L}/u.test(letter) || /[a-z]/i.test(letter)) continue;
    let typed = letter;
    for (let i = 0; i < 6 && typed && !/[a-z]/i.test(typed); i++) typed = otherAccent(typed, deck.toLang);
    if (!/^[a-z]$/i.test(typed)) missing.add(`${deck.toLang} ${letter}`);
  }
  assert.deepEqual([...missing], []);
});

test('accepting an answer gives the same scores as a correct answer at that moment', async () => {
  const { acceptAnswer } = await import('./trainer.js');
  const yesterday = { '2026-07-11': { correct: 2, typo: 0, wrong: 1 } };
  const starts = {
    'new word': {},
    'due word': { 'd:w': { box: 5, nextDue: now - 1, history: yesterday, reverse: { box: 3, nextDue: 0 }, listen: { box: 4, nextDue: 9 } } },
    'word that is not due': { 'd:w': { box: 5, nextDue: now + 9, reverse: { box: 3, nextDue: now + 9 }, listen: { box: 4, nextDue: now + 9 } } }
  };
  for (const [name, start] of Object.entries(starts)) for (const side of [false, true, 'listen']) for (const grade of ['typo', 'wrong']) {
    const expected = structuredClone(start), progress = structuredClone(start);
    record(expected, 'd', 'w', side, 'correct', now);
    const before = readState(progress, 'd', 'w', side);
    record(progress, 'd', 'w', side, grade, now);
    acceptAnswer(progress, 'd', 'w', side, { before, grade, at: now });
    assert.deepEqual(progress, expected, `${name}, ${side}, ${grade}`);
    assert.deepEqual(validateProgress(progress), progress);
  }
});

test('accepting an answer leaves other answers alone, also when the scores were erased meanwhile', async () => {
  const { acceptAnswer } = await import('./trainer.js');
  const answer = { before: { box: 1, nextDue: 0 }, grade: 'wrong', at: now };
  const progress = {};
  for (let i = 0; i < 3; i++) record(progress, 'd', 'w', false, 'wrong', now);
  acceptAnswer(progress, 'd', 'w', false, answer);
  assert.deepEqual(progress['d:w'].history[dayKey(today)], { correct: 1, typo: 0, wrong: 2 });
  const erased = {};
  acceptAnswer(erased, 'd', 'w', false, answer);
  assert.deepEqual(erased['d:w'].history[dayKey(today)], { correct: 1, typo: 0, wrong: 0 });
});

test('an accepted word does not come back in the round', async () => {
  const { unqueue } = await import('./trainer.js');
  const [a, b, c, d, e] = 'abcde'.split('').map(id => ({ id }));
  const round = { words: [a, b, c, d, e], results: [{ word: a, grade: 'wrong', repeat: false }] };
  requeue(round, a);
  unqueue(round, a);
  assert.deepEqual(round.words, [a, b, c, d, e]);
  // Without a planned repeat there is nothing to remove, not even the answered card.
  unqueue(round, a);
  assert.deepEqual(round.words, [a, b, c, d, e]);
});

test('a mistake stays on the list until a correct answer, for two weeks at most', async () => {
  const { recentlyMissed, missedAt, acceptAnswer } = await import('./trainer.js');
  const now = Date.now(), DAY = 86_400_000, progress = {};
  const state = () => readState(progress, 'd', 'w', false);
  assert.equal(recentlyMissed(state(), now), false);
  record(progress, 'd', 'w', false, 'wrong', now);
  assert.equal(recentlyMissed(state(), now), true);
  assert.equal(recentlyMissed(state(), now + 13 * DAY), true);
  assert.equal(recentlyMissed(state(), now + 15 * DAY), false);
  assert.equal(recentlyMissed(readState(progress, 'd', 'w', true), now), false);
  assert.deepEqual(validateProgress(JSON.parse(JSON.stringify(progress))), progress);
  record(progress, 'd', 'w', false, 'correct', now + 1);
  assert.equal(recentlyMissed(state(), now + 1), false);
  // A typo in a well-known word is a mistake too, unless it is accepted afterwards.
  const before = state(), at = before.nextDue;
  record(progress, 'd', 'w', false, 'typo', at);
  assert.equal(missedAt(state()), at);
  acceptAnswer(progress, 'd', 'w', false, { before, grade: 'typo', at });
  assert.equal(recentlyMissed(state(), at), false);
  // Scores from an older version have no moment, but box 1 with a history means a wrong answer.
  const history = { [dayKey(new Date(now))]: { correct: 0, typo: 0, wrong: 1 } };
  assert.equal(recentlyMissed({ box: 1, nextDue: now, history }, now), true);
  assert.equal(recentlyMissed({ box: 2, nextDue: now, history }, now), false);
  assert.throws(() => validateProgress({ 'd:w': { box: 1, nextDue: 0, missed: 'x' } }));
});

test('a mistakes round holds the latest mistakes, each in an exercise that went wrong', async () => {
  const { mistakesRound } = await import('./trainer.js');
  const words = Array.from({ length: 6 }, (_, i) => ({ id: String(i) }));
  const progress = {}, now = Date.now();
  record(progress, 'd', '0', false, 'wrong', now - 3000);
  record(progress, 'd', '1', 'listen', 'wrong', now - 2000);
  record(progress, 'd', '2', false, 'typo', now - 1000);
  record(progress, 'd', '3', false, 'correct', now);
  const stateFor = (word, mode) => readState(progress, 'd', word.id, mode === 'listen' ? 'listen' : false);
  const all = mistakesRound(words, 10, ['type', 'listen'], stateFor, now);
  assert.deepEqual([...all.plan].map(([w, mode]) => w.id + mode).sort(), ['0type', '1listen', '2type']);
  assert.deepEqual(mistakesRound(words, 2, ['type', 'listen'], stateFor, now).words.map(w => w.id).sort(), ['1', '2']);
  assert.deepEqual(mistakesRound(words, 10, ['type'], stateFor, now).words.map(w => w.id).sort(), ['0', '2']);
});

test('a test asks every word once and gives a grade from 1 to 10', async () => {
  const { testRound, schoolGrade, clue } = await import('./trainer.js');
  const words = Array.from({ length: 40 }, (_, i) => ({ id: String(i) }));
  const round = testRound(words);
  assert.equal(round.words.length, 40);
  assert.equal(new Set(round.words).size, 40);
  const grade = (correct, typo, wrong) => schoolGrade({ correct, typo, wrong });
  assert.deepEqual([grade(10, 0, 0), grade(0, 0, 10), grade(5, 0, 5), grade(7, 2, 1), grade(2, 0, 1)], [10, 1, 5.5, 8.2, 7]);
  // A hint is left out, unless the question is unclear without it.
  const list = { fromLang: 'nl', toLang: 'en', items: [
    { id: 'a', prompt: 'spelen', answer: 'to play', hint: 'tip' }, { id: 'b', prompt: 'de bank', answer: 'the bank', hint: 'geld' },
    { id: 'c', prompt: 'de bank', answer: 'the sofa' }] };
  assert.deepEqual(list.items.map(w => clue(list, w, false, true) && 'ja'), ['', 'ja', 'ja']);
  assert.equal(clue(list, list.items[0], false), 'tip');
  assert.equal(clue(list, list.items[1], false, true), 'geld');
});
