// File formats and validation are independent of the UI and storage.
import { EXTRA_CHANNELS, MAX_BOX } from './trainer.js';
export const PROGRESS = 'taaltrainer_progress_v2';
export const CUSTOM = 'taaltrainer_custom_decks_v1';

const object = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const field = value => typeof value === 'string' ? value.trim() : '';

export function newId(prefix) {
  return prefix + '-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('-');
}

function identifier(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) throw new Error('Ongeldige identificatie.');
  const id = String(value);
  if (!id.trim()) throw new Error('Lege identificatie.');
  return id;
}

// A cover is an embedded picture, so a lesson file stays one file and works offline.
export const COVER_LIMIT = 400_000;

function cover(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || !/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(value)) {
    throw new Error('De omslag moet een PNG-, JPEG-, WebP- of GIF-afbeelding zijn, opgeslagen als data-URL.');
  }
  if (value.length > COVER_LIMIT) throw new Error('De omslagafbeelding is te groot. Kies hem opnieuw in de app, dan wordt hij verkleind.');
  return value;
}

function language(value) {
  if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(field(value))) throw new Error('Ongeldige taalcode.');
  return field(value);
}

// A lesson link carries a whole list after the # of the app's address. Browsers never send that
// part to the web server, so a shared lesson is not stored or published anywhere.
export const LINK_PREFIX = '#les=';

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function lessonLink(deck, address) {
  const { id, title, book, cover, fromLang, toLang, speechLang, hint, type, items } = validateDeck(deck);
  const json = JSON.stringify({ id, title, book, cover, fromLang, toLang, speechLang, hint, type, items });
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  let binary = '';
  for (let i = 0; i < packed.length; i += 0x8000) binary += String.fromCharCode(...packed.subarray(i, i + 0x8000));
  const code = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return address.split('#')[0] + LINK_PREFIX + code;
}

// Returns the list in a lesson link, or null when the text holds no lesson link.
export async function readLessonLink(text) {
  const at = String(text).indexOf(LINK_PREFIX);
  if (at < 0) return null;
  const rest = String(text).slice(at + LINK_PREFIX.length);
  // The link ends at the first other character, unless a mail program broke it over several lines.
  for (const code of [rest.match(/^[\w-]*/)[0], rest.replace(/\s+/g, '')]) {
    const data = await unpack(code).catch(() => null);
    if (data) return validateDeck(data);
  }
  throw new Error('Deze leslink is onvolledig of beschadigd. Vraag een nieuwe link of kopieer hem opnieuw.');
}

async function unpack(code) {
  const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = await pipe(Uint8Array.from(binary, c => c.charCodeAt(0)), new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function validateDeck(data, title = 'Mijn lijst', defaultLang = 'de') {
  if (Array.isArray(data)) data = { items: data };
  if (!object(data) || !Array.isArray(data.items) || !data.items.length) {
    throw new Error('Voeg minstens één woord met een vertaling toe.');
  }
  const ids = new Set();
  const items = data.items.map((row, i) => {
    const prompt = field(row?.prompt), answer = field(row?.answer);
    if (!prompt || !answer || [prompt, answer].some(text => text.split('/').some(s => !s.trim()))) {
      throw new Error(`Vul op rij ${i + 1} het woord en de vertaling volledig in.`);
    }
    const id = identifier(row.id, `item-${i + 1}`);
    if (ids.has(id)) throw new Error(`Dubbele woordcode op rij ${i + 1}.`);
    ids.add(id);
    const item = { id, prompt, answer, category: field(row.category) || 'Algemeen' };
    if (field(row.hint)) item.hint = field(row.hint);
    return item;
  });
  const fromLang = language(data.fromLang ?? 'nl').toLowerCase();
  const toLang = language(data.toLang ?? defaultLang).toLowerCase();
  const id = identifier(data.id, '') || newId('custom');
  if (id.includes(':')) throw new Error('De lijstcode mag geen dubbele punt bevatten.');
  const deck = {
    id, title: field(data.title) || title, items, fromLang, toLang,
    speechLang: data.speechLang ? language(data.speechLang) : '',
    hint: field(data.hint),
    type: data.type === 'grammar' ? 'grammar' : 'words'
  };
  // Optional lesson details. They are left out when empty, so older lists keep their shape.
  const book = field(data.book), image = cover(data.cover);
  if (book) deck.book = book;
  if (image) deck.cover = image;
  return deck;
}

function csvRows(text, delimiter) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (char === delimiter || char === '\n')) {
      row.push(cell.trim());
      cell = '';
      if (char === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else cell += char;
  }
  if (quoted) throw new Error('Onvolledige aanhalingstekens in CSV.');
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

// Without a comma, semicolon or tab, a pasted line may use " = " or a dash between the two sides.
const SEPARATORS = [' = ', ' – ', ' — ', ' - '];

// "ja, graag = yes, please" holds commas but is not a table. A comma between two columns has no
// space after it, or there is no other separator.
function isPairs(lines) {
  return lines.every(line => !line.includes(';') && line.includes(' = ')) ||
    lines.every(line => !/;|,(?! )/.test(line) && SEPARATORS.some(s => line.includes(s)));
}

function tableRows(text, csv) {
  const unquoted = text.split('\n').filter(line => line.trim()).map(line => line.replace(/"(?:[^"]|"")*"/g, ''));
  const first = unquoted[0] || '';
  if (first.includes('\t')) return csvRows(text, '\t');
  const commas = first.split(',').length, semicolons = first.split(';').length;
  if ((commas > 1 || semicolons > 1) && (csv || !isPairs(unquoted))) return csvRows(text, semicolons > commas ? ';' : ',');
  return text.split('\n').filter(line => line.trim()).map(line => {
    const separator = SEPARATORS.find(s => line.includes(s));
    if (!separator) return [line.trim()];
    const at = line.indexOf(separator);
    return [line.slice(0, at).trim(), line.slice(at + separator.length).trim()];
  });
}

// Reads a table of words: from a CSV file, or pasted from a spreadsheet, document or web page.
// With swap, the foreign word is in the first column. A given category replaces a missing one.
export function parseTable(text, { title = 'Mijn lijst', fromLang = 'nl', toLang = 'de', category = '', swap = false, csv = false } = {}) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const rows = tableRows(text, csv);
  const header = rows[0]?.map(s => s.toLowerCase()) || [];
  if ((header.includes('prompt') && header.includes('answer')) ||
      (header.includes('woord') && header.includes('vertaling'))) rows.shift();
  const items = rows.map((row, i) => {
    if (row.length !== 2 && row.length !== 3) {
      throw new Error(`Verwacht twee of drie kolommen op rij ${i + 1}: ${row.join(' | ').slice(0, 60)}`);
    }
    const [group, first, second] = row.length === 2 ? ['', ...row] : row;
    const [prompt, answer] = swap ? [second, first] : [first, second];
    return { id: `row-${i + 1}`, category: group || category.trim() || 'Algemeen', prompt, answer };
  });
  return validateDeck({ title, items, fromLang, toLang });
}

// Excel on Windows can save a CSV in the Windows character set instead of UTF-8.
export function decodeText(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export function parseDeck(text, fileName, defaultLang = 'de') {
  const title = fileName.replace(/\.(csv|json)$/i, '');
  if (!/\.csv$/i.test(fileName)) return validateDeck(JSON.parse(text.replace(/^\uFEFF/, '').trim()), title, defaultLang);
  return parseTable(text, { title, toLang: defaultLang, csv: true });
}

function validState(state) {
  if (!object(state) || !Number.isInteger(state.box) || state.box < 1 || state.box > MAX_BOX ||
      !Number.isFinite(state.nextDue) || state.nextDue < 0) return false;
  if (state.missed !== undefined && (!Number.isFinite(state.missed) || state.missed < 0)) return false;
  if (state.history === undefined) return true;
  return object(state.history) && Object.entries(state.history).every(([day, counts]) =>
    /^\d{4}-\d{2}-\d{2}$/.test(day) && object(counts) && ['correct', 'typo', 'wrong'].every(
      grade => Number.isSafeInteger(counts[grade]) && counts[grade] >= 0));
}

export function validateProgress(data) {
  if (!object(data) || !Object.entries(data).every(([key, state]) =>
    /^.+:.+$/u.test(key) && validState(state) &&
    EXTRA_CHANNELS.every(name => state[name] === undefined || validState(state[name])))) {
    throw new Error('Ongeldige voortgang. De huidige gegevens zijn behouden.');
  }
  return data;
}

function searchText(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('œ', 'oe').replaceAll('ß', 'ss').replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Index once when opening the library. A result is null for no match, an empty
// string for the whole list, or the one matching category to practise directly.
export function makeDeckSearch(deck, labels = []) {
  const header = [deck.title, deck.book, ...labels].filter(Boolean).map(searchText);
  const groups = new Map();
  for (const word of deck.items) {
    if (!groups.has(word.category)) groups.set(word.category, [searchText(word.category)]);
    groups.get(word.category).push(searchText(word.prompt), searchText(word.answer));
  }
  return value => {
    const term = searchText(value);
    if (!term || header.some(text => text.includes(term))) return '';
    let match = null;
    for (const [category, words] of groups) {
      if (!words.some(text => text.includes(term))) continue;
      if (match !== null) return '';
      match = category;
    }
    return match;
  };
}

export function saveDeck(lists, deck, existingId, bundledIds) {
  const checked = validateDeck(deck);
  // An import with an existing ID is a separate list. Only explicit edits replace data.
  if (!existingId && (bundledIds.includes(checked.id) || lists.some(d => d.id === checked.id))) {
    checked.id = newId('custom');
  }
  if (existingId) {
    if (checked.id !== existingId || !lists.some(d => d.id === existingId)) {
      throw new Error('De oorspronkelijke lijst is niet meer beschikbaar.');
    }
    return lists.map(d => d.id === existingId ? checked : d);
  }
  return [...lists, checked];
}
