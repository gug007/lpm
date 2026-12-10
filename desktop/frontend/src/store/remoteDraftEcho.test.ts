import { describe, expect, it } from "vitest";
import { RemoteDraftEcho } from "./remoteDraftEcho";

describe("RemoteDraftEcho", () => {
  it("holds back the echo of the phone's draft", () => {
    const echo = new RemoteDraftEcho();
    echo.applied("from the phone");
    expect(echo.sends("from the phone")).toBe(false);
    expect(echo.sends("from the phone")).toBe(false);
    expect(echo.sends("from the phone, edited")).toBe(true);
  });

  it("sends an emptied draft after the phone emptied its own", () => {
    const echo = new RemoteDraftEcho();
    echo.applied("");
    expect(echo.sends("")).toBe(false);
    expect(echo.sends("typed on the desktop")).toBe(true);
    expect(echo.sends("")).toBe(true);
  });

  it("sends a draft typed back to what the phone sent once it moved on", () => {
    const echo = new RemoteDraftEcho();
    echo.applied("abc");
    expect(echo.sends("abcd")).toBe(true);
    expect(echo.sends("abc")).toBe(true);
  });
});
