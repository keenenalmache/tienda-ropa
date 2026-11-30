import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Productos, categoriasDe } from '../../services/productos';
import { Favoritos } from '../../services/favoritos';
import { Producto } from '../../models/producto';
import { Resenas } from '../../services/resenas';
import { Generos } from '../../services/generos';
import { Carrito } from '../../services/carrito';

@Component({
  selector: 'app-catalogo',
  imports: [RouterLink],
  templateUrl: './catalogo.html',
  styleUrl: './catalogo.css',
})
export class Catalogo {
  private servicio = inject(Productos);
  private ruta = inject(ActivatedRoute);
  private router = inject(Router);
  favs = inject(Favoritos);
  res = inject(Resenas);
    carrito = inject(Carrito);
  aviso = signal<{ texto: string; tono: 'ok' | 'error' } | null>(null);
  private temporizador?: ReturnType<typeof setTimeout>;

  elegir = signal<Producto | null>(null);
  qTalla = signal<string | null>(null);
  qColor = signal<string | null>(null);
  errorElegir = signal('');
  private gen = inject(Generos);

  private todos = signal<Producto[]>([]);
  cargando = signal(true);
  busqueda = signal('');
  private filtroUrl = signal('todas');
  private paraUrl = signal('todos');

    paraOpciones = computed(() => [
    { valor: 'todos', etiqueta: 'Todos' },
    ...this.gen.lista().map((g) => ({ valor: g.valor, etiqueta: g.etiqueta })),
  ]);

  // Categorías reales (solo las que tienen productos) + Ofertas y Favoritos
  categorias = computed(() => [
    { valor: 'todas', etiqueta: 'Todas' },
    ...categoriasDe(this.todos()).map((c) => ({ valor: c.slug, etiqueta: c.nombre })),
    { valor: 'ofertas', etiqueta: 'Ofertas' },
    { valor: 'favoritos', etiqueta: 'Favoritos ♥' },
  ]);

  categoriaActiva = computed(() =>
    this.categorias().some((c) => c.valor === this.filtroUrl()) ? this.filtroUrl() : 'todas',
  );
  paraActivo = computed(() =>
    this.paraOpciones().some((o) => o.valor === this.paraUrl()) ? this.paraUrl() : 'todos',
  );

  productos = computed(() => {
    const cat = this.categoriaActiva();
    const para = this.paraActivo();
    const texto = this.busqueda().toLowerCase().trim();

    return this.todos()
      .filter((p) => {
        if (cat === 'ofertas' && p.precioOferta === null) return false;
        if (cat === 'favoritos' && !this.favs.esFavorito(p.id)) return false;
        if (cat !== 'todas' && cat !== 'ofertas' && cat !== 'favoritos' && p.categoria !== cat) return false;
        // Hombre y Mujer incluyen también lo unisex
        if (para === 'unisex' && p.genero !== 'unisex') return false;
        if ((para === 'hombre' || para === 'mujer') && p.genero !== para && p.genero !== 'unisex') return false;
        return p.nombre.toLowerCase().includes(texto);
      })
      .sort((a, b) => b.orden - a.orden);
  });

  constructor() {
    this.ruta.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
          this.servicio.obtenerTodos().then((lista) => {
      this.todos.set(lista);
      this.cargando.set(false);
    });
      this.filtroUrl.set(params.get('filtro') ?? 'todas');
      this.paraUrl.set(params.get('para') ?? 'todos');
    });
    this.gen.cargar();
  }

  elegirCategoria(valor: string) {
    this.router.navigate([], {
      relativeTo: this.ruta,
      queryParamsHandling: 'merge',
      queryParams: { filtro: valor === 'todas' ? null : valor },
    });
  }

  elegirPara(valor: string) {
    this.router.navigate([], {
      relativeTo: this.ruta,
      queryParamsHandling: 'merge',
      queryParams: { para: valor === 'todos' ? null : valor },
    });
  }

    tallasDe = computed(() => [...new Set((this.elegir()?.variantes ?? []).map((v) => v.talla))]);
  coloresDe = computed(() => [...new Set((this.elegir()?.variantes ?? []).map((v) => v.color))]);

  private stockV(p: Producto | null, talla: string | null, color: string | null): number {
    return (p?.variantes ?? [])
      .filter((v) => (talla === null || v.talla === talla) && (color === null || v.color === color))
      .reduce((s, v) => s + v.stock, 0);
  }
  tallaAgotada(t: string) {
    return this.stockV(this.elegir(), t, this.qColor()) === 0;
  }
  colorAgotado(c: string) {
    return this.stockV(this.elegir(), this.qTalla(), c) === 0;
  }
  elegirTalla(t: string) {
    this.errorElegir.set('');
    this.qTalla.update((a) => (a === t ? null : t));
  }
  elegirColor(c: string) {
    this.errorElegir.set('');
    this.qColor.update((a) => (a === c ? null : c));
  }

  private mostrarAviso(texto: string, tono: 'ok' | 'error') {
    this.aviso.set({ texto, tono });
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.aviso.set(null), 3500);
  }

  agregarRapido(p: Producto) {
    if (!p.variantes.length) {
      this.mostrarAviso('Este producto se consulta por WhatsApp.', 'error');
      return;
    }
    const disponibles = p.variantes.filter((v) => v.stock > 0);
    if (!disponibles.length) {
      this.mostrarAviso('Sin stock por ahora.', 'error');
      return;
    }
    if (disponibles.length === 1) {
      this.agregar(p, disponibles[0].talla, disponibles[0].color);
      return;
    }
    this.qTalla.set(null);
    this.qColor.set(null);
    this.errorElegir.set('');
    this.elegir.set(p);
  }

  confirmar() {
    const p = this.elegir();
    const t = this.qTalla();
    const c = this.qColor();
    if (!p) return;
    if (t === null || c === null) {
      this.errorElegir.set('Elige talla y color.');
      return;
    }
    if (this.stockV(p, t, c) === 0) {
      this.errorElegir.set('Sin stock en esta combinación.');
      return;
    }
    this.agregar(p, t, c);
  }

  @HostListener('document:keydown.escape')
  cerrarElegir() {
    this.elegir.set(null);
  }

  private agregar(p: Producto, talla: string, color: string) {
    const r = this.carrito.agregar({
      productoId: p.id,
      nombre: p.nombre,
      talla,
      color,
      precio: p.precioOferta ?? p.precio,
      foto: p.imagen,
      stock: this.stockV(p, talla, color),
    });
    this.elegir.set(null);
    this.mostrarAviso(
      r === 'ok' ? 'Agregado al carrito ✓' : r === 'tope' ? 'Ya tienes el máximo disponible.' : 'El carrito está lleno.',
      r === 'ok' ? 'ok' : 'error',
    );
  }

  buscar(evento: Event) {
    this.busqueda.set((evento.target as HTMLInputElement).value);
  }
}