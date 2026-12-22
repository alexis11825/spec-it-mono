import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import ExcelJS from 'exceljs';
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

  describe('normalización y casos borde con libros sintéticos', () => {
    const ENCABEZADOS = [
      'Cliente',
      'Importe',
      'Comisiones',
      'Estado de la operación',
      'Número de operación',
      'Consecutivo',
      'Clase de operación',
      'Detalle',
      'Fecha y hora',
    ];

    async function construir(preparar: (hoja: ExcelJS.Worksheet) => void): Promise<Buffer> {
      const workbook = new ExcelJS.Workbook();
      const hoja = workbook.addWorksheet('Reporte');
      preparar(hoja);
      return Buffer.from(await workbook.xlsx.writeBuffer());
    }

    it('normaliza filas, tipos de celda y el bloque de resumen', async () => {
      const buffer = await construir((hoja) => {
        hoja.addRow(['Comercio', 'Tienda Isla', 'Comercio', 'Otro Comercio']);
        hoja.addRow([
          'Fecha de Inicio',
          '01-11-2026',
          'Fecha de Inicio',
          '05-11-2026',
          'Fecha de Fin',
          '30-11-2026',
        ]);
        hoja.addRow([
          'Total de Operaciones',
          3,
          'Ganancia Neta',
          '1.234,56',
          'Total Devuelto',
          100,
          'Total en Comisiones',
          '5,50',
          'Monto Total',
          '1,234.56',
          'Monto Total',
          999,
          'Pérdidas Totales',
          0,
        ]);
        hoja.addRow([]);
        hoja.addRow(ENCABEZADOS);
        hoja.addRow([
          'Ana',
          150,
          2.5,
          'Aceptada',
          'OP-1',
          'COM-1',
          'Pago con QR',
          'Orden No216',
          new Date(2026, 10, 5, 10, 30, 0),
        ]);
        hoja.addRow([
          'Luis',
          '1.234,56',
          '1,23',
          'Rechazada',
          200,
          { richText: [{ text: 'COM-' }, { text: '2' }] },
          'Devolución',
          'Orden 88',
          '30-11-2026 08:14:46',
        ]);
        hoja.addRow([
          'Pedro',
          500,
          { error: '#DIV/0!' },
          'Pendiente',
          300,
          false,
          'Cobro',
          { text: 'Orden N° 9', hyperlink: 'https://example.com' },
          '2026-11-23',
        ]);
        hoja.addRow([
          '',
          '1,234',
          '',
          'Anulada',
          '400',
          true,
          'Otro',
          '#77',
          'fecha inválida',
        ]);
        hoja.addRow([]);
        hoja.addRow(['Sin monto', null, 1, 'Aceptada', 'OP-5']);
      });

      const excel = await service.parsear(buffer, 'sintetico.xlsx');

      expect(excel.resumen.comercio).toBe('Tienda Isla');
      expect(excel.resumen.fechaInicio).toBeInstanceOf(Date);
      expect(excel.resumen.fechaInicio?.getDate()).toBe(1);
      expect(excel.resumen.fechaFin?.getDate()).toBe(30);
      expect(excel.resumen.operaciones).toBe(3);
      expect(excel.resumen.gananciaNeta).toBeCloseTo(1234.56);
      expect(excel.resumen.totalDevuelto).toBe(100);
      expect(excel.resumen.totalComisiones).toBeCloseTo(5.5);
      expect(excel.resumen.montoTotal).toBeCloseTo(1234.56);

      // La fila vacía y la fila sin monto se descartan; quedan las 4 transacciones.
      expect(excel.filas).toHaveLength(4);
      const [primera, segunda, tercera, cuarta] = excel.filas;

      expect(primera).toMatchObject({
        usuario: 'Ana',
        monto: 150,
        comision: 2.5,
        estado: 'Aceptada',
        estadoNormalizado: 'aceptada',
        noOperacion: 'OP-1',
        noOperacionComercio: 'COM-1',
        tipo: 'Pago con QR',
        tipoNormalizado: 'pago',
        descripcion: 'Orden No216',
        orderId: 216,
      });
      expect(primera.fecha?.getFullYear()).toBe(2026);
      expect(primera.fecha?.getMonth()).toBe(10);
      expect(primera.fecha?.getDate()).toBe(5);

      expect(segunda).toMatchObject({
        monto: 1234.56,
        comision: 1.23,
        estadoNormalizado: 'fallida',
        noOperacionComercio: 'COM-2',
        tipoNormalizado: 'devolucion',
        orderId: 88,
      });
      expect(segunda.fecha?.getDate()).toBe(30);

      expect(tercera).toMatchObject({
        comision: 0,
        estadoNormalizado: 'pendiente',
        noOperacionComercio: 'false',
        tipoNormalizado: 'pago',
        orderId: 9,
      });
      expect(tercera.fecha?.getDate()).toBe(23);

      expect(cuarta).toMatchObject({
        usuario: null,
        monto: 1234,
        comision: 0,
        estadoNormalizado: 'fallida',
        noOperacionComercio: 'true',
        tipoNormalizado: 'desconocido',
        orderId: 77,
        fecha: null,
      });
    });

    it('reconoce encabezados por contenido cuando no coinciden exactamente con los sinónimos', async () => {
      const buffer = await construir((hoja) => {
        hoja.addRow([
          'Usuario Cliente',
          'Monto Total de la Venta',
          'Comisiones Aplicadas',
          'Estado de la Operación Actual',
          'Número de Operación Enzona',
          'Consecutivo de Operación del Mes',
          'Clase de Operación Real',
          'Detalle de la Operación Cliente',
          'Fecha de la Operación Real',
          'abc',
        ]);
        hoja.addRow([
          'Ana',
          '100,50',
          '2',
          'Aprobada',
          'OP-9',
          'COM-9',
          'Pago',
          'sin orden',
          '2026-11-01',
          'x',
        ]);
      });

      const excel = await service.parsear(buffer, 'sinonimos.xlsx');
      expect(excel.filas).toHaveLength(1);
      expect(excel.filas[0]).toMatchObject({
        usuario: 'Ana',
        monto: 100.5,
        estadoNormalizado: 'aceptada',
        noOperacion: 'OP-9',
        orderId: null,
      });
    });

    it('usa el valor de debajo de la etiqueta Comercio si la celda derecha es numérica', async () => {
      const buffer = await construir((hoja) => {
        hoja.addRow(['Comercio', 12345]);
        hoja.addRow(['Mi Comercio']);
        hoja.addRow(ENCABEZADOS);
        hoja.addRow(['Ana', 10, 0, 'Aceptada', 'OP-1', 'COM-1', 'Pago', 'sin orden', '2026-11-01']);
      });

      const excel = await service.parsear(buffer, 'comercio-debajo.xlsx');
      expect(excel.resumen.comercio).toBe('Mi Comercio');
    });

    it('deduce el periodo de las fechas de las filas si el resumen no las trae', async () => {
      const buffer = await construir((hoja) => {
        hoja.addRow(ENCABEZADOS);
        hoja.addRow(['Ana', 10, 0, 'Aceptada', 'OP-1', 'COM-1', 'Pago', 'sin orden', '2026-11-20']);
        hoja.addRow(['Luis', 20, 0, 'Aceptada', 'OP-2', 'COM-2', 'Pago', 'sin orden', '2026-11-03']);
        hoja.addRow(['Sin fecha', 30, 0, 'Aceptada', 'OP-3', 'COM-3', 'Pago', 'sin orden', '']);
      });

      const excel = await service.parsear(buffer, 'fechas-filas.xlsx');
      expect(excel.resumen.fechaInicio?.getDate()).toBe(3);
      expect(excel.resumen.fechaFin?.getDate()).toBe(20);
    });

    it('interpreta variantes de estado, tipo y montos con separadores', async () => {
      const buffer = await construir((hoja) => {
        hoja.addRow(ENCABEZADOS);
        hoja.addRow(['A', '1,23', '-50', 'Aprobada', '1', '', 'Pago', '123', '01-11-2026']);
        hoja.addRow(['B', '1,234', '0', 'Fallida', '2', '', 'Reversa', 'Orden 7', '02-11-2026']);
        hoja.addRow(['C', '1.234,56', '0', 'Cancelada', '3', '', 'Cobro', 'Orden 8', '03-11-2026']);
        hoja.addRow(['D', 'abc', '0', 'En curso', '4', '', '', 'Orden 9', '04-11-2026']);
        hoja.addRow(['E', 0, 0, 'Procesando', '5', '', '', 'x', '05-11-2026']);
        hoja.addRow(['F', 10, 0, null, '6', '', null, null, null]);
      });

      const excel = await service.parsear(buffer, 'variantes.xlsx');
      const [a, b, c, d, e] = excel.filas;
      expect(a).toMatchObject({ monto: 1.23, comision: -50, estadoNormalizado: 'aceptada', tipoNormalizado: 'pago', orderId: 123 });
      expect(b).toMatchObject({ monto: 1234, estadoNormalizado: 'fallida', tipoNormalizado: 'devolucion', orderId: 7 });
      expect(c).toMatchObject({ monto: 1234.56, estadoNormalizado: 'fallida', tipoNormalizado: 'pago', orderId: 8 });
      expect(d).toMatchObject({ monto: 0, estadoNormalizado: 'pendiente' });
      expect(e).toMatchObject({ estadoNormalizado: 'desconocido', tipoNormalizado: 'desconocido', fecha: null, orderId: null });
      // La fila con monto 'abc' no es numérica y se descarta: quedan 5 transacciones.
      expect(excel.filas).toHaveLength(5);
      expect(excel.filas.map((r) => r.usuario)).toEqual(['A', 'B', 'C', 'E', 'F']);
    });

    it('rechaza un Excel con encabezado incompleto', async () => {
      const buffer = await construir((hoja) => {
        hoja.addRow(['Cliente', 'Importe', 'Comisiones', 'Estado', 'Descripción']);
        hoja.addRow(['Ana', 10, 0, 'Aceptada', 'x']);
      });
      await expect(service.parsear(buffer, 'incompleto.xlsx')).rejects.toThrow(
        'No se encontró la fila de encabezados',
      );
    });

    it('rechaza un Excel sin transacciones tras el encabezado', async () => {
      const buffer = await construir((hoja) => {
        hoja.addRow(ENCABEZADOS);
        hoja.addRow([]);
        hoja.addRow(['Solo texto', null, null, null, null, null, null, null, null]);
      });
      await expect(service.parsear(buffer, 'vacio.xlsx')).rejects.toThrow('no contiene transacciones');
    });
  });
});