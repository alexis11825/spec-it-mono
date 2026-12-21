# E-Commerce Enterprise Design System

## 🎨 Color Palette
**Primario:** `#0066FF` (Azul fuerte) - Botones primarios, enlaces principales
**Secundario:** `#FF6B35` (Naranja) - Botones secundarios, elementos destacados
**Acento:** `#28A745` (Verde) - Stock limitado, estados positivos
**Neutros:** 
- `#800` (Gris oscuro) - Texto principal
- `#101010` (Negro) - Fondo principal
- `#F5F5F5` (Gris claro) - Fondo secundario
- `#E5E5E5` (Gris claro) - Fondo de tarjetas
- `#FFFFFF` (Blanco) - Fondo principal

## ✒️ Tipografía
- **Títulos (Heading):** Montserrat Bold 700, 48px (H1), 36px (H2), 24px (H3)
- **Cuerpo (Body):** Montserrat Regular 400, 16px
- **Subtítulo (Subheading):** Montserrat Medium 500, 18px
- **Texto pequeño (Caption):** Montserrat Regular 400, 14px

## 🧱 Componentes Reutilizables

### ProductCard (Rediseñado)
- **Variantes:**
  - Default: Fondo blanco, borde gris 200
  - Hover: Sombra suave, efecto lift
  - Stock limitado: Badge naranja con texto "1-5 unidades disponibles"
  - No disponible: Badge rojo con texto "No disponible"
  - Stock crítico: Badge amarillo con texto "Sólo X unidades"
  
- **Estados:**
  - Hover: Sombra suave, cursor pointer
  - Focus: Contorno azul 500
  - Disabled: Opacidad 40%, cursor not-allowed

### PrecioTag
- **Variantes:**
  - Default: Azul 700, texto blanco, borde redondeado
  - Con descuento: Fondo naranja 15% opacity, borde naranja
  - Con descuento real: Fondo verde 15% opacity, texto verde

### StockBadge
- **Variantes:**
  - Disponible: Verde 800, "En Stock"
  - Stock limitado (1-5): Amarillo 500, "Sólo X unidades"
  - No disponible: Rojo 500, "No disponible"
  - Última unidad: Amarillo 500, "Última unidad"
  
### RatingStars
- 5 estrellas rellenas en amarillo 400 para calificaciones
- 0 estrellas grises cuando no hay calificación

### PriceTag
- **Variantes:**
  - Precio normal: Azul 700, texto blanco
  - Con descuento: Naranja 15% opacity, texto naranja
  - Con descuento real: Verde 15% opacity, texto verde

### WishlistButton
- Icono corazón (outline) → rojo 500 (llena) al hacer clic
- Animación de pulso sutil en estado inactivo

## 📐 Espaciado y Grid
- Grid: 12 columnas base, 1rem = 16px
- Espaciado: 
  - 0: 0
  - 1: 4px
  - 2: 8px
  - 3: 12px
  - 4: 16px
  - 5: 24px
  - 6: 32px
- Padding: 16px (padres), 8px (hijos), 4px (detalles)
- Radio de borde: 8px (componentes), 8px (botones)

## 📱 Responsive Design
- Mobile-first: 1 columna en móvil (320px)
- Tablet: 2 columnas (768px)
- Escritorio: 3 columnas (1024px)
- Desktop: 4 columnas (1440px)
- Padding: 16px (mobile), 24px (tablet), 32px (desktop)

## 🎨 Microinteracciones
- Fade-in de productos al cargar página
- Hover: sombra suave (shadow-lg → shadow-xl), color de texto cambia ligeramente
- Focus: outline azul 500 con sombra ligera
- Loading: spinner circular en centro de tarjeta, overlay semitransparente
- Éxito: animación de checkmark en tarjeta
- Error: sacudida leve en tarjeta y mensaje de error claro

## 📱 Accesibilidad WCAG 2.1 AA
- Contraste mínimo 4.5:1 (texto sobre fondo)
- Navegación con teclado (tabindex)
- Textos alternativos para todas las imágenes
- Modo alto contraste compatible
- Tamaño de texto mínimo 16px
- Roles ARIA claros en componentes interactivos

## 🚀 Optimización de Rendimiento
- Imágenes en WebP/AVIF
- `loading="lazy"` en todas las imágenes
- `srcset` para diferentes resoluciones
- Lazy loading de componentes no visibles
- Optimización de bundles con Angular lazy loading
- CDN para assets estáticos
- Preload de fuentes críticas
- Minificación de CSS/JS en producción
- Cache control: max-age 1y para assets estáticos, 1d para API responses

## 📱 Responsividad
- Mobile (320-767px): 1 columna
- Tablet (768-1023px): 2 columnas
- Desktop (1024-1439px): 3 columnas
- Desktop Large (1440+): 4 columnas
- Navegación: hamburger en móvil, menú horizontal en tablet y escritorio

## 📝 Copywriting Persuasivo
- **Encabezados:** Beneficio claro + urgencia ética
  - "Envío gratis a todo Cuba" (no "Envío gratis")
  - "Paga seguro con tarjeta o billetera digital" (no "Pago seguro")
  - "Entrega en 3-5 días hábiles" (no "Entrega rápida")

- **CTAs:**
  - "Agrega al carrito" → "Reserva tu producto ahora"
  - "Ver detalles" → "Descubre por qué 2,345 clientes lo eligieron"
  - "Ver más" → "Descubre por qué 1,200+ clientes aman este producto"

- **Copy de producto:**
  - Beneficio principal en primera línea
  - Características técnicas secundarias
  - Prueba social: "1,200+ clientes satisfechos"
  - Garantía: "Devolución en 30 días sin costo"
  - Urgencia: "Solo 5 unidades restantes" (real, no falsa)

## 📊 KPIs de Medición
- Tasa de conversión: visitas → compra
- AOV (Average Order Value): valor promedio por pedido
- Tiempo en sitio: duración media de visita
- Carrito abandonado: % de usuarios que abandonan
- Tasa de retorno: clientes que vuelven después de primera compra

## 📊 Experimentos A/B
- CTA color: azul 600 vs naranja 500
- Posición CTA: arriba vs centro de tarjeta
- Copy CTA: "Agregar" vs "Reserva ahora" vs "Compra ya"
- Flujo checkout: 1 paso vs 3 pasos
- Badge stock: visible vs oculto
- Testimonios: mostrados vs escondidos
- Urgencia: "Stock limitado" vs "Oferta por tiempo limitado"
- Recomendaciones: "Comprados juntos" vs "Productos relacionados"