import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BoardCardTitleText } from "./BoardCardTitleText";

const cutInTheMiddle = (text: string) =>
  renderToStaticMarkup(<BoardCardTitleText text={text} keepEnd />).includes("shrink-0");

describe("a long project name on a card", () => {
  it("keeps the end that tells one copy from another", () => {
    expect(cutInTheMiddle("customer-dashboard-billing-flow")).toBe(true);
    expect(cutInTheMiddle("Customer dashboard ACME-1234")).toBe(true);
  });

  it("keeps the start of one named in words, as a copy made for a task is", () => {
    expect(cutInTheMiddle("Rate-limit the sign-up form")).toBe(false);
  });
});
