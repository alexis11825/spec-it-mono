/* === Plantilla 03 - Creativa - Estilo Odoo === */
/* Flujo: Catálogo → Carrito → Envío → Pago → Confirmación */

class App {
  constructor() {
    this.productos = [
      { id: 1, nombre: 'Monitor LED 24"', precio: 8500, stock: 12, categoria: 'Monitores', emoji: '🖥️', gradiente: 'linear-gradient(135deg,#e8d5e0,#d5c0cc)' },
      { id: 2, nombre: 'Teclado mecánico', precio: 3200, stock: 25, categoria: 'Periféricos', emoji: '⌨️', gradiente: 'linear-gradient(135deg,#d5e0e8,#c0ccd5)', badge: 'nuevo' },
      { id: 3, nombre: 'Mouse inalámbrico', precio: 1800, stock: 40, categoria: 'Periféricos', emoji: '🖱️', gradiente: 'linear-gradient(135deg,#e0e8d5,#ccdbb8)' },
      { id: 4, nombre: 'Auriculares gamer', precio: 4500, stock: 8, categoria: 'Audio', emoji: '🎧', gradiente: 'linear-gradient(135deg,#e8e0d5,#d5ccbb)', badge: 'descuento' },
      { id: 5, nombre: 'Webcam HD', precio: 2800, stock: 15, categoria: 'Periféricos', emoji: '📷', gradiente: 'linear-gradient(135deg,#d5e0d8,#b8ccbe)' },
      { id: 6, nombre: 'Hub USB-C', precio: 1500, stock: 30, categoria: 'Periféricos', emoji: '🔌', gradiente: 'linear-gradient(135deg,#e0d5e8,#ccb8d5)', badge: 'nuevo' },
      { id: 7, nombre: 'Silla ergonómica', precio: 12000, stock: 5, categoria: 'Mobiliario', emoji: '🪑', gradiente: 'linear-gradient(135deg,#d8e0d5,#bdd5b8)' },
      { id: 8, nombre: 'SSD 512GB', precio: 5200, stock: 18, categoria: 'Almacenamiento', emoji: '💾', gradiente: 'linear-gradient(135deg,#e8e8d5,#d5d5b8)' }
    ];

    this.carrito = this.cargarCarrito();
    this.faseActual = 'catalogo';
    this.datosEnvio = {};
    this.metodoPago = 'tarjeta';
    this.filtroCategoria = 'todos';
    this.wizardPaso = 1;
    this.countdownSeg = 300;

    this.iniciar();
  }

  iniciar() {
    this.renderizarCatalogo();
    this.actualizarBadge();
    this.enlazarEventos();
    this.navegarA('catalogo');
  }

  /* === Catálogo === */
  renderizarCatalogo() {
    const grid = document.getElementById('productosGrid');
    const filtrados = this.filtroCategoria === 'todos'
      ? this.productos
      : this.productos.filter(p => p.categoria === this.filtroCategoria);

    grid.innerHTML = filtrados.map(p => `
      <article class="producto-card" data-id="${p.id}">
        ${p.badge ? `<span class="producto-badge badge-${p.badge}">${p.badge === 'nuevo' ? '✨ Nuevo' : '-20%'}</span>` : ''}
        <div class="producto-imagen" style="background:${p.gradiente}">${p.emoji}</div>
        <div class="producto-info">
          <div class="producto-cat">${p.categoria}</div>
          <div class="producto-nombre">${p.nombre}</div>
          <div class="producto-precio-row">
            <span class="producto-precio">$${this.moneda(p.precio)}</span>
            <button class="btn-add" data-id="${p.id}" aria-label="Añadir ${p.nombre}">+</button>
          </div>
        </div>
      </article>
    `).join('');

    grid.querySelectorAll('.btn-add').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.classList.add('pulsado');
        setTimeout(() => btn.classList.remove('pulsado'), 400);
        this.agregarAlCarrito(Number(btn.dataset.id));
      });
    });
  }

  /* === Carrito === */
  agregarAlCarrito(id) {
    const prod = this.productos.find(p => p.id === id);
    if (!prod || prod.stock === 0) return;

    const item = this.carrito.find(i => i.id === id);
    if (item) {
      if (item.cantidad < prod.stock) item.cantidad++;
      else { this.toast('Sin stock disponible'); return; }
    } else {
      this.carrito.push({ id: prod.id, nombre: prod.nombre, precio: prod.precio, cantidad: 1, emoji: prod.emoji, gradiente: prod.gradiente });
    }

    this.guardarCarrito();
    this.actualizarBadge();
    this.toast(`${prod.nombre} añadido`);
  }

  eliminarDelCarrito(id) {
    const el = document.querySelector(`.carrito-item[data-id="${id}"]`);
    if (el) {
      el.classList.add('eliminando');
      setTimeout(() => {
        this.carrito = this.carrito.filter(i => i.id !== id);
        this.guardarCarrito();
        this.actualizarBadge();
        this.renderizarCarrito();
      }, 300);
    }
  }

  cambiarCantidad(id, delta) {
    const item = this.carrito.find(i => i.id === id);
    const prod = this.productos.find(p => p.id === id);
    if (!item || !prod) return;

    item.cantidad += delta;
    if (item.cantidad <= 0) { this.eliminarDelCarrito(id); return; }
    if (item.cantidad > prod.stock) { item.cantidad = prod.stock; this.toast('Máximo stock'); }

    this.guardarCarrito();
    this.actualizarBadge();
    this.renderizarCarrito();
  }

  renderizarCarrito() {
    const items = document.getElementById('carritoItems');
    const vacio = document.getElementById('carritoVacio');
    const contenido = document.getElementById('carritoContenido');

    if (this.carrito.length === 0) {
      vacio.classList.remove('oculto');
      contenido.classList.add('oculto');
      return;
    }
    vacio.classList.add('oculto');
    contenido.classList.remove('oculto');

    items.innerHTML = this.carrito.map(i => `
      <div class="carrito-item" data-id="${i.id}">
        <div class="carrito-item-img" style="background:${i.gradiente}">${i.emoji}</div>
        <div class="carrito-item-info">
          <div class="carrito-item-nombre">${i.nombre}</div>
          <div class="carrito-item-precio">$${this.moneda(i.precio)} c/u</div>
          <div class="cantidad-controles">
            <button class="btn-circ" data-id="${i.id}" data-d="-1">−</button>
            <span class="cantidad-valor">${i.cantidad}</span>
            <button class="btn-circ" data-id="${i.id}" data-d="1">+</button>
          </div>
        </div>
        <div class="carrito-item-subtotal">$${this.moneda(i.precio * i.cantidad)}</div>
        <button class="carrito-item-eliminar" data-id="${i.id}" aria-label="Eliminar">✕</button>
      </div>
    `).join('');

    items.querySelectorAll('.btn-circ').forEach(btn => {
      btn.addEventListener('click', () => this.cambiarCantidad(Number(btn.dataset.id), Number(btn.dataset.d)));
    });
    items.querySelectorAll('.carrito-item-eliminar').forEach(btn => {
      btn.addEventListener('click', () => this.eliminarDelCarrito(Number(btn.dataset.id)));
    });

    this.calcularResumen();
  }

  calcularResumen() {
    const subtotal = this.carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
    const iva = subtotal * 0.19;
    const envio = subtotal > 5000 ? 0 : 500;
    const total = subtotal + iva + envio;

    document.getElementById('resSubtotal').textContent = `$${this.moneda(subtotal)}`;
    document.getElementById('resIva').textContent = `$${this.moneda(iva)}`;
    document.getElementById('resEnvio').textContent = envio === 0 ? 'Gratis' : `$${this.moneda(envio)}`;
    document.getElementById('resTotal').textContent = `$${this.moneda(total)}`;
    document.getElementById('donutTotal').textContent = `$${this.moneda(total)}`;

    const pctSub = (subtotal / total * 100) || 0;
    const pctIva = (iva / total * 100) || 0;
    const pctEnv = (envio / total * 100) || 0;
    document.getElementById('donut').style.background = `conic-gradient(#714B67 0% ${pctSub}%, #a06698 ${pctSub}% ${pctSub + pctIva}%, #d4b8cf ${pctSub + pctIva}% ${pctSub + pctIva + pctEnv}%, #e0e0e0 ${pctSub + pctIva + pctEnv}% 100%)`;
  }

  /* === Navegación === */
  navegarA(fase) {
    this.faseActual = fase;
    document.querySelectorAll('.fase').forEach(s => s.classList.remove('activa'));
    document.getElementById(fase).classList.add('activa');

    const orden = ['catalogo', 'carrito', 'envio', 'pago', 'confirmacion'];
    const idx = orden.indexOf(fase);
    document.querySelectorAll('.stepper-paso').forEach((p, i) => {
      p.classList.remove('activo', 'completado');
      if (i < idx) p.classList.add('completado');
      if (i === idx) p.classList.add('activo');
    });
    document.getElementById('stepperProgreso').style.width = `${(idx / 4) * 100}%`;

    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (fase === 'pago') this.iniciarCountdown();
    else this.detenerCountdown();

    if (fase === 'confirmacion') {
      this.lanzarConfeti();
      this.animarTimeline();
    }
  }

  /* === Wizard envío === */
  irWizardPaso(num) {
    this.wizardPaso = num;
    document.querySelectorAll('.wizard-paso').forEach((p, i) => {
      p.classList.toggle('activo', i < num);
    });
    document.querySelectorAll('.wizard-contenido').forEach((c, i) => {
      c.classList.toggle('activo', i === num - 1);
    });
  }

  validarWizardPaso1() {
    let ok = true;
    const campos = [
      { id: 'envNombre', err: 'errNombre', icon: 'iconNombre', msg: 'Ingresa tu nombre' },
      { id: 'envEmail', err: 'errEmail', icon: 'iconEmail', msg: 'Correo inválido', tipo: 'email' },
      { id: 'envTelefono', err: 'errTelefono', icon: 'iconTelefono', msg: 'Ingresa tu teléfono' }
    ];
    campos.forEach(c => {
      const input = document.getElementById(c.id);
      const val = input.value.trim();
      const valido = c.tipo === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) : !!val;
      input.classList.toggle('invalido', !valido);
      input.classList.toggle('valido', valido);
      document.getElementById(c.err).textContent = valido ? '' : c.msg;
      const icon = document.getElementById(c.icon);
      if (icon) { icon.classList.toggle('valido', valido); icon.classList.toggle('invalido', !valido); }
      if (!valido) ok = false;
    });
    return ok;
  }

  validarWizardPaso2() {
    let ok = true;
    const campos = [
      { id: 'envDireccion1', err: 'errDir1', msg: 'Ingresa la dirección' },
      { id: 'envCiudad', err: 'errCiudad', msg: 'Ingresa la ciudad' },
      { id: 'envProvincia', err: 'errProvincia', msg: 'Ingresa la provincia' }
    ];
    campos.forEach(c => {
      const input = document.getElementById(c.id);
      const val = input.value.trim();
      const valido = !!val;
      input.classList.toggle('invalido', !valido);
      input.classList.toggle('valido', valido);
      document.getElementById(c.err).textContent = valido ? '' : c.msg;
      if (!valido) ok = false;
    });
    return ok;
  }

  prepararResumenEnvio() {
    const d = this.datosEnvio;
    document.getElementById('resumenEnvioPreview').innerHTML = `
      <p><strong>${d.nombre}</strong></p>
      <p>${d.email} · ${d.telefono}</p>
      <p>${d.direccion1}${d.direccion2 ? ', ' + d.direccion2 : ''}</p>
      <p>${d.ciudad}, ${d.provincia}${d.cp ? ' · ' + d.cp : ''}</p>
    `;
  }

  /* === Pago === */
  seleccionarMetodo(metodo) {
    this.metodoPago = metodo;
    document.querySelectorAll('.metodo-card').forEach(c => {
      c.classList.toggle('activo', c.dataset.metodo === metodo);
    });
    document.getElementById('formTarjeta').classList.toggle('oculto', metodo !== 'tarjeta');
    document.getElementById('formTransferencia').classList.toggle('oculto', metodo !== 'transferencia');
    document.getElementById('formMovil').classList.toggle('oculto', metodo !== 'movil');
  }

  validarPago() {
    const m = this.metodoPago;
    if (m === 'tarjeta') {
      const num = document.getElementById('pagNumTarjeta').value.replace(/\s/g, '');
      const venc = document.getElementById('pagVencimiento').value;
      const cvv = document.getElementById('pagCvv').value;
      const titular = document.getElementById('pagTitular').value.trim();
      let ok = true;
      document.getElementById('errNumTarjeta').textContent = num.length < 16 ? 'Número inválido' : '';
      document.getElementById('errVencimiento').textContent = !/^\d{2}\/\d{2}$/.test(venc) ? 'Formato MM/AA' : '';
      document.getElementById('errCvv').textContent = cvv.length < 3 ? 'CVV inválido' : '';
      document.getElementById('errTitular').textContent = !titular ? 'Ingresa el titular' : '';
      if (num.length < 16 || !/^\d{2}\/\d{2}$/.test(venc) || cvv.length < 3 || !titular) ok = false;
      return ok;
    }
    if (m === 'movil') {
      const tel = document.getElementById('pagTelefonoMovil').value.trim();
      const pin = document.getElementById('pagPin').value.trim();
      document.getElementById('errTelMovil').textContent = !tel ? 'Ingresa el teléfono' : '';
      document.getElementById('errPin').textContent = pin.length < 4 ? 'PIN inválido' : '';
      return !!tel && pin.length >= 4;
    }
    return true;
  }

  confirmarPago() {
    if (!this.validarPago()) return;

    const numOrden = `#${Date.now().toString(36).toUpperCase()}`;
    document.getElementById('numOrden').textContent = numOrden;

    const subtotal = this.carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
    const iva = subtotal * 0.19;
    const envio = subtotal > 5000 ? 0 : 500;
    const total = subtotal + iva + envio;

    document.getElementById('confProductos').innerHTML = this.carrito.map(i =>
      `<p>${i.emoji} ${i.nombre} × ${i.cantidad} — <strong>$${this.moneda(i.precio * i.cantidad)}</strong></p>`
    ).join('');

    const d = this.datosEnvio;
    document.getElementById('confEnvio').innerHTML = `
      <p>${d.nombre}</p>
      <p>${d.direccion1}</p>
      <p>${d.ciudad}, ${d.provincia}</p>
    `;

    const metodos = { tarjeta: '💳 Tarjeta', transferencia: '🏦 Transferencia', movil: '📱 Pago móvil' };
    document.getElementById('confPago').innerHTML = `<p>${metodos[this.metodoPago]}</p>`;
    document.getElementById('confTotal').textContent = `$${this.moneda(total)}`;

    this.carrito = [];
    this.guardarCarrito();
    this.actualizarBadge();
    this.detenerCountdown();
    this.navegarA('confirmacion');
  }

  /* === Countdown === */
  iniciarCountdown() {
    this.countdownSeg = 300;
    this.detenerCountdown();
    this._countdownInterval = setInterval(() => {
      this.countdownSeg--;
      if (this.countdownSeg <= 0) { this.detenerCountdown(); this.toast('Sesión expirada'); return; }
      const min = Math.floor(this.countdownSeg / 60);
      const seg = this.countdownSeg % 60;
      document.getElementById('countdownTexto').textContent = `${min}:${seg.toString().padStart(2, '0')}`;
      const offset = 100 - ((this.countdownSeg / 300) * 100);
      document.getElementById('countdownCirculo').style.strokeDashoffset = offset;
    }, 1000);
  }

  detenerCountdown() {
    if (this._countdownInterval) { clearInterval(this._countdownInterval); this._countdownInterval = null; }
  }

  /* === Animaciones === */
  lanzarConfeti() {
    const contenedor = document.getElementById('confeti');
    contenedor.innerHTML = '';
    const colores = ['#714B67', '#a06698', '#4caf50', '#ff9800', '#e74c3c', '#2196f3'];
    for (let i = 0; i < 60; i++) {
      const pieza = document.createElement('div');
      pieza.className = 'confeti-pieza';
      pieza.style.left = `${Math.random() * 100}%`;
      pieza.style.background = colores[Math.floor(Math.random() * colores.length)];
      pieza.style.animationDelay = `${Math.random() * 2}s`;
      pieza.style.animationDuration = `${2 + Math.random() * 2}s`;
      pieza.style.width = `${6 + Math.random() * 8}px`;
      pieza.style.height = `${6 + Math.random() * 8}px`;
      contenedor.appendChild(pieza);
    }
    setTimeout(() => { contenedor.innerHTML = ''; }, 5000);
  }

  animarTimeline() {
    const items = document.querySelectorAll('.timeline-item');
    items.forEach((item, i) => {
      setTimeout(() => {
        item.classList.add('activo');
        if (i === 0) item.classList.add('activo');
      }, i * 800);
    });
  }

  /* === Utilidades === */
  moneda(v) { return v.toLocaleString('es-CU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('visible');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('visible'), 2500);
  }

  cargarCarrito() { try { return JSON.parse(localStorage.getItem('carrito_creativo')) || []; } catch { return []; } }
  guardarCarrito() { localStorage.setItem('carrito_creativo', JSON.stringify(this.carrito)); }

  actualizarBadge() {
    const badge = document.getElementById('carritoBadge');
    const total = this.carrito.reduce((s, i) => s + i.cantidad, 0);
    badge.textContent = total;
    badge.classList.add('bounce');
    setTimeout(() => badge.classList.remove('bounce'), 500);
  }

  /* === Eventos === */
  enlazarEventos() {
    // Carrito flotante
    document.getElementById('carritoFlotante').addEventListener('click', () => {
      this.renderizarCarrito();
      this.navegarA('carrito');
    });

    // Filtros catálogo
    document.querySelectorAll('.filtro-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filtro-btn').forEach(b => b.classList.remove('activo'));
        btn.classList.add('activo');
        this.filtroCategoria = btn.dataset.cat;
        this.renderizarCatalogo();
      });
    });

    // Carrito
    document.getElementById('btnVerProductos').addEventListener('click', () => this.navegarA('catalogo'));
    document.getElementById('btnSeguirComprando').addEventListener('click', () => this.navegarA('catalogo'));
    document.getElementById('btnIrEnvio').addEventListener('click', () => { this.renderizarCarrito(); this.navegarA('envio'); });

    // Wizard envío
    document.getElementById('wp1Siguiente').addEventListener('click', () => {
      if (this.validarWizardPaso1()) {
        this.datosEnvio.nombre = document.getElementById('envNombre').value.trim();
        this.datosEnvio.email = document.getElementById('envEmail').value.trim();
        this.datosEnvio.telefono = document.getElementById('envTelefono').value.trim();
        this.irWizardPaso(2);
      }
    });
    document.getElementById('wp2Atras').addEventListener('click', () => this.irWizardPaso(1));
    document.getElementById('wp2Siguiente').addEventListener('click', () => {
      if (this.validarWizardPaso2()) {
        this.datosEnvio.direccion1 = document.getElementById('envDireccion1').value.trim();
        this.datosEnvio.direccion2 = document.getElementById('envDireccion2').value.trim();
        this.datosEnvio.ciudad = document.getElementById('envCiudad').value.trim();
        this.datosEnvio.provincia = document.getElementById('envProvincia').value.trim();
        this.datosEnvio.cp = document.getElementById('envCP').value.trim();
        this.prepararResumenEnvio();
        this.irWizardPaso(3);
      }
    });
    document.getElementById('wp3Atras').addEventListener('click', () => this.irWizardPaso(2));
    document.getElementById('wp3Confirmar').addEventListener('click', () => this.navegarA('pago'));

    // Pago
    document.querySelectorAll('.metodo-card').forEach(card => {
      card.addEventListener('click', () => this.seleccionarMetodo(card.dataset.metodo));
    });
    document.getElementById('btnVolverEnvio').addEventListener('click', () => this.navegarA('envio'));
    document.getElementById('btnConfirmarPago').addEventListener('click', () => this.confirmarPago());

    // Tarjeta preview en tiempo real
    document.getElementById('pagNumTarjeta').addEventListener('input', (e) => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 16);
      e.target.value = v.replace(/(.{4})/g, '$1 ').trim();
      document.getElementById('prevNumero').textContent = v ? v.replace(/(.{4})/g, '$1 ').trim() : '•••• •••• •••• ••••';
    });
    document.getElementById('pagVencimiento').addEventListener('input', (e) => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 4);
      if (v.length >= 3) v = v.substring(0, 2) + '/' + v.substring(2);
      e.target.value = v;
      document.getElementById('prevVencimiento').textContent = v || 'MM/AA';
    });
    document.getElementById('pagCvv').addEventListener('focus', () => {
      document.getElementById('tarjetaPreview').classList.add('rotada');
    });
    document.getElementById('pagCvv').addEventListener('blur', () => {
      document.getElementById('tarjetaPreview').classList.remove('rotada');
    });
    document.getElementById('pagCvv').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').substring(0, 3);
      document.getElementById('prevCvv').textContent = e.target.value || '•••';
    });
    document.getElementById('pagTitular').addEventListener('input', (e) => {
      document.getElementById('prevTitular').textContent = e.target.value.toUpperCase() || 'NOMBRE DEL TITULAR';
    });

    // Confirmación
    document.getElementById('btnVolverInicio').addEventListener('click', () => {
      this.navegarA('catalogo');
      this.renderizarCatalogo();
    });
    document.getElementById('btnImprimir').addEventListener('click', () => window.print());
  }
}

document.addEventListener('DOMContentLoaded', () => new App());
