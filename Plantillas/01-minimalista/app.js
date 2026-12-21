/* === Plantilla 01 - Minimalista - Estilo Odoo === */
/* Flujo de pago: Catálogo → Carrito → Envío → Pago → Confirmación */

class Aplicacion {
  constructor() {
    this.productos = [
      { id: 1, nombre: 'Monitor LED 24"', precio: 8500, stock: 12, sku: 'SKU-MON01', emoji: '🖥️', color: '#e8d5e0' },
      { id: 2, nombre: 'Teclado mecánico', precio: 3200, stock: 25, sku: 'SKU-TEC01', emoji: '⌨️', color: '#d5e0e8' },
      { id: 3, nombre: 'Mouse inalámbrico', precio: 1800, stock: 40, sku: 'SKU-MOU01', emoji: '🖱️', color: '#e0e8d5' },
      { id: 4, nombre: 'Auriculares gamer', precio: 4500, stock: 8, sku: 'SKU-AUR01', emoji: '🎧', color: '#e8e0d5' },
      { id: 5, nombre: 'Webcam HD', precio: 2800, stock: 15, sku: 'SKU-WEB01', emoji: '📷', color: '#d5e0d8' },
      { id: 6, nombre: 'Hub USB-C', precio: 1500, stock: 30, sku: 'SKU-HUB01', emoji: '🔌', color: '#e0d5e8' },
      { id: 7, nombre: 'Silla ergonómica', precio: 12000, stock: 5, sku: 'SKU-SIL01', emoji: '🪑', color: '#d8e0d5' },
      { id: 8, nombre: 'SSD 512GB', precio: 5200, stock: 18, sku: 'SKU-SSD01', emoji: '💾', color: '#e8e8d5' }
    ];

    this.carrito = this.cargarCarrito();
    this.faseActual = 'catalogo';
    this.datosEnvio = {};
    this.metodoPago = 'tarjeta';

    this.inicializar();
  }

  inicializar() {
    this.renderizarCatalogo();
    this.actualizarContadorCarrito();
    this.enlazarEventos();
    this.navegarA('catalogo');
  }

  /* === Catálogo === */
  renderizarCatalogo() {
    const grid = document.getElementById('productosGrid');
    grid.innerHTML = this.productos.map(p => `
      <article class="producto-card">
        <div class="producto-imagen" style="background:${p.color}">${p.emoji}</div>
        <div class="producto-info">
          <div class="producto-nombre">${p.nombre}</div>
          <div class="producto-precio">$${this.formatearMoneda(p.precio)}</div>
          <div class="producto-stock ${p.stock <= 5 ? 'agotado' : ''}">${p.stock > 0 ? `${p.stock} disponibles` : 'Agotado'}</div>
          <button class="btn btn-primario btn-pequeno" data-id="${p.id}" ${p.stock === 0 ? 'disabled' : ''}>
            Añadir al carrito
          </button>
        </div>
      </article>
    `).join('');

    grid.querySelectorAll('[data-id]').forEach(btn => {
      btn.addEventListener('click', () => this.agregarAlCarrito(Number(btn.dataset.id)));
    });
  }

  /* === Carrito === */
  agregarAlCarrito(productoId) {
    const producto = this.productos.find(p => p.id === productoId);
    if (!producto || producto.stock === 0) return;

    const item = this.carrito.find(i => i.id === productoId);
    if (item) {
      if (item.cantidad < producto.stock) {
        item.cantidad++;
      } else {
        this.mostrarToast('Sin stock disponible');
        return;
      }
    } else {
      this.carrito.push({ id: producto.id, nombre: producto.nombre, precio: producto.precio, cantidad: 1, emoji: producto.emoji, color: producto.color });
    }

    this.guardarCarrito();
    this.actualizarContadorCarrito();
    this.mostrarToast(`${producto.nombre} añadido al carrito`);
  }

  eliminarDelCarrito(productoId) {
    this.carrito = this.carrito.filter(i => i.id !== productoId);
    this.guardarCarrito();
    this.actualizarContadorCarrito();
    this.renderizarCarrito();
  }

  cambiarCantidad(productoId, delta) {
    const item = this.carrito.find(i => i.id === productoId);
    const producto = this.productos.find(p => p.id === productoId);
    if (!item || !producto) return;

    item.cantidad += delta;
    if (item.cantidad <= 0) {
      this.eliminarDelCarrito(productoId);
      return;
    }
    if (item.cantidad > producto.stock) {
      item.cantidad = producto.stock;
      this.mostrarToast('Máximo stock disponible');
    }

    this.guardarCarrito();
    this.actualizarContadorCarrito();
    this.renderizarCarrito();
  }

  renderizarCarrito() {
    const lista = document.getElementById('carritoLista');
    const vacio = document.getElementById('carritoVacio');
    const contenido = document.getElementById('carritoContenido');

    if (this.carrito.length === 0) {
      vacio.classList.remove('oculto');
      contenido.classList.add('oculto');
      return;
    }

    vacio.classList.add('oculto');
    contenido.classList.remove('oculto');

    lista.innerHTML = this.carrito.map(item => `
      <div class="carrito-item">
        <div class="carrito-item-imagen" style="background:${item.color}">${item.emoji}</div>
        <div class="carrito-item-info">
          <div class="carrito-item-nombre">${item.nombre}</div>
          <div class="carrito-item-precio">$${this.formatearMoneda(item.precio)} c/u</div>
        </div>
        <div class="carrito-item-cantidad">
          <button class="btn-cantidad" data-id="${item.id}" data-delta="-1">−</button>
          <span>${item.cantidad}</span>
          <button class="btn-cantidad" data-id="${item.id}" data-delta="1">+</button>
        </div>
        <div class="carrito-item-subtotal">$${this.formatearMoneda(item.precio * item.cantidad)}</div>
        <button class="btn-eliminar" data-id="${item.id}" aria-label="Eliminar ${item.nombre}">✕</button>
      </div>
    `).join('');

    lista.querySelectorAll('.btn-cantidad').forEach(btn => {
      btn.addEventListener('click', () => this.cambiarCantidad(Number(btn.dataset.id), Number(btn.dataset.delta)));
    });
    lista.querySelectorAll('.btn-eliminar').forEach(btn => {
      btn.addEventListener('click', () => this.eliminarDelCarrito(Number(btn.dataset.id)));
    });

    this.calcularTotales();
  }

  calcularTotales() {
    const subtotal = this.carrito.reduce((sum, i) => sum + i.precio * i.cantidad, 0);
    const iva = subtotal * 0.19;
    const envio = subtotal > 5000 ? 0 : 500;
    const total = subtotal + iva + envio;

    document.getElementById('resumenSubtotal').textContent = `$${this.formatearMoneda(subtotal)}`;
    document.getElementById('resumenIva').textContent = `$${this.formatearMoneda(iva)}`;
    document.getElementById('resumenEnvio').textContent = envio === 0 ? 'Gratis' : `$${this.formatearMoneda(envio)}`;
    document.getElementById('resumenTotal').textContent = `$${this.formatearMoneda(total)}`;
  }

  /* === Navegación === */
  navegarA(fase) {
    this.faseActual = fase;
    document.querySelectorAll('.fase').forEach(s => s.classList.remove('activa'));
    document.getElementById(fase).classList.add('activa');

    document.querySelectorAll('.paso').forEach(p => {
      const paso = p.dataset.paso;
      p.classList.remove('activo', 'completado');
      const orden = ['catalogo', 'carrito', 'envio', 'pago', 'confirmacion'];
      const idxActual = orden.indexOf(fase);
      const idxPaso = orden.indexOf(paso);
      if (idxPaso < idxActual) p.classList.add('completado');
      if (idxPaso === idxActual) p.classList.add('activo');
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* === Validación de envío === */
  validarEnvio() {
    let valido = true;
    const campos = [
      { id: 'nombre', error: 'errorNombre', msg: 'Ingresa tu nombre' },
      { id: 'email', error: 'errorEmail', msg: 'Ingresa un correo válido', tipo: 'email' },
      { id: 'telefono', error: 'errorTelefono', msg: 'Ingresa tu teléfono' },
      { id: 'direccion', error: 'errorDireccion', msg: 'Ingresa tu dirección' },
      { id: 'ciudad', error: 'errorCiudad', msg: 'Ingresa la ciudad' },
      { id: 'provincia', error: 'errorProvincia', msg: 'Ingresa la provincia' }
    ];

    campos.forEach(c => {
      const input = document.getElementById(c.id);
      const error = document.getElementById(c.error);
      const valor = input.value.trim();

      if (!valor || (c.tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor))) {
        input.classList.add('invalido');
        input.classList.remove('valido');
        error.textContent = c.msg;
        valido = false;
      } else {
        input.classList.remove('invalido');
        input.classList.add('valido');
        error.textContent = '';
      }
    });

    return valido;
  }

  /* === Pago === */
  validarPago() {
    const metodo = this.metodoPago;
    if (metodo === 'tarjeta') {
      const num = document.getElementById('numTarjeta').value.replace(/\s/g, '');
      const venc = document.getElementById('vencimiento').value;
      const cvv = document.getElementById('cvv').value;
      const titular = document.getElementById('titular').value.trim();

      let valido = true;
      if (num.length < 16) { document.getElementById('errorNumTarjeta').textContent = 'Número inválido'; valido = false; }
      else { document.getElementById('errorNumTarjeta').textContent = ''; }
      if (!/^\d{2}\/\d{2}$/.test(venc)) { document.getElementById('errorVencimiento').textContent = 'Formato MM/AA'; valido = false; }
      else { document.getElementById('errorVencimiento').textContent = ''; }
      if (cvv.length < 3) { document.getElementById('errorCvv').textContent = 'CVV inválido'; valido = false; }
      else { document.getElementById('errorCvv').textContent = ''; }
      if (!titular) { document.getElementById('errorTitular').textContent = 'Ingresa el titular'; valido = false; }
      else { document.getElementById('errorTitular').textContent = ''; }

      return valido;
    }
    if (metodo === 'movil') {
      const tel = document.getElementById('telefonoMovil').value.trim();
      const pin = document.getElementById('pinMovil').value.trim();
      let valido = true;
      if (!tel) { document.getElementById('errorTelefonoMovil').textContent = 'Ingresa el teléfono'; valido = false; }
      else { document.getElementById('errorTelefonoMovil').textContent = ''; }
      if (!pin || pin.length < 4) { document.getElementById('errorPinMovil').textContent = 'PIN inválido'; valido = false; }
      else { document.getElementById('errorPinMovil').textContent = ''; }
      return valido;
    }
    return true;
  }

  confirmarPago() {
    if (!this.validarPago()) return;

    const numOrden = `#${Date.now().toString(36).toUpperCase()}`;
    document.getElementById('numeroOrden').textContent = numOrden;

    const subtotal = this.carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
    const iva = subtotal * 0.19;
    const envio = subtotal > 5000 ? 0 : 500;
    const total = subtotal + iva + envio;

    document.getElementById('confirmacionProductos').innerHTML = this.carrito.map(i =>
      `<p>${i.nombre} × ${i.cantidad} — $${this.formatearMoneda(i.precio * i.cantidad)}</p>`
    ).join('');

    document.getElementById('confirmacionEnvio').innerHTML = `
      <p>${this.datosEnvio.nombre}</p>
      <p>${this.datosEnvio.direccion}</p>
      <p>${this.datosEnvio.ciudad}, ${this.datosEnvio.provincia}</p>
      <p>${this.datosEnvio.telefono}</p>
    `;

    const metodos = { tarjeta: 'Tarjeta', transferencia: 'Transferencia bancaria', movil: 'Pago móvil' };
    document.getElementById('confirmacionPago').innerHTML = `<p>${metodos[this.metodoPago]}</p>`;

    document.getElementById('confirmacionTotal').textContent = `$${this.formatearMoneda(total)}`;

    this.carrito = [];
    this.guardarCarrito();
    this.actualizarContadorCarrito();
    this.navegarA('confirmacion');
  }

  /* === Utilidades === */
  formatearMoneda(valor) {
    return valor.toLocaleString('es-CU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  mostrarToast(mensaje) {
    const toast = document.getElementById('toast');
    toast.textContent = mensaje;
    toast.classList.add('visible');
    clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => toast.classList.remove('visible'), 2500);
  }

  cargarCarrito() {
    try {
      return JSON.parse(localStorage.getItem('carrito_minimalista')) || [];
    } catch { return []; }
  }

  guardarCarrito() {
    localStorage.setItem('carrito_minimalista', JSON.stringify(this.carrito));
  }

  actualizarContadorCarrito() {
    const contador = document.getElementById('carritoContador');
    const total = this.carrito.reduce((s, i) => s + i.cantidad, 0);
    contador.textContent = total;
    contador.setAttribute('data-cero', total === 0 ? 'true' : 'false');
  }

  /* === Eventos === */
  enlazarEventos() {
    document.getElementById('carritoIcono').addEventListener('click', () => {
      this.renderizarCarrito();
      this.navegarA('carrito');
    });

    document.getElementById('btnVolverCatalogo').addEventListener('click', () => this.navegarA('catalogo'));
    document.getElementById('btnSeguirComprando').addEventListener('click', () => this.navegarA('catalogo'));
    document.getElementById('btnIrPago').addEventListener('click', () => this.navegarA('envio'));
    document.getElementById('btnVolverCarrito').addEventListener('click', () => { this.renderizarCarrito(); this.navegarA('carrito'); });
    document.getElementById('btnVolverEnvio').addEventListener('click', () => this.navegarA('envio'));
    document.getElementById('btnConfirmarPago').addEventListener('click', () => this.confirmarPago());
    document.getElementById('btnVolverInicio').addEventListener('click', () => {
      this.navegarA('catalogo');
      this.renderizarCatalogo();
    });

    document.getElementById('formEnvio').addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.validarEnvio()) {
        this.datosEnvio = {
          nombre: document.getElementById('nombre').value.trim(),
          email: document.getElementById('email').value.trim(),
          telefono: document.getElementById('telefono').value.trim(),
          direccion: document.getElementById('direccion').value.trim(),
          ciudad: document.getElementById('ciudad').value.trim(),
          provincia: document.getElementById('provincia').value.trim(),
          cp: document.getElementById('cp').value.trim()
        };
        this.navegarA('pago');
      }
    });

    document.querySelectorAll('input[name="metodoPago"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        this.metodoPago = e.target.value;
        document.querySelectorAll('.metodo-tarjeta').forEach(l => l.classList.remove('activo'));
        e.target.closest('.metodo-tarjeta').classList.add('activo');
        document.getElementById('formTarjeta').classList.toggle('oculto', e.target.value !== 'tarjeta');
        document.getElementById('formTransferencia').classList.toggle('oculto', e.target.value !== 'transferencia');
        document.getElementById('formMovil').classList.toggle('oculto', e.target.value !== 'movil');
      });
    });

    document.getElementById('numTarjeta').addEventListener('input', (e) => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 16);
      e.target.value = v.replace(/(.{4})/g, '$1 ').trim();
    });

    document.getElementById('vencimiento').addEventListener('input', (e) => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 4);
      if (v.length >= 3) v = v.substring(0, 2) + '/' + v.substring(2);
      e.target.value = v;
    });
  }
}

document.addEventListener('DOMContentLoaded', () => new Aplicacion());
