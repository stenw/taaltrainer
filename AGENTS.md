# TaalTrainer

Static PWA vocabulary trainer (Dutch UI, extensible 2-language decks, currently NL→DE and NL→FR).

## Project scope
- Work only inside the directory containing this file and its subdirectories. Ask for and receive the user's explicit permission before listing, searching, reading, or modifying anything outside this project, including through links. If a file is missing, ask for its location instead of searching other directories.

## Architecture & Constraints
- **Stack:** Vanilla HTML, CSS, and JS only. No frameworks, build tools, npm dependencies, or backend services. Must run on static hosting (GitHub Pages).
- **Files:**
  - `index.html` — UI and inline CSS (mobile-first, touch + keyboard friendly).
  - `app.js` — Quiz logic, Leitner spaced repetition, speech synthesis, CSV/JSON deck upload.
  - `decks.json` & `decks/*.json` — Deck index and individual 2-language decks.
  - `manifest.json` & `sw.js` — PWA metadata and offline caching.
- **Language rules:** All UI text in **Dutch**; all code, identifiers, and comments in **English**.

## Vocabulary & Evaluation Rules
- Keep deck IDs and item IDs stable so `localStorage` progress is not broken.
- Support slash-separated alternative answers (e.g., `der Schlüssel / die Schlüsselkarte`).
- Answer matching must ignore case, extra whitespace, and punctuation; accept `ae`/`oe`/`ue`/`ss` for German `ä`/`ö`/`ü`/`ß`, and allow omitted accents in French. Always show the properly spelled answer in feedback.
- Keep progress independent per deck and consistent across typing and flashcard modes.

## Data Safety & Caching
- Treat uploaded JSON/CSV deck files as untrusted input (validate structure and avoid injecting raw HTML).
- Maintain backward compatibility with existing `localStorage` keys and exported progress JSON; add migrations if schemas change.
- Bump `CACHE_NAME` in `sw.js` whenever `index.html`, `app.js`, or `manifest.json` changes.

## Local Run & Checks
Run locally:
```bash
python -m http.server 8000 --bind 127.0.0.1