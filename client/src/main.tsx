import { loadLang, PATH_LANG, startDomTranslator, stripLocale } from "./lib/i18n";
import { warmHome } from "./lib/home-data";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { PATH_ROUTING } from "./routing";
import { initialDark } from "./lib/theme";

if (PATH_ROUTING) {
  // old hash links such as /#/filament move to the real path
  const fromHash = () => {
    if (location.pathname === "/" && ["#faq", "#guides"].includes(location.hash)) {
      window.history.replaceState(null, "", "/" + location.hash.slice(1) + location.search);
      return true;
    }
    const m = window.location.hash.match(/^#(\/[^?#]*)/);
    if (!m) return false;
    window.history.replaceState(null, "", m[1]);
    return true;
  };
  fromHash();
  window.addEventListener("hashchange", () => {
    if (fromHash()) window.dispatchEvent(new PopStateEvent("popstate"));
  });
} else if (!window.location.hash) {
  // a prerendered /de/… page opened on a hash-routed host keeps its language prefix in the hash route
  window.location.hash = PATH_LANG ? `#/${PATH_LANG}/` : "#/";
}
document.documentElement.classList.toggle("dark", initialDark());

// installable app: only on the real site (not previews or local files)
if ("serviceWorker" in navigator && location.protocol === "https:" && /(^|\.)filashift\.com$/.test(location.hostname)) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

// The prerendered page stays on screen while the visitor's language chunk loads (English loads nothing) and, on the
// converter home pages, while the preloaded printer files arrive, so React's first render matches it (no layout shift).
// Failures render anyway (untranslated text falls back to English); printer files slower than 2.5 s show the loading state.
const homePage = PATH_ROUTING ? stripLocale(location.pathname) === "/" : /^#\/((es|de|fr)\/?)?(\?|$)/.test(location.hash);
// A file chosen in the prerendered page before React takes over (or in a picker opened from it) would be lost when
// React replaces the markup, so the static file input hands it to the converter (home.tsx picks it up).
const earlyInput = document.getElementById("file-input") as HTMLInputElement | null;
earlyInput?.addEventListener("change", () => {
  if (!earlyInput.files?.length) return;
  (window as Window & { __earlyFiles?: File[] }).__earlyFiles = Array.from(earlyInput.files);
  window.dispatchEvent(new Event("filashift-early-files"));
});
const capped = (p: Promise<unknown>) => Promise.race([p, new Promise((r) => setTimeout(r, 2500))]);
Promise.allSettled([loadLang(), homePage ? capped(warmHome()) : null]).finally(() => {
  // Render synchronously, not in startTransition: a transition commits after the load event, and clicks on the
  // prerendered markup in that gap are lost (3.2.10, caught by the live header and guide checks).
  createRoot(document.getElementById("root")!).render(<App />);
  startDomTranslator();
});
