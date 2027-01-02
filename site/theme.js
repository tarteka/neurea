// Claro u oscuro. Sin elegir nada, manda el sistema. Se carga en <head> para no parpadear.
(() => {
  const KEY = 'neurea-theme';
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');

  // El navegador puede tener el almacenamiento bloqueado: entonces no se recuerda.
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {}
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;

  addEventListener('DOMContentLoaded', () => {
    // El desplegable de idioma funciona sin esto; aquí solo se cierra al salir de él.
    const menu = document.querySelector('.language');
    addEventListener('click', (event) => {
      if (!menu.contains(event.target)) menu.open = false;
    });
    addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !menu.open) return;
      menu.open = false;
      menu.querySelector('summary').focus();
    });

    const button = document.querySelector('.theme');
    button.hidden = false;
    button.addEventListener('click', () => {
      const dark = root.dataset.theme ? root.dataset.theme === 'dark' : system.matches;
      root.dataset.theme = dark ? 'light' : 'dark';
      try {
        localStorage.setItem(KEY, root.dataset.theme);
      } catch {}
    });
  });
})();
