import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ShippingZone } from './shipping-zone.entity';
import { ShippingLocalidad } from './shipping-localidad.entity';

/** Resultado de cotizar el envío de una provincia (y localidad opcional). */
export interface CotizacionEnvio {
  zona: string | null;
  /** Nombre del pueblo que resolvió la tarifa, o null si se resolvió por zona. */
  localidad: string | null;
  costo: number;
  envioGratis: boolean;
  metodosEnvio: string[];
}

@Injectable()
export class ShippingZonesService {
  private readonly logger = new Logger(ShippingZonesService.name);

  constructor(
    @InjectRepository(ShippingZone)
    private readonly repo: Repository<ShippingZone>,
    @InjectRepository(ShippingLocalidad)
    private readonly localidadesRepo: Repository<ShippingLocalidad>,
  ) {}

  async listar(incluirInactivas = false): Promise<ShippingZone[]> {
    return this.repo.find({
      where: incluirInactivas ? {} : { activo: true },
      order: { nombre: 'ASC' },
    });
  }

  async obtener(id: number): Promise<ShippingZone> {
    const zona = await this.repo.findOneBy({ id });
    if (!zona) throw new NotFoundException(`Zona de envío #${id} no encontrada`);
    return zona;
  }

  async crear(datos: Partial<ShippingZone>): Promise<ShippingZone> {
    this.validar(datos);
    const zona = this.repo.create(datos);
    return this.repo.save(zona);
  }

  async actualizar(id: number, datos: Partial<ShippingZone>): Promise<ShippingZone> {
    const zona = await this.obtener(id);
    // El gateway no aplica ValidationPipe global en los proxies, así que se
    // valida el estado resultante y no sólo el payload recibido.
    this.validar({ ...zona, ...datos });
    Object.assign(zona, datos);
    return this.repo.save(zona);
  }

  async eliminar(id: number): Promise<void> {
    const zona = await this.obtener(id);
    await this.repo.remove(zona);
  }

  async cambiarActivo(id: number, activo: boolean): Promise<ShippingZone> {
    const zona = await this.obtener(id);
    zona.activo = activo;
    return this.repo.save(zona);
  }

  // ─── Localidades (pueblos con tarifa propia) ─────────────

  /**
   * Lista localidades activas, opcionalmente filtradas por provincia.
   * El checkout la usa (pública) para poblar el selector de pueblo cuando la
   * provincia tiene localidades configuradas.
   */
  async listarLocalidades(provincia?: string, incluirInactivas = false): Promise<ShippingLocalidad[]> {
    const where: Record<string, unknown> = incluirInactivas ? {} : { activo: true };
    if (provincia && provincia.trim()) {
      where['provincia'] = provincia.trim();
    }
    return this.localidadesRepo.find({
      where,
      order: { nombre: 'ASC' },
    });
  }

  async obtenerLocalidad(id: number): Promise<ShippingLocalidad> {
    const localidad = await this.localidadesRepo.findOneBy({ id });
    if (!localidad) throw new NotFoundException(`Localidad de envío #${id} no encontrada`);
    return localidad;
  }

  async crearLocalidad(datos: Partial<ShippingLocalidad>): Promise<ShippingLocalidad> {
    this.validarLocalidad(datos);
    // Sin 'activo' en el payload se crea activa (mismo comportamiento que el default de la columna).
    const { activo = true, ...rest } = datos;
    const localidad = this.localidadesRepo.create({ ...rest, activo });
    return this.localidadesRepo.save(localidad);
  }

  async actualizarLocalidad(id: number, datos: Partial<ShippingLocalidad>): Promise<ShippingLocalidad> {
    const localidad = await this.obtenerLocalidad(id);
    this.validarLocalidad({ ...localidad, ...datos });
    Object.assign(localidad, datos);
    return this.localidadesRepo.save(localidad);
  }

  async eliminarLocalidad(id: number): Promise<void> {
    const localidad = await this.obtenerLocalidad(id);
    await this.localidadesRepo.remove(localidad);
  }

  /**
   * Cotiza el envío para una provincia, subtotal y peso opcional.
   *
   * Orden de resolución:
   * 1. Localidad activa que coincida con provincia + municipio: aplica su
   *    `tarifa_fija` (los métodos y el umbral de envío gratis se heredan de
   *    la zona de la provincia).
   * 2. Zona activa que contenga la provincia: `tarifa_fija + tarifa_por_kg * peso`.
   * 3. Ninguna: costo 0 (el checkout sigue usable y el admin ve el hueco).
   */
  async cotizar(
    provincia: string,
    subtotal: number,
    pesoKg = 0,
    municipio?: string,
  ): Promise<CotizacionEnvio> {
    const zonas = await this.listar();
    const provinciaNormalizada = this.normalizar(provincia);

    const zona = zonas.find(z =>
      (z.provincias ?? []).some(p => this.normalizar(p) === provinciaNormalizada),
    );

    // 1) Localidad: solo si el checkout envió un municipio/pueblo y coincide.
    // El checkout envía el pueblo elegido en el campo `municipio`, por eso se
    // compara contra `nombre`; se acepta también la columna `municipio` para
    // datos donde el pueblo se haya registrado allí.
    if (municipio && municipio.trim()) {
      const valorNormalizado = this.normalizar(municipio);
      const localidadesActivas = await this.localidadesRepo.find({ where: { activo: true } });
      const deLaProvincia = localidadesActivas.filter(
        l => this.normalizar(l.provincia) === provinciaNormalizada,
      );
      const localidad =
        deLaProvincia.find(l => this.normalizar(l.nombre) === valorNormalizado) ??
        deLaProvincia.find(l => this.normalizar(l.municipio) === valorNormalizado);
      if (localidad) {
        const metodosEnvio = zona?.metodosEnvio ?? [];
        const umbralGratis =
          zona?.envioGratisDesde === null || zona?.envioGratisDesde === undefined
            ? null
            : Number(zona.envioGratisDesde);

        if (umbralGratis !== null && subtotal >= umbralGratis) {
          return {
            zona: localidad.nombre,
            localidad: localidad.nombre,
            costo: 0,
            envioGratis: true,
            metodosEnvio,
          };
        }

        const costo = Number(localidad.tarifaFija);
        return {
          zona: localidad.nombre,
          localidad: localidad.nombre,
          costo: Math.round(costo * 100) / 100,
          envioGratis: false,
          metodosEnvio,
        };
      }
    }

    // 2) Zona provincial (lógica original).
    if (!zona) {
      return { zona: null, localidad: null, costo: 0, envioGratis: false, metodosEnvio: [] };
    }

    const metodosEnvio = zona.metodosEnvio ?? [];
    const umbralGratis = zona.envioGratisDesde === null ? null : Number(zona.envioGratisDesde);

    if (umbralGratis !== null && subtotal >= umbralGratis) {
      return { zona: zona.nombre, localidad: null, costo: 0, envioGratis: true, metodosEnvio };
    }

    const tarifaPorKg = zona.tarifaPorKg === null ? 0 : Number(zona.tarifaPorKg);
    const costo = Number(zona.tarifaFija) + tarifaPorKg * pesoKg;

    return {
      zona: zona.nombre,
      localidad: null,
      costo: Math.round(costo * 100) / 100,
      envioGratis: false,
      metodosEnvio,
    };
  }

  private validar(datos: Partial<ShippingZone>): void {
    if (!datos.nombre || !String(datos.nombre).trim()) {
      throw new BadRequestException('El nombre de la zona es obligatorio');
    }
    if (datos.tarifaFija !== undefined && Number(datos.tarifaFija) < 0) {
      throw new BadRequestException('La tarifa fija no puede ser negativa');
    }
    if (datos.tarifaPorKg !== undefined && datos.tarifaPorKg !== null && Number(datos.tarifaPorKg) < 0) {
      throw new BadRequestException('La tarifa por kg no puede ser negativa');
    }
    if (datos.envioGratisDesde !== undefined && datos.envioGratisDesde !== null && Number(datos.envioGratisDesde) < 0) {
      throw new BadRequestException('El monto de envío gratis no puede ser negativo');
    }
  }

  private validarLocalidad(datos: Partial<ShippingLocalidad>): void {
    if (!datos.provincia || !String(datos.provincia).trim()) {
      throw new BadRequestException('La provincia de la localidad es obligatoria');
    }
    if (!datos.municipio || !String(datos.municipio).trim()) {
      throw new BadRequestException('El municipio de la localidad es obligatorio');
    }
    if (!datos.nombre || !String(datos.nombre).trim()) {
      throw new BadRequestException('El nombre del pueblo es obligatorio');
    }
    if (datos.tarifaFija === undefined || datos.tarifaFija === null || Number(datos.tarifaFija) < 0) {
      throw new BadRequestException('La tarifa fija de la localidad es obligatoria y no puede ser negativa');
    }
  }

  private normalizar(valor: string): string {
    return String(valor ?? '').trim().toLowerCase();
  }
}
