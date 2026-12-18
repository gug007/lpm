import { send } from "./channel";

// The app's own URL schemes (ipc:, tauri:, its media and preview schemes) are
// answered by the app, as the system webview hands them to it; the web is
// fetched as anywhere else.
const WEB = new Set(["http:", "https:", "data:", "blob:"]);

interface Answer {
  id: number;
  status: number;
  headers: [string, string][];
  body: string;
}

const waiting = new Map<number, (answer: Answer) => void>();
let next = 1;

export function answered(answer: Answer): void {
  waiting.get(answer.id)?.(answer);
  waiting.delete(answer.id);
}

async function bodyOf(body: BodyInit | null | undefined): Promise<string | null> {
  if (body === undefined || body === null) return null;
  return Buffer.from(await new Response(body).arrayBuffer()).toString("base64");
}

export function installFetch(base: string): void {
  const web = globalThis.fetch.bind(globalThis);
  const page = new URL(base);
  const origin = `${page.protocol}//${page.host}`;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const asked = typeof input === "string" || input instanceof URL ? String(input) : input.url;
    const url = new URL(asked, base);
    if (WEB.has(url.protocol)) return web(input, init);
    const request = typeof input === "object" && "method" in input ? input : null;
    const headers = new Headers(init?.headers ?? request?.headers);
    const method = init?.method ?? request?.method ?? "GET";
    if (!headers.has("Origin") && (url.protocol !== page.protocol || url.host !== page.host || !/^(GET|HEAD)$/i.test(method))) {
      headers.set("Origin", origin);
    }
    const body = await bodyOf(init?.body ?? (request ? await request.arrayBuffer() : null));
    const id = next++;
    const answer = await new Promise<Answer>((resolve) => {
      waiting.set(id, resolve);
      send({
        fetch: {
          id,
          method,
          url: url.href,
          headers: [...headers.entries()],
          body,
        },
      });
    });
    const status = answer.status >= 200 && answer.status <= 599 ? answer.status : 500;
    const empty = status === 204 || status === 304;
    return new Response(empty ? null : Buffer.from(answer.body, "base64"), {
      status,
      headers: answer.headers,
    });
  };
}
