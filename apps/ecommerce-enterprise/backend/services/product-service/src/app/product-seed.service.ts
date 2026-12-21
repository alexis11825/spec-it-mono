import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './product.entity';

@Injectable()
export class ProductSeedService implements OnModuleInit {
  private readonly logger = new Logger(ProductSeedService.name);

  constructor(
    @InjectRepository(Product)
    private readonly repo: Repository<Product>,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    const seedEnabled = this.configService.get<string>('SEED_ENABLED', 'false');
    if (seedEnabled !== 'true') {
      this.logger.log('Seed deshabilitado (SEED_ENABLED != true)');
      return;
    }

    try {
      const count = await this.repo.count();
      if (count > 0) {
        this.logger.log(`Productos ya existen (${count}), saltando seed`);
        return;
      }

      const products = [
        { nombre: 'Café Cubano 100g', descripcion: 'Café de altura tostado oscuro, aroma intenso. Origen: Sierra Maestra.', precio: 350, currency: 'CUP', stock: 200, categoria: 'alimentos', imagen: 'https://images.unsplash.com/photo-1497935586351-b67a49e012bf?w=400', activo: true },
        { nombre: 'Ron Havana Club 7 Años', descripcion: 'Ron añejo premium con notas de vainilla y caramelo.', precio: 2800, currency: 'CUP', stock: 50, categoria: 'bebidas', imagen: 'https://images.unsplash.com/photo-1569529465841-dfecdab7503b?w=400', activo: true },
        { nombre: 'Cigarros Cohiba Robustos', descripcion: 'Caja de 25 cigarros premium. Hechos a mano en Pinar del Río.', precio: 15000, currency: 'CUP', stock: 15, categoria: 'tabaco', imagen: 'https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?w=400', activo: true },
        { nombre: 'Miel de Mayabe 500ml', descripcion: 'Miel pura de abejas. Producción artesanal.', precio: 450, currency: 'CUP', stock: 100, categoria: 'alimentos', imagen: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=400', activo: true },
        { nombre: 'Camiseta Cuba Vintage', descripcion: 'Algodón 100%, diseño retro con bandera cubana.', precio: 1200, currency: 'CUP', stock: 75, categoria: 'ropa', imagen: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=400', activo: true },
        { nombre: 'Chocolate Baracoa 70%', descripcion: 'Chocolate negro premium de cacao cubano.', precio: 280, currency: 'CUP', stock: 150, categoria: 'alimentos', imagen: 'https://images.unsplash.com/photo-1481391319762-47dff72954d9?w=400', activo: true },
      ];

      await this.repo.save(products);
      this.logger.log(`Seed: ${products.length} productos creados`);
    } catch (error) {
      this.logger.warn(`Seed omitido: la tabla 'products' aún no existe o la BD no está disponible.`);
      this.logger.debug(error?.message);
    }
  }
}
