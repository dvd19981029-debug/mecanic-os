import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIEWS_DIR = path.resolve(__dirname, '../frontend/js/views');
const SAAS_FILE = path.join(VIEWS_DIR, 'saas.js');
const SAAS_SUBDIR = path.join(VIEWS_DIR, 'saas');

// Loader ESM mínimo:
// 1. Limpia query strings ?v=... en imports relativos.
// 2. Carga frontend/js/**/*.js como ES modules.
// 3. Sustituye frontend/app.js y frontend/js/views/auth.js por stubs puros sin DOM ni Firebase real.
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
                export function setActiveUser() {}
                export function updateUserUI() {}
                export function updateSidebarBrand() {}
                export function updateNotifications() {}
                export function setupMunicipiosSelect() {}
                export function getGirosOptionsHtml() { return ''; }
                export function safe(val) { return val; }
            \`
        };
    }
    if (url.endsWith('/frontend/js/views/auth.js')) {
        return {
            format: 'module',
            shortCircuit: true,
            source: \`export function renderSaaSAdminLogin() {}\`
        };
    }
    if (url.includes('/frontend/js/') && url.endsWith('.js')) {
        return nextLoad(url, { ...context, format: 'module' });
    }
    return nextLoad(url, context);
}
`;
register(`data:text/javascript,${encodeURIComponent(esmHook)}`);

const saasMod = await import('../frontend/js/views/saas.js');
const registroPagosMod = await import('../frontend/js/views/saas/registro_pagos.js');
const terminosSwitcherMod = await import('../frontend/js/views/saas/terminos_switcher.js');
const adminTabsMod = await import('../frontend/js/views/saas/admin_tabs.js');
const adminSolicitudesMod = await import('../frontend/js/views/saas/admin_solicitudes.js');

describe('saas.js y submódulos - exportaciones públicas', () => {
    const publicExports = [
        'renderRegistroSaaS',
        'renderSuspendedSaaS',
        'renderPagoSuscripcionSaaS',
        'renderSuccessState',
        'renderPagoSuscripcionWompiCallback',
        'renderAdminSolicitudes',
        'renderTerminosSaaS',
        'initUserSwitcher'
    ];

    test('saas.js re-exporta las 8 funciones públicas', () => {
        for (const name of publicExports) {
            assert.equal(
                typeof saasMod[name],
                'function',
                `Se esperaba que "${name}" fuera una función exportada por saas.js`
            );
        }
    });

    const submoduleCases = [
        [
            'saas/registro_pagos.js',
            registroPagosMod,
            [
                'renderRegistroSaaS',
                'renderSuspendedSaaS',
                'renderPagoSuscripcionSaaS',
                'renderSuccessState',
                'renderPagoSuscripcionWompiCallback'
            ]
        ],
        [
            'saas/terminos_switcher.js',
            terminosSwitcherMod,
            ['renderTerminosSaaS', 'initUserSwitcher']
        ],
        [
            'saas/admin_tabs.js',
            adminTabsMod,
            [
                'renderRequestsTab',
                'renderSubscriptionsTab',
                'renderPaymentsTab',
                'renderMetricsTab',
                'renderLandingAnalyticsTab',
                'renderPlansCouponsTab',
                'renderDteLogsTab',
                'syntaxHighlightJson',
                'renderAuditLogsTab'
            ]
        ],
        [
            'saas/admin_solicitudes.js',
            adminSolicitudesMod,
            ['renderAdminSolicitudes']
        ]
    ];

    for (const [label, mod, expectedExports] of submoduleCases) {
        test(`${label} exporta sus funciones esperadas`, () => {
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

describe('admin_tabs.js - syntaxHighlightJson', () => {
    const { syntaxHighlightJson } = adminTabsMod;

    test('retorna string vacío para entradas falsy', () => {
        assert.equal(syntaxHighlightJson(null), '');
        assert.equal(syntaxHighlightJson(undefined), '');
        assert.equal(syntaxHighlightJson(''), '');
    });

    test('resalta objeto JSON válido con clases key, string, number, boolean y null', () => {
        const html = syntaxHighlightJson({
            taller: 'AutoFix',
            activo: true,
            cuota: 49.99,
            extra: null
        });

        assert.ok(html.includes('<span class="json-key">"taller":</span>'), 'Debe resaltar clave');
        assert.ok(html.includes('<span class="json-string">"AutoFix"</span>'), 'Debe resaltar string');
        assert.ok(html.includes('<span class="json-boolean">true</span>'), 'Debe resaltar boolean');
        assert.ok(html.includes('<span class="json-number">49.99</span>'), 'Debe resaltar number');
        assert.ok(html.includes('<span class="json-null">null</span>'), 'Debe resaltar null');
    });

    test('escapa caracteres HTML especiales (&, <, >) en strings', () => {
        const html = syntaxHighlightJson({ msg: '<script>alert("x&y")</script>' });
        assert.ok(!html.includes('<script>'), 'No debe dejar etiquetas <script> sin escapar');
        assert.ok(html.includes('&lt;script&gt;'), 'Debe escapar < y >');
        assert.ok(html.includes('x&amp;y'), 'Debe escapar &');
    });
});

describe('saas.js y submódulos - sintaxis ESM válida', () => {
    const files = [
        SAAS_FILE,
        path.join(SAAS_SUBDIR, 'registro_pagos.js'),
        path.join(SAAS_SUBDIR, 'terminos_switcher.js'),
        path.join(SAAS_SUBDIR, 'admin_tabs.js'),
        path.join(SAAS_SUBDIR, 'admin_solicitudes.js')
    ];

    test('los 5 archivos pasan node --input-type=module --check', () => {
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

describe('Grafo de imports de saas - cero dependencias circulares', () => {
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

    test('no existen ciclos entre saas.js y frontend/js/views/saas/*.js', () => {
        const subFiles = fs.readdirSync(SAAS_SUBDIR)
            .filter(f => f.endsWith('.js'))
            .map(f => path.join(SAAS_SUBDIR, f));

        const scopeFiles = new Set([SAAS_FILE, ...subFiles]);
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
