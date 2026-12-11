/**
 * Original text for the built-in sample book, so the 3D reader can be tried before any
 * file is imported. It flows through exactly the same typesetting pipeline as EPUBs.
 */
export const SAMPLE_TITLE = 'The Quiet Weight of Paper';
export const SAMPLE_AUTHOR = 'Bookscape Editions';

export interface SampleChapter {
  href: string;
  title: string;
  html: string;
}

export const SAMPLE_CHAPTERS: SampleChapter[] = [
  {
    href: 'title.xhtml',
    title: 'Title',
    html: `<h1>The Quiet Weight of Paper</h1>
<p class="center"><em>A short book about books, and a field guide to reading in three dimensions</em></p>
<hr/>
<p class="center">Bookscape Editions</p>
<p class="center"><small>Turn the page to begin. Drag a corner, click a page, press the arrow keys, or swipe.</small></p>`,
  },
  {
    href: 'ch1.xhtml',
    title: 'I. The Object in Your Hands',
    html: `<h2>I. The Object in Your Hands</h2>
<p>Before a book is a story, it is a thing. It has a weight that settles into the palms, a spine that resists a little when it is new, and an edge of pages that shows, at a glance, how far you have travelled and how far there is still to go. Readers rarely think about these qualities, in the same way that we rarely think about the floor beneath our feet. Yet they shape the experience of reading as surely as the words do.</p>
<p>Consider the simple act of knowing where you are. In a printed book you do not need a percentage or a progress bar. Your left thumb rests on a thin stack of finished pages; your right thumb rests on the thicker stack of everything that remains. The proportion between the two is a quiet, constant message. Halfway through a novel, the book balances evenly in your hands, and you feel the midpoint before you read it.</p>
<p>Consider, too, the way a page turns. It does not snap from one state to another. It lifts, bends, and curls; light slides across its surface; for a moment you can see both sides of the same leaf at once. The turn is a small ceremony that separates one moment of the text from the next. It gives the eye a rest and the mind a breath.</p>
<p>Screens took much of this away. A scrolling column of text is efficient, but it is also placeless. There is no left and right, no stack of finished pages, no gesture that marks the passage from one spread to another. We gained search, adjustable type and a library in a pocket. We lost the sense of a book as an object that occupies space.</p>
<p>This little volume is an experiment in giving some of that back. It is a book that exists only as light on a screen, and yet it has covers with thickness, a spine that holds it together, and pages that bend when you turn them. Its paper has a colour and a grain. Its stacks grow and shrink as you read. None of this is strictly necessary, and all of it is the point.</p>
<h3>Why bother?</h3>
<p>Because attention follows form. When the reading surface behaves like a page, we tend to read it like a page: slowly, in order, with the patience that long texts deserve. A tangible object invites a tangible kind of focus. The aim is not nostalgia, but a better fit between the shape of the reading experience and the shape of the mind that does the reading.</p>
<blockquote><p>A book is a device for keeping a thought in one place long enough for someone else to find it.</p></blockquote>
<p>The chapters that follow explore that idea from a few directions: the anatomy of the physical book, the craft of the page, the rhythm of turning, and finally a practical guide to the reader you are holding now.</p>`,
  },
  {
    href: 'ch2.xhtml',
    title: 'II. Anatomy of a Book',
    html: `<h2>II. Anatomy of a Book</h2>
<p>Every hardcover book is a small piece of engineering. The parts have names that sound like a ship or a body, and each one solves a problem that early bookbinders met and overcame.</p>
<img src="sample:anatomy" alt="Diagram of the parts of a book"/>
<p class="caption">Figure 1. The parts of a hardcover book.</p>
<h3>Boards and covers</h3>
<p>The <strong>boards</strong> are the stiff panels that protect the pages. Traditionally they were made of wood; later, of pressed paper. They are wrapped in cloth, leather or printed paper, and the edges are turned over and glued inside. The boards are a little larger than the pages, so that the book can stand on a shelf without its paper touching the surface. That small overhang is called the <em>square</em>.</p>
<h3>The spine</h3>
<p>The <strong>spine</strong> connects the two boards and covers the folded edge of the text block. On a shelf, it is the only part of the book we see, so it carries the title and author. In a well-bound book, the spine is rounded outward, which pushes the fore-edge of the pages into a gentle concave curve. That curve is why the edges of a good hardcover look slightly hollow when the book is closed.</p>
<h3>The text block</h3>
<p>The <strong>text block</strong> is the stack of pages itself. Pages are printed on large sheets, folded into groups called <em>signatures</em>, and sewn or glued together along the fold. A single sheet of paper becomes a <em>leaf</em>; each leaf has two sides, and each side is a <em>page</em>. The right-hand page of an open book is the <em>recto</em>; the left-hand page is the <em>verso</em>. By long convention, odd page numbers sit on the recto.</p>
<h3>The gutter and the fore-edge</h3>
<p>The inner margin where pages meet the binding is the <strong>gutter</strong>. Pages curve down into it, which is why typographers make inner margins generous: text that runs too close to the gutter disappears into the fold. The outer edge of the pages, the part your thumb rests against, is the <strong>fore-edge</strong>. Some old books were painted there, with pictures that only appear when the pages are fanned.</p>
<p>Once you know these parts, you begin to see them everywhere, and you begin to notice how much of the reading experience they quietly control. A 3D book that wants to feel real has to respect all of them: the overhanging boards, the thickness of the spine, the curve into the gutter and the stacked fore-edge.</p>`,
  },
  {
    href: 'ch3.xhtml',
    title: 'III. The Craft of the Page',
    html: `<h2>III. The Craft of the Page</h2>
<p>A page is a small rectangle of attention. The typographer's task is to make that rectangle disappear, so that the reader sees the words and forgets the arrangement. That disappearance is the result of many careful decisions.</p>
<h3>Measure</h3>
<p>The <em>measure</em> is the length of a line. Lines that are too long tire the eye, which must travel a great distance and then find its way back to the start of the next line. Lines that are too short break the rhythm of the sentence into fragments. Most printed books settle on something between fifty and seventy-five characters per line. When you change the type size in this reader, the measure changes too, and the pages are set again from the beginning.</p>
<h3>Leading</h3>
<p>The space between lines is called <em>leading</em>, after the strips of lead that printers once placed between rows of metal type. Generous leading makes a page feel open and calm; tight leading makes it dense and urgent. Body text usually sits comfortably at about one and a half times the type size.</p>
<h3>Indents and paragraphs</h3>
<p>Books traditionally mark a new paragraph with a small indent rather than a blank line. The first paragraph after a heading is not indented, because there is nothing to separate it from. This reader follows the same convention, which is one of the reasons its pages look like the pages of a printed book rather than a web page.</p>
<p>These details are easy to overlook and difficult to fake. They are the accumulated wisdom of five centuries of printers who wanted, above all, to be invisible.</p>
<h3>Justification</h3>
<p>Justified text runs flush to both margins, distributing extra space between words. It produces the clean rectangular text block of most novels. Ragged-right text leaves the right edge uneven, which keeps word spacing constant and can be easier to read on narrow pages. Both are available in the reader's settings.</p>
<ul>
<li>Choose a serif face for long, immersive reading.</li>
<li>Choose a sans-serif face for a cleaner, more modern page.</li>
<li>Choose the high-legibility option if letters tend to swim or swap.</li>
</ul>`,
  },
  {
    href: 'ch4.xhtml',
    title: 'IV. The Rhythm of Turning',
    html: `<h2>IV. The Rhythm of Turning</h2>
<p>Every reader develops a rhythm. Some turn the page the instant their eyes reach the last word; some pause, let the final sentence settle, and only then reach for the corner. Some read the last line of the right-hand page while already lifting it, so that the turn and the reading overlap.</p>
<p>A physical page turn has a shape. When you lift a page by its corner, the corner leads and the rest of the leaf follows, bending along a diagonal. As the page passes the vertical, it begins to fall under its own weight; the curl relaxes, and the page settles onto the stack on the left with a small, soft landing. If you let go too early, the page falls back to where it came from.</p>
<p>That shape is what this reader tries to reproduce. Each page is a flexible sheet rather than a rigid card. Its curvature is computed along the length of the paper, so the leaf never stretches or shrinks as it bends. When you drag a corner, the corner you hold leads the turn; when you click, the page lifts from its outer edge and sweeps across in a single motion. Let go before the middle, and it settles back.</p>
<h3>Turning without touching</h3>
<p>Not every reader can drag a corner, and not every moment calls for it. The arrow keys turn pages forward and back. The space bar moves forward. The slider at the bottom of the screen jumps through the book, and the pages fan past in a quick riffle so that the jump still feels like movement through a physical object.</p>
<p>The goal in every case is the same: to let the reader stay in the text. A page turn should be satisfying enough to notice the first time, and natural enough to forget by the tenth.</p>`,
  },
  {
    href: 'ch5.xhtml',
    title: 'V. A Field Guide to This Reader',
    html: `<h2>V. A Field Guide to This Reader</h2>
<p>This final chapter is practical. It describes what you can do with Bookscape, and how.</p>
<h3>Bringing in your books</h3>
<p>Use the <strong>Import</strong> button in the library, or drop PDF and EPUB files anywhere on the window. Several files can be imported at once. Each book is stored on this device, inside the browser, and never uploaded anywhere. Titles, authors and covers are read from the files where possible, and you can edit them afterwards.</p>
<h3>Reading</h3>
<ol>
<li>Click a right-hand page, or press the right arrow, to turn forward.</li>
<li>Click a left-hand page, or press the left arrow, to turn back.</li>
<li>Drag a page corner to turn it by hand. Release past the middle to complete the turn.</li>
<li>On a phone or tablet, swipe across the page. Pinch with two fingers to zoom.</li>
<li>Drag the empty space around the book to look at it from another angle. Double-click to reset the view.</li>
</ol>
<h3>Making it yours</h3>
<p>The palette icon switches between two visual worlds. <em>Photorealistic</em> sets a cloth-bound hardcover on a warm wooden desk. <em>Stylized</em> floats a softly coloured book in a gradient studio. Both read the same pages; switching never loses your place.</p>
<p>In the settings you can change the typeface, size, spacing and margins of reflowable books; choose between single-page and two-page layouts; select a rendering quality to suit your device; and hide the desk for a cleaner background.</p>
<h3>Keeping your place</h3>
<p>Your position is saved as you read. Bookmarks keep the pages you want to return to. Everything is stored in your browser, which means it is private, but also that clearing your browser data will remove it. Treat this library as a comfortable reading room rather than an archive, and keep your original files somewhere safe.</p>
<p>That is all there is to it. Close this book from the top bar, import one of your own, and enjoy the quiet weight of paper.</p>
<hr/>
<p class="center"><em>The End</em></p>`,
  },
];
