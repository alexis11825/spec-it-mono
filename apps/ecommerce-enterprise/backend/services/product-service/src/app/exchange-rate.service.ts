import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExchangeRate } from './exchange-rate.entity';
import { CurrencyType, DEFAULT_EXCHANGE_RATES } from './currency.types';

@Injectable()
export class ExchangeRateService implements OnModuleInit {
  private readonly logger = new Logger(ExchangeRateService.name);

  constructor(
    @InjectRepository(ExchangeRate)
    private readonly repo: Repository<ExchangeRate>,
  ) {}

  async onModuleInit() {
    await this.seedDefaultRates();
  }

  private async seedDefaultRates(): Promise<void> {
    const count = await this.repo.count();
    if (count > 0) return;

    for (const r of DEFAULT_EXCHANGE_RATES) {
      await this.repo.save({
        fromCurrency: r.from,
        toCurrency: r.to,
        rate: r.rate,
      });
    }
    this.logger.log('Tasas de conversión por defecto insertadas');
  }

  async obtenerTodas(): Promise<ExchangeRate[]> {
    return this.repo.find({ order: { fromCurrency: 'ASC', toCurrency: 'ASC' } });
  }

  async obtenerTasa(from: CurrencyType, to: CurrencyType): Promise<number | null> {
    if (from === to) return 1;
    const rate = await this.repo.findOneBy({ fromCurrency: from, toCurrency: to });
    return rate ? Number(rate.rate) : null;
  }

  async convertir(monto: number, from: CurrencyType, to: CurrencyType): Promise<number> {
    if (from === to) return monto;
    const tasa = await this.obtenerTasa(from, to);
    if (tasa !== null) return Math.round(monto * tasa * 100) / 100;

    // Intentar conversión inversa
    const tasaInversa = await this.obtenerTasa(to, from);
    if (tasaInversa !== null) return Math.round((monto / tasaInversa) * 100) / 100;

    // Intentar vía CUP como puente
    if (from !== CurrencyType.CUP && to !== CurrencyType.CUP) {
      const tasaFromCUP = await this.obtenerTasa(from, CurrencyType.CUP);
      const tasaCUPTo = await this.obtenerTasa(CurrencyType.CUP, to);
      if (tasaFromCUP !== null && tasaCUPTo !== null) {
        const enCUP = monto * tasaFromCUP;
        return Math.round(enCUP * tasaCUPTo * 100) / 100;
      }
    }

    this.logger.warn(`No se encontró tasa de conversión ${from}→${to}`);
    return monto;
  }

  async actualizarTasa(from: CurrencyType, to: CurrencyType, rate: number): Promise<ExchangeRate> {
    const existing = await this.repo.findOneBy({ fromCurrency: from, toCurrency: to });
    if (existing) {
      existing.rate = rate;
      return this.repo.save(existing);
    }
    return this.repo.save({ fromCurrency: from, toCurrency: to, rate });
  }

  async eliminar(id: number): Promise<{ eliminado: boolean }> {
    const resultado = await this.repo.delete(id);
    return { eliminado: (resultado.affected ?? 0) > 0 };
  }
}
