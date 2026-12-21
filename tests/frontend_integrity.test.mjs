import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, '../frontend');

function walkJsFiles(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...walkJsFiles(full));
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            out.push(full);
        }
    }
    return out;
}

describe('Integridad del frontend', () => {
    test('a) Todos los <script src="..."> locales en frontend/index.html existen en frontend/', () => {
        const htmlPath = path.join(FRONTEND_DIR, 'index.html');
        const html = fs.readFileSync(htmlPath, 'utf8');
        const regex = /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
        const missing = [];
        let checked = 0;

        for (const match of html.matchAll(regex)) {
            const rawSrc = match[1].trim();
            if (/^(https?:)?\/\//i.test(rawSrc)) continue;
            const cleanSrc = rawSrc.split('?')[0].split('#')[0];
            const resolved = path.resolve(FRONTEND_DIR, cleanSrc);
            checked++;
            if (!fs.existsSync(resolved)) {
                missing.push(rawSrc);
            }
        }

        assert.ok(checked > 0, 'Debería existir al menos un <script> local en index.html');
        assert.deepEqual(missing, [], `Scripts locales faltantes: ${missing.join(', ')}`);
    });

    test('b) Todos los imports relativos en frontend/js/**/*.js resuelven a archivos existentes', () => {
        const jsDir = path.join(FRONTEND_DIR, 'js');
        const files = walkJsFiles(jsDir);
        assert.ok(files.length > 0, 'Deberían existir archivos JS en frontend/js');

        const importRegex = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+)['"](\.\.?\/[^'"]+)['"]/g;
        const missing = [];

        for (const file of files) {
            const src = fs.readFileSync(file, 'utf8');
            const dir = path.dirname(file);
            for (const match of src.matchAll(importRegex)) {
                const rawSpec = match[1];
                const cleanSpec = rawSpec.split('?')[0].split('#')[0];
                const resolved = path.resolve(dir, cleanSpec);
                if (!fs.existsSync(resolved)) {
                    missing.push(`${path.relative(FRONTEND_DIR, file)} -> ${rawSpec}`);
                }
            }
        }

        assert.deepEqual(missing, [], `Imports rotos detectados:\n${missing.join('\n')}`);
    });

    test('c) Sintaxis JS válida en frontend/dataService.js y frontend/js/correlativo.js (node --check)', () => {
        const dataServiceFile = path.join(FRONTEND_DIR, 'dataService.js');
        assert.doesNotThrow(() => {
            execFileSync(process.execPath, ['--check', dataServiceFile], { stdio: 'pipe' });
        }, `Error de sintaxis en ${dataServiceFile}`);

        const correlativoFile = path.join(FRONTEND_DIR, 'js/correlativo.js');
        const correlativoSrc = fs.readFileSync(correlativoFile, 'utf8');
        assert.doesNotThrow(() => {
            execFileSync(process.execPath, ['--check', '--input-type=module'], {
                input: correlativoSrc,
                stdio: ['pipe', 'pipe', 'pipe']
            });
        }, `Error de sintaxis en ${correlativoFile}`);
    });

    test('d) Carpeta legacy public/ no existe y scripts/bump-version.mjs tiene sintaxis ESM válida (node --check)', () => {
        const repoRoot = path.resolve(__dirname, '..');
        const legacyPublicDir = path.join(repoRoot, 'public');
        assert.equal(fs.existsSync(legacyPublicDir), false, 'La carpeta legacy public/ no debe existir');

        const bumpScriptPath = path.join(repoRoot, 'scripts/bump-version.mjs');
        assert.equal(fs.existsSync(bumpScriptPath), true, 'scripts/bump-version.mjs debe existir');
        assert.doesNotThrow(() => {
            execFileSync(process.execPath, ['--check', bumpScriptPath], { stdio: 'pipe' });
        }, `Error de sintaxis en ${bumpScriptPath}`);
    });

    test('e) Sintaxis ESM válida en TODOS los archivos de frontend/js/**/*.js (node --input-type=module --check)', () => {
        const jsDir = path.join(FRONTEND_DIR, 'js');
        const files = walkJsFiles(jsDir);
        assert.ok(files.length > 0, 'Deberían existir archivos JS en frontend/js');

        const failures = [];
        for (const file of files) {
            const src = fs.readFileSync(file, 'utf8');
            try {
                execFileSync(process.execPath, ['--input-type=module', '--check'], {
                    input: src,
                    stdio: ['pipe', 'pipe', 'pipe']
                });
            } catch (err) {
                const detail = err.stderr ? err.stderr.toString('utf8').trim() : err.message;
                failures.push(`${path.relative(FRONTEND_DIR, file)}: ${detail}`);
            }
        }

        assert.deepEqual(failures, [], `Errores de sintaxis ESM detectados:\n${failures.join('\n')}`);
    });

    test('f) Grafo global de imports en frontend/js/**/*.js tiene 0 dependencias circulares (DFS)', () => {
        const jsDir = path.join(FRONTEND_DIR, 'js');
        const files = walkJsFiles(jsDir);
        const fileSet = new Set(files);
        const importRegex = /(?:(?:import|export)\b[^;'"]*?\bfrom\s+|import\s*\(\s*|import\s+)['"](\.\.?\/[^'"\n]+)['"]/g;

        const graph = new Map();
        for (const file of files) {
            const src = fs.readFileSync(file, 'utf8');
            const dir = path.dirname(file);
            const deps = new Set();
            for (const match of src.matchAll(importRegex)) {
                const cleanSpec = match[1].split('?')[0].split('#')[0];
                const resolved = path.resolve(dir, cleanSpec);
                if (fileSet.has(resolved)) {
                    deps.add(resolved);
                }
            }
            graph.set(file, Array.from(deps));
        }

        const state = new Map(); // 0/undefined: no visitado, 1: en pila, 2: visitado
        const stack = [];
        const cycles = [];

        function dfs(node) {
            state.set(node, 1);
            stack.push(node);

            for (const next of graph.get(node) || []) {
                const nextState = state.get(next) || 0;
                if (nextState === 1) {
                    const idx = stack.indexOf(next);
                    const cyclePath = [...stack.slice(idx), next]
                        .map((p) => path.relative(FRONTEND_DIR, p))
                        .join(' -> ');
                    cycles.push(cyclePath);
                } else if (nextState === 0) {
                    dfs(next);
                }
            }

            stack.pop();
            state.set(node, 2);
        }

        for (const file of files) {
            if ((state.get(file) || 0) === 0) {
                dfs(file);
            }
        }

        assert.deepEqual(cycles, [], `Dependencias circulares detectadas:\n${cycles.join('\n')}`);
    });
});
