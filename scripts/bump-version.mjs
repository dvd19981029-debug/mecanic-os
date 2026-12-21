#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(SCRIPT_DIR, '..');

const HTML_SCRIPT_RE = /(<script\b[^>]*\bsrc=)(["'])([^"']+\.js)\?v=(\d+)\2/gi;
const JS_IMPORT_RE = /((?:import|export)\b[^;'"]*?\bfrom\s*|import\s*\(\s*|import\s+)(['"])([^'"\n]+\.js)\?v=(\d+)\2/g;

function toPosixRel(rootDir, absPath) {
    return path.relative(rootDir, absPath).split(path.sep).join('/');
}

function walkFrontendFiles(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walkFrontendFiles(full, out);
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            out.push(full);
        }
    }
    return out;
}

function resolveTargetPath(rootDir, frontendDir, rawTarget) {
    if (typeof rawTarget !== 'string' || !rawTarget.trim()) return null;
    const trimmed = rawTarget.trim();
    if (path.isAbsolute(trimmed)) {
        return path.normalize(trimmed);
    }
    const fromRoot = path.resolve(rootDir, trimmed);
    if (fromRoot.startsWith(frontendDir + path.sep)) {
        return fromRoot;
    }
    const fromFrontend = path.resolve(frontendDir, trimmed);
    if (fs.existsSync(fromFrontend)) {
        return fromFrontend;
    }
    return fromRoot;
}

function bumpReferencesInSource({ sourceFile, content, currentTarget, rootDir }) {
    const sourceDir = path.dirname(sourceFile);
    const isHtml = sourceFile.endsWith('.html');
    const regex = isHtml ? HTML_SCRIPT_RE : JS_IMPORT_RE;
    const localChanges = [];

    const updated = content.replace(regex, (fullMatch, prefix, quote, rawSpec, rawVersion) => {
        if (/^(https?:)?\/\//i.test(rawSpec)) return fullMatch;
        const resolvedSpec = path.resolve(sourceDir, rawSpec);
        if (resolvedSpec !== currentTarget) return fullMatch;

        const prevVersion = Number(rawVersion);
        const nextVersion = prevVersion + 1;
        localChanges.push({
            file: toPosixRel(rootDir, sourceFile),
            target: toPosixRel(rootDir, currentTarget),
            specifier: rawSpec,
            from: prevVersion,
            to: nextVersion
        });
        return `${prefix}${quote}${rawSpec}?v=${nextVersion}${quote}`;
    });

    return { updated, localChanges };
}

/**
 * Incrementa en cadena los parámetros ?v=N en frontend/ para los archivos objetivo.
 * @param {{ rootDir?: string, targets?: string[], dryRun?: boolean }} [options]
 */
export function bumpVersions({ rootDir = DEFAULT_ROOT, targets = [], dryRun = false } = {}) {
    const resolvedRoot = path.resolve(rootDir);
    const frontendDir = path.join(resolvedRoot, 'frontend');
    const isDryRun = Boolean(dryRun);

    if (!fs.existsSync(frontendDir) || !Array.isArray(targets) || targets.length === 0) {
        return { dryRun: isDryRun, modifiedFiles: [], changes: [] };
    }

    const scannableFiles = [];
    const indexHtmlPath = path.join(frontendDir, 'index.html');
    if (fs.existsSync(indexHtmlPath)) {
        scannableFiles.push(indexHtmlPath);
    }
    walkFrontendFiles(frontendDir, scannableFiles);

    const fileContents = new Map();
    for (const file of scannableFiles) {
        fileContents.set(file, fs.readFileSync(file, 'utf8'));
    }

    const queue = [];
    const queuedSet = new Set();
    for (const rawTarget of targets) {
        const resolved = resolveTargetPath(resolvedRoot, frontendDir, rawTarget);
        if (!resolved || !resolved.startsWith(frontendDir + path.sep)) continue;
        if (!queuedSet.has(resolved)) {
            queuedSet.add(resolved);
            queue.push(resolved);
        }
    }

    const processedTargets = new Set();
    const bumpedEdges = new Set();
    const dirtyFiles = new Set();
    const changes = [];

    while (queue.length > 0) {
        const currentTarget = queue.shift();
        if (processedTargets.has(currentTarget)) continue;
        processedTargets.add(currentTarget);

        for (const [sourceFile, currentContent] of fileContents.entries()) {
            if (sourceFile === currentTarget) continue;
            const edgeKey = `${sourceFile}::${currentTarget}`;
            if (bumpedEdges.has(edgeKey)) continue;

            const { updated, localChanges } = bumpReferencesInSource({
                sourceFile,
                content: currentContent,
                currentTarget,
                rootDir: resolvedRoot
            });

            if (localChanges.length > 0) {
                fileContents.set(sourceFile, updated);
                dirtyFiles.add(sourceFile);
                bumpedEdges.add(edgeKey);
                changes.push(...localChanges);

                if (sourceFile.endsWith('.js') && !processedTargets.has(sourceFile)) {
                    queue.push(sourceFile);
                }
            }
        }
    }

    if (!isDryRun) {
        for (const file of dirtyFiles) {
            fs.writeFileSync(file, fileContents.get(file), 'utf8');
        }
    }

    return {
        dryRun: isDryRun,
        modifiedFiles: Array.from(dirtyFiles).map((file) => toPosixRel(resolvedRoot, file)),
        changes
    };
}

export function detectModifiedFrontendJs(rootDir = DEFAULT_ROOT) {
    const resolvedRoot = path.resolve(rootDir);
    const detected = new Set();

    try {
        const statusOut = execFileSync('git', ['-c', 'core.quotePath=false', 'status', '--porcelain'], {
            cwd: resolvedRoot,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe']
        });
        for (const line of statusOut.split(/\r?\n/)) {
            if (!line.trim()) continue;
            let filePath = line.slice(3).trim();
            if (filePath.includes(' -> ')) {
                filePath = filePath.split(' -> ').pop().trim();
            }
            if (filePath.startsWith('frontend/') && filePath.endsWith('.js')) {
                detected.add(filePath);
            }
        }
    } catch {
        // Fallback a git diff si git status no está disponible
    }

    try {
        const diffOut = execFileSync('git', ['-c', 'core.quotePath=false', 'diff', '--name-only'], {
            cwd: resolvedRoot,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe']
        });
        for (const line of diffOut.split(/\r?\n/)) {
            const filePath = line.trim();
            if (filePath.startsWith('frontend/') && filePath.endsWith('.js')) {
                detected.add(filePath);
            }
        }
    } catch {
        // Sin repositorio git disponible
    }

    return Array.from(detected).filter((rel) => fs.existsSync(path.resolve(resolvedRoot, rel)));
}

function parseCliArgs(argv) {
    let dryRun = false;
    let rootDir = DEFAULT_ROOT;
    const targets = [];

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--dry-run') {
            dryRun = true;
        } else if (arg === '--root') {
            const next = argv[i + 1];
            if (!next) {
                throw new Error('La opción --root requiere una ruta de directorio.');
            }
            rootDir = path.resolve(next);
            i++;
        } else if (arg.startsWith('--root=')) {
            rootDir = path.resolve(arg.slice('--root='.length));
        } else if (arg.startsWith('-')) {
            throw new Error(`Flag desconocido: ${arg}`);
        } else {
            targets.push(arg);
        }
    }

    return { dryRun, rootDir, targets };
}

function runCli(argv) {
    const { dryRun, rootDir, targets } = parseCliArgs(argv);
    const effectiveTargets = targets.length > 0 ? targets : detectModifiedFrontendJs(rootDir);

    if (effectiveTargets.length === 0) {
        console.log('No se encontraron archivos .js objetivo en frontend/ para actualizar.');
        return;
    }

    const result = bumpVersions({ rootDir, targets: effectiveTargets, dryRun });

    if (result.changes.length === 0) {
        console.log('Sin referencias ?v= encontradas para los archivos indicados.');
        return;
    }

    const prefix = dryRun ? '[dry-run] ' : '';
    for (const change of result.changes) {
        console.log(`${prefix}${change.file}: ${change.specifier}?v=${change.from} -> ?v=${change.to}`);
    }
    console.log(
        `${prefix}Total: ${result.changes.length} referencia(s) en ${result.modifiedFiles.length} archivo(s).`
    );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
    try {
        runCli(process.argv.slice(2));
    } catch (err) {
        console.error(err instanceof Error ? err.message : String(err));
        process.exit(1);
    }
}
