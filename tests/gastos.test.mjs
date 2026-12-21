import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIEWS_DIR = path.resolve(__dirname, '../frontend/js/views');
const GASTOS_FILE = path.join(VIEWS_DIR, 'gastos.js');
const GASTOS_SUBDIR = path.join(VIEWS_DIR, 'gastos');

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

const gastosMod = await import('../frontend/js/views/gastos.js');
const egresosMod = await import('../frontend/js/views/gastos/egresos.js');
const comprasMod = await import('../frontend/js/views/gastos/compras.js');
const cxpProveedoresMod = await import('../frontend/js/views/gastos/cxp_proveedores.js');
const dtesRecibidosMod = await import('../frontend/js/views/gastos/dtes_recibidos.js');
const reporteriaMod = await import('../frontend/js/views/gastos/reporteria.js');

describe('gastos.js y submódulos - exportaciones públicas', () => {
    const cases = [
        ['gastos.js', gastosMod, ['renderGastos']],
        ['gastos/egresos.js', egresosMod, ['renderEgresosTab', 'openEditGastoModal']],
        [
            'gastos/compras.js',
            comprasMod,
            [
                'renderComprasTab',
                'suggestPriceUpdates',
                'showPurchaseDetailModal',
                'showEditPurchaseModal',
                'annulPurchase'
            ]
        ],
        ['gastos/cxp_proveedores.js', cxpProveedoresMod, ['renderCxpTab', 'renderProveedoresTab']],
        ['gastos/dtes_recibidos.js', dtesRecibidosMod, ['renderDtesRecibidosTab', 'openApplyDteModal']],
        [
            'gastos/reporteria.js',
            reporteriaMod,
            ['renderReporteriaTab', 'printGastosPDF', 'printProveedorStatementPDF', 'printCxpPDF']
        ]
    ];

    for (const [label, mod, expectedExports] of cases) {
        test(`${label} exporta sus funciones principales`, () => {
            for (const name of expectedExports) {
                assert.equal(
                    typeof mod[name],
                    'function',
                    `Se esperaba que "${name}" fuera una función exportada por ${label}`
                );
            }
        });
    }
});

describe('gastos.js y submódulos - sintaxis ESM válida', () => {
    const files = [
        GASTOS_FILE,
        path.join(GASTOS_SUBDIR, 'egresos.js'),
        path.join(GASTOS_SUBDIR, 'compras.js'),
        path.join(GASTOS_SUBDIR, 'cxp_proveedores.js'),
        path.join(GASTOS_SUBDIR, 'dtes_recibidos.js'),
        path.join(GASTOS_SUBDIR, 'reporteria.js')
    ];

    test('los 6 archivos pasan node --input-type=module --check', () => {
        for (const file of files) {
            const src = fs.readFileSync(file, 'utf8');
            assert.doesNotThrow(() => {
                execFileSync(process.execPath, ['--input-type=module', '--check'], {
                    input: src,
                    stdio: ['pipe', 'pipe', 'pipe']
                });
            }, `Error de sintaxis ESM en ${path.relative(VIEWS_DIR, file)}`);
        }
    });
});

describe('Grafo de imports de gastos - cero dependencias circulares', () => {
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

    test('no existen ciclos entre gastos.js y frontend/js/views/gastos/*.js', () => {
        const subFiles = fs.readdirSync(GASTOS_SUBDIR)
            .filter(f => f.endsWith('.js'))
            .map(f => path.join(GASTOS_SUBDIR, f));

        const scopeFiles = new Set([GASTOS_FILE, ...subFiles]);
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
