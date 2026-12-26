/**
 * Mecanic OS - UI Manipulation Helper Module
 * Contains functions that interact with the browser DOM and view states.
 */

import { getDatabase, saveDatabase, getActiveUser, getWorkshopConfig } from '../app.js?v=103';

// Local list of dismissed notification IDs
let dismissedNotifications = [];

// SALVADOR_TERRITORY constant moved to ui.js locally
const SALVADOR_TERRITORY = {
    "Ahuachapán": ["Ahuachapán Norte", "Ahuachapán Centro", "Ahuachapán Sur"],
    "Cabañas": ["Cabañas Este", "Cabañas Oeste"],
    "Chalatenango": ["Chalatenango Norte", "Chalatenango Centro", "Chalatenango Sur"],
    "Cuscatlán": ["Cuscatlán Norte", "Cuscatlán Sur"],
    "La Libertad": ["La Libertad Norte", "La Libertad Centro", "La Libertad Oeste", "La Libertad Este", "La Libertad Costa", "La Libertad Sur"],
    "La Paz": ["La Paz Centro", "La Paz Oeste", "La Paz Este"],
    "La Unión": ["La Unión Norte", "La Unión Sur"],
    "Morazán": ["Morazán Norte", "Morazán Sur"],
    "San Miguel": ["San Miguel Norte", "San Miguel Centro", "San Miguel Oeste"],
    "San Salvador": ["San Salvador Norte", "San Salvador Oeste", "San Salvador Centro", "San Salvador Este", "San Salvador Sur"],
    "San Vicente": ["San Vicente Norte", "San Vicente Sur"],
    "Santa Ana": ["Santa Ana Norte", "Santa Ana Centro", "Santa Ana Este", "Santa Ana Oeste"],
    "Sonsonate": ["Sonsonate Norte", "Sonsonate Centro", "Sonsonate Este", "Sonsonate Oeste"],
    "Usulután": ["Usulután Norte", "Usulután Este", "Usulután Oeste"]
};

// Update User info in UI
export function updateUserUI() {
    const user = getActiveUser();
    const avatarEl = document.getElementById('current-user-avatar');
    const nameEl = document.getElementById('current-user-name');
    const roleEl = document.getElementById('current-user-role');
    
    if (user) {
        nameEl.textContent = user.Nombre_Completo || user.Nombre || "Usuario";
        const roleName = user.Nivel_Acceso || "Mecánico";
        roleEl.textContent = roleName;
        if (user.Foto_Perfil) {
            avatarEl.src = user.Foto_Perfil;
        } else {
            avatarEl.src = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=100";
        }

        // --- FILTER SIDEBAR MENU BASED ON ROLE PERMISSIONS ---
        const db = getDatabase();
        let allowedRoutes = [];
        let normalizedRole = roleName ? roleName.trim() : '';
        let foundPermissions = false;
        
        if (db && db.role_permissions) {
            const keys = Object.keys(db.role_permissions);
            const matchKey = keys.find(k => k.toLowerCase() === normalizedRole.toLowerCase() || 
                k.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") === normalizedRole.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
            if (matchKey) {
                allowedRoutes = db.role_permissions[matchKey];
                // Migración dinámica: si el rol tiene acceso a presupuestos, dale acceso a trabajos-taller por defecto
                if ((allowedRoutes.includes('presupuestos') || allowedRoutes.includes('kanban')) && !allowedRoutes.includes('trabajos-taller')) {
                    allowedRoutes.push('trabajos-taller');
                }
                // Si el rol tiene acceso a planillas/gastos o es administrador/tecnico, dale acceso a comisiones por defecto
                const searchRole = normalizedRole.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                if ((allowedRoutes.includes('planilla') || allowedRoutes.includes('gastos') || searchRole === "administrador" || searchRole === "tecnico") && !allowedRoutes.includes('comisiones')) {
                    allowedRoutes.push('comisiones');
                }
                if (searchRole === "administrador" && !allowedRoutes.includes('libros-iva')) {
                    allowedRoutes.push('libros-iva');
                }
                foundPermissions = true;
            }
        }
        
        if (!foundPermissions) {
            // Sensible fallbacks
            const searchRole = normalizedRole.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            if (searchRole === "administrador") {
                allowedRoutes = [
                    "taller-dashboard", "citas", "clientes-vehiculos", "ingresos", "revision-21", "presupuestos", "trabajos-taller", "kanban",
                    "facturador", "venta-rapida", "caja", "cuentas-cobrar", "inventario", "gastos", "planilla",
                    "comisiones", "dashboard-bi", "libros-iva", "configuracion"
                ];
            } else if (searchRole === "recepcionista") {
                allowedRoutes = [
                    "taller-dashboard", "citas", "clientes-vehiculos", "ingresos", "revision-21", "presupuestos", "trabajos-taller", "kanban",
                    "facturador", "venta-rapida", "caja", "cuentas-cobrar", "comisiones"
                ];
            } else {
                // Default to Técnico permissions (now including presupuestos and trabajos-taller)
                allowedRoutes = ["taller-dashboard", "clientes-vehiculos", "ingresos", "revision-21", "presupuestos", "trabajos-taller", "kanban", "comisiones"];
            }
        }

        // Update display of each menu-item
        document.querySelectorAll('.menu-item').forEach(item => {
            const route = item.getAttribute('data-route');
            if (route) {
                if (allowedRoutes.includes(route)) {
                    item.style.display = '';
                } else {
                    item.style.display = 'none';
                }
            }
        });

        // Hide/show menu sections based on whether they contain any visible items
        let lastSectionEl = null;
        let sectionHasVisibleItem = false;
        
        const sidebarMenu = document.querySelector('.sidebar-menu');
        if (sidebarMenu) {
            Array.from(sidebarMenu.children).forEach(child => {
                if (child.classList.contains('menu-section')) {
                    if (lastSectionEl) {
                        lastSectionEl.style.display = sectionHasVisibleItem ? '' : 'none';
                    }
                    lastSectionEl = child;
                    sectionHasVisibleItem = false;
                } else if (child.classList.contains('menu-item')) {
                    if (child.style.display !== 'none') {
                        sectionHasVisibleItem = true;
                    }
                }
            });
            if (lastSectionEl) {
                lastSectionEl.style.display = sectionHasVisibleItem ? '' : 'none';
            }
        }
    }
}

// Update Sidebar brand name
export function updateSidebarBrand() {
    const brandEl = (document && typeof document.querySelector === 'function') ? document.querySelector('.brand-tag') : null;
    if (brandEl) {
        brandEl.textContent = 'Una Marca de Grupo Kode';
    }
}

// Live Clock
export function startClock() {
    const clockEl = document.getElementById('live-clock');
    if (!clockEl) return;
    function updateClock() {
        const now = new Date();
        const options = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true };
        clockEl.textContent = now.toLocaleDateString('es-SV', options);
    }
    updateClock();
    setInterval(updateClock, 1000);
}

// Update notifications list
export function updateNotifications() {
    const db = getDatabase();
    if (!db) return;

    const notifications = [];

    // 1. Check for low stock products (quantity <= 3)
    if (db.productos) {
        db.productos.forEach(p => {
            const stock = p.Minimos || 0;
            if (stock <= 3) {
                const id = `stock-${p['ID_ Producto']}-${stock}`;
                if (!dismissedNotifications.includes(id)) {
                    notifications.push({
                        id: id,
                        type: 'warning',
                        icon: '<i class="fa-solid fa-triangle-exclamation" style="color: var(--warning);"></i>',
                        title: 'Stock Bajo',
                        desc: `El repuesto "${p.Descripcion}" tiene stock bajo (${stock} unidades).`,
                        time: 'Inventario'
                    });
                }
            }
        });
    }

    // 2. Check for pending budgets (Estado === 1 / "Creado")
    if (db.presupuestos) {
        db.presupuestos.forEach(p => {
            if (p.Estado == 1 || p.Estado == '1') {
                const id = `budget-pending-${p['ID Presupuesto']}`;
                if (!dismissedNotifications.includes(id)) {
                    notifications.push({
                        id: id,
                        type: 'info',
                        icon: '<i class="fa-solid fa-file-signature" style="color: var(--primary);"></i>',
                        title: 'Presupuesto Creado',
                        desc: `Presupuesto ${p['ID Presupuesto']} de ${p.Nombre} está pendiente de aprobación.`,
                        time: 'Operaciones'
                    });
                }
            }
        });
    }

    // Update UI elements
    const badge = document.getElementById('alert-badge');
    const dropdownBody = document.getElementById('notifications-dropdown-body');

    if (badge) {
        badge.textContent = notifications.length;
        if (notifications.length > 0) {
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }

    if (dropdownBody) {
        if (notifications.length === 0) {
            dropdownBody.innerHTML = `
                <div style="padding: 2rem; text-align: center; color: var(--text-secondary); font-size: 0.85rem;">
                    <i class="fa-regular fa-bell-slash" style="font-size: 1.5rem; margin-bottom: 0.5rem; display: block; color: var(--text-muted);"></i>
                    No tienes notificaciones pendientes
                </div>
            `;
        } else {
            dropdownBody.innerHTML = notifications.map(n => `
                <div class="notification-item" data-id="${n.id}" style="cursor: pointer;">
                    <div class="notification-item-icon">${n.icon}</div>
                    <div class="notification-item-info">
                        <span class="notification-item-title">${n.title}</span>
                        <span class="notification-item-desc">${n.desc}</span>
                        <span class="notification-item-time">${n.time}</span>
                    </div>
                </div>
            `).join('');
            
            // Add click event to dismiss individual notifications
            dropdownBody.querySelectorAll('.notification-item').forEach(item => {
                item.addEventListener('click', () => {
                    const id = item.getAttribute('data-id');
                    dismissedNotifications.push(id);
                    updateNotifications();
                });
            });
        }
    }
}

// Update cloud connection status UI
export function updateCloudStatusUI(active, state = "") {
    const dot = document.getElementById('cloud-sync-dot');
    const label = document.getElementById('cloud-sync-label');
    
    if (!dot || !label) return;
    
    const loggedOutView = document.getElementById('fb-logged-out-view');
    const loggedInView = document.getElementById('fb-logged-in-view');
    const userEmailSpan = document.getElementById('fb-user-email');
    const currentFirebaseUser = window.currentFirebaseUser;
    
    if (active && state === "active") {
        if (currentFirebaseUser && !currentFirebaseUser.isAnonymous) {
            // Dueño autenticado
            dot.style.backgroundColor = "#2ecc71"; // Green
            label.innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i> BD Online`;
            if (loggedOutView) loggedOutView.style.display = "none";
            if (loggedInView) loggedInView.style.display = "block";
            if (userEmailSpan) userEmailSpan.textContent = currentFirebaseUser.email;
        } else {
            // Empleado anónimo (sync en background) pero tratamos la UI como desconectada para login
            dot.style.backgroundColor = "#7f8c8d"; // Grey
            label.innerHTML = `<i class="fa-solid fa-cloud"></i> BD Local (Sin nube)`;
            if (loggedOutView) loggedOutView.style.display = "block";
            if (loggedInView) loggedInView.style.display = "none";
        }
    } else if (state === "syncing") {
        dot.style.backgroundColor = "#f1c40f"; // Yellow
        label.innerHTML = `<i class="fa-solid fa-sync fa-spin"></i> Sincronizando BD...`;
    } else if (state === "offline" || state === "logged-out") {
        dot.style.backgroundColor = "#7f8c8d"; // Grey
        label.innerHTML = `<i class="fa-solid fa-cloud"></i> BD Local (Sin nube)`;
        if (loggedOutView) loggedOutView.style.display = "block";
        if (loggedInView) loggedInView.style.display = "none";
    } else {
        dot.style.backgroundColor = "#e74c3c"; // Red
        label.innerHTML = `<i class="fa-solid fa-cloud"></i> Error de BD`;
    }
}

// Setup department and municipality dropdown link
export function setupMunicipiosSelect(deptSelectId, muniSelectId, selectedMuniValue = '') {
    const deptSelect = document.getElementById(deptSelectId);
    const muniSelect = document.getElementById(muniSelectId);
    if (!deptSelect || !muniSelect) return;

    function populate() {
        const dept = deptSelect.value;
        const munis = SALVADOR_TERRITORY[dept] || [];
        muniSelect.innerHTML = munis.map(m => `<option value="${m}">${m}</option>`).join('');
        
        if (selectedMuniValue && munis.includes(selectedMuniValue)) {
            muniSelect.value = selectedMuniValue;
        } else if (munis.length > 0) {
            muniSelect.value = munis[0];
        }
    }

    deptSelect.addEventListener('change', () => {
        const dept = deptSelect.value;
        const munis = SALVADOR_TERRITORY[dept] || [];
        muniSelect.innerHTML = munis.map(m => `<option value="${m}">${m}</option>`).join('');
        if (munis.length > 0) {
            muniSelect.value = munis[0];
        }
    });

    populate();
}

// Setup official DTE departments and municipalities catalogs
export function setupOfficialCatalogsSelect(deptSelectId, muniSelectId, selectedDeptValue = '', selectedMuniValue = '') {
    const deptSelect = document.getElementById(deptSelectId);
    const muniSelect = document.getElementById(muniSelectId);
    if (!deptSelect || !muniSelect || typeof DEPARTAMENTOS_CATALOG === 'undefined' || typeof MUNICIPIOS_CATALOG === 'undefined') return;

    // Populate departments
    deptSelect.innerHTML = '<option value="">-- Seleccione Departamento --</option>' + 
        DEPARTAMENTOS_CATALOG.map(d => `<option value="${d.id}">${d.nombre.toUpperCase()}</option>`).join('');

    function updateMunicipios(deptId, preselectedValue = '') {
        if (!deptId) {
            muniSelect.innerHTML = '<option value="">-- Seleccione Municipio --</option>';
            muniSelect.disabled = true;
            return;
        }
        
        const filtered = MUNICIPIOS_CATALOG.filter(m => m.departamentoId === deptId);
        muniSelect.innerHTML = '<option value="">-- Seleccione Municipio --</option>' +
            filtered.map(m => `<option value="${m.id}">${m.nombre}</option>`).join('');
        muniSelect.disabled = false;
        
        if (preselectedValue) {
            muniSelect.value = preselectedValue;
        }
    }

    deptSelect.addEventListener('change', (e) => {
        updateMunicipios(e.target.value);
    });

    if (selectedDeptValue) {
        deptSelect.value = selectedDeptValue;
        updateMunicipios(selectedDeptValue, selectedMuniValue);
    } else {
        updateMunicipios('');
    }
}

// Return Giros Options HTML select
export function getGirosOptionsHtml(selectedValue = '') {
    const list = [
        { code: "45201", desc: "Mantenimiento y reparación mecánica de vehículos" },
        { code: "45202", desc: "Mantenimiento y reparación eléctrica de vehículos" },
        { code: "45203", desc: "Mantenimiento y reparación de motocicletas" },
        { code: "45204", desc: "Lavado y pulido de vehículos (carwash)" },
        { code: "45205", desc: "Alineación y balanceo de vehículos automotores" },
        { code: "45206", desc: "Reparación de carrocería y pintura (enderezado)" },
        { code: "45300", desc: "Comercio de repuestos y accesorios de vehículos" },
        { code: "45101", desc: "Comercio de vehículos automotores nuevos y usados" },
        { code: "62020", desc: "Consultoría y gestión de servicios informáticos" },
        { code: "99999", desc: "Otras actividades de servicios automotrices/comercio" }
    ];
    
    // Normalize selected value for comparison
    const normSelected = String(selectedValue || '').trim().toLowerCase();
    
    return list.map(item => {
        const isSelected = normSelected === item.code.toLowerCase() || normSelected === item.desc.toLowerCase();
        return `<option value="${item.code}" data-desc="${item.desc}" ${isSelected ? 'selected' : ''}>${item.code} - ${item.desc}</option>`;
    }).join('');
}

// Validate economic activity code
export function getValidEconomicActivityCode(val) {
    if (!val) return '45201'; // Default: Mantenimiento y reparación mecánica de vehículos
    const clean = String(val).trim();
    if (/^\d{5}$/.test(clean)) {
        return clean;
    }
    const list = [
        { code: "45201", desc: "Mantenimiento y reparación mecánica de vehículos" },
        { code: "45202", desc: "Mantenimiento y reparación eléctrica de vehículos" },
        { code: "45203", desc: "Mantenimiento y reparación de motocicletas" },
        { code: "45204", desc: "Lavado y pulido de vehículos (carwash)" },
        { code: "45205", desc: "Alineación y balanceo de vehículos automotores" },
        { code: "45206", desc: "Reparación de carrocería y pintura (enderezado)" },
        { code: "45300", desc: "Comercio de repuestos y accesorios de vehículos" },
        { code: "45101", desc: "Comercio de vehículos automotores nuevos y usados" },
        { code: "62020", desc: "Consultoría y gestión de servicios informáticos" }
    ];
    const matched = list.find(item => item.desc.toLowerCase() === clean.toLowerCase() || clean.toLowerCase().includes(item.desc.toLowerCase()));
    if (matched) {
        return matched.code;
    }
    return '45201';
}

// Announcement modal: Agenda y Citas Online (15-day free trial)
const FEATURE_ANNOUNCE_PREFIX = 'mecanic_os_announce_citas_online_v1';
const FEATURE_ANNOUNCE_END_MS = new Date('2027-01-10T23:59:59-06:00').getTime();
const FEATURE_ANNOUNCE_HOURS = [9, 13, 15]; // 9:00 AM, 1:00 PM (13:00), 3:00 PM (15:00)
let _featureAnnounceSchedulerStarted = false;

function _isPublicNonWorkshopHash() {
    if (typeof window === 'undefined') return false;
    const raw = (window.location.hash || '').slice(1).split('?')[0];
    return ['landing', 'registro', 'terminos', 'terminos-condiciones', 'seguimiento', 'cita', 'suspended', 'pago-suscripcion', 'pago-suscripcion-wompi-callback'].includes(raw);
}

function _getCurrentAnnounceSlotKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const h = now.getHours();
    let slot = 'pre9';
    for (let i = FEATURE_ANNOUNCE_HOURS.length - 1; i >= 0; i--) {
        if (h >= FEATURE_ANNOUNCE_HOURS[i]) {
            slot = `h${FEATURE_ANNOUNCE_HOURS[i]}`;
            break;
        }
    }
    return `${FEATURE_ANNOUNCE_PREFIX}_${y}-${m}-${d}_${slot}`;
}

export function startFeatureAnnouncementScheduler() {
    if (typeof window === 'undefined' || _featureAnnounceSchedulerStarted) return;
    _featureAnnounceSchedulerStarted = true;
    setInterval(() => {
        if (Date.now() > FEATURE_ANNOUNCE_END_MS) return;
        if (_isPublicNonWorkshopHash()) return;
        const activeUser = typeof getActiveUser === 'function' ? getActiveUser() : null;
        maybeShowNewFeatureAnnouncement({ isLoggedIn: !!activeUser });
    }, 30000);
}

export function maybeShowNewFeatureAnnouncement(options = {}) {
    if (typeof document === 'undefined' || typeof localStorage === 'undefined') return;
    if (Date.now() > FEATURE_ANNOUNCE_END_MS) return;
    if (_isPublicNonWorkshopHash()) return;
    if (document.getElementById('feature-announce-portal-modal')) return;

    const isLoggedIn = !!options.isLoggedIn;
    const force = !!options.force;
    const slotKey = _getCurrentAnnounceSlotKey();

    if (!force) {
        if (localStorage.getItem(slotKey) === '1') return;
        if (!isLoggedIn) {
            try {
                if (sessionStorage.getItem(slotKey) === '1') return;
            } catch (_) {}
        }
    }

    const modal = document.createElement('div');
    modal.id = 'feature-announce-portal-modal';
    modal.className = 'modal active';
    modal.style.cssText = 'display:flex; z-index: 100000; padding: 1rem;';
    modal.innerHTML = `
        <div class="modal-content glass-card" style="max-width: 560px; width: 100%; padding: 1.5rem 1.45rem; border-radius: 26px; max-height: 92dvh; overflow-y: auto;">
            <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:0.75rem; margin-bottom:0.85rem;">
                <div style="display:flex; align-items:center; gap:0.75rem;">
                    <img src="assets/mecanic-os-icon.png" alt="Mecanic OS" style="width:46px; height:46px; border-radius:14px; object-fit:cover; box-shadow:0 8px 16px -6px rgba(40,85,214,0.4); flex-shrink:0;">
                    <div>
                        <span style="display:inline-block; padding:0.18rem 0.6rem; border-radius:999px; background:#e3ebff; color:#2855d6; font-size:0.68rem; font-weight:800; letter-spacing:0.05em; text-transform:uppercase;">Nueva Función · 15 Días Gratis</span>
                        <h2 style="margin:0.25rem 0 0; font-size:1.22rem; line-height:1.2; color:#182132;">Agenda y Citas Online para tu Taller</h2>
                    </div>
                </div>
                <button type="button" id="close-feature-announce-x" class="close-modal-btn" aria-label="Cerrar">&times;</button>
            </div>

            <p style="margin:0 0 0.95rem; font-size:0.9rem; color:#4b5563; line-height:1.45;">
                Ahora tus clientes pueden <strong>agendar su cita solos desde el celular</strong> las 24 horas y tú gestionas todo el calendario del taller en tiempo real, sin llamadas ni citas duplicadas.
            </p>

            <div style="display:grid; gap:0.55rem; margin-bottom:1rem;">
                <div style="display:flex; gap:0.65rem; align-items:flex-start; padding:0.7rem 0.85rem; border-radius:16px; background:#eef1f7;">
                    <i class="fa-solid fa-calendar-check" style="color:#2855d6; font-size:1.1rem; margin-top:0.1rem;"></i>
                    <div style="font-size:0.84rem; color:#1f2a3d; line-height:1.35;">
                        <strong>Link público de reservas 24/7:</strong> compártelo en tu bio de Instagram, Facebook o WhatsApp para que el cliente elija día, hora y servicio según tu disponibilidad real.
                    </div>
                </div>
                <div style="display:flex; gap:0.65rem; align-items:flex-start; padding:0.7rem 0.85rem; border-radius:16px; background:#eef1f7;">
                    <i class="fa-solid fa-sliders" style="color:#0f7a53; font-size:1.05rem; margin-top:0.1rem;"></i>
                    <div style="font-size:0.84rem; color:#1f2a3d; line-height:1.35;">
                        <strong>Horarios y cupos a tu medida:</strong> define días laborales, horario de atención, cuántos vehículos aceptas por hora y tu lista de servicios.
                    </div>
                </div>
                <div style="display:flex; gap:0.65rem; align-items:flex-start; padding:0.7rem 0.85rem; border-radius:16px; background:#eef1f7;">
                    <i class="fa-brands fa-whatsapp" style="color:#16a34a; font-size:1.15rem; margin-top:0.1rem;"></i>
                    <div style="font-size:0.84rem; color:#1f2a3d; line-height:1.35;">
                        <strong>Confirmación por WhatsApp e ingreso en 1 clic:</strong> confirma o recuerda citas por WhatsApp y recibe el vehículo en taller creando automáticamente cliente y auto.
                    </div>
                </div>
            </div>

            <div style="padding:0.8rem 0.95rem; border-radius:16px; background:#ffffff; border:1.5px solid rgba(40,85,214,0.16); margin-bottom:1rem;">
                <div style="font-size:0.75rem; font-weight:800; text-transform:uppercase; letter-spacing:0.05em; color:#2855d6; margin-bottom:0.45rem;">¿Cómo usarlo?</div>
                <ol style="margin:0; padding-left:1.15rem; font-size:0.84rem; color:#334155; display:grid; gap:0.3rem; line-height:1.35;">
                    <li>Entra a <strong>Agenda / Citas</strong> en el menú lateral (si no lo ves, actívalo en <strong>Ajustes → Permisos por Rol</strong>).</li>
                    <li>Haz clic en <strong>Horarios</strong> para definir tus días y cupos por hora, y copia tu <strong>Link de Reservas</strong>.</li>
                    <li>Cuando llegue una reserva, confírmala por WhatsApp y usa <strong>Recibir en Taller</strong> al llegar el cliente.</li>
                </ol>
            </div>

            <div style="padding:0.7rem 0.9rem; border-radius:14px; background:#e6f7ef; color:#0f7a53; font-size:0.84rem; font-weight:700; text-align:center; margin-bottom:1rem;">
                <i class="fa-solid fa-gift"></i> ¡Pruébalo totalmente gratis durante 15 días en tu taller!
            </div>

            <div style="display:flex; gap:0.6rem; justify-content:flex-end; flex-wrap:wrap;">
                <button type="button" id="btn-feature-announce-later" class="btn btn-secondary">Entendido</button>
                ${isLoggedIn ? '<button type="button" id="btn-feature-announce-try" class="btn btn-primary"><i class="fa-solid fa-calendar-check"></i> Ir a Agenda / Citas y probarlo</button>' : ''}
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    const dismiss = (goToTarget) => {
        try {
            if (isLoggedIn) {
                localStorage.setItem(slotKey, '1');
            } else {
                sessionStorage.setItem(slotKey, '1');
            }
        } catch (_) {}
        modal.remove();
        if (goToTarget) {
            window.location.hash = 'citas';
        }
    };

    modal.querySelector('#close-feature-announce-x').addEventListener('click', () => dismiss(false));
    modal.querySelector('#btn-feature-announce-later').addEventListener('click', () => dismiss(false));
    const tryBtn = modal.querySelector('#btn-feature-announce-try');
    if (tryBtn) tryBtn.addEventListener('click', () => dismiss(true));
    modal.addEventListener('click', (e) => { if (e.target === modal) dismiss(false); });
}

// Live badge on sidebar "Agenda / Citas" for pending online bookings
let _citasBadgeUnsub = null;
let _citasBadgeUid = null;
let _citasBadgePrevCount = null;

function _renderCitasSidebarBadge(count) {
    if (typeof document === 'undefined') return;
    const menuItem = document.querySelector('.menu-item[data-route="citas"]');
    if (!menuItem) return;
    let badge = menuItem.querySelector('#citas-sidebar-badge');
    if (!count || count <= 0) {
        if (badge) badge.remove();
        return;
    }
    if (!badge) {
        badge = document.createElement('span');
        badge.id = 'citas-sidebar-badge';
        badge.style.cssText = 'margin-left:auto; min-width:20px; height:20px; padding:0 6px; border-radius:999px; background:#ef4444; color:#ffffff; font-size:0.7rem; font-weight:800; display:inline-flex; align-items:center; justify-content:center; box-shadow:0 4px 10px -2px rgba(239,68,68,0.55);';
        menuItem.appendChild(badge);
    }
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.title = `${count} ${count === 1 ? 'cita pendiente' : 'citas pendientes'} por confirmar`;
}

export function startCitasBadgeListener() {
    if (typeof window === 'undefined' || typeof dbFirestore === 'undefined' || !dbFirestore) return;
    const uid = (typeof dataService !== 'undefined' && dataService.activeUserUid)
        || (typeof currentFirebaseUser !== 'undefined' && currentFirebaseUser && currentFirebaseUser.uid)
        || localStorage.getItem('mecanic_os_workshop_uid')
        || '';
    if (!uid) return;
    if (_citasBadgeUid === uid && _citasBadgeUnsub) return;

    if (typeof _citasBadgeUnsub === 'function') {
        try { _citasBadgeUnsub(); } catch (_) {}
        _citasBadgeUnsub = null;
    }
    _citasBadgeUid = uid;
    _citasBadgePrevCount = null;

    _citasBadgeUnsub = dbFirestore.collection('public_bookings')
        .where('workshopId', '==', uid)
        .where('estado', '==', 'solicitada')
        .onSnapshot((snap) => {
            const count = snap.size || 0;
            _renderCitasSidebarBadge(count);
            if (_citasBadgePrevCount !== null && count > _citasBadgePrevCount) {
                const currentHash = (window.location.hash || '').slice(1).split('?')[0];
                if (currentHash !== 'citas') {
                    showToast(`Tienes ${count} ${count === 1 ? 'cita nueva' : 'citas nuevas'} por confirmar en Agenda / Citas`, 'info');
                }
            }
            _citasBadgePrevCount = count;
        }, () => {});
}
