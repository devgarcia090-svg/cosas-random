/** En el móvil, tras tocar un día, baja hasta su detalle (en escritorio ya está al lado). */
export function verEnMovil(el: HTMLElement | null) {
  if (!el || window.matchMedia('(min-width: 1024px)').matches) return;
  const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => el.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' }));
}
