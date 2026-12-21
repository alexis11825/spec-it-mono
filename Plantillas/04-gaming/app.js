/* === NeonZone — Gaming Store === */

class App {
  constructor() {
    this.productos = [
      { id: 1, nombre: 'Monitor LED 24"', precio: 8500, stock: 12, categoria: 'Monitores', emoji: '🖥️', badge: null },
      { id: 2, nombre: 'Teclado mecánico RGB', precio: 3200, stock: 25, categoria: 'Periféricos', emoji: '⌨️', badge: 'hot' },
      { id: 3, nombre: 'Mouse inalámbrico', precio: 1800, stock: 40, categoria: 'Periféricos', emoji: '🖱️', badge: null },
      { id: 4, nombre: 'Auriculares 7.1', precio: 4500, stock: 8, categoria: 'Audio', emoji: '🎧', badge: 'hot' },
      { id: 5, nombre: 'Webcam HD Stream', precio: 2800, stock: 15, categoria: 'Periféricos', emoji: '📷', badge: 'new' },
      { id: 6, nombre: 'Hub USB-C', precio: 1500, stock: 30, categoria: 'Periféricos', emoji: '🔌', badge: null },
      { id: 7, nombre: 'Silla Pro Gamer', precio: 12000, stock: 5, categoria: 'Mobiliario', emoji: '🪑', badge: 'hot' },
      { id: 8, nombre: 'SSD 512GB NVMe', precio: 5200, stock: 18, categoria: 'Almacenamiento', emoji: '💾', badge: 'new' }
    ];
    this.carrito = this.cargarCarrito();
    this.fase = 'catalogo';
    this.filtro = 'todos';
    this.metodoPago = 'tarjeta';
    this.datosEnvio = {};
    this.iniciar();
  }

  iniciar() {
    this.renderCatalogo();
    this.actualizarBadge();
    this.enlazarEventos();
    this.navegarA('catalogo');
    this.iniciarParticulas();
  }

  /* === Partículas === */
  iniciarParticulas() {
    const canvas = document.getElementById('particulas');
    const ctx = canvas.getContext('2d');
    let w, h, particulas = [];

    const resize = () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; };
    resize();
    window.addEventListener('resize', resize);

    for (let i = 0; i < 50; i++) {
      particulas.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .5, vy: (Math.random() - .5) * .5, r: Math.random() * 2 + 1, c: ['#00f0ff', '#ff00aa', '#00ff88'][Math.floor(Math.random() * 3)] });
    }

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      particulas.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.c; ctx.globalAlpha = .4; ctx.fill();
      });
      ctx.globalAlpha = 1;
      requestAnimationFrame(draw);
    };
    draw();
  }

  /* === Catálogo === */
  renderCatalogo() {
    const grid = document.getElementById('productosGrid');
    const lista = this.filtro === 'todos' ? this.productos : this.productos.filter(p => p.categoria === this.filtro);
    grid.innerHTML = lista.map(p => `
      <article class="producto-card">
        ${p.badge ? `<span class="producto-badge badge-${p.badge}">${p.badge === 'hot' ? '🔥 HOT' : '✨ NEW'}</span>` : ''}
        <div class="producto-imagen">${p.emoji}</div>
        <div class="producto-info">
          <div class="producto-cat">${p.categoria}</div>
          <div class="producto-nombre">${p.nombre}</div>
          <div class="producto-bottom">
            <span class="producto-precio">$${this.moneda(p.precio)}</span>
            <button class="btn-add" data-id="${p.id}" aria-label="Añadir">+</button>
          </div>
        </div>
      </article>
    `).join('');
    grid.querySelectorAll('.btn-add').forEach(b => b.addEventListener('click', () => this.agregar(Number(b.dataset.id))));
  }

  agregar(id) {
    const p = this.productos.find(x => x.id === id);
    if (!p || p.stock === 0) return;
    const item = this.carrito.find(i => i.id === id);
    if (item) { if (item.cantidad < p.stock) item.cantidad++; else { this.toast('Sin stock'); return; } }
    else this.carrito.push({ id: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, emoji: p.emoji });
    this.guardarCarrito(); this.actualizarBadge(); this.toast(`${p.nombre} al inventario`);
  }

  eliminar(id) {
    this.carrito = this.carrito.filter(i => i.id !== id);
    this.guardarCarrito(); this.actualizarBadge(); this.renderCarrito();
  }

  cambiarCant(id, d) {
    const item = this.carrito.find(i => i.id === id);
    const prod = this.productos.find(p => p.id === id);
    if (!item || !prod) return;
    item.cantidad += d;
    if (item.cantidad <= 0) { this.eliminar(id); return; }
    if (item.cantidad > prod.stock) { item.cantidad = prod.stock; this.toast('Máx stock'); }
    this.guardarCarrito(); this.actualizarBadge(); this.renderCarrito();
  }

  /* === Carrito === */
  renderCarrito() {
    const items = document.getElementById('carritoItems');
    const vacio = document.getElementById('carritoVacio');
    const cont = document.getElementById('carritoContenido');
    if (this.carrito.length === 0) { vacio.classList.remove('oculto'); cont.classList.add('oculto'); return; }
    vacio.classList.add('oculto'); cont.classList.remove('oculto');
    items.innerHTML = this.carrito.map(i => `
      <div class="carrito-item">
        <div class="carrito-item-img">${i.emoji}</div>
        <div class="carrito-item-info">
          <div class="carrito-item-nombre">${i.nombre}</div>
          <div class="carrito-item-precio">$${this.moneda(i.precio)} c/u</div>
          <div class="cantidad-ctrl">
            <button class="btn-circ" data-id="${i.id}" data-d="-1">−</button>
            <span class="cantidad-val">${i.cantidad}</span>
            <button class="btn-circ" data-id="${i.id}" data-d="1">+</button>
          </div>
        </div>
        <div class="carrito-item-sub">$${this.moneda(i.precio * i.cantidad)}</div>
        <button class="btn-elim" data-id="${i.id}">✕</button>
      </div>
    `).join('');
    items.querySelectorAll('.btn-circ').forEach(b => b.addEventListener('click', () => this.cambiarCant(Number(b.dataset.id), Number(b.dataset.d))));
    items.querySelectorAll('.btn-elim').forEach(b => b.addEventListener('click', () => this.eliminar(Number(b.dataset.id))));
    this.calcularResumen();
  }

  calcularResumen() {
    const sub = this.carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
    const iva = sub * .19; const envio = sub > 5000 ? 0 : 500; const total = sub + iva + envio;
    document.getElementById('resSubtotal').textContent = `$${this.moneda(sub)}`;
    document.getElementById('resIva').textContent = `$${this.moneda(iva)}`;
    document.getElementById('resEnvio').textContent = envio === 0 ? 'GRATIS' : `$${this.moneda(envio)}`;
    document.getElementById('resTotal').textContent = `$${this.moneda(total)}`;
  }

  /* === Navegación === */
  navegarA(fase) {
    this.fase = fase;
    document.querySelectorAll('.fase').forEach(s => s.classList.remove('activa'));
    document.getElementById(fase).classList.add('activa');
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('activo', b.dataset.fase === fase));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* === Envío === */
  validarEnvio() {
    let ok = true;
    const campos = [
      { id: 'envNombre', err: 'errNombre', msg: 'Ingresa tu nombre' },
      { id: 'envEmail', err: 'errEmail', msg: 'Email inválido', tipo: 'email' },
      { id: 'envTelefono', err: 'errTelefono', msg: 'Ingresa teléfono' },
      { id: 'envDireccion', err: 'errDireccion', msg: 'Ingresa dirección' },
      { id: 'envCiudad', err: 'errCiudad', msg: 'Ingresa ciudad' },
      { id: 'envProvincia', err: 'errProvincia', msg: 'Ingresa provincia' }
    ];
    campos.forEach(c => {
      const inp = document.getElementById(c.id); const v = inp.value.trim();
      const val = c.tipo === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) : !!v;
      inp.classList.toggle('invalido', !val); document.getElementById(c.err).textContent = val ? '' : c.msg;
      if (!val) ok = false;
    });
    return ok;
  }

  /* === Pago === */
  validarPago() {
    const m = this.metodoPago;
    if (m === 'tarjeta') {
      const num = document.getElementById('pagNum').value.replace(/\s/g, '');
      const venc = document.getElementById('pagVenc').value;
      const cvv = document.getElementById('pagCvv').value;
      const tit = document.getElementById('pagTitular').value.trim();
      let ok = true;
      document.getElementById('errNum').textContent = num.length < 16 ? 'Número inválido' : '';
      document.getElementById('errVenc').textContent = !/^\d{2}\/\d{2}$/.test(venc) ? 'MM/AA' : '';
      document.getElementById('errCvv').textContent = cvv.length < 3 ? 'CVV inválido' : '';
      document.getElementById('errTitular').textContent = !tit ? 'Ingresa titular' : '';
      if (num.length < 16 || !/^\d{2}\/\d{2}$/.test(venc) || cvv.length < 3 || !tit) ok = false;
      return ok;
    }
    if (m === 'movil') {
      const tel = document.getElementById('pagTelMovil').value.trim();
      const pin = document.getElementById('pagPin').value.trim();
      document.getElementById('errTelMovil').textContent = !tel ? 'Ingresa teléfono' : '';
      document.getElementById('errPin').textContent = pin.length < 4 ? 'PIN inválido' : '';
      return !!tel && pin.length >= 4;
    }
    return true;
  }

  seleccionarMetodo(m) {
    this.metodoPago = m;
    document.querySelectorAll('.metodo-glow').forEach(c => c.classList.toggle('activo', c.dataset.metodo === m));
    document.getElementById('formTarjeta').classList.toggle('oculto', m !== 'tarjeta');
    document.getElementById('formTransferencia').classList.toggle('oculto', m !== 'transferencia');
    document.getElementById('formMovil').classList.toggle('oculto', m !== 'movil');
  }

  confirmarPago() {
    if (!this.validarPago()) return;
    const num = `#${Date.now().toString(36).toUpperCase()}`;
    document.getElementById('numOrden').textContent = num;
    const sub = this.carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
    const iva = sub * .19; const envio = sub > 5000 ? 0 : 500; const total = sub + iva + envio;
    document.getElementById('confProductos').innerHTML = this.carrito.map(i => `<p>${i.emoji} ${i.nombre} × ${i.cantidad} — $${this.moneda(i.precio * i.cantidad)}</p>`).join('');
    const d = this.datosEnvio;
    document.getElementById('confEnvio').innerHTML = `<p>${d.nombre}</p><p>${d.direccion}</p><p>${d.ciudad}, ${d.provincia}</p>`;
    document.getElementById('confPago').innerHTML = `<p>${{tarjeta:'💳 Tarjeta',transferencia:'🏦 Transferencia',movil:'📱 Pago móvil'}[this.metodoPago]}</p>`;
    document.getElementById('confTotal').textContent = `$${this.moneda(total)}`;
    this.carrito = []; this.guardarCarrito(); this.actualizarBadge();
    this.navegarA('confirmacion');
  }

  /* === Utilidades === */
  moneda(v) { return v.toLocaleString('es-CU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  toast(msg) {
    const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('visible');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('visible'), 2500);
  }
  cargarCarrito() { try { return JSON.parse(localStorage.getItem('carrito_gaming')) || []; } catch { return []; } }
  guardarCarrito() { localStorage.setItem('carrito_gaming', JSON.stringify(this.carrito)); }
  actualizarBadge() {
    const b = document.getElementById('navBadge');
    const t = this.carrito.reduce((s, i) => s + i.cantidad, 0);
    b.textContent = t; b.style.display = t === 0 ? 'none' : 'inline';
  }

  /* === Eventos === */
  enlazarEventos() {
    document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.fase === 'carrito') this.renderCarrito();
      this.navegarA(b.dataset.fase);
    }));
    document.querySelectorAll('.filtro-btn, .neon-btn[data-cat]').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('.filtros-neon .neon-btn').forEach(x => x.classList.remove('activo'));
      b.classList.add('activo'); this.filtro = b.dataset.cat; this.renderCatalogo();
    }));
    document.getElementById('btnIrTienda').addEventListener('click', () => this.navegarA('catalogo'));
    document.getElementById('btnSeguir').addEventListener('click', () => this.navegarA('catalogo'));
    document.getElementById('btnCheckout').addEventListener('click', () => this.navegarA('envio'));
    document.getElementById('btnVolverCarrito').addEventListener('click', () => { this.renderCarrito(); this.navegarA('carrito'); });
    document.getElementById('formEnvio').addEventListener('submit', e => {
      e.preventDefault();
      if (this.validarEnvio()) {
        this.datosEnvio = {
          nombre: document.getElementById('envNombre').value.trim(),
          email: document.getElementById('envEmail').value.trim(),
          telefono: document.getElementById('envTelefono').value.trim(),
          direccion: document.getElementById('envDireccion').value.trim(),
          ciudad: document.getElementById('envCiudad').value.trim(),
          provincia: document.getElementById('envProvincia').value.trim(),
          cp: document.getElementById('envCP').value.trim()
        };
        this.navegarA('pago');
      }
    });
    document.querySelectorAll('.metodo-glow').forEach(c => c.addEventListener('click', () => this.seleccionarMetodo(c.dataset.metodo)));
    document.getElementById('btnVolverEnvio').addEventListener('click', () => this.navegarA('envio'));
    document.getElementById('btnPagar').addEventListener('click', () => this.confirmarPago());
    document.getElementById('btnReplay').addEventListener('click', () => { this.navegarA('catalogo'); this.renderCatalogo(); });
    document.getElementById('pagNum').addEventListener('input', e => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 16);
      e.target.value = v.replace(/(.{4})/g, '$1 ').trim();
      document.getElementById('prevNum').textContent = v ? v.replace(/(.{4})/g, '$1 ').trim() : '•••• •••• •••• ••••';
    });
    document.getElementById('pagVenc').addEventListener('input', e => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 4);
      if (v.length >= 3) v = v.substring(0, 2) + '/' + v.substring(2);
      e.target.value = v;
      document.getElementById('prevVenc').textContent = v || 'MM/AA';
    });
    document.getElementById('pagTitular').addEventListener('input', e => {
      document.getElementById('prevTitular').textContent = e.target.value.toUpperCase() || 'PLAYER ONE';
    });
  }
}

document.addEventListener('DOMContentLoaded', () => new App());
