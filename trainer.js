// Pure practice rules shared by the browser and the dependency-free tests.
// Hours until a word comes back, per box. Box 1 is always due; each correct answer
// on a due word moves it up one box, so well-known words return less and less often.
export const INTERVALS = [0, 0, 4, 24, 72, 168, 336, 720, 1440];
export const MAX_BOX = INTERVALS.length - 1;
// A word answered wrong in a round comes back this many cards later, at most this often.
export const REPEAT_GAP = 3;
export const MAX_REPEATS = 2;
export const LANGUAGES = {
  nl: 'Nederlands', de: 'Duits', fr: 'Frans', en: 'Engels',
  es: 'Spaans', it: 'Italiaans', pt: 'Portugees'
};
const VOICES = { nl: 'nl-NL', de: 'de-DE', fr: 'fr-FR', en: 'en-US', es: 'es-ES', it: 'it-IT', pt: 'pt-PT' };

export function languageName(code) {
  return LANGUAGES[code.toLowerCase().split('-')[0]] || code.toUpperCase();
}

export function sides(deck, word, reverse) {
  const source = { text: word.prompt, lang: deck.fromLang, voice: VOICES[deck.fromLang] || deck.fromLang };
  const target = { text: word.answer, lang: deck.toLang, voice: deck.speechLang || VOICES[deck.toLang] || deck.toLang };
  return reverse ? { question: target, answer: source } : { question: source, answer: target };
}

// The existing 'listen' preference and scores belong to dictation.
export const AUDIO_MODES = ['comprehension', 'listen'];
export const EXTRA_CHANNELS = ['reverse', ...AUDIO_MODES];

export function practiceModes(deck, speech) {
  const modes = ['type', 'card'];
  if (deck.items.length > 1) modes.push('choice');
  if (deck.type !== 'grammar') {
    modes.push('gap');
    if (speech) modes.push(...AUDIO_MODES);
  }
  return modes;
}

export function spokenText(side) {
  return withoutHint(side.text.split('/')[0].trim(), side.lang);
}

export function listening(deck, word, translate = false) {
  const { question: meaning, answer: heard } = sides(deck, word, false);
  // Keep the full entry for review. Comprehension reveals only what was read out.
  if (!translate) return { question: heard, answer: heard, meaning };
  const question = { ...heard, text: spokenText(heard) };
  // With no visible context, identical spoken prompts must accept every listed meaning.
  const meanings = new Set([meaning.text]);
  for (const other of deck.items) {
    if (other !== word && spokenText({ text: other.answer, lang: heard.lang }) === question.text) {
      meanings.add(other.prompt);
    }
  }
  return { question, answer: { ...meaning, text: [...meanings].join(' / ') } };
}

export function normalize(text, lang) {
  let value = text.normalize('NFC').toLowerCase();
  if (lang.split('-')[0] === 'de') {
    value = value.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  } else {
    value = value.normalize('NFD').replace(/\p{M}/gu, '');
    if (lang.split('-')[0] === 'fr') value = value.replaceAll('œ', 'oe');
  }
  return value.replace(/\p{P}/gu, '').replace(/\s+/g, ' ').trim();
}

// Each letter with its accents, most used first. The up arrow walks through them and then returns
// to the plain letter.
const ACCENTS = {
  nl: ['eëéè', 'iï', 'oöó', 'uü', 'aá'],
  de: ['aä', 'oö', 'uü', 'sß'],
  fr: ['eéèêë', 'aàâ', 'uùûü', 'iîï', 'oôœ', 'cç'],
  es: ['aá', 'eé', 'ií', 'oó', 'uúü', 'nñ'],
  it: ['eèé', 'aà', 'iì', 'oò', 'uù'],
  pt: ['aãáâà', 'eéê', 'ií', 'oõóô', 'uú', 'cç']
};

export function accents(lang) {
  return ACCENTS[lang.toLowerCase().split('-')[0]] || [];
}

// Returns the next (step 1) or previous (step -1) form of a letter, or '' if it has no accents.
export function otherAccent(letter, lang, step = 1) {
  const lower = letter.toLowerCase();
  const forms = letter && accents(lang).find(series => series.includes(lower));
  if (!forms) return '';
  const next = forms.at((forms.indexOf(lower) + step) % forms.length);
  if (letter === lower) return next;
  // The usual capital of ß is SS, which is no longer one letter.
  return next === 'ß' ? 'ẞ' : next.toUpperCase();
}

function spellings(text, lang) {
  // A hyphen or apostrophe may be omitted or replaced with a space.
  return [normalize(text, lang), normalize(text.replace(/[\p{Pd}'’]/gu, ' '), lang)];
}

// Grammar labels and clarifying notes are shown on cards but are not part of the phrase.
export function withoutHint(text, lang) {
  if (lang === 'nl') return text.replace(/\s*\([^()]*\)\s*$/, '');
  if (lang.split('-')[0] === 'fr') return text.replace(/\s+\([mf](?: pl)?\)\s*$/i, '');
  return text;
}

function alternatives(text, lang) {
  const parts = text.split('/').map(s => s.trim());
  // Dutch prompts may share an article or include a disambiguation, e.g. "de haring (tent)".
  if (lang === 'nl') {
    const article = parts[0].match(/^(de|het|een) /i);
    if (article) {
      for (const part of parts.slice(1)) {
        if (!/^(de|het|een) /i.test(part)) parts.push(article[0] + part);
      }
    }
  }
  for (const part of parts.slice()) {
    const plain = withoutHint(part, lang);
    if (plain !== part) parts.push(plain);
  }
  return [...new Set([text, ...parts].flatMap(s => spellings(s, lang)).filter(Boolean))];
}

// Match a single changed, missing, added or transposed letter. Preserve article errors.
function minorTypo(input, answer) {
  if (answer.length < 4 || Math.abs(input.length - answer.length) > 1) return false;
  const article = /^(der|die|das|ein|eine|le|la|les|un|une|des|de|het|een) /;
  if (input.match(article)?.[0] !== answer.match(article)?.[0]) return false;
  let i = 0;
  while (i < input.length && input[i] === answer[i]) i++;
  if (input.length !== answer.length) {
    return input.length > answer.length ? input.slice(i + 1) === answer.slice(i)
      : input.slice(i) === answer.slice(i + 1);
  }
  return input.slice(i + 1) === answer.slice(i + 1) ||
    (input[i] === answer[i + 1] && input[i + 1] === answer[i] &&
      input.slice(i + 2) === answer.slice(i + 2));
}

export function evaluate(input, text, lang, strict = false) {
  const actual = normalize(input, lang);
  if (!actual) return 'wrong';
  const options = alternatives(text, lang);
  const typed = lang === 'nl' && text.includes('(') ? withoutHint(input, lang) : input;
  if (spellings(typed, lang).some(variant => options.includes(variant))) return 'correct';
  if (strict) return 'wrong';
  const umlauts = lang.split('-')[0] === 'de' && /[äöü]/i.test(text.normalize('NFC'));
  return options.some(answer => minorTypo(actual, answer) ||
    (umlauts && withoutDots(actual) === withoutDots(answer))) ? 'typo' : 'wrong';
}

// Normalized text has ae, oe and ue for ä, ö and ü. Leaving out the dots gives a, o and u.
function withoutDots(value) { return value.replace(/([aou])e/g, '$1'); }

const ARTICLE = '(?:de|het|een|der|die|das|ein|eine|le|la|les|un|une|des|l|the|a|an|to)';

// The answers to every other question in the list, with and without their article. Typing one of
// these means mixing up two words, even if they differ by one letter, such as juni and juli.
function otherAnswers(deck, word, reverse) {
  const { question, answer } = sides(deck, word, reverse);
  const asked = new Set(alternatives(question.text, question.lang));
  const found = new Set();
  for (const other of deck.items) {
    const pair = sides(deck, other, reverse);
    if (other === word || alternatives(pair.question.text, question.lang).some(value => asked.has(value))) continue;
    for (const value of alternatives(pair.answer.text, answer.lang)) {
      found.add(value).add(value.replace(new RegExp(`^${ARTICLE} `), ''));
    }
  }
  return found;
}

function shuffled(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Prefer answers from the same category, then use the rest of the list for small categories.
// Never offer another valid answer to this prompt, even on a different card.
export function choiceOptions(deck, word, reverse, random = Math.random) {
  const { question, answer } = sides(deck, word, reverse);
  const prompts = new Set(alternatives(question.text, question.lang));
  const taken = new Set(alternatives(answer.text, answer.lang));
  const local = [], other = [];
  for (const candidate of deck.items) {
    if (candidate === word) continue;
    const pair = sides(deck, candidate, reverse);
    if (alternatives(pair.question.text, question.lang).some(value => prompts.has(value))) {
      for (const value of alternatives(pair.answer.text, answer.lang)) taken.add(value);
    } else {
      (candidate.category === word.category ? local : other).push(pair.answer.text);
    }
  }
  const options = [answer.text];
  for (const text of [...shuffled(local, random), ...shuffled(other, random)]) {
    const forms = alternatives(text, answer.lang);
    if (!forms.length || forms.some(value => taken.has(value))) continue;
    options.push(text);
    for (const value of forms) taken.add(value);
    if (options.length === 4) break;
  }
  return shuffled(options, random);
}

// Keep the surrounding sentence, articles and punctuation intact. For a single
// word, leave the first letter as a cue and let the learner complete the rest.
export function makeGap(answer, random = Math.random) {
  const phrase = spokenText(answer).normalize('NFC');
  const tokens = [...phrase.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[-‑][\p{L}\p{M}\p{N}]+)*/gu)];
  if (!tokens.length) return null;
  const content = tokens.filter(([part]) => !new RegExp(`^${ARTICLE}$`, 'i').test(part));
  const pool = content.length ? content : tokens;
  const long = pool.filter(([part]) => part.length >= 4);
  const candidates = long.length ? long : pool;
  const token = candidates[Math.floor(random() * candidates.length)];
  const letters = tokens.length === 1 && [...token[0]].length > 2;
  const start = token.index + (letters ? [...token[0]][0].length : 0);
  const end = token.index + token[0].length;
  return { before: phrase.slice(0, start), missing: phrase.slice(start, end), after: phrase.slice(end), letters };
}

export function exerciseFor(deck, word, reverse, mode, random = Math.random) {
  const audio = AUDIO_MODES.includes(mode);
  // Dictation asks for the foreign word and comprehension for its meaning, whatever the direction.
  const backwards = audio ? mode === 'comprehension' : reverse;
  const isOther = value => otherAnswers(deck, word, backwards).has(value);
  if (audio) return { mode, ...listening(deck, word, backwards), isOther };
  const card = { ...sides(deck, word, reverse), isOther };
  if (mode === 'choice') {
    const options = choiceOptions(deck, word, reverse, random);
    if (options.length > 1) return { ...card, mode, options };
    return { ...card, mode: 'type', fallback: 'Te weinig verschillende antwoorden. Typ het antwoord zelf.' };
  }
  if (mode === 'gap') {
    const gap = makeGap(card.answer, random);
    if (gap) return { ...card, mode, gap };
    return { ...card, mode: 'type', fallback: 'Typ de volledige vertaling.' };
  }
  return { ...card, mode };
}

export function gradeInput(input, exercise, strict = false) {
  const { answer, gap, isOther } = exercise;
  const grade = compare(input, exercise, strict);
  if (grade !== 'typo' || !isOther) return grade;
  const typed = gap ? [input, gap.before + input + gap.after] : [input];
  return typed.some(text => isOther(normalize(text, answer.lang))) ? 'wrong' : grade;
}

function compare(input, { mode, answer, gap }, strict) {
  // A synonym is a valid translation, but is not what the learner heard in dictation.
  if (mode === 'listen') return evaluate(input, spokenText(answer), answer.lang, strict);
  const full = evaluate(input, answer.text, answer.lang, strict);
  if (!gap || full === 'correct' || !normalize(input, answer.lang)) return full;
  const part = evaluate(input, gap.missing, answer.lang, strict);
  // A different translation can also fit the same gap, e.g. "la facture / la note".
  if (part === 'correct' || evaluate(gap.before + input + gap.after, answer.text, answer.lang, true) === 'correct') return 'correct';
  return full === 'typo' ? full : part;
}

// When another word in the list has the same question, tells which answer is meant: the word's own
// hint (only when asked from the prompt side), or else the shortest start that tells the answers apart.
// A test skips hints for questions that are clear without them.
export function clue(deck, word, reverse, onlyIfNeeded = false) {
  if (deck.type === 'grammar') return '';
  const hint = reverse ? '' : word.hint;
  if (hint && !onlyIfNeeded) return hint;
  const { question, answer } = sides(deck, word, reverse);
  const asked = new Set(alternatives(question.text, question.lang));
  const others = deck.items.filter(other => other !== word &&
    alternatives(sides(deck, other, reverse).question.text, question.lang).some(text => asked.has(text)));
  if (!others.length) return '';
  if (hint) return hint;
  const mine = alternatives(answer.text, answer.lang);
  const theirs = others.flatMap(other => alternatives(sides(deck, other, reverse).answer.text, answer.lang));
  if (mine.some(text => theirs.includes(text))) return '';
  const target = withoutHint(answer.text.split('/').map(s => s.trim()).sort((a, b) => a.length - b.length)[0], answer.lang);
  const plain = normalize(target, answer.lang);
  for (let n = 1; n <= plain.length; n++) {
    if (!theirs.some(text => text.startsWith(plain.slice(0, n)))) {
      return `Dit woord heeft in deze lijst meer vertalingen. Hier begint het antwoord met „${plain.slice(0, n)}”.`;
    }
  }
  return 'Dit woord heeft in deze lijst meer vertalingen.';
}

export function makeRound(words, limit, stateFor, now = Date.now(), random = Math.random) {
  // Prefer due cards, then weaker boxes. A short category is never padded with duplicates.
  const cards = words.map(word => {
    const { box, nextDue } = stateFor(word);
    return { word, box, nextDue, due: nextDue <= now, tie: random() };
  });
  cards.sort((a, b) => Number(b.due) - Number(a.due) ||
    (a.due ? a.box - b.box : a.nextDue - b.nextDue) || a.tie - b.tie);
  return { words: cards.slice(0, limit).map(c => c.word), results: [] };
}

// Deal each available exercise once per shuffled cycle. Pick a due word for
// that skill, keeping the exercise attached to the word when it comes back.
export function mixedRound(words, limit, modes, stateFor, now = Date.now(), random = Math.random) {
  const plan = new Map(), queues = new Map();
  let cycle = [], last;
  const size = Math.min(words.length, limit);
  while (plan.size < size) {
    if (!cycle.length) {
      cycle = shuffled(modes, random);
      if (cycle.length > 1 && cycle.at(-1) === last) cycle.unshift(cycle.pop());
    }
    const mode = cycle.pop();
    last = mode;
    if (!queues.has(mode)) {
      const sorted = makeRound(words, size, w => stateFor(w, mode), now, random);
      queues.set(mode, sorted.words.reverse());
    }
    const queue = queues.get(mode);
    let word = queue.pop();
    while (plan.has(word)) word = queue.pop();
    plan.set(word, mode);
  }
  return { words: [...plan.keys()], results: [], plan };
}

// A test asks every word once, in random order. Nothing comes back during the test.
export function testRound(words, random = Math.random) {
  return { words: shuffled(words, random), results: [], plan: new Map(words.map(word => [word, 'type'])), test: true };
}

// The usual Dutch school grade from 1 to 10, with one decimal. A spelling mistake costs half a point.
export function schoolGrade({ correct, typo, wrong }) {
  const total = correct + typo + wrong;
  return total ? Math.round(10 + 90 * (correct + typo / 2) / total) / 10 : 1;
}

// A word stays on the mistakes list until it is answered correctly, but no longer than this.
export const RECENT_DAYS = 14;

// The moment of the last answer if that was a mistake, otherwise 0. Scores from before this was
// saved still show it for wrong answers: only those leave a practised word in box 1.
export function missedAt(state) {
  return state.missed ?? (state.box === 1 && state.history ? state.nextDue : 0);
}

export function recentlyMissed(state, now = Date.now()) {
  return missedAt(state) > now - RECENT_DAYS * 86_400_000;
}

// The latest mistakes, each in an exercise in which the word was missed.
export function mistakesRound(words, limit, modes, stateFor, now = Date.now(), random = Math.random) {
  const missed = [];
  for (const word of words) {
    const failed = modes.filter(mode => recentlyMissed(stateFor(word, mode), now));
    if (!failed.length) continue;
    const at = Math.max(...failed.map(mode => missedAt(stateFor(word, mode))));
    missed.push({ word, at, mode: failed[Math.floor(random() * failed.length)] });
  }
  const chosen = shuffled(missed.sort((a, b) => b.at - a.at).slice(0, limit), random);
  return { words: chosen.map(m => m.word), results: [], plan: new Map(chosen.map(m => [m.word, m.mode])) };
}

// In mixed practice, count a word as due if any of the included skills is due.
// Each attempt is recorded just once, in its own skill's history.
export function combinedState(states) {
  const box = Math.min(...states.map(s => s.box));
  const nextDue = Math.min(...states.map(s => s.nextDue));
  const history = {};
  for (const state of states) {
    for (const [day, counts] of Object.entries(state.history || {})) {
      const total = history[day] ??= { correct: 0, typo: 0, wrong: 0 };
      for (const grade of ['correct', 'typo', 'wrong']) total[grade] += counts[grade];
    }
  }
  return { box, nextDue, history, missed: Math.max(...states.map(missedAt)) };
}

// Put a missed word back into the round a few cards later, unless it came back often enough.
export function requeue(round, word, gap = REPEAT_GAP) {
  const repeats = round.results.filter(r => r.word === word && r.repeat).length;
  if (repeats >= MAX_REPEATS) return false;
  const at = Math.min(round.words.length, round.results.length + gap);
  round.words.splice(at, 0, word);
  return true;
}

// Take a word that was put back out of the round again. It can only be among the cards still to come.
export function unqueue(round, word) {
  const at = round.words.indexOf(word, round.results.length);
  if (at >= 0) round.words.splice(at, 1);
}

// Only the first answer to each word counts; repeats within a round are extra practice.
export function summarize(results) {
  const count = { correct: 0, typo: 0, wrong: 0 };
  for (const result of results) if (!result.repeat) count[result.grade]++;
  return count;
}

export function dayKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

// Answers per calendar day over all lists and both directions.
export function dailyTotals(progress) {
  const totals = {};
  for (const entry of Object.values(progress)) {
    for (const state of [entry, ...EXTRA_CHANNELS.map(name => entry[name])]) {
      for (const [day, c] of Object.entries(state?.history || {})) {
        totals[day] = (totals[day] || 0) + (c.correct || 0) + (c.typo || 0) + (c.wrong || 0);
      }
    }
  }
  return totals;
}

// Days in a row on which the goal was reached, ending today or, if today isn't done yet, yesterday.
export function goalStreak(totals, goal, today = new Date()) {
  const date = new Date(today);
  if ((totals[dayKey(date)] || 0) < goal) date.setDate(date.getDate() - 1);
  let streak = 0;
  while ((totals[dayKey(date)] || 0) >= goal) {
    streak++;
    date.setDate(date.getDate() - 1);
  }
  return streak;
}

// Keep the original deckId:wordId, box and nextDue fields for forward practice.
// Reverse translation, dictation and listening comprehension each have their own box.
function initial() { return { box: 1, nextDue: 0 }; }
const channel = side => AUDIO_MODES.includes(side) ? side : side ? 'reverse' : '';

export function readState(progress, deckId, wordId, side) {
  const entry = progress[`${deckId}:${wordId}`];
  const name = channel(side);
  return (name ? entry?.[name] : entry) || initial();
}

function store(progress, deckId, wordId, side, state) {
  const key = `${deckId}:${wordId}`;
  const name = channel(side);
  progress[key] = name ? { ...(progress[key] || initial()), [name]: state } : state;
}

export function record(progress, deckId, wordId, side, grade, now = Date.now()) {
  const old = readState(progress, deckId, wordId, side);
  const state = { ...old };
  // A minor typo keeps the current box and schedules another try immediately.
  // A correct answer before the word is due keeps its box and date: practising
  // the same list again on one day should not push words months ahead.
  if (grade === 'correct' && old.nextDue <= now) {
    state.box = Math.min(MAX_BOX, state.box + 1);
    state.nextDue = now + INTERVALS[state.box] * 3600000;
  }
  if (grade === 'wrong') state.box = 1;
  if (grade !== 'correct') state.nextDue = state.missed = now;
  else delete state.missed;
  const day = dayKey(new Date(now));
  const counts = { correct: 0, typo: 0, wrong: 0, ...old.history?.[day] };
  counts[grade]++;
  state.history = { ...old.history, [day]: counts };
  store(progress, deckId, wordId, side, state);
}

// The learner was right after all. Take back the recorded answer and record a correct one at the
// same moment. "before" is the state of the word just before that answer.
export function acceptAnswer(progress, deckId, wordId, side, { before, grade, at }) {
  const state = readState(progress, deckId, wordId, side);
  const day = dayKey(new Date(at));
  const counts = state.history?.[day];
  // The scores may have been erased in another tab. Then there is nothing to take back.
  if (counts?.[grade]) {
    store(progress, deckId, wordId, side, {
      ...state, box: before.box, nextDue: before.nextDue,
      history: { ...state.history, [day]: { ...counts, [grade]: counts[grade] - 1 } }
    });
  }
  record(progress, deckId, wordId, side, 'correct', at);
}

export function statistics(words, stateFor, now = new Date()) {
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    week.push({ date, day: dayKey(date), correct: 0, typo: 0, wrong: 0 });
  }
  const stats = { due: 0, learned: 0, tries: 0, correct: 0, difficult: [], week };
  for (const word of words) {
    const state = stateFor(word);
    if (state.nextDue <= now.getTime()) stats.due++;
    if (state.box >= 4) stats.learned++;
    let tries = 0, errors = 0;
    for (const counts of Object.values(state.history || {})) {
      tries += counts.correct + counts.typo + counts.wrong;
      errors += counts.typo + counts.wrong;
    }
    stats.tries += tries;
    stats.correct += tries - errors;
    if (errors) stats.difficult.push({ word, errors, tries });
    for (const bucket of week) {
      const counts = state.history?.[bucket.day];
      if (counts) {
        for (const grade of ['correct', 'typo', 'wrong']) bucket[grade] += counts[grade];
      }
    }
  }
  stats.difficult.sort((a, b) => b.errors - a.errors || a.tries - b.tries);
  return stats;
}
