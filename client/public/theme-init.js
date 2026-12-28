/* Apply the saved theme before the page paints, so dark mode does not flash white */
try {
  var t = localStorage.getItem('fj_theme');
  if (t) document.documentElement.dataset.theme = t;
} catch (e) {}
