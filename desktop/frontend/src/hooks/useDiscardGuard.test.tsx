// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { useDiscardGuard } from "./useDiscardGuard";

it("tells the form when it stays open after all", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const on = { onClose: vi.fn(), onStay: vi.fn(), onSave: vi.fn() };
  let ask = () => {};
  const Form = () => {
    const { requestClose, dialog } = useDiscardGuard({
      open: true,
      name: null,
      noun: "automation",
      isDirty: () => true,
      blocked: () => null,
      ...on,
    });
    ask = requestClose;
    return dialog;
  };
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<Form />));
  act(() => ask());
  act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Cancel")!.click());
  expect(on.onStay).toHaveBeenCalledOnce();
  expect(on.onClose).not.toHaveBeenCalled();
  act(() => root.unmount());
});
