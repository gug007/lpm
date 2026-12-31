import { useRef, type KeyboardEvent } from "react";

// For a box that opens with a button focused: Return answers it only once it was
// pressed there. One still held from the menu that opened the box repeats into
// it, and in WebKit its first press can land there too.
export function useFreshEnter() {
  const pressed = useRef(false);
  return {
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      if (e.repeat) e.preventDefault();
      else pressed.current = true;
    },
    onKeyPress: (e: KeyboardEvent) => {
      if (e.key === "Enter" && !pressed.current) e.preventDefault();
    },
    onKeyUp: (e: KeyboardEvent) => {
      if (e.key === "Enter") pressed.current = false;
    },
  };
}
