/**
 * Mecanic OS - Data Abstraction Layer
 * Handles async database persistence, memory caching, and native Firestore collections sync.
 */

// Define mapping for all collections in Mecanic OS
const collectionConfigs = [
    { name: 'clientes', path: 'clientes', key: 'Codigo_Cliente' },
    { name: 'vehiculos', path: 'vehiculos', key: 'ID_Vehiculo' },
    { name: 'presupuestos', path: 'presupuestos', key: 'ID Presupuesto' },
    { name: 'productos', path: 'productos', key: 'ID_ Producto' },
    { name: 'mano_obra', path: 'mano_obra', key: 'ID_ManoObra' },
    { name: 'revisiones', path: 'revisiones', key: 'ID_Revision' },
    { name: 'tecnicos', path: 'tecnicos', key: 'Tecnico_ID' },
    { name: 'detalle_productos', path: 'detalle_productos', key: 'DPP' },
    { name: 'detalle_mano_obra', path: 'detalle_mano_obra', key: 'ID_DetalleMO' },
    { name: 'abonos_credito', path: 'abonos_credito', key: 'ID_Abono' },
    { name: 'movs_inventario', path: 'movs_inventario', key: 'id_Mov' },
    { name: 'venta_rapida', path: 'venta_rapida', key: 'ID_Venta_Rapida' },
    { name: 'gastos', path: 'gastos', key: 'ID Gasto' },
    { name: 'pagos_vr', path: 'pagos_vr', key: 'ID_Pago' },
    { name: 'pagos', path: 'pagos', key: 'ID Pago' },
    { name: 'promociones', path: 'promociones', key: 'ID_Promocion' },
    { name: 'pagos_comisiones', path: 'pagos_comisiones', key: 'ID_Pago_Comision' },
    { name: 'proveedores', path: 'proveedores', key: 'ID_Proveedor' },
    { name: 'compras', path: 'compras', key: 'ID_Compra' },
    { name: 'abonos_proveedores', path: 'abonos_proveedores', key: 'ID_Abono_Prov' },
    { name: 'ingresos', path: 'ingresos', key: 'ID_Ingreso' },
    { name: 'cajas_sesiones', path: 'cajas_sesiones', key: 'id_sesion' },
    { name: 'caja_movimientos', path: 'caja_movimientos', key: 'id_movimiento' },
    { name: 'marcas_vehiculos', path: 'marcas_vehiculos', key: 'id' },
    { name: 'modelos_vehiculos', path: 'modelos_vehiculos', key: 'id' }
];

const dataService = {
    cache: null,
    lastSyncedState: null,
    activeUserUid: null,      // UID de Firebase Auth del dueño (para writes propios)
    workshopOwnerUid: null,   // UID del taller (puede ser del dueño o compartido por empleados)
    readOnlyMode: false,      // true cuando el dispositivo es de un empleado (sin Firebase Auth propio)
    isSaving: false,          // true cuando hay una escritura activa hacia Firestore o storage
    saveQueue: Promise.resolve(), // Cola serializada de operaciones de guardado
    listeners: [],

    async getStorageItem(key) {
        if (typeof localforage !== 'undefined') {
            try {
                return await localforage.getItem(key);
            } catch (e) {
                console.error("localforage.getItem failed:", e);
            }
        }
        try {
            const val = localStorage.getItem(key);
            return val ? JSON.parse(val) : null;
        } catch (e) {
            console.error("localStorage.getItem failed:", e);
            return null;
        }
    },

    async setStorageItem(key, value) {
        if (typeof localforage !== 'undefined') {
            try {
                return await localforage.setItem(key, value);
            } catch (e) {
                console.error("localforage.setItem failed:", e);
            }
        }
        try {
            return localStorage.setItem(key, JSON.stringify(value));
        } catch (e) {
            console.error("localStorage.setItem failed:", e);
        }
    },

    async removeStorageItem(key) {
        if (typeof localforage !== 'undefined') {
            try {
                return await localforage.removeItem(key);
            } catch (e) {
                console.error("localforage.removeItem failed:", e);
            }
        }
        try {
            return localStorage.removeItem(key);
        } catch (e) {
            console.error("localStorage.removeItem failed:", e);
        }
    },

    // Secure Audit Trail Logger (Saved to saas_audit_logs for Super Admin only)
    async logAuditEvent({ accion, modulo, resumen, cambios, workshopId, workshopName }) {
        try {
            if (typeof dbFirestore === 'undefined' || !dbFirestore) return;

            let activeUser = null;
            try {
                const userStr = sessionStorage.getItem('mecanic_os_active_user');
                if (userStr) activeUser = JSON.parse(userStr);
            } catch (e) {}

            const userName = activeUser ? (activeUser.Nombre_Completo || activeUser.Nombre || 'Usuario') : 'Sin perfil seleccionado';
            const userRole = activeUser ? (activeUser.Nivel_Acceso || 'Administrador') : 'Administrador';
            const userId = activeUser ? (activeUser.Tecnico_ID || '') : '';
            const firebaseEmail = (typeof currentFirebaseUser !== 'undefined' && currentFirebaseUser) ? currentFirebaseUser.email : 'system';
            const targetWorkshopId = workshopId || this.activeUserUid || localStorage.getItem('mecanic_os_workshop_uid') || 'desconocido';
            const targetWorkshopName = workshopName || (this.cache && this.cache.config_taller && (this.cache.config_taller.nombre_comercial || this.cache.config_taller.nombre)) || 'Taller';

            const auditEntry = {
                timestamp: new Date().toISOString(),
                timestamp_millis: Date.now(),
                workshopId: targetWorkshopId,
                workshopName: targetWorkshopName,
                usuario: {
                    id: userId,
                    nombre: userName,
                    rol: userRole,
                    email: firebaseEmail
                },
                accion: accion || 'ACCION_GENERAL',
                modulo: modulo || 'General',
                resumen: resumen || '',
                cambios: cambios || {},
                userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : ''
            };

            // Write to central collection for Super Admin view
            await dbFirestore.collection("saas_audit_logs").add(auditEntry);

            // Also mirror under the workshop document
            if (targetWorkshopId && targetWorkshopId !== 'desconocido') {
                try {
                    await dbFirestore.collection("workshops").doc(targetWorkshopId).collection("audit_logs").add(auditEntry);
                } catch (mirrorErr) {
                    // Ignore mirror error
                }
            }
        } catch (err) {
            console.warn("[Audit] Could not record audit log:", err);
        }
    },

    // Initialize database cache from storage and setup Firestore persistence
    async init() {
        try {
            if (typeof localforage !== 'undefined') {
                localforage.config({
                    name: 'MecanicOS',
                    storeName: 'database'
                });
            }
        } catch (e) {
            console.error("localforage config failed:", e);
        }

        let dbData = null;
        try {
            // Automatic transparent migration from localStorage to IndexedDB
            const oldDbStr = localStorage.getItem('mecanic_os_db');
            if (oldDbStr) {
                console.log("IndexedDB Migration: Found legacy localStorage database. Migrating...");
                try {
                    dbData = JSON.parse(oldDbStr);
                    await this.setStorageItem('mecanic_os_db', dbData);
                    
                    const dteConfig = localStorage.getItem('mecanic_os_dte_config');
                    if (dteConfig) {
                        await this.setStorageItem('mecanic_os_dte_config', JSON.parse(dteConfig));
                        await this.removeStorageItem('mecanic_os_dte_config');
                    }
                    const fbConfig = localStorage.getItem('mecanic_os_firebase_config');
                    if (fbConfig) {
                        await this.setStorageItem('mecanic_os_firebase_config', JSON.parse(fbConfig));
                        await this.removeStorageItem('mecanic_os_firebase_config');
                    }
                    await this.removeStorageItem('mecanic_os_db');
                    console.log("IndexedDB Migration: Completed successfully.");
                } catch (e) {
                    console.error("IndexedDB Migration Error:", e);
                }
            } else {
                dbData = await this.getStorageItem('mecanic_os_db');
            }
        } catch (storageErr) {
            console.error("Storage migration / fetch failed (likely Incognito storage block):", storageErr);
        }
        const defaultRolePermissions = {
            "Administrador": [
                "taller-dashboard", "citas", "clientes-vehiculos", "ingresos", "revision-21", "presupuestos", "kanban",
                "facturador", "venta-rapida", "cuentas-cobrar", "inventario", "gastos", "planilla",
                "dashboard-bi", "configuracion", "comisiones"
            ],
            "Técnico": [
                "taller-dashboard", "clientes-vehiculos", "ingresos", "revision-21", "kanban", "comisiones"
            ],
            "Recepcionista": [
                "taller-dashboard", "citas", "clientes-vehiculos", "ingresos", "revision-21", "presupuestos", "kanban",
                "facturador", "venta-rapida", "caja", "cuentas-cobrar", "comisiones"
            ]
        };

        const defaultPlans = [
            { id: 'plan-mensual', nombre: 'Licencia Mensual', precio: 50.00, implementacion: 100.00, descripcion: 'Inversión inicial baja ($100 implementación + $50/mes)', max_usuarios: 99, features: ['Sistema Mecanic OS completo', 'Facturación DTE MH El Salvador', 'Inspección 21 Puntos & Recepción', 'Inventario, Kárdex & Caja', 'Planilla Legal & BI'] },
            { id: 'plan-vitalicio', nombre: 'Licencia Vitalicia', precio: 19.99, implementacion: 600.00, descripcion: 'Dueño de la licencia ($600 pago único + $19.99/mes cloud/DTE)', max_usuarios: 99, features: ['Propiedad permanente del Software', 'Mantenimiento mensual reducido ($19.99/mes)', 'Servidor en la Nube y Base de Datos Firebase', 'Facturación DTE MH Ilimitada', 'Todos los módulos incluidos'] }
        ];

        const defaultCoupons = [
            { codigo: 'BIENVENIDO50', tipo: 'porcentaje', valor: 50, descripcion: '50% de descuento en el primer pago', activo: true, expiracion: '2026-12-31' },
            { codigo: 'MECANICFREE', tipo: 'porcentaje', valor: 100, descripcion: '100% de descuento (acceso gratuito temporal)', activo: true, expiracion: '2026-12-31' },
            { codigo: 'OS15OFF', tipo: 'fijo', valor: 15, descripcion: '$15 de descuento fijo', activo: true, expiracion: '2026-12-31' }
        ];

        if (!dbData) {
            // Fallback default schema structure
            this.cache = {
                clientes: [],
                vehiculos: [],
                productos: [],
                mano_obra: [],
                presupuestos: [],
                revisiones: [],
                tecnicos: [],
                pagos_comisiones: [],
                promociones: [],
                role_permissions: defaultRolePermissions,
                saas_state: {
                    status: 'guest',
                    workshopData: null,
                    termsSigned: false,
                    signatureName: '',
                    signedAt: null
                },
                solicitudes_registro: [],
                saas_payments: [],
                saas_plans: defaultPlans,
                saas_coupons: defaultCoupons,
                saas_config: {
                    wompi: { clientId: '', clientSecret: '', appId: '' },
                    dte: { apiKey: 'test_sk_mecanicos_default_sandbox_key_998877' }
                },
                proveedores: [],
                compras: [],
                abonos_proveedores: []
            };
            await this.setStorageItem('mecanic_os_db', this.cache);
        } else {
            this.cache = dbData;
            
            // Self-healing database check for missing objects
            let changed = false;
            if (!this.cache.clientes) { this.cache.clientes = []; changed = true; }
            if (!this.cache.vehiculos) { this.cache.vehiculos = []; changed = true; }
            if (!this.cache.productos) { this.cache.productos = []; changed = true; }
            if (!this.cache.mano_obra) { this.cache.mano_obra = []; changed = true; }
            if (!this.cache.presupuestos) { this.cache.presupuestos = []; changed = true; }
            if (!this.cache.revisiones) { this.cache.revisiones = []; changed = true; }
            if (!this.cache.tecnicos) { this.cache.tecnicos = []; changed = true; }
            if (!this.cache.pagos_comisiones) { this.cache.pagos_comisiones = []; changed = true; }
            if (!this.cache.pagos) { this.cache.pagos = []; changed = true; }
            if (!this.cache.promociones) { this.cache.promociones = []; changed = true; }
            if (!this.cache.role_permissions) { this.cache.role_permissions = defaultRolePermissions; changed = true; }
            if (!this.cache.saas_state) {
                this.cache.saas_state = {
                    status: 'guest',
                    workshopData: null,
                    termsSigned: false,
                    signatureName: '',
                    signedAt: null
                };
                changed = true;
            }
            if (!this.cache.solicitudes_registro) { this.cache.solicitudes_registro = []; changed = true; }
            if (!this.cache.saas_payments) { this.cache.saas_payments = []; changed = true; }
            if (!this.cache.proveedores) { this.cache.proveedores = []; changed = true; }
            if (!this.cache.compras) { this.cache.compras = []; changed = true; }
            if (!this.cache.abonos_proveedores) { this.cache.abonos_proveedores = []; changed = true; }
            if (!this.cache.saas_plans) { this.cache.saas_plans = defaultPlans; changed = true; }
            if (!this.cache.saas_coupons) { this.cache.saas_coupons = defaultCoupons; changed = true; }
            if (!this.cache.saas_config) {
                this.cache.saas_config = {
                    wompi: { clientId: '', clientSecret: '', appId: '' },
                    dte: { apiKey: 'test_sk_mecanicos_default_sandbox_key_998877' }
                };
                changed = true;
            }
            if (!this.cache.cajas_sesiones) { this.cache.cajas_sesiones = []; changed = true; }
            if (!this.cache.caja_movimientos) { this.cache.caja_movimientos = []; changed = true; }
            
            const defaultMarcas = [
                { id: 'marca-toyota', nombre: 'Toyota', activa: true },
                { id: 'marca-nissan', nombre: 'Nissan', activa: true },
                { id: 'marca-hyundai', nombre: 'Hyundai', activa: true },
                { id: 'marca-kia', nombre: 'Kia', activa: true },
                { id: 'marca-honda', nombre: 'Honda', activa: true },
                { id: 'marca-mitsubishi', nombre: 'Mitsubishi', activa: true },
                { id: 'marca-mazda', nombre: 'Mazda', activa: true },
                { id: 'marca-ford', nombre: 'Ford', activa: true },
                { id: 'marca-chevrolet', nombre: 'Chevrolet', activa: true },
                { id: 'marca-isuzu', nombre: 'Isuzu', activa: true },
                { id: 'marca-suzuki', nombre: 'Suzuki', activa: true },
                { id: 'marca-hino', nombre: 'Hino', activa: true },
                { id: 'marca-freightliner', nombre: 'Freightliner', activa: true },
                { id: 'marca-international', nombre: 'International', activa: true },
                { id: 'marca-volkswagen', nombre: 'Volkswagen', activa: true },
                { id: 'marca-jeep', nombre: 'Jeep', activa: true },
                { id: 'marca-bmw', nombre: 'BMW', activa: true },
                { id: 'marca-mercedes', nombre: 'Mercedes-Benz', activa: true }
            ];

            const defaultModelos = [
                // Toyota
                { id: 'mod-toy-hilux', marca_id: 'marca-toyota', marca_nombre: 'Toyota', nombre: 'Hilux' },
                { id: 'mod-toy-corolla', marca_id: 'marca-toyota', marca_nombre: 'Toyota', nombre: 'Corolla' },
                { id: 'mod-toy-yaris', marca_id: 'marca-toyota', marca_nombre: 'Toyota', nombre: 'Yaris' },
                { id: 'mod-toy-rav4', marca_id: 'marca-toyota', marca_nombre: 'Toyota', nombre: 'RAV4' },
                { id: 'mod-toy-4runner', marca_id: 'marca-toyota', marca_nombre: 'Toyota', nombre: '4Runner' },
                { id: 'mod-toy-prado', marca_id: 'marca-toyota', marca_nombre: 'Toyota', nombre: 'Land Cruiser Prado' },
                { id: 'mod-toy-hiace', marca_id: 'marca-toyota', marca_nombre: 'Toyota', nombre: 'Hiace' },
                { id: 'mod-toy-tacoma', marca_id: 'marca-toyota', marca_nombre: 'Toyota', nombre: 'Tacoma' },
                // Nissan
                { id: 'mod-nis-frontier', marca_id: 'marca-nissan', marca_nombre: 'Nissan', nombre: 'Frontier / NP300' },
                { id: 'mod-nis-sentra', marca_id: 'marca-nissan', marca_nombre: 'Nissan', nombre: 'Sentra' },
                { id: 'mod-nis-versa', marca_id: 'marca-nissan', marca_nombre: 'Nissan', nombre: 'Versa' },
                { id: 'mod-nis-rogue', marca_id: 'marca-nissan', marca_nombre: 'Nissan', nombre: 'Rogue / X-Trail' },
                { id: 'mod-nis-kicks', marca_id: 'marca-nissan', marca_nombre: 'Nissan', nombre: 'Kicks' },
                { id: 'mod-nis-urvan', marca_id: 'marca-nissan', marca_nombre: 'Nissan', nombre: 'Urvan' },
                // Hyundai
                { id: 'mod-hyu-elantra', marca_id: 'marca-hyundai', marca_nombre: 'Hyundai', nombre: 'Elantra' },
                { id: 'mod-hyu-accent', marca_id: 'marca-hyundai', marca_nombre: 'Hyundai', nombre: 'Accent' },
                { id: 'mod-hyu-tucson', marca_id: 'marca-hyundai', marca_nombre: 'Hyundai', nombre: 'Tucson' },
                { id: 'mod-hyu-santafe', marca_id: 'marca-hyundai', marca_nombre: 'Hyundai', nombre: 'Santa Fe' },
                { id: 'mod-hyu-h100', marca_id: 'marca-hyundai', marca_nombre: 'Hyundai', nombre: 'H-100 / Porter' },
                // Kia
                { id: 'mod-kia-rio', marca_id: 'marca-kia', marca_nombre: 'Kia', nombre: 'Rio' },
                { id: 'mod-kia-forte', marca_id: 'marca-kia', marca_nombre: 'Kia', nombre: 'Forte / Cerato' },
                { id: 'mod-kia-sportage', marca_id: 'marca-kia', marca_nombre: 'Kia', nombre: 'Sportage' },
                { id: 'mod-kia-sorento', marca_id: 'marca-kia', marca_nombre: 'Kia', nombre: 'Sorento' },
                { id: 'mod-kia-k2700', marca_id: 'marca-kia', marca_nombre: 'Kia', nombre: 'K2700 / Bongo' },
                // Honda
                { id: 'mod-hon-civic', marca_id: 'marca-honda', marca_nombre: 'Honda', nombre: 'Civic' },
                { id: 'mod-hon-crv', marca_id: 'marca-honda', marca_nombre: 'Honda', nombre: 'CR-V' },
                { id: 'mod-hon-accord', marca_id: 'marca-honda', marca_nombre: 'Honda', nombre: 'Accord' },
                { id: 'mod-hon-hrv', marca_id: 'marca-honda', marca_nombre: 'Honda', nombre: 'HR-V' },
                // Mitsubishi
                { id: 'mod-mit-l200', marca_id: 'marca-mitsubishi', marca_nombre: 'Mitsubishi', nombre: 'L200 / Sportero' },
                { id: 'mod-mit-montero', marca_id: 'marca-mitsubishi', marca_nombre: 'Mitsubishi', nombre: 'Montero Sport' },
                { id: 'mod-mit-outlander', marca_id: 'marca-mitsubishi', marca_nombre: 'Mitsubishi', nombre: 'Outlander' },
                { id: 'mod-mit-canter', marca_id: 'marca-mitsubishi', marca_nombre: 'Mitsubishi', nombre: 'Fuso Canter' },
                // Mazda
                { id: 'mod-maz-mazda3', marca_id: 'marca-mazda', marca_nombre: 'Mazda', nombre: 'Mazda 3' },
                { id: 'mod-maz-cx5', marca_id: 'marca-mazda', marca_nombre: 'Mazda', nombre: 'CX-5' },
                { id: 'mod-maz-bt50', marca_id: 'marca-mazda', marca_nombre: 'Mazda', nombre: 'BT-50' },
                // Ford
                { id: 'mod-for-ranger', marca_id: 'marca-ford', marca_nombre: 'Ford', nombre: 'Ranger' },
                { id: 'mod-for-f150', marca_id: 'marca-ford', marca_nombre: 'Ford', nombre: 'F-150' },
                { id: 'mod-for-explorer', marca_id: 'marca-ford', marca_nombre: 'Ford', nombre: 'Explorer' },
                { id: 'mod-for-escape', marca_id: 'marca-ford', marca_nombre: 'Ford', nombre: 'Escape' },
                // Chevrolet
                { id: 'mod-che-colorado', marca_id: 'marca-chevrolet', marca_nombre: 'Chevrolet', nombre: 'Colorado / S10' },
                { id: 'mod-che-silverado', marca_id: 'marca-chevrolet', marca_nombre: 'Chevrolet', nombre: 'Silverado' },
                { id: 'mod-che-spark', marca_id: 'marca-chevrolet', marca_nombre: 'Chevrolet', nombre: 'Spark' },
                { id: 'mod-che-trax', marca_id: 'marca-chevrolet', marca_nombre: 'Chevrolet', nombre: 'Trax / Tracker' },
                // Isuzu
                { id: 'mod-isu-dmax', marca_id: 'marca-isuzu', marca_nombre: 'Isuzu', nombre: 'D-Max' },
                { id: 'mod-isu-npr', marca_id: 'marca-isuzu', marca_nombre: 'Isuzu', nombre: 'NPR / NQR' },
                // Pesados / Otros
                { id: 'mod-hin-500', marca_id: 'marca-hino', marca_nombre: 'Hino', nombre: 'Serie 300 / 500' },
                { id: 'mod-fre-cascadia', marca_id: 'marca-freightliner', marca_nombre: 'Freightliner', nombre: 'Cascadia / M2' }
            ];

            if (!this.cache.marcas_vehiculos || this.cache.marcas_vehiculos.length === 0) {
                this.cache.marcas_vehiculos = defaultMarcas;
                changed = true;
            }
            if (!this.cache.modelos_vehiculos || this.cache.modelos_vehiculos.length === 0) {
                this.cache.modelos_vehiculos = defaultModelos;
                changed = true;
            }
            
            // Self-healing: Deduplicate collections based on primary keys to resolve local storage inconsistencies
            collectionConfigs.forEach(config => {
                if (this.cache[config.name] && Array.isArray(this.cache[config.name])) {
                    const seen = new Set();
                    this.cache[config.name] = this.cache[config.name].filter(item => {
                        const val = item[config.key];
                        if (!val) return true;
                        if (seen.has(val)) {
                            changed = true;
                            return false;
                        }
                        seen.add(val);
                        return true;
                    });
                }
            });
            
            if (changed) {
                await this.setStorageItem('mecanic_os_db', this.cache);
            }
        }

        // Establish memory references for all aliased tables
        this.cache.detalle_productos = this.cache['21 Detalle Presupuesto Producto'] || this.cache.detalle_productos || [];
        this.cache['21 Detalle Presupuesto Producto'] = this.cache.detalle_productos;

        this.cache.detalle_mano_obra = this.cache['11 Detalle Mano de Obra'] || this.cache.detalle_mano_obra || [];
        this.cache['11 Detalle Mano de Obra'] = this.cache.detalle_mano_obra;

        this.cache.abonos_credito = this.cache['30 Abonos Creditos'] || this.cache.abonos_credito || [];
        this.cache['30 Abonos Creditos'] = this.cache.abonos_credito;

        this.cache.movs_inventario = this.cache['29 Movs de Inventario'] || this.cache.movs_inventario || [];
        this.cache['29 Movs de Inventario'] = this.cache.movs_inventario;

        this.cache.venta_rapida = this.cache['43 Venta Rapida'] || this.cache.venta_rapida || [];
        this.cache['43 Venta Rapida'] = this.cache.venta_rapida;

        this.cache.gastos = this.cache['46 Gastos'] || this.cache.gastos || [];
        this.cache['46 Gastos'] = this.cache.gastos;

        this.cache.pagos_vr = this.cache['45 Pagos VR'] || this.cache.pagos_vr || [];
        this.cache['45 Pagos VR'] = this.cache.pagos_vr;

        this.cache.cajas_sesiones = this.cache['31 Cortes de Caja'] || this.cache.cajas_sesiones || [];
        this.cache['31 Cortes de Caja'] = this.cache.cajas_sesiones;

        // Initialize Firestore Native Offline Persistence if Firebase SDK is present
        if (typeof firebase !== 'undefined' && firebase.apps.length > 0) {
            try {
                await firebase.firestore().enablePersistence({ synchronizeTabs: true });
                console.log("Firestore Sync: Multi-tab persistence enabled successfully.");
            } catch (err) {
                if (err.code === 'failed-precondition') {
                    console.warn("Firestore Sync: Persistence failed (multiple tabs open without multi-tab support).");
                } else if (err.code === 'unimplemented') {
                    console.warn("Firestore Sync: Persistence unimplemented by browser.");
                }
            }
        }

        // Linea base de sincronizacion: se recupera la guardada en el dispositivo (lo que de verdad se subio a la nube).
        // Si no existe (primer arranque con esta version) se parte de la copia local, como antes.
        let savedBase = null;
        try { savedBase = await this.getStorageItem('mecanic_os_sync_base'); } catch (e) {}
        const savedUid = localStorage.getItem('mecanic_os_workshop_uid');
        if (savedBase && savedBase.h && savedBase.uid && savedBase.uid === savedUid) {
            this.lastSyncedState = Object.assign({}, savedBase.root || {}, { __h: savedBase.h, __roles: savedBase.roles || {} });
            this._baselineTrusted = true;
        } else {
            this.lastSyncedState = this._buildBaseline(this.cache);
            this._baselineTrusted = false;
        }
        return this.cache;
    },

    // --- Linea base de sincronizacion (lastSyncedState) mantenida documento por documento ---
    _clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); },
    _stable(v) {
        if (v === null || typeof v !== 'object') return JSON.stringify(v);
        if (Array.isArray(v)) return '[' + v.map(x => this._stable(x)).join(',') + ']';
        return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + this._stable(v[k])).join(',') + '}';
    },
    _same(a, b) { return this._stable(a) === this._stable(b); },
    // Hash rapido (cyrb53) del contenido de un documento, independiente del orden de los campos
    _hash(item) {
        const str = this._stable(item);
        let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
        for (let i = 0; i < str.length; i++) {
            const ch = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
    },
    _ROOT_KEYS: ['config_taller', 'role_permissions', 'saas_state', 'saas_payments', 'saas_config', 'ingreso_config', 'contadores'],
    _buildBaseline(src) {
        const base = { __h: {}, __roles: {} };
        this._ROOT_KEYS.forEach(k => { if (src && src[k] !== undefined) base[k] = this._clone(src[k]); });
        collectionConfigs.forEach(config => {
            const h = (base.__h[config.name] = {});
            ((src && src[config.name]) || []).forEach(it => {
                const k = it && it[config.key];
                if (!k) return;
                h[k] = this._hash(it);
                if (config.name === 'tecnicos') base.__roles[k] = it.Nivel_Acceso;
            });
        });
        return base;
    },
    _ensureBase() {
        if (!this.lastSyncedState) this.lastSyncedState = {};
        if (!this.lastSyncedState.__h) this.lastSyncedState.__h = {};
        if (!this.lastSyncedState.__roles) this.lastSyncedState.__roles = {};
        return this.lastSyncedState;
    },
    _baseHashes(name) {
        const b = this._ensureBase();
        if (!b.__h[name]) b.__h[name] = {};
        return b.__h[name];
    },
    _baseSet(name, key, item) {
        this._baseHashes(name)[item[key]] = this._hash(item);
        if (name === 'tecnicos') this.lastSyncedState.__roles[item[key]] = item.Nivel_Acceso;
        this._schedulePersistBaseline();
    },
    _baseRemove(name, key, val) {
        delete this._baseHashes(name)[val];
        if (name === 'tecnicos') delete this.lastSyncedState.__roles[val];
        this._schedulePersistBaseline();
    },
    // Guarda la linea base en el dispositivo inmediatamente (cancela cualquier guardado diferido pendiente)
    async _persistBaselineNow() {
        if (this._persistBaseTimer) {
            clearTimeout(this._persistBaseTimer);
            this._persistBaseTimer = null;
        }
        try {
            const b = this.lastSyncedState;
            const uid = this.activeUserUid || localStorage.getItem('mecanic_os_workshop_uid');
            if (!b || !uid) return;
            const root = {};
            this._ROOT_KEYS.forEach(k => { if (b[k] !== undefined) root[k] = b[k]; });
            await this.setStorageItem('mecanic_os_sync_base', { uid, savedAt: Date.now(), root, h: b.__h || {}, roles: b.__roles || {} });
        } catch (e) { console.warn('No se pudo guardar la linea base de sincronizacion:', e); }
    },
    // Guarda la linea base en el dispositivo para que, tras cerrar o recargar, se sepa que cambios locales aun no se subieron
    _schedulePersistBaseline() {
        if (this._persistBaseTimer) return;
        this._persistBaseTimer = setTimeout(() => {
            this._persistBaseTimer = null;
            this._persistBaselineNow();
        }, 1500);
    },
    // Evita que una escritura sin conexion deje la cola de guardado colgada para siempre
    _withTimeout(promise, ms, label) {
        return new Promise((resolve, reject) => {
            const t = setTimeout(() => reject(new Error('Tiempo de espera agotado al escribir ' + (label || ''))), ms);
            promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
        });
    },

    // Reintento automatico cuando una escritura a la nube falla (espera creciente, maximo 60s)
    _scheduleSaveRetry() {
        if (this._saveRetryTimer) return;
        this._saveRetryCount = (this._saveRetryCount || 0) + 1;
        const delay = Math.min(60000, 3000 * Math.pow(2, this._saveRetryCount - 1));
        this._saveRetryTimer = setTimeout(() => {
            this._saveRetryTimer = null;
            if (this.cache) this.save(this.cache);
        }, delay);
    },

    // Save cache state back to storage with serialization queue and automated granular diffing
    async save(db) {
        // El cambio se guarda en el dispositivo ya, sin esperar a que terminen los guardados anteriores en la nube
        this.cache = db;
        try { await this.setStorageItem('mecanic_os_db', db); } catch (e) {}
        this.saveQueue = this.saveQueue.then(() => this._executeSave(db)).catch(err => {
            console.error("Mecanic OS: Queued save error:", err);
            this.isSaving = false;
        });
        return this.saveQueue;
    },

    async _executeSave(db) {
        this.isSaving = true;
        if (typeof window.updateCloudStatusUI === 'function') {
            window.updateCloudStatusUI(true, "syncing");
        }

        const hadBaseline = !!this.lastSyncedState;
        this._ensureBase();
        const oldCache = this.lastSyncedState;
        const writeErrors = [];
        // Align aliased array references in memory, prioritizing new camelCase keys if they have been reassigned
        const alignAlias = (newKey, legacyKey) => {
            if (Array.isArray(db[newKey])) {
                db[legacyKey] = db[newKey];
            } else if (Array.isArray(db[legacyKey])) {
                db[newKey] = db[legacyKey];
            } else {
                db[newKey] = [];
                db[legacyKey] = db[newKey];
            }
        };

        alignAlias('detalle_productos', '21 Detalle Presupuesto Producto');
        alignAlias('detalle_mano_obra', '11 Detalle Mano de Obra');
        alignAlias('abonos_credito', '30 Abonos Creditos');
        alignAlias('movs_inventario', '29 Movs de Inventario');
        alignAlias('venta_rapida', '43 Venta Rapida');
        alignAlias('gastos', '46 Gastos');
        alignAlias('pagos_vr', '45 Pagos VR');
        alignAlias('cajas_sesiones', '31 Cortes de Caja');

        this.cache = db;

        // Persist full database to local storage (IndexedDB) without destructive pruning
        await this.setStorageItem('mecanic_os_db', db);
        
        if (db && db.saas_state && db.saas_state.workshopData) {
            const wsData = db.saas_state.workshopData;
            if (wsData.dte_config) {
                await this.setStorageItem('mecanic_os_dte_config', wsData.dte_config);
            }
            if (wsData.firebase_config) {
                await this.setStorageItem('mecanic_os_firebase_config', wsData.firebase_config);
            } else if (db.saas_state.status === 'guest') {
                await this.removeStorageItem('mecanic_os_firebase_config');
            }
        }

        // If logged in, sync metadata and collection differences to Firestore
        const targetWorkshopUid = this.activeUserUid || localStorage.getItem('mecanic_os_workshop_uid');
        if (targetWorkshopUid && typeof dbFirestore !== 'undefined' && dbFirestore) {
            try {
                const docRef = dbFirestore.collection("workshops").doc(targetWorkshopUid);

                // 1. Sync metadata to root document differentially
                const updateObj = {};
                let configDiff = null;
                let rolesDiff = null;
                
                if (db.config_taller && Object.keys(db.config_taller).length > 0) {
                    if (!hadBaseline || JSON.stringify(oldCache.config_taller) !== JSON.stringify(db.config_taller)) {
                        updateObj.config_taller = db.config_taller;

                        // Build granular diff for config_taller
                        const oldCfg = oldCache.config_taller || {};
                        const newCfg = db.config_taller || {};
                        const changes = {};
                        const allKeys = new Set([...Object.keys(oldCfg), ...Object.keys(newCfg)]);
                        for (const key of allKeys) {
                            if (key === 'logo') continue; // exclude large base64 logo
                            if (JSON.stringify(oldCfg[key]) !== JSON.stringify(newCfg[key])) {
                                changes[key] = {
                                    antes: oldCfg[key] !== undefined ? oldCfg[key] : null,
                                    despues: newCfg[key] !== undefined ? newCfg[key] : null
                                };
                            }
                        }
                        if (Object.keys(changes).length > 0) {
                            configDiff = changes;
                        }
                    }
                }

                // UN-NESTED: role_permissions syncs independently
                if (db.role_permissions && JSON.stringify(oldCache.role_permissions) !== JSON.stringify(db.role_permissions)) {
                    updateObj.role_permissions = db.role_permissions;
                    rolesDiff = {
                        roles_anteriores: oldCache.role_permissions || {},
                        roles_nuevos: db.role_permissions || {}
                    };
                }

                // UN-NESTED: saas_state syncs independently
                if (db.saas_state && JSON.stringify(oldCache.saas_state) !== JSON.stringify(db.saas_state)) {
                    updateObj.saas_state = db.saas_state;
                }

                // UN-NESTED: saas_payments syncs independently
                if (db.saas_payments && JSON.stringify(oldCache.saas_payments) !== JSON.stringify(db.saas_payments)) {
                    updateObj.saas_payments = db.saas_payments;
                }

                // UN-NESTED: saas_config syncs independently
                if (db.saas_config && JSON.stringify(oldCache.saas_config) !== JSON.stringify(db.saas_config)) {
                    updateObj.saas_config = db.saas_config;
                }

                // UN-NESTED: ingreso_config syncs independently
                if (db.ingreso_config && JSON.stringify(oldCache.ingreso_config) !== JSON.stringify(db.ingreso_config)) {
                    updateObj.ingreso_config = db.ingreso_config;
                }

                // UN-NESTED: contadores (correlativos) syncs independently
                if (db.contadores && JSON.stringify(oldCache.contadores) !== JSON.stringify(db.contadores)) {
                    updateObj.contadores = db.contadores;
                }

                let activeUser = null;
                try {
                    const userStr = sessionStorage.getItem('mecanic_os_active_user');
                    if (userStr) activeUser = JSON.parse(userStr);
                } catch (e) {}

                const currentActiveUserName = activeUser ? (activeUser.Nombre_Completo || activeUser.Nombre || 'Usuario') : 'Sin perfil seleccionado';
                const currentActiveUserRole = activeUser ? (activeUser.Nivel_Acceso || 'Administrador') : 'Administrador';
                const workshopName = (db.config_taller && (db.config_taller.nombre_comercial || db.config_taller.nombre)) ||
                                     (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.nombre) ||
                                     'Taller';

                // Nunca se sube la configuracion del taller desde un equipo que aun no leyo la de la nube:
                // su copia local puede ser la de fabrica (IVA, formato, colores...) y pisaria la real.
                if (this._rootSeenUid !== (this.activeUserUid || localStorage.getItem('mecanic_os_workshop_uid'))) {
                    this._ROOT_KEYS.forEach(k => { delete updateObj[k]; });
                    configDiff = null;
                    rolesDiff = null;
                }

                if (Object.keys(updateObj).length > 0) {
                    updateObj.updatedAt = new Date().toISOString();
                    updateObj.updatedBy = (typeof currentFirebaseUser !== 'undefined' && currentFirebaseUser) ? currentFirebaseUser.email : 'system';
                    updateObj.updatedByUserName = currentActiveUserName;
                    updateObj.updatedByUserRole = currentActiveUserRole;

                    // Copia de lo que se envia: la linea base avanza solo con esto, no con ediciones posteriores
                    const rootSent = {};
                    ['config_taller', 'role_permissions', 'saas_state', 'saas_payments', 'saas_config', 'ingreso_config', 'contadores'].forEach(k => {
                        if (updateObj[k] !== undefined) rootSent[k] = this._clone(updateObj[k]);
                    });
                    try {
                        await this._withTimeout(docRef.set(updateObj, { merge: true }), 20000, 'configuracion');
                        this.saas.logOp('writes', 1);
                        Object.keys(rootSent).forEach(k => { this.lastSyncedState[k] = rootSent[k]; });
                        this._schedulePersistBaseline();
                    } catch (e) {
                        writeErrors.push(e);
                    }

                    // Background Audit Trail
                    if (configDiff) {
                        const summaryParts = [];
                        if (configDiff.formato_presupuesto) {
                            summaryParts.push(`Formato presupuesto: "${configDiff.formato_presupuesto.antes || 'predeterminado'}" ➔ "${configDiff.formato_presupuesto.despues}"`);
                        }
                        if (configDiff.mostrar_iva_presupuesto) {
                            summaryParts.push(`Desglose IVA: "${configDiff.mostrar_iva_presupuesto.antes || 'si'}" ➔ "${configDiff.mostrar_iva_presupuesto.despues}"`);
                        }
                        if (configDiff.tipo_comision) {
                            summaryParts.push(`Modelo comisión: "${configDiff.tipo_comision.despues}"`);
                        }
                        if (configDiff.color_presupuesto) {
                            summaryParts.push(`Color encabezados: "${configDiff.color_presupuesto.despues}"`);
                        }
                        const otherKeys = Object.keys(configDiff).filter(k => !['formato_presupuesto', 'mostrar_iva_presupuesto', 'tipo_comision', 'color_presupuesto'].includes(k));
                        if (otherKeys.length > 0) {
                            summaryParts.push(`Campos: ${otherKeys.join(', ')}`);
                        }

                        this.logAuditEvent({
                            accion: 'MODIFICAR_CONFIGURACION',
                            modulo: 'Configuración del Taller',
                            resumen: `${currentActiveUserName} (${currentActiveUserRole}) actualizó configuración: ${summaryParts.join(' | ')}`,
                            cambios: configDiff,
                            workshopId: this.activeUserUid,
                            workshopName: workshopName
                        }).catch(() => {});
                    }

                    if (rolesDiff) {
                        this.logAuditEvent({
                            accion: 'MODIFICAR_ROLES',
                            modulo: 'Roles y Permisos',
                            resumen: `${currentActiveUserName} (${currentActiveUserRole}) modificó la matriz de permisos de roles`,
                            cambios: rolesDiff,
                            workshopId: this.activeUserUid,
                            workshopName: workshopName
                        }).catch(() => {});
                    }
                }

                // 1b. Self-heal orphan models: ensure every model's parent brand exists in marcas_vehiculos before cloud diff
                this._healOrphanVehicleBrands(db);

                // 2. Perform automated granular diffing per subcollection
                for (const config of collectionConfigs) {
                    const newItems = db[config.name] || [];
                    const baseH = this._baseHashes(config.name);

                    const newKeys = new Set();

                    // Find added or modified items
                    for (const newItem of newItems) {
                        const keyVal = newItem && newItem[config.key];
                        if (!keyVal) continue;
                        newKeys.add(String(keyVal));

                        const sentItem = this._clone(newItem);
                        const sentHash = this._hash(sentItem);
                        if (baseH[keyVal] === undefined || baseH[keyVal] !== sentHash) {
                            const prevRole = config.name === 'tecnicos' ? this.lastSyncedState.__roles[keyVal] : undefined;
                            const wasKnown = baseH[keyVal] !== undefined;
                            // Save single document
                            try {
                                await this._withTimeout(docRef.collection(config.path).doc(keyVal.toString()).set(sentItem), 20000, config.path);
                            } catch (e) {
                                writeErrors.push(e);
                                continue;
                            }
                            this.saas.logOp('writes', 1);
                            this._baseSet(config.name, config.key, sentItem);

                            // Keep public live-tracking portal in sync when a shared budget changes state
                            if (config.name === 'presupuestos' && sentItem.PublicToken) {
                                dbFirestore.collection('public_orders').doc(sentItem.PublicToken).set({
                                    estadoCodigo: parseInt(sentItem.Estado || 1, 10),
                                    updatedAt: new Date().toISOString()
                                }, { merge: true }).catch(() => {});
                            }

                            // Check for technician role changes
                            if (config.name === 'tecnicos' && wasKnown && prevRole !== newItem.Nivel_Acceso) {
                                this.logAuditEvent({
                                    accion: 'CAMBIO_ROL_EMPLEADO',
                                    modulo: 'Personal y Empleados',
                                    resumen: `${currentActiveUserName} (${currentActiveUserRole}) cambió el rol de ${newItem.Nombre_Completo || 'empleado'} de "${prevRole || 'Sin rol'}" a "${newItem.Nivel_Acceso}"`,
                                    cambios: {
                                        empleado: newItem.Nombre_Completo,
                                        rol_anterior: prevRole,
                                        rol_nuevo: newItem.Nivel_Acceso
                                    },
                                    workshopId: this.activeUserUid,
                                    workshopName: workshopName
                                }).catch(() => {});
                            }
                        }
                    }

                    // Find deleted items (with safety guard against uninitialized/corrupted arrays)
                    const knownKeys = Object.keys(baseH);
                    if (knownKeys.length > 0 && newItems.length === 0) {
                        console.warn(`Mecanic OS Safety Guard: Omitiendo borrado masivo sospechoso en '${config.name}' (previos: ${knownKeys.length}, nuevos: 0).`);
                        continue;
                    }

                    for (const keyVal of knownKeys) {
                        if (!newKeys.has(String(keyVal))) {
                            // Delete single document
                            try {
                                await this._withTimeout(docRef.collection(config.path).doc(keyVal.toString()).delete(), 20000, config.path);
                            } catch (e) {
                                writeErrors.push(e);
                                continue;
                            }
                            this.saas.logOp('deletes', 1);
                            this._baseRemove(config.name, config.key, keyVal);
                        }
                    }
                }

                // La linea base ya avanzo documento por documento (solo con lo que se subio de verdad)
                if (writeErrors.length > 0) throw writeErrors[0];
                await this._persistBaselineNow();
                this._saveRetryCount = 0;
                if (typeof window.updateCloudStatusUI === 'function') {
                    window.updateCloudStatusUI(true, "active");
                }
            } catch (e) {
                console.error("Firestore Auto-Sync Error:", e);
                // Lo que no se subio sigue "sucio" en la linea base y se reintenta solo
                if (typeof window.updateCloudStatusUI === 'function') {
                    window.updateCloudStatusUI(false, "offline");
                }
                this._scheduleSaveRetry();
            }
        } else {
            // Local offline mode
            this.lastSyncedState = this._buildBaseline(db);
        }

        this.isSaving = false;

        // Trigger notifications badge updates in UI
        if (typeof updateNotifications === 'function') {
            updateNotifications();
        }
    },

    // Reintenta abrir los listeners tras un error de sincronización (una sola vez cada 5s, solo si la pantalla está visible)
    _scheduleSyncRetry() {
        if (this._syncRetryTimer) return;
        this._syncRetryTimer = setTimeout(() => {
            this._syncRetryTimer = null;
            if (document.visibilityState === 'hidden') return;
            if (this.workshopOwnerUid) this.startSync(this.workshopOwnerUid, this.readOnlyMode);
        }, 5000);
    },

    // Reabre los listeners cuando el dispositivo vuelve a primer plano (tras 30s+ oculto) o recupera internet
    _setupReconnectHandlers() {
        if (this._reconnectHandlersSet) return;
        this._reconnectHandlersSet = true;
        let hiddenAt = null;
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') {
                hiddenAt = Date.now();
            } else if (hiddenAt && Date.now() - hiddenAt > 30000) {
                hiddenAt = null;
                if (this.workshopOwnerUid) {
                    console.log("Mecanic OS: Dispositivo de vuelta en primer plano. Reabriendo listeners de sincronización...");
                    this.startSync(this.workshopOwnerUid, this.readOnlyMode);
                }
            } else {
                hiddenAt = null;
            }
        });
        window.addEventListener('online', () => {
            if (!this.workshopOwnerUid) return;
            console.log("Mecanic OS: Conexión a internet recuperada. Reabriendo listeners de sincronización...");
            try { if (dbFirestore) dbFirestore.enableNetwork(); } catch (e) {}
            this.startSync(this.workshopOwnerUid, this.readOnlyMode);
        });
    },

    // Firestore Collections Real-Time Sync Subscribers
    // uid: UID del taller (del dueño)
    // employeeMode: true cuando es un empleado sin Firebase Auth propio
    startSync(uid, employeeMode = false) {
        if (!uid || typeof dbFirestore === 'undefined' || !dbFirestore) return;
        
        const isSwitchingWorkshop = this.workshopOwnerUid && this.workshopOwnerUid !== uid;
        if (isSwitchingWorkshop) {
            // Limpiar caché local de colecciones para evitar cruces de datos (multi-taller)
            if (this.cache) {
                collectionConfigs.forEach(config => {
                    this.cache[config.name] = [];
                });
                this.cache['21 Detalle Presupuesto Producto'] = this.cache.detalle_productos;
                this.cache['11 Detalle Mano de Obra'] = this.cache.detalle_mano_obra;
                this.cache['30 Abonos Creditos'] = this.cache.abonos_credito;
                this.cache['29 Movs de Inventario'] = this.cache.movs_inventario;
                this.cache['43 Venta Rapida'] = this.cache.venta_rapida;
                this.cache['46 Gastos'] = this.cache.gastos;
                this.cache['45 Pagos VR'] = this.cache.pagos_vr;
            }
            this.lastSyncedState = null;
            this._baselineTrusted = false;
            this.removeStorageItem('mecanic_os_sync_base');
        }

        this.workshopOwnerUid = uid;
        this.readOnlyMode = employeeMode;
        this.stopSync(); // Cancelar listeners anteriores (NO limpia activeUserUid)
        // IMPORTANTE: setear activeUserUid DESPUÉS de stopSync para que no se pierda
        this.activeUserUid = uid;

        const docRef = dbFirestore.collection("workshops").doc(uid);

        const handleSyncError = (error) => {
            console.error("Mecanic OS: Firestore Sync Error [" + (error && error.code) + "]:", error);
            if (error.code === 'permission-denied' || error.code === 'unauthenticated') {
                if (typeof firebase !== 'undefined' && firebase.auth().currentUser) {
                    console.log("Mecanic OS: Auth session expired or permission denied. Refreshing token to reconnect...");
                    firebase.auth().currentUser.getIdToken(true).then(() => {
                        console.log("Mecanic OS: Firebase token refreshed successfully. Restoring sync listeners...");
                        const ownerUid = getWorkshopOwnerUid();
                        if (ownerUid) {
                            this.startSync(ownerUid, this.readOnlyMode);
                        }
                    }).catch(err => {
                        console.error("Mecanic OS: Failed to refresh Firebase token:", err);
                    });
                }
            } else {
                // Cualquier otro error termina el listener: se avisa en el indicador y se reintenta
                if (typeof window.updateCloudStatusUI === 'function') {
                    window.updateCloudStatusUI(false, "offline");
                }
                this._scheduleSyncRetry();
            }
        };
        this._setupReconnectHandlers();

        // 1. Listen to Root document updates (Metadata & Configs)
        const rootListener = docRef.onSnapshot(async (doc) => {
            this.saas.logOp('reads', 1);
            if (!doc.exists) {
                // El servidor confirmo que el taller aun no tiene configuracion guardada: ya se puede escribir la local
                if (!(doc.metadata && doc.metadata.fromCache)) this._rootSeenUid = uid;
                return;
            }
            // Ignore snapshots if local writes are in progress or pending server confirmation
            if (doc.metadata && doc.metadata.hasPendingWrites) {
                return;
            }
            // La primera lectura siempre se procesa (aunque haya un guardado en curso): trae la configuracion real del taller
            if (this.isSaving && this._rootSeenUid === uid) {
                return;
            }
            this._rootSeenUid = uid;

            const data = doc.data();
            let changed = false;
            const isGema = (cfg) => cfg && cfg.nombre && (cfg.nombre.includes('GRUPO GEMA') || cfg.correo === 'grupogem2024@outlook.com');
            if (data.config_taller && !isGema(data.config_taller)) { 
                // Preserve local logo and styles if incoming doc is missing them
                if (!data.config_taller.logo && this.cache && this.cache.config_taller && this.cache.config_taller.logo) {
                    data.config_taller.logo = this.cache.config_taller.logo;
                }
                if (JSON.stringify(this.cache.config_taller) !== JSON.stringify(data.config_taller)) {
                    this.cache.config_taller = data.config_taller; 
                    changed = true; 
                }
            } else {
                const wsData = (data.saas_state && data.saas_state.workshopData) || (this.cache.saas_state && this.cache.saas_state.workshopData);
                if (wsData && (wsData.nombre || wsData.nombre_comercial)) {
                    const existingCfg = this.cache.config_taller || {};
                    const repairedConfig = {
                        ...existingCfg,
                        nombre: wsData.nombre || wsData.nombre_comercial || '',
                        alias: wsData.alias || wsData.nombre_comercial || wsData.nombre || '',
                        nombre_comercial: wsData.nombre_comercial || wsData.nombre || '',
                        giro: wsData.giro || wsData.actividad_economica || '',
                        direccion: wsData.direccion || '',
                        telefono: wsData.telefono || '',
                        correo: wsData.correo || '',
                        nit: wsData.nit || (wsData.tipo_documento === 'NIT' ? wsData.num_documento : '') || '',
                        nrc: wsData.nrc || '',
                        logoText: wsData.logoText || (wsData.nombre_comercial ? wsData.nombre_comercial.substring(0, 15).toUpperCase() : (existingCfg.logoText || 'MecanicOS')),
                        logoTagline: wsData.logoTagline || existingCfg.logoTagline || 'Servicio Automotriz Especializado',
                        tipo_persona: wsData.tipo_persona || 'Jurídica',
                        clasificacion_tributaria: wsData.clasificacion_tributaria || 'Otros',
                        sujeto_excluido: wsData.sujeto_excluido || 'No',
                        tipo_documento: wsData.tipo_documento || 'NIT',
                        num_documento: wsData.num_documento || '',
                        actividad_economica: wsData.actividad_economica || wsData.giro || '',
                        pais: wsData.pais || 'El Salvador',
                        departamento: wsData.departamento || '',
                        municipio: wsData.municipio || '',
                        logo: existingCfg.logo || wsData.logo || '',
                        formato_presupuesto: existingCfg.formato_presupuesto || wsData.formato_presupuesto || 'moderno_facturallama',
                        mostrar_iva_presupuesto: existingCfg.mostrar_iva_presupuesto || wsData.mostrar_iva_presupuesto || 'si',
                        color_presupuesto: existingCfg.color_presupuesto || wsData.color_presupuesto || '#1e293b',
                        tipo_comision: existingCfg.tipo_comision || wsData.tipo_comision || 'general',
                        qr_whatsapp: existingCfg.qr_whatsapp || wsData.qr_whatsapp || ''
                    };
                    this.cache.config_taller = repairedConfig;
                    changed = true;
                    if (!this.readOnlyMode && typeof docRef.set === 'function') {
                        docRef.set({ config_taller: repairedConfig }, { merge: true }).catch(e => console.warn("Auto-repair config_taller failed:", e));
                    }
                }
            }
            if (data.saas_state && JSON.stringify(this.cache.saas_state) !== JSON.stringify(data.saas_state)) { 
                this.cache.saas_state = data.saas_state; 
                changed = true; 
            }
            if (data.role_permissions && JSON.stringify(this.cache.role_permissions) !== JSON.stringify(data.role_permissions)) { 
                this.cache.role_permissions = data.role_permissions; 
                changed = true; 
            }
            if (data.saas_payments && JSON.stringify(this.cache.saas_payments) !== JSON.stringify(data.saas_payments)) { 
                this.cache.saas_payments = data.saas_payments; 
                changed = true; 
            }
            if (data.saas_config && JSON.stringify(this.cache.saas_config) !== JSON.stringify(data.saas_config)) { 
                this.cache.saas_config = data.saas_config; 
                changed = true; 
            }
            if (data.ingreso_config && JSON.stringify(this.cache.ingreso_config) !== JSON.stringify(data.ingreso_config)) { 
                this.cache.ingreso_config = data.ingreso_config; 
                changed = true; 
            }
            if (data.contadores) {
                // Los correlativos nunca retroceden: se conserva el mayor entre local y nube
                const localCounters = this.cache.contadores || {};
                const mergedCounters = { ...localCounters };
                Object.keys(data.contadores).forEach(k => {
                    mergedCounters[k] = Math.max(parseInt(localCounters[k]) || 0, parseInt(data.contadores[k]) || 0);
                });
                if (JSON.stringify(mergedCounters) !== JSON.stringify(localCounters)) {
                    this.cache.contadores = mergedCounters;
                    changed = true;
                }
            }
            
            if (changed) {
                await this.setStorageItem('mecanic_os_db', this.cache);
                if (typeof window.updateUserUI === 'function') window.updateUserUI();
                if (typeof window.updateSidebarBrand === 'function') window.updateSidebarBrand();
            }
            // Linea base: solo las claves que la nube y el cache ya comparten (no se copia todo el cache)
            ['config_taller', 'role_permissions', 'saas_state', 'saas_payments', 'saas_config', 'ingreso_config', 'contadores'].forEach(k => {
                if (data[k] !== undefined && this.cache[k] !== undefined && this._same(this.cache[k], data[k])) {
                    if (!this.lastSyncedState) this.lastSyncedState = {};
                    this.lastSyncedState[k] = this._clone(this.cache[k]);
                }
            });
        }, handleSyncError);
        this.listeners.push(rootListener);

        // Al confirmar que hay conexion con el servidor, se sube lo que quedo pendiente en este dispositivo
        // (cambios hechos sin red o antes de cerrar la app), comparando contra la linea base guardada.
        if (!employeeMode) {
            docRef.get({ source: 'server' }).then(() => {
                setTimeout(() => {
                    if (this.activeUserUid !== uid) return;
                    this._baselineTrusted = true;
                    this._schedulePersistBaseline();
                    if (this.cache) this.save(this.cache);
                }, 2500);
            }).catch(() => {});
        }

        // 2. Setup reactive listeners dynamically for all subcollections
        const serverFirstDone = {};
        collectionConfigs.forEach(config => {
            const listener = docRef.collection(config.path).onSnapshot(async (snapshot) => {
                this.saas.logOp('reads', snapshot.docChanges().length || 1);
                let updated = false;
                // fromCache=true significa que el cambio ya se aplicó localmente (este mismo dispositivo)
                // fromCache=false significa que vino de otro dispositivo → necesitamos refrescar la UI
                const isRemoteChange = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
                snapshot.docChanges().forEach((change) => {
                    const item = change.doc.data();
                    if (!this.cache[config.name]) this.cache[config.name] = [];
                    const idx = this.cache[config.name].findIndex(x => x[config.key] === item[config.key]);
                    
                    // hasPendingWrites: el documento trae un cambio local que el servidor aun no confirmo
                    const pendingLocal = !!(change.doc.metadata && change.doc.metadata.hasPendingWrites);
                    if (change.type === "added" || change.type === "modified") {
                        if (idx >= 0) {
                            // Si el documento local tiene cambios que aun no se suben, se conserva la version local
                            // (el guardado pendiente la enviara) y solo se actualiza la linea base con lo que confirmo el servidor.
                            const syncedHash = this._baseHashes(config.name)[item[config.key]];
                            const localDirty = syncedHash === undefined ? true : this._hash(this.cache[config.name][idx]) !== syncedHash;
                            if (!localDirty && !this._same(this.cache[config.name][idx], item)) {
                                this.cache[config.name][idx] = item;
                                updated = true;
                            }
                            if (!localDirty || !pendingLocal) this._baseSet(config.name, config.key, item);
                        } else {
                            this.cache[config.name].push(item);
                            updated = true;
                            if (!pendingLocal) this._baseSet(config.name, config.key, item);
                        }
                    } else if (change.type === "removed") {
                        if (idx >= 0) {
                            this.cache[config.name].splice(idx, 1);
                            updated = true;
                        }
                        this._baseRemove(config.name, config.key, item[config.key]);
                    }
                });

                // Primera lectura real del servidor de esta coleccion: se concilia lo local con lo que hay en la nube
                if (!snapshot.metadata.fromCache && !serverFirstDone[config.name]) {
                    serverFirstDone[config.name] = true;
                    if (this._baselineTrusted) {
                        // Lo que ya estaba sincronizado, sin cambios locales, y ya no existe en la nube: lo borro otro equipo
                        const serverKeys = new Set(snapshot.docs.map(d => d.id));
                        const baseH = this._baseHashes(config.name);
                        const arr = this.cache[config.name] || [];
                        for (let i = arr.length - 1; i >= 0; i--) {
                            const k = arr[i] && arr[i][config.key];
                            if (!k || serverKeys.has(String(k))) continue;
                            if (baseH[k] !== undefined && baseH[k] === this._hash(arr[i])) {
                                arr.splice(i, 1);
                                this._baseRemove(config.name, config.key, k);
                                updated = true;
                            }
                        }
                    }
                    if (
                        (config.name === 'marcas_vehiculos' || config.name === 'modelos_vehiculos') &&
                        serverFirstDone['marcas_vehiculos'] &&
                        serverFirstDone['modelos_vehiculos']
                    ) {
                        if (this._healOrphanVehicleBrands(this.cache)) {
                            updated = true;
                        }
                    }
                }

                if (updated) {
                    // Sync alias references in memory
                    this.cache['21 Detalle Presupuesto Producto'] = this.cache.detalle_productos;
                    this.cache['11 Detalle Mano de Obra'] = this.cache.detalle_mano_obra;
                    this.cache['30 Abonos Creditos'] = this.cache.abonos_credito;
                    this.cache['29 Movs de Inventario'] = this.cache.movs_inventario;
                    this.cache['43 Venta Rapida'] = this.cache.venta_rapida;
                    this.cache['46 Gastos'] = this.cache.gastos;
                    this.cache['45 Pagos VR'] = this.cache.pagos_vr;

                    // Persist complete database in local storage (no destructive pruning)
                    await this.setStorageItem('mecanic_os_db', this.cache);

                    // Solo refrescar UI si el cambio vino de otro dispositivo
                    if (isRemoteChange && typeof smartRefreshView === 'function') {
                        smartRefreshView(config.name);
                    } else if (isRemoteChange && typeof handleRouting === 'function') {
                        handleRouting();
                    }
                    // Siempre actualizar notificaciones
                    if (typeof updateNotifications === 'function') {
                        updateNotifications();
                    }
                }
                // La linea base ya se actualizo documento por documento (no se copia todo el cache)
            }, handleSyncError);
            this.listeners.push(listener);
        });
    },

    // Solo cancela los listeners de Firestore (NO limpia activeUserUid).
    // Llamar disconnect() para un cierre de sesión completo.
    _healOrphanVehicleBrands(targetDb) {
        if (!targetDb || !Array.isArray(targetDb.modelos_vehiculos) || targetDb.modelos_vehiculos.length === 0) {
            return false;
        }
        if (!Array.isArray(targetDb.marcas_vehiculos)) {
            targetDb.marcas_vehiculos = [];
        }
        const existingIds = new Set(targetDb.marcas_vehiculos.map(m => m && m.id).filter(Boolean));
        const existingNames = new Set(
            targetDb.marcas_vehiculos.map(m => ((m && m.nombre) || '').trim().toLowerCase()).filter(Boolean)
        );
        let healed = false;
        for (const mod of targetDb.modelos_vehiculos) {
            if (!mod) continue;
            const mid = (mod.marca_id || '').trim();
            const mn = (mod.marca_nombre || '').trim();
            if (!mid || !mn) continue;
            if (!existingIds.has(mid) && !existingNames.has(mn.toLowerCase())) {
                targetDb.marcas_vehiculos.push({ id: mid, nombre: mn, activa: true });
                existingIds.add(mid);
                existingNames.add(mn.toLowerCase());
                healed = true;
            }
        }
        return healed;
    },

    stopSync() {
        this.listeners.forEach(unsubscribe => unsubscribe());
        this.listeners = [];
        // activeUserUid se preserva intencionalmente para que save() siga escribiendo
    },

    // Desconectar completamente (cierre de sesión / logout real)
    async disconnect() {
        this.stopSync();
        this.lastSyncedState = null;
        this._baselineTrusted = false;
        try { await this.removeStorageItem('mecanic_os_sync_base'); } catch (e) {}
        this.activeUserUid = null;
        this.workshopOwnerUid = null;
        this.readOnlyMode = false;
        
        // Limpieza profunda de memoria para evitar fugas o cruces de datos entre talleres
        if (this.cache) {
            collectionConfigs.forEach(config => {
                this.cache[config.name] = [];
            });
            this.cache['21 Detalle Presupuesto Producto'] = this.cache.detalle_productos;
            this.cache['11 Detalle Mano de Obra'] = this.cache.detalle_mano_obra;
            this.cache['30 Abonos Creditos'] = this.cache.abonos_credito;
            this.cache['29 Movs de Inventario'] = this.cache.movs_inventario;
            this.cache['43 Venta Rapida'] = this.cache.venta_rapida;
            this.cache['46 Gastos'] = this.cache.gastos;
            this.cache['45 Pagos VR'] = this.cache.pagos_vr;
            this.cache.config_taller = null;
            this.cache.ingreso_config = null;
            this.cache.contadores = null;
            this.cache.saas_state = {
                status: 'guest',
                workshopData: null,
                termsSigned: false,
                signatureName: '',
                signedAt: null
            };
            this.cache.solicitudes_registro = [];
            this.cache.saas_payments = [];
        }
        await this.setStorageItem('mecanic_os_db', this.cache);
        await this.removeStorageItem('mecanic_os_workshop_uid');
        await this.removeStorageItem('mecanic_os_dte_config');
        await this.removeStorageItem('mecanic_os_firebase_config');
    },

    // Check if Firestore collections are empty and perform auto-migration of local data (Phase 3)
    async checkAndMigrate(uid) {
        if (!uid || typeof dbFirestore === 'undefined' || !dbFirestore) return;
        try {
            const clientsSnap = await dbFirestore.collection("workshops").doc(uid).collection("clientes").limit(1).get();
            if (clientsSnap.empty && this.cache.clientes && this.cache.clientes.length > 0) {
                console.log("Firestore Sync: Remote database is empty. Starting local database upload migration...");
                if (typeof showToast === 'function') {
                    showToast("Sincronizando base de datos local hacia la nube...", "info");
                }
                await this.migrateLocalDataToCloud(uid);
            }
        } catch (err) {
            console.error("Firestore Migration check failed:", err);
        }
    },

    // Perform batch write migrations from cache to Firestore subcollections
    async migrateLocalDataToCloud(uid) {
        const db = dbFirestore;
        const docRef = db.collection("workshops").doc(uid);

        // 1. Upload root settings document
        await docRef.set({
            config_taller: this.cache.config_taller || {},
            ingreso_config: this.cache.ingreso_config || {},
            contadores: this.cache.contadores || {},
            saas_state: this.cache.saas_state || {},
            role_permissions: this.cache.role_permissions || {},
            saas_payments: this.cache.saas_payments || [],
            saas_config: this.cache.saas_config || {},
            updatedAt: new Date().toISOString(),
            updatedBy: (typeof currentFirebaseUser !== 'undefined' && currentFirebaseUser) ? currentFirebaseUser.email : 'system-migration'
        }, { merge: true });

        // 2. Upload all collections in chunks of 100
        for (const config of collectionConfigs) {
            const items = this.cache[config.name] || [];
            for (let i = 0; i < items.length; i += 100) {
                const batch = db.batch();
                const chunk = items.slice(i, i + 100);
                chunk.forEach(item => {
                    const keyVal = item[config.key];
                    if (keyVal) {
                        const ref = docRef.collection(config.path).doc(keyVal.toString());
                        batch.set(ref, item);
                    }
                });
                await batch.commit();
            }
        }

        if (typeof showToast === 'function') {
            showToast("Migración a la nube completada exitosamente", "success");
        }
        console.log("Firestore Sync: Migration complete.");
    },

    // Clientes operations
    clientes: {
        async getAll() { return dataService.cache.clientes || []; },
        async save(cliente) {
            if (!dataService.cache.clientes) dataService.cache.clientes = [];
            const idx = dataService.cache.clientes.findIndex(c => c.Codigo_Cliente === cliente.Codigo_Cliente);
            if (idx >= 0) { dataService.cache.clientes[idx] = cliente; } else { dataService.cache.clientes.push(cliente); }
            await dataService.save(dataService.cache);
            return cliente;
        },
        async delete(codigo) {
            if (!dataService.cache.clientes) return;
            dataService.cache.clientes = dataService.cache.clientes.filter(c => c.Codigo_Cliente !== codigo);
            await dataService.save(dataService.cache);
        }
    },

    // Vehiculos operations
    vehiculos: {
        async getAll() { return dataService.cache.vehiculos || []; },
        async save(vehiculo) {
            if (!dataService.cache.vehiculos) dataService.cache.vehiculos = [];
            const idx = dataService.cache.vehiculos.findIndex(v => v.ID_Vehiculo === vehiculo.ID_Vehiculo);
            if (idx >= 0) { dataService.cache.vehiculos[idx] = vehiculo; } else { dataService.cache.vehiculos.push(vehiculo); }
            await dataService.save(dataService.cache);
            return vehiculo;
        }
    },

    // Presupuestos operations
    presupuestos: {
        async getAll() { return dataService.cache.presupuestos || []; },
        async save(presupuesto) {
            if (!dataService.cache.presupuestos) dataService.cache.presupuestos = [];
            const idx = dataService.cache.presupuestos.findIndex(p => p['ID Presupuesto'] === presupuesto['ID Presupuesto']);
            if (idx >= 0) { dataService.cache.presupuestos[idx] = presupuesto; } else { dataService.cache.presupuestos.push(presupuesto); }
            await dataService.save(dataService.cache);
            return presupuesto;
        },
        async delete(id) {
            if (!dataService.cache.presupuestos) return;
            dataService.cache.presupuestos = dataService.cache.presupuestos.filter(p => p['ID Presupuesto'] !== id);
            await dataService.save(dataService.cache);
        }
    },

    // Global SaaS operations
    saas: {
        localOps: { reads: 0, writes: 0, deletes: 0 },
        syncTimeout: null,

        logOp(type, count = 1) {
            if (!this.localOps) this.localOps = { reads: 0, writes: 0, deletes: 0 };
            this.localOps[type] += count;
            if (!this.syncTimeout) {
                this.syncTimeout = setTimeout(() => {
                    this.syncOpsToCloud();
                }, 5000);
            }
        },

        async syncOpsToCloud() {
            this.syncTimeout = null;
            if (typeof dbFirestore === 'undefined' || !dbFirestore) return;
            try {
                const dateStr = new Date().toISOString().split('T')[0];
                const updates = {};
                let hasUpdates = false;
                
                if (this.localOps.reads > 0) {
                    updates.reads = firebase.firestore.FieldValue.increment(this.localOps.reads);
                    this.localOps.reads = 0;
                    hasUpdates = true;
                }
                if (this.localOps.writes > 0) {
                    updates.writes = firebase.firestore.FieldValue.increment(this.localOps.writes);
                    this.localOps.writes = 0;
                    hasUpdates = true;
                }
                if (this.localOps.deletes > 0) {
                    updates.deletes = firebase.firestore.FieldValue.increment(this.localOps.deletes);
                    this.localOps.deletes = 0;
                    hasUpdates = true;
                }
                
                if (hasUpdates) {
                    await dbFirestore.collection("saas_metrics").doc("quotas").collection("days").doc(dateStr).set(updates, { merge: true });
                }
            } catch (e) {
                console.error("Error syncing quota metrics:", e);
            }
        },

        async getPlans() {
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    const snap = await dbFirestore.collection("saas_plans").get();
                    if (!snap.empty) {
                        dataService.saas.logOp('reads', snap.size || 1);
                        const plans = [];
                        snap.forEach(doc => plans.push(doc.data()));
                        dataService.cache.saas_plans = plans;
                        await dataService.setStorageItem('mecanic_os_db', dataService.cache);
                        return plans;
                    }
                } catch (e) {
                    console.error("Error fetching plans from Firestore:", e);
                }
            }
            return dataService.cache.saas_plans || [];
        },
        async getCoupons() {
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    const snap = await dbFirestore.collection("saas_coupons").get();
                    if (!snap.empty) {
                        dataService.saas.logOp('reads', snap.size || 1);
                        const coupons = [];
                        snap.forEach(doc => coupons.push(doc.data()));
                        dataService.cache.saas_coupons = coupons;
                        await dataService.setStorageItem('mecanic_os_db', dataService.cache);
                        return coupons;
                    }
                } catch (e) {
                    console.error("Error fetching coupons from Firestore:", e);
                }
            }
            return dataService.cache.saas_coupons || [];
        },
        async savePlan(plan) {
            if (!dataService.cache.saas_plans) dataService.cache.saas_plans = [];
            const idx = dataService.cache.saas_plans.findIndex(p => p.id === plan.id);
            if (idx >= 0) {
                dataService.cache.saas_plans[idx] = plan;
            } else {
                dataService.cache.saas_plans.push(plan);
            }
            await dataService.setStorageItem('mecanic_os_db', dataService.cache);
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    await dbFirestore.collection("saas_plans").doc(plan.id).set(plan);
                    dataService.saas.logOp('writes', 1);
                } catch (e) {
                    console.error("Error saving plan to Firestore:", e);
                }
            }
        },
        async deletePlan(planId) {
            if (dataService.cache.saas_plans) {
                dataService.cache.saas_plans = dataService.cache.saas_plans.filter(p => p.id !== planId);
                await dataService.setStorageItem('mecanic_os_db', dataService.cache);
            }
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    await dbFirestore.collection("saas_plans").doc(planId).delete();
                    dataService.saas.logOp('deletes', 1);
                } catch (e) {
                    console.error("Error deleting plan from Firestore:", e);
                }
            }
        },
        async saveCoupon(coupon) {
            if (!dataService.cache.saas_coupons) dataService.cache.saas_coupons = [];
            const idx = dataService.cache.saas_coupons.findIndex(c => c.codigo === coupon.codigo);
            if (idx >= 0) {
                dataService.cache.saas_coupons[idx] = coupon;
            } else {
                dataService.cache.saas_coupons.push(coupon);
            }
            await dataService.setStorageItem('mecanic_os_db', dataService.cache);
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    await dbFirestore.collection("saas_coupons").doc(coupon.codigo).set(coupon);
                    dataService.saas.logOp('writes', 1);
                } catch (e) {
                    console.error("Error saving coupon to Firestore:", e);
                }
            }
        },
        async deleteCoupon(code) {
            if (dataService.cache.saas_coupons) {
                dataService.cache.saas_coupons = dataService.cache.saas_coupons.filter(c => c.codigo !== code);
                await dataService.setStorageItem('mecanic_os_db', dataService.cache);
            }
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    await dbFirestore.collection("saas_coupons").doc(code).delete();
                    dataService.saas.logOp('deletes', 1);
                } catch (e) {
                    console.error("Error deleting coupon from Firestore:", e);
                }
            }
        },
        async createRequest(requestData) {
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    await dbFirestore.collection("saas_requests").doc(requestData.id).set(requestData);
                    dataService.saas.logOp('writes', 1);
                } catch (e) {
                    console.error("Error creating request in Firestore:", e);
                    throw e;
                }
            } else {
                if (!dataService.cache.solicitudes_registro) dataService.cache.solicitudes_registro = [];
                dataService.cache.solicitudes_registro.push(requestData);
                await dataService.setStorageItem('mecanic_os_db', dataService.cache);
            }
        },
        async updateRequestStatus(requestId, status, additionalData = {}) {
            const updateObj = { status, ...additionalData };
            if (dataService.cache.solicitudes_registro) {
                const req = dataService.cache.solicitudes_registro.find(s => s.id === requestId);
                if (req) {
                    Object.assign(req, updateObj);
                    await dataService.setStorageItem('mecanic_os_db', dataService.cache);
                }
            }
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    await dbFirestore.collection("saas_requests").doc(requestId).update(updateObj);
                    dataService.saas.logOp('writes', 1);
                } catch (e) {
                    console.error("Error updating request status in Firestore:", e);
                    try {
                        await dbFirestore.collection("saas_requests").doc(requestId).set(updateObj, { merge: true });
                        dataService.saas.logOp('writes', 1);
                    } catch (err2) {
                        console.error("Fallback set merge failed:", err2);
                        throw err2;
                    }
                }
            }
        },
        async deleteRequest(requestId) {
            if (dataService.cache.solicitudes_registro) {
                dataService.cache.solicitudes_registro = dataService.cache.solicitudes_registro.filter(s => s.id !== requestId);
                await dataService.setStorageItem('mecanic_os_db', dataService.cache);
            }
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    await dbFirestore.collection("saas_requests").doc(requestId).delete();
                    dataService.saas.logOp('deletes', 1);
                } catch (e) {
                    console.error("Error deleting request from Firestore:", e);
                    throw e;
                }
            }
        },
        listenRequest(requestId, callback) {
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                return dbFirestore.collection("saas_requests").doc(requestId).onSnapshot((doc) => {
                    if (doc.exists) {
                        callback(doc.data());
                    } else {
                        callback(null);
                    }
                }, (err) => {
                    console.error("listenRequest error:", err);
                });
            } else {
                const interval = setInterval(() => {
                    const req = (dataService.cache.solicitudes_registro || []).find(s => s.id === requestId);
                    callback(req || null);
                }, 1000);
                return () => clearInterval(interval);
            }
        },
        listenRequests(callback) {
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                return dbFirestore.collection("saas_requests").orderBy("createdAt", "desc").onSnapshot(async (snapshot) => {
                    const requests = [];
                    snapshot.forEach(doc => {
                        requests.push(doc.data());
                    });
                    dataService.cache.solicitudes_registro = requests;
                    await dataService.setStorageItem('mecanic_os_db', dataService.cache);
                    callback(requests);
                }, (err) => {
                    console.error("listenRequests error:", err);
                    callback(dataService.cache.solicitudes_registro || []);
                });
            } else {
                callback(dataService.cache.solicitudes_registro || []);
                return () => {};
            }
        },

        // --- LANDING PAGE ANALYTICS & TELEMETRY ---
        async logAnalyticsEvent(eventType, eventData = {}) {
            try {
                // Get or generate persistent anonymous session ID
                let sessionId = sessionStorage.getItem('mecanic_os_session_id');
                if (!sessionId) {
                    sessionId = 'sess_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now().toString(36);
                    sessionStorage.setItem('mecanic_os_session_id', sessionId);
                }

                // Detect device type cleanly (prioritizing mobile & touch devices)
                const ua = (navigator.userAgent || '').toLowerCase();
                const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
                const isMobileScreen = window.innerWidth <= 768;
                let device = 'Mac / PC';

                if (/android|iphone|ipod|blackberry|iemobile|opera mini/i.test(ua) || (isMobileScreen && isTouch)) {
                    device = 'Móvil';
                } else if (/ipad|tablet/i.test(ua) || (isTouch && window.innerWidth <= 1024)) {
                    device = 'Tablet';
                } else if (/macintosh|mac os x|windows|linux/i.test(ua)) {
                    device = 'Mac / PC';
                }

                const eventId = 'ev_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
                const payload = {
                    id: eventId,
                    type: eventType, // 'page_view', 'cta_click', 'pricing_click', 'whatsapp_click', 'demo_click'
                    target: eventData.target || 'general',
                    label: eventData.label || eventType,
                    device: device,
                    screen: `${window.innerWidth}x${window.innerHeight}`,
                    referrer: document.referrer ? (new URL(document.referrer, window.location.origin).hostname || 'Directo') : 'Directo',
                    timestamp: Date.now(),
                    dateStr: new Date().toISOString().split('T')[0],
                    sessionId: sessionId,
                    ...eventData
                };

                // 1. Guardar en Firestore central (no bloqueante)
                if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                    dbFirestore.collection("saas_analytics").doc(eventId).set(payload)
                        .catch(err => console.warn("Analytics async set failed:", err));
                }

                // 2. Guardar en caché local para contingencia
                if (!dataService.cache.saas_analytics) dataService.cache.saas_analytics = [];
                dataService.cache.saas_analytics.unshift(payload);
                if (dataService.cache.saas_analytics.length > 200) {
                    dataService.cache.saas_analytics = dataService.cache.saas_analytics.slice(0, 200);
                }
                dataService.setStorageItem('mecanic_os_db', dataService.cache).catch(() => {});

                return payload;
            } catch (telemetryErr) {
                console.warn("Telemetry non-fatal error:", telemetryErr);
                return null;
            }
        },

        async getAnalyticsSummary(timeframe = 'all') {
            let events = [];
            
            // Intentar leer desde Firestore
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    let query = dbFirestore.collection("saas_analytics").orderBy("timestamp", "desc").limit(300);
                    const snap = await query.get();
                    snap.forEach(doc => {
                        events.push(doc.data());
                    });
                } catch (e) {
                    console.warn("Analytics cloud read fallback to local cache:", e);
                }
            }

            // Fallback a caché local si Firestore no trajo datos o offline
            if (events.length === 0 && dataService.cache.saas_analytics) {
                events = [...dataService.cache.saas_analytics];
            }

            // Filtrar por marco de tiempo
            const now = Date.now();
            const todayStr = new Date().toISOString().split('T')[0];
            if (timeframe === 'today') {
                events = events.filter(e => e.dateStr === todayStr);
            } else if (timeframe === '7d') {
                const limit7d = now - 7 * 24 * 60 * 60 * 1000;
                events = events.filter(e => e.timestamp >= limit7d);
            }

            // Cálculos y agregaciones
            const totalViews = events.filter(e => e.type === 'page_view').length;
            const uniqueSessions = new Set(events.map(e => e.sessionId)).size;
            const totalClicks = events.filter(e => e.type !== 'page_view').length;
            
            // Clics por intención
            const pricingMonthlyClicks = events.filter(e => e.target === 'pricing_monthly').length;
            const pricingLifetimeClicks = events.filter(e => e.target === 'pricing_lifetime').length;
            const registerClicks = events.filter(e => e.target === 'register_cta').length;
            const loginClicks = events.filter(e => e.target === 'login_cta').length;
            const whatsappClicks = events.filter(e => e.target === 'whatsapp_cta').length;

            // Distribución de dispositivos
            const devices = events.reduce((acc, e) => {
                const dev = e.device || 'Desktop';
                acc[dev] = (acc[dev] || 0) + 1;
                return acc;
            }, {});

            // Tasa de conversión (visitas -> intención de registro)
            const conversionRate = totalViews > 0 ? ((registerClicks / totalViews) * 100).toFixed(1) : '0.0';

            return {
                totalViews,
                uniqueSessions,
                totalClicks,
                conversionRate,
                pricingMonthlyClicks,
                pricingLifetimeClicks,
                registerClicks,
                loginClicks,
                whatsappClicks,
                devices,
                recentEvents: events.slice(0, 30)
            };
        }
    }
};
