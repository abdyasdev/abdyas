// Theme before first paint: the saved choice, else the OS setting (handled by CSS).
// Same localStorage key as every app on the origin.
const saved = localStorage.getItem("theme");
if (saved) document.documentElement.dataset.theme = saved;

// The theme button, on every page that loads this file.
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("theme")?.addEventListener("click", () => {
    const root = document.documentElement;
    const dark = root.dataset.theme
      ? root.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    localStorage.setItem("theme", root.dataset.theme);
  });
});
