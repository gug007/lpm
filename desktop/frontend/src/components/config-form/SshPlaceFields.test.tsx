// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { SshPlace } from "../../sshPlace";
import { SshPlaceFields } from "./SshPlaceFields";

const SAVED = "name: web\nssh:\n  host: staging\n  user: deploy\n  port: 2222\n  dir: /srv/web\n";
const RUNNING = "Terminals and services already running stay where they are until you restart them.";
let place: SshPlace;

function Form({ saved }: { saved: string }) {
  const [value, setValue] = useState<SshPlace>({ server: "deploy@staging", port: "2222", key: "", dir: "/srv/web" });
  place = value;
  return <SshPlaceFields place={value} saved={saved} onChange={setValue} />;
}

let root: Root;
let container: HTMLElement;
const render = (saved = SAVED) => act(() => root.render(<Form saved={saved} />));
beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  render();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const input = (label: string) =>
  [...container.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.querySelector("input")!;
const type = (label: string, text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(label), text);
    input(label).dispatchEvent(new Event("input", { bubbles: true }));
  });
const leave = (label: string) =>
  act(() => {
    input(label).dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });

it("moves a pasted command's port and key to their fields on leaving it", () => {
  type("Server", "ssh -p 2200 -i ~/.ssh/ci ci@build");
  expect(input("Server").value).toBe("ssh -p 2200 -i ~/.ssh/ci ci@build");
  leave("Server");
  expect(place).toEqual({ server: "ci@build", port: "2200", key: "~/.ssh/ci", dir: "/srv/web" });
});

it("says what is already running stays, also once saved", () => {
  expect(container.textContent).not.toContain(RUNNING);
  type("Folder", "/srv/api");
  expect(container.textContent).toContain(RUNNING);
  render(SAVED.replace("/srv/web", "/srv/api"));
  expect(container.textContent).toContain(RUNNING);
  type("Folder", "/srv/web");
  expect(container.textContent).not.toContain(RUNNING);
});

it("says a server isn't saved until it is whole", () => {
  type("Server", "staging");
  expect(container.textContent).toContain("Not saved until it has a user, like deploy@staging.");
  expect(container.textContent).not.toContain(RUNNING);
});
