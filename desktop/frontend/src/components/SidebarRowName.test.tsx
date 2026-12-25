import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SidebarRowName } from "./SidebarRowName";

const shown = (name: string) => renderToStaticMarkup(<SidebarRowName name={name} className={null} />);

describe("SidebarRowName", () => {
  it("cuts an issue's name before the number that tells its worktrees apart", () => {
    const html = shown("#45 Cart badge keeps the old count 2");
    expect(html).toMatch(/truncate">#45 Cart badge keeps the old count<\/span><span class="shrink-0[^"]*"> 2</);
  });

  it("leaves any other name whole", () => {
    for (const name of ["#45 Cart badge", "storefront 2", "#45 2"]) expect(shown(name)).toBe(name);
  });
});
