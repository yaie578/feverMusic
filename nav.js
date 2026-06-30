// =========================================================
// Musical Fever — Sidebar navigation
// =========================================================

document.addEventListener('DOMContentLoaded', () => {
  const items = document.querySelectorAll('.nav-item[data-page]');

  items.forEach(item => {
    item.addEventListener('click', () => {
      const page = item.dataset.page;
      if (page) window.location.href = `${page}.html`;
    });
  });

  // Mark current page active
  const current = window.location.pathname.split('/').pop().replace('.html', '') || 'pedidos';
  document.querySelectorAll(`.nav-item[data-page="${current}"]`).forEach(el => {
    el.classList.add('active');
  });

  // ── Ocultar la barra inferior mientras el teclado está abierto ──
  // En WebViews (Capacitor/Android) los elementos position:fixed no se
  // reposicionan de forma confiable cuando aparece el teclado virtual,
  // por lo que la barra queda flotando sobre el teclado. La solución más
  // estable es ocultarla en base al foco real de los campos de texto.
  const FIELD_SELECTOR = 'input, textarea, select';
  const isMobileViewport = () => window.matchMedia('(max-width: 768px)').matches;

  document.addEventListener('focusin', e => {
    if (isMobileViewport() && e.target.matches(FIELD_SELECTOR)) {
      document.body.classList.add('keyboard-open');
    }
  });

  document.addEventListener('focusout', e => {
    if (e.target.matches(FIELD_SELECTOR)) {
      document.body.classList.remove('keyboard-open');
    }
  });

  // ── Cerrar el teclado al presionar Enter en un buscador ──
  // Quitar el foco del input (blur) hace que el teclado virtual se
  // oculte en Android/Capacitor. Aplica a inputs de texto/búsqueda
  // en cualquier página (Stock, Notas de Pedido, Historial, etc.).
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const el = e.target;
    if (el.matches('input[type="text"], input[type="search"], input:not([type])')) {
      e.preventDefault();
      el.blur();
    }
  });
});