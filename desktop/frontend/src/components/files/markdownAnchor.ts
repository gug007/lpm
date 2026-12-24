// rehype-sanitize puts this before the ids a document sets itself.
const OWN_ID = "user-content-";

// The id GitHub gives a heading, which a contents list links to.
export function headingSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replace(/ /g, "-");
}

// What an id points at in a rendered document: a heading by its GitHub id, the
// second one of a name under `-1`, or an element that carries the id itself,
// such as a footnote.
export function findAnchor(page: HTMLElement, id: string): Element | null {
  const seen = new Map<string, number>();
  for (const heading of page.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
    const slug = headingSlug(heading.textContent ?? "");
    const before = seen.get(slug) ?? 0;
    seen.set(slug, before + 1);
    if ((before ? `${slug}-${before}` : slug) === id.toLowerCase()) return heading;
  }
  const own = [id, OWN_ID + id];
  return (
    [...page.querySelectorAll("[id], [name]")].find(
      (e) => own.includes(e.id) || own.includes(e.getAttribute("name") ?? ""),
    ) ?? null
  );
}

let opening: { file: string; href: string } | null = null;

// A link to a heading in another file: the page scrolls there once it opens.
export function rememberAnchor(file: string, href: string): void {
  opening = href.includes("#") ? { file, href } : null;
}

export function followRememberedAnchor(page: HTMLElement, file: string): void {
  if (opening?.file !== file) return;
  const { href } = opening;
  opening = null;
  findAnchor(page, decode(href.slice(href.indexOf("#") + 1)))?.scrollIntoView({ block: "start" });
}

// Follows a link within the page; `#` and `#top` lead back to its start.
export function scrollToAnchor(page: HTMLElement, href: string): void {
  const id = decode(href.slice(href.indexOf("#") + 1));
  if (!id || id === "top") page.scrollTo({ top: 0, behavior: "smooth" });
  else findAnchor(page, id)?.scrollIntoView({ block: "start", behavior: "smooth" });
}

function decode(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}
