import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIEWS_DIR = path.resolve(__dirname, '../frontend/js/views');
const FACTURADOR_FILE = path.join(VIEWS_DIR, 'facturador.js');
const FACTURADOR_SUBDIR = path.join(VIEWS_DIR, 'facturador');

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
                export function getClientPendingBalance() { return 0; }
                export function generateUUID() { return '00000000-0000-4000-8000-000000000000'; }
                export function getSecureDteConfig() { return {}; }
                export const DEPARTAMENTOS_CODES = {};
                export const MUNICIPIOS_CODES = {};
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

// Stub mínimo de window para comprobar los bindings globales de facturador.js
globalThis.window = globalThis.window || {};

const facturadorMod = await import('../frontend/js/views/facturador.js');
const { missingContributorFields } = await import('../frontend/js/views/facturador/dte_documents.js');

describe('facturador.js - exportaciones públicas y bindings globales', () => {
    const expectedExports = [
        'renderFacturador',
        'renderTabbedListWorkspace',
        'renderPendingTab',
        'renderIssuedTab',
        'renderInvoicingWorkspace',
        'viewDtePdf',
        'sendDteEmailToClient',
        'printDteTicket',
        'openInvalidateDteModal',
        'openEmitNcDteModal'
    ];

    test('expone las 10 funciones públicas esperadas', () => {
        for (const name of expectedExports) {
            assert.equal(
                typeof facturadorMod[name],
                'function',
                `Se esperaba que "${name}" fuera una función exportada por facturador.js`
            );
        }
    });

    test('enlaza window.viewDtePdf y window.printDteTicket', () => {
        assert.equal(typeof globalThis.window.viewDtePdf, 'function');
        assert.equal(typeof globalThis.window.printDteTicket, 'function');
        assert.equal(globalThis.window.viewDtePdf, facturadorMod.viewDtePdf);
        assert.equal(globalThis.window.printDteTicket, facturadorMod.printDteTicket);
    });
});

describe('facturador/dte_documents.js - missingContributorFields', () => {
    const validContributor = {
        NRC: '123456-7',
        NIT: '0614-290190-101-2',
        Codigo_Actividad: '45201',
        Direccion: 'Col. Escalón #123',
        Departamento: '06',
        Municipio: '14'
    };

    test('retorna lista vacía cuando el contribuyente está completo', () => {
        assert.deepEqual(missingContributorFields(validContributor), []);
    });

    test('acepta alias alternativos (DUI, Giro numérico, Depto)', () => {
        const alt = {
            NRC: '987654-3',
            DUI: '01234567-8',
            Giro: '45201 - Mantenimiento de vehículos',
            Direccion: 'Av. Principal',
            Depto: '06',
            Municipio: '14'
        };
        assert.deepEqual(missingContributorFields(alt), []);
    });

    test('detecta cada campo individual faltante', () => {
        assert.deepEqual(missingContributorFields({ ...validContributor, NRC: '' }), ['NRC']);
        assert.deepEqual(missingContributorFields({ ...validContributor, NIT: '' }), ['NIT/DUI']);
        assert.deepEqual(
            missingContributorFields({ ...validContributor, Codigo_Actividad: '123' }),
            ['Actividad económica (giro)']
        );
        assert.deepEqual(missingContributorFields({ ...validContributor, Direccion: '   ' }), ['Dirección']);
        assert.deepEqual(missingContributorFields({ ...validContributor, Departamento: '' }), ['Departamento']);
        assert.deepEqual(missingContributorFields({ ...validContributor, Municipio: '' }), ['Municipio']);
    });

    test('retorna los 6 campos faltantes cuando el cliente es vacío, null o undefined', () => {
        const allMissing = [
            'NRC',
            'NIT/DUI',
            'Actividad económica (giro)',
            'Dirección',
            'Departamento',
            'Municipio'
        ];
        assert.deepEqual(missingContributorFields({}), allMissing);
        assert.deepEqual(missingContributorFields(null), allMissing);
        assert.deepEqual(missingContributorFields(undefined), allMissing);
    });
});

describe('Grafo de imports de facturador - cero dependencias circulares', () => {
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

    test('no existen ciclos entre facturador.js y frontend/js/views/facturador/*.js', () => {
        const subFiles = fs.readdirSync(FACTURADOR_SUBDIR)
            .filter(f => f.endsWith('.js'))
            .map(f => path.join(FACTURADOR_SUBDIR, f));

        const scopeFiles = new Set([FACTURADOR_FILE, ...subFiles]);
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
