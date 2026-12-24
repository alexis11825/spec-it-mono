import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';
import * as bcrypt from 'bcrypt';
import { getRequiredEnv } from '../common/env.util';

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SeedService no debe ejecutarse en entorno de producción');
    }
    const count = await this.userRepo.count();
    if (count > 0) {
      this.logger.log(`Usuarios ya existen (${count}), saltando seed`);
      return;
    }

    const saltRounds = 10;
    const password = getRequiredEnv('SEED_USER_PASSWORD');
    const passwordHash = await bcrypt.hash(password, saltRounds);

    const users = [
      this.userRepo.create({ nombre: 'Administrador', email: 'admin@tienda.com', passwordHash, rol: 'admin', activo: true, emailVerificado: true, mfaEnabled: true }),
      this.userRepo.create({ nombre: 'Usuario Demo', email: 'user@tienda.com', passwordHash, rol: 'customer', activo: true, emailVerificado: true }),
      this.userRepo.create({ nombre: 'María García', email: 'maria@tienda.com', passwordHash, rol: 'customer', activo: true, emailVerificado: true }),
    ];

    await this.userRepo.save(users);
    this.logger.log(`Seed: ${users.length} usuarios creados (bcrypt)`);
  }
}
