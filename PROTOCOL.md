# Sudelbuch — Claude Code Protocol

## Philosophy
Cards are **entry points into the textbook**, not isolated artifacts. The study workflow:

1. **Navigate** — use cards to find and explore document sections
2. **Ask** — ask questions about what you're reading (find the answer in the text)
3. **Wrestle** — argue with a card's content until it's right
4. **Burn Into Brain** — finalize the card → write it on a physical notecard
5. **Generate** — scan a section and create new cards from it

## Project Structure
```
em_project/
├── viewer.html              # Study interface (serve locally)
├── PROTOCOL.md              # This file
├── data/
│   ├── highlights.json      # Highlight overlay coordinates per page
│   ├── cards_meta.json      # Tags, territory, figures per card
│   ├── page_texts.json      # Extracted text per PDF page (searchable)
│   ├── eq_pages.json        # Equation number → page mapping
│   └── tags.json            # Tag vocabulary
└── pages/                   # PDF page renders (page-NNN.png, 150 dpi)
```

## Tags
Cards have ≥1 tag:
- **equation** — core formalism, write from memory
- **derivation** — how one result follows from another
- **historical** — why/when discovered, what experiments led here
- **epistemology** — how we know, what counts as measurement
- **peculiarity** — surprising, counterintuitive, or easy to get wrong
- **units** — why constants and units have their values
- **analogy** — when different domains share the same math
- **model** — physical pictures, approximations, validity regimes
- **boundary** — when/where does this break down

## Card Data
Cards live in two parallel arrays in `viewer.html`:
- `CARDS[i]` — `{ch, ref, front, back}` (content, uses KaTeX helpers)
- `CARDS_META[i]` — `{id, ch, ref, tags, territory:{pages}, figures, burned}`

These must stay in sync by index.

---

## Interaction Modes

### 1. NAVIGATE — "Show me the section on X"
Search `page_texts.json`, find which cards cover that territory, point user to the right page.

### 2. ASK — "Why does he do X here?"
NOT a card edit. Find the relevant section in page_texts, read ±2 pages of context, answer from source. Optionally offer: "Want a card about this?"

### 3. WRESTLE — "This card is wrong"
Viewer copies structured request to clipboard:
```
## WRESTLE: [card_id]
Card index: N | Ch X | Ref Y | Tags: ...
### Source Territory (pages)
[text]
### Buffer (±2 pages)
[text]
### User's complaint
[text]
```
Claude Code: read request → consult source → update CARDS[N] and CARDS_META[N] in viewer.html. Can expand territory, add/remove tags.

### 4. BURN — "I'm done with this card"
Set `burned: true`. Format for physical notecard:
- Front: clean equation or question (no HTML — just Unicode/plain text)
- Back: concise answer, symbols defined, key insight
- Output as print-ready text or markdown

### 5. GENERATE — "Make cards for pages X-Y"
Scan page_texts for the specified range. Look for:
- Numbered equations → `equation`
- "Note that..." / "It is interesting..." → `peculiarity`
- Experiment/history references → `historical`
- "We define..." / "The unit of..." → `units`, `epistemology`
- "This is analogous to..." → `analogy`
- "If we assume..." / "This approximation..." → `model`, `boundary`

Generate card objects, append to CARDS and CARDS_META arrays, generate highlights.

---

## Searching the Document
```python
import json
with open('data/page_texts.json') as f:
    pages = json.load(f)
for page_num, text in pages.items():
    if 'search term' in text.lower():
        print(f"Page {page_num}")
```

Equation lookup:
```python
with open('data/eq_pages.json') as f:
    eq = json.load(f)
print(eq['2.1.5'])  # → ['24', '26', '39']
```

## Technical Notes
- KaTeX helpers: `K(tex)` inline, `EQ(tex)` display block, `BEQ(tex)` indented block, `SEP()` line
- PDF points → PNG pixels: multiply by 2.083 (612pt page → 1275px image)
- Highlights: `{y, y2, x, x2, color, card_id, label}` in PNG pixel coordinates
- Serve locally: `python3 -m http.server 8080` then open `localhost:8080/viewer.html`
