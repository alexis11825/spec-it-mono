import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as fs from 'fs';
import * as path from 'path';
import { ReconciliationParserService } from './reconciliation-parser.service';

/**
 * Pruebas del parser con el Excel real que envía EnZona
 * (`PC-ISLASOFTTransaction.xlsx` en la raíz del repositorio).
 *
 * El fixture no se fabrica: se lee el archivo tal como llega del proveedor,
 * de modo que cualquier cambio de formato del reporte rompa la prueba.
 */
describe('ReconciliationParserService', () => {
  let service: ReconciliationParserService;

  // `__dirname` es .../backend/src/app/reconciliation → 6 niveles hasta la raíz del monorepo.
  const FIXTURE = path.join(
    __dirname,
    '..',
    '..',
    '..',
    '..',
    '..',
    '..',
    'PC-ISLASOFTTransaction.xlsx',
  );
  const FIXTURE_EXISTS = fs.existsSync(FIXTURE);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ReconciliationParserService],
    }).compile();

    service = module.get<ReconciliationParserService>(ReconciliationParserService);
  });

  describe('parsear con el reporte real de EnZona', () => {
    (FIXTURE_EXISTS ? it : it.skip)('lee el Excel completo y normaliza las columnas', async () => {
      const buffer = fs.readFileSync(FIXTURE);
      const excel = await service.parsear(buffer, 'PC-ISLASOFTTransaction.xlsx');

      // Hay transacciones (el reporte mensual trae decenas de filas)
      expect(excel.filas.length).toBeGreaterThan(0);

      for (const fila of excel.filas) {
        // Monto siempre positivo
        expect(fila.monto).toBeGreaterThan(0);
        // Número de operación EnZona presente
        expect(fila.noOperacion).toBeTruthy();
        // Tipo normalizado conocido
        expect(['pago', 'devolucion', 'desconocido']).toContain(fila.tipoNormalizado);
        // Estado normalizado conocido
        expect(['aceptada', 'fallida', 'pendiente', 'desconocido']).toContain(fila.estadoNormalizado);
        // La fila original se conserva para trazabilidad
        expect(fila.fila).toBeGreaterThan(9);
      }
    });

    (FIXTURE_EXISTS ? it : it.skip)('extrae el orderId de las descripciones "Orden No…"', async () => {
      const buffer = fs.readFileSync(FIXTURE);
      const excel = await service.parsear(buffer, 'PC-ISLASOFTTransaction.xlsx');

      const conOrden = excel.filas.filter((f) => (f.descripcion ?? '').includes('Orden'));
      // El checkout envía `Orden No${id}`; al menos una fila del reporte lo trae
      expect(conOrden.length).toBeGreaterThan(0);
      for (const fila of conOrden) {
        expect(fila.orderId).toBeGreaterThan(0);
      }
    });

    (FIXTURE_EXISTS ? it : it.skip)('interpreta el bloque de resumen (comercio, periodo y totales)', async () => {
      const buffer = fs.readFileSync(FIXTURE);
      const excel = await service.parsear(buffer, 'PC-ISLASOFTTransaction.xlsx');
      const { resumen } = excel;

      expect(resumen.comercio).toBeTruthy();
      expect(resumen.fechaInicio).toBeInstanceOf(Date);
      expect(resumen.fechaFin).toBeInstanceOf(Date);
      expect(resumen.montoTotal).toBeGreaterThan(0);
      expect(resumen.totalDevuelto).toBeGreaterThanOrEqual(0);

      // Coherencia interna del resumen:
      // Monto Total del Excel ≈ suma de montos de las filas de pago
      const sumaPagos = excel.filas
        .filter((f) => f.tipoNormalizado === 'pago')
        .reduce((s, f) => s + f.monto, 0);
      expect(Math.abs(resumen.montoTotal - sumaPagos)).toBeLessThanOrEqual(0.05);
    });

    (FIXTURE_EXISTS ? it : it.skip)('los totales del resumen cuadran con las devoluciones', async () => {
      const buffer = fs.readFileSync(FIXTURE);
      const excel = await service.parsear(buffer, 'PC-ISLASOFTTransaction.xlsx');

      const sumaDevoluciones = excel.filas
        .filter((f) => f.tipoNormalizado === 'devolucion')
        .reduce((s, f) => s + f.monto, 0);
      expect(Math.abs(excel.resumen.totalDevuelto - sumaDevoluciones)).toBeLessThanOrEqual(0.05);
    });
  });

  describe('archivos inválidos', () => {
    it('rechaza un buffer que no es Excel', async () => {
      const basura = Buffer.from('esto no es un xlsx');
      await expect(service.parsear(basura, 'basura.xlsx')).rejects.toThrow(BadRequestException);
    });

    it('rechaza un Excel sin la fila de encabezados de EnZona', async () => {
      // Construye un xlsx válido pero sin las columnas del reporte.
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      const hoja = workbook.addWorksheet('Hoja1');
      hoja.addRow(['Hola', 'mundo']);
      hoja.addRow([1, 2, 3]);
      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

      await expect(service.parsear(buffer, 'sin-encabezado.xlsx')).rejects.toThrow(
        'No se encontró la fila de encabezados',
      );
    });
  });
});