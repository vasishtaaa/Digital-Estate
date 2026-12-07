let reset: number | undefined;

export function onRouterTransitionStart(url: string) {
  if (new URL(url, location.href).pathname === location.pathname) return;
  document.documentElement.setAttribute("data-navigating", "");
  window.clearTimeout(reset);
  // A cancelled navigation may leave the current pathname unchanged.
  reset = window.setTimeout(() => {
    document.documentElement.removeAttribute("data-navigating");
  }, 10000);
}
