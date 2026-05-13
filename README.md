# TAFL — Theory of Automata & Formal Languages

An interactive web toolkit for exploring **Context-Free Grammars (CFGs)** and **Regular Grammars (RGs)**. Built as a single-page application with vanilla JavaScript — no frameworks, no dependencies beyond Vite for dev serving.

---

## What It Does

The app has three tools, accessible via a top navbar:

### 1. CFG Story Generator

A Mad Libs-style engine that uses a real recursive Context-Free Grammar to generate random stories.

**How it works (UI):**

- The **Grammar Rules** panel (left) displays all production rules of the CFG, with non-terminals highlighted in amber and terminals in teal.
- Click **"Generate New Story"** to produce three random sentences.
- The **Derivation Trace** panel (right) shows the leftmost derivation of the first sentence — each step highlights which non-terminal was expanded next.
- The **Derivation Tree** section below renders an SVG tree visualizing the syntactic structure (parse tree) of the first sentence.
- A collapsible **Theory Section** explains why CFGs are more powerful than regular grammars, with formal definitions and the Pumping Lemma argument.

**How it works (code):**

- The grammar is defined as a JavaScript object in `main.js` where each key is a non-terminal (e.g., `<SENTENCE>`, `<NP>`) and each value is an array of production alternatives.
- `generateSentenceDetailed()` performs leftmost derivation: it maintains a frontier array of tree nodes, finds the leftmost non-terminal, picks a random production rule, expands it, and records each step in a trace array. It also builds a tree data structure (each node has `symbol`, `type`, and `children`).
- `generateSentenceSimple()` uses a simpler recursive `expand()` function for the 2nd and 3rd sentences (no trace needed).
- `renderTree()` computes a post-order tree layout (leaf nodes are spaced evenly, parents are centered over children), then draws SVG circles for non-terminals, rectangles for terminals, and lines for edges.
- Trace steps are rendered as styled `<div>` elements with CSS animations for fade-in effects.

### 2. Regular Grammar → CFG Converter

Converts a right-linear or left-linear regular grammar into an equivalent CFG.

**How it works (UI):**

- Enter production rules in a monospace textarea (one rule per line), e.g., `S → aA`, `A → b`.
- The textarea has a **syntax highlighting overlay** — non-terminals (uppercase) appear in amber, terminals (lowercase) in teal, arrows in gray. Typing `eps` or `epsilon` auto-inserts the `ε` symbol.
- Click **"Load Example"** to pre-fill a sample grammar.
- Click **"Convert to CFG"** to run the conversion.
- Output shows:
  - A **linearity badge** (auto-detected: right-linear or left-linear)
  - The **equivalent CFG rules** in a formatted box, with any added rules marked with a teal "ADDED" badge
  - A **plain English explanation** of what was changed and why
  - A **side-by-side comparison table** (original rule → CFG rule → status badge)
  - A **theory callout** explaining why every RG is a CFG but not vice versa, using an example from the user's own input

**How it works (code):**

- `parseRule()` in `converter.js` splits each line on the arrow (`→`, `->`, or `=>`), validates the LHS is a single uppercase letter, and splits the RHS on `|` for alternatives.
- `classifyRegularRule()` checks each RHS against regex patterns for the four valid regular forms: `ε`, single terminal (`a`), right-linear (`aB`), left-linear (`Ba`).
- `detectLinearity()` scans all rules and returns `right-linear`, `left-linear`, or `mixed` (which is flagged as invalid).
- `convertRGtoCFG()` performs the conversion:
  1. Copies all rules as-is (since every RG rule is already a valid CFG rule).
  2. If the start symbol appears on any RHS, adds a new start symbol `S' → S`.
  3. If a non-terminal appears on RHS but has no productions defined, adds an explicit `→ ε` rule (implicit accepting state).
- The syntax highlight overlay works by layering an absolutely-positioned `<div>` behind the transparent-text `<textarea>`. On each `input` event, the textarea value is regex-highlighted into HTML spans and injected into the overlay div.

### 3. CFG → Regular Grammar Converter

Checks whether a CFG is regular-convertible and either converts it or explains why it can't be.

**How it works (UI):**

- Same textarea input with syntax highlighting as above.
- Click **"Convert to Regular Grammar"**.
- If the CFG is regular (all rules fit `A → a`, `A → aB`, `A → Ba`, or `A → ε`), it shows the equivalent RG with comparison table and explanation.
- If the CFG is **not** regular, it displays a red **rejection panel** with:
  - Each violating rule highlighted with its specific reason (e.g., "aSb places a non-terminal between terminals, creating nested structure")
  - A **Pumping Lemma explanation** of why regular languages can't handle such structures

**How it works (code):**

- `classifyCFGRule()` tests each RHS against the regular forms. If none match, it classifies the violation type: double non-terminals (`AB`), embedded non-terminal between terminals (`aSb`), mixed complex patterns, or generic complex rules — each with a human-readable reason string.
- `convertCFGtoRG()` first parses all rules, checks each for regularity, checks for mixed linearity, and either returns the violations or returns the successfully converted RG.
- `renderCFGRejection()` builds the red error panel HTML with rule-specific violation details and the Pumping Lemma note.

---

## Tech Stack

| Component | Technology |
|-----------|-----------|
| **Bundler** | [Vite](https://vitejs.dev/) v8 (dev server + HMR) |
| **Language** | Vanilla JavaScript (ES Modules) |
| **Styling** | Vanilla CSS with CSS custom properties |
| **Fonts** | [Outfit](https://fonts.google.com/specimen/Outfit) (UI) + [Fira Code](https://fonts.google.com/specimen/Fira+Code) (monospace) |
| **Rendering** | DOM manipulation + inline SVG for derivation trees |
| **Routing** | Hash-based SPA routing (`window.location.hash`) |
| **Dependencies** | Zero runtime dependencies |

---

## Project Structure

```
tafl-project/
├── index.html        # SPA shell — navbar + 3 page sections
├── main.js           # CFG engine, story generator, tree renderer, SPA router
├── converter.js      # Grammar converter engine (parsing, validation, conversion, UI rendering)
├── style.css         # All styles — dark theme, glassmorphism panels, converter UI, navbar
├── package.json      # Vite dev dependency only
└── public/           # Static assets (if any)
```

---

## Getting Started

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build
```

The dev server runs at `http://localhost:5173` by default.

---

## Design Decisions

- **No frameworks** — Pure vanilla JS to keep things simple and demonstrate that CFG/RG operations are straightforward algorithms, not library magic.
- **Dark glassmorphism theme** — Panels use `backdrop-filter: blur()` with semi-transparent backgrounds and subtle border glows.
- **Lazy initialization** — The story generator only initializes (renders grammar + generates first story) when its page is first visited, not on app load.
- **Syntax highlighting via overlay** — Instead of a contenteditable div (which has clipboard/selection issues), the textarea text is made transparent and a styled div is layered behind it. This gives the appearance of syntax-colored typing while keeping native textarea behavior (undo, select, paste).
- **SPA with hash routing** — Navigation uses `#story-generator`, `#rg-to-cfg`, `#cfg-to-rg` hash fragments. The router shows/hides `<section class="page">` elements and updates the active nav link.
