import { Moon, Sun } from "lucide-react";

export function ThemeButton({
  theme,
  toggle,
}: {
  theme: "dark" | "light";
  toggle: () => void;
}) {
  const label =
    theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button className="icon" title={label} aria-label={label} onClick={toggle}>
      {theme === "dark" ? <Sun /> : <Moon />}
    </button>
  );
}
