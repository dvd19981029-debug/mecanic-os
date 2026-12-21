import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORRELATIVO_PATH = path.resolve(__dirname, '../frontend/js/correlativo.js');
const rawSource = fs.readFileSync(CORRELATIVO_PATH, 'utf8');

// Convierte los `export` ESM para evaluarlos en un sandbox VM aislado por dispositivo
const sandboxSource = rawSource
    .replace(/\bexport\s+async\s+function\b/g, 'async function')
    .replace(/\bexport\s+function\b/g, 'function')
    + '\n;globalThis.__exports = { peekNextBudgetCorrelativo, assignBudgetCorrelativo, reserveBudgetCorrelativo };';

class MockCorrelativoFirestore {
    constructor({ failAll = false } = {}) {
        this.presupuestos = new Map(); // docId -> data
        this.correlativos = new Map(); // String(n) -> { id, at }
        this.failAll = failAll;
        this._txChain = Promise.resolve();
    }

    seedPresupuesto(id, correlativo) {
        this.presupuestos.set(String(id), { 'ID Presupuesto': String(id), Correlativo: correlativo });
    }

    _checkOnline() {
        if (this.failAll) throw new Error('Simulated offline Firestore');
    }

    async runTransaction(fn) {
        this._checkOnline();
        // Serializa transacciones para emular atomicidad real de Firestore
        let result;
        const next = this._txChain.then(async () => {
            this._checkOnline();
            const pendingWrites = [];
            const tx = {
                get: async (ref) => {
                    await new Promise(r => setImmediate(r));
                    const val = this.correlativos.get(ref.id);
                    return {
                        exists: val !== undefined,
                        data: () => (val ? { ...val } : undefined)
                    };
                },
                set: (ref, data) => {
                    pendingWrites.push({ id: ref.id, data: { ...data } });
                }
            };
            result = await fn(tx);
            for (const w of pendingWrites) {
                this.correlativos.set(w.id, w.data);
            }
        });
        this._txChain = next.catch(() => {});
        await next;
        return result;
    }

    collection(rootName) {
        assert.equal(rootName, 'workshops');
        const self = this;
        return {
            doc() {
                return {
                    collection(subName) {
                        if (subName === 'presupuestos') {
                            return {
                                where(field, op, value) {
                                    return {
                                        async get() {
                                            self._checkOnline();
                                            await new Promise(r => setImmediate(r));
                                            const docs = [];
                                            for (const [id, data] of self.presupuestos.entries()) {
                                                if (op === '==' && data[field] === value) {
                                                    docs.push({ id, data: () => ({ ...data }) });
                                                }
                                            }
                                            return { docs };
                                        }
                                    };
                                }
                            };
                        }
                        if (subName === 'correlativos') {
                            return {
                                doc(id) {
                                    return { id: String(id) };
                                }
                            };
                        }
                        throw new Error(`Unexpected subcollection: ${subName}`);
                    }
                };
            }
        };
    }
}

function loadCorrelativoDevice(dbFirestore, { uid = 'taller-1' } = {}) {
    const saveCalls = [];
    const toasts = [];
    const dataService = {
        activeUserUid: uid,
        save: (db) => {
            saveCalls.push(JSON.parse(JSON.stringify(db)));
        }
    };
    const context = vm.createContext({
        console: { log: () => {}, warn: () => {}, error: () => {} },
        Date,
        Math,
        String,
        parseInt,
        dbFirestore,
        dataService,
        showToast: (msg, type) => toasts.push({ msg, type })
    });
    vm.runInContext(sandboxSource, context);
    return { ...context.__exports, saveCalls, toasts };
}

describe('correlativo.js reserva atómica de presupuestos', () => {
    test('a) Reserva atómica concurrente entre 6 equipos sin correlativos duplicados', async () => {
        const fsMock = new MockCorrelativoFirestore();
        const devices = Array.from({ length: 6 }, () => loadCorrelativoDevice(fsMock));
        const dbs = Array.from({ length: 6 }, () => ({ contadores: { presupuestos: 0 }, presupuestos: [] }));
        const budgets = Array.from({ length: 6 }, (_, i) => ({ 'ID Presupuesto': `PRE-${i + 1}`, Correlativo: 1 }));

        await Promise.all(devices.map((dev, i) => dev.reserveBudgetCorrelativo(dbs[i], budgets[i])));

        const assigned = budgets.map(b => b.Correlativo);
        const unique = new Set(assigned);
        assert.equal(unique.size, 6, `Se esperaban 6 correlativos únicos y se obtuvieron: [${assigned.join(', ')}]`);
        assert.deepEqual([...assigned].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]);
    });

    test('b) Si el correlativo ya existe en presupuestos de Firestore, salta al siguiente libre y llama dataService.save', async () => {
        const fsMock = new MockCorrelativoFirestore();
        fsMock.seedPresupuesto('PRE-EXISTENTE-1', 5);
        fsMock.seedPresupuesto('PRE-EXISTENTE-2', 6);

        const dev = loadCorrelativoDevice(fsMock);
        const db = { contadores: { presupuestos: 5 }, presupuestos: [] };
        const budget = { 'ID Presupuesto': 'PRE-NUEVO', Correlativo: 5 };

        await dev.reserveBudgetCorrelativo(db, budget);

        assert.equal(budget.Correlativo, 7);
        assert.equal(db.contadores.presupuestos, 7);
        assert.equal(dev.saveCalls.length, 1);
        assert.equal(dev.toasts.length, 1);
    });

    test('c) Sin conexión (error en Firestore), conserva el número local sin lanzar excepción no controlada', async () => {
        const fsMock = new MockCorrelativoFirestore({ failAll: true });
        const dev = loadCorrelativoDevice(fsMock);
        const db = { contadores: { presupuestos: 10 }, presupuestos: [] };
        const budget = { 'ID Presupuesto': 'PRE-OFFLINE', Correlativo: 11 };

        await assert.doesNotReject(async () => {
            await dev.reserveBudgetCorrelativo(db, budget);
        });
        assert.equal(budget.Correlativo, 11);
        assert.equal(dev.saveCalls.length, 0);
    });
});
