import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Productos, categoriasDe } from '../../services/productos';
import { Favoritos } from '../../services/favoritos';
import { Producto } from '../../models/producto';
import { Resenas } from '../../services/resenas';
import { Generos } from '../../services/generos';
import { Carrito } from '../../services/carrito';
import { colorCss } from '../../utils/colores';

const ORDEN_TALLAS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '2XL', '3XL'];
const norm = (s: string) => s.trim().toLowerCase();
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
    tallaUrl = signal('');
  colorUrl = signal('');
  minUrl = signal('');
  maxUrl = signal('');
  ordenUrl = signal('');
  ofertasUrl = signal(false);
  nuevosUrl = signal(false);
  stockUrl = signal(false);
  panelAbierto = signal(false);
  colorCss = colorCss;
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
    { valor: 'favoritos', etiqueta: 'Favoritos' },
    ]);

  categoriaActiva = computed(() =>
    this.categorias().some((c) => c.valor === this.filtroUrl()) ? this.filtroUrl() : 'todas',
  );
  paraActivo = computed(() =>
    this.paraOpciones().some((o) => o.valor === this.paraUrl()) ? this.paraUrl() : 'todos',
  );
  
    /** Foto de cada categoría: la de un producto destacado, o la del primero con foto */
  fotosCat = computed(() => {
    const mapa: Record<string, string> = {};
    const lista = [...this.todos()].sort((a, b) => Number(b.destacado) - Number(a.destacado));
    for (const p of lista) if (p.categoria && p.imagen && !mapa[p.categoria]) mapa[p.categoria] = p.imagen;
    return mapa;
  });

  /** Cuántos productos tiene cada categoría (respeta "Para") */
  conteos = computed(() => {
    const para = this.paraActivo();
    const base = this.todos().filter((p) => {
      if (para === 'unisex' && p.genero !== 'unisex') return false;
      if ((para === 'hombre' || para === 'mujer') && p.genero !== para && p.genero !== 'unisex') return false;
      return true;
    });
    const mapa: Record<string, number> = {
      todas: base.length,
      ofertas: base.filter((p) => p.precioOferta !== null).length,
      favoritos: base.filter((p) => this.favs.esFavorito(p.id)).length,
    };
    for (const p of base) if (p.categoria) mapa[p.categoria] = (mapa[p.categoria] ?? 0) + 1;
    return mapa;
  });

   tallasDisp = computed(() => {
    const set = new Set<string>();
    for (const p of this.todos()) for (const v of p.variantes) if (v.talla) set.add(v.talla);
    return [...set].sort((a, b) => {
      const ia = ORDEN_TALLAS.indexOf(a.toUpperCase());
      const ib = ORDEN_TALLAS.indexOf(b.toUpperCase());
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.localeCompare(b, 'es', { numeric: true });
    });
  });

  coloresDisp = computed(() => {
    const mapa = new Map<string, string>();
    for (const p of this.todos()) for (const v of p.variantes) if (v.color && !mapa.has(norm(v.color))) mapa.set(norm(v.color), v.color);
    return [...mapa.values()].sort((a, b) => a.localeCompare(b, 'es'));
  });

  rango = computed<[number, number]>(() => {
    const ps = this.todos().map((p) => p.precioOferta ?? p.precio);
    return ps.length ? [Math.floor(Math.min(...ps)), Math.ceil(Math.max(...ps))] : [0, 0];
  });

  private numero(v: string): number | null {
    if (v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  filtrosActivos = computed(() => {
    const f: { clave: string; texto: string }[] = [];
    const para = this.paraOpciones().find((o) => o.valor === this.paraActivo());
    if (this.paraActivo() !== 'todos' && para) f.push({ clave: 'para', texto: para.etiqueta });
    if (this.tallaUrl()) f.push({ clave: 'talla', texto: `Talla ${this.tallaUrl()}` });
    if (this.colorUrl()) f.push({ clave: 'color', texto: this.colorUrl() });
    const desde = this.numero(this.minUrl());
    const hasta = this.numero(this.maxUrl());
    if (desde !== null || hasta !== null) {
      f.push({ clave: 'precio', texto: `$${desde ?? this.rango()[0]} – $${hasta ?? this.rango()[1]}` });
    }
    if (this.ofertasUrl()) f.push({ clave: 'ofertas', texto: 'Solo ofertas' });
    if (this.nuevosUrl()) f.push({ clave: 'nuevos', texto: 'Solo nuevos' });
    if (this.stockUrl()) f.push({ clave: 'stock', texto: 'Con stock' });
    return f;
  });

  productos = computed(() => {
    const cat = this.categoriaActiva();
    const para = this.paraActivo();
    const texto = this.busqueda().toLowerCase().trim();
    const talla = this.tallaUrl();
    const color = norm(this.colorUrl());
    const desde = this.numero(this.minUrl());
    const hasta = this.numero(this.maxUrl());
    const orden = this.ordenUrl();

    const lista = this.todos().filter((p) => {
      if (cat === 'ofertas' && p.precioOferta === null) return false;
      if (cat === 'favoritos' && !this.favs.esFavorito(p.id)) return false;
      if (cat !== 'todas' && cat !== 'ofertas' && cat !== 'favoritos' && p.categoria !== cat) return false;
      // Hombre y Mujer incluyen también lo unisex
      if (para === 'unisex' && p.genero !== 'unisex') return false;
      if ((para === 'hombre' || para === 'mujer') && p.genero !== para && p.genero !== 'unisex') return false;

      if (talla || color) {
        const hay = p.variantes.some(
          (v) => v.stock > 0 && (!talla || v.talla === talla) && (!color || norm(v.color) === color),
        );
        if (!hay) return false;
      }
      const precio = p.precioOferta ?? p.precio;
      if (desde !== null && precio < desde) return false;
      if (hasta !== null && precio > hasta) return false;
      if (this.ofertasUrl() && p.precioOferta === null) return false;
      if (this.nuevosUrl() && !p.nuevo) return false;
      if (this.stockUrl() && !p.variantes.some((v) => v.stock > 0)) return false;

      return p.nombre.toLowerCase().includes(texto);
    });

    const precioDe = (p: Producto) => p.precioOferta ?? p.precio;
    const nota = (p: Producto) => this.res.resumen(p.id)?.promedio ?? 0;
    const votos = (p: Producto) => this.res.resumen(p.id)?.total ?? 0;
    return lista.sort((a, b) => {
      if (orden === 'precio-asc') return precioDe(a) - precioDe(b);
      if (orden === 'precio-desc') return precioDe(b) - precioDe(a);
      if (orden === 'valorados') return nota(b) - nota(a) || votos(b) - votos(a) || b.orden - a.orden;
      return b.orden - a.orden;
    });
  });
    constructor() {
    this.servicio.obtenerTodos().then((lista) => {
      this.todos.set(lista);
      this.cargando.set(false);
    });
    this.ruta.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.filtroUrl.set(params.get('filtro') ?? 'todas');
      this.paraUrl.set(params.get('para') ?? 'todos');
      this.tallaUrl.set(params.get('talla') ?? '');
      this.colorUrl.set(params.get('color') ?? '');
      this.minUrl.set(params.get('min') ?? '');
      this.maxUrl.set(params.get('max') ?? '');
      this.ordenUrl.set(params.get('orden') ?? '');
      this.ofertasUrl.set(params.get('ofertas') === '1');
      this.nuevosUrl.set(params.get('nuevos') === '1');
      this.stockUrl.set(params.get('stock') === '1');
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
    poner(clave: string, valor: string | null) {
    this.router.navigate([], {
      relativeTo: this.ruta,
      queryParamsHandling: 'merge',
      queryParams: { [clave]: valor || null },
      replaceUrl: true,
    });
  }

  alternar(clave: 'talla' | 'color', valor: string) {
    const actual = clave === 'talla' ? this.tallaUrl() : this.colorUrl();
    this.poner(clave, actual === valor ? null : valor);
  }

  alternarMarca(clave: 'ofertas' | 'nuevos' | 'stock', actual: boolean) {
    this.poner(clave, actual ? null : '1');
  }

  quitarFiltro(clave: string) {
    if (clave === 'precio') {
      this.router.navigate([], {
        relativeTo: this.ruta,
        queryParamsHandling: 'merge',
        queryParams: { min: null, max: null },
        replaceUrl: true,
      });
    } else {
      this.poner(clave, null);
    }
  }

  limpiarTodo() {
    this.router.navigate([], {
      relativeTo: this.ruta,
      queryParamsHandling: 'merge',
      queryParams: { para: null, talla: null, color: null, min: null, max: null, ofertas: null, nuevos: null, stock: null },
      replaceUrl: true,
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
   @HostListener('document:keydown.escape')
  cerrarElegir() {
    this.elegir.set(null);
    this.panelAbierto.set(false);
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