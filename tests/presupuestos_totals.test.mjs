import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// Loader ESM mínimo para cargar módulos ESM .js de frontend/ bajo package.json "type": "commonjs"
const esmFrontendHook = `
export async function resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && specifier.includes('?')) {
        const clean = specifier.split('?')[0];
        return nextResolve(clean, context);
    }
    return nextResolve(specifier, context);
}
export async function load(url, context, nextLoad) {
    if (url.includes('/frontend/js/') && url.endsWith('.js')) {
        return nextLoad(url, { ...context, format: 'module' });
    }
    return nextLoad(url, context);
}
`;
register(`data:text/javascript,${encodeURIComponent(esmFrontendHook)}`);

const {
    stripProductApplication,
    numeroALetras,
    calculateBudgetTotals
} = await import('../frontend/js/views/presupuestos/totals.js');

const {
    getClasicoMecanicOSHTML,
    getModernoFacturaLlamaHTML,
    getEleganteEjecutivoHTML,
    getCompactoOrdenHTML
} = await import('../frontend/js/views/presupuestos/print_templates.js');

describe('presupuestos/totals.js', () => {
    describe('calculateBudgetTotals', () => {
        test('caso vacío devuelve totales en 0', () => {
            const res = calculateBudgetTotals({});
            assert.equal(res.totals.sumProducts, 0);
            assert.equal(res.totals.sumLabor, 0);
            assert.equal(res.totals.subtotal, 0);
            assert.equal(res.totals.discount, 0);
            assert.equal(res.totals.netSubtotal, 0);
            assert.equal(res.totals.iva, 0);
            assert.equal(res.totals.retVal, 0);
            assert.equal(res.totals.percVal, 0);
            assert.equal(res.totals.grandTotal, 0);
        });

        test('productos + mano de obra con mostrar_iva_presupuesto: "si" y precios sin IVA', () => {
            const res = calculateBudgetTotals({
                budget: { '% Impuesto': 0.13 },
                products: [
                    { Descripcion: 'Filtro de aceite', Cantidad: 2, PrecioUnitario: 25 }
                ],
                labor: [
                    { Descripcion: 'Cambio de aceite', Cantidad: 1, PrecioUnitario: 50 }
                ],
                ws: { mostrar_iva_presupuesto: 'si', features: { precios_con_iva: false } },
                client: {},
                db: {}
            });

            assert.equal(res.totals.sumProducts, 50);
            assert.equal(res.totals.sumLabor, 50);
            assert.equal(res.totals.subtotal, 100);
            assert.equal(res.totals.netSubtotal, 100);
            assert.equal(res.totals.iva, 13);
            assert.equal(res.totals.grandTotal, 113);
        });

        test('productos + mano de obra con precios_con_iva: true y mostrar_iva_presupuesto: "si" vs "no"', () => {
            const items = {
                budget: { '% Impuesto': 0.13 },
                products: [{ Descripcion: 'Bujía', Cantidad: 2, PrecioUnitario: 28.25 }], // 56.50 con IVA
                labor: [{ Descripcion: 'Afinado', Cantidad: 1, PrecioUnitario: 56.50 }], // 56.50 con IVA -> total 113.00
                client: {},
                db: {}
            };

            const conIvaDesglosado = calculateBudgetTotals({
                ...items,
                ws: { mostrar_iva_presupuesto: 'si', features: { precios_con_iva: true } }
            });
            assert.equal(conIvaDesglosado.totals.subtotal, 100);
            assert.equal(conIvaDesglosado.totals.iva, 13);
            assert.equal(conIvaDesglosado.totals.grandTotal, 113);

            const sinMostrarIva = calculateBudgetTotals({
                ...items,
                ws: { mostrar_iva_presupuesto: 'no', features: { precios_con_iva: true } }
            });
            assert.equal(sinMostrarIva.totals.subtotal, 113);
            assert.equal(sinMostrarIva.totals.iva, 0);
            assert.equal(sinMostrarIva.totals.grandTotal, 113);
        });

        test('descuentos por ítem y descuento global prorrateado sin fuga de centavos', () => {
            const res = calculateBudgetTotals({
                budget: { '% Impuesto': 0.13, Descuento: 10 },
                products: [
                    { Descripcion: 'Pastillas', Cantidad: 1, PrecioUnitario: 60, Descuento: 5 }
                ],
                labor: [
                    { Descripcion: 'Instalación frenos', Cantidad: 1, PrecioUnitario: 45, Descuento: 0 }
                ],
                ws: { mostrar_iva_presupuesto: 'si', features: { precios_con_iva: false } },
                client: {},
                db: {}
            });

            // rawSubtotal = 105; itemDisc = 5; globalDisc = 10 -> total discount = 15; net = 90
            assert.equal(res.totals.subtotal, 105);
            assert.equal(res.totals.discount, 15);
            assert.equal(res.totals.netSubtotal, 90);
            assert.equal(res.totals.iva, 11.7);
            assert.equal(res.totals.grandTotal, 101.7);
        });

        test('retención 1% (Gran Contribuyente con base >= $100) y percepción 1%', () => {
            const conRetencion = calculateBudgetTotals({
                budget: { '% Impuesto': 0.13 },
                products: [{ Descripcion: 'Alternador', Cantidad: 1, PrecioUnitario: 200 }],
                labor: [],
                ws: { mostrar_iva_presupuesto: 'si', features: { precios_con_iva: false } },
                client: { 'Categoría Contribuyente': 'GRANDE', AplicaRetencion: 0.01 },
                db: {}
            });
            assert.equal(conRetencion.totals.taxBase, 200);
            assert.equal(conRetencion.totals.iva, 26);
            assert.equal(conRetencion.totals.retVal, 2);
            assert.equal(conRetencion.totals.percVal, 0);
            assert.equal(conRetencion.totals.grandTotal, 224);

            const conPercepcion = calculateBudgetTotals({
                budget: { '% Impuesto': 0.13 },
                products: [{ Descripcion: 'Alternador', Cantidad: 1, PrecioUnitario: 200 }],
                labor: [],
                ws: { mostrar_iva_presupuesto: 'si', features: { precios_con_iva: false } },
                client: { AplicaPercepcion: 0.01 },
                db: {}
            });
            assert.equal(conPercepcion.totals.percVal, 2);
            assert.equal(conPercepcion.totals.retVal, 0);
            assert.equal(conPercepcion.totals.grandTotal, 228);
        });
    });

    describe('numeroALetras', () => {
        test('convierte 0, enteros, centavos y miles correctamente', () => {
            assert.equal(numeroALetras(0), 'CERO CON 00/100 DÓLARES');
            assert.equal(numeroALetras(100), 'CIEN CON 00/100 DÓLARES');
            assert.equal(numeroALetras(25), 'VEINTICINCO CON 00/100 DÓLARES');
            assert.equal(numeroALetras(123.45), 'CIENTO VEINTITRES CON 45/100 DÓLARES');
            assert.equal(numeroALetras(50.05), 'CINCUENTA CON 05/100 DÓLARES');
            assert.equal(numeroALetras(1000), 'MIL CON 00/100 DÓLARES');
            assert.equal(numeroALetras(2540.75), 'DOS MIL QUINIENTOS CUARENTA CON 75/100 DÓLARES');
        });
    });

    describe('stripProductApplication', () => {
        test('limpia el sufijo de aplicación cuando coincide (case-insensitive)', () => {
            const prod = { 'Aplicación': 'Toyota Corolla 2018' };
            assert.equal(
                stripProductApplication('Filtro de aire TOYOTA COROLLA 2018', prod),
                'Filtro de aire'
            );
        });

        test('mantiene la descripción intacta si no coincide o no hay aplicación', () => {
            assert.equal(
                stripProductApplication('Aceite 5W-30 Sintético', { 'Aplicación': 'Honda Civic' }),
                'Aceite 5W-30 Sintético'
            );
            assert.equal(stripProductApplication('Aceite 5W-30', null), 'Aceite 5W-30');
            assert.equal(stripProductApplication('', { 'Aplicación': 'Honda' }), '');
        });
    });
});

describe('presupuestos/print_templates.js', () => {
    const ws = {
        nombre: 'Taller Automotriz El Progreso S.A. de C.V.',
        nombre_comercial: 'Taller El Progreso',
        direccion: 'Col. Escalón, San Salvador',
        municipio: 'San Salvador',
        departamento: 'San Salvador',
        pais: 'El Salvador',
        telefono: '2222-3333',
        correo: 'contacto@elprogreso.sv',
        nit: '0614-010190-101-0',
        nrc: '123456-7',
        actividad_economica: 'Mantenimiento y reparación de vehículos',
        mostrar_iva_presupuesto: 'si',
        features: { precios_con_iva: false }
    };
    const budget = {
        'ID Presupuesto': 'PRE-1001',
        Nombre: 'Carlos Mendoza',
        Fecha: '2026-05-15T10:30:00',
        '% Impuesto': 0.13,
        Orden_Compra: 'OC-55',
        Kilometraje: '85,000 km',
        Observaciones: 'Revisión general programada'
    };
    const client = {
        Nombre: 'Carlos Mendoza',
        'Num Doc': '01234567-8',
        'Telefono 1 ': '7777-8888',
        Direccion: 'Santa Tecla, La Libertad',
        Correo: 'carlos@example.com'
    };
    const vehicle = {
        Marca: 'Toyota',
        Modelo: 'Hilux',
        Año: '2022',
        Placas: 'P123-456',
        Color: 'Blanco'
    };

    const calc = calculateBudgetTotals({
        budget,
        products: [{ Descripcion: 'Filtro de aceite OEM', Cantidad: 1, PrecioUnitario: 20 }],
        labor: [{ Descripcion: 'Mantenimiento preventivo', Cantidad: 1, PrecioUnitario: 80 }],
        ws,
        client,
        db: {}
    });

    const args = [
        ws,
        budget,
        client,
        vehicle,
        calc.items.products,
        calc.items.labor,
        calc.totals.subtotal,
        calc.totals.iva,
        calc.totals.retVal,
        calc.totals.percVal,
        calc.totals.grandTotal,
        calc.totals.sumProducts,
        calc.totals.sumLabor,
        calc.totals.discount,
        {
            mostrarIva: calc.config.mostrarIva,
            taxRate: calc.config.taxRate,
            preciosConIva: calc.config.preciosConIva
        }
    ];

    const templates = [
        ['getClasicoMecanicOSHTML', getClasicoMecanicOSHTML],
        ['getModernoFacturaLlamaHTML', getModernoFacturaLlamaHTML],
        ['getEleganteEjecutivoHTML', getEleganteEjecutivoHTML],
        ['getCompactoOrdenHTML', getCompactoOrdenHTML]
    ];

    for (const [name, fn] of templates) {
        test(`${name} renderiza HTML válido con taller, cliente y totales sin NaN ni undefined`, () => {
            const htmlOut = String(fn(...args));
            assert.ok(htmlOut.length > 500, `${name} debería generar HTML sustancial`);
            assert.match(htmlOut, /<!DOCTYPE html>/i);
            assert.match(htmlOut, /<\/html>/i);
            assert.ok(
                htmlOut.includes(ws.nombre_comercial) || htmlOut.includes(ws.nombre),
                `${name} debe incluir el nombre del taller`
            );
            assert.ok(htmlOut.includes(client.Nombre), `${name} debe incluir el nombre del cliente`);
            assert.ok(htmlOut.includes('113.00'), `${name} debe incluir el gran total 113.00`);
            assert.equal(/\bNaN\b/.test(htmlOut), false, `${name} no debe contener NaN`);
            assert.equal(/\bundefined\b/.test(htmlOut), false, `${name} no debe contener undefined literal`);
        });
    }
});
