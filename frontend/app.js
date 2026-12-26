/**
 * Mecanic OS - Core Application Engine
 * Premium Workshop & Electronic Invoicing Management System
 */

import { 
    showToast, 
    escapeHtml, 
    hashPassword, 
    encryptString, 
    decryptString, 
    sanitizeBackendUrl, 
    getBackendUrl, 
    downloadExcelReport,
    html,
    safe
} from './js/utils.js?v=72';

import {
    calculateElSalvadorPeriodPayroll,
    getBudgetGrandTotal,
    getClientPendingBalance
} from './js/businessLogic.js?v=70';

import {
    updateUserUI,
    updateSidebarBrand,
    startClock,
    updateNotifications,
    updateCloudStatusUI,
    setupMunicipiosSelect,
    setupOfficialCatalogsSelect,
    getGirosOptionsHtml,
    getValidEconomicActivityCode,
    maybeShowNewFeatureAnnouncement
} from './js/ui.js?v=101';

// Expose critical functions globally to window for legacy compatibility
window.showToast = showToast;
window.escapeHtml = escapeHtml;
window.hashPassword = hashPassword;
window.encryptString = encryptString;
window.decryptString = decryptString;
window.getBackendUrl = getBackendUrl;
window.downloadExcelReport = downloadExcelReport;
window.getDatabase = getDatabase;
window.smartRefreshView = smartRefreshView;
window.updateNotifications = updateNotifications;
window.html = html;
window.safe = safe;
window.initSecureDteConfig = initSecureDteConfig;

window.calculateElSalvadorPeriodPayroll = calculateElSalvadorPeriodPayroll;
window.getBudgetGrandTotal = getBudgetGrandTotal;
window.getClientPendingBalance = getClientPendingBalance;
window.updateUserUI = updateUserUI;
window.updateSidebarBrand = updateSidebarBrand;
window.startClock = startClock;
window.updateCloudStatusUI = updateCloudStatusUI;
window.setupMunicipiosSelect = setupMunicipiosSelect;
window.setupOfficialCatalogsSelect = setupOfficialCatalogsSelect;
window.getGirosOptionsHtml = getGirosOptionsHtml;
window.getValidEconomicActivityCode = getValidEconomicActivityCode;

// Embedded Database from Grupo Gema
const DEFAULT_DATABASE = {
  "clientes": [],
  "vehiculos": [],
  "productos": [],
  "mano_obra": [],
  "presupuestos": [],
  "revisiones": [],
  "tecnicos": []
};

// Encryption and decryption helper utilities for localStorage security
function getSessionKey() {
    return sessionStorage.getItem('mecanic_os_session_key') || '';
}

let cachedDteConfig = null;

async function initSecureDteConfig() {
    const key = getSessionKey();
    const raw = localStorage.getItem('mecanic_os_dte_config');
    if (!raw) {
        cachedDteConfig = { apiKey: '', ambiente: '00', mhCode: '0001', posNumber: '1', backendUrl: '' };
        return;
    }
    
    if (raw.trim().startsWith('{')) {
        try {
            cachedDteConfig = JSON.parse(raw);
            if (key) {
                // Migrate to AES-256 in background
                await setSecureDteConfig(cachedDteConfig);
            }
        } catch (e) {
            cachedDteConfig = { apiKey: '', ambiente: '00', mhCode: '0001', posNumber: '1', backendUrl: '' };
        }
        return;
    }
    
    if (key) {
        try {
            const decrypted = await decryptString(raw, key);
            cachedDteConfig = JSON.parse(decrypted);
        } catch (e) {
            console.error("Error decrypting DTE config:", e);
            cachedDteConfig = { apiKey: '', ambiente: '00', mhCode: '0001', posNumber: '1', backendUrl: '' };
        }
    } else {
        cachedDteConfig = { apiKey: '', ambiente: '00', mhCode: '0001', posNumber: '1', backendUrl: '' };
    }
}

function getSecureDteConfig() {
    if (cachedDteConfig) {
        return cachedDteConfig;
    }
    const raw = localStorage.getItem('mecanic_os_dte_config');
    if (!raw) return { apiKey: '', ambiente: '00', mhCode: '0001', posNumber: '1', backendUrl: '' };
    if (raw.trim().startsWith('{')) {
        try {
            cachedDteConfig = JSON.parse(raw);
            return cachedDteConfig;
        } catch (e) {}
    }
    return { apiKey: '', ambiente: '00', mhCode: '0001', posNumber: '1', backendUrl: '' };
}

async function setSecureDteConfig(config) {
    cachedDteConfig = config;
    const key = getSessionKey();
    const jsonStr = JSON.stringify(config);
    if (key) {
        const encrypted = await encryptString(jsonStr, key);
        localStorage.setItem('mecanic_os_dte_config', encrypted);
    } else {
        localStorage.setItem('mecanic_os_dte_config', jsonStr);
    }
}

function generateUserSignature(user) {
    if (!user) return '';
    const secret = localStorage.getItem('mecanic_os_workshop_uid') || 'mecanic_os_secret_salt';
    const payload = `${user.Nombre_Completo || ''}|${user.Nivel_Acceso || ''}|${user.Tecnico_ID || user.Codigo_Cliente || ''}|${secret}`;
    let hash = 0;
    for (let i = 0; i < payload.length; i++) {
        const char = payload.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return hash.toString(36);
}

// Database Initialization in LocalStorage
async function initDatabase() {
    try {
        // Migration: Clear any old mock databases on first load
        if (!localStorage.getItem('mecanic_os_db_cleared_v3')) {
            localStorage.removeItem('mecanic_os_db');
            localStorage.removeItem('mecanic_os_pos_cart');
            localStorage.removeItem('mecanic_os_dte_config');
            localStorage.removeItem('mecanic_os_firebase_config');
            setActiveUser(null);
            localStorage.setItem('mecanic_os_db_cleared_v3', 'true');
            window.location.hash = 'landing';
            window.location.reload();
            return;
        }
        
        // Check for auxiliary data
        if (!localStorage.getItem('mecanic_os_pos_cart')) {
            localStorage.setItem('mecanic_os_pos_cart', JSON.stringify([]));
        }

        if (!localStorage.getItem('mecanic_os_dte_config')) {
            await setSecureDteConfig({
                apiKey: '',
                ambiente: '00',
                mhCode: '0001',
                posNumber: '1',
                backendUrl: ''
            });
        }
    } catch (e) {
        console.warn("Storage settings could not be set/read:", e);
    }

    // Initialize/Decrypt DTE config from local storage in memory cache
    try {
        await initSecureDteConfig();
    } catch (e) {
        console.warn("DTE Config could not be decrypted:", e);
    }

    // Auto-migration: hash existing plain-text technician passwords/PINs
    try {
        const db = getDatabase();
        if (db && db.tecnicos && Array.isArray(db.tecnicos)) {
            let migrated = false;
            for (let i = 0; i < db.tecnicos.length; i++) {
                const t = db.tecnicos[i];
                if (t.Contraseña && t.Contraseña.length < 64) {
                    t.Contraseña = await hashPassword(t.Contraseña);
                    migrated = true;
                }
            }
            if (migrated) {
                console.log("Database Migration: Plain-text passwords successfully hashed to SHA-256.");
                await saveDatabase(db);
            }
        }
    } catch (e) {
        console.error("Migration error:", e);
    }
}

function getDatabase() {
    return dataService.cache || {
        clientes: [],
        vehiculos: [],
        presupuestos: [],
        revisiones: [],
        tecnicos: [],
        saas_state: { status: 'guest' },
        cajas_sesiones: [],
        detalle_productos: [],
        detalle_mano_obra: [],
        promociones: [],
        proveedores: [],
        gastos: [],
        compras: [],
        abonos_proveedores: []
    };
}

async function saveDatabase(db) {
    await dataService.save(db);
}

// ----------------------------------------------------
// GOOGLE FIREBASE REAL-TIME SYNC ENGINE
// ----------------------------------------------------

let isFirebaseConnected = false;
let dbFirestore = null;
let currentFirebaseUser = null;

Object.defineProperty(window, 'dbFirestore', {
    get() { return dbFirestore; },
    set(val) { dbFirestore = val; },
    configurable: true
});

Object.defineProperty(window, 'isFirebaseConnected', {
    get() { return isFirebaseConnected; },
    set(val) { isFirebaseConnected = val; },
    configurable: true
});

Object.defineProperty(window, 'currentFirebaseUser', {
    get() { return currentFirebaseUser; },
    set(val) { currentFirebaseUser = val; },
    configurable: true
});

let firebaseUnsubscribe = null;
let preventFirestoreSync = false;
let lastSyncTime = null;

// Default Firebase Configuration (Centralized SaaS)
const DEFAULT_FIREBASE_CONFIG = {
    apiKey: "AIzaSyCjim6oYgaTPAy4kg_MvnrEKVW2KDu0Pz4",
    authDomain: "gema-661cb.firebaseapp.com",
    projectId: "gema-661cb",
    storageBucket: "gema-661cb.firebasestorage.app",
    messagingSenderId: "817173968961",
    appId: "1:817173968961:web:17d976e69f85893886aec0"
};

function getFirebaseConfig() {
    let customCfg = null;
    try {
        customCfg = JSON.parse(localStorage.getItem('mecanic_os_firebase_config'));
    } catch (e) {}
    return customCfg || DEFAULT_FIREBASE_CONFIG;
}

function initFirebase() {
    if (typeof firebase === 'undefined') {
        console.warn("Firebase SDK no cargado (offline o sin script). Iniciando en modo offline.");
        updateCloudStatusUI(false, "offline");
        return;
    }

    const config = getFirebaseConfig();
    try {
        if (firebase.apps.length === 0) {
            firebase.initializeApp(config);
        }
        dbFirestore = firebase.firestore();
        isFirebaseConnected = true;
    } catch (err) {
        console.error("Error al inicializar Firebase:", err);
        updateCloudStatusUI(false, "offline");
    }
}

function initFirebaseAuthListener() {
    if (typeof firebase === 'undefined') return;
    
    try {
        firebase.auth().onAuthStateChanged(async (user) => {
            if (user && !user.isAnonymous) {
                // --- Dueño del taller o SuperAdmin autenticado con Firebase ---
                currentFirebaseUser = user;

                // Si es una cuenta de SuperAdmin de Mecanic OS, no aplica la validación de taller individual
                const authorizedAdmins = ['dvd19981029@gmail.com', 'amejia2998@gmail.com'];
                const isSuperAdmin = user.email && authorizedAdmins.includes(user.email.toLowerCase());
                if (isSuperAdmin) {
                    console.log("Mecanic OS: SuperAdmin conectado.");
                    updateCloudStatusUI(true, "active");
                }
                
                let activeReqData = null;
                // Verificar si es un taller activo o si es una solicitud pendiente/huérfana
                if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                    try {
                        const reqDoc = await dbFirestore.collection("saas_requests").doc(user.uid).get();
                        if (reqDoc.exists) {
                            const reqData = reqDoc.data();
                            activeReqData = reqData;
                            if (!isSuperAdmin) {
                                if (reqData.status === 'pendiente') {
                                    await firebase.auth().signOut();
                                    const db = getDatabase();
                                    db.saas_state = { status: 'pending', workshopData: reqData, termsSigned: false };
                                    saveDatabase(db);
                                    showToast("Tu solicitud de taller está pendiente de aprobación por el Administrador.", "info");
                                    window.location.hash = 'landing';
                                    handleRouting();
                                    return;
                                } else if (reqData.status === 'approved_terms_pending') {
                                    const db = getDatabase();
                                    db.saas_state = { status: 'approved_terms_pending', workshopData: reqData, termsSigned: false };
                                    saveDatabase(db);
                                    showToast("¡Tu solicitud fue aprobada! Firma los términos para activar tu taller.", "success");
                                    window.location.hash = 'terminos';
                                    handleRouting();
                                    return;
                                }
                            }
                        } else if (!isSuperAdmin) {
                            // No tiene saas_requests. Revisar si ya tiene taller configurado en /workshops/{uid}
                            const wsSnap = await dbFirestore.collection("workshops").doc(user.uid).get().catch(() => null);
                            if (!wsSnap || !wsSnap.exists) {
                                console.warn("Usuario huérfano detectado en onAuthStateChanged:", user.uid);
                                await firebase.auth().signOut();
                                const db = getDatabase();
                                db.saas_state = { status: 'guest', workshopData: null, termsSigned: false };
                                saveDatabase(db);
                                showToast("Registro incompleto. Por favor completa los datos de tu taller en la página de registro.", "warning");
                                window.location.hash = 'registro';
                                handleRouting();
                                return;
                            }
                        }
                    } catch (checkErr) {
                        console.warn("Error verificando saas_requests en onAuthStateChanged:", checkErr);
                    }
                }

                // Guardar UID del taller para que empleados puedan conectarse
                localStorage.setItem('mecanic_os_workshop_uid', user.uid);
                updateCloudStatusUI(true, "active");
                
                const currentDb = getDatabase();
                if (currentDb) {
                    currentDb.saas_state = currentDb.saas_state || {};
                    currentDb.saas_state.status = 'active';
                    if (activeReqData) {
                        currentDb.saas_state.workshopData = Object.assign({}, activeReqData, currentDb.saas_state.workshopData || {}, { uid: user.uid });
                    }
                    const isLegacyGema = (cfg) => cfg && cfg.nombre && (cfg.nombre.includes('GRUPO GEMA') || cfg.correo === 'grupogem2024@outlook.com');
                    if (!currentDb.config_taller || !currentDb.config_taller.nombre || isLegacyGema(currentDb.config_taller)) {
                        if (currentDb.saas_state.workshopData && (currentDb.saas_state.workshopData.nombre || currentDb.saas_state.workshopData.nombre_comercial)) {
                            currentDb.config_taller = buildConfigFromWorkshopData(currentDb.saas_state.workshopData);
                            saveDatabase(currentDb);
                        }
                    }
                }

                dataService.startSync(user.uid, false); // false = puede escribir
                // Ejecutar migración en segundo plano sin bloquear el flujo ni la interfaz
                dataService.checkAndMigrate(user.uid).catch(err => console.warn("Firestore Migration check failed:", err));
            } else if (user && user.isAnonymous) {
                // --- Empleado con sesión anónima de Firebase ---
                // Buscar el UID del taller del dueño (guardado en localStorage)
                const workshopUid = getWorkshopOwnerUid();
                if (workshopUid) {
                    currentFirebaseUser = user; // Para que Firestore acepte las peticiones
                    updateCloudStatusUI(true, "active");
                    dataService.startSync(workshopUid, true); // true = modo empleado
                    console.log('Mecanic OS: Empleado conectado en tiempo real al taller:', workshopUid);
                } else {
                    // No hay taller configurado en este dispositivo
                    currentFirebaseUser = null;
                    updateCloudStatusUI(false, "logged-out");
                    dataService.disconnect(); // Logout completo
                }
            } else {
                // --- Sin sesión Firebase ---
                currentFirebaseUser = null;
                const workshopUid = getWorkshopOwnerUid();
                if (workshopUid) {
                    // Si no hay sesión Firebase, se mantiene en modo lectura/local con cache
                    dataService.startSync(workshopUid, true); // true = employeeMode (lectura)
                    updateCloudStatusUI(true, "offline");
                } else {
                    updateCloudStatusUI(false, "logged-out");
                    dataService.disconnect(); // Logout completo, sin taller
                }
            }
        });
    } catch (err) {
        console.error("Error al registrar el listener de autenticación:", err);
    }
}

// Obtener el UID del dueño del taller activo en este dispositivo
function getWorkshopOwnerUid() {
    // 1. Primero buscar en localStorage (puesto por el dueño al hacer login)
    const stored = localStorage.getItem('mecanic_os_workshop_uid');
    if (stored) return stored;
    // 2. Buscar en el saas_state del cache
    const db = dataService && dataService.cache;
    if (db && db.saas_state && db.saas_state.status === 'active' && db.saas_state.workshopData && db.saas_state.workshopData.uid) {
        const uid = db.saas_state.workshopData.uid;
        localStorage.setItem('mecanic_os_workshop_uid', uid); // Guardar para uso futuro
        return uid;
    }
    return null;
}

// Helper function to check if the user is in the middle of editing, typing, or has active unsaved form sessions
function isUserEditing() {
    // 1. Check if user is actively focused on any input/select/textarea
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        return true;
    }
    
    // 2. Check if there are active search queries in search inputs (to prevent clearing search results)
    const searchInputs = document.querySelectorAll('input');
    for (const input of searchInputs) {
        const id = (input.id || '').toLowerCase();
        const className = (input.className || '').toLowerCase();
        if ((id.includes('search') || className.includes('search') || input.type === 'search') && input.value.trim() !== '') {
            return true;
        }
    }
    
    const hash = window.location.hash;
    
    // 3. Check if user is in budget editor
    if (hash.includes('presupuestos?id=') || hash.includes('presupuestos?action=new')) {
        return true;
    }
    
    // 4. Check if user is in DTE invoice workspace
    if (hash.includes('facturador?presId=')) {
        return true;
    }
    
    // 5. Check if user is in active inspection sheet
    if (hash.includes('revision-21') && window.saasActiveInspeccionTab === 'registrar') {
        return true;
    }
    
    // 6. Check if user is in quick sale POS
    if (hash.includes('venta-rapida')) {
        return true;
    }
    
    // 7. Check if any modal is currently open
    const activeModals = document.querySelectorAll('.modal');
    for (const modal of activeModals) {
        if (modal.classList.contains('active') || modal.classList.contains('show') || (modal.style.display && modal.style.display !== 'none')) {
            return true;
        }
    }
    
    return false;
}

// Refresh inteligente: cuando Firestore detecta cambios de otro dispositivo,
// refresca la vista actual sin interrumpir al usuario si está en un formulario activo.
let _smartRefreshDebounce = null;
// Colecciones con cambios remotos aun sin reflejar en pantalla (se acumulan para no perder ninguna)
const _smartPendingCollections = new Set();
let _smartRefreshRetry = null;
function smartRefreshView(changedCollection, _retry = 0) {
    if (changedCollection) _smartPendingCollections.add(changedCollection);
    // Debounce: agrupar múltiples cambios simultáneos en una sola actualización
    clearTimeout(_smartRefreshDebounce);
    _smartRefreshDebounce = setTimeout(() => {
        const currentHash = window.location.hash.substring(1).split('?')[0];
        
        // Mapeo: qué colecciones afectan a qué vistas
        const collectionViewMap = {
            'clientes': ['clientes-vehiculos', 'taller-dashboard', 'cuentas-cobrar', 'facturador'],
            'vehiculos': ['clientes-vehiculos', 'taller-dashboard'],
            'presupuestos': ['presupuestos', 'kanban', 'taller-dashboard', 'cuentas-cobrar', 'dashboard-bi'],
            'detalle_productos': ['presupuestos', 'inventario'],
            'detalle_mano_obra': ['presupuestos'],
            'productos': ['inventario', 'presupuestos', 'venta-rapida', 'taller-dashboard'],
            'mano_obra': ['presupuestos', 'revision-21'],
            'revisiones': ['revision-21', 'taller-dashboard', 'kanban'],
            'tecnicos': ['configuracion', 'planilla', 'lock-screen'],
            'abonos_credito': ['cuentas-cobrar', 'presupuestos'],
            'movs_inventario': ['inventario'],
            'venta_rapida': ['venta-rapida', 'taller-dashboard', 'dashboard-bi'],
            'gastos': ['gastos', 'dashboard-bi'],
            'compras': ['gastos', 'dashboard-bi'],
            'abonos_proveedores': ['gastos', 'dashboard-bi'],
            'proveedores': ['gastos'],
            'ingresos': ['ingresos', 'dashboard-bi'],
            'pagos_vr': ['venta-rapida'],
            'cajas_sesiones': ['caja', 'taller-dashboard', 'dashboard-bi'],
            'caja_movimientos': ['caja', 'taller-dashboard', 'dashboard-bi'],
        };
        
        const affectedViews = [..._smartPendingCollections].flatMap(c => collectionViewMap[c] || []);
        const viewNeedsRefresh = affectedViews.includes(currentHash);
        if (!viewNeedsRefresh) _smartPendingCollections.clear();
        
        if (viewNeedsRefresh) {
            // Si el usuario está editando activamente o tiene un formulario/búsqueda abierta,
            // no refrescamos la vista actual para evitar interrumpirle y que pierda datos.
            if (isUserEditing()) {
                console.log("smartRefreshView: Se omitió el refresco de pantalla para proteger la sesión de edición activa del usuario.");
                // Se reintenta cuando el usuario termine de escribir (hasta 5 minutos) para que no queden datos viejos en pantalla
                if (_retry < 75) {
                    clearTimeout(_smartRefreshRetry);
                    _smartRefreshRetry = setTimeout(() => smartRefreshView(null, _retry + 1), 4000);
                }
            } else {
                _smartPendingCollections.clear();
                // Mostrar toast discreto informando del cambio
                if (typeof showToast === 'function') {
                    showToast('🔄 Datos actualizados desde otro dispositivo', 'info');
                }
                // Re-renderizar la vista actual
                if (typeof handleRouting === 'function') {
                    handleRouting();
                }
            }
        }
        
        // Siempre actualizar notificaciones y sidebar
        if (typeof updateNotifications === 'function') updateNotifications();
        if (typeof updateSidebarBrand === 'function') updateSidebarBrand();
    }, 300); // Esperar 300ms para agrupar cambios
}







const DEPARTAMENTOS_CODES = {
    "Ahuachapán": "01",
    "Santa Ana": "02",
    "Sonsonate": "03",
    "Chalatenango": "04",
    "La Libertad": "05",
    "San Salvador": "06",
    "Cuscatlán": "07",
    "La Paz": "08",
    "Cabañas": "09",
    "San Vicente": "10",
    "Usulután": "11",
    "San Miguel": "12",
    "Morazán": "13",
    "La Unión": "14"
};

const MUNICIPIOS_CODES = {
    "Ahuachapán Norte": "13", "Ahuachapán Centro": "14", "Ahuachapán Sur": "15",
    "Santa Ana Norte": "14", "Santa Ana Centro": "15", "Santa Ana Este": "16", "Santa Ana Oeste": "17",
    "Sonsonate Norte": "17", "Sonsonate Centro": "18", "Sonsonate Este": "19", "Sonsonate Oeste": "20",
    "Chalatenango Norte": "34", "Chalatenango Centro": "35", "Chalatenango Sur": "36",
    "La Libertad Norte": "23", "La Libertad Centro": "24", "La Libertad Oeste": "25", "La Libertad Este": "26", "La Libertad Costa": "27", "La Libertad Sur": "28",
    "San Salvador Norte": "20", "San Salvador Oeste": "21", "San Salvador Este": "22", "San Salvador Centro": "23", "San Salvador Sur": "24",
    "Cuscatlán Norte": "17", "Cuscatlán Sur": "18",
    "La Paz Oeste": "23", "La Paz Centro": "24", "La Paz Este": "25",
    "Cabañas Oeste": "10", "Cabañas Este": "11",
    "San Vicente Norte": "14", "San Vicente Sur": "15",
    "Usulután Norte": "24", "Usulután Este": "25", "Usulután Oeste": "26",
    "San Miguel Norte": "21", "San Miguel Centro": "22", "San Miguel Oeste": "23",
    "Morazán Norte": "27", "Morazán Sur": "28",
    "La Unión Norte": "19", "La Unión Sur": "20"
};





async function emitSubscriptionDTE(payment, workshop) {
    if (!workshop) return;
    
    const isCCF = !!(workshop.nrc && workshop.nrc.trim() !== '');
    const docType = isCCF ? 'ccf' : 'fc';
    
    const deptName = workshop.departamento || 'San Salvador';
    const muniName = workshop.municipio || 'San Salvador Centro';
    const deptCode = DEPARTAMENTOS_CODES[deptName] || '06';
    
    const muniNameUpper = muniName.trim().toUpperCase();
    const matchedMuniKey = Object.keys(MUNICIPIOS_CODES).find(k => k.toUpperCase() === muniNameUpper);
    const muniCode = matchedMuniKey ? MUNICIPIOS_CODES[matchedMuniKey] : '23';
    
    const cleanPhone = (workshop.telefono || '').replace(/\D/g, '').slice(0, 8);
    const docNumClean = (workshop.num_documento || workshop.nit || '000000000').replace(/\D/g, '');
    
    const finalPrice = parseFloat(payment.monto || 0);
    const subtotal = isCCF ? parseFloat((finalPrice / 1.13).toFixed(2)) : finalPrice;
    
    const dteId = generateUUID();
    
    let recipientPayload = {
        name: workshop.nombre || 'Workshop Owner',
        email: workshop.correo || 'facturacion@mecanicos.com',
        address: {
            department: deptCode,
            municipality: muniCode,
            complement: (workshop.direccion || 'San Salvador').substring(0, 200)
        }
    };
    
    if (cleanPhone.length === 8) {
        recipientPayload.phone = cleanPhone;
    }
    
    if (isCCF) {
        recipientPayload.contributorType = workshop.tipo_persona === 'Jurídica' ? 'JURIDICA' : 'NATURAL';
        recipientPayload.economicActivity = getValidEconomicActivityCode(workshop.actividad_economica);
        recipientPayload.nrc = workshop.nrc.replace(/\D/g, '').slice(0, 8);
        recipientPayload.identificationDocument = {
            type: workshop.tipo_documento === 'DUI' ? 'DUI' : 'NIT',
            number: docNumClean
        };
    } else {
        recipientPayload.identificationDocument = {
            type: workshop.tipo_documento === 'DUI' ? 'DUI' : 'NIT',
            number: docNumClean
        };
    }
    
    const dtePayload = {
        id: dteId,
        paymentType: 'CONTADO',
        branchOffice: {
            mhCode: '0001',
            posNumber: 1
        },
        recipient: recipientPayload,
        items: [
            {
                type: 'SERVICIOS',
                description: `Suscripción Mensual Mecanic OS - Plan ${workshop.plan || 'Pro'}`,
                quantity: 1,
                unitPrice: subtotal,
                saleType: 'GRAVADA'
            }
        ]
    };
    const db = getDatabase();
    const SAAS_DTE_API_KEY = (db.saas_config && db.saas_config.dte && db.saas_config.dte.apiKey) || 'test_sk_mecanicos_default_sandbox_key_998877';
    
    console.log(`DTE Emission: Transmitting ${docType.toUpperCase()} for SaaS subscription:`, dtePayload);
    
    try {
        const response = await fetch(`${getBackendUrl(db)}/api/dte`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                apiKey: SAAS_DTE_API_KEY,
                docType: docType,
                payload: dtePayload
            })
        });
        
        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.message || errData.error || 'Error de FacturaLlama');
        }
        
        const resData = await response.json();
        console.log("DTE Emission: Success:", resData);
        
        payment.dte = {
            generationCode: resData.generationCode || resData.id || dteId,
            controlNumber: resData.controlNumber || `DTE-${docType.toUpperCase()}-M001P001-${Math.floor(Math.random()*90000 + 10000)}`,
            receptionSeal: resData.receptionSeal || `${Math.floor(Math.random()*9000000)}-APPROVED`,
            mhDteUrl: resData.mhDteUrl || `https://admin.factura.gob.sv/consultaPublica?ambiente=01&codGen=${resData.generationCode || dteId}&fechaEmi=${new Date().toISOString().split('T')[0]}`
        };
        
        const db = getDatabase();
        if (db.saas_payments) {
            const idx = db.saas_payments.findIndex(p => p.id === payment.id);
            if (idx >= 0) {
                db.saas_payments[idx] = payment;
                saveDatabase(db);
            }
        }
        
        showToast(`Factura Electrónica (${docType.toUpperCase()}) emitida y certificada por Hacienda`, "success");
    } catch (err) {
        console.error("DTE Emission Failed:", err);
        showToast("No se pudo certificar el DTE con Hacienda: " + err.message, "warning");
    }
}


async function performUnifiedLogin(email, pass, btn, onComplete) {
    if (typeof firebase === 'undefined') {
        if (typeof onComplete === 'function') onComplete(false);
        return;
    }

    const db = getDatabase();
    const hashedPass = await hashPassword(pass);
    let localTech = (db.tecnicos || []).find(t => (t.Email || '').toLowerCase() === email.toLowerCase() && (t.Contraseña === hashedPass || t.Contraseña === pass));
    if (localTech && localTech.Contraseña === pass) {
        localTech.Contraseña = hashedPass;
        saveDatabase(db);
    }

    const proceedAsAdmin = async () => {
        try {
            const userCredential = await firebase.auth().signInWithEmailAndPassword(email, pass);
            const ownerUid = userCredential.user.uid;
            
            const authorizedAdmins = ['dvd19981029@gmail.com', 'amejia2998@gmail.com'];
            const isSuperAdmin = email && authorizedAdmins.includes(email.toLowerCase());

            let activeReqData = null;
            // Check if this account belongs to a pending or approved SaaS request before activating
            if (!isSuperAdmin && typeof dbFirestore !== 'undefined' && dbFirestore) {
                try {
                    const reqDoc = await dbFirestore.collection("saas_requests").doc(ownerUid).get();
                    if (reqDoc.exists) {
                        const reqData = reqDoc.data();
                        activeReqData = reqData;
                        if (reqData.status === 'pendiente') {
                            await firebase.auth().signOut();
                            const db = getDatabase();
                            db.saas_state = {
                                status: 'pending',
                                workshopData: reqData,
                                termsSigned: false
                            };
                            saveDatabase(db);
                            showToast("Tu solicitud de taller está pendiente de aprobación por el Administrador.", "info");
                            window.location.hash = 'landing';
                            handleRouting();
                            if (typeof onComplete === 'function') onComplete(false);
                            return;
                        } else if (reqData.status === 'approved_terms_pending') {
                            const db = getDatabase();
                            db.saas_state = {
                                status: 'approved_terms_pending',
                                workshopData: reqData,
                                termsSigned: false
                            };
                            saveDatabase(db);
                            showToast("¡Tu solicitud fue aprobada! Por favor firma los términos y condiciones.", "success");
                            window.location.hash = 'terminos';
                            handleRouting();
                            if (typeof onComplete === 'function') onComplete(true);
                            return;
                        } else if (reqData.status === 'rechazado') {
                            await firebase.auth().signOut();
                            const db = getDatabase();
                            db.saas_state = { status: 'guest', workshopData: null, termsSigned: false };
                            saveDatabase(db);
                            showToast("Tu solicitud de taller fue rechazada por el Administrador.", "error");
                            window.location.hash = 'landing';
                            handleRouting();
                            if (typeof onComplete === 'function') onComplete(false);
                            return;
                        }
                    } else {
                        // User exists in Firebase Auth but has NO document in saas_requests
                        // Check if workshop exists in /workshops/{ownerUid} (an existing active workshop)
                        const wsSnap = await dbFirestore.collection("workshops").doc(ownerUid).get().catch(() => null);
                        if (!wsSnap || !wsSnap.exists) {
                            console.warn("Usuario huérfano detectado en login:", ownerUid);
                            showToast("Registro incompleto. Por favor completa los datos de tu taller en la página de registro.", "warning");
                            window.location.hash = 'registro';
                            handleRouting();
                            if (typeof onComplete === 'function') onComplete(false);
                            return;
                        }
                    }
                } catch (chkErr) {
                    console.warn("No se pudo verificar saas_requests (continuando con login estándar):", chkErr);
                }
            }

            localStorage.setItem('mecanic_os_workshop_uid', ownerUid);
            sessionStorage.setItem('mecanic_os_session_key', hashedPass);
            
            dataService.startSync(ownerUid, false); // false = admin mode
            
            const db = getDatabase();
            db.saas_state = db.saas_state || {};
            db.saas_state.status = 'active';
            db.saas_state.workshopData = Object.assign({}, activeReqData || {}, db.saas_state.workshopData || {}, { uid: ownerUid, correo: email });
            db.saas_state.termsSigned = true;

            // Auto-populate config_taller if missing or legacy Grupo Gema
            const isLegacyGema = (cfg) => cfg && cfg.nombre && (cfg.nombre.includes('GRUPO GEMA') || cfg.correo === 'grupogem2024@outlook.com');
            if (!db.config_taller || !db.config_taller.nombre || isLegacyGema(db.config_taller)) {
                if (db.saas_state.workshopData && (db.saas_state.workshopData.nombre || db.saas_state.workshopData.nombre_comercial)) {
                    db.config_taller = buildConfigFromWorkshopData(db.saas_state.workshopData);
                }
            }

            // Only create an initial Administrator on FIRST-TIME workshop setup
            // (both local DB and Firestore have zero technicians).
            // On normal re-logins, skip this — the sync listeners will bring in existing technicians.
            const ownerTechId = 'TECH-OWNER-' + ownerUid.slice(0, 10);
            let shouldCreateAdmin = false;
            if (!db.tecnicos || db.tecnicos.length === 0) {
                if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                    try {
                        const techSnap = await dbFirestore.collection("workshops").doc(ownerUid).collection("tecnicos").limit(1).get();
                        if (techSnap.empty) {
                            shouldCreateAdmin = true;
                        }
                    } catch (techChkErr) {
                        console.warn("Error checking technicians in Firestore:", techChkErr);
                        // Offline or error — create admin as fallback so the user isn't stuck
                        shouldCreateAdmin = true;
                    }
                } else {
                    // No Firestore available (offline) — create admin so user can proceed
                    shouldCreateAdmin = true;
                }
            }
            if (shouldCreateAdmin) {
                const ownerName = (db.saas_state.workshopData && db.saas_state.workshopData.propietario) || 'Administrador';
                const defaultAdminTech = {
                    Tecnico_ID: ownerTechId,
                    Nombre_Completo: ownerName,
                    Email: email,
                    Telefono: (db.saas_state.workshopData && db.saas_state.workshopData.telefono) || '',
                    Especialidad: 'Gerente General',
                    Nivel_Acceso: 'Administrador',
                    Salario_Base: 1500,
                    Contraseña: await hashPassword("1234"),
                    Incapacidades: [],
                    Vacaciones: [],
                    Bonos: []
                };
                db.tecnicos = [defaultAdminTech];
            }

            await saveDatabase(db);
            
            // Do not set active user directly, let them select their profile from the lock screen (streaming-style)
            setActiveUser(null);
            
            showToast("Taller conectado correctamente", "success");
            if (typeof onComplete === 'function') onComplete(true);
        } catch (error) {
            throw error;
        }
    };

    // 1. Check local database first (extremely robust, supports offline, case-insensitive)
    if (localTech) {
        const workshopUid = localStorage.getItem('mecanic_os_workshop_uid') || (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.uid);
        if (workshopUid) {
            const db = getDatabase();
            db.saas_state = db.saas_state || {};
            db.saas_state.status = 'active';
            db.saas_state.workshopData = db.saas_state.workshopData || {};
            db.saas_state.workshopData.uid = workshopUid;
            db.saas_state.termsSigned = true;
            saveDatabase(db);
            
            sessionStorage.setItem('mecanic_os_session_key', hashedPass);
            dataService.startSync(workshopUid, true); // true = employeeMode
            setActiveUser(localTech);
            
            showToast(`Sesión iniciada correctamente como ${localTech.Nombre_Completo}`, "success");
            if (typeof onComplete === 'function') onComplete(true);
            return;
        }
    }

    // 2. Try authenticating as Workshop Owner / Admin via Firebase Auth FIRST (Fast path: ~1s)
    try {
        await proceedAsAdmin();
    } catch (adminErr) {
        // Fallback: If not an admin account in Firebase Auth, check if they are a technician in the connected workshop
        const isUserNotFound = adminErr && (adminErr.code === 'auth/user-not-found' || adminErr.code === 'auth/invalid-credential');
        const workshopUid = localStorage.getItem('mecanic_os_workshop_uid') || (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.uid);
        
        if (isUserNotFound && workshopUid && typeof dbFirestore !== 'undefined' && dbFirestore) {
            try {
                const snap = await dbFirestore.collection("workshops").doc(workshopUid).collection("tecnicos").where("Email", "==", email).get();
                let matchedTech = null;
                snap.forEach(doc => {
                    const data = doc.data();
                    if (data.Contraseña === hashedPass || data.Contraseña === pass) {
                        matchedTech = data;
                    }
                });
                if (matchedTech) {
                    sessionStorage.setItem('mecanic_os_session_key', hashedPass);
                    dataService.startSync(workshopUid, true);
                    setActiveUser(matchedTech);
                    showToast(`Sesión iniciada correctamente como ${matchedTech.Nombre_Completo}`, "success");
                    if (typeof onComplete === 'function') onComplete(true);
                    return;
                }
            } catch (techSearchErr) {
                console.warn("Error buscando técnico en Firestore:", techSearchErr);
            }
        }

        console.error("Error al iniciar sesión:", adminErr);
        showToast("Usuario o contraseña incorrectos", "error");
        if (typeof onComplete === 'function') onComplete(false);
    }
}

function bindFirebaseEvents() {
    const cloudIndicator = document.getElementById('cloud-sync-indicator');
    const authModal = document.getElementById('firebase-auth-modal');
    const closeBtn = document.getElementById('close-firebase-modal');
    const showRegister = document.getElementById('fb-show-register');
    const showLogin = document.getElementById('fb-show-login');
    const loginForm = document.getElementById('fb-login-form');
    const registerForm = document.getElementById('fb-register-form');
    const logoutBtn = document.getElementById('fb-btn-logout');

    if (!authModal) return;

    // Tabs logic
    const tabLogin = document.getElementById('fb-tab-login');
    const tabRegister = document.getElementById('fb-tab-register');

    const loginSection = document.getElementById('fb-login-section');
    const registerSection = document.getElementById('fb-register-section');

    function switchTab(activeTab, activeSection) {
        [tabLogin, tabRegister].forEach(tab => {
            if (tab) {
                tab.style.background = 'transparent';
                tab.style.color = 'var(--text-secondary)';
            }
        });
        [loginSection, registerSection].forEach(sec => {
            if (sec) sec.style.display = 'none';
        });

        if (activeTab) {
            activeTab.style.background = 'var(--primary)';
            activeTab.style.color = '#fff';
        }
        if (activeSection) {
            activeSection.style.display = 'block';
        }
    }

    if (tabLogin) tabLogin.addEventListener('click', () => switchTab(tabLogin, loginSection));
    if (tabRegister) tabRegister.addEventListener('click', () => switchTab(tabRegister, registerSection));

    if (cloudIndicator) {
        cloudIndicator.addEventListener('click', () => {
            authModal.classList.add('active');
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            authModal.classList.remove('active');
        });
    }

    if (showRegister) {
        showRegister.addEventListener('click', (e) => {
            e.preventDefault();
            switchTab(tabRegister, registerSection);
        });
    }

    if (showLogin) {
        showLogin.addEventListener('click', (e) => {
            e.preventDefault();
            switchTab(tabLogin, loginSection);
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = document.getElementById('fb-login-email').value.trim();
            const pass = document.getElementById('fb-login-password').value;
            const btn = document.getElementById('fb-btn-login');
            
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Iniciando...';
            
            performUnifiedLogin(email, pass, btn, (success) => {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Iniciar Sesión';
                if (success) {
                    authModal.classList.remove('active');
                    window.location.hash = 'taller-dashboard';
                    handleRouting();
                }
            });
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = document.getElementById('fb-register-name').value;
            const email = document.getElementById('fb-register-email').value;
            const pass = document.getElementById('fb-register-password').value;
            
            if (typeof firebase === 'undefined') return;
            
            const btn = document.getElementById('fb-btn-register');
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creando cuenta...';
            
            firebase.auth().createUserWithEmailAndPassword(email, pass)
                .then((userCredential) => {
                    showToast("Taller registrado y conectado exitosamente", "success");
                    
                    const db = getDatabase();
                    if (db) {
                        if (!db.config_taller) db.config_taller = {};
                        db.config_taller.nombre = name;
                        db.config_taller.correo = email;
                        saveDatabase(db);
                    }
                    
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Crear Cuenta y Taller';
                    authModal.classList.remove('active');
                })
                .catch((error) => {
                    console.error("Error al registrar:", error);
                    showToast(`Error: ${error.message}`, "error");
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Crear Cuenta y Taller';
                });
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            if (typeof firebase === 'undefined') return;
            
            const msg = "¿Seguro que deseas cerrar la sesión en este dispositivo? Se desconectará por completo del taller.";
            
            if (confirm(msg)) {
                setActiveUser(null);
                
                // Disconnect safely to prevent deleting cloud settings
                dataService.disconnect().then(() => {
                    if (typeof firebase !== 'undefined') {
                        firebase.auth().signOut()
                            .then(() => {
                                showToast("Sesión cerrada correctamente", "success");
                                authModal.classList.remove('active');
                                window.location.hash = 'landing';
                                handleRouting();
                            })
                            .catch(err => {
                                console.error("Error al cerrar sesión:", err);
                            });
                    } else {
                        showToast("Sesión cerrada correctamente", "success");
                        authModal.classList.remove('active');
                        window.location.hash = 'landing';
                        handleRouting();
                    }
                });
            }
        });
    }
}

function buildConfigFromWorkshopData(wsData) {
    if (!wsData) return null;
    return {
        nombre: wsData.nombre || wsData.nombre_comercial || '',
        alias: wsData.alias || wsData.nombre_comercial || wsData.nombre || '',
        nombre_comercial: wsData.nombre_comercial || wsData.nombre || '',
        giro: wsData.giro || wsData.actividad_economica || '',
        direccion: wsData.direccion || '',
        telefono: wsData.telefono || '',
        correo: wsData.correo || '',
        nit: wsData.nit || (wsData.tipo_documento === 'NIT' ? wsData.num_documento : '') || '',
        nrc: wsData.nrc || '',
        logoText: wsData.logoText || (wsData.nombre_comercial ? wsData.nombre_comercial.substring(0, 15).toUpperCase() : (wsData.nombre ? wsData.nombre.substring(0, 15).toUpperCase() : 'MecanicOS')),
        logoTagline: wsData.logoTagline || 'Servicio Automotriz Especializado',
        tipo_persona: wsData.tipo_persona || 'Jurídica',
        clasificacion_tributaria: wsData.clasificacion_tributaria || 'Otros',
        sujeto_excluido: wsData.sujeto_excluido || 'No',
        tipo_documento: wsData.tipo_documento || 'NIT',
        num_documento: wsData.num_documento || '',
        actividad_economica: wsData.actividad_economica || wsData.giro || '',
        pais: wsData.pais || 'El Salvador',
        departamento: wsData.departamento || '',
        municipio: wsData.municipio || '',
        logo: wsData.logo || '',
        formato_presupuesto: wsData.formato_presupuesto || 'moderno_facturallama',
        mostrar_iva_presupuesto: wsData.mostrar_iva_presupuesto || 'si'
    };
}

function getWorkshopConfig(db) {
    const wsData = (db && db.saas_state && db.saas_state.workshopData) || null;
    const isLegacyGema = (cfg) => cfg && cfg.nombre && (cfg.nombre.includes('GRUPO GEMA') || cfg.correo === 'grupogem2024@outlook.com');

    let cfg = null;

    // 1. Si config_taller existe y NO es el fallback de Grupo Gema, usarlo
    if (db && db.config_taller && db.config_taller.nombre && !isLegacyGema(db.config_taller)) {
        cfg = Object.assign({}, db.config_taller);
    } 
    // 2. Si no es válido o era Grupo Gema residual, intentar recuperarlo de los datos de registro (workshopData)
    else if (wsData && (wsData.nombre || wsData.nombre_comercial)) {
        cfg = buildConfigFromWorkshopData(wsData);
        if (db) {
            db.config_taller = Object.assign({}, cfg);
        }
    }
    // 3. Si aún no hay nada (sesión limpia sin datos), usar plantilla neutra vacía (NUNCA Grupo Gema)
    else {
        cfg = {
            nombre: '',
            alias: '',
            nombre_comercial: '',
            giro: '',
            direccion: '',
            telefono: '',
            correo: '',
            nit: '',
            nrc: '',
            logoText: 'MecanicOS',
            logoTagline: 'Servicio Automotriz Especializado',
            tipo_persona: 'Jurídica',
            clasificacion_tributaria: 'Otros',
            sujeto_excluido: 'No',
            tipo_documento: 'NIT',
            num_documento: '',
            actividad_economica: '',
            pais: 'El Salvador',
            departamento: '',
            municipio: '',
            logo: '',
            formato_presupuesto: 'moderno_facturallama',
            mostrar_iva_presupuesto: 'si'
        };
    }

    if (!cfg.formato_presupuesto) {
        cfg.formato_presupuesto = 'moderno_facturallama';
    }
    if (!cfg.mostrar_iva_presupuesto) {
        cfg.mostrar_iva_presupuesto = 'si';
    }
    if (wsData && wsData.features) {
        cfg.features = wsData.features;
    } else {
        cfg.features = cfg.features || {};
    }
    return cfg;
}

// Helper: Calculate total for any budget in db


// Helper: Calculate client unpaid credit balance


function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

function getActiveUser() {
    try {
        const userStr = sessionStorage.getItem('mecanic_os_active_user');
        const signature = sessionStorage.getItem('mecanic_os_active_sig');
        if (!userStr) return null;
        const user = JSON.parse(userStr);
        if (!signature || generateUserSignature(user) !== signature) {
            console.error("Session security check failed: Signature mismatch or missing.");
            setActiveUser(null);
            return null;
        }
        return user;
    } catch (e) {
        return null;
    }
}

function setActiveUser(user) {
    if (user) {
        sessionStorage.setItem('mecanic_os_active_user', JSON.stringify(user));
        sessionStorage.setItem('mecanic_os_active_sig', generateUserSignature(user));
        if (typeof window !== 'undefined') {
            setTimeout(() => maybeShowNewFeatureAnnouncement({ isLoggedIn: true, force: true }), 250);
        }
    } else {
        sessionStorage.removeItem('mecanic_os_active_user');
        sessionStorage.removeItem('mecanic_os_active_sig');
        sessionStorage.removeItem('mecanic_os_session_key');
    }
    updateUserUI();
}





// Live Clock


// ----------------------------------------------------
// VIEW RENDERING FUNCTIONS
// ----------------------------------------------------

// 1. TALLER DASHBOARD VIEW
// 2. CLIENTES Y VEHICULOS VIEW






// Helper: Attach a claymorphism floating autocomplete dropdown to a text input (avoids broken Safari native <datalist>)
function _attachClayAutocomplete(inputEl, getItemsFn, onPickFn) {
    if (!inputEl) return;

    // Clean previous bindings if setupMarcasModelosSelect is called repeatedly on modal reopen
    if (typeof inputEl._clayAcDestroy === 'function') {
        inputEl._clayAcDestroy();
    }

    inputEl.removeAttribute('list');
    inputEl.setAttribute('autocomplete', 'off');

    let menu = null;
    let isOpen = false;
    let focusedIdx = -1;

    function positionMenu() {
        if (!menu || !isOpen) return;
        const rect = inputEl.getBoundingClientRect();
        const viewportH = window.innerHeight;
        const viewportW = window.innerWidth;
        const gap = 6;
        const margin = 12;

        const minW = Math.max(rect.width, 180);
        const maxW = Math.min(viewportW - margin * 2, Math.max(minW, 380));
        menu.style.minWidth = `${Math.min(minW, maxW)}px`;
        menu.style.maxWidth = `${maxW}px`;

        const spaceBelow = viewportH - rect.bottom - margin;
        const spaceAbove = rect.top - margin;
        const preferredMaxH = 240;

        let openUp = false;
        let maxH = preferredMaxH;
        if (spaceBelow < 150 && spaceAbove > spaceBelow) {
            openUp = true;
            maxH = Math.max(100, Math.min(preferredMaxH, spaceAbove - gap));
        } else {
            maxH = Math.max(100, Math.min(preferredMaxH, spaceBelow - gap));
        }

        menu.style.maxHeight = `${maxH}px`;
        menu.classList.toggle('is-above', openUp);

        const menuRect = menu.getBoundingClientRect();
        let left = rect.left;
        if (left + menuRect.width > viewportW - margin) {
            left = Math.max(margin, viewportW - margin - menuRect.width);
        }
        menu.style.left = `${left}px`;
        menu.style.top = openUp
            ? `${Math.max(margin, rect.top - gap - Math.min(menuRect.height, maxH))}px`
            : `${Math.min(viewportH - margin - 40, rect.bottom + gap)}px`;
    }

    function getBtns() {
        return menu ? Array.from(menu.querySelectorAll('.clay-select-option')) : [];
    }

    function setFocus(idx) {
        const btns = getBtns();
        if (!btns.length) return;
        const clamped = ((idx % btns.length) + btns.length) % btns.length;
        btns.forEach((b, i) => b.classList.toggle('is-focused', i === clamped));
        focusedIdx = clamped;
        btns[clamped].scrollIntoView({ block: 'nearest' });
    }

    function closeMenu() {
        if (!isOpen) return;
        isOpen = false;
        focusedIdx = -1;
        if (menu && menu.parentNode) menu.parentNode.removeChild(menu);
        menu = null;
        document.removeEventListener('pointerdown', onOutside, true);
        window.removeEventListener('scroll', onScroll, true);
        window.removeEventListener('resize', positionMenu);
    }

    function onOutside(e) {
        if (e.target !== inputEl && (!menu || !menu.contains(e.target))) {
            closeMenu();
        }
    }

    function onScroll(e) {
        if (menu && e.target && (e.target === menu || menu.contains(e.target))) return;
        positionMenu();
    }

    function renderItems(filterText) {
        const allItems = getItemsFn() || [];
        const q = (filterText || '').trim().toLowerCase();
        const filtered = q
            ? allItems.filter(name => name.toLowerCase().includes(q))
            : allItems;

        if (!filtered.length) {
            closeMenu();
            return;
        }

        if (!menu) {
            menu = document.createElement('div');
            menu.className = 'clay-select-menu';
            menu.setAttribute('role', 'listbox');
            document.body.appendChild(menu);
            isOpen = true;
            document.addEventListener('pointerdown', onOutside, true);
            window.addEventListener('scroll', onScroll, true);
            window.addEventListener('resize', positionMenu);
        }

        menu.innerHTML = '';
        focusedIdx = -1;
        const currentLower = (inputEl.value || '').trim().toLowerCase();
        const toShow = filtered.slice(0, 120);

        toShow.forEach(name => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'clay-select-option';
            btn.setAttribute('role', 'option');
            const isSelected = currentLower !== '' && name.toLowerCase() === currentLower;
            if (isSelected) {
                btn.classList.add('is-selected');
                btn.setAttribute('aria-selected', 'true');
            }

            const span = document.createElement('span');
            span.className = 'clay-select-option-label';
            span.textContent = name;
            btn.appendChild(span);

            if (isSelected) {
                const check = document.createElement('span');
                check.className = 'clay-select-option-check';
                check.setAttribute('aria-hidden', 'true');
                check.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
                btn.appendChild(check);
            }

            btn.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                inputEl.value = name;
                closeMenu();
                inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                inputEl.dispatchEvent(new Event('change', { bubbles: true }));
                if (typeof onPickFn === 'function') onPickFn(name);
            });
            menu.appendChild(btn);
        });

        positionMenu();
    }

    const onFocus = () => renderItems('');
    const onInput = () => renderItems(inputEl.value);
    const onKeyDown = (e) => {
        if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            renderItems(inputEl.value);
            if (isOpen) setFocus(0);
            return;
        }
        if (!isOpen) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setFocus(focusedIdx + 1);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setFocus(focusedIdx - 1);
        } else if (e.key === 'Enter' && focusedIdx >= 0) {
            e.preventDefault();
            const btns = getBtns();
            if (btns[focusedIdx]) {
                const picked = btns[focusedIdx].querySelector('.clay-select-option-label')?.textContent || '';
                inputEl.value = picked;
                closeMenu();
                inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                inputEl.dispatchEvent(new Event('change', { bubbles: true }));
                if (typeof onPickFn === 'function') onPickFn(picked);
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            closeMenu();
        }
    };

    inputEl.addEventListener('focus', onFocus);
    inputEl.addEventListener('click', onFocus);
    inputEl.addEventListener('input', onInput);
    inputEl.addEventListener('keydown', onKeyDown);

    inputEl._clayAcDestroy = () => {
        closeMenu();
        inputEl.removeEventListener('focus', onFocus);
        inputEl.removeEventListener('click', onFocus);
        inputEl.removeEventListener('input', onInput);
        inputEl.removeEventListener('keydown', onKeyDown);
        delete inputEl._clayAcDestroy;
    };
}

// Helper: Setup Brands & Models dependent selectors with quick add capability
function setupMarcasModelosSelect(marcaInputId, modeloInputId, initialMarca = '', initialModelo = '') {
    const db = typeof getDatabase === 'function' ? getDatabase() : window.db;
    const marcaEl = document.getElementById(marcaInputId);
    const modeloEl = document.getElementById(modeloInputId);
    if (!marcaEl || !modeloEl) return;

    const marcas = (db && db.marcas_vehiculos) ? db.marcas_vehiculos : [];
    const modelos = (db && db.modelos_vehiculos) ? db.modelos_vehiculos : [];

    // Remove legacy native datalists if present
    const oldMarcasList = document.getElementById(marcaInputId + '-list');
    if (oldMarcasList) oldMarcasList.remove();
    const oldModelosList = document.getElementById(modeloInputId + '-list');
    if (oldModelosList) oldModelosList.remove();

    function getMarcaNames() {
        return [...new Set(marcas.map(m => (m.nombre || '').trim()).filter(Boolean))];
    }

    function getFilteredModeloNames() {
        const selectedMarcaName = marcaEl.value.trim().toLowerCase();
        const foundMarca = marcas.find(m => (m.nombre || '').toLowerCase() === selectedMarcaName);

        let filteredModelos = [];
        if (foundMarca) {
            filteredModelos = modelos.filter(mod => mod.marca_id === foundMarca.id || mod.marca_nombre?.toLowerCase() === selectedMarcaName);
        } else if (selectedMarcaName) {
            filteredModelos = modelos.filter(mod => mod.marca_nombre?.toLowerCase() === selectedMarcaName);
        } else {
            filteredModelos = modelos;
        }

        return [...new Set(filteredModelos.map(mod => (mod.nombre || '').trim()).filter(Boolean))];
    }

    _attachClayAutocomplete(marcaEl, getMarcaNames);
    _attachClayAutocomplete(modeloEl, getFilteredModeloNames);

    if (initialMarca) {
        marcaEl.value = initialMarca;
    }
    if (initialModelo) {
        modeloEl.value = initialModelo;
    }
}

export {
    getDatabase,
    getActiveUser,
    setActiveUser,
    saveDatabase,
    setSecureDteConfig,
    getSecureDteConfig,
    initFirebase,
    initDatabase,
    initFirebaseAuthListener,
    bindFirebaseEvents,
    updateUserUI,
    updateSidebarBrand,
    startClock,
    getWorkshopConfig,
    buildConfigFromWorkshopData,
    setupMunicipiosSelect,
    setupOfficialCatalogsSelect,
    setupMarcasModelosSelect,
    getGirosOptionsHtml,
    getValidEconomicActivityCode,
    calculateElSalvadorPeriodPayroll,
    getBudgetGrandTotal,
    getClientPendingBalance,
    generateUUID,
    updateNotifications,
    html,
    safe,
    initSecureDteConfig,
    performUnifiedLogin,
    DEPARTAMENTOS_CODES,
    MUNICIPIOS_CODES
};

// Prevent tab/page close or hard reload during active DTE transmission or background cloud sync
window.addEventListener('beforeunload', (e) => {
    if (window.isDteTransmitting) {
        e.preventDefault();
        e.returnValue = 'Transmisión DTE en curso. Si sale o recarga la página, podría interrumpirse la facturación. ¿Desea salir?';
        return e.returnValue;
    }
    if (typeof dataService !== 'undefined' && dataService && dataService.isSaving) {
        e.preventDefault();
        e.returnValue = 'Hay cambios sincronizándose en la nube de Firestore. Si sale o recarga ahora, la sincronización podría interrumpirse. ¿Desea salir?';
        return e.returnValue;
    }
});



