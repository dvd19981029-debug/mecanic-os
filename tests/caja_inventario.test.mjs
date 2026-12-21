import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIEWS_DIR = path.resolve(__dirname, '../frontend/js/views');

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
                export function setActiveUser() {}
                export function getWorkshopConfig() { return {}; }
                export function getBudgetGrandTotal() { return 0; }
                export function getClientPendingBalance() { return 0; }
                export function generateUUID() { return 'uuid-stub'; }
                export function updateUserUI() {}
                export function updateSidebarBrand() {}
                export function updateNotifications() {}
                export function setSecureDteConfig() {}
                export function getSecureDteConfig() { return {}; }
                export function setupMunicipiosSelect() {}
                export function setupOfficialCatalogsSelect() {}
                export function getGirosOptionsHtml() { return ''; }
                export function getValidEconomicActivityCode() { return ''; }
                export function calculateElSalvadorPeriodPayroll() { return {}; }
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

describe('Vistas caja e inventario (smoke import ESM)', () => {
    test('frontend/js/views/caja.js importa limpiamente y expone renderCaja como función', async () => {
        const mod = await import(pathToFileURL(path.join(VIEWS_DIR, 'caja.js')).href);
        assert.equal(typeof mod.renderCaja, 'function');
    });

    test('frontend/js/views/inventario.js importa limpiamente y expone renderInventario como función', async () => {
        const mod = await import(pathToFileURL(path.join(VIEWS_DIR, 'inventario.js')).href);
        assert.equal(typeof mod.renderInventario, 'function');
    });
});
