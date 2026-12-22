import { useEffect, useRef } from "react";

/** Keep keyboard and screen-reader navigation inside an open small-screen drawer. */
export function useDrawer<T extends HTMLElement>(
  active: boolean,
  breakpoint: string,
  label: string,
) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const region = ref.current;
    if (!active || !region) return;
    const media = matchMedia(breakpoint);
    let release: (() => void) | undefined;
    function synchronize() {
      release?.();
      release = undefined;
      if (!region || !media.matches) return;
      const before = document.activeElement as HTMLElement | null;
      const siblings: HTMLElement[] = [];
      for (
        let node: HTMLElement | null = region;
        node?.parentElement && node !== document.body;
        node = node.parentElement
      ) {
        for (const sibling of node.parentElement.children) {
          if (
            sibling !== node &&
            sibling instanceof HTMLElement &&
            !sibling.inert &&
            !sibling.classList.contains("scrim") &&
            sibling.tagName !== "DIALOG"
          ) {
            sibling.inert = true;
            siblings.push(sibling);
          }
        }
      }
      region.setAttribute("role", "dialog");
      region.setAttribute("aria-modal", "true");
      region.setAttribute("aria-label", label);
      const controls = () =>
        Array.from(
          region.querySelectorAll<HTMLElement>(
            "button:not(:disabled), input, textarea, select, a[href]",
          ),
        ).filter((el) => el.getClientRects().length);
      controls()[0]?.focus({ preventScroll: true });
      const trap = (e: KeyboardEvent) => {
        if (e.key !== "Tab") return;
        const items = controls(),
          first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      };
      region.addEventListener("keydown", trap);
      release = () => {
        region.removeEventListener("keydown", trap);
        for (const sibling of siblings) sibling.inert = false;
        region.removeAttribute("role");
        region.removeAttribute("aria-modal");
        region.removeAttribute("aria-label");
        if (before?.isConnected) before.focus({ preventScroll: true });
      };
    }
    synchronize();
    media.addEventListener("change", synchronize);
    return () => {
      media.removeEventListener("change", synchronize);
      release?.();
    };
  }, [active, breakpoint, label]);
  return ref;
}
