import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIEWS_DIR = path.resolve(__dirname, '../frontend/js/views');
const CONFIG_FILE = path.join(VIEWS_DIR, 'configuracion.js');
const CONFIG_SUBDIR = path.join(VIEWS_DIR, 'configuracion');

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
                export function saveDatabase() {}
                export function getWorkshopConfig() { return {}; }
                export function setupMunicipiosSelect() {}
                export function getGirosOptionsHtml() { return ''; }
                export function calculateElSalvadorPeriodPayroll() { return {}; }
                export function getActiveUser() { return null; }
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

const configMod = await import('../frontend/js/views/configuracion.js');
const tallerTabMod = await import('../frontend/js/views/configuracion/taller_tab.js');
const empleadosTabMod = await import('../frontend/js/views/configuracion/empleados_tab.js');
const productosTabMod = await import('../frontend/js/views/configuracion/productos_tab.js');
const serviciosPromosTabMod = await import('../frontend/js/views/configuracion/servicios_promos_tab.js');
const checklistMod = await import('../frontend/js/views/configuracion/checklist.js');
const marcasModelosMod = await import('../frontend/js/views/configuracion/marcas_modelos.js');

describe('configuracion.js y submódulos - exportaciones públicas', () => {
    test('configuracion.js exporta renderConfiguracion y activeConfigTab', () => {
        assert.equal(
            typeof configMod.renderConfiguracion,
            'function',
            'Se esperaba que "renderConfiguracion" fuera una función exportada por configuracion.js'
        );
        assert.ok(
            'activeConfigTab' in configMod,
            'Se esperaba que "activeConfigTab" estuviera exportado por configuracion.js'
        );
        assert.equal(typeof configMod.activeConfigTab, 'string');
    });

    const cases = [
        ['configuracion/taller_tab.js', tallerTabMod, ['getTallerHtml', 'bindTallerTab']],
        [
            'configuracion/empleados_tab.js',
            empleadosTabMod,
            ['getEmpleadosHtml', 'bindEmpleadosTab', 'openExpedienteModal', 'openPayrollCalculation']
        ],
        ['configuracion/productos_tab.js', productosTabMod, ['getProductosHtml', 'bindProductosTab']],
        [
            'configuracion/servicios_promos_tab.js',
            serviciosPromosTabMod,
            ['getServiciosHtml', 'getPromocionesHtml', 'bindServiciosTab', 'bindPromocionesTab']
        ],
        ['configuracion/checklist.js', checklistMod, ['renderChecklistConfig']],
        ['configuracion/marcas_modelos.js', marcasModelosMod, ['renderMarcasModelosConfig']]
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

describe('configuracion.js y submódulos - sintaxis ESM válida', () => {
    const files = [
        CONFIG_FILE,
        path.join(CONFIG_SUBDIR, 'taller_tab.js'),
        path.join(CONFIG_SUBDIR, 'empleados_tab.js'),
        path.join(CONFIG_SUBDIR, 'productos_tab.js'),
        path.join(CONFIG_SUBDIR, 'servicios_promos_tab.js'),
        path.join(CONFIG_SUBDIR, 'checklist.js'),
        path.join(CONFIG_SUBDIR, 'marcas_modelos.js')
    ];

    test('los 7 archivos pasan node --input-type=module --check', () => {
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

describe('Grafo de imports de configuracion - cero dependencias circulares', () => {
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

    test('no existen ciclos entre configuracion.js y frontend/js/views/configuracion/*.js', () => {
        const subFiles = fs.readdirSync(CONFIG_SUBDIR)
            .filter(f => f.endsWith('.js'))
            .map(f => path.join(CONFIG_SUBDIR, f));

        const scopeFiles = new Set([CONFIG_FILE, ...subFiles]);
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
