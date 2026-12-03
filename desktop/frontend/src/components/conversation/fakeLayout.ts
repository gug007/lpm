// happy-dom lays nothing out, and the conversation draws only the rows near the
// screen: every element gets a screen `viewport` tall, each row is `row` tall and
// scrolls as far as the rows it holds are sized, until the returned function puts
// them back.
export function fakeLayout({ viewport, row }: { viewport: number; row: number }): () => void {
  const proto = HTMLElement.prototype;
  const was = ["clientHeight", "offsetHeight", "scrollHeight"].map(
    (name) => [name, Object.getOwnPropertyDescriptor(proto, name) ?? Object.getOwnPropertyDescriptor(Element.prototype, name)!] as const,
  );
  Object.defineProperty(proto, "clientHeight", { configurable: true, get: () => viewport });
  Object.defineProperty(proto, "scrollHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return Math.max(viewport, parseFloat(this.querySelector<HTMLElement>("[data-rows]")?.style.height ?? "") || 0);
    },
  });
  Object.defineProperty(proto, "offsetHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.dataset.row === undefined ? 0 : row;
    },
  });
  return () => was.forEach(([name, descriptor]) => Object.defineProperty(proto, name, descriptor));
}
