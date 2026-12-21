import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_SERVICE_PATH = path.resolve(__dirname, '../frontend/dataService.js');
const dataServiceSource = fs.readFileSync(DATA_SERVICE_PATH, 'utf8');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

class MockFirestoreServer {
    constructor() {
        this.rootDocs = new Map();
        this.collections = new Map();
        this.rootListeners = new Set();
        this.colListeners = new Set();
        this.writeLog = [];
    }

    _getColMap(uid, col) {
        const k = `${uid}/${col}`;
        if (!this.collections.has(k)) this.collections.set(k, new Map());
        return this.collections.get(k);
    }

    seedRoot(uid, data) {
        this.rootDocs.set(uid, clone(data));
    }

    seedDoc(uid, col, docId, data) {
        this._getColMap(uid, col).set(String(docId), clone(data));
    }

    getRoot(uid) {
        return clone(this.rootDocs.get(uid));
    }

    getCol(uid, col) {
        const m = this._getColMap(uid, col);
        const out = {};
        for (const [k, v] of m.entries()) out[k] = clone(v);
        return out;
    }

    setRoot(uid, data, merge, sourceDevice) {
        const prev = this.rootDocs.get(uid) || {};
        const next = merge ? Object.assign(clone(prev), clone(data)) : clone(data);
        this.rootDocs.set(uid, next);
        this.writeLog.push({ type: 'root', uid, device: sourceDevice.name, keys: Object.keys(data) });
        this._notifyRoot(uid);
    }

    setDoc(uid, col, docId, data, sourceDevice) {
        const m = this._getColMap(uid, col);
        const existed = m.has(String(docId));
        m.set(String(docId), clone(data));
        this.writeLog.push({ type: 'set', uid, col, docId: String(docId), device: sourceDevice.name });
        this._notifyCol(uid, col, [{ type: existed ? 'modified' : 'added', id: String(docId), data: clone(data) }]);
    }

    deleteDoc(uid, col, docId, sourceDevice) {
        const m = this._getColMap(uid, col);
        const prev = m.get(String(docId));
        if (!prev) return;
        m.delete(String(docId));
        this.writeLog.push({ type: 'delete', uid, col, docId: String(docId), device: sourceDevice.name });
        this._notifyCol(uid, col, [{ type: 'removed', id: String(docId), data: clone(prev) }]);
    }

    _notifyRoot(uid) {
        const data = this.rootDocs.get(uid);
        for (const l of this.rootListeners) {
            if (l.uid !== uid || !l.device.online || l.device.blockRootSnapshot) continue;
            queueMicrotask(() => {
                if (!l.active || !l.device.online) return;
                l.cb({
                    exists: data !== undefined,
                    metadata: { fromCache: false, hasPendingWrites: false },
                    data: () => clone(data)
                });
            });
        }
    }

    _notifyCol(uid, col, changes) {
        const m = this._getColMap(uid, col);
        for (const l of this.colListeners) {
            if (l.uid !== uid || l.col !== col || !l.device.online) continue;
            queueMicrotask(() => {
                if (!l.active || !l.device.online) return;
                const docs = Array.from(m.entries()).map(([id, v]) => ({ id, data: () => clone(v) }));
                const docChanges = changes.map(ch => ({
                    type: ch.type,
                    doc: {
                        id: ch.id,
                        metadata: { fromCache: false, hasPendingWrites: false },
                        data: () => clone(ch.data)
                    }
                }));
                l.cb({
                    metadata: { fromCache: false, hasPendingWrites: false },
                    docs,
                    docChanges: () => docChanges
                });
            });
        }
    }

    createClientFor(device) {
        const server = this;
        return {
            enableNetwork() {},
            collection(rootCol) {
                if (rootCol === 'saas_audit_logs') {
                    return { add: async () => ({ id: 'audit' }) };
                }
                return {
                    doc(uid) {
                        return {
                            async get() {
                                if (!device.online) throw new Error('offline');
                                if (device.latencyMs) await sleep(device.latencyMs);
                                const data = server.rootDocs.get(uid);
                                return {
                                    exists: data !== undefined,
                                    metadata: { fromCache: false, hasPendingWrites: false },
                                    data: () => clone(data)
                                };
                            },
                            async set(data, opts) {
                                if (!device.online) throw new Error('Network offline');
                                if (device.failNextWrites > 0) {
                                    device.failNextWrites--;
                                    throw new Error('Simulated transient Firestore error');
                                }
                                if (device.hangWrites) {
                                    await new Promise(() => {});
                                }
                                if (device.latencyMs) await sleep(device.latencyMs);
                                server.setRoot(uid, data, !!(opts && opts.merge), device);
                            },
                            onSnapshot(cb, errCb) {
                                const entry = { uid, device, cb, errCb, active: true };
                                server.rootListeners.add(entry);
                                if (device.online && !device.blockRootSnapshot) {
                                    const delay = device.initialSnapshotDelayMs || 5;
                                    const t = setTimeout(() => {
                                        if (!entry.active || !device.online || device.blockRootSnapshot) return;
                                        const data = server.rootDocs.get(uid);
                                        cb({
                                            exists: data !== undefined,
                                            metadata: { fromCache: false, hasPendingWrites: false },
                                            data: () => clone(data)
                                        });
                                    }, delay);
                                    device._timers.add(t);
                                }
                                return () => {
                                    entry.active = false;
                                    server.rootListeners.delete(entry);
                                };
                            },
                            collection(subCol) {
                                if (subCol === 'audit_logs') {
                                    return { add: async () => ({ id: 'audit' }) };
                                }
                                return {
                                    doc(docId) {
                                        return {
                                            async set(data) {
                                                if (!device.online) throw new Error('Network offline');
                                                if (device.failDocIds.has(String(docId))) {
                                                    device.failDocIds.delete(String(docId));
                                                    throw new Error(`Simulated failure on ${subCol}/${docId}`);
                                                }
                                                if (device.failNextWrites > 0) {
                                                    device.failNextWrites--;
                                                    throw new Error('Simulated transient Firestore error');
                                                }
                                                if (device.hangDocIds.has(String(docId))) {
                                                    device.hangDocIds.delete(String(docId));
                                                    await new Promise(() => {});
                                                }
                                                if (device.latencyMs) await sleep(device.latencyMs);
                                                server.setDoc(uid, subCol, docId, data, device);
                                            },
                                            async delete() {
                                                if (!device.online) throw new Error('Network offline');
                                                if (device.failNextWrites > 0) {
                                                    device.failNextWrites--;
                                                    throw new Error('Simulated transient Firestore error');
                                                }
                                                if (device.latencyMs) await sleep(device.latencyMs);
                                                server.deleteDoc(uid, subCol, docId, device);
                                            }
                                        };
                                    },
                                    onSnapshot(cb, errCb) {
                                        const entry = { uid, col: subCol, device, cb, errCb, active: true };
                                        server.colListeners.add(entry);
                                        if (device.online) {
                                            const delay = device.initialSnapshotDelayMs || 5;
                                            const t = setTimeout(() => {
                                                if (!entry.active || !device.online) return;
                                                const m = server._getColMap(uid, subCol);
                                                const docs = Array.from(m.entries()).map(([id, v]) => ({ id, data: () => clone(v) }));
                                                const docChanges = Array.from(m.entries()).map(([id, v]) => ({
                                                    type: 'added',
                                                    doc: {
                                                        id,
                                                        metadata: { fromCache: false, hasPendingWrites: false },
                                                        data: () => clone(v)
                                                    }
                                                }));
                                                cb({
                                                    metadata: { fromCache: false, hasPendingWrites: false },
                                                    docs,
                                                    docChanges: () => docChanges
                                                });
                                            }, delay);
                                            device._timers.add(t);
                                        }
                                        return () => {
                                            entry.active = false;
                                            server.colListeners.delete(entry);
                                        };
                                    }
                                };
                            }
                        };
                    }
                };
            }
        };
    }
}

class SimDevice {
    constructor(name, server, uid, { online = true, timeScale = 10 } = {}) {
        this.name = name;
        this.server = server;
        this.uid = uid;
        this.online = online;
        this.timeScale = timeScale;
        this.indexedDB = new Map();
        this.localStorageMap = new Map();
        this.localStorageMap.set('mecanic_os_workshop_uid', uid);
        this.failNextWrites = 0;
        this.failDocIds = new Set();
        this.hangDocIds = new Set();
        this.hangWrites = false;
        this.blockRootSnapshot = false;
        this.initialSnapshotDelayMs = 5;
        this.latencyMs = 2;
        this._timers = new Set();
        this.windowListeners = new Map();
        this.docListeners = new Map();
        this.ds = null;
    }

    async boot({ startSync = true, employeeMode = false } = {}) {
        this.shutdown();
        this.windowListeners = new Map();
        this.docListeners = new Map();

        const self = this;
        const scaledSetTimeout = (fn, ms, ...args) => {
            const actualMs = Math.max(1, Math.round((ms || 0) / self.timeScale));
            const id = setTimeout(() => {
                self._timers.delete(id);
                fn(...args);
            }, actualMs);
            self._timers.add(id);
            return id;
        };
        const scaledClearTimeout = (id) => {
            self._timers.delete(id);
            clearTimeout(id);
        };

        const localStorage = {
            getItem: (k) => (self.localStorageMap.has(k) ? self.localStorageMap.get(k) : null),
            setItem: (k, v) => self.localStorageMap.set(k, String(v)),
            removeItem: (k) => self.localStorageMap.delete(k)
        };
        const sessionStorage = {
            getItem: () => null,
            setItem: () => {},
            removeItem: () => {}
        };
        const localforage = {
            config: () => {},
            getItem: async (k) => (self.indexedDB.has(k) ? clone(self.indexedDB.get(k)) : null),
            setItem: async (k, v) => { self.indexedDB.set(k, clone(v)); },
            removeItem: async (k) => { self.indexedDB.delete(k); }
        };
        const windowObj = {
            addEventListener: (ev, cb) => {
                if (!self.windowListeners.has(ev)) self.windowListeners.set(ev, []);
                self.windowListeners.get(ev).push(cb);
            },
            updateCloudStatusUI: () => {},
            updateUserUI: () => {},
            updateSidebarBrand: () => {}
        };
        const documentObj = {
            visibilityState: 'visible',
            addEventListener: (ev, cb) => {
                if (!self.docListeners.has(ev)) self.docListeners.set(ev, []);
                self.docListeners.get(ev).push(cb);
            }
        };

        const dbFirestore = this.server.createClientFor(this);
        const context = vm.createContext({
            console: { log: () => {}, warn: () => {}, error: () => {} },
            setTimeout: scaledSetTimeout,
            clearTimeout: scaledClearTimeout,
            Promise,
            Date,
            Math,
            JSON,
            Object,
            Array,
            Set,
            Map,
            String,
            Number,
            Boolean,
            Error,
            parseInt,
            parseFloat,
            isNaN,
            localStorage,
            sessionStorage,
            localforage,
            window: windowObj,
            document: documentObj,
            navigator: { userAgent: `SimDevice/${this.name}` },
            dbFirestore,
            currentFirebaseUser: { email: `${this.name}@mistercars.sv`, uid: this.uid },
            firebase: {
                apps: [{}],
                firestore: () => ({ enablePersistence: async () => {} }),
                auth: () => ({ currentUser: { getIdToken: async () => 'tok' } })
            },
            getWorkshopOwnerUid: () => this.uid,
            smartRefreshView: () => {},
            handleRouting: () => {},
            updateNotifications: () => {}
        });

        vm.runInContext(dataServiceSource + '\n;globalThis.__dataService = dataService;', context);
        this.ds = context.__dataService;
        await this.ds.init();
        if (startSync) {
            this.ds.startSync(this.uid, employeeMode);
        }
    }

    shutdown() {
        if (this.ds) {
            try { this.ds.stopSync(); } catch (e) {}
        }
        for (const id of this._timers) clearTimeout(id);
        this._timers.clear();
        this.ds = null;
    }

    setOnline(state) {
        const wasOffline = !this.online;
        this.online = state;
        if (state && wasOffline) {
            const cbs = this.windowListeners.get('online') || [];
            cbs.forEach(cb => cb());
        }
    }

    async addCliente(id, nombre) {
        this.ds.cache.clientes = this.ds.cache.clientes || [];
        this.ds.cache.clientes.push({ Codigo_Cliente: id, Nombre: nombre });
        await this.ds.save(this.ds.cache);
    }

    async addPresupuesto(id, clienteId, total, estado = 'Pendiente') {
        this.ds.cache.presupuestos = this.ds.cache.presupuestos || [];
        this.ds.cache.presupuestos.push({ 'ID Presupuesto': id, Codigo_Cliente: clienteId, Total: total, Estado: estado });
        await this.ds.save(this.ds.cache);
    }

    async editPresupuesto(id, patch) {
        const p = (this.ds.cache.presupuestos || []).find(x => x['ID Presupuesto'] === id);
        if (!p) throw new Error(`Presupuesto ${id} not found on ${this.name}`);
        Object.assign(p, patch);
        await this.ds.save(this.ds.cache);
    }

    async deletePresupuesto(id) {
        this.ds.cache.presupuestos = (this.ds.cache.presupuestos || []).filter(x => x['ID Presupuesto'] !== id);
        await this.ds.save(this.ds.cache);
    }
}

const UID = 'mister-cars-uid';
const REAL_CONFIG = {
    nombre: 'MISTER CARS',
    nombre_comercial: 'Mister Cars',
    mostrar_iva_presupuesto: 'no',
    formato_presupuesto: 'moderno_facturallama',
    color_presupuesto: '#dc2626'
};

describe('dataService sincronización multi-equipo', () => {
    test('a) 6 equipos online en paralelo creando clientes y presupuestos', async () => {
        const server = new MockFirestoreServer();
        server.seedRoot(UID, { config_taller: REAL_CONFIG });
        const devices = [];
        try {
            for (let i = 1; i <= 6; i++) {
                const d = new SimDevice(`PC-${i}`, server, UID);
                await d.boot();
                devices.push(d);
            }
            await sleep(60);

            await Promise.all(devices.map(async (d, idx) => {
                await d.addCliente(`CLI-${idx + 1}A`, `Cliente ${idx + 1}A`);
                await d.addPresupuesto(`PRE-${idx + 1}A`, `CLI-${idx + 1}A`, (idx + 1) * 100);
                await d.addCliente(`CLI-${idx + 1}B`, `Cliente ${idx + 1}B`);
                await d.addPresupuesto(`PRE-${idx + 1}B`, `CLI-${idx + 1}B`, (idx + 1) * 150);
            }));
            await sleep(120);

            assert.equal(Object.keys(server.getCol(UID, 'clientes')).length, 12);
            assert.equal(Object.keys(server.getCol(UID, 'presupuestos')).length, 12);
            for (const d of devices) {
                assert.equal((d.ds.cache.clientes || []).length, 12);
                assert.equal((d.ds.cache.presupuestos || []).length, 12);
            }
        } finally {
            devices.forEach(d => d.shutdown());
        }
    });

    test('b) Corte de red en 2 de 6 equipos, trabajo offline y reconexión', async () => {
        const server = new MockFirestoreServer();
        server.seedRoot(UID, { config_taller: REAL_CONFIG });
        server.seedDoc(UID, 'presupuestos', 'PRE-BASE', { 'ID Presupuesto': 'PRE-BASE', Total: 50, Estado: 'Abierto' });

        const devices = [];
        try {
            for (let i = 1; i <= 6; i++) {
                const d = new SimDevice(`PC-${i}`, server, UID);
                await d.boot();
                devices.push(d);
            }
            await sleep(80);

            devices[1].setOnline(false);
            devices[2].setOnline(false);

            await devices[1].addPresupuesto('PRE-OFF-2', 'CLI-2', 220);
            await devices[2].addPresupuesto('PRE-OFF-3', 'CLI-3', 330);

            await devices[0].addPresupuesto('PRE-ON-1', 'CLI-1', 110);
            await devices[3].addPresupuesto('PRE-ON-4', 'CLI-4', 440);
            await devices[4].addPresupuesto('PRE-ON-5', 'CLI-5', 550);
            await devices[5].addPresupuesto('PRE-ON-6', 'CLI-6', 660);

            await sleep(100);
            assert.equal(Object.keys(server.getCol(UID, 'presupuestos')).length, 5);

            devices[1].setOnline(true);
            devices[2].setOnline(true);
            await sleep(500);

            assert.equal(Object.keys(server.getCol(UID, 'presupuestos')).length, 7);
            for (const d of devices) {
                assert.equal((d.ds.cache.presupuestos || []).length, 7);
            }
        } finally {
            devices.forEach(d => d.shutdown());
        }
    });

    test('c) Guardar sin internet, cerrar la app y reabrir con red', async () => {
        const server = new MockFirestoreServer();
        server.seedRoot(UID, { config_taller: REAL_CONFIG });
        server.seedDoc(UID, 'presupuestos', 'PRE-1', { 'ID Presupuesto': 'PRE-1', Total: 100, Estado: 'Abierto' });

        const pc1 = new SimDevice('PC-1', server, UID);
        const pc2 = new SimDevice('PC-2', server, UID);
        try {
            await pc1.boot();
            await pc2.boot();
            await sleep(350);

            pc2.setOnline(false);
            await pc2.addPresupuesto('PRE-OFF-CLOSE', 'CLI-X', 999);
            await pc2.editPresupuesto('PRE-1', { Total: 175 });
            pc2.shutdown();

            const inServerWhileClosed = server.getCol(UID, 'presupuestos');
            assert.equal(inServerWhileClosed['PRE-OFF-CLOSE'], undefined);
            assert.equal(inServerWhileClosed['PRE-1'].Total, 100);

            pc2.setOnline(true);
            await pc2.boot();
            await sleep(450);

            const srvAfter = server.getCol(UID, 'presupuestos');
            assert.ok(srvAfter['PRE-OFF-CLOSE']);
            assert.equal(srvAfter['PRE-1'].Total, 175);
            assert.ok((pc1.ds.cache.presupuestos || []).some(p => p['ID Presupuesto'] === 'PRE-OFF-CLOSE'));
            assert.equal((pc1.ds.cache.presupuestos || []).find(p => p['ID Presupuesto'] === 'PRE-1')?.Total, 175);
        } finally {
            pc1.shutdown();
            pc2.shutdown();
        }
    });

    test('d) Fallo parcial + timeout de escritura con reintento automático', async () => {
        const server = new MockFirestoreServer();
        server.seedRoot(UID, { config_taller: REAL_CONFIG });
        const pc1 = new SimDevice('PC-1', server, UID, { timeScale: 20 });
        try {
            await pc1.boot();
            await sleep(60);

            pc1.hangDocIds.add('PRE-TIMEOUT');
            pc1.failDocIds.add('PRE-FAIL');

            pc1.ds.cache.presupuestos.push(
                { 'ID Presupuesto': 'PRE-OK', Total: 10 },
                { 'ID Presupuesto': 'PRE-FAIL', Total: 20 },
                { 'ID Presupuesto': 'PRE-TIMEOUT', Total: 30 }
            );
            await pc1.ds.save(pc1.ds.cache);

            const afterFirstTry = Object.keys(server.getCol(UID, 'presupuestos')).sort();
            assert.deepEqual(afterFirstTry, ['PRE-OK']);

            await sleep(400);
            const afterRetry = Object.keys(server.getCol(UID, 'presupuestos')).sort();
            assert.deepEqual(afterRetry, ['PRE-FAIL', 'PRE-OK', 'PRE-TIMEOUT']);
        } finally {
            pc1.shutdown();
        }
    });

    test('e) Protección v97: equipo nuevo no pisa config_taller y adopta la config real', async () => {
        const server = new MockFirestoreServer();
        server.seedRoot(UID, { config_taller: REAL_CONFIG });

        const pcNuevo = new SimDevice('PC-6-NUEVO', server, UID);
        pcNuevo.blockRootSnapshot = true;
        try {
            await pcNuevo.boot();
            pcNuevo.ds.cache.config_taller = {
                nombre: 'Taller Demo',
                mostrar_iva_presupuesto: 'si',
                formato_presupuesto: 'clasico',
                color_presupuesto: '#000000'
            };
            await pcNuevo.addCliente('CLI-NEW', 'Cliente Nuevo');
            await sleep(60);

            const cfgAfterEarlySave = server.getRoot(UID).config_taller;
            assert.equal(cfgAfterEarlySave.mostrar_iva_presupuesto, 'no');
            assert.equal(cfgAfterEarlySave.formato_presupuesto, 'moderno_facturallama');
            assert.ok(server.getCol(UID, 'clientes')['CLI-NEW']);

            pcNuevo.blockRootSnapshot = false;
            server._notifyRoot(UID);
            await sleep(60);

            assert.equal(pcNuevo.ds.cache.config_taller.mostrar_iva_presupuesto, 'no');
            assert.equal(pcNuevo.ds.cache.config_taller.formato_presupuesto, 'moderno_facturallama');
        } finally {
            pcNuevo.shutdown();
        }
    });

    test('f) Conciliación de borrados (equipo apagado no resucita registro borrado por otro)', async () => {
        const server = new MockFirestoreServer();
        server.seedRoot(UID, { config_taller: REAL_CONFIG });
        server.seedDoc(UID, 'presupuestos', 'PRE-A', { 'ID Presupuesto': 'PRE-A', Total: 100 });
        server.seedDoc(UID, 'presupuestos', 'PRE-B', { 'ID Presupuesto': 'PRE-B', Total: 200 });

        const pc1 = new SimDevice('PC-1', server, UID);
        const pc5 = new SimDevice('PC-5', server, UID);
        try {
            await pc1.boot();
            await pc5.boot();
            await sleep(350);

            pc5.shutdown();
            await pc1.deletePresupuesto('PRE-A');
            await sleep(50);

            await pc5.boot();
            await sleep(450);

            const srvPres = server.getCol(UID, 'presupuestos');
            const pc5Ids = (pc5.ds.cache.presupuestos || []).map(p => p['ID Presupuesto']);
            assert.equal(srvPres['PRE-A'], undefined);
            assert.ok(srvPres['PRE-B']);
            assert.equal(pc5Ids.includes('PRE-A'), false);
            assert.equal(pc5Ids.includes('PRE-B'), true);
        } finally {
            pc1.shutdown();
            pc5.shutdown();
        }
    });

    test('g) Cierre rápido (<1.5s) tras crear online y borrado por otro equipo: NO resucita gracias a _persistBaselineNow', async () => {
        const server = new MockFirestoreServer();
        server.seedRoot(UID, { config_taller: REAL_CONFIG });
        server.seedDoc(UID, 'presupuestos', 'PRE-KEEP', { 'ID Presupuesto': 'PRE-KEEP', Total: 50 });

        const pc1 = new SimDevice('PC-1', server, UID);
        const pc2 = new SimDevice('PC-2', server, UID);
        try {
            await pc1.boot();
            await pc2.boot();
            await sleep(350);

            await pc1.addPresupuesto('PRE-FAST', 'CLI-1', 500);
            pc1.shutdown(); // cierre inmediato (<1.5s)

            await sleep(50);
            const pc2HadIt = (pc2.ds.cache.presupuestos || []).some(p => p['ID Presupuesto'] === 'PRE-FAST');
            assert.equal(pc2HadIt, true);

            await pc2.deletePresupuesto('PRE-FAST');
            await sleep(50);

            await pc1.boot();
            await sleep(450);

            const srvPres = server.getCol(UID, 'presupuestos');
            assert.equal(srvPres['PRE-FAST'], undefined);
            assert.ok(srvPres['PRE-KEEP']);
        } finally {
            pc1.shutdown();
            pc2.shutdown();
        }
    });

    test('h) Conflicto sobre el mismo documento (1 online vs 1 offline): convergencia sin corrupción', async () => {
        const server = new MockFirestoreServer();
        server.seedRoot(UID, { config_taller: REAL_CONFIG });
        server.seedDoc(UID, 'presupuestos', 'PRE-CONF', { 'ID Presupuesto': 'PRE-CONF', Total: 100, Nota: 'inicial' });

        const pc1 = new SimDevice('PC-1', server, UID);
        const pc2 = new SimDevice('PC-2', server, UID);
        try {
            await pc1.boot();
            await pc2.boot();
            await sleep(350);

            pc2.setOnline(false);
            await pc1.editPresupuesto('PRE-CONF', { Total: 200, Nota: 'editado PC-1 online' });
            await pc2.editPresupuesto('PRE-CONF', { Total: 250, Nota: 'editado PC-2 offline' });

            pc2.setOnline(true);
            await sleep(450);

            const finalDoc = server.getCol(UID, 'presupuestos')['PRE-CONF'];
            assert.ok(finalDoc);
            assert.equal(pc1.ds.cache.presupuestos[0].Total, finalDoc.Total);
            assert.equal(pc2.ds.cache.presupuestos[0].Total, finalDoc.Total);
            assert.equal(pc1.ds.cache.presupuestos[0].Nota, finalDoc.Nota);
            assert.equal(pc2.ds.cache.presupuestos[0].Nota, finalDoc.Nota);
        } finally {
            pc1.shutdown();
            pc2.shutdown();
        }
    });
});
