import { Component, ElementRef, OnDestroy, afterNextRender, output, viewChild } from '@angular/core';

declare global {
  interface Window {
    turnstile?: any;
  }
}

// Clave PÚBLICA de Turnstile (la secreta va solo en Supabase)
export const TURNSTILE_SITE_KEY = '0x4AAAAAAGaeG-WLzkVM3lTs';

let cargando: Promise<void> | null = null;
function cargarScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!cargando) {
    cargando = new Promise<void>((ok, fallo) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = () => ok();
      s.onerror = () => {
        cargando = null;
        fallo();
      };
      document.head.appendChild(s);
    });
  }
  return cargando;
}

@Component({
  selector: 'app-turnstile',
  template: '<div #caja></div>',
  styles: [':host { display: block; min-height: 65px; }'],
})
export class Turnstile implements OnDestroy {
  /** Emite el token cuando el usuario pasa la prueba; '' si expira o falla */
  token = output<string>();
  private caja = viewChild.required<ElementRef<HTMLDivElement>>('caja');
  private id: string | null = null;

  constructor() {
    afterNextRender(async () => {
      try {
        await cargarScript();
      } catch {
        return;
      }
      this.id = window.turnstile.render(this.caja().nativeElement, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (t: string) => this.token.emit(t),
        'expired-callback': () => this.token.emit(''),
        'error-callback': () => this.token.emit(''),
        theme: 'auto',
        language: 'es',
      });
    });
  }

  /** Cada token sirve una sola vez: llámalo después de cada intento */
  reiniciar() {
    this.token.emit('');
    if (this.id !== null && window.turnstile) window.turnstile.reset(this.id);
  }

  ngOnDestroy() {
    if (this.id !== null && window.turnstile) window.turnstile.remove(this.id);
  }
}