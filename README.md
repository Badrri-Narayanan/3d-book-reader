# Bookscape 3D

[![Build, test and deploy](https://github.com/Badrri-Narayanan/3d-book-reader/actions/workflows/deploy.yml/badge.svg)](https://github.com/Badrri-Narayanan/3d-book-reader/actions/workflows/deploy.yml)

**Live:** https://badrri-narayanan.github.io/3d-book-reader/ · open the built-in sample straight away at [#/read/sample](https://badrri-narayanan.github.io/3d-book-reader/#/read/sample).

Read your PDF, EPUB and comic books as physical 3D books in the browser: covers with thickness, a rounded spine, page stacks that grow and shrink as you read, and pages that bend and curl under your finger. Everything runs client-side. There is no backend, and your books never leave your device.

- **Two visual worlds.** *Photorealistic* is a cloth-bound hardcover with foil lettering on a walnut desk under warm light. *Stylized* is a lacquered, softly coloured book in a gradient studio. Both use the same engine and document model, and switching themes never loses your place.
- **Real page physics.** Each leaf is a subdivided sheet whose curvature is integrated along its length, so paper bends without stretching. The corner you grab leads the turn. Release past halfway, or flick, to complete a turn; otherwise the page settles back.
- **PDF, EPUB and comics.** PDFs render through pdf.js, preserving their page shapes. EPUBs are parsed with epub.js and set into pages by a small built-in typesetter. CBZ and CBR comic archives open page by page, in their original order and image quality, with right-to-left reading for manga.
- **Find and navigate.** Full-text search highlights every match on the 3D pages, with next/previous and jump-to-result. Go to Page works by number, by position or by chapter, and a thumbnail grid shows every page.
- **Reading comfort.** Day, Sepia, Night and Warm Night reading modes, plus a Night Light with adjustable warmth and brightness that covers the book and the interface, including in fullscreen.
- **Read aloud.** The browser's own speech engine reads sentence by sentence, highlights the sentence being spoken on the page, turns pages by itself, and has speed and voice controls.
- **Camera viewpoints.** Reading, Classic, Top, Desk, In-hand (the book held up in a pair of hands), Close-up, Side and Scene, with smooth transitions and free orbit and zoom.
- **Immersive environments.** 19 reading scenarios, from a beach at sunset or a tropical island to a city office, a nuclear bunker or a space station, plus the three original looks. Each has time-of-day variants (or *Auto*, which follows your device's clock and fades between them), light animations, and a synthesised ambient soundscape you can remix layer by layer. Five one-tap moods (Deep Focus, Relaxation, Cozy, Study, Sleep) set the scene, sound and reading mode together.
- **Four ways to read.** The 3D book, a single page, a two-page spread, or a continuous scroll like a conventional PDF viewer. Switching keeps your page, and the app remembers your choice. *Auto* uses single pages on an upright phone and the 3D book elsewhere.
- **A4 sheets for PDFs.** In the flat views, each PDF page sits on an A4 sheet that matches its own orientation, so a mix of A4, US Letter, landscape and odd-sized pages lines up neatly. Pages are scaled to fit, never stretched or cropped. Text can be selected and copied, and zoom offers Fit width, Fit page, Actual size and steps. EPUBs and comics keep their natural shape.
- **Links that work.** Links in PDFs and EPUBs are clickable in every view, the 3D book included: contents entries, cross-references and footnotes jump to their page, and web links open in a new tab.
- **Installable and offline.** Bookscape is a progressive web app: install it from the bookshelf (or follow the steps it shows for iPhone and iPad), and it then opens offline, along with every book you have imported.
- **A desktop app too.** The same reader is packaged for Linux, macOS and Windows, where it opens PDF, EPUB, CBZ and CBR files straight from your file manager. See [Desktop app](#desktop-app).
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
| `npm run desktop:dev` | The desktop app against the development server, with hot reload |
| `npm run desktop:start` | Build everything and run the desktop app from the production bundle |
| `npm run desktop:pack` | Build an unpacked desktop app in `release/` (a quick packaging check) |
| `npm run desktop:dist` | Build installers for the operating system you are on, in `release/` |
| `npm run test:desktop` | Playwright tests that drive the real desktop app |

The first time you run the end-to-end tests, run `npx playwright install chromium`.

## Using it

| Action | Mouse / trackpad | Touch | Keyboard |
|---|---|---|---|
| Next / previous page | Click the right / left page, or drag a corner | Swipe left / right anywhere, tap the right / left half of the screen, or use the arrow buttons | `→` `←`, `Space` / `Shift+Space`, `PageDown` / `PageUp` |
| View: 3D book, single page, two pages, continuous scroll | View button in the toolbar, or Display panel | View button | `1` `2` `3` `4` |
| Zoom in the flat views | Zoom bar, `Ctrl/⌘` + wheel | Pinch, zoom bar | `Ctrl/⌘` `+` / `−`, `Ctrl/⌘+0` to fit |
| First / last page | Slider | Slider | `Home` / `End` |
| Rotate the book | Drag the background | Two-finger drag | — |
| Zoom | Toolbar ± (or the wheel, if enabled), pinch on a trackpad | Pinch | `Z` / `X` |
| Reset the view | Double-click the background | Menu → reset | `R` |
| Bookmark | Bookmark button | Bookmark button | `B` |
| Contents and bookmarks | List button | List button | `T` |
| Fullscreen | Fullscreen button | Fullscreen button | `F`, `Esc` to leave |
| Search the book | Search button | Search button | `Ctrl/⌘+F` or `/`; `Enter` / `Shift+Enter`, `Ctrl/⌘+G` for next/previous match |
| Go to page | Click the page indicator | Menu → Go to page | `G` |
| Page thumbnails | Grid button | Menu → Page thumbnails | `P` |
| Reading mode, Night Light, camera | Moon button | Menu → Display & camera | `D`; `N` cycles reading modes, `V` cycles viewpoints |
| Read aloud | Speaker button | Menu → Read aloud | `L` plays or pauses |
| Environment and sounds | Landscape button | Menu → Environment & sounds | `E` |

In right-to-left books (manga) the arrow keys and trackpad swipes follow the visual direction, so `←` moves forward. A two-finger horizontal swipe on a trackpad also turns pages. On touch screens one finger always turns pages and two fingers move the camera, so a swipe never rotates the book by accident; mostly vertical swipes are ignored. In the single and two-page views, the outer thirds of the page turn pages and a tap in the middle shows or hides the toolbar. When you have zoomed in past the screen, one finger pans instead.

### Installing and offline use

On Chrome, Edge and Android, the **Install app** button on the bookshelf installs Bookscape as a standalone app; on iPhone and iPad it explains *Share → Add to Home Screen*. The installed app can open PDF, EPUB, CBZ and CBR files straight from your file manager on desktop.

A service worker, scoped to the site's own path, caches the app itself (scripts, styles, the pdf.js worker, the RAR decoder, icons) when you first visit, so the app works without a network from then on. Your books are already stored on your device, so every book you have imported opens offline. Documents are never cached automatically from anywhere else, and nothing is uploaded. When a new version is deployed, a banner offers to reload; your library and reading position are kept. An indicator appears while you are offline. Mouse-wheel zoom is off by default so that scrolling never moves the book by accident. You can enable it in Settings.

## Desktop app

Bookscape is also a desktop app for Linux, macOS and Windows. It is an [Electron](https://www.electronjs.org/) shell around the same production bundle that is deployed to the web, so every feature behaves the same; Electron brings its own Chromium, which keeps WebGL, pdf.js and read aloud consistent on all three systems.

```bash
npm run desktop:dev      # develop: Vite dev server + the desktop window, with hot reload
npm run desktop:start    # run the production bundle in the desktop window
npm run desktop:dist     # build installers for the system you are on, into release/
npm run desktop:dist -- --mac --linux --win   # on a Mac: all three at once
```

| System | Installers | Can be built on |
|---|---|---|
| macOS | `.dmg` for Apple Silicon (arm64) and Intel (x64) | macOS only |
| Windows | NSIS `.exe` installer for x64 and arm64 | Windows, macOS |
| Linux | `.AppImage` and `.deb` for x64 and arm64 | Linux, macOS |

`.github/workflows/desktop.yml` builds each system's installers on that system in parallel, runs the desktop tests there, and attaches the installers to the workflow run. To publish a version, set `version` in `package.json`, then push a matching tag (`git tag v0.2.0 && git push origin v0.2.0`): the workflow collects every installer into a **draft** GitHub release for you to review and publish.

**What the desktop app adds**

- **Open books from the system.** Double-click a PDF, EPUB, CBZ or CBR, use *Open with*, drop files on the window, or choose **File → Open…** (`Ctrl/⌘+O`). One file opens straight in the reader. A book that is already in your library is opened, not imported a second time.
- **One window.** Opening another file while the app is running hands it to the window you already have.
- **Its own library.** Books and settings live in the app's data folder (`~/Library/Application Support/Bookscape 3D` on macOS, `%APPDATA%\Bookscape 3D` on Windows, `~/.config/Bookscape 3D` on Linux). The library is separate from the one in your browser, and updating the app keeps it.
- **Web links open in your browser**, never inside the app window. The window remembers its size and position.

**Things to know**

- **The installers are not code-signed.** On macOS the app is signed ad hoc and not notarised, so the first launch needs *right-click → Open* (or **System Settings → Privacy & Security → Open Anyway**). On Windows, SmartScreen shows *More info → Run anyway*. Signing needs an Apple Developer ID and a Windows certificate; add them to `electron-builder.yml` and the workflow's secrets when you have them.
- **Linux.** Make the AppImage executable (`chmod +x`) before running it. Ubuntu 24.04 and later restrict the sandbox that AppImages rely on, so prefer the `.deb` there. Read aloud needs `speech-dispatcher` and a voice installed.
- **No automatic updates.** Install a newer version over the old one; your library is kept.
- **Fonts still come from Google Fonts**, as on the web. Without a network connection, text falls back to system fonts unless the fonts are still in the app's cache.

**How it is built.** `electron/main.ts` serves `dist/` from a private `app://bookscape` origin instead of `file://`, so module workers, WebAssembly and IndexedDB behave as they do on https. That origin is where the library is stored, so it must never change. The page runs sandboxed with context isolation and no Node.js access. `electron/preload.cts` exposes a single function through which the shell announces opened files, each as a one-time URL the page can fetch; the page cannot read anything else from disk. The service worker is not used on the desktop, because the app's files are already in the package. `electron-builder.yml` holds the packaging and file-association settings, and the icons in `build/` are drawn by `scripts/make-icons.mjs`.

## Architecture

```
electron/           Desktop shell: main process (window, app:// origin, file opening, menu) and preload bridge
src/
├── app/            App shell and hash router (works under any GitHub Pages subpath)
├── components/     React UI: bookshelf, import flow, reader toolbars, panels, settings
├── hooks/          useReaderSession (adapter + controller + persistence), viewport, fullscreen, auto-hide
├── readers/        Document formats behind one adapter interface
│   ├── interfaces/BookReaderAdapter.ts   (pages, shape, pixels, and positioned page text)
│   ├── comic/      CBZ (JSZip) and CBR (unrar compiled to WebAssembly), ComicInfo.xml
│   ├── pdf/        pdf.js adapter and page renderer (cancellable, letterboxed)
│   ├── epub/       epub.js adapter, FlowExtractor (HTML → blocks), Typesetter, page renderer
│   ├── sample/     The built-in book, sent through the EPUB pipeline
│   └── common/     PageTextureCache (lazy, prioritised, LRU and GPU disposal), metadata helpers
├── three/          Everything WebGL, with no knowledge of document formats
│   ├── book/       Book, PageGeometry (curl maths), PageTurnController, PageInteraction, stacks and spine
│   ├── scene/      BookScene, CameraController (adaptive framing, viewpoints), Lighting
│   ├── environments/  Registry of scenarios, sky dome, ground, props, GPU particles, presets
│   ├── materials/  Double-sided PaperMaterial shader, cloth and leather covers, procedural textures
│   ├── animation/  GSAP animators for page turns and cover open/close
│   └── themes/     RealisticTheme, StylizedTheme
├── services/       IndexedDB and localStorage, import pipeline, metadata,
│                   search/ (full-text), speech/ (read aloud), audio/ (synthesised ambience),
│                   desktop/ (files opened through the desktop shell)
├── store/          Zustand stores: books, reader, theme, settings, reading mode, search,
│                   speech, environment, audio
└── utils/          Quality detection, layout decision, maths
```

**Separation of concerns.** The 3D engine asks only three things of a document: how many pages it has, what shape they are, and what a given page looks like as pixels (`BookReaderAdapter`). `PageTurnController` is a plain TypeScript state machine with an injected animator. It has no React or Three.js dependency and is unit-tested with a manual clock. The `Book` component renders once; page curl, stacks, the cover hinge and the spine are all updated imperatively in the frame loop, so turning pages never re-renders React.

**Page turning.** Leaf *k* carries page 2k on its front (recto) and page 2k+1 on its back (verso). The pages lying flat on each stack are derived from whichever leaves are in flight, so several leaves can animate at once (fast flipping, riffles when jumping) without the visible spread disagreeing with the saved position. Opposite-direction requests are queued rather than interleaved. A drag locks out other turns until it is released.

**Rendering on demand.** The canvas uses `frameloop="demand"`. Frames are drawn only while something moves: a turn, the camera, a texture arriving. An idle book costs nothing. Geometry and materials are created once and reused; only the vertex positions of animating leaves are rewritten.

**Textures.** Only the visible spread, the leaves in flight and a few neighbouring pages are rendered. Jobs run one at a time in priority order. Anything that leaves the window before it finishes is cancelled (pdf.js `RenderTask.cancel`), and evicted textures are disposed immediately. Texture resolution follows the quality level and is raised when you zoom in close.

**EPUB pagination.** epub.js handles the container, OPF, spine, navigation, cover and resources. The chapter XHTML is converted into typographic blocks (headings, paragraphs, emphasis, lists, quotes, images, rules and flattened tables) and laid out by `Typesetter` at a fixed reference page width. It produces book-style first-line indents, chapter openings that start on a new page, headings kept with the text that follows them, a running head and folios. Text is drawn as vector glyphs at the target resolution. Reading positions are stored as *(chapter href, block, character offset)*, which stays stable when the typography changes.

**Flat views.** The single, two-page and scroll views share one `PageFrame` component that draws a page into its own canvas, adds an invisible text layer for selection and copying, and overlays links and search highlights. Rendered pages are kept in a small LRU cache and at most two render at once. The scroll viewer places a sized placeholder for every page and renders only the pages within a screen of the viewport, so a book with hundreds of pages scrolls smoothly. `frames.ts` decides each sheet's shape: A4 portrait or landscape for PDFs, the book's own aspect otherwise; pages are fitted inside it.

**Progressive web app.** `pwa.vite.ts` is a small Vite plugin that writes `sw.js` at build time with the exact list of hashed assets to precache and a version derived from the build. Old caches are deleted when a new worker activates. Navigations are network-first with a cached fallback, app assets are cache-first, and Google Fonts are stale-while-revalidate. The manifest and worker use relative URLs, so the scope is the folder the site is served from.

**Text, search and highlights.** Every text format exposes `getPageText(page)`: the page's text plus a box for each run, in page coordinates. PDF text comes from pdf.js text content, mapped through the same letterboxing as the page image. EPUB text comes straight from the typesetter's draw operations. Search scans pages lazily and can be cancelled. Search matches and the sentence being read aloud are passed to the paper shader as rectangles (up to 24 per page face), so highlighting never re-renders a page texture. Reading modes recolour pages in the same shader, remapping ink and paper while keeping illustrations recognisable.

**Comics.** Archive entries are filtered (no `__MACOSX` or hidden files), sorted naturally (`page2` before `page10`), and decoded on demand with the browser's high-quality resampler straight to texture size. CBR uses `node-unrar-js`, the RARLAB decoder compiled to WebAssembly and loaded as a hashed asset only when a CBR is opened. `ComicInfo.xml` supplies the title, writer, language and manga direction. Right-to-left books are drawn as a mirrored book, with page images and cover art flipped back, so the spine sits on the right and pages turn the other way.

**Environments.** Each scenario is a small declarative entry: palettes for each time of day, ground and surface, props, particles and a default soundscape. It is rendered from primitives and shaders: a gradient sky dome with sun, stars and clouds, procedural ground textures, instanced shelves and forests, shader water, flames, rain on glass, and GPU particles animated entirely in the vertex shader. Animated scenes draw at up to 30 fps only while animations are on and the tab is visible. Otherwise the scene stays on demand rendering. Minimal mode, which Performance quality turns on automatically, keeps just the sky and the surface.

**Ambient sound.** All 30 sounds are synthesised, not recorded. Noise colours, filters, envelopes and oscillators are generated in a Web Worker, and seamless loops are made by crossfading each loop's tail into its head. A Web Audio graph mixes them as layer gains into ambience and music buses, then master and mute. Event sounds (birds, gulls, thunder, cups, chimes) are scattered at random times and stereo positions, so they don't repeat noticeably. Audio starts only on a click, keeps playing across page turns and in fullscreen, and pauses when you return to the bookshelf.

**Quality levels.** *High*, *Balanced* and *Performance* set the pixel ratio, antialiasing, shadow maps, environment lighting, page-texture size, cache size and page mesh density. *Auto* chooses a level from the GPU family, core count, memory, texture limits and WebGL2 support, not from the device type. If frames stay slow during page turns, it steps down once. You can override the level in Settings.

## Deploying to GitHub Pages

This repository deploys automatically: every push to `main` runs `.github/workflows/deploy.yml`, which type-checks, runs the unit and UI tests and builds the site in one job while the Playwright tests run in three parallel shards (with the browser cached between runs), then deploys `dist/` to https://badrri-narayanan.github.io/3d-book-reader/ once everything passes. Pull requests run the same build and tests without deploying.

To deploy your own fork:

1. Fork or push the repository to your GitHub account.
2. In the repository, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Push to `main` (or re-run the workflow from the **Actions** tab).
4. The site will be published at `https://<username>.github.io/<repository>/`.

The build uses relative asset URLs (`base: './'`) and hash routing (`#/read/<id>`), so it works under any repository subpath, at a custom domain root, and after a browser refresh on any route, with no 404 redirect needed. The pdf.js worker is emitted as a hashed asset next to the bundle. If you need an absolute base, run `BASE_PATH=/my-repo/ npm run build`. The end-to-end tests deliberately serve the build under `/bookscape-3d/` to prove that the subpath works.

## Storage, privacy and limitations

- **Where data lives.** Imported files, book metadata, reading progress and bookmarks are stored in **IndexedDB**. Light preferences (theme, quality, typography, layout) are stored in **localStorage**. Nothing is uploaded.
- **Browser storage can disappear.** Clearing site data, private browsing, or eviction when the disk is low can remove your library. The app asks for persistent storage, but the browser may refuse. Safari may also evict data from sites you haven't visited for a while. Keep your original files: Bookscape is a reading room, not an archive.
- **Fonts.** Interface and reading fonts (Inter, Fraunces, Literata) load from Google Fonts and are cached for offline use after the first visit. If they can't load, text falls back to system serif and sans fonts and pagination uses those fonts.
- **EPUB fidelity.** The typesetter preserves text, headings, emphasis, small caps, lists, block quotes, images, captions, links and simple alignment. It does **not** evaluate author CSS classes, floats, multi-column layouts, embedded fonts, complex tables (rows are flattened into single lines), MathML, audio/video or fixed-layout EPUBs. DRM-protected EPUBs cannot be opened. Page counts for EPUBs depend on your typography settings.
- **PDF.** Password-protected PDFs are rejected with a message. In the 3D book, pages whose size differs from the first page are letterboxed on paper rather than stretched, and text is not selectable (links still work); use a flat view to select and copy text. A4 sheets are a presentation choice only: the file is never changed.
- **Fullscreen.** On browsers without the Fullscreen API (for example, iPhone Safari), the fullscreen button switches to a distraction-free focus mode that hides all chrome instead.
- **WebGL.** Without WebGL the 3D view is unavailable and the reader uses the single-page view, with the same navigation, progress and bookmarks.
- **Offline and installing.** Offline use starts after the first visit while online. Browser storage limits still apply; if the device is out of space, importing a book fails with a message rather than silently. iPhone and iPad have no install prompt (use *Add to Home Screen*), and Safari's edge swipe to go back can't be disabled by a web page, so swipe from slightly inside the edge to turn pages.
- **Comics.** Only CBZ (ZIP) and CBR (RAR) image archives are supported. Encrypted archives, CB7 and CBT are not. The RAR decoder is the freeware unRAR source; its licence allows decompression only, which is all that is used.
- **Read aloud.** Voices, languages and quality depend on the browser and operating system; some browsers offer only online voices. There is no on-page text selection in 3D, so reading starts from the current page or from any search result. Comics and scanned PDFs have no text layer. OCR (for example Tesseract compiled to WebAssembly) was investigated but not included: it would add more than 10 MB of downloads and take seconds per page. It is the natural next step for scanned books.
- **Hands.** The in-hand view uses stylised procedural hands, not scanned or rigged human models. They hold the outer bottom corners with the thumbs inside the page margin, so they never cover the text.
- **Environments and sound.** The scenes are built procedurally rather than as photographic 3D scans, and the soundscapes are synthesised rather than recorded. That keeps them small, licence-free and offline, at the cost of sounding stylised. The Arcane Study is an original gothic study and uses no copyrighted characters or places.

## Testing

- **Unit (Vitest):** search (case, whole words, phrases across text runs, match boxes, cancellation), comic page ordering, ComicInfo parsing and archive sniffing, environment and preset consistency, viewpoints, voice selection, sentence splitting, synthesis of every ambient sound (finite, bounded, seamless loops), page-turn state machine (concurrency, queuing, drag completion and flicks, riffles), curl geometry (arc length is preserved, rest poses match the static pages), EPUB flow extraction and pagination, spread and layout logic, camera framing, format sniffing, quality detection, and IndexedDB persistence (using `fake-indexeddb`).
- **Unit (Vitest), viewer:** A4 sheet shapes, fit-width and fit-page sizing, zoom steps, and the automatic choice of view.
- **UI (React Testing Library):** the bookshelf's empty state and search, accessible reader controls, and theme switching that leaves reading state untouched.
- **End-to-end (Playwright, production build under a subpath):** importing a CBZ manga (natural page order, right-to-left keyboard direction) and a CBR (thumbnails, jumping to a page), and rejecting a fake CBR; searching with highlights and next/previous; Go to Page; Night mode and Night Light persisting across fullscreen and reload; switching every camera viewpoint; previewing, applying and remembering environments; mood presets; starting the soundscape (and confirming it does not autoplay after a reload); rendering all 19 environments without console errors; opening the sample book; turning pages by button, keyboard and drag; restoring progress after a refresh; importing a PDF (outline used as the TOC) and an EPUB (metadata, cover and chapters); keeping bookmarks across a refresh; rejecting invalid and corrupted files; switching themes; loading the worker and assets under the subpath; fitting nine device viewports from 360×640 to 2560×1440 without horizontal overflow; keeping controls on screen; rotating the device mid-turn; and entering and leaving fullscreen. New: on an emulated Pixel 7, taps and swipes turn pages in the 3D book (portrait and landscape) and in the single-page viewer; switching between all four views keeps the reading position and is remembered; single and two-page navigation; mixed A4, Letter, landscape and square pages sit on A4 sheets of the right orientation; text selection and links (external and internal); lazy rendering of a 400-page PDF; zoom presets; a valid manifest and icons under the subpath; a service worker scoped to the subpath; and the app, the sample and an imported PDF opening with the server shut down.
- **Desktop (Playwright driving Electron):** the app starts on the bookshelf from its `app://` origin with no install button, no service worker and no Node.js access in the page; the sample opens in 3D and turns a page without console errors; a PDF passed by the operating system opens in the reader, survives a restart and is not imported twice; an EPUB, a CBZ and a CBR opened together land on the shelf (the CBR through the WebAssembly decoder); and web links go to the system browser instead of a new window. Set `BOOKSCAPE_DESKTOP_EXECUTABLE` to a packaged executable to run the same tests against the app as it ships.

Fixtures are generated by `scripts/make-fixtures.mjs`: a small PDF with an outline, a vector chart, a table, links, and pages in A4, US Letter, landscape and square sizes, a 400-page PDF, a landscape slide deck, two EPUBs, a manga CBZ with `ComicInfo.xml`, a CBR (written by a minimal RAR 4 encoder in the script, so no RAR tool is required), and deliberately broken files.
