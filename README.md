# Sudelbuch

A personal system for deep-reading technical textbooks using a combination of local AI models and cloud-based terminal agents. Currently being tested with Staelin's *Electromagnetics and Applications* (MIT 6.013).

The name comes from Georg Christoph Lichtenberg's *Sudelbücher*, "waste books" where a merchant records everything before sorting it into the ledger. Here, the textbook is the source and the cards are the sorted entries.

> **Status:** Prototype. Actively testing the workflow and tooling.

## What it does

Textbook pages are ingested as images and OCR'd text. Flashcards are generated and tagged by epistemological type, then reviewed in an interactive viewer that keeps you anchored to the source material.

The study loop:

1. **Navigate** - use cards to find and explore textbook sections
2. **Ask** - query the AI about what you're reading, grounded in the source text. Can also search the web for more recent information, corrections, or context beyond what the textbook covers
3. **Wrestle** - argue with a card's content until it's correct
4. **Burn** - finalize the card for physical notecard transcription
5. **Generate** - scan a section and create new cards from it

Cards are entry points back into the textbook.

## Card taxonomy

Each card is tagged with one or more epistemological types:

| Tag | What it captures |
|---|---|
| **equation** | Core formalism, write it from memory |
| **derivation** | How one result follows from another |
| **historical** | Why/when discovered, what experiments led here |
| **epistemology** | How we know, what counts as measurement |
| **peculiarity** | Surprising or counterintuitive results |
| **units** | Why constants and units have their values |
| **analogy** | When different domains share the same math |
| **model** | Physical pictures, approximations, validity regimes |
| **boundary** | When/where does this break down |

## Architecture

```
Sudelbuch/
├── viewer.html              # Single-page study interface
├── PROTOCOL.md              # Interaction protocol for Claude Code
├── data/
│   ├── page_texts.json      # OCR'd text per page (238 pages)
│   ├── cards_meta.json      # Card metadata (80 cards)
│   ├── highlights.json      # Bounding box overlays per page
│   ├── eq_pages.json        # Equation number → page mapping
│   └── tags.json            # Tag vocabulary
├── pages/                   # Textbook page images (PNG, 150 dpi)
└── tools/
    └── ollama-vision-server.mjs  # MCP server for local OCR models
```

## AI tooling

**Cloud (Claude Code):** Reads the extracted page text, generates and edits flashcards, answers questions grounded in the source material, and manages the card/highlight data. Can search the web for supplementary information beyond what the textbook covers. This is where most of the card generation happens. Claude reads `page_texts.json` and applies the tag taxonomy.

**Local (Ollama + MCP):** A custom MCP server exposes two local vision models for OCR and bounding-box extraction:
- **Qwen3-VL** - fast multi-modal model
- **LightOnOCR** - specialized OCR model

The local models are available for page text extraction and layout analysis. The MCP server integrates with Claude Code via stdio, so both local and cloud models can be used in the same workflow.

## Running it

Serve locally and open the viewer:

```sh
cd Sudelbuch
python3 -m http.server 8000
# open http://localhost:8000/viewer.html
```

For the local OCR pipeline, you'll need [Ollama](https://ollama.com) running with the required models:

```sh
ollama pull qwen3-vl:2b
ollama pull aipib/LightOnOCR-2-1B
```

## Current test corpus

- **Textbook:** Staelin, *Electromagnetics and Applications* (MIT 6.013, Spring 2009)
- **Pages ingested:** 238
- **Flashcards:** 80 across 7 chapters
- **Source:** [MIT OpenCourseWare](https://ocw.mit.edu/courses/6-013-electromagnetics-and-applications-spring-2009/) (CC BY-NC-SA 4.0)

## License

The study interface and tooling in this repository are provided as-is for personal and educational use.

The textbook content (page images and extracted text) is sourced from MIT OpenCourseWare and is licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) by MIT.
