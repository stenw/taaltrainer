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

// Listening practice: the app reads the foreign word aloud and the learner types that same word.
// The Dutch meaning is only shown afterwards.
export function listening(deck, word) {
  const { question: meaning, answer: heard } = sides(deck, word, false);
  return { question: heard, answer: heard, meaning };
}

export function normalize(text, lang) {
  let value = text.normalize('NFC').toLowerCase();
  if (lang.split('-')[0] === 'de') {
    value = value.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  } else {
    value = value.normalize('NFD').replace(/\p{M}/gu, '');
  }
  return value.replace(/\p{P}/gu, '').replace(/\s+/g, ' ').trim();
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
  if (!strict && options.some(answer => minorTypo(actual, answer))) return 'typo';
  return 'wrong';
}

// When another word in the list has the same question, tells which answer is meant: the word's own
// hint (only when asked from the prompt side), or else the shortest start that tells the answers apart.
export function clue(deck, word, reverse) {
  if (deck.type === 'grammar') return '';
  if (!reverse && word.hint) return word.hint;
  const { question, answer } = sides(deck, word, reverse);
  const asked = new Set(alternatives(question.text, question.lang));
  const others = deck.items.filter(other => other !== word &&
    alternatives(sides(deck, other, reverse).question.text, question.lang).some(text => asked.has(text)));
  if (!others.length) return '';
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

// Put a missed word back into the round a few cards later, unless it came back often enough.
export function requeue(round, word, gap = REPEAT_GAP) {
  const repeats = round.results.filter(r => r.word === word && r.repeat).length;
  if (repeats >= MAX_REPEATS) return false;
  const at = Math.min(round.words.length, round.results.length + gap);
  round.words.splice(at, 0, word);
  return true;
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
    for (const state of [entry, entry.reverse, entry.listen]) {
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
// Reverse practice and listening practice each keep their own box under `reverse` and `listen`.
function initial() { return { box: 1, nextDue: 0 }; }
const channel = side => side === 'listen' ? 'listen' : side ? 'reverse' : '';

export function readState(progress, deckId, wordId, side) {
  const entry = progress[`${deckId}:${wordId}`];
  const name = channel(side);
  return (name ? entry?.[name] : entry) || initial();
}

export function record(progress, deckId, wordId, side, grade, now = Date.now()) {
  const key = `${deckId}:${wordId}`;
  const forward = progress[key] || initial();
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
  if (grade !== 'correct') state.nextDue = now;
  const day = dayKey(new Date(now));
  const counts = { correct: 0, typo: 0, wrong: 0, ...old.history?.[day] };
  counts[grade]++;
  state.history = { ...old.history, [day]: counts };
  const name = channel(side);
  progress[key] = name ? { ...forward, [name]: state } : state;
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
