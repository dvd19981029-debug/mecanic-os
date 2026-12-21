import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bumpVersions } from '../scripts/bump-version.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUMP_SCRIPT = path.resolve(__dirname, '../scripts/bump-version.mjs');

function createTempFixture() {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mecanic-os-bump-'));
    const frontendDir = path.join(tmpRoot, 'frontend');
    const jsDir = path.join(frontendDir, 'js');
    const viewsDir = path.join(jsDir, 'views');

    fs.mkdirSync(viewsDir, { recursive: true });

    fs.writeFileSync(
        path.join(frontendDir, 'index.html'),
        [
            '<!DOCTYPE html>',
            '<html>',
            '<body>',
            '    <script src="dataService.js?v=98"></script>',
            '    <script type="module" src="js/main.js?v=200"></script>',
            '</body>',
            '</html>'
        ].join('\n'),
        'utf8'
    );

    fs.writeFileSync(
        path.join(frontendDir, 'dataService.js'),
        'window.DataService = {};\n',
        'utf8'
    );

    fs.writeFileSync(
        path.join(jsDir, 'main.js'),
        "import { initRouter } from './router.js?v=123';\ninitRouter();\n",
        'utf8'
    );

    fs.writeFileSync(
        path.join(jsDir, 'router.js'),
        "import { renderPresupuestos } from './views/presupuestos.js?v=158';\nexport function initRouter() { renderPresupuestos(); }\n",
        'utf8'
    );

    fs.writeFileSync(
        path.join(viewsDir, 'presupuestos.js'),
        'export function renderPresupuestos() {}\n',
        'utf8'
    );

    fs.writeFileSync(
        path.join(viewsDir, 'huerfana.js'),
        'export function noop() {}\n',
        'utf8'
    );

    return tmpRoot;
}

describe('scripts/bump-version.mjs', () => {
    test('a) Subir frontend/dataService.js incrementa dataService.js?v=98 -> v=99 en index.html', () => {
        const tmpRoot = createTempFixture();
        try {
            const result = bumpVersions({
                rootDir: tmpRoot,
                targets: ['frontend/dataService.js'],
                dryRun: false
            });

            assert.equal(result.dryRun, false);
            assert.deepEqual(result.modifiedFiles, ['frontend/index.html']);
            assert.equal(result.changes.length, 1);
            assert.equal(result.changes[0].from, 98);
            assert.equal(result.changes[0].to, 99);

            const html = fs.readFileSync(path.join(tmpRoot, 'frontend/index.html'), 'utf8');
            assert.match(html, /src="dataService\.js\?v=99"/);
            assert.match(html, /src="js\/main\.js\?v=200"/);
        } finally {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
        }
    });

    test('b) Subir una vista propaga en cadena: presupuestos.js -> router.js -> main.js -> index.html', () => {
        const tmpRoot = createTempFixture();
        try {
            const result = bumpVersions({
                rootDir: tmpRoot,
                targets: ['frontend/js/views/presupuestos.js'],
                dryRun: false
            });

            assert.equal(result.changes.length, 3);
            assert.deepEqual(
                result.modifiedFiles.sort(),
                ['frontend/index.html', 'frontend/js/main.js', 'frontend/js/router.js']
            );

            const routerSrc = fs.readFileSync(path.join(tmpRoot, 'frontend/js/router.js'), 'utf8');
            const mainSrc = fs.readFileSync(path.join(tmpRoot, 'frontend/js/main.js'), 'utf8');
            const htmlSrc = fs.readFileSync(path.join(tmpRoot, 'frontend/index.html'), 'utf8');

            assert.match(routerSrc, /\.\/views\/presupuestos\.js\?v=159/);
            assert.match(mainSrc, /\.\/router\.js\?v=124/);
            assert.match(htmlSrc, /src="js\/main\.js\?v=201"/);
            assert.match(htmlSrc, /src="dataService\.js\?v=98"/);
        } finally {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
        }
    });

    test('c) Modo --dry-run (dryRun: true) reporta los cambios pero NO modifica ningún archivo en disco', () => {
        const tmpRoot = createTempFixture();
        try {
            const beforeRouter = fs.readFileSync(path.join(tmpRoot, 'frontend/js/router.js'), 'utf8');
            const beforeMain = fs.readFileSync(path.join(tmpRoot, 'frontend/js/main.js'), 'utf8');
            const beforeHtml = fs.readFileSync(path.join(tmpRoot, 'frontend/index.html'), 'utf8');

            const result = bumpVersions({
                rootDir: tmpRoot,
                targets: ['frontend/js/views/presupuestos.js'],
                dryRun: true
            });

            assert.equal(result.dryRun, true);
            assert.equal(result.changes.length, 3);
            assert.deepEqual(
                result.modifiedFiles.sort(),
                ['frontend/index.html', 'frontend/js/main.js', 'frontend/js/router.js']
            );

            assert.equal(fs.readFileSync(path.join(tmpRoot, 'frontend/js/router.js'), 'utf8'), beforeRouter);
            assert.equal(fs.readFileSync(path.join(tmpRoot, 'frontend/js/main.js'), 'utf8'), beforeMain);
            assert.equal(fs.readFileSync(path.join(tmpRoot, 'frontend/index.html'), 'utf8'), beforeHtml);
        } finally {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
        }
    });

    test('d) Sin archivos objetivo o archivo sin referencias no rompe ni modifica nada', () => {
        const tmpRoot = createTempFixture();
        try {
            const beforeHtml = fs.readFileSync(path.join(tmpRoot, 'frontend/index.html'), 'utf8');

            const emptyRes = bumpVersions({ rootDir: tmpRoot, targets: [], dryRun: false });
            assert.deepEqual(emptyRes.changes, []);
            assert.deepEqual(emptyRes.modifiedFiles, []);

            const unrefRes = bumpVersions({
                rootDir: tmpRoot,
                targets: ['frontend/js/views/huerfana.js'],
                dryRun: false
            });
            assert.deepEqual(unrefRes.changes, []);
            assert.deepEqual(unrefRes.modifiedFiles, []);

            assert.equal(fs.readFileSync(path.join(tmpRoot, 'frontend/index.html'), 'utf8'), beforeHtml);
        } finally {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
        }
    });

    test('e) CLI falla con código != 0 ante un flag desconocido y no modifica archivos', () => {
        const tmpRoot = createTempFixture();
        try {
            const beforeRouter = fs.readFileSync(path.join(tmpRoot, 'frontend/js/router.js'), 'utf8');
            const beforeMain = fs.readFileSync(path.join(tmpRoot, 'frontend/js/main.js'), 'utf8');
            const beforeHtml = fs.readFileSync(path.join(tmpRoot, 'frontend/index.html'), 'utf8');

            const proc = spawnSync(
                process.execPath,
                [BUMP_SCRIPT, '--dryrun', '--root', tmpRoot, 'frontend/js/views/presupuestos.js'],
                { encoding: 'utf8' }
            );

            assert.notEqual(proc.status, 0, 'Debe salir con código distinto de cero ante un flag desconocido');
            assert.match(proc.stderr, /Flag desconocido: --dryrun/);

            assert.equal(fs.readFileSync(path.join(tmpRoot, 'frontend/js/router.js'), 'utf8'), beforeRouter);
            assert.equal(fs.readFileSync(path.join(tmpRoot, 'frontend/js/main.js'), 'utf8'), beforeMain);
            assert.equal(fs.readFileSync(path.join(tmpRoot, 'frontend/index.html'), 'utf8'), beforeHtml);
        } finally {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
        }
    });
});
