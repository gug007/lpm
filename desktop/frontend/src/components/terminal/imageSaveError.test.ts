import { expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ error: vi.fn(), log: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: { error: h.error } }));
vi.mock("../../diagnostics", () => ({ logDiagnostic: h.log }));

import { showImageSaveError } from "./imageSaveError";

it("says the image wasn't pasted, and why, and keeps it in the log", () => {
  showImageSaveError("No space left on device (os error 28)");
  expect(h.error).toHaveBeenCalledWith(
    "Couldn't paste the image",
    expect.objectContaining({ description: "No space left on device (os error 28)" }),
  );
  expect(h.log).toHaveBeenCalledTimes(1);
});
