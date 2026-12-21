import { Test, TestingModule } from '@nestjs/testing';
import { ExchangeRateService } from './exchange-rate.service';
import { ExchangeRate } from './exchange-rate.entity';
import { getRepositoryToken } from '@nestjs/typeorm';

const mockRepo = () => ({
  count: jest.fn().mockResolvedValue(1),
  find: jest.fn(),
  findOneBy: jest.fn(),
  save: jest.fn(),
  delete: jest.fn(),
});

describe('ExchangeRateService', () => {
  let service: ExchangeRateService;
  let repo: any;

  beforeEach(async () => {
    repo = mockRepo();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExchangeRateService,
        { provide: getRepositoryToken(ExchangeRate), useValue: repo },
      ],
    }).compile();

    service = module.get(ExchangeRateService);
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  it('obtenerTodas retorna tasas', async () => {
    repo.find.mockResolvedValue([{ fromCurrency: 'CUP', toCurrency: 'USD', rate: 0.0041 }]);
    const result = await service.obtenerTodas();
    expect(result.length).toBe(1);
  });

  it('obtenerTasa retorna null si no existe', async () => {
    repo.findOneBy.mockResolvedValue(null);
    const result = await service.obtenerTasa('CUP' as any, 'EUR' as any);
    expect(result).toBeNull();
  });

  it('obtenerTasa retorna 1 si from === to', async () => {
    const result = await service.obtenerTasa('CUP' as any, 'CUP' as any);
    expect(result).toBe(1);
  });

  it('convertir retorna el monto si no hay tasa', async () => {
    repo.findOneBy.mockResolvedValue(null);
    const result = await service.convertir(100, 'CUP' as any, 'EUR' as any);
    expect(result).toBe(100);
  });

  it('actualizarTasa crea nueva si no existe', async () => {
    repo.findOneBy.mockResolvedValue(null);
    repo.save.mockResolvedValue({ fromCurrency: 'CUP', toCurrency: 'USD', rate: 0.0042 });
    const result = await service.actualizarTasa('CUP' as any, 'USD' as any, 0.0042);
    expect(result.rate).toBe(0.0042);
  });

  it('eliminar retorna eliminado=true cuando borra una fila', async () => {
    repo.delete.mockResolvedValue({ affected: 1 });
    const result = await service.eliminar(4);
    expect(repo.delete).toHaveBeenCalledWith(4);
    expect(result.eliminado).toBe(true);
  });

  it('eliminar retorna eliminado=false cuando la tasa no existe', async () => {
    repo.delete.mockResolvedValue({ affected: 0 });
    const result = await service.eliminar(999);
    expect(result.eliminado).toBe(false);
  });
});
