import { Injectable, BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfiguracionTienda } from '../config/config.entity';

@Injectable()
export class ConfigService {
  private readonly repo: Repository<ConfiguracionTienda>;
  private readonly logger = new Logger(ConfigService.name);

  constructor(@InjectRepository(ConfiguracionTienda) repo: Repository<ConfiguracionTienda>) {
    this.repo = repo;
  }

  /**
   * Devuelve la configuración activa; si no existe (tabla vacía) crea la fila
   * por defecto para que el panel admin pueda editarla sin 404.
   */
  async findOneActivo(): Promise<ConfiguracionTienda> {
    let config = await this.repo.findOneBy({ activo: true });
    if (!config) {
      config = this.repo.create({
        nombre: 'Mi Tienda',
        monedaPredeterminada: 'CUP',
        impuestoDefault: 0,
        provinciasConImpuesto: [],
        costosEnvioPorProvincia: {},
        metodosPagoActivos: [],
        activo: true,
      });
      config = await this.repo.save(config);
      this.logger.log(`Configuración de tienda por defecto creada (id=${config.id})`);
    }
    return config;
  }

  async actualizar(id: number, datos: Partial<ConfiguracionTienda>): Promise<ConfiguracionTienda> {
    const config = await this.repo.findOneBy({ id });
    if (!config) {
      throw new NotFoundException(`Configuración #${id} no encontrada`);
    }

    // Validar que al menos nombre viene
    if (!datos.nombre) {
      throw new BadRequestException('El nombre es obligatorio');
    }

    Object.assign(config, datos);
    return this.repo.save(config);
  }

  /** Actualiza la configuración activa (sin depender de un id hardcodeado) */
  async actualizarActivo(datos: Partial<ConfiguracionTienda>): Promise<ConfiguracionTienda> {
    const config = await this.findOneActivo();

    if (!datos.nombre) {
      throw new BadRequestException('El nombre es obligatorio');
    }

    Object.assign(config, datos);
    return this.repo.save(config);
  }

  async activarMetodoPago(metodoId: string): Promise<ConfiguracionTienda> {
    const config = await this.findOneActivo();
    const metodos = config.metodosPagoActivos || [];
    if (!metodos.includes(metodoId)) {
      metodos.push(metodoId);
      config.metodosPagoActivos = metodos;
      return this.repo.save(config);
    }
    return config;
  }

  async desactivarMetodoPago(metodoId: string): Promise<ConfiguracionTienda> {
    const config = await this.findOneActivo();
    const metodos = config.metodosPagoActivos || [];
    config.metodosPagoActivos = metodos.filter((m: string) => m !== metodoId);
    return this.repo.save(config);
  }
}