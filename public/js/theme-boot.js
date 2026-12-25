// Runs in <head> before the page paints: the theme saved on this computer (theme.js writes it), or
// with none saved Chalk's light mode, the default. Without this every page started in the stylesheet's
// colours and then switched, a flash. A plain script, not a module, so it runs straight away.
(function () {
  var root = document.documentElement, saved = null;
  try {
    saved = JSON.parse(localStorage.getItem("ow.theme.css") || "null");
  } catch (e) {
    saved = null;
  }
  // Looks marked "system" were kept by versions that followed the system's light or dark setting
  // before a theme was picked; the default is Chalk now, so they no longer count.
  if (saved && (!(saved.base === "light" || saved.base === "dark") || saved.system)) saved = null;
  root.setAttribute("data-theme", saved ? saved.base : "light");
  if (saved && saved.vars) {
    for (var name in saved.vars) {
      if (/^--[a-z0-9-]+$/.test(name) && typeof saved.vars[name] === "string") root.style.setProperty(name, saved.vars[name]);
    }
  }
})();
