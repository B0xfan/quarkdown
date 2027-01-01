// The common Quarkdown codes shown in the style codes window: [topic, [[name, what it does, code, tag?, inline?]]].
// Inline codes go into the sentence at the cursor; the rest are inserted as their own block.
// Each code is taken from Quarkdown's own docs; diagrams are left out because the preview turns Mermaid off.
export default [
  ['Start a document', [
    ['Title', 'Sets the book title. Prints nothing by itself; Cover page and Running header show it.', '.docname {My Book}'],
    ['Author', 'Sets the author. Prints nothing by itself; Cover page shows it.', '.docauthor {John Hesch}'],
    ['Cover page', 'Prints the title and author, centered. Put it after Title and Author.', '.center {.text {.docname} size:{huge}}\n\n.center {.docauthor}'],
    ['Language', 'Sets hyphenation and quote style.', '.doclang {English}'],
    ['Book or PDF', 'Split into printed pages.', '.doctype {paged}'],
    ['Slides', 'One slide at a time; a new page break starts a new slide.', '.doctype {slides}'],
    ['Web page or newsletter', 'One long page, no page breaks.', '.doctype {plain}'],
    ['Classic book look', 'The LaTeX look, white paper.', '.theme {paperwhite} layout:{latex}'],
    ['Dark, minimal look', 'Dark pages, simple type.', '.theme {darko} layout:{minimal}'],
    ['Fonts', 'Any Google font for body and headings.', '.font {GoogleFonts:Inter} heading:{GoogleFonts:Poppins} size:{11pt}'],
  ]],
  ['Pages', [
    ['Page size and margins', 'A5, A4, Letter and more.', '.pageformat size:{A5} margin:{2cm}'],
    ['Two columns', 'Newsletter-style columns.', '.pageformat columns:{2}'],
    ['New page', 'Needs a blank line above it.', '<<<'],
    ['Which headings start a page', '2 means chapters and sections each start a new page.', '.autopagebreak maxdepth:{2}'],
    ['Page numbers', 'At the bottom of each page.', '.pagemargin {bottomcenter}\n    .currentpage / .totalpages'],
    ['Running header', 'Book title at the top outside corner.', '.pagemargin {topoutside}\n    .docname'],
    ['Table of contents', 'Built from your headings.', '.tableofcontents maxdepth:{2}'],
  ]],
  ['Text', [
    ['Chapter and section', 'Headings become chapters and sections.', '# Chapter\n\n## Section'],
    ['Bold and italic', '', '**bold** and _italic_', '', true],
    ['Footnote', 'The note goes at the bottom of the page.', 'A fact.[^1]\n\n[^1]: Where it came from.'],
    ['Note callout', 'Also Tip: and Warning:', '> Note: Something to keep in mind.'],
    ['Bigger text', 'Sizes from tiny to huge.', '.text {Big words} size:{large}', '', true],
  ]],
  ['Layout', [
    ['Box', 'A titled box; type can be tip, note or warning.', '.box {Good to know} type:{tip}\n    Text inside the box.'],
    ['Center', 'Centers what is indented under it.', '.center\n    Centered text.'],
    ['Side by side', 'Puts blocks in a row.', '.row alignment:{center} gap:{1cm}\n    First\n\n    Second'],
    ['Text wraps around', 'Picture on the left, text flows beside it.', '.float {start}\n    ![Alt text](photo.jpg)'],
    ['Click to open', 'Hidden until clicked.', '.collapse {Click to read more}\n    Hidden text.', 'Web only'],
  ]],
  ['Pictures and tables', [
    ['Picture with caption', 'The quoted text becomes the caption.', '![Alt text](photo.jpg "Sunset at Guiones.")'],
    ['Picture size', 'Width by height in pixels.', '!(300x200)[Alt text](photo.jpg)'],
    ['Round picture', 'Crops a picture into a circle.', '.clip {circle}\n    ![Alt text](photo.jpg)'],
    ['Table with caption', 'Caption goes on the line right under the table.', '| Beach | Surf |\n|-------|------|\n| Guiones | All levels |\n"Nosara beaches"'],
  ]],
  ['Numbers and links', [
    ['Number figures and tables', 'Adds 1, 2, 3 to captions.', '.numbering\n    - figures: 1\n    - tables: 1'],
    ['Label something', 'Give a picture a name to point to.', '![Map](map.jpg "The area.") {#map}'],
    ['Point to it', 'Writes "Figure 1" for you.', '.ref {map}', '', true],
    ['Formula in a line', '', '$ E = mc^2 $', '', true],
  ]],
  ['Slides', [
    ['Show on click', 'Appears when you advance.', '.fragment\n    - Next point'],
    ['Speaker note', 'Only you see it.', '.speakernote\n    Remember to mention the tide.'],
  ]],
];
