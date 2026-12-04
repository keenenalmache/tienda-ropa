import { Component, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';
import { Turnstile } from '../../components/turnstile/turnstile';
const CLAVE = 'login-bloqueo';
const INTENTOS = 5; // fallos antes de bloquear
const ESPERAS_MIN = [1, 5, 15, 60]; // minutos de bloqueo: 1.º, 2.º, 3.º y siguientes

interface Estado {
  fallos: number; // fallos desde el último bloqueo
  nivel: number; // cuántos bloqueos lleva
  hasta: number; // marca de tiempo (ms) hasta cuando está bloqueado
}

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, Turnstile],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login implements OnDestroy {
  private fb = inject(FormBuilder);
  private auth = inject(Auth);
  private router = inject(Router);

  error = signal('');
  enviando = signal(false);
  captcha = signal('');
  private widget = viewChild(Turnstile);


  private estado: Estado = this.leer();
  restante = signal(0); // segundos que faltan para poder reintentar
  bloqueado = computed(() => this.restante() > 0);
  intentosRestantes = signal(INTENTOS - this.estado.fallos);
  private reloj: ReturnType<typeof setInterval> | null = null;

  form = this.fb.nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    clave: ['', Validators.required],
  });

  constructor() {
    this.actualizarReloj();
  }

  ngOnDestroy() {
    if (this.reloj) clearInterval(this.reloj);
  }

  async entrar() {
    if (this.bloqueado()) return;
        if (!this.captcha()) {
      this.error.set('Confirma que no eres un robot.');
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.error.set('');
    const { correo, clave } = this.form.getRawValue();
    const mensaje = await this.auth.entrar(correo, clave, this.captcha());
    this.widget()?.reiniciar();
    if (mensaje) {
      this.enviando.set(false);
      this.registrarFallo();
      if (!this.bloqueado()) this.error.set('Correo o contraseña incorrectos.');
      return;
    }
    if (!(await this.auth.esAdmin())) {
      await this.auth.salir();
      this.enviando.set(false);
      this.registrarFallo();
      if (!this.bloqueado()) this.error.set('Esta cuenta no tiene permisos de administrador.');
      return;
    }
    this.enviando.set(false);
    this.guardar({ fallos: 0, nivel: 0, hasta: 0 });
    this.router.navigate(['/admin']);
  }

  /** "4:59" o "1 h 00 min" para mostrar en pantalla */
  tiempo(): string {
    const s = this.restante();
    if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} min`;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  private registrarFallo() {
    this.estado.fallos++;
    if (this.estado.fallos >= INTENTOS) {
      const min = ESPERAS_MIN[Math.min(this.estado.nivel, ESPERAS_MIN.length - 1)];
      this.estado = { fallos: 0, nivel: this.estado.nivel + 1, hasta: Date.now() + min * 60_000 };
    }
    this.guardar(this.estado);
    this.intentosRestantes.set(INTENTOS - this.estado.fallos);
    this.actualizarReloj();
  }

  private actualizarReloj() {
    const calcular = () => {
      const s = Math.max(0, Math.ceil((this.estado.hasta - Date.now()) / 1000));
      this.restante.set(s);
      if (s === 0 && this.reloj) {
        clearInterval(this.reloj);
        this.reloj = null;
        this.error.set('');
      }
    };
    calcular();
    if (this.restante() > 0 && !this.reloj) this.reloj = setInterval(calcular, 1000);
  }

  private leer(): Estado {
    try {
      const e = JSON.parse(localStorage.getItem(CLAVE) ?? '');
      if (typeof e?.fallos === 'number' && typeof e?.nivel === 'number' && typeof e?.hasta === 'number') return e;
    } catch {}
    return { fallos: 0, nivel: 0, hasta: 0 };
  }

  private guardar(e: Estado) {
    this.estado = e;
    try {
      localStorage.setItem(CLAVE, JSON.stringify(e));
    } catch {}
  }
}