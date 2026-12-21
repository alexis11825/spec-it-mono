/* === Plantilla 02 — Profesional — Estilo Odoo === */

class Aplicacion {
  constructor() {
    this.productos = [
      { id: 1, nombre: 'Monitor LED 24"', precio: 8500, stock: 12, sku: 'SKU-MON01', categoria: 'Monitores', emoji: '🖥️', color: '#e8d5e0' },
      { id: 2, nombre: 'Teclado mecánico', precio: 3200, stock: 25, sku: 'SKU-TEC01', categoria: 'Periféricos', emoji: '⌨️', color: '#d5e0e8' },
      { id: 3, nombre: 'Mouse inalámbrico', precio: 1800, stock: 40, sku: 'SKU-MOU01', categoria: 'Periféricos', emoji: '🖱️', color: '#e0e8d5' },
      { id: 4, nombre: 'Auriculares gamer', precio: 4500, stock: 8, sku: 'SKU-AUR01', categoria: 'Audio', emoji: '🎧', color: '#e8e0d5' },
      { id: 5, nombre: 'Webcam HD', precio: 2800, stock: 15, sku: 'SKU-WEB01', categoria: 'Periféricos', emoji: '📷', color: '#d5e0d8' },
      { id: 6, nombre: 'Hub USB-C', precio: 1500, stock: 30, sku: 'SKU-HUB01', categoria: 'Periféricos', emoji: '🔌', color: '#e0d5e8' },
      { id: 7, nombre: 'Silla ergonómica', precio: 12000, stock: 5, sku: 'SKU-SIL01', categoria: 'Mobiliario', emoji: '🪑', color: '#d8e0d5' },
      { id: 8, nombre: 'SSD 512GB', precio: 5200, stock: 18, sku: 'SKU-SSD01', categoria: 'Almacenamiento', emoji: '💾', color: '#e8e8d5' }
    ];

    this.carrito = this.cargarCarrito();
    this.faseActual = 'catalogo';
    this.datosEnvio = {};
    this.metodoPago = 'tarjeta';

    this.inicializar();
  }

  inicializar() {
    this.renderizarCatalogo();
    this.actualizarBadge();
    this.enlazarEventos();
    this.navegarA('catalogo');
  }

  /* ==================== Catálogo ==================== */
  renderizarCatalogo() {
    const busqueda = (document.getElementById('busqueda').value || '').toLowerCase();
    const categoria = document.getElementById('filtroCategoria').value;

    const filtrados = this.productos.filter(p => {
      const coincideBusqueda = p.nombre.toLowerCase().includes(busqueda) || p.sku.toLowerCase().includes(busqueda);
      const coincideCategoria = !categoria || p.categoria === categoria;
      return coincideBusqueda && coincideCategoria;
    });

    const tbody = document.getElementById('tablaBody');
    tbody.innerHTML = filtrados.map(p => {
      const badgeClase = p.stock === 0 ? 'badge-rojo' : p.stock <= 5 ? 'badge-amarillo' : 'badge-verde';
      const badgeTexto = p.stock === 0 ? 'Agotado' : p.stock <= 5 ? `${p.stock} unidades` : `${p.stock} disponibles`;
      return `
        <tr>
          <td><div class="producto-img" style="background:${p.color}">${p.emoji}</div></td>
          <td><code>${p.sku}</code></td>
          <td><strong>${p.nombre}</strong></td>
          <td>${p.categoria}</td>
          <td><span class="badge ${badgeClase}">${badgeTexto}</span></td>
          <td><strong>$${this.moneda(p.precio)}</strong></td>
          <td><button class="btn btn-primario btn-sm" data-id="${p.id}" ${p.stock === 0 ? 'disabled' : ''}>Añadir</button></td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll('[data-id]').forEach(btn => {
      btn.addEventListener('click', () => this.agregarAlCarrito(Number(btn.dataset.id)));
    });
  }

  /* ==================== Carrito ==================== */
  agregarAlCarrito(id) {
    const prod = this.productos.find(p => p.id === id);
    if (!prod || prod.stock === 0) return;
    const item = this.carrito.find(i => i.id === id);
    if (item) {
      if (item.cantidad < prod.stock) item.cantidad++;
      else { this.toast('Sin stock disponible'); return; }
    } else {
      this.carrito.push({ id: prod.id, nombre: prod.nombre, precio: prod.precio, cantidad: 1, emoji: prod.emoji, color: prod.color });
    }
    this.guardarCarrito();
    this.actualizarBadge();
    this.toast(`${prod.nombre} añadido`);
  }

  cambiarCantidad(id, delta) {
    const item = this.carrito.find(i => i.id === id);
    const prod = this.productos.find(p => p.id === id);
    if (!item || !prod) return;
    item.cantidad += delta;
    if (item.cantidad <= 0) { this.carrito = this.carrito.filter(i => i.id !== id); }
    else if (item.cantidad > prod.stock) { item.cantidad = prod.stock; this.toast('Máximo disponible'); }
    this.guardarCarrito();
    this.actualizarBadge();
    this.renderizarCarrito();
  }

  eliminarDelCarrito(id) {
    this.carrito = this.carrito.filter(i => i.id !== id);
    this.guardarCarrito();
    this.actualizarBadge();
    this.renderizarCarrito();
  }

  renderizarCarrito() {
    const vacio = document.getElementById('carritoVacio');
    const tabla = document.getElementById('tablaCarrito');

    if (this.carrito.length === 0) {
      vacio.classList.remove('oculto');
      tabla.classList.add('oculto');
      document.querySelector('.panel-resumen').classList.add('oculto');
      return;
    }
    vacio.classList.add('oculto');
    tabla.classList.remove('oculto');
    document.querySelector('.panel-resumen').classList.remove('oculto');

    const tbody = document.getElementById('carritoBody');
    tbody.innerHTML = this.carrito.map(i => `
      <tr>
        <td><div class="carrito-item-info"><div class="producto-img" style="background:${i.color}">${i.emoji}</div><span>${i.nombre}</span></div></td>
        <td><div class="cantidad-controles"><button class="btn-cantidad" data-id="${i.id}" data-d="-1">−</button><span>${i.cantidad}</span><button class="btn-cantidad" data-id="${i.id}" data-d="1">+</button></div></td>
        <td>$${this.moneda(i.precio)}</td>
        <td><strong>$${this.moneda(i.precio * i.cantidad)}</strong></td>
        <td><button class="btn-eliminar" data-id="${i.id}">✕</button></td>
      </tr>`).join('');

    tbody.querySelectorAll('.btn-cantidad').forEach(b => b.addEventListener('click', () => this.cambiarCantidad(+b.dataset.id, +b.dataset.d)));
    tbody.querySelectorAll('.btn-eliminar').forEach(b => b.addEventListener('click', () => this.eliminarDelCarrito(+b.dataset.id)));
    this.calcularTotales();
  }

  calcularTotales() {
    const sub = this.carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
    const iva = sub * .19;
    const envio = sub > 5000 ? 0 : 500;
    document.getElementById('resSubtotal').textContent = `$${this.moneda(sub)}`;
    document.getElementById('resIva').textContent = `$${this.moneda(iva)}`;
    document.getElementById('resEnvio').textContent = envio === 0 ? 'Gratis' : `$${this.moneda(envio)}`;
    document.getElementById('resTotal').textContent = `$${this.moneda(sub + iva + envio)}`;
  }

  /* ==================== Navegación ==================== */
  navegarA(fase) {
    this.faseActual = fase;
    document.querySelectorAll('.fase').forEach(s => s.classList.remove('activa'));
    document.getElementById('fase-' + fase).classList.add('activa');

    document.querySelectorAll('.sidebar-item').forEach(b => {
      b.classList.toggle('activo', b.dataset.fase === fase);
    });

    const orden = ['catalogo', 'carrito', 'envio', 'pago', 'confirmacion'];
    const idx = orden.indexOf(fase);
    document.querySelectorAll('.stepper-paso').forEach(p => {
      const pi = +p.dataset.paso - 1;
      p.classList.remove('activo', 'completado');
      if (pi < idx) p.classList.add('completado');
      if (pi === idx) p.classList.add('activo');
    });
    document.querySelectorAll('.stepper-linea').forEach((l, i) => {
      l.classList.toggle('completado', i < idx);
    });

    if (fase === 'carrito') this.renderizarCarrito();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ==================== Validación envío ==================== */
  validarEnvio() {
    let ok = true;
    const campos = [
      { id: 'envNombre', err: 'errNombre', msg: 'Ingresa tu nombre' },
      { id: 'envEmail', err: 'errEmail', msg: 'Correo inválido', tipo: 'email' },
      { id: 'envTelefono', err: 'errTelefono', msg: 'Ingresa tu teléfono' },
      { id: 'envDireccion1', err: 'errDireccion1', msg: 'Ingresa la dirección' },
      { id: 'envCiudad', err: 'errCiudad', msg: 'Ingresa la ciudad' },
      { id: 'envProvincia', err: 'errProvincia', msg: 'Ingresa la provincia' }
    ];
    campos.forEach(c => {
      const inp = document.getElementById(c.id);
      const err = document.getElementById(c.err);
      const val = inp.value.trim();
      const valido = val && !(c.tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val));
      inp.classList.toggle('invalido', !valido);
      inp.classList.toggle('valido', valido);
      err.textContent = valido ? '' : c.msg;
      if (!valido) ok = false;
    });
    return ok;
  }

  /* ==================== Pago ==================== */
  validarPago() {
    if (this.metodoPago === 'tarjeta') {
      let ok = true;
      const num = document.getElementById('tarNumero').value.replace(/\s/g, '');
      const venc = document.getElementById('tarVencimiento').value;
      const cvv = document.getElementById('tarCVV').value;
      const tit = document.getElementById('tarTitular').value.trim();

      if (num.length < 16) { document.getElementById('errTarNumero').textContent = 'Número inválido'; ok = false; }
      else document.getElementById('errTarNumero').textContent = '';
      if (!/^\d{2}\/\d{2}$/.test(venc)) { document.getElementById('errTarVenc').textContent = 'Formato MM/AA'; ok = false; }
      else document.getElementById('errTarVenc').textContent = '';
      if (cvv.length < 3) { document.getElementById('errTarCVV').textContent = 'CVV inválido'; ok = false; }
      else document.getElementById('errTarCVV').textContent = '';
      if (!tit) { document.getElementById('errTarTitular').textContent = 'Requerido'; ok = false; }
      else document.getElementById('errTarTitular').textContent = '';
      return ok;
    }
    if (this.metodoPago === 'movil') {
      let ok = true;
      const tel = document.getElementById('movTelefono').value.trim();
      const pin = document.getElementById('movPIN').value.trim();
      if (!tel) { document.getElementById('errMovTel').textContent = 'Requerido'; ok = false; }
      else document.getElementById('errMovTel').textContent = '';
      if (pin.length < 4) { document.getElementById('errMovPIN').textContent = 'PIN inválido'; ok = false; }
      else document.getElementById('errMovPIN').textContent = '';
      return ok;
    }
    return true;
  }

  confirmarPago() {
    if (!this.validarPago()) return;

    const numOrden = '#' + Date.now().toString(36).toUpperCase();
    document.getElementById('numOrden').textContent = numOrden;

    const sub = this.carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
    const iva = sub * .19;
    const envio = sub > 5000 ? 0 : 500;
    const total = sub + iva + envio;

    document.getElementById('confProductos').innerHTML = this.carrito.map(i =>
      `<tr><td>${i.nombre}</td><td>${i.cantidad}</td><td>$${this.moneda(i.precio * i.cantidad)}</td></tr>`
    ).join('');

    document.getElementById('confEnvio').innerHTML = `
      <p>${this.datosEnvio.nombre}</p>
      <p>${this.datosEnvio.direccion1}</p>
      ${this.datosEnvio.direccion2 ? `<p>${this.datosEnvio.direccion2}</p>` : ''}
      <p>${this.datosEnvio.ciudad}, ${this.datosEnvio.provincia}</p>
      <p>${this.datosEnvio.telefono}</p>`;

    const metodos = { tarjeta: 'Tarjeta de crédito/débito', transferencia: 'Transferencia bancaria', movil: 'Pago móvil' };
    document.getElementById('confPago').innerHTML = `<p>${metodos[this.metodoPago]}</p>`;

    document.getElementById('confTotal').textContent = `$${this.moneda(total)}`;

    this.carrito = [];
    this.guardarCarrito();
    this.actualizarBadge();
    this.navegarA('confirmacion');
  }

  /* ==================== Utilidades ==================== */
  moneda(v) { return v.toLocaleString('es-CU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('visible');
    clearTimeout(this._tt);
    this._tt = setTimeout(() => t.classList.remove('visible'), 2200);
  }

  cargarCarrito() { try { return JSON.parse(localStorage.getItem('carrito_profesional')) || []; } catch { return []; } }
  guardarCarrito() { localStorage.setItem('carrito_profesional', JSON.stringify(this.carrito)); }

  actualizarBadge() {
    const total = this.carrito.reduce((s, i) => s + i.cantidad, 0);
    const badge = document.getElementById('sidebarBadge');
    badge.textContent = total || '';
  }

  /* ==================== Eventos ==================== */
  enlazarEventos() {
    /* Sidebar */
    document.querySelectorAll('.sidebar-item').forEach(b => {
      b.addEventListener('click', () => this.navegarA(b.dataset.fase));
    });

    /* Catálogo: filtros */
    document.getElementById('busqueda').addEventListener('input', () => this.renderizarCatalogo());
    document.getElementById('filtroCategoria').addEventListener('change', () => this.renderizarCatalogo());

    /* Carrito */
    document.getElementById('btnVolverCatalogo2').addEventListener('click', () => this.navegarA('catalogo'));
    document.getElementById('btnSeguirComprando').addEventListener('click', () => this.navegarA('catalogo'));
    document.getElementById('btnIrPagar').addEventListener('click', () => {
      if (this.carrito.length === 0) { this.toast('Carrito vacío'); return; }
      this.navegarA('envio');
    });

    /* Envío */
    document.getElementById('btnVolverCarrito').addEventListener('click', () => this.navegarA('carrito'));
    document.getElementById('formEnvio').addEventListener('submit', e => {
      e.preventDefault();
      if (this.validarEnvio()) {
        this.datosEnvio = {
          nombre: document.getElementById('envNombre').value.trim(),
          email: document.getElementById('envEmail').value.trim(),
          telefono: document.getElementById('envTelefono').value.trim(),
          direccion1: document.getElementById('envDireccion1').value.trim(),
          direccion2: document.getElementById('envDireccion2').value.trim(),
          ciudad: document.getElementById('envCiudad').value.trim(),
          provincia: document.getElementById('envProvincia').value.trim(),
          cp: document.getElementById('envCP').value.trim()
        };
        this.navegarA('pago');
      }
    });

    /* Pago: métodos */
    document.querySelectorAll('input[name="metodoPago"]').forEach(r => {
      r.addEventListener('change', e => {
        this.metodoPago = e.target.value;
        document.querySelectorAll('.metodo-card').forEach(c => c.classList.remove('activo'));
        e.target.closest('.metodo-card').classList.add('activo');
        document.getElementById('pagoTarjeta').classList.toggle('oculto', e.target.value !== 'tarjeta');
        document.getElementById('pagoTransferencia').classList.toggle('oculto', e.target.value !== 'transferencia');
        document.getElementById('pagoMovil').classList.toggle('oculto', e.target.value !== 'movil');
      });
    });

    /* Máscara tarjeta */
    document.getElementById('tarNumero').addEventListener('input', e => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 16);
      e.target.value = v.replace(/(.{4})/g, '$1 ').trim();
    });
    document.getElementById('tarVencimiento').addEventListener('input', e => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 4);
      if (v.length >= 3) v = v.substring(0, 2) + '/' + v.substring(2);
      e.target.value = v;
    });

    document.getElementById('btnVolverEnvio').addEventListener('click', () => this.navegarA('envio'));
    document.getElementById('btnConfirmarPago').addEventListener('click', () => {
      if (this.carrito.length === 0) { this.toast('No hay productos'); return; }
      this.confirmarPago();
    });

    /* Confirmación */
    document.getElementById('btnImprimir').addEventListener('click', () => window.print());
    document.getElementById('btnDescargar').addEventListener('click', () => {
      const texto = `Orden ${document.getElementById('numOrden').textContent}\n\n` +
        this.carrito.map(i => `${i.nombre} x${i.cantidad} — $${this.moneda(i.precio * i.cantidad)}`).join('\n') +
        `\n\nTotal: ${document.getElementById('confTotal').textContent}`;
      const blob = new Blob([texto], { type: 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'recibo.txt';
      a.click();
      URL.revokeObjectURL(a.href);
    });
    document.getElementById('btnVolverInicio').addEventListener('click', () => {
      this.navegarA('catalogo');
      this.renderizarCatalogo();
    });
  }
}

document.addEventListener('DOMContentLoaded', () => new Aplicacion());
