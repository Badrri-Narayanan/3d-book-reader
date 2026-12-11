# Bookscape 3D

[![Build, test and deploy](https://github.com/Badrri-Narayanan/3d-book-reader/actions/workflows/deploy.yml/badge.svg)](https://github.com/Badrri-Narayanan/3d-book-reader/actions/workflows/deploy.yml)

**Live:** https://badrri-narayanan.github.io/3d-book-reader/ · open the built-in sample straight away at [#/read/sample](https://badrri-narayanan.github.io/3d-book-reader/#/read/sample).

Read your PDF and EPUB books as physical 3D books in the browser: covers with thickness, a rounded spine, page stacks that grow and shrink as you read, and pages that bend and curl under your finger. Everything runs client-side. There is no backend, and your books never leave your device.

- **Two visual worlds.** *Photorealistic* is a cloth-bound hardcover with foil lettering on a walnut desk under warm light. *Stylized* is a lacquered, softly coloured book in a gradient studio. Both use the same engine and document model, and switching themes never loses your place.
- **Real page physics.** Each leaf is a subdivided sheet whose curvature is integrated along its length, so paper bends without stretching. The corner you grab leads the turn. Release past halfway, or flick, to complete a turn; otherwise the page settles back.
- **PDF and EPUB.** PDFs render through pdf.js, preserving their page shapes. EPUBs are parsed with epub.js and set into pages by a small built-in typesetter.
- **A personal library.** Import by drag and drop or file picker, with progress and cancel. The library supports search and sort, editable titles and authors, a "continue reading" shelf, saved reading progress and bookmarks.
- **Responsive and accessible.** You get a single page in portrait and a two-page spread when there is room. The camera re-frames itself on resize, rotation and fullscreen. Touch, mouse, pen and keyboard all work. The app respects reduced-motion settings, and there is a flat fallback when WebGL is unavailable.

A built-in sample book, *The Quiet Weight of Paper* (original text), lets you try everything before you import anything.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

| Script | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and build the production bundle to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript (strict) |
| `npm test` | Vitest unit and React Testing Library UI tests |
| `npm run test:e2e` | Playwright browser tests against the production build under `/bookscape-3d/` |
| `npm run fixtures` | Regenerate the PDF/EPUB test documents in `tests/fixtures/` |

The first time you run the end-to-end tests, run `npx playwright install chromium`.

## Using it

| Action | Mouse / trackpad | Touch | Keyboard |
|---|---|---|---|
| Next / previous page | Click the right / left page, or drag a corner | Tap or swipe a page | `→` `←`, `Space` / `Shift+Space`, `PageDown` / `PageUp` |
| First / last page | Slider | Slider | `Home` / `End` |
| Rotate the book | Drag the background | One-finger drag on the background | — |
| Zoom | Toolbar ± (or the wheel, if enabled), pinch on a trackpad | Pinch | `Z` / `X` |
| Reset the view | Double-click the background | Menu → reset | `R` |
| Bookmark | Bookmark button | Bookmark button | `B` |
| Contents and bookmarks | List button | List button | `T` |
| Fullscreen | Fullscreen button | Fullscreen button | `F`, `Esc` to leave |

A two-finger horizontal swipe on a trackpad also turns pages. Mouse-wheel zoom is off by default so that scrolling never moves the book by accident. You can enable it in Settings.

## Architecture

```
src/
├── app/            App shell and hash router (works under any GitHub Pages subpath)
├── components/     React UI: bookshelf, import flow, reader toolbars, panels, settings
├── hooks/          useReaderSession (adapter + controller + persistence), viewport, fullscreen, auto-hide
├── readers/        Document formats behind one adapter interface
│   ├── interfaces/BookReaderAdapter.ts
│   ├── pdf/        pdf.js adapter and page renderer (cancellable, letterboxed)
│   ├── epub/       epub.js adapter, FlowExtractor (HTML → blocks), Typesetter, page renderer
│   ├── sample/     The built-in book, sent through the EPUB pipeline
│   └── common/     PageTextureCache (lazy, prioritised, LRU and GPU disposal), metadata helpers
├── three/          Everything WebGL, with no knowledge of document formats
│   ├── book/       Book, PageGeometry (curl maths), PageTurnController, PageInteraction, stacks and spine
│   ├── scene/      BookScene, CameraController (adaptive framing), Lighting, Environment
│   ├── materials/  Double-sided PaperMaterial shader, cloth and leather covers, procedural textures
│   ├── animation/  GSAP animators for page turns and cover open/close
│   └── themes/     RealisticTheme, StylizedTheme
├── services/       IndexedDB and localStorage, import pipeline, metadata
├── store/          Zustand stores: books, reader, theme, settings
└── utils/          Quality detection, layout decision, maths
```

**Separation of concerns.** The 3D engine asks only three things of a document: how many pages it has, what shape they are, and what a given page looks like as pixels (`BookReaderAdapter`). `PageTurnController` is a plain TypeScript state machine with an injected animator. It has no React or Three.js dependency and is unit-tested with a manual clock. The `Book` component renders once; page curl, stacks, the cover hinge and the spine are all updated imperatively in the frame loop, so turning pages never re-renders React.

**Page turning.** Leaf *k* carries page 2k on its front (recto) and page 2k+1 on its back (verso). The pages lying flat on each stack are derived from whichever leaves are in flight, so several leaves can animate at once (fast flipping, riffles when jumping) without the visible spread disagreeing with the saved position. Opposite-direction requests are queued rather than interleaved. A drag locks out other turns until it is released.

**Rendering on demand.** The canvas uses `frameloop="demand"`. Frames are drawn only while something moves: a turn, the camera, a texture arriving. An idle book costs nothing. Geometry and materials are created once and reused; only the vertex positions of animating leaves are rewritten.

**Textures.** Only the visible spread, the leaves in flight and a few neighbouring pages are rendered. Jobs run one at a time in priority order. Anything that leaves the window before it finishes is cancelled (pdf.js `RenderTask.cancel`), and evicted textures are disposed immediately. Texture resolution follows the quality level and is raised when you zoom in close.

**EPUB pagination.** epub.js handles the container, OPF, spine, navigation, cover and resources. The chapter XHTML is converted into typographic blocks (headings, paragraphs, emphasis, lists, quotes, images, rules and flattened tables) and laid out by `Typesetter` at a fixed reference page width. It produces book-style first-line indents, chapter openings that start on a new page, headings kept with the text that follows them, a running head and folios. Text is drawn as vector glyphs at the target resolution. Reading positions are stored as *(chapter href, block, character offset)*, which stays stable when the typography changes.

**Quality levels.** *High*, *Balanced* and *Performance* set the pixel ratio, antialiasing, shadow maps, environment lighting, page-texture size, cache size and page mesh density. *Auto* chooses a level from the GPU family, core count, memory, texture limits and WebGL2 support, not from the device type. If frames stay slow during page turns, it steps down once. You can override the level in Settings.

## Deploying to GitHub Pages

This repository deploys automatically: every push to `main` runs `.github/workflows/deploy.yml`, which installs dependencies, type-checks, runs the unit, UI and Playwright tests, builds the site, uploads `dist/` and deploys it to https://badrri-narayanan.github.io/3d-book-reader/. Pull requests run the same build and tests without deploying.

To deploy your own fork:

1. Fork or push the repository to your GitHub account.
2. In the repository, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Push to `main` (or re-run the workflow from the **Actions** tab).
4. The site will be published at `https://<username>.github.io/<repository>/`.

The build uses relative asset URLs (`base: './'`) and hash routing (`#/read/<id>`), so it works under any repository subpath, at a custom domain root, and after a browser refresh on any route, with no 404 redirect needed. The pdf.js worker is emitted as a hashed asset next to the bundle. If you need an absolute base, run `BASE_PATH=/my-repo/ npm run build`. The end-to-end tests deliberately serve the build under `/bookscape-3d/` to prove that the subpath works.

## Storage, privacy and limitations

- **Where data lives.** Imported files, book metadata, reading progress and bookmarks are stored in **IndexedDB**. Light preferences (theme, quality, typography, layout) are stored in **localStorage**. Nothing is uploaded.
- **Browser storage can disappear.** Clearing site data, private browsing, or eviction when the disk is low can remove your library. The app asks for persistent storage, but the browser may refuse. Safari may also evict data from sites you haven't visited for a while. Keep your original files: Bookscape is a reading room, not an archive.
- **Fonts.** Interface and reading fonts (Inter, Fraunces, Literata) load from Google Fonts. If they can't load (offline, or blocked), text falls back to system serif and sans fonts and pagination uses those fonts.
- **EPUB fidelity.** The typesetter preserves text, headings, emphasis, small caps, lists, block quotes, images, captions and simple alignment. It does **not** evaluate author CSS classes, floats, multi-column layouts, embedded fonts, complex tables (rows are flattened into single lines), MathML, audio/video or fixed-layout EPUBs. DRM-protected EPUBs cannot be opened. Page counts for EPUBs depend on your typography settings.
- **PDF.** Password-protected PDFs are rejected with a message. Pages whose size differs from the first page are letterboxed on paper rather than stretched. Text inside the 3D book is not selectable.
- **Fullscreen.** On browsers without the Fullscreen API (for example, iPhone Safari), the fullscreen button switches to a distraction-free focus mode that hides all chrome instead.
- **WebGL.** Without WebGL the reader falls back to a flat page view with the same navigation, progress and bookmarks.

## Testing

- **Unit (Vitest):** page-turn state machine (concurrency, queuing, drag completion and flicks, riffles), curl geometry (arc length is preserved, rest poses match the static pages), EPUB flow extraction and pagination, spread and layout logic, camera framing, format sniffing, quality detection, and IndexedDB persistence (using `fake-indexeddb`).
- **UI (React Testing Library):** the bookshelf's empty state and search, accessible reader controls, and theme switching that leaves reading state untouched.
- **End-to-end (Playwright, production build under a subpath):** opening the sample book; turning pages by button, keyboard and drag; restoring progress after a refresh; importing a PDF (outline used as the TOC) and an EPUB (metadata, cover and chapters); keeping bookmarks across a refresh; rejecting invalid and corrupted files; switching themes; loading the worker and assets under the subpath; fitting nine device viewports from 360×640 to 2560×1440 without horizontal overflow; keeping controls on screen; rotating the device mid-turn; and entering and leaving fullscreen.

Fixtures are generated by `scripts/make-fixtures.mjs`: a small A4 PDF with an outline, a vector chart and a table, a 400-page PDF, a landscape slide deck, two EPUBs, and deliberately broken files.
