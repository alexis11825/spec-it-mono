import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PickupLocation } from './pickup-location.entity';

@Injectable()
export class PickupLocationService {
  constructor(
    @InjectRepository(PickupLocation)
    private readonly repo: Repository<PickupLocation>,
  ) {}

  async obtenerActivos(): Promise<PickupLocation[]> {
    return this.repo.find({ where: { activo: true }, order: { provincia: 'ASC', municipio: 'ASC', nombre: 'ASC' } });
  }

  async obtenerTodos(): Promise<PickupLocation[]> {
    return this.repo.find({ order: { provincia: 'ASC', municipio: 'ASC', nombre: 'ASC' } });
  }

  async obtenerPorId(id: number): Promise<PickupLocation | null> {
    return this.repo.findOne({ where: { id } });
  }

  async crear(dto: Partial<PickupLocation>): Promise<PickupLocation> {
    const loc = this.repo.create(dto);
    return this.repo.save(loc);
  }

  async actualizar(id: number, dto: Partial<PickupLocation>): Promise<PickupLocation> {
    await this.repo.update(id, dto);
    return this.obtenerPorId(id) as Promise<PickupLocation>;
  }

  async desactivar(id: number): Promise<void> {
    await this.repo.update(id, { activo: false });
  }
}
