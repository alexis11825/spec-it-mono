import { Test, TestingModule } from '@nestjs/testing';
import { ExchangeRateController } from './exchange-rate.controller';
import { ExchangeRateService } from './exchange-rate.service';
import { CurrencyType } from './currency.types';

const mockExchangeRateService = () => ({
  obtenerTodas: jest.fn(),
  convertir: jest.fn(),
  actualizarTasa: jest.fn(),
  eliminar: jest.fn(),
});

describe('ExchangeRateController', () => {
  let controller: ExchangeRateController;
  let service: ReturnType<typeof mockExchangeRateService>;

  beforeEach(async () => {
    service = mockExchangeRateService();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ExchangeRateController],
      providers: [
        { provide: ExchangeRateService, useValue: service },
      ],
    }).compile();

    controller = module.get(ExchangeRateController);
  });

  it('debe estar definido', () => expect(controller).toBeDefined());

  describe('obtenerTodas', () => {
    it('retorna todas las tasas de conversión', async () => {
      const tasas = [
        { fromCurrency: 'CUP', toCurrency: 'USD', rate: 1 / 120 },
        { fromCurrency: 'USD', toCurrency: 'CUP', rate: 120 },
      ];
      service.obtenerTodas.mockResolvedValue(tasas);

      const result = await controller.obtenerTodas();

      expect(result).toEqual(tasas);
      expect(service.obtenerTodas).toHaveBeenCalled();
    });

    it('retorna array vacío si no hay tasas', async () => {
      service.obtenerTodas.mockResolvedValue([]);

      const result = await controller.obtenerTodas();

      expect(result).toEqual([]);
    });
  });

  describe('convertir', () => {
    it('convierte un monto entre monedas', async () => {
      service.convertir.mockResolvedValue(0.83);

      const result = await controller.convertir(100, CurrencyType.CUP, CurrencyType.USD);

      expect(result).toEqual({ amount: 100, from: CurrencyType.CUP, to: CurrencyType.USD, result: 0.83 });
      expect(service.convertir).toHaveBeenCalledWith(100, CurrencyType.CUP, CurrencyType.USD);
    });

    it('convierte amount string a número', async () => {
      service.convertir.mockResolvedValue(2400);

      const result = await controller.convertir('100' as any, CurrencyType.USD, CurrencyType.CUP);

      expect(result.amount).toBe(100);
      expect(service.convertir).toHaveBeenCalledWith(100, CurrencyType.USD, CurrencyType.CUP);
    });

    it('retorna el mismo monto si from === to', async () => {
      service.convertir.mockResolvedValue(50);

      const result = await controller.convertir(50, CurrencyType.CUP, CurrencyType.CUP);

      expect(result).toEqual({ amount: 50, from: CurrencyType.CUP, to: CurrencyType.CUP, result: 50 });
    });

    it('maneja conversión MLC a CUP', async () => {
      service.convertir.mockResolvedValue(2400);

      const result = await controller.convertir(100, CurrencyType.MLC, CurrencyType.CUP);

      expect(result.result).toBe(2400);
      expect(service.convertir).toHaveBeenCalledWith(100, CurrencyType.MLC, CurrencyType.CUP);
    });
  });

  describe('actualizarTasa', () => {
    it('crea o actualiza una tasa de conversión', async () => {
      const nuevaTasa = { fromCurrency: CurrencyType.CUP, toCurrency: CurrencyType.USD, rate: 1 / 110 };
      service.actualizarTasa.mockResolvedValue(nuevaTasa);

      const result = await controller.actualizarTasa({
        from: CurrencyType.CUP,
        to: CurrencyType.USD,
        rate: 1 / 110,
      });

      expect(result).toEqual(nuevaTasa);
      expect(service.actualizarTasa).toHaveBeenCalledWith(CurrencyType.CUP, CurrencyType.USD, 1 / 110);
    });

    it('delega correctamente con tasas MLC', async () => {
      const tasaMLC = { fromCurrency: CurrencyType.MLC, toCurrency: CurrencyType.USD, rate: 0.2 };
      service.actualizarTasa.mockResolvedValue(tasaMLC);

      const result = await controller.actualizarTasa({
        from: CurrencyType.MLC,
        to: CurrencyType.USD,
        rate: 0.2,
      });

      expect(result).toEqual(tasaMLC);
      expect(service.actualizarTasa).toHaveBeenCalledWith(CurrencyType.MLC, CurrencyType.USD, 0.2);
    });
  });

  describe('eliminar', () => {
    it('delega al servicio con id numérico', async () => {
      service.eliminar.mockResolvedValue({ eliminado: true });

      const result = await controller.eliminar('4');

      expect(service.eliminar).toHaveBeenCalledWith(4);
      expect(result).toEqual({ eliminado: true });
    });
  });
});
