import bootstrap from "../../../../mobile/shared/web/popup/bootstrap.js?raw";
import { framedFindScript } from "./pageFinder";
import { framedErrorsScript, pageOrigin, type PageOrigin } from "./pageOrigin";
import { POPUP_FONT } from "./popupTheme";
import type { PopupPayload } from "./popupTypes";
import { scriptJson } from "./scriptJson";

const PAYLOAD_TOKEN = "__LPM_POPUP_PAYLOAD__";

// Desktop only: a link click opens in the browser instead of replacing the page
// inside the card.
const LINKS = `document.addEventListener("click", function (event) {
  var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
  if (!link || link.getAttribute("href").charAt(0) === "#" || !/^https?:/i.test(link.href)) return;
  event.preventDefault();
  window.lpm.open(link.href);
}, true);`;

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

// The script that runs before a popup page's own and gives it `window.lpm`, the
// same one the phones inject.
function bootstrapScript(payload: PopupPayload): string {
  return bootstrap.replace(PAYLOAD_TOKEN, () => scriptJson(payload));
}

// First in the page's head, or where one would start: the parser opens it for
// what's put there.
function headStart(html: string): number {
  const opening = /<head(\s[^>]*)?>/i.exec(html) ?? /<html(\s[^>]*)?>/i.exec(html) ?? /<!doctype[^>]*>/i.exec(html);
  return opening ? opening.index + opening[0].length : 0;
}

export function injectHead(html: string, snippet: string): string {
  const at = headStart(html);
  return html.slice(0, at) + snippet + html.slice(at);
}

// The popup's page as the card loads it: `<base>` so its own files load from
// beside it, lpm's colors as a default the page's styles override, and the
// bootstrap with the first data.
export function popupDocument(html: string, payload: PopupPayload, baseHref?: string): string {
  return injectHead(html, headSnippet(payload, baseHref));
}

function headSnippet(payload: PopupPayload, baseHref?: string): string {
  const colors = payload.theme.colors;
  return [
    baseHref ? `<base href="${escapeAttr(baseHref)}">` : "",
    `<style>:where(html){background:${colors.bg};color:${colors.text};font:12px ${POPUP_FONT}}` +
      `:where(body){margin:0}</style>`,
    `<script>${bootstrapScript(payload)}${LINKS}</script>`,
  ].join("");
}

interface AppPageOptions {
  base?: string;
  /** What the page is called where its errors are listed. */
  name: string;
  /** Drawn in a frame, whose page brings the script that reports its errors
   *  itself; a webview's is put in by the app. */
  framed: boolean;
}

// A mini app's page, and where its own lines are in the document.
export function appDocument(
  html: string,
  payload: PopupPayload,
  { base, name, framed }: AppPageOptions,
): { doc: string; origin: PageOrigin } {
  const head = (framed ? `<script>${framedFindScript()}</script>` : "") + headSnippet(payload, base);
  const write = (errors: string) => (errors ? `<script>${errors}</script>${head}` : head);
  const at = headStart(html);
  const originOf = (snippet: string) => pageOrigin(html, at, snippet, { name, base });
  // The script is the same length in lines whatever it's told.
  const first = originOf(write(""));
  const origin = framed ? originOf(write(framedErrorsScript(first))) : first;
  return { doc: injectHead(html, write(framed ? framedErrorsScript(origin) : "")), origin };
}
