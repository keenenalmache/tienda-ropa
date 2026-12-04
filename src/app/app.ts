import { Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { NavigationEnd, Router, RouterOutlet, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { Negocio } from './services/negocio';
import { Dialogo } from './components/dialogo/dialogo';
import { Pie } from './components/pie/pie';
import { Fondo } from './components/fondo/fondo';
import { Auth } from './services/auth';
import { Anuncio } from './components/anuncio/anuncio';
import { Carrito } from './services/carrito';
type Tema = 'claro' | 'oscuro';

@Component({
  imports: [RouterOutlet, RouterLink, Fondo, Dialogo, Pie, Anuncio],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private negocio = inject(Negocio);
  private titulo = inject(Title);
  nombre = computed(() => this.negocio.datos().nombre);
    private router = inject(Router);
  private url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => (e as NavigationEnd).urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  private auth = inject(Auth);
  perfil = this.auth.perfil;
  esAdmin = this.auth.esAdminSesion;
  carrito = inject(Carrito);
  menuCuenta = signal(false);
  menuMovil = signal(false);


    pistaMenu = signal(false);
  private pistaVeces = 0;

    alternarMenuMovil() {
    this.menuMovil.update((v) => !v);
    this.pistaMenu.set(false);
    try { localStorage.setItem('menu-visto', String(Date.now())); } catch {}
  }
  
  ingresar() {
    this.auth.entrarConGoogle();
  }
  async salirCuenta() {
    this.menuCuenta.set(false);
    await this.auth.salir();
  }
    async cambiarCuenta() {
    this.menuCuenta.set(false);
    await this.auth.cambiarCuenta();
  }
  @HostListener('document:click', ['$event'])
  cerrarMenu(e: Event) {
    if (!(e.target as HTMLElement).closest('.cuenta')) this.menuCuenta.set(false);
  }
  barraVisible = computed(() => !/^\/(admin|login|recuperar|restablecer|producto|carrito)/.test(this.url()));    franjaAdmin = computed(() => this.esAdmin() && !/^\/(admin|login|recuperar|restablecer)/.test(this.url()));
  activa = computed(() => {
    const u = this.url();
    if (u === '/' || u === '') return 'inicio';
    if (u.startsWith('/catalogo')) return u.includes('filtro=favoritos') ? 'favoritos' : 'catalogo';
    return '';
  });
  enlaceWhatsapp = computed(
    () =>
      `https://wa.me/${this.negocio.datos().whatsapp}?text=${encodeURIComponent('Hola, quisiera más información.')}`,
  );
  tema = signal<Tema>(this.temaInicial());

    avisoTema = signal(this.avisoPendiente());

  private avisoPendiente(): boolean {
    try {
      return localStorage.getItem('aviso-tema') !== '1';
    } catch {
      return true;
    }
  }

  cerrarAviso() {
    this.avisoTema.set(false);
    try {
      localStorage.setItem('aviso-tema', '1');
    } catch {}
  }
  constructor() {
    effect(() => this.titulo.setTitle(this.nombre()));
    effect(() => {
      const t = this.tema();
      document.documentElement.setAttribute('data-tema', t);
      try {
        localStorage.setItem('tema', t);
      } catch {}
    });
    if (this.avisoTema()) setTimeout(() => this.cerrarAviso(), 9000);

    // Cierra el menú del celular al cambiar de página
    effect(() => {
      this.url();
      this.menuMovil.set(false);
    });

    // Sugerencia: en celular, señala las 3 rayitas
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 800px)').matches) {
      const DIAS_SIN_PISTA = 3; // días que espera antes de volver a sugerir el menú
      const yaVisto = () => {
        try {
          const t = Number(localStorage.getItem('menu-visto'));
          return t > 0 && Date.now() - t < DIAS_SIN_PISTA * 86_400_000;
        } catch {
          return false;
        }
      };
      const mostrar = () => {
        if (yaVisto() || this.menuMovil() || this.pistaVeces >= 4) return;
        this.pistaVeces++;
        this.pistaMenu.set(true);
        setTimeout(() => this.pistaMenu.set(false), 5000);
      };
      setTimeout(mostrar, 8000);
      const id = setInterval(() => {
        mostrar();
        if (this.pistaVeces >= 4) clearInterval(id);
      }, 45000);
    }
  }

  alternarTema() {
    this.cerrarAviso();
    this.tema.update((t) => (t === 'oscuro' ? 'claro' : 'oscuro'));
  }

  // Primero lo que eligió el usuario; si no, la preferencia de su dispositivo
  private temaInicial(): Tema {
    try {
      const guardado = localStorage.getItem('tema');
      if (guardado === 'claro' || guardado === 'oscuro') return guardado;
    } catch {}
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
  }
}