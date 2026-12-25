// Browser tests for app.js: they click and type in the real app in a hidden Chrome or Edge.
// Run from the project folder with: node --test tests-ui.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch } from './tests-browser.mjs';
import { evaluate } from './trainer.js';
import { PROGRESS, CUSTOM, validateDeck, validateProgress, lessonLink, readLessonLink } from './data.js';

const SETTINGS = 'taaltrainer_settings_v1';
const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const index = JSON.parse(file('decks.json'));
const deck = id => validateDeck(JSON.parse(file(`decks/${id}.json`)));
const hotel = deck('hotel-de');
const DAY = 86_400_000;
const own = (items, extra = {}) => validateDeck({ id: 'eigen', title: 'Eigen', fromLang: 'nl', toLang: 'de', items, ...extra });
const animals = own([
  { id: 'dog', prompt: 'de hond', answer: 'der Hund', category: 'Huisdieren' },
  { id: 'cat', prompt: 'de kat', answer: 'die Katze', category: 'Huisdieren' },
  { id: 'cow', prompt: 'de koe', answer: 'die Kuh', category: 'Boerderij' },
  { id: 'horse', prompt: 'het paard', answer: 'das Pferd', category: 'Boerderij' },
  { id: 'bird', prompt: 'de vogel', answer: 'der Vogel', category: 'Boerderij' }
]);
// Opens the app with the animal list selected.
const withAnimals = (settings = {}, extra = {}) => ({
  storage: { [CUSTOM]: [animals], [SETTINGS]: { id: 'eigen', ...settings }, ...extra }
});

let browser;
before(async () => { browser = await launch(); });
after(() => browser?.close());

// Opens the app, runs the steps and always closes the page. Closing also checks for page errors.
function ui(name, options, steps) {
  test(name, { timeout: 60_000 }, async () => {
    const page = await browser.open(options);
    try { await steps(page); } catch (error) { await page.close().catch(() => {}); throw error; }
    await page.close();
  });
}

async function asked(page, list) {
  const prompt = await page.text('#prompt-word');
  const word = list.items.find(w => w.prompt === prompt);
  assert.ok(word, `Unknown question: ${prompt}`);
  return word;
}

async function submit(page, value) {
  await page.type('#answer-input', value);
  await page.press('Enter');
  await page.until(() => !document.getElementById('response').hidden);
  return page.text('#feedback-title');
}

const right = word => word.answer.split('/')[0].trim();
const scores = page => page.storage(PROGRESS);

ui('first visit: every bundled list is offered and a correct answer is graded and saved', {}, async page => {
  assert.equal(await page.text('#deck-name'), 'Hotel & Camping');
  assert.equal(await page.run(() => document.getElementById('deck-select').options.length), index.length);
  assert.equal(await page.text('#round-position'), 'Woord 1 van 10');
  assert.equal(await page.visible('#notice'), false);
  const word = await asked(page, hotel);
  assert.equal(await submit(page, right(word)), 'Goed!');
  assert.equal(await page.text('#answer'), word.answer);
  assert.equal(await page.visible('#submitted'), false);
  assert.equal(await page.text('#round-score'), '1 goed');
  assert.equal(await page.text('#stat-due'), `${hotel.items.length - 1} te oefenen`);
  assert.equal(await page.text('#stat-goal'), 'Vandaag 1 van 20');
  const saved = await scores(page);
  assert.deepEqual(Object.keys(saved), [`hotel-de:${word.id}`]);
  assert.equal(saved[`hotel-de:${word.id}`].box, 2);
  assert.deepEqual(validateProgress(saved), saved);
  // Enter moves on, because the next button has the focus.
  await page.press('Enter');
  await page.until(() => document.getElementById('round-position').textContent === 'Woord 2 van 10');
  assert.equal(await page.run(() => document.activeElement.id), 'answer-input');
});

ui('typos and wrong answers show the correct spelling and what was typed', withAnimals(), async page => {
  const seen = {};
  for (let i = 0; i < 2; i++) {
    const word = await asked(page, animals);
    const input = i ? 'das Falsche' : right(word) + 'x';
    seen[i] = await submit(page, input);
    assert.equal(await page.text('#answer'), word.answer);
    assert.equal(await page.text('#submitted'), `Jouw antwoord: ${input}`);
    assert.equal((await scores(page))[`eigen:${word.id}`].box, 1);
    await page.click('#next-btn');
  }
  assert.deepEqual(seen, { 0: 'Bijna! Let op de spelling.', 1: 'Nog even oefenen' });
});

ui('an empty answer is not graded, "Ik weet het niet" is', withAnimals(), async page => {
  await page.type('#answer-input', '   ');
  await page.press('Enter');
  assert.equal(await page.visible('#response'), false);
  assert.equal(await scores(page), null);
  const word = await asked(page, animals);
  await page.click('#skip');
  assert.equal(await page.text('#feedback-title'), 'Nog even oefenen');
  const { history } = (await scores(page))[`eigen:${word.id}`];
  assert.deepEqual(Object.values(history), [{ correct: 0, typo: 0, wrong: 1 }]);
});

ui('a full round: a missed word returns, only first answers count, and the retry holds the missed word', withAnimals(), async page => {
  assert.match(await page.text('#short-list'), /bevat 5 woorden/);
  const order = [];
  let missed;
  while (await page.visible('#quiz')) {
    const word = await asked(page, animals);
    order.push(word.id);
    if (!missed) missed = word;
    const first = order.length === 1;
    await submit(page, first ? 'fout' : right(word));
    assert.equal((await page.text('#card-category')).includes('nog een keer'), order.length === 5);
    await page.click('#next-btn');
  }
  assert.equal(order.length, 6);
  // Three other cards come first.
  assert.equal(order[4], missed.id);
  assert.equal(await page.text('#result-line'), '4 van de 5 goed.');
  assert.equal(await page.text('#scores'), '4Goed0Spelfout1Nog oefenen');
  assert.match(await page.text('#review'), new RegExp(missed.answer));
  // The repeat was correct, but does not move the word up.
  assert.equal((await scores(page))[`eigen:${missed.id}`].box, 1);
  await page.click('#retry');
  assert.equal(await page.text('#round-position'), 'Woord 1 van 1');
  assert.equal((await asked(page, animals)).id, missed.id);
});

ui('flashcards show the answer first and then save the own rating', withAnimals({ mode: 'card' }), async page => {
  const word = await asked(page, animals);
  assert.equal(await page.visible('#answer-input'), false);
  assert.equal(await page.visible('#answer'), false);
  await page.click('#show-answer-btn');
  assert.equal(await page.text('#answer'), word.answer);
  assert.equal(await scores(page), null);
  await page.click('#rate-right');
  assert.equal((await scores(page))[`eigen:${word.id}`].box, 2);
  assert.equal(await page.text('#round-position'), 'Woord 2 van 5');
});

ui('switching between typing and flashcards keeps the question and the half-typed answer', withAnimals(), async page => {
  const word = await asked(page, animals);
  await page.type('#answer-input', 'der Hu');
  await page.click('#mode-card');
  assert.equal(await page.visible('#show-answer-btn'), true);
  await page.click('#mode-type');
  assert.equal((await asked(page, animals)).id, word.id);
  assert.equal(await page.run(() => document.getElementById('answer-input').value), 'der Hu');
});

ui('multiple choice works with the number keys', withAnimals({ mode: 'choice' }), async page => {
  const word = await asked(page, animals);
  const options = await page.run(() => [...document.querySelectorAll('#choices button span:last-child')].map(s => s.textContent));
  assert.equal(options.length, 4);
  assert.equal(new Set(options).size, 4);
  await page.press('9');
  assert.equal(await page.visible('#response'), false);
  await page.press(String(options.indexOf(right(word)) + 1));
  assert.equal(await page.text('#feedback-title'), 'Goed!');
  await page.press('Enter');
  const next = await asked(page, animals);
  const labels = await page.run(() => [...document.querySelectorAll('#choices button span:last-child')].map(s => s.textContent));
  const wrong = labels.find(label => label !== right(next));
  await page.click(`#choices button:nth-child(${labels.indexOf(wrong) + 1})`);
  assert.equal(await page.text('#feedback-title'), 'Nog even oefenen');
  assert.equal(await page.text('#submitted'), `Jouw antwoord: ${wrong}`);
});

ui('fill-in shows the phrase with a gap and accepts only the missing part', withAnimals({ mode: 'gap' }), async page => {
  const word = await asked(page, animals);
  const shown = await page.run(() => [...document.getElementById('gap').childNodes].map(n => n.nodeType === 3 ? n.data : null));
  const [article, noun] = word.answer.split(' ');
  assert.deepEqual(shown.map(s => s?.trim() ?? '_').filter(Boolean), [article, '_']);
  assert.equal(await submit(page, noun), 'Goed!');
  assert.equal(await page.visible('#gap'), false);
  assert.equal(await page.text('#answer'), word.answer);
});

ui('listening and dictation speak the foreign word without showing it', withAnimals({ mode: 'listen' }), async page => {
  const last = () => page.run(() => window.spoken.at(-1));
  const heard = await last();
  const word = animals.items.find(w => w.answer === heard.text);
  assert.equal(heard.lang, 'de-DE');
  assert.equal(await page.visible('#prompt-word'), false);
  assert.ok(!(await page.run(() => document.getElementById('quiz').innerText)).includes(heard.text));
  await page.click('#listen-slow');
  assert.ok((await last()).rate < 1);
  assert.equal(await submit(page, heard.text), 'Goed!');
  assert.equal(await page.text('#meaning'), `Betekenis: ${word.prompt}`);
  let saved = (await scores(page))[`eigen:${word.id}`];
  assert.deepEqual([saved.box, saved.listen.box], [1, 2]);

  await page.click('#mode-comprehension');
  assert.equal(await page.answer(true), 'Nieuwe ronde beginnen?');
  const spoken = await last();
  const second = animals.items.find(w => w.answer === spoken.text);
  assert.equal(await submit(page, second.prompt), 'Goed!');
  assert.equal(await page.text('#meaning'), `Gehoord: ${second.answer}`);
  saved = (await scores(page))[`eigen:${second.id}`];
  assert.equal(saved.comprehension.box, 2);
});

ui('a browser without speech disables listening and leaves it out of mixed practice',
  { ...withAnimals({ mode: 'listen' }), speech: false }, async page => {
    assert.deepEqual(await page.run(() => [...document.querySelectorAll('[data-mode]:disabled')].map(b => b.dataset.mode)),
      ['comprehension', 'listen']);
    assert.equal(await page.text('#mode-note'), 'Deze browser kan geen woorden voorlezen.');
    assert.equal(await page.text('#modes [aria-pressed=true]'), 'Typen');
    assert.equal(await page.visible('#hear-question'), false);
    await page.click('#mode-mixed');
    for (let i = 0; i < 5; i++) {
      assert.equal(await page.visible('#listen-area'), false);
      if (await page.visible('#show-answer-btn')) {
        await page.click('#show-answer-btn');
        await page.click('#rate-right');
      } else {
        const word = await asked(page, animals);
        if (await page.visible('#choices')) {
          await page.run(a => [...document.querySelectorAll('#choices button')].find(b => b.lastChild.textContent === a).click(), right(word));
        } else await submit(page, right(word));
        await page.click('#next-btn');
      }
    }
    assert.equal(await page.text('#result-line'), 'Alles goed!');
  });

ui('direction, exercise, round length and goal are remembered, with separate scores per direction', withAnimals(), async page => {
  await page.click('#direction');
  await page.click('[data-limit="20"]');
  await page.click('[data-goal="50"]');
  const german = await page.text('#prompt-word');
  const word = animals.items.find(w => w.answer === german);
  assert.equal(await submit(page, word.prompt), 'Goed!');
  const saved = (await scores(page))[`eigen:${word.id}`];
  assert.deepEqual([saved.box, saved.reverse.box], [1, 2]);
  await page.reload();
  assert.equal(await page.run(() => document.getElementById('direction').getAttribute('aria-label')), 'Duits naar Nederlands. Richting omdraaien');
  assert.equal(await page.text('[data-limit][aria-pressed=true]'), '20');
  assert.equal(await page.text('[data-goal][aria-pressed=true]'), '50');
  assert.equal(await page.text('#stat-goal'), 'Vandaag 1 van 50');
  assert.equal(await page.text('#stat-due'), '4 te oefenen');
});

ui('changing the category during a round asks first, and cancel changes nothing', withAnimals(), async page => {
  await submit(page, 'fout');
  await page.choose('#category-select', 'Boerderij');
  assert.equal(await page.answer(false), 'Nieuwe ronde beginnen?');
  assert.equal(await page.run(() => document.getElementById('category-select').value), '');
  assert.equal(await page.visible('#response'), true);
  await page.choose('#category-select', 'Boerderij');
  await page.answer(true);
  assert.equal(await page.text('#round-position'), 'Woord 1 van 3');
  assert.equal((await page.storage(SETTINGS)).category, 'Boerderij');
});

ui('a round without due words says so and does not move words ahead', withAnimals({}, {
  [PROGRESS]: Object.fromEntries(animals.items.map(w => [`eigen:${w.id}`, { box: 5, nextDue: Date.now() + 9 * DAY }]))
}), async page => {
  assert.match(await page.text('#short-list'), /niets aan de beurt/);
  assert.equal(await page.text('#stat-mastered'), '5 geleerd');
  const word = await asked(page, animals);
  const before = (await scores(page))[`eigen:${word.id}`];
  await submit(page, right(word));
  const { box, nextDue } = (await scores(page))[`eigen:${word.id}`];
  assert.deepEqual({ box, nextDue }, before);
});

ui('words can be pasted, checked, saved, practised, edited and deleted', {}, async page => {
  await page.click('[data-page=library]');
  await page.type('#paste-text', 'de hond\tthe dog\nde kat\tthe cat');
  await page.type('#paste-category', 'Unit 1');
  await page.choose('#paste-lang', 'en');
  await page.click('#paste-form [type=submit]');
  assert.equal(await page.text('#editor-title'), 'Lijst importeren');
  assert.equal(await page.run(() => document.getElementById('list-title').value), 'Unit 1');
  assert.equal(await page.storage(CUSTOM), null);
  await page.click('#edit-form [type=submit]');
  assert.equal(await page.text('#notice'), 'Lijst opgeslagen op dit apparaat.');
  const [saved] = await page.storage(CUSTOM);
  assert.deepEqual(saved.items.map(w => [w.category, w.prompt, w.answer]),
    [['Unit 1', 'de hond', 'the dog'], ['Unit 1', 'de kat', 'the cat']]);
  assert.equal(saved.toLang, 'en');

  await page.click('.tile .primary');
  const word = await asked(page, saved);
  assert.equal(await submit(page, word.answer), 'Goed!');

  // Editing keeps the codes, so the score still belongs to the word.
  await page.click('[data-page=library]');
  await page.click('.tile .actions button:nth-child(2)');
  await page.type('.word-editor [name=answer]', 'the hound');
  await page.click('#edit-form [type=submit]');
  await page.answer(true);
  const [edited] = await page.storage(CUSTOM);
  assert.equal(edited.id, saved.id);
  assert.deepEqual(edited.items.map(w => w.id), saved.items.map(w => w.id));
  assert.equal(edited.items[0].answer, 'the hound');
  assert.equal((await scores(page))[`${saved.id}:${word.id}`].box, 2);

  await page.click('.tile .danger');
  assert.equal(await page.answer(false), 'Eigen lijst verwijderen?');
  assert.equal((await page.storage(CUSTOM)).length, 1);
  await page.click('.tile .danger');
  await page.answer(true);
  assert.deepEqual(await page.storage(CUSTOM), []);
  await page.click('[data-page=practice]');
  assert.equal(await page.text('#deck-name'), 'Hotel & Camping');
  assert.equal((await scores(page))[`${saved.id}:${word.id}`].box, 2);
});

ui('leaving the editor with changes asks first', withAnimals(), async page => {
  await page.click('[data-page=library]');
  await page.click('.tile .actions button:nth-child(2)');
  await page.type('#list-title', 'Andere naam');
  await page.click('[data-page=practice]');
  assert.equal(await page.answer(false), 'Zonder opslaan stoppen?');
  assert.equal(await page.visible('#edit-form'), true);
  await page.click('#cancel-edit');
  await page.answer(true);
  assert.equal((await page.storage(CUSTOM))[0].title, 'Eigen');
});

ui('imported files are checked and their text is never run as HTML', {}, async page => {
  await page.click('[data-page=library]');
  await page.upload('#upload-deck-file', 'kapot.json', '{ kapot');
  await page.until(() => document.getElementById('notice').textContent === 'Dit is geen geldig JSON-bestand.');
  await page.upload('#upload-deck-file', 'leeg.json', '{"items":[]}');
  await page.until(() => document.getElementById('notice').textContent.startsWith('Voeg minstens'));
  const attack = '<img src=x onerror="window.hacked=true">';
  await page.upload('#upload-deck-file', 'les.json', JSON.stringify({
    title: attack, book: attack, fromLang: 'nl', toLang: 'de',
    items: [{ prompt: attack, answer: attack.replace('/', ''), category: attack, hint: attack }]
  }));
  await page.until(() => !document.getElementById('editor').hidden);
  await page.click('#edit-form [type=submit]');
  assert.ok((await page.text('.tile h2')).includes('<img'));
  await page.click('.tile .primary');
  assert.equal(await page.text('#prompt-word'), attack);
  await page.click('#skip');
  await page.click('[data-page=stats]');
  assert.equal(await page.run(() => window.hacked), undefined);
  assert.equal(await page.run(() => document.querySelectorAll('img[src=x]').length), 0);
});

ui('a semicolon CSV from a spreadsheet opens in the editor', {}, async page => {
  await page.click('[data-page=library]');
  await page.upload('#upload-deck-file', 'op-reis.csv', '\uFEFFcategorie;woord;vertaling\r\nOp reis;de sleutel;der Schlüssel\r\n');
  await page.until(() => !document.getElementById('editor').hidden);
  assert.deepEqual(await page.run(() => [...document.querySelectorAll('.word-editor input')].map(i => i.value)),
    ['de sleutel', 'der Schlüssel', 'Op reis', '']);
  assert.equal(await page.run(() => document.getElementById('list-title').value), 'op-reis');
});

ui('progress can be exported, erased and imported again without touching other words', withAnimals({}, {
  [PROGRESS]: { 'eigen:dog': { box: 4, nextDue: 5, listen: { box: 3, nextDue: 6 } }, 'hotel-de:tent': { box: 2, nextDue: 7 } }
}), async page => {
  const before = await scores(page);
  await page.click('[data-page=stats]');
  await page.click('#export-btn');
  const exported = await page.run(() => window.downloads.at(-1).text());
  assert.equal(await page.run(() => window.downloadName), 'taaltrainer-voortgang.json');
  assert.deepEqual(JSON.parse(exported), before);

  await page.click('#reset-btn');
  assert.equal(await page.answer(false), 'Opnieuw beginnen?');
  assert.deepEqual(await scores(page), before);
  await page.click('#reset-btn');
  await page.answer(true);
  await page.until(() => document.getElementById('notice').textContent.includes('gewist'));
  assert.deepEqual(await scores(page), { 'hotel-de:tent': before['hotel-de:tent'] });

  await page.upload('#import-file', 'fout.json', '{"eigen:dog":{"box":99,"nextDue":0}}');
  await page.until(() => document.getElementById('notice').textContent.startsWith('Ongeldige voortgang'));
  await page.upload('#import-file', 'voortgang.json', exported);
  assert.equal(await page.answer(true), 'Voortgang importeren?');
  await page.until(() => document.getElementById('notice').textContent === 'Voortgang geïmporteerd.');
  assert.deepEqual(await scores(page), before);
  // An old export knows only one direction and keeps the scores of the other exercises.
  await page.upload('#import-file', 'oud.json', '{"eigen:dog":{"box":2,"nextDue":1}}');
  await page.answer(true);
  await page.until(key => JSON.parse(localStorage.getItem(key))['eigen:dog'].box === 2, PROGRESS);
  assert.deepEqual((await scores(page))['eigen:dog'].listen, { box: 3, nextDue: 6 });
  assert.deepEqual((await scores(page))['hotel-de:tent'], before['hotel-de:tent']);
});

ui('unreadable saved data is reported and never overwritten',
  { storage: { [PROGRESS]: '{ kapot', [CUSTOM]: [animals, { id: 'stuk' }] } }, async page => {
    assert.match(await page.text('#notice'), /konden niet worden gelezen/);
    await submit(page, right(await asked(page, hotel)));
    assert.match(await page.text('#notice'), /niet overschreven/);
    assert.equal(await page.run(key => localStorage.getItem(key), PROGRESS), '{ kapot');
    assert.equal((await page.storage(CUSTOM)).length, 2);
    await page.click('[data-page=library]');
    assert.equal(await page.text('.tile h2'), 'Eigen');
  });

ui('a full storage is reported instead of failing silently', withAnimals(), async page => {
  await page.run(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  assert.equal(await submit(page, right(await asked(page, animals))), 'Goed!');
  assert.match(await page.text('#notice'), /Opslaan lukt niet/);
});

ui('a bundled list that cannot be loaded does not stop the others', withAnimals(), async page => {
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    const original = window.fetch;
    window.fetch = url => String(url).includes('hotel-fr') ? Promise.reject(new TypeError('offline')) : original(url);` });
  await page.reload();
  assert.match(await page.text('#notice'), /Niet alle standaardlijsten/);
  assert.equal(await page.run(() => document.getElementById('deck-select').options.length), index.length);
  assert.equal(await page.text('#deck-name'), 'Eigen');
});

test('a lesson link opens for checking, is removed from the address and is saved only on request', { timeout: 60_000 }, async () => {
  const link = await lessonLink(animals, browser.server.address);
  const page = await browser.open({ path: link.slice(browser.server.address.length) });
  await page.until(() => !document.getElementById('editor').hidden);
  assert.equal(await page.run(() => location.hash), '');
  assert.equal(await page.run(() => document.querySelectorAll('.word-editor').length), animals.items.length);
  assert.equal(await page.storage(CUSTOM), null);
  await page.click('#edit-form [type=submit]');
  assert.deepEqual(await page.storage(CUSTOM), [animals]);
  // The share button makes the same link again.
  await page.run(() => {
    Object.defineProperty(navigator, 'share', { value: async data => { window.shared = data; } });
  });
  await page.click('.tile .actions button:nth-child(3)');
  await page.until(() => window.shared);
  assert.deepEqual(await readLessonLink(await page.run(() => window.shared.url)), animals);
  await page.type('#link-text', 'https://example.org/');
  await page.click('#link-form [type=submit]');
  await page.until(() => document.getElementById('notice').textContent.startsWith('Dit is geen leslink'));
  await page.close();
});

ui('the library filters on word and language and opens the matching category', {}, async page => {
  await page.click('[data-page=library]');
  assert.equal(await page.text('#list-count'), `${index.length} woordenlijsten`);
  await page.type('#list-query', 'apotheek');
  await page.until(() => document.getElementById('list-count').textContent === '3 woordenlijsten');
  await page.choose('#list-language', 'fr');
  assert.equal(await page.text('#list-count'), '1 woordenlijst');
  await page.click('.tile:not([hidden]) .primary');
  assert.equal(await page.text('#deck-name'), 'Gezondheid & Hulp');
  assert.equal(await page.run(() => document.getElementById('category-select').value), 'Bij de apotheek');
  assert.equal(await page.text('#round-position'), 'Woord 1 van 10');
  await page.click('[data-page=library]');
  await page.type('#list-query', 'bestaat niet');
  await page.until(() => document.getElementById('list-count').textContent === 'Geen woordenlijsten gevonden.');
  await page.click('#clear-filters');
  assert.equal(await page.text('#list-count'), `${index.length} woordenlijsten`);
});

ui('grammar lists are strict and have no gap or listening exercises', { storage: { [SETTINGS]: { id: 'grammar-fr-present', mode: 'gap' } } }, async page => {
  const grammar = deck('grammar-fr-present');
  assert.equal(await page.text('#deck-kind'), 'Grammatica');
  assert.equal(await page.text('#modes [aria-pressed=true]'), 'Typen');
  for (const mode of ['gap', 'comprehension', 'listen']) assert.equal(await page.visible(`#mode-${mode}`), false);
  assert.equal(await page.visible('#direction'), false);
  const word = await asked(page, grammar);
  // In a word list one extra letter would only be a spelling mistake.
  assert.equal(evaluate(right(word) + 'x', word.answer, 'fr'), 'typo');
  assert.equal(await submit(page, right(word) + 'x'), 'Nog even oefenen');
});

const today = new Date();
const day = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
ui('the progress page adds up the answers and starts a round with difficult words', withAnimals({ goal: 10 }, {
  [PROGRESS]: {
    'eigen:dog': { box: 4, nextDue: Date.now() + DAY, history: { [day]: { correct: 6, typo: 0, wrong: 0 } } },
    'eigen:cat': { box: 1, nextDue: 0, history: { [day]: { correct: 1, typo: 1, wrong: 2 } } }
  }
}), async page => {
  assert.equal(await page.text('#stat-goal'), 'Dagdoel gehaald (10)');
  await page.click('[data-page=stats]');
  assert.equal(await page.text('#totals'), '1 / 5Geleerd4Te oefenen70%Goed beantwoord');
  assert.equal(await page.text('#week-total'), '10 antwoorden in deze richting');
  assert.equal(await page.run(() => document.querySelectorAll('#chart > div').length), 7);
  assert.match(await page.run(() => document.querySelector('#chart > div:last-child').ariaLabel), /7 goed, 3 nog oefenen/);
  assert.equal(await page.text('#hard-list'), 'de katdie Katze3 van 4');
  await page.click('#practice-hard');
  assert.equal(await page.text('#round-position'), 'Woord 1 van 1');
  assert.equal(await page.text('#prompt-word'), 'de kat');
});

test('after one visit the whole app works without a connection', { timeout: 60_000 }, async () => {
  const page = await browser.open();
  try {
    await page.until(() => document.getElementById('status-text').textContent === 'Offline beschikbaar');
    browser.server.online = false;
    await page.reload();
    assert.equal(await page.visible('#notice'), false);
    assert.equal(await page.run(() => document.getElementById('deck-select').options.length), index.length);
    await page.choose('#deck-select', 'time-fr');
    await page.until(() => document.getElementById('deck-name').textContent === 'Getallen & Tijd');
    assert.equal(await submit(page, right(await asked(page, deck('time-fr')))), 'Goed!');
  } finally {
    browser.server.online = true;
    await page.close();
  }
});

for (const width of [320, 390, 768]) {
  ui(`nothing falls outside a ${width} pixel wide screen`, { ...withAnimals({ mode: 'choice' }), width, height: 740 }, async page => {
    const fits = async name => {
      // A phone zooms out for wide content, so compare with the width that was asked for.
      const content = await page.run(() => document.documentElement.scrollWidth);
      assert.ok(content <= width, `${name}: ${content} pixels on a screen of ${width}`);
    };
    await fits('practice');
    if (width < 700) {
      assert.equal(await page.visible('#mode-type'), false);
      await page.click('#mobile-options');
      assert.equal(await page.visible('#mode-type'), true);
      await fits('settings');
      await page.click('#mode-type');
      assert.equal(await page.visible('#mode-type'), false);
    }
    await page.click('[data-page=stats]');
    await fits('stats');
    await page.click('[data-page=library]');
    await fits('library');
    await page.click('.tile .actions button:nth-child(2)');
    await fits('editor');
  });
}

ui('every visible control has a name for screen readers', withAnimals(), async page => {
  await page.send('Accessibility.enable');
  const check = async place => {
    const { nodes } = await page.send('Accessibility.getFullAXTree');
    const controls = nodes.filter(n => !n.ignored && ['button', 'textbox', 'searchbox', 'combobox', 'checkbox'].includes(n.role?.value));
    assert.ok(controls.length > 3, place);
    assert.deepEqual(controls.filter(n => !n.name?.value.trim()).map(n => `${place}: ${n.role.value}`), []);
  };
  await check('practice');
  await submit(page, 'fout');
  await check('feedback');
  await page.click('[data-page=stats]');
  await check('stats');
  await page.click('[data-page=library]');
  await check('library');
  await page.click('.tile .actions button:nth-child(2)');
  await check('editor');
});

ui('scores from two open tabs are both kept', withAnimals(), async first => {
  const second = await browser.open({ shared: first });
  const practised = [];
  for (const [page, category] of [[first, 'Huisdieren'], [second, 'Boerderij']]) {
    await page.choose('#category-select', category);
    const word = await asked(page, animals);
    await submit(page, right(word));
    practised.push(`eigen:${word.id}`);
  }
  await second.close();
  assert.deepEqual(Object.keys(await scores(first)), practised);
});

ui('lists from two open tabs are both kept, also after a deletion', withAnimals(), async first => {
  const second = await browser.open({ shared: first });
  const add = async (page, title) => {
    await page.click('[data-page=library]');
    await page.click('#new-list');
    await page.type('#list-title', title);
    await page.type('[name=prompt]', 'ja');
    await page.type('[name=answer]', 'oui');
    await page.click('#edit-form [type=submit]');
  };
  const titles = async () => (await first.storage(CUSTOM)).map(list => list.title);
  await add(first, 'Een');
  await add(second, 'Twee');
  assert.deepEqual(await titles(), ['Eigen', 'Een', 'Twee']);
  // The first tab does not know "Twee" yet and must not remove it.
  await first.click('.tile .danger');
  await first.answer(true);
  assert.deepEqual(await titles(), ['Een', 'Twee']);
  await second.close();
});

ui('erasing the scores of one list keeps what another tab saved', withAnimals(), async first => {
  const second = await browser.open({ shared: first });
  await second.choose('#deck-select', 'hotel-de');
  const word = await asked(second, hotel);
  await submit(second, right(word));
  await second.close();
  await first.click('[data-page=stats]');
  await first.click('#reset-btn');
  await first.answer(true);
  assert.deepEqual(Object.keys(await scores(first)), [`hotel-de:${word.id}`]);
});

ui('a CSV that Excel saved in the Windows character set keeps its umlauts',
  {}, async page => {
    await page.click('[data-page=library]');
    // In Windows-1252 the letter ü is the single byte FC.
    await page.upload('#upload-deck-file', 'excel.csv', [...Buffer.from('de sleutel;der Schlüssel', 'latin1')]);
    await page.until(() => !document.getElementById('editor').hidden);
    assert.equal(await page.run(() => document.querySelector('[name=answer]').value), 'der Schlüssel');
  });

const accents = own([{ id: 'key', prompt: 'de sleutel', answer: 'der Schlüssel' }]);
const value = (page, selector = '#answer-input') => page.run(s => document.querySelector(s).value, selector);

ui('the up arrow puts an accent on the letter before the cursor', { storage: { [CUSTOM]: [accents], [SETTINGS]: { id: 'eigen' } } }, async page => {
  assert.equal(await page.visible('#accent-hint'), true);
  assert.equal(await page.text('#accent-hint'), 'Druk na een letter op ↑ voor ä, ö, ü of ß.');
  await page.type('#answer-input', 'der Schlu');
  await page.press('ArrowUp');
  await page.insert('ssel');
  assert.equal(await value(page), 'der Schlüssel');
  // Halfway the word, the cursor stays where it was.
  await page.run(() => document.getElementById('answer-input').setSelectionRange(9, 9));
  await page.press('ArrowUp');
  await page.insert('X');
  assert.equal(await value(page), 'der SchluXssel');
  await page.type('#answer-input', 'der Schlu');
  await page.press('ArrowDown');
  await page.insert('ssel');
  await page.press('Enter');
  assert.equal(await page.text('#feedback-title'), 'Goed!');
});

ui('French accents follow each other, and a letter without accents stays', { storage: { [SETTINGS]: { id: 'food-fr' } } }, async page => {
  assert.match(await page.text('#accent-hint'), /^Druk na een letter op ↑ voor é, .* ç\. Druk vaker voor andere accenten\.$/);
  await page.type('#answer-input', 'e');
  const seen = [];
  for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown']) { await page.press(key); seen.push(await value(page)); }
  assert.deepEqual(seen, ['é', 'è', 'ê', 'è']);
  await page.type('#answer-input', 'b');
  await page.press('ArrowUp');
  assert.equal(await value(page), 'b');
  // With a selection the arrow only moves the cursor.
  await page.type('#answer-input', 'cle');
  await page.run(() => document.getElementById('answer-input').setSelectionRange(1, 3));
  await page.press('ArrowUp');
  assert.equal(await value(page), 'cle');
  // English has no accents, so there is nothing to explain.
  await page.choose('#deck-select', 'food-en');
  await page.until(() => document.getElementById('deck-info').textContent.includes('Engels'));
  assert.equal(await page.visible('#accent-hint'), false);
});

ui('the list editor uses the language of each column and notices the change', withAnimals(), async page => {
  await page.click('[data-page=library]');
  await page.click('.tile .actions button:nth-child(2)');
  assert.equal(await page.visible('#editor-accents'), true);
  await page.type('[name=prompt]', 's');
  await page.press('ArrowUp');
  assert.equal(await value(page, '[name=prompt]'), 's');
  await page.choose('#target', 'fr');
  await page.run(() => { const input = document.querySelector('[name=answer]'); input.value = 'c'; input.focus(); });
  await page.press('ArrowUp');
  assert.equal(await value(page, '[name=answer]'), 'ç');
});

ui('an accent alone counts as a change to the list', withAnimals(), async page => {
  await page.click('[data-page=library]');
  await page.click('.tile .actions button:nth-child(2)');
  // "die Kuh" is the third word; put the cursor after its u.
  await page.run(() => {
    const input = document.querySelectorAll('[name=answer]')[2];
    input.focus();
    input.setSelectionRange(6, 6);
  });
  await page.press('ArrowUp');
  await page.click('#cancel-edit');
  assert.equal(await page.answer(false), 'Zonder opslaan stoppen?');
  await page.click('#edit-form [type=submit]');
  await page.until(() => !document.getElementById('library').hidden);
  assert.equal((await page.storage(CUSTOM))[0].items[2].answer, 'die Küh');
});

ui('a phone does not explain a key that it does not have', { ...withAnimals(), width: 390, height: 740, touch: true }, async page => {
  assert.equal(await page.visible('#type-hint'), true);
  assert.equal(await page.visible('#accent-hint'), false);
});

ui('"Toch goed" counts a rejected answer as correct and the word does not come back', withAnimals(), async page => {
  const word = await asked(page, animals);
  await submit(page, 'een ander goed antwoord');
  assert.equal(await page.text('#round-position'), 'Woord 1 van 6');
  assert.equal((await scores(page))[`eigen:${word.id}`].box, 1);
  await page.click('#accept');
  assert.equal(await page.text('#feedback-title'), 'Toch goed gerekend');
  assert.equal(await page.run(() => document.getElementById('feedback').dataset.grade), 'correct');
  assert.equal(await page.text('#answer'), word.answer);
  assert.equal(await page.visible('#accept'), false);
  assert.equal(await page.text('#round-position'), 'Woord 1 van 5');
  assert.equal(await page.text('#round-score'), '1 goed');
  assert.equal(await page.text('#stat-goal'), 'Vandaag 1 van 20');
  const saved = (await scores(page))[`eigen:${word.id}`];
  assert.equal(saved.box, 2);
  assert.deepEqual(Object.values(saved.history), [{ correct: 1, typo: 0, wrong: 0 }]);
  // The focus is back on the next button, so Enter continues.
  await page.press('Enter');
  for (let i = 1; i < 5; i++) {
    assert.equal(await submit(page, right(await asked(page, animals))), 'Goed!');
    await page.press('Enter');
  }
  assert.equal(await page.text('#result-line'), 'Alles goed!');
  assert.equal(await page.visible('#retry'), false);
});

ui('"Toch goed" works with Tab and Enter, for a typo in the last word as well',
  { storage: { [CUSTOM]: [own(animals.items.slice(0, 1))], [SETTINGS]: { id: 'eigen' } } }, async page => {
    assert.equal(await submit(page, 'der Hunt'), 'Bijna! Let op de spelling.');
    assert.equal(await page.text('#next-btn'), 'Volgende');
    await page.press('Tab');
    assert.equal(await page.run(() => document.activeElement.id), 'accept');
    await page.press('Enter');
    assert.equal(await page.text('#next-btn'), 'Bekijk resultaat');
    await page.press('Enter');
    assert.equal(await page.text('#result-line'), 'Alles goed!');
  });

ui('"Toch goed" on a repeated word helps the round but not the score', withAnimals(), async page => {
  const missed = await asked(page, animals);
  await submit(page, 'fout');
  for (let i = 0; i < 3; i++) {
    await page.click('#next-btn');
    await submit(page, right(await asked(page, animals)));
  }
  await page.click('#next-btn');
  assert.equal((await asked(page, animals)).id, missed.id);
  const before = (await scores(page))[`eigen:${missed.id}`];
  await submit(page, 'weer fout');
  assert.equal(await page.text('#round-position'), 'Woord 5 van 7');
  await page.click('#accept');
  assert.equal(await page.text('#round-position'), 'Woord 5 van 6');
  assert.deepEqual((await scores(page))[`eigen:${missed.id}`], before);
});

ui('"Toch goed" is only offered for a typed answer that was rejected', withAnimals(), async page => {
  await submit(page, right(await asked(page, animals)));
  assert.equal(await page.visible('#accept'), false);
  await page.click('#next-btn');
  await page.click('#skip');
  assert.equal(await page.visible('#next-btn'), true);
  assert.equal(await page.visible('#accept'), false);
  await page.click('#mode-choice');
  await page.answer(true);
  const word = await asked(page, animals);
  await page.run(a => [...document.querySelectorAll('#choices button')].find(b => b.lastChild.textContent !== a).click(), right(word));
  assert.equal(await page.text('#feedback-title'), 'Nog even oefenen');
  assert.equal(await page.visible('#accept'), false);
  await page.click('#mode-listen');
  await page.answer(true);
  await submit(page, 'fout');
  assert.equal(await page.visible('#accept'), true);
  const heard = await page.run(() => window.spoken.at(-1).text);
  await page.click('#accept');
  const saved = (await scores(page))[`eigen:${animals.items.find(w => w.answer === heard).id}`];
  assert.equal(saved.listen.box, 2);
});

ui('the mistakes button starts a round with only the missed words and empties by itself', withAnimals(), async page => {
  assert.equal(await page.text('#mistakes-btn'), 'Geen recente fouten');
  assert.equal(await page.run(() => document.getElementById('mistakes-btn').disabled), true);
  const missed = [];
  for (const input of ['fout', 'x']) {
    const word = await asked(page, animals);
    missed.push(word.id);
    await submit(page, input === 'x' ? right(word) + 'x' : input);
    await page.click('#next-btn');
  }
  assert.equal(await page.text('#mistakes-btn'), 'Fouten oefenen (2)');
  // The list survives a reload, and one tap is enough when no round is going on.
  await page.reload();
  await page.click('#mistakes-btn');
  assert.equal(await page.text('#round-position'), 'Woord 1 van 2');
  const seen = [];
  while (await page.visible('#quiz')) {
    const word = await asked(page, animals);
    seen.push(word.id);
    await submit(page, right(word));
    await page.click('#next-btn');
  }
  assert.deepEqual(seen.sort(), missed.sort());
  assert.equal(await page.text('#mistakes-btn'), 'Geen recente fouten');
});

ui('mistakes from dictation return as dictation in mixed practice', withAnimals({ mode: 'mixed' }, {
  [PROGRESS]: { 'eigen:dog': { box: 3, nextDue: 5, listen: { box: 1, nextDue: Date.now(), missed: Date.now() } } }
}), async page => {
  assert.equal(await page.text('#mistakes-btn'), 'Fouten oefenen (1)');
  await page.click('#mistakes-btn');
  assert.equal(await page.visible('#listen-area'), true);
  assert.equal(await submit(page, 'der Hund'), 'Goed!');
  assert.equal(await page.text('#mistakes-btn'), 'Geen recente fouten');
});

ui('a test asks each word once without feedback and ends with a grade', withAnimals({ mode: 'listen' }), async page => {
  await page.click('#test-btn');
  assert.deepEqual(await page.run(() => [...document.getElementById('test-category').options].map(o => o.text)),
    ['Hele lijst (5 woorden)', 'Huisdieren (2 woorden)', 'Boerderij (3 woorden)']);
  await page.click('#start-test');
  await page.until(() => !document.getElementById('stop-test').hidden);
  const seen = [];
  for (let i = 0; i < 5; i++) {
    assert.equal(await page.text('#round-position'), `Woord ${i + 1} van 5`);
    assert.equal(await page.text('#check-btn'), 'Volgende');
    for (const id of ['#round-score', '#word-counts', '#hint', '#mistakes-btn', '.settings', '#response']) {
      assert.equal(await page.visible(id), false, id);
    }
    const word = await asked(page, animals);
    seen.push(word.id);
    await page.type('#answer-input', i === 0 ? 'iets anders' : i === 1 ? right(word) + 'x' : right(word));
    await page.press('Enter');
  }
  assert.equal(new Set(seen).size, 5);
  assert.equal(await page.text('#summary-title'), 'Toets afgerond!');
  assert.equal(await page.text('#grade'), 'Cijfer 7,3');
  assert.equal(await page.text('#result-line'), '3 van de 5 goed. Een spelfout kost een half punt.');
  assert.equal(await page.text('#mistakes-btn'), 'Fouten oefenen (2)');
  assert.equal(await page.visible('.settings'), true);
  // Accepting the rejected answer raises the grade and corrects the score.
  await page.click('#review .entry button');
  assert.equal(await page.text('#grade'), 'Cijfer 9,1');
  assert.equal(await page.text('#mistakes-btn'), 'Fouten oefenen (1)');
  assert.equal((await scores(page))[`eigen:${seen[0]}`].box, 2);
  await page.click('#again');
  assert.equal(await page.visible('#stop-test'), false);
  assert.equal(await page.text('#round-position'), 'Woord 1 van 5');
});

ui('a test can cover one category in the other direction and can be stopped', withAnimals(), async page => {
  await page.click('#test-btn');
  await page.click('#test-dialog [value=cancel]');
  assert.equal(await page.visible('#stop-test'), false);
  await page.click('#test-btn');
  await page.choose('#test-category', 'Boerderij');
  await page.choose('#test-direction', 'reverse');
  await page.click('#start-test');
  await page.until(() => !document.getElementById('stop-test').hidden);
  assert.equal(await page.text('#round-position'), 'Woord 1 van 3');
  const german = await page.text('#prompt-word');
  assert.ok(animals.items.some(w => w.answer === german && w.category === 'Boerderij'));
  await page.click('#skip');
  assert.equal(await page.text('#round-position'), 'Woord 2 van 3');
  await page.click('#stop-test');
  assert.equal(await page.answer(false), 'Toets stoppen?');
  assert.equal(await page.text('#round-position'), 'Woord 2 van 3');
  await page.click('#stop-test');
  await page.answer(true);
  assert.equal(await page.visible('.settings'), true);
  assert.equal(await page.text('#mistakes-btn'), 'Fouten oefenen (1)');
});
