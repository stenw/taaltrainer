import {
  LANGUAGES, AUDIO_MODES, languageName, clue, dailyTotals, goalStreak, dayKey, sides, listening, spokenText,
  accents, otherAccent, practiceModes, exerciseFor, gradeInput, readState, record, acceptAnswer, makeRound, mixedRound, mistakesRound, testRound, schoolGrade, recentlyMissed, combinedState, requeue, unqueue, summarize, statistics
} from './trainer.js';
import { PROGRESS, CUSTOM, COVER_LIMIT, LINK_PREFIX, lessonLink, readLessonLink, newId, validateProgress, validateDeck, decodeText, parseDeck, parseTable, makeDeckSearch, saveDeck } from './data.js';

const el = id => document.getElementById(id);
const all = selector => Array.from(document.querySelectorAll(selector));
const show = (id, visible) => { el(id).hidden = !visible; };
const text = (id, value) => { el(id).textContent = value; };
const wordsLabel = n => `${n} ${n === 1 ? 'woord' : 'woorden'}`;
const FEEDBACK = { correct: 'Goed!', typo: 'Bijna! Let op de spelling.', wrong: 'Nog even oefenen' };
const PREFERENCES = 'taaltrainer_settings_v1';
let bundled = [], custom = [], deck, progress = {}, page, round, current, draft;
let category = '', reverse = false, mode = 'type', limit = 10, goal = 20;
const locked = new Set();
const MODES = {
  type: 'Typen', card: 'Kaartjes', choice: 'Meerkeuze', gap: 'Invullen',
  comprehension: 'Luisteren', listen: 'Dictee', mixed: 'Gemengd'
};
const speechAvailable = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
const displayText = value => value.replace(/ +([?!:;])/g, '\u00a0$1');

function element(tag, className = '', value = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
}

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', './icons.svg#' + name);
  svg.append(use);
  return svg;
}

function message(value = '', success = false) {
  text('notice', value);
  el('notice').classList.toggle('ok', success);
  show('notice', value);
  if (value) el('notice').scrollIntoView({ block: 'nearest' });
}

function ask(title, body, confirmLabel) {
  const dialog = el('dialog');
  text('dialog-title', title);
  text('dialog-message', body);
  text('confirm-btn', confirmLabel);
  dialog.returnValue = 'cancel';
  return new Promise(resolve => {
    dialog.onclose = () => resolve(dialog.returnValue === 'ok');
    dialog.showModal();
  });
}

function readStorage(key, fallback, check) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : check(JSON.parse(raw));
  } catch {
    // Do not replace an unreadable saved list or progress file on the next change.
    locked.add(key);
    return fallback;
  }
}

function persist(key, value) {
  if (locked.has(key)) {
    message('De opgeslagen gegevens konden niet worden gelezen. Ze zijn niet overschreven.');
    return false;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    message('Opslaan lukt niet. Controleer of je browser ruimte heeft en lokale opslag toestaat.');
    return false;
  }
}

// Another tab may have saved scores or lists since this one was opened. Read them again
// before each change, so the change does not undo the work in the other tab.
let unsaved = false;
function latestProgress() {
  // Scores that could not be saved exist only in this tab.
  return unsaved ? progress : readStorage(PROGRESS, progress, validateProgress);
}

function latestLists() {
  // Keep the same object for an unchanged list, because the screen refers to it.
  return readStorage(CUSTOM, custom, checkLists).map(list =>
    custom.find(old => old.id === list.id && JSON.stringify(old) === JSON.stringify(list)) || list);
}

function checkLists(data) {
  return data.flatMap(list => {
    try { return [validateDeck(list)]; }
    catch {
      locked.add(CUSTOM);
      return [];
    }
  });
}

function preferences() {
  if (deck) persist(PREFERENCES, { id: deck.id, reverse, mode, limit, category, goal });
}

function deckTitle(d) {
  return d.title.replace(/\s*\([a-z-]+ *→ *[a-z-]+\)$/i, '');
}

function lang(code) {
  const label = element('span', 'row');
  if (['nl', 'de', 'fr', 'en'].includes(code)) {
    const flag = element('i', 'flag');
    flag.dataset.lang = code;
    label.append(flag);
  }
  label.append(languageName(code));
  return label;
}

const decks = () => [...bundled, ...custom];
const grammar = () => deck?.type === 'grammar';
const filtered = () => deck.items.filter(w => !category || w.category === category);
let availableModes = [];
const activeMode = () => mode === 'mixed' || availableModes.includes(mode) ? mode : 'type';
const isAudio = exercise => AUDIO_MODES.includes(exercise);
const side = exercise => isAudio(exercise) ? exercise : reverse;
const skillState = (word, exercise) => readState(progress, deck.id, word.id, side(exercise));

function stateFor(word) {
  const selected = activeMode();
  if (selected !== 'mixed' || grammar() || !speechAvailable) return skillState(word, selected);
  return combinedState(['type', ...AUDIO_MODES].map(exercise => skillState(word, exercise)));
}

function renderDirections() {
  const selected = activeMode();
  const audio = isAudio(selected);
  const { question, answer } = audio ? listening(deck, deck.items[0], selected === 'comprehension') :
    sides(deck, deck.items[0], reverse);
  el('modes').classList.toggle('grammar', grammar());
  for (const b of all('[data-mode]')) {
    const name = b.dataset.mode;
    b.hidden = grammar() && (isAudio(name) || name === 'gap');
    b.disabled = name !== 'mixed' && !availableModes.includes(name);
    b.setAttribute('aria-pressed', name === selected);
    b.title = b.disabled && name === 'choice' ? 'Meerkeuze werkt vanaf twee woorden.' :
      b.disabled && isAudio(name) ? 'Deze browser kan geen woorden voorlezen.' : '';
  }
  text('mode-note', !grammar() && !speechAvailable ? 'Deze browser kan geen woorden voorlezen.' :
    selected === 'mixed' && !grammar() ? 'De oefenvorm wisselt per woord. Bij luisteren en dictee hoor je altijd de vreemde taal.' : '');
  show('mode-note', el('mode-note').textContent);
  el('direction').parentElement.hidden = grammar();
  text('direction-label', selected === 'listen' ? 'Luistertaal' : 'Vertaalrichting');
  for (const id of ['direction', 'stats-direction']) {
    const button = el(id);
    button.disabled = grammar() || audio;
    button.title = button.disabled ? '' : 'Draai de vertaalrichting om';
    if (grammar() || selected === 'listen') {
      const label = grammar() ? 'Grammatica' : 'Dictee';
      button.replaceChildren(lang(answer.lang), element('span', '', label));
      button.setAttribute('aria-label', `${label} ${languageName(answer.lang)}`);
      continue;
    }
    const direction = `${languageName(question.lang)} naar ${languageName(answer.lang)}`;
    button.replaceChildren(lang(question.lang), icon(audio ? 'arrow' : 'swap'), lang(answer.lang));
    button.setAttribute('aria-label', audio ? `Luisteren, ${direction}` : `${direction}. Richting omdraaien`);
  }
  const short = code => code.toUpperCase();
  el('mobile-options').querySelector('span').textContent =
    `${grammar() ? short(answer.lang) + ' grammatica' : selected === 'listen' ? short(question.lang) :
      short(question.lang) + ' → ' + short(answer.lang)} · ${MODES[selected]} · ${limit}` +
    (category ? ' · ' + category : '');
}

function selectDeck(d, selectedCategory = '', backwards = false) {
  deck = d;
  if (!deck) return;
  availableModes = practiceModes(deck, speechAvailable);
  const categories = [...new Set(deck.items.map(w => w.category))];
  // Keep the user's filter when upgrading the original Hotel & Camping lists.
  if (bundled.includes(deck) && ['hotel-de', 'hotel-fr'].includes(deck.id)) {
    const renamed = { 'Reserveren & aankomst': 'Boeken en aankomst', 'In het hotel': 'Kamer', 'Op de camping': 'Camping' };
    selectedCategory = renamed[selectedCategory] ?? selectedCategory;
  }
  category = categories.includes(selectedCategory) ? selectedCategory : '';
  reverse = backwards && deck.type !== 'grammar';
  const options = decks().map(list => new Option(
    `${deckTitle(list)} · ${languageName(list.toLang)}${custom.includes(list) ? ' (eigen)' : ''}`, list.id));
  el('deck-select').replaceChildren(...options);
  el('deck-select').value = deck.id;
  text('deck-name', deckTitle(deck));
  text('deck-kind', deck.type === 'grammar' ? 'Grammatica' : 'Woordenlijst');
  const size = deck.type === 'grammar' ? `${deck.items.length} ${deck.items.length === 1 ? 'oefening' : 'oefeningen'}` : wordsLabel(deck.items.length);
  el('deck-info').replaceChildren(lang(deck.toLang), element('span', '', '·'), size);
  showCover(el('deck-cover'), deck.cover);
  el('category-select').replaceChildren(new Option('Alle categorieën', ''), ...categories.map(c => new Option(c, c)));
  el('category-select').value = category;
  startRound();
}

function startRound(selection) {
  const pool = selection || filtered();
  const size = selection ? pool.length : limit;
  round = activeMode() === 'mixed' ? mixedRound(pool, size, availableModes, skillState) : makeRound(pool, size, stateFor);
  const short = pool.length < limit;
  const now = Date.now();
  const nothingDue = !selection && pool.length > 0 && pool.every(w => stateFor(w).nextDue > now);
  show('short-list', short || selection || nothingDue);
  text('short-list', selection ? `Herhaling van ${wordsLabel(pool.length)}.` :
    nothingDue ? 'Er is nu niets aan de beurt. Je oefent woorden die je al kent; ze schuiven daardoor niet verder op.' :
    `Deze selectie bevat ${wordsLabel(pool.length)}. Je oefent elk woord één keer.`);
  all('[data-limit]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.limit) === limit));
  renderDirections();
  nextWord(false);
}

const mistakes = () => filtered().filter(word => recentlyMissed(stateFor(word)));

function startMistakes() {
  const total = mistakes().length;
  const selected = activeMode();
  round = mistakesRound(filtered(), limit, selected === 'mixed' ? availableModes : [selected], skillState);
  // Without a plan the learner can still switch between typing and flashcards during the round.
  if (selected !== 'mixed') delete round.plan;
  const size = round.words.length;
  show('short-list', true);
  text('short-list', size < total ? `Je oefent de laatste ${size} van je ${total} fouten.` :
    `Je oefent ${size === 1 ? 'het woord dat' : `de ${size} woorden die`} je laatst fout had.`);
  renderDirections();
  nextWord();
}

function startTest() {
  // Test answers count as typed translations, so show those scores and mistakes afterwards.
  if (isAudio(activeMode())) mode = 'type';
  round = testRound(filtered());
  show('short-list', false);
  renderDirections();
  nextWord();
}

function activeRound() {
  return current && round.results.length > 0;
}

async function canRestart() {
  if (!activeRound()) return true;
  if (round.test) return ask('Toets stoppen?',
    'Je krijgt geen cijfer. De antwoorden die je al hebt gegeven blijven meetellen voor je voortgang.', 'Toets stoppen');
  return ask('Nieuwe ronde beginnen?',
    'Je huidige ronde stopt. De antwoorden die je al hebt gegeven blijven meetellen voor je voortgang.', 'Nieuwe ronde');
}

// During a test only the question is shown: scores and counters would give away the last answer.
function renderTools() {
  const testing = Boolean(round.test && current);
  el('practice').classList.toggle('testing', testing);
  for (const id of ['mistakes-btn', 'test-btn', 'round-score', 'word-counts']) show(id, !testing);
  document.querySelector('.settings').hidden = testing;
  show('stop-test', testing);
  el('check-btn').querySelector('span').textContent = testing ? 'Volgende' : 'Controleer';
  const n = mistakes().length;
  el('mistakes-btn').disabled = !n;
  el('mistakes-btn').querySelector('span').textContent = n ? `Fouten oefenen (${n})` : 'Geen recente fouten';
}

function counts() {
  const states = filtered().map(stateFor);
  const now = Date.now();
  text('stat-due', states.filter(s => s.nextDue <= now).length + ' te oefenen');
  text('stat-mastered', states.filter(s => s.box >= 4).length + ' geleerd');
  renderGoal();
  renderTools();
  const done = round.results.length;
  text('round-position', `Woord ${Math.min(round.words.length, done + (current?.graded ? 0 : 1))} van ${round.words.length}`);
  el('round-score').querySelector('span').textContent = `${summarize(round.results).correct} goed`;
  el('round-progress').setAttribute('aria-valuemax', round.words.length);
  el('round-progress').setAttribute('aria-valuenow', done);
  el('bar').style.width = `${100 * done / round.words.length}%`;
}

function renderChoices(options, answer) {
  const target = el('choices');
  target.replaceChildren();
  show('choices', options);
  if (!options) return;
  for (const [i, option] of options.entries()) {
    const button = element('button');
    const key = String(i + 1);
    const label = element('span', '', displayText(option.split('/')[0].trim()));
    label.lang = answer.lang;
    button.append(element('span', 'choice-key', key), label);
    button.setAttribute('aria-keyshortcuts', key);
    button.onclick = () => gradeWord(option === answer.text ? 'correct' : 'wrong', label.textContent);
    target.append(button);
  }
}

function renderGap(gap, lang) {
  const target = el('gap');
  target.replaceChildren();
  show('gap', gap);
  if (!gap) return;
  target.lang = lang;
  const blank = element('span', 'blank', '\u00a0');
  blank.setAttribute('role', 'img');
  blank.setAttribute('aria-label', gap.letters ? 'ontbrekende letters' : 'ontbrekend woord');
  target.append(displayText(gap.before), blank, displayText(gap.after));
}

function nextWord(focus = true) {
  window.speechSynthesis?.cancel();
  const word = round.words[round.results.length];
  show('quiz', word);
  show('summary', !word);
  if (!word) {
    current = null;
    renderTools();
    renderSummary();
    return;
  }
  const first = round.results.find(r => r.word === word);
  const repeat = Boolean(first);
  const planned = round.plan?.get(word) || activeMode();
  const card = exerciseFor(deck, word, reverse, planned);
  if (first?.gap) card.gap = first.gap;
  current = { word, ...card, graded: false, revealed: false, repeat };
  const { question, answer, mode: exercise, options, gap } = card;
  const audio = isAudio(exercise);
  const name = languageName(answer.lang);
  const categoryLabel = [round.test ? 'Toets' : mode === 'mixed' ? MODES[exercise] : '', word.category, repeat ? 'nog een keer' : ''];
  text('card-category', categoryLabel.filter(Boolean).join(' · '));
  text('prompt-word', audio ? '' : displayText(question.text));
  text('prompt-clue', audio || options ? '' : clue(deck, word, reverse, round.test));
  show('prompt-clue', el('prompt-clue').textContent);
  el('prompt-word').lang = question.lang;
  el('answer').lang = answer.lang;
  text('answer', '');
  text('meaning', '');
  text('submitted', '');
  const instructions = {
    listen: `Schrijf op wat je hoort in het ${name}.`,
    comprehension: `Luister en vertaal naar het ${name}.`,
    choice: grammar() ? 'Kies het juiste antwoord.' : 'Kies de juiste vertaling.'
  };
  text('task', card.fallback || instructions[exercise] || '');
  show('task', el('task').textContent);
  renderChoices(options, answer);
  renderGap(gap, answer.lang);
  const input = el('answer-input');
  input.value = '';
  input.lang = answer.lang;
  input.placeholder = gap ? (gap.letters ? 'Vul de ontbrekende letters in' : 'Vul het ontbrekende woord in') :
    exercise === 'listen' ? `Typ wat je hoort in het ${name}` : `Typ het antwoord in het ${name}`;
  input.setAttribute('aria-label', gap ? input.placeholder : exercise === 'listen' ? 'Wat hoor je?' : 'Je vertaling');
  const hints = { de: 'Je mag ae, oe, ue en ss typen voor ä, ö, ü en ß.', fr: 'Je mag Franse accenten weglaten.' };
  text('type-hint', audio ? 'Niet goed verstaan? Tik nog een keer op Luister of kies Langzaam.' :
    gap ? `Je mag ook de hele vertaling in het ${name} typen.` :
    (!reverse && deck.hint) || hints[answer.lang] || 'Hoofdletters en leestekens tellen niet mee.');
  // Dutch answers rarely need an accent, so the keys work there without being explained.
  const letters = answer.lang === 'nl' ? [] : accents(answer.lang);
  const examples = new Intl.ListFormat('nl', { type: 'disjunction' }).format(letters.map(forms => forms[1]));
  text('accent-hint', `Druk na een letter op ↑ voor ${examples}.` +
    (letters.some(forms => forms.length > 2) ? ' Druk vaker voor andere accenten.' : ''));
  show('accent-hint', !options && letters.length);
  show('prompt-line', !audio);
  show('listen-area', audio);
  show('typing', exercise !== 'card');
  show('type-area', !options);
  // The tip of a grammar list explains what to type, so a test needs it too.
  show('hint', !options && (!round.test || grammar()));
  show('card-area', exercise === 'card');
  show('response', false);
  show('hear-question', speechAvailable && !audio);
  show('speak-btn', speechAvailable);
  counts();
  if (focus) {
    const control = options ? el('choices').firstElementChild : el(exercise === 'card' ? 'show-answer-btn' : 'answer-input');
    control.focus({ preventScroll: true });
  }
  if (audio && page === 'practice') speak(question);
}

function reveal(grade, input = '') {
  current.revealed = true;
  show('typing', false);
  show('task', false);
  show('gap', false);
  show('card-area', false);
  show('response', true);
  el('feedback').dataset.grade = grade || '';
  text('feedback-title', grade ? FEEDBACK[grade] : 'Het antwoord');
  text('answer', displayText(current.mode === 'listen' ? current.answer.text.split('/')[0].trim() : current.answer.text));
  const heard = current.mode === 'comprehension';
  const extra = heard ? current.question : current.meaning;
  text('meaning', extra ? `${heard ? 'Gehoord' : 'Betekenis'}: ${displayText(extra.text)}` : '');
  show('meaning', extra);
  text('submitted', input && grade !== 'correct' ? `Jouw antwoord: ${input}` : '');
  show('submitted', input && grade !== 'correct');
  show('card-rate-row', !grade);
  show('post-check-row', Boolean(grade));
  // The app cannot know every good translation. A chosen option is never in doubt.
  show('accept', input && grade !== 'correct' && !current.options);
  labelNext();
  el(grade ? 'next-btn' : 'rate-wrong').focus({ preventScroll: true });
}

function labelNext() {
  el('next-btn').querySelector('span').textContent = round.results.length === round.words.length ? 'Bekijk resultaat' : 'Volgende';
}

function gradeWord(grade, input = '') {
  if (!current || current.graded) return;
  current.graded = true;
  const at = Date.now();
  let before;
  // Only the first answer in a round moves the word between boxes.
  if (!current.repeat) {
    progress = latestProgress();
    before = readState(progress, deck.id, current.word.id, side(current.mode));
    record(progress, deck.id, current.word.id, side(current.mode), grade, at);
    unsaved = !persist(PROGRESS, progress);
  }
  round.results.push({ ...current, grade, input, before, at });
  if (grade !== 'correct' && !round.test) requeue(round, current.word);
  counts();
  if (current.revealed || round.test) nextWord();
  else reveal(grade, input);
}

// Counts a rejected answer as correct after all.
function accept(result) {
  if (!result.repeat) {
    progress = latestProgress();
    acceptAnswer(progress, deck.id, result.word.id, side(result.mode), result);
    unsaved = !persist(PROGRESS, progress);
  }
  result.grade = 'correct';
}

function acceptLast() {
  const result = round.results.at(-1);
  accept(result);
  unqueue(round, result.word);
  counts();
  el('feedback').dataset.grade = 'correct';
  text('feedback-title', 'Toch goed gerekend');
  labelNext();
  el('next-btn').focus({ preventScroll: true });
  show('accept', false);
}

function speak(side, rate = 1) {
  if (!speechAvailable || !side) return;
  const speech = new SpeechSynthesisUtterance(spokenText(side));
  speech.lang = side.voice;
  speech.rate = rate;
  speech.onerror = event => {
    // Some browsers only allow speech after a tap; the learner can then use the Luister button.
    if (!['canceled', 'interrupted', 'not-allowed'].includes(event.error)) message('Uitspraak is niet beschikbaar voor deze taal op dit apparaat.');
  };
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(speech);
}

function metrics(id, values) {
  el(id).replaceChildren(...values.map(([value, name]) => {
    const cell = element('div');
    cell.append(element('b', '', value), name);
    return cell;
  }));
}

function entry(target, question, answer, note, input) {
  const row = element('div', 'entry');
  const pair = element('div');
  pair.append(element('strong', '', displayText(question)), displayText(answer));
  if (input) pair.append(element('div', 'small', `Jouw antwoord: ${input}`));
  row.append(pair, element('span', '', note));
  target.append(row);
  return row;
}

function renderSummary(focus = true) {
  const first = round.results.filter(r => !r.repeat);
  const total = summarize(first);
  text('summary-title', round.test ? 'Toets afgerond!' : 'Ronde afgerond!');
  text('result-line', (total.correct === first.length ? 'Alles goed!' :
    total.correct + ' van de ' + first.length + ' goed.') + (round.test && total.typo ? ' Een spelfout kost een half punt.' : ''));
  const grade = schoolGrade(total);
  show('cup', !round.test);
  show('grade', round.test);
  el('grade').classList.toggle('pass', grade >= 5.5);
  el('grade').querySelector('b').textContent = grade.toLocaleString('nl-NL', { minimumFractionDigits: 1 });
  metrics('scores', [[total.correct, 'Goed'], [total.typo, 'Spelfout'], [total.wrong, 'Nog oefenen']]);
  const review = el('review');
  review.replaceChildren();
  const missed = first.filter(r => r.grade !== 'correct');
  show('retry', missed.length);
  for (const r of missed) {
    const row = entry(review, r.meaning ? r.answer.text : r.question.text, (r.meaning || r.answer).text, r.grade === 'typo' ? 'Spelfout' : 'Nog oefenen', r.input);
    // A test shows no answers along the way, so a rejected answer can only be accepted here.
    if (round.test && r.input) row.append(action('Toch goed', () => {
      accept(r);
      counts();
      // Stay at this place in a long list of mistakes.
      renderSummary(false);
    }, '', '', `Toch goed: ${r.input}`));
  }
  if (focus) el('summary').querySelector('h2').focus();
}

el('type-area').onsubmit = event => {
  event.preventDefault();
  const input = el('answer-input').value.trim();
  if (!current || current.revealed) return;
  if (!input) { el('answer-input').value = ''; el('answer-input').reportValidity(); return; }
  gradeWord(gradeInput(input, current, grammar()), input);
};
el('skip').onclick = () => gradeWord('wrong');
el('next-btn').onclick = () => nextWord();
el('accept').onclick = acceptLast;
el('hear-question').onclick = () => speak(current.question);
el('listen-btn').onclick = () => { speak(current.question); el('answer-input').focus({ preventScroll: true }); };
el('listen-slow').onclick = () => { speak(current.question, 0.6); el('answer-input').focus({ preventScroll: true }); };
el('speak-btn').onclick = () => speak(current.answer);
el('show-answer-btn').onclick = () => reveal();
el('rate-right').onclick = () => gradeWord('correct');
el('rate-wrong').onclick = () => gradeWord('wrong');
el('again').onclick = () => startRound();
el('mistakes-btn').onclick = async () => { if (await canRestart()) startMistakes(); };
el('stop-test').onclick = async () => { if (await canRestart()) startRound(); };
el('test-btn').onclick = async () => {
  if (!await canRestart()) return;
  const amount = n => grammar() ? `${n} ${n === 1 ? 'oefening' : 'oefeningen'}` : wordsLabel(n);
  const categories = [...new Set(deck.items.map(w => w.category))];
  el('test-category').replaceChildren(new Option(`Hele lijst (${amount(deck.items.length)})`, ''),
    ...categories.map(c => new Option(`${c} (${amount(deck.items.filter(w => w.category === c).length)})`, c)));
  el('test-category').value = category;
  const names = [deck.fromLang, deck.toLang].map(languageName);
  el('test-direction').replaceChildren(new Option(names.join(' → '), ''), new Option(names.reverse().join(' → '), 'reverse'));
  el('test-direction').value = reverse ? 'reverse' : '';
  el('test-direction').parentElement.hidden = grammar();
  const dialog = el('test-dialog');
  dialog.returnValue = 'cancel';
  dialog.onclose = () => {
    if (dialog.returnValue !== 'ok') return;
    category = el('test-category').value;
    el('category-select').value = category;
    reverse = el('test-direction').value === 'reverse';
    startTest();
    preferences();
  };
  dialog.showModal();
};
el('retry').onclick = () => startRound(round.results.filter(r => !r.repeat && r.grade !== 'correct').map(r => r.word));
el('mobile-options').onclick = event => {
  const button = event.currentTarget;
  button.setAttribute('aria-expanded', button.getAttribute('aria-expanded') !== 'true');
};
el('deck-select').onchange = async event => {
  const next = decks().find(d => d.id === event.target.value);
  if (next && await canRestart()) {
    selectDeck(next);
    preferences();
    if (page === 'stats') renderStats();
  } else event.target.value = deck.id;
};
el('category-select').onchange = async event => {
  if (!await canRestart()) { event.target.value = category; return; }
  category = event.target.value;
  startRound();
  preferences();
};
el('direction').onclick = el('stats-direction').onclick = async () => {
  if (!await canRestart()) return;
  reverse = !reverse;
  startRound();
  preferences();
  if (page === 'stats') renderStats();
};
function renderGoal() {
  const totals = dailyTotals(progress);
  const done = totals[dayKey(new Date())] || 0;
  const streak = goalStreak(totals, goal);
  const reached = done >= goal;
  el('goal').classList.toggle('done', reached);
  text('stat-goal', (reached ? `Dagdoel gehaald (${done})` : `Vandaag ${done} van ${goal}`) +
    (streak > 1 ? ` · ${streak} dagen op rij` : ''));
  all('[data-goal]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.goal) === goal));
}

for (const b of all('[data-goal]')) b.onclick = () => {
  goal = Number(b.dataset.goal);
  renderGoal();
  preferences();
};

for (const b of all('[data-limit]')) b.onclick = async () => {
  const n = Number(b.dataset.limit);
  if ((n === limit && current) || !await canRestart()) return;
  limit = n;
  startRound();
  preferences();
};
for (const b of all('[data-mode]')) b.onclick = async () => {
  const next = b.dataset.mode;
  const previous = activeMode();
  const toggle = el('mobile-options');
  const closeOptions = () => {
    if (toggle.getAttribute('aria-expanded') !== 'true' || !toggle.offsetWidth) return;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus({ preventScroll: true });
    toggle.scrollIntoView({ block: 'nearest' });
  };
  if (next === previous) return closeOptions();
  // Typing and flashcards can switch in place, preserving a partially typed answer.
  const inPlace = !round.test && [previous, next].every(name => name === 'type' || name === 'card');
  if (!inPlace && !await canRestart()) return;
  mode = next;
  if (!inPlace) {
    startRound();
  } else {
    if (current && !current.revealed) {
      current.mode = mode;
      show('typing', mode === 'type');
      show('card-area', mode === 'card');
    }
    renderDirections();
  }
  closeOptions();
  preferences();
};

window.addEventListener('keydown', event => {
  if (page !== 'practice' || current?.mode !== 'choice' || current.revealed ||
      document.querySelector('dialog[open]') || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
      event.target.matches('input,select,textarea') || !/^[1-4]$/.test(event.key)) return;
  const button = el('choices').children[Number(event.key) - 1];
  if (button) {
    event.preventDefault();
    button.click();
  }
});

function inputLanguage(input) {
  if (input.id === 'answer-input') return input.lang;
  if (!input.closest?.('.word-editor')) return '';
  return { prompt: el('source').value, answer: el('target').value }[input.name] || '';
}

// The up and down arrows change the letter before the cursor: a becomes ä, e becomes é, è, ê.
window.addEventListener('keydown', event => {
  const input = event.target;
  if (!['ArrowUp', 'ArrowDown'].includes(event.key) || event.isComposing ||
      event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
  const lang = inputLanguage(input);
  const at = input.selectionStart;
  if (!lang || !at || at !== input.selectionEnd) return;
  const letter = otherAccent(input.value[at - 1], lang, event.key === 'ArrowUp' ? 1 : -1);
  if (!letter) return;
  event.preventDefault();
  if (event.repeat) return;
  input.setRangeText(letter, at - 1, at, 'end');
  input.dispatchEvent(new Event('input', { bubbles: true }));
});

function download(value, name) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function action(caption, handler, symbol = '', style = '', aria = '') {
  const button = element('button', style, caption);
  button.type = 'button';
  if (symbol) button.prepend(icon(symbol));
  if (aria) {
    button.setAttribute('aria-label', aria);
    button.title = aria;
  }
  button.onclick = handler;
  return button;
}

function showCover(image, source) {
  image.hidden = !source;
  if (source) image.src = source;
  else image.removeAttribute('src');
}

// Shrinks a chosen picture so a cover stays small in the browser's storage and in lesson files.
async function coverFromFile(file, size = 480) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.6, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length <= COVER_LIMIT) return url;
  }
  throw new Error('Deze afbeelding is te groot voor een omslag.');
}

// Sends a list to another device as a link. A small cover keeps the link short.
async function shareLesson(list) {
  try {
    const cover = list.cover ? await coverFromFile(await (await fetch(list.cover)).blob(), 160) : '';
    const url = await lessonLink({ ...list, cover }, location.href);
    if (navigator.share) {
      try {
        await navigator.share({ title: deckTitle(list), url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    await navigator.clipboard.writeText(url);
    message('De leslink is gekopieerd. Stuur hem naar het andere apparaat en open hem daar.', true);
  } catch {
    message('Delen lukt niet in deze browser. Download de lijst en importeer het bestand op het andere apparaat.');
  }
}

async function openLessonLink(value) {
  try {
    const list = await readLessonLink(value);
    if (!list) throw new Error('Dit is geen leslink. Een leslink bevat #les= in het adres.');
    openEditor(list, 'import');
    message('Controleer de les en kies Lijst opslaan. De woorden blijven alleen op dit apparaat.', true);
  } catch (error) {
    go('library');
    message(error.message);
  }
}

async function openLinkInAddress() {
  if (!location.hash.startsWith(LINK_PREFIX)) return;
  const address = location.href;
  history.replaceState(null, '', location.pathname + location.search);
  if (draft?.dirty && !await ask('Les openen?', 'Je wijzigingen in de lijst die je nu bewerkt gaan verloren.', 'Les openen')) return;
  await openLessonLink(address);
}

window.addEventListener('hashchange', openLinkInAddress);
el('link-form').onsubmit = event => {
  event.preventDefault();
  openLessonLink(el('link-text').value);
  el('link-text').value = '';
};

function renderLibrary() {
  renderPasteForm();
  const target = el('lists');
  const query = el('list-query'), language = el('list-language');
  const previous = language.value;
  const lists = [...custom, ...bundled];
  const languages = [...new Set(lists.map(list => list.toLang))];
  languages.sort((a, b) => languageName(a).localeCompare(languageName(b), 'nl'));
  language.replaceChildren(new Option('Alle talen', ''), ...languages.map(code => new Option(languageName(code), code)));
  if (languages.includes(previous)) language.value = previous;
  const entries = [];
  target.replaceChildren();
  for (const list of lists) {
    const local = custom.includes(list);
    const tile = element('article', 'tile panel');
    const info = element('div', 'tile-info');
    const details = element('div');
    const pair = element('div', 'langs');
    if (list.type === 'grammar') pair.append(lang(list.toLang), '· Grammatica');
    else pair.append(lang(list.fromLang), '→', lang(list.toLang));
    details.append(pair, element('h2', '', deckTitle(list)),
      element('p', 'small', [wordsLabel(list.items.length), list.book, local ? 'Eigen lijst' : 'Standaardlijst'].filter(Boolean).join(' · ')));
    if (list.cover) {
      const image = element('img', 'cover');
      image.alt = '';
      image.src = list.cover;
      info.append(image);
    }
    const matchLabel = element('p', 'category match-label');
    details.append(matchLabel);
    info.append(details);
    const entry = {
      tile, matchLabel, language: list.toLang, category: '',
      search: makeDeckSearch(list, [languageName(list.toLang), local ? 'Eigen lijst' : 'Standaardlijst'])
    };
    entries.push(entry);
    const buttons = element('div', 'actions');
    buttons.append(
      action('Oefenen', async () => {
        if (deck !== list || !current || (entry.category && entry.category !== category)) {
          if (!await canRestart()) return;
          selectDeck(list, entry.category);
          preferences();
        }
        go('practice');
      }, '', 'primary'),
      action(local ? 'Bewerken' : 'Kopie maken', () => openEditor(list, local ? 'edit' : 'copy'), local ? 'edit' : 'copy'),
      ...(local ? [action('', () => shareLesson(list), 'share', 'bare', `${list.title} naar een ander apparaat sturen`)] : []),
      action('', () => download(list, list.id.replace(/[^a-z0-9_-]/gi, '-') + '.json'), 'download', 'bare',
        `${list.title} downloaden als JSON`)
    );
    if (local) buttons.append(action('', async () => {
      if (!await ask('Eigen lijst verwijderen?', `Je verwijdert “${list.title}” uit deze browser. Je scores blijven bewaard. Download de lijst eerst als je die wilt terugzetten.`, 'Verwijderen')) return;
      const next = latestLists().filter(d => d.id !== list.id);
      if (!persist(CUSTOM, next)) return;
      custom = next;
      if (deck === list) {
        round = current = null;
        selectDeck(decks()[0]);
        preferences();
      } else {
        const option = Array.from(el('deck-select').options).find(o => o.value === list.id);
        option?.remove();
      }
      go('library');
    }, 'delete', 'bare danger', `${list.title} verwijderen`));
    tile.append(info, buttons);
    target.append(tile);
  }

  function filterLists() {
    let count = 0;
    for (const entry of entries) {
      const match = entry.search(query.value);
      entry.tile.hidden = match === null || Boolean(language.value && language.value !== entry.language);
      entry.category = match || '';
      entry.matchLabel.hidden = !entry.category;
      entry.matchLabel.textContent = entry.category;
      if (!entry.tile.hidden) count++;
    }
    text('list-count', count ? `${count} ${count === 1 ? 'woordenlijst' : 'woordenlijsten'}` : 'Geen woordenlijsten gevonden.');
    show('clear-filters', query.value || language.value);
  }
  query.oninput = language.onchange = filterLists;
  el('clear-filters').onclick = () => {
    query.value = language.value = '';
    filterLists();
    query.focus();
  };
  filterLists();
}

el('paste-shortcut').onclick = () => {
  el('paste-form').scrollIntoView({ block: 'start' });
  el('paste-text').focus({ preventScroll: true });
};

function addRow(word = {}) {
  const row = element('div', 'word-editor');
  row.dataset.id = word.id || newId('word');
  for (const [key, name] of [['prompt', 'Woord'], ['answer', 'Vertaling'], ['category', 'Categorie'], ['hint', 'Hint']]) {
    const label = element('label');
    const input = element('input');
    input.type = 'text';
    input.name = key;
    input.required = ['prompt', 'answer'].includes(key);
    input.placeholder = { category: 'Algemeen', hint: 'Optioneel' }[key] || name;
    input.value = word[key] || '';
    label.append(element('span', '', name), input);
    row.append(label);
  }
  row.append(action('', () => {
    row.remove();
    draft.dirty = true;
  }, 'close', 'bare danger', 'Rij verwijderen'));
  el('rows').append(row);
  return row;
}

function openEditor(list, kind) {
  draft = { list, kind, dirty: false, cover: list.cover || '' };
  go('editor');
  text('editor-title', { new: 'Nieuwe lijst', edit: 'Lijst bewerken', copy: 'Kopie bewerken', import: 'Lijst importeren' }[kind]);
  el('list-title').value = kind === 'copy' ? deckTitle(list) + ' (kopie)' : list.title;
  el('list-book').value = list.book || '';
  renderCoverField();
  for (const [id, value] of [['source', list.fromLang], ['target', list.toLang]]) {
    const codes = [...new Set([...Object.keys(LANGUAGES), list.fromLang, list.toLang])];
    el(id).replaceChildren(...codes.map(code => new Option(languageName(code), code)));
    el(id).value = value;
  }
  show('edit-error', false);
  el('rows').replaceChildren();
  list.items.forEach(addRow);
  if (!list.items.length) addRow();
  el('list-title').focus();
}

function renderCoverField() {
  showCover(el('cover-preview'), draft.cover);
  show('cover-remove', draft.cover);
}

el('cover-btn').onclick = () => el('cover-file').click();
el('cover-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    draft.cover = await coverFromFile(file);
    draft.dirty = true;
    renderCoverField();
    show('edit-error', false);
  } catch (error) {
    text('edit-error', error.message || 'Deze afbeelding kan niet worden geopend.');
    show('edit-error', true);
  }
};
el('cover-remove').onclick = () => {
  draft.cover = '';
  draft.dirty = true;
  renderCoverField();
};

el('new-list').onclick = () => openEditor({ title: '', fromLang: 'nl', toLang: 'de', items: [] }, 'new');
el('add-word').onclick = () => {
  draft.dirty = true;
  const row = addRow();
  row.scrollIntoView({ block: 'center' });
  row.querySelector('input').focus();
};
el('edit-form').oninput = () => { draft.dirty = true; };
el('cancel-edit').onclick = () => navigate('library');
el('edit-form').onsubmit = async event => {
  event.preventDefault();
  try {
    const { list, kind } = draft;
    const editing = kind === 'edit';
    const title = el('list-title').value.trim();
    const fromLang = el('source').value, toLang = el('target').value;
    if (!title) throw new Error('Vul de naam van de lijst in.');
    if (fromLang === toLang && list.type !== 'grammar') throw new Error('Kies twee verschillende talen.');
    const items = all('.word-editor').map(row => {
      const item = { id: row.dataset.id };
      row.querySelectorAll('input').forEach(input => { item[input.name] = input.value; });
      return item;
    });
    const data = {
      id: kind === 'copy' ? newId('custom') : list.id, title, fromLang, toLang, items,
      speechLang: list.toLang === toLang ? list.speechLang : '',
      hint: list.toLang === toLang ? list.hint : '',
      type: list.type,
      book: el('list-book').value, cover: draft.cover
    };
    validateDeck(data);
    if (editing && list.items.some(old => !items.some(w => w.id === old.id)) &&
        !await ask('Woorden verwijderen?', 'De weggelaten woorden verdwijnen uit de lijst zodra je opslaat.', 'Opslaan')) return;
    if (editing && list === deck && !await canRestart()) return;
    const next = saveDeck(latestLists(), data, editing ? list.id : null, bundled.map(d => d.id));
    if (!persist(CUSTOM, next)) return;
    custom = next;
    const saved = editing ? next.find(d => d.id === list.id) : next.at(-1);
    draft = null;
    if (!activeRound() || (list === deck && editing)) {
      selectDeck(saved, editing ? category : '', editing && reverse);
      preferences();
    } else if (editing) {
      const option = Array.from(el('deck-select').options).find(o => o.value === saved.id);
      if (option) option.textContent = `${deckTitle(saved)} · ${languageName(saved.toLang)} (eigen)`;
    } else {
      el('deck-select').add(new Option(`${deckTitle(saved)} · ${languageName(saved.toLang)} (eigen)`, saved.id));
    }
    el('list-query').value = el('list-language').value = '';
    go('library');
    message('Lijst opgeslagen op dit apparaat.', true);
  } catch (error) {
    text('edit-error', error.message);
    show('edit-error', true);
  }
};

function renderPasteForm() {
  const lists = custom.filter(list => list.type !== 'grammar');
  const chosen = el('paste-into').value;
  el('paste-into').replaceChildren(new Option('Nieuwe lijst', ''), ...lists.map(list => new Option(deckTitle(list), list.id)));
  el('paste-into').value = lists.some(list => list.id === chosen) ? chosen : '';
  const language = el('paste-lang').value || 'en';
  el('paste-lang').replaceChildren(...Object.keys(LANGUAGES).filter(code => code !== 'nl').map(code => new Option(languageName(code), code)));
  el('paste-lang').value = language;
  updatePasteLanguage();
}

function updatePasteLanguage() {
  const target = custom.find(list => list.id === el('paste-into').value);
  if (target) el('paste-lang').value = target.toLang;
  el('paste-lang').disabled = Boolean(target);
}

el('paste-into').onchange = updatePasteLanguage;
el('paste-form').onsubmit = event => {
  event.preventDefault();
  try {
    const target = custom.find(list => list.id === el('paste-into').value);
    const pasted = parseTable(el('paste-text').value, {
      title: el('paste-category').value.trim() || 'Mijn lijst',
      fromLang: target?.fromLang || 'nl',
      toLang: target?.toLang || el('paste-lang').value,
      category: el('paste-category').value,
      swap: el('paste-swap').checked
    });
    const words = pasted.items.map(word => ({ ...word, id: newId('word') }));
    if (target) {
      openEditor(target, 'edit');
      words.forEach(addRow);
      draft.dirty = true;
    } else openEditor({ ...pasted, items: words }, 'import');
    el('paste-text').value = '';
  } catch (error) {
    message(error.message);
  }
};

el('upload-deck-btn').onclick = () => el('upload-deck-file').click();
el('upload-deck-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const list = parseDeck(decodeText(await file.arrayBuffer()), file.name);
    openEditor(list, 'import');
  } catch (error) {
    message(error instanceof SyntaxError ? 'Dit is geen geldig JSON-bestand.' : error.message);
  }
};

function renderStats() {
  const stats = statistics(deck.items, stateFor);
  metrics('totals', [
    [`${stats.learned} / ${deck.items.length}`, 'Geleerd'],
    [stats.due, 'Te oefenen'],
    [stats.tries ? Math.round(stats.correct * 100 / stats.tries) + '%' : '–', 'Goed beantwoord']
  ]);
  const sum = d => d.correct + d.typo + d.wrong;
  const max = Math.max(1, ...stats.week.map(sum));
  const attempts = stats.week.reduce((n, d) => n + sum(d), 0);
  const selected = activeMode();
  const scope = isAudio(selected) ? 'bij ' + MODES[selected].toLowerCase() :
    selected === 'mixed' && !grammar() && speechAvailable ? 'bij vertalen, luisteren en dictee' : 'in deze richting';
  text('week-total', `${attempts} ${attempts === 1 ? 'antwoord' : 'antwoorden'} ${scope}`);
  const chart = el('chart');
  chart.replaceChildren();
  for (const day of stats.week) {
    const total = sum(day);
    const cell = element('div');
    const column = element('div', 'column');
    const bars = element('div');
    bars.style.height = `${100 * total / max}px`;
    const yes = element('div', 'yes'), no = element('div', 'no');
    yes.style.flexGrow = day.correct;
    no.style.flexGrow = total - day.correct;
    bars.append(yes, no);
    column.append(element('strong', '', total), bars);
    const dayLabel = day.date.toLocaleDateString('nl-NL', { weekday: 'short' });
    cell.title = `${day.date.toLocaleDateString('nl-NL')}: ${day.correct} goed, ${total - day.correct} nog oefenen`;
    cell.setAttribute('role', 'img');
    cell.setAttribute('aria-label', cell.title);
    cell.append(column, dayLabel);
    chart.append(cell);
  }
  const difficult = stats.difficult.slice(0, 10);
  el('hard-list').replaceChildren();
  text('difficult-caption', difficult.length ? 'Per woord zie je hoe vaak je het miste, inclusief spelfouten.' :
    'Hier verschijnen de woorden die je nog eens kunt oefenen.');
  for (const { word, errors, tries } of difficult) {
    const { question, answer } = sides(deck, word, isAudio(activeMode()) || reverse);
    entry(el('hard-list'), question.text, answer.text, `${errors} van ${tries}`);
  }
  show('practice-hard', difficult.length);
  el('practice-hard').onclick = async () => {
    if (!await canRestart()) return;
    category = '';
    el('category-select').value = '';
    startRound(difficult.map(item => item.word));
    preferences();
    go('practice');
  };
}

el('export-btn').onclick = () => download(latestProgress(), 'taaltrainer-voortgang.json');
el('import-btn').onclick = () => el('import-file').click();
el('import-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const imported = validateProgress(JSON.parse(await file.text()));
    if (!Object.keys(imported).length) throw new Error('Dit bestand bevat geen voortgang.');
    if (!await ask('Voortgang importeren?', 'Je huidige ronde stopt. De scores in het bestand vervangen de bijbehorende scores op dit apparaat. Andere woorden blijven behouden.', 'Importeren')) return;
    const latest = latestProgress();
    const next = { ...latest };
    for (const [key, state] of Object.entries(imported)) {
      // Legacy exports only contain the forward box and due date.
      const { missed, ...old } = latest[key] || {};
      next[key] = { ...old, ...state };
    }
    if (!persist(PROGRESS, next)) return;
    progress = next;
    unsaved = false;
    startRound();
    renderStats();
    message('Voortgang geïmporteerd.', true);
  } catch (error) {
    message(error instanceof SyntaxError ? 'Dit is geen geldig JSON-bestand.' : error.message);
  }
};
el('reset-btn').onclick = async () => {
  if (!await ask('Opnieuw beginnen?', `Je wist alle scores van “${deckTitle(deck)}” voor alle oefenvormen. De woorden blijven staan.`, 'Voortgang wissen')) return;
  const next = Object.fromEntries(Object.entries(latestProgress()).filter(([key]) => !key.startsWith(deck.id + ':')));
  if (!persist(PROGRESS, next)) return;
  progress = next;
  unsaved = false;
  startRound();
  renderStats();
  message('De voortgang voor deze lijst is gewist.', true);
};

function go(destination) {
  page = !deck && ['practice', 'stats'].includes(destination) ? 'library' : destination;
  window.speechSynthesis?.cancel();
  for (const id of ['library', 'editor', 'practice', 'stats']) show(id, id === page);
  show('hero', page === 'practice' || page === 'stats');
  all('[data-page]').forEach(button => {
    if (button.dataset.page === page || (page === 'editor' && button.dataset.page === 'library')) {
      button.setAttribute('aria-current', 'page');
    } else button.removeAttribute('aria-current');
  });
  message();
  if (page === 'library') renderLibrary();
  if (page === 'stats') renderStats();
  if (page === 'practice') {
    counts();
    if (isAudio(current?.mode) && !current.revealed) speak(current.question);
  }
  window.scrollTo(0, 0);
}

async function navigate(destination) {
  if (page === 'editor' && draft?.dirty &&
      !await ask('Zonder opslaan stoppen?', 'Je niet-opgeslagen wijzigingen gaan verloren.', 'Stoppen')) return;
  draft = null;
  go(destination);
}
for (const b of all('[data-page]')) b.onclick = () => navigate(b.dataset.page);
window.addEventListener('beforeunload', event => {
  if (draft?.dirty) {
    event.preventDefault();
    event.returnValue = '';
  }
});

async function fetchJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Laden mislukt.');
  return response.json();
}

async function offlineStatus() {
  let ready = false;
  function refresh() {
    text('status-text', ready ? (navigator.onLine ? 'Offline beschikbaar' : 'Offline') :
      (navigator.onLine ? 'Online' : 'Geen verbinding'));
    el('status').classList.toggle('ready', ready);
  }
  window.addEventListener('online', refresh);
  window.addEventListener('offline', refresh);
  refresh();
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js');
    const registration = await navigator.serviceWorker.ready;
    // Only a worker that confirms this complete installation may report offline readiness.
    function checkWorker() {
      const channel = new MessageChannel();
      channel.port1.onmessage = event => {
        ready = event.data === 'ready';
        refresh();
        channel.port1.close();
      };
      registration.active?.postMessage('offline-status', [channel.port2]);
    }
    navigator.serviceWorker.addEventListener('controllerchange', checkWorker);
    checkWorker();
  } catch {
    text('status-text', 'Offline opslaan mislukt');
  }
}

async function init() {
  offlineStatus();
  progress = readStorage(PROGRESS, {}, validateProgress);
  custom = readStorage(CUSTOM, [], checkLists);
  const settings = readStorage(PREFERENCES, {}, v => v && typeof v === 'object' ? v : {});
  mode = typeof settings.mode === 'string' && Object.hasOwn(MODES, settings.mode) ? settings.mode : 'type';
  if ([10, 20, 30].includes(settings.limit)) limit = settings.limit;
  if ([10, 20, 50, 100].includes(settings.goal)) goal = settings.goal;
  let incomplete = false;
  try {
    const index = await fetchJSON('./decks.json');
    const lists = await Promise.allSettled(index.map(async item => {
      const d = validateDeck(await fetchJSON(item.file));
      if (item.id !== d.id) throw new Error('Verkeerde lijstcode.');
      return d;
    }));
    bundled = lists.filter(item => item.status === 'fulfilled').map(item => item.value);
    incomplete = lists.length !== bundled.length;
  } catch {
    incomplete = true;
  }
  const saved = decks().find(list => list.id === settings.id);
  selectDeck(saved || decks()[0], saved ? settings.category : '', !!saved && settings.reverse === true);
  show('loading', false);
  go('practice');
  if (incomplete) message('Niet alle standaardlijsten zijn geladen. Probeer het opnieuw met een verbinding of kies een eigen lijst.');
  if (locked.size) message('Sommige opgeslagen gegevens konden niet worden gelezen. De oorspronkelijke gegevens zijn behouden.');
  await openLinkInAddress();
}

init();
