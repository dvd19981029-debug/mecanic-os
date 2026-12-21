import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIEWS_DIR = path.resolve(__dirname, '../frontend/js/views');
const PRESUPUESTOS_FILE = path.join(VIEWS_DIR, 'presupuestos.js');
const PRESUPUESTOS_SUBDIR = path.join(VIEWS_DIR, 'presupuestos');

// Loader ESM mínimo:
// 1. Limpia query strings ?v=... en imports relativos.
// 2. Carga frontend/js/**/*.js como ES modules.
// 3. Sustituye frontend/app.js por un stub puro sin DOM ni Firebase real.
const esmHook = `
export async function resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && specifier.includes('?')) {
        const clean = specifier.split('?')[0];
        return nextResolve(clean, context);
    }
    return nextResolve(specifier, context);
}
export async function load(url, context, nextLoad) {
    if (url.endsWith('/frontend/app.js')) {
        return {
            format: 'module',
            shortCircuit: true,
            source: \`
                export function getDatabase() { return {}; }
                export function saveDatabase() {}
                export function getActiveUser() { return null; }
                export function getWorkshopConfig() { return {}; }
                export function getBudgetGrandTotal() { return 0; }
                export function getSecureDteConfig() { return {}; }
            \`
        };
    }
    if (url.includes('/frontend/js/') && url.endsWith('.js')) {
        return nextLoad(url, { ...context, format: 'module' });
    }
    return nextLoad(url, context);
}
`;
register(`data:text/javascript,${encodeURIComponent(esmHook)}`);

const presupuestosMod = await import('../frontend/js/views/presupuestos.js');
const { buildBudgetPdfName } = await import('../frontend/js/views/presupuestos/pdf_export.js');

describe('presupuestos.js - exportaciones públicas', () => {
    const expectedExports = [
        'renderPresupuestos',
        'calculateBudgetTotals',
        'renderBudgetEditor',
        'getBudgetFullHtml',
        'exportBudgetPDF',
        'downloadBudgetPdf',
        'openBulkBudgetEmailModal',
        'openSendBudgetEmailModal'
    ];

    test('expone las 8 funciones públicas esperadas', () => {
        for (const name of expectedExports) {
            assert.equal(
                typeof presupuestosMod[name],
                'function',
                `Se esperaba que "${name}" fuera una función exportada por presupuestos.js`
            );
        }
    });
});

describe('presupuestos/pdf_export.js - buildBudgetPdfName', () => {
    test('incluye N_Equipo, Correlativo e ID Presupuesto cuando todos existen', () => {
        const db = {
            vehiculos: [
                { ID_Vehiculo: 'VEH-1', Placas: 'P123-456', N_Equipo: 'EQ 04' }
            ]
        };
        const budget = {
            ID_Vehiculo: 'VEH-1',
            Correlativo: 'CORR-2026-001',
            'ID Presupuesto': 'PRES-CS-1001'
        };
        assert.equal(buildBudgetPdfName(db, budget), 'EQ_04-CORR-2026-001-PRES-CS-1001.pdf');
    });

    test('sanitiza espacios y caracteres especiales en N_Equipo, correlativo e ID', () => {
        const db = {
            vehiculos: [
                { ID_Vehiculo: 'VEH-2', Placas: 'P999-888', N_Equipo: '  Camión #12 / Norte!  ' }
            ]
        };
        const budget = {
            Placas: 'P999-888',
            Correlativo: '  COT / 45 (José & Cía)  ',
            'ID Presupuesto': 'PRES #77/2026'
        };
        assert.equal(buildBudgetPdfName(db, budget), 'Cami_n_12_Norte-COT_45_Jos_C_a-PRES_77_2026.pdf');
    });

    test('funciona sin correlativo y sin vehículo/equipo asociado', () => {
        const db = { vehiculos: [] };
        const budget = {
            'ID Presupuesto': 'PRES-CS-9002'
        };
        assert.equal(buildBudgetPdfName(db, budget), 'PRES-CS-9002.pdf');
    });

    test('funciona con equipo por coincidencia de placas y sin correlativo', () => {
        const db = {
            vehiculos: [
                { ID_Vehiculo: 'VEH-3', Placas: 'C-55100', N_Equipo: 'BUS-09' }
            ]
        };
        const budget = {
            Placas: 'C-55100',
            Correlativo: '',
            'ID Presupuesto': 'PRES-CS-3005'
        };
        assert.equal(buildBudgetPdfName(db, budget), 'BUS-09-PRES-CS-3005.pdf');
    });
});

describe('Grafo de imports de presupuestos - cero dependencias circulares', () => {
    function getRelativeImports(filePath) {
        const src = fs.readFileSync(filePath, 'utf8');
        const dir = path.dirname(filePath);
        const specs = new Set();

        const staticRe = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+)['"](\.\.?\/[^'"]+)['"]/g;
        const dynamicRe = /import\s*\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)/g;

        for (const re of [staticRe, dynamicRe]) {
            for (const match of src.matchAll(re)) {
                const clean = match[1].split('?')[0].split('#')[0];
                specs.add(path.resolve(dir, clean));
            }
        }
        return [...specs];
    }

    test('no existen ciclos entre presupuestos.js y frontend/js/views/presupuestos/*.js', () => {
        const subFiles = fs.readdirSync(PRESUPUESTOS_SUBDIR)
            .filter(f => f.endsWith('.js'))
            .map(f => path.join(PRESUPUESTOS_SUBDIR, f));

        const scopeFiles = new Set([PRESUPUESTOS_FILE, ...subFiles]);
        const graph = new Map();
        for (const file of scopeFiles) {
            const deps = getRelativeImports(file).filter(dep => scopeFiles.has(dep));
            graph.set(file, deps);
        }

        // DFS de 3 colores: 0 = no visitado, 1 = en pila, 2 = completado
        const state = new Map();
        const cycles = [];

        function dfs(node, trail) {
            state.set(node, 1);
            for (const next of graph.get(node) || []) {
                const st = state.get(next) || 0;
                if (st === 1) {
                    const idx = trail.indexOf(next);
                    const cyclePath = [...trail.slice(idx), next].map(p => path.relative(VIEWS_DIR, p));
                    cycles.push(cyclePath.join(' -> '));
                } else if (st === 0) {
                    dfs(next, [...trail, next]);
                }
            }
            state.set(node, 2);
        }

        for (const file of scopeFiles) {
            if ((state.get(file) || 0) === 0) {
                dfs(file, [file]);
            }
        }

        assert.deepEqual(cycles, [], `Dependencias circulares detectadas:\n${cycles.join('\n')}`);
    });
});
