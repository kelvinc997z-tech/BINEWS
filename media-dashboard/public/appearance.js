const themes = ['light', 'dark', 'mono'];
const controls = document.querySelectorAll('[data-appearance]');
const themeColor = document.querySelector('meta[name="theme-color"]');
const themeColors = {light:'#f2f2f7', dark:'#000000', mono:'#ffffff'};

function applyAppearance(theme) {
  document.documentElement.dataset.theme = theme;
  themeColor.content = themeColors[theme];
  for (const button of controls) {
    button.setAttribute('aria-pressed', String(button.dataset.appearance === theme));
  }
}

try {
  const saved = localStorage.getItem('media-appearance');
  if (themes.includes(saved)) applyAppearance(saved);
} catch {
  // The default theme is available when browser storage is blocked.
}

for (const button of controls) {
  button.addEventListener('click', () => {
    const theme = button.dataset.appearance;
    applyAppearance(theme);
    try { localStorage.setItem('media-appearance', theme); } catch {}
  });
}
