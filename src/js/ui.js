// Utilidades de pantalla compartidas por el juego y el modo creador.

export const $ = (sel, root = document) => root.querySelector(sel);

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapa texto escrito por personas antes de meterlo en HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** Reemplaza la pantalla actual. */
export function render(html) {
  const app = $('#app');
  app.innerHTML = html;
  window.scrollTo(0, 0);
  return app;
}

let toastTimer = 0;
export function toast(msg, ms = 3000) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), ms);
}

export function vibrate(patron) {
  try {
    navigator.vibrate?.(patron);
  } catch {
    /* no todos los teléfonos vibran */
  }
}

/** localStorage con JSON y sin excepciones (modo privado, cuota llena). */
export const storage = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
  del(k) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* nada que borrar */
    }
  },
};

const FOTO_VALIDA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/** Solo deja pasar fotos embebidas; cualquier otra cosa se descarta. */
export function safePhoto(src) {
  return typeof src === 'string' && FOTO_VALIDA.test(src) ? src : '';
}

export function stars(n, total = 3) {
  const k = Math.max(0, Math.min(total, n));
  return '★'.repeat(k) + '☆'.repeat(total - k);
}
