/**
 * Mecanic OS - Módulo Agenda / Citas y Reserva Online por Taller
 */

import {
    getDatabase,
    saveDatabase,
    getWorkshopConfig
} from '../../app.js?v=103';
import {
    showToast,
    escapeHtml
} from '../utils.js?v=95';
import {
    DEFAULT_BOOKING_CONFIG,
    DEFAULT_BOOKING_SERVICES,
    DEFAULT_VEHICLE_CATALOG
} from './cita_publica.js?v=5';

let _citasUnsub = null;

function getWorkshopUid() {
    return (typeof dataService !== 'undefined' && dataService.activeUserUid)
        || (typeof currentFirebaseUser !== 'undefined' && currentFirebaseUser && currentFirebaseUser.uid)
        || localStorage.getItem('mecanic_os_workshop_uid')
        || '';
}

function getBookingPublicUrl(uid) {
    const { origin, pathname } = window.location;
    const base = (origin && origin !== 'null' && !origin.startsWith('file:'))
        ? `${origin}${pathname}`
        : 'https://mecanicos.forbiddensoluciones.com/';
    return `${base}#cita?w=${encodeURIComponent(uid)}`;
}

function formatYMD(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function formatHourPretty(hhmm) {
    const h = parseInt(String(hhmm || '08:00').split(':')[0], 10);
    if (isNaN(h)) return hhmm || '';
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:00 ${suffix}`;
}

function buildWaLink(phone, text) {
    const digits = String(phone || '').replace(/\D/g, '');
    const full = digits.length === 8 ? `503${digits}` : digits;
    const base = full ? `https://wa.me/${full}` : 'https://wa.me/';
    return `${base}?text=${encodeURIComponent(text)}`;
}

function computeOccupiedSlots(bookings) {
    const map = {};
    (bookings || []).forEach(b => {
        if (!b || b.estado === 'cancelada' || b.estado === 'no_asistio') return;
        if (!b.fecha || !b.hora) return;
        const key = `${b.fecha}_${b.hora}`;
        map[key] = (map[key] || 0) + 1;
    });
    return map;
}

function buildPublicVehicleCatalog(db) {
    const catalog = {};
    const add = (brand, model) => {
        const b = String(brand || '').trim().toUpperCase();
        if (!b) return;
        if (!catalog[b]) catalog[b] = new Set();
        const m = String(model || '').trim().toUpperCase();
        if (m) catalog[b].add(m);
    };

    const marcas = Array.isArray(db?.marcas_vehiculos) ? db.marcas_vehiculos : [];
    const modelos = Array.isArray(db?.modelos_vehiculos) ? db.modelos_vehiculos : [];
    const brandById = {};
    marcas.forEach(m => {
        const id = m.ID_Marca || m.id;
        const name = m.Nombre || m.Marca || m.nombre || '';
        if (id && name) brandById[id] = name;
        if (name) add(name, '');
    });
    modelos.forEach(mod => {
        const brandName = mod.Marca || brandById[mod.ID_Marca] || '';
        const modelName = mod.Nombre || mod.Modelo || mod.nombre || '';
        if (brandName) add(brandName, modelName);
    });

    if (Object.keys(catalog).length === 0) return DEFAULT_VEHICLE_CATALOG;

    const out = {};
    Object.keys(catalog).sort((a, b) => a.localeCompare(b)).forEach(b => {
        out[b] = Array.from(catalog[b]).sort((a, c) => a.localeCompare(c));
    });
    return out;
}

async function publishBookingConfig(db, bookings, customCfg) {
    const uid = getWorkshopUid();
    if (!uid || typeof dbFirestore === 'undefined' || !dbFirestore) {
        throw new Error('Firebase no conectado o sesión de taller no disponible.');
    }
    const ws = getWorkshopConfig(db) || {};
    const wsData = db.saas_state?.workshopData || {};
    const stored = db.config_taller?.booking_config || {};
    const merged = { ...DEFAULT_BOOKING_CONFIG, ...stored, ...(customCfg || {}) };

    const logoSafe = (ws.logo && String(ws.logo).length < 220000) ? ws.logo : '';
    const docData = {
        workshopId: uid,
        workshopName: ws.nombre || wsData.nombre || 'Taller Mecánico',
        workshopAddress: ws.direccion || wsData.direccion || '',
        workshopPhone: ws.telefono || wsData.telefono || '',
        workshopLogo: logoSafe,
        enabled: merged.enabled !== false,
        openHour: Number(merged.openHour || 8),
        closeHour: Number(merged.closeHour || 17),
        lunchHour: (merged.lunchHour === null || merged.lunchHour === '' || merged.lunchHour === undefined) ? null : Number(merged.lunchHour),
        capacityPerSlot: Math.max(1, Number(merged.capacityPerSlot || 2)),
        workingDays: Array.isArray(merged.workingDays) && merged.workingDays.length ? merged.workingDays : DEFAULT_BOOKING_CONFIG.workingDays,
        blockedDates: Array.isArray(merged.blockedDates) ? merged.blockedDates : [],
        services: Array.isArray(merged.services) && merged.services.length ? merged.services : DEFAULT_BOOKING_SERVICES,
        vehicleCatalog: buildPublicVehicleCatalog(db),
        occupiedSlots: computeOccupiedSlots(bookings),
        updatedAt: new Date().toISOString()
    };

    await dbFirestore.collection('public_booking_config').doc(uid).set(docData, { merge: true });
    return docData;
}

export function renderCitas(container) {
    const db = getDatabase();
    const uid = getWorkshopUid();
    const ws = getWorkshopConfig(db) || {};
    const wsName = ws.nombre || db.saas_state?.workshopData?.nombre || 'Nuestro Taller';

    if (typeof _citasUnsub === 'function') {
        _citasUnsub();
        _citasUnsub = null;
    }

    let allBookings = [];
    let viewMode = 'calendario'; // 'calendario' | 'lista'
    let rangeFilter = 'semana'; // 'hoy' | 'manana' | 'semana' | 'todas'
    let statusFilter = 'todas';
    let searchFilter = '';
    const _initNow = new Date();
    let calYear = _initNow.getFullYear();
    let calMonth = _initNow.getMonth();
    let selectedDateStr = formatYMD(_initNow);

    if (!document.getElementById('citas-calendar-styles')) {
        const st = document.createElement('style');
        st.id = 'citas-calendar-styles';
        st.textContent = `
            .citas-cal-layout {
                display: grid;
                grid-template-columns: minmax(0, 1.55fr) minmax(300px, 1fr);
                gap: 1.15rem;
                align-items: start;
            }
            @media (max-width: 980px) {
                .citas-cal-layout { grid-template-columns: 1fr; }
            }
            .citas-cal-grid {
                display: grid;
                grid-template-columns: repeat(7, minmax(0, 1fr));
                gap: 0.45rem;
            }
            .citas-cal-dow {
                text-align: center;
                font-size: 0.7rem;
                font-weight: 800;
                letter-spacing: 0.05em;
                color: #6b778d;
                padding: 0.35rem 0;
                text-transform: uppercase;
            }
            .citas-cal-cell {
                min-height: 86px;
                padding: 0.45rem 0.42rem;
                border-radius: 16px;
                background: #f5f7fb;
                border: 1.5px solid rgba(176, 184, 200, 0.25);
                box-shadow: inset 1px 1px 2px rgba(255,255,255,0.9), 2px 3px 6px rgba(176,184,200,0.22);
                cursor: pointer;
                display: flex;
                flex-direction: column;
                gap: 0.25rem;
                transition: transform 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease, background 0.14s ease;
                text-align: left;
                width: 100%;
                min-width: 0;
            }
            .citas-cal-cell:hover {
                transform: translateY(-2px);
                background: #ffffff;
                box-shadow: 0 8px 16px -6px rgba(40,85,214,0.2);
            }
            .citas-cal-cell.is-outside {
                opacity: 0.42;
                background: #eef1f7;
                box-shadow: none;
            }
            .citas-cal-cell.is-offday:not(.is-outside) {
                background: #eef1f6;
                border-style: dashed;
            }
            .citas-cal-cell.is-selected {
                background: #ffffff;
                border: 2px solid #2855d6;
                box-shadow: 0 10px 22px -8px rgba(40,85,214,0.35), inset 1px 1px 3px rgba(255,255,255,0.95);
            }
            .citas-cal-daynum {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 24px;
                height: 24px;
                border-radius: 999px;
                font-size: 0.78rem;
                font-weight: 800;
                color: #1c2434;
            }
            .citas-cal-cell.is-today .citas-cal-daynum {
                background: linear-gradient(135deg, #2855d6, #3b6ef0);
                color: #ffffff;
                box-shadow: 0 4px 10px -2px rgba(40,85,214,0.55);
            }
            .citas-cal-pill {
                font-size: 0.67rem;
                font-weight: 700;
                padding: 0.14rem 0.36rem;
                border-radius: 8px;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                line-height: 1.25;
            }
            .citas-cal-pill.st-solicitada { background: #fef3c7; color: #b45309; }
            .citas-cal-pill.st-confirmada { background: #dcfce7; color: #15803d; }
            .citas-cal-pill.st-en_taller { background: #dbeafe; color: #1d4ed8; }
            .citas-cal-pill.st-cancelada { background: #fee2e2; color: #b91c1c; text-decoration: line-through; }
            .citas-cal-pill.st-no_asistio { background: #ede9fe; color: #6d28d9; text-decoration: line-through; }
            .citas-day-panel {
                padding: 1.05rem;
                border-radius: 22px;
                background: #f5f7fb;
                border: 1.5px solid rgba(176, 184, 200, 0.25);
                box-shadow: inset 1px 1px 3px rgba(255,255,255,0.9), 4px 6px 14px rgba(176,184,200,0.28);
            }
            @media (max-width: 600px) {
                .citas-cal-cell { min-height: 62px; padding: 0.3rem 0.25rem; border-radius: 12px; }
                .citas-cal-pill { display: none; }
            }
        `;
        document.head.appendChild(st);
    }

    container.innerHTML = `
        <div class="glass-card" style="margin-bottom: 1.25rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.85rem; flex-wrap:wrap;">
                <div>
                    <h2 style="margin:0; font-size:1.25rem;"><i class="fa-regular fa-calendar-check" style="color:#2855d6;"></i> Agenda y Reservas Online</h2>
                    <p style="margin:0.2rem 0 0; font-size:0.84rem; color:var(--text-secondary);">Gestiona citas del taller y recibe reservas desde tu link público en Instagram o WhatsApp.</p>
                </div>
                <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
                    <button type="button" id="btn-citas-config" class="btn btn-secondary"><i class="fa-solid fa-sliders"></i> Horarios</button>
                    <button type="button" id="btn-citas-public-link" class="btn btn-secondary" style="color:#0f7a53;"><i class="fa-solid fa-link"></i> Link de Reservas</button>
                    <button type="button" id="btn-citas-new" class="btn btn-primary"><i class="fa-solid fa-plus"></i> Nueva Cita</button>
                </div>
            </div>

            <div id="citas-kpi-strip" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:0.75rem; margin-top:1.1rem;"></div>
        </div>

        <div class="glass-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; flex-wrap:wrap; margin-bottom:1rem;">
                <div style="display:flex; align-items:center; gap:0.65rem; flex-wrap:wrap;">
                    <div id="citas-view-tabs" style="display:inline-flex; gap:0.3rem; padding:0.25rem; border-radius:16px; background:#eef1f7; box-shadow:inset 2px 2px 5px rgba(176,184,200,0.45), inset -2px -2px 5px rgba(255,255,255,0.85);">
                        <button type="button" class="btn btn-primary" data-view="calendario" style="padding:0.38rem 0.85rem; font-size:0.82rem;"><i class="fa-regular fa-calendar-days"></i> Calendario</button>
                        <button type="button" class="btn btn-secondary" data-view="lista" style="padding:0.38rem 0.85rem; font-size:0.82rem; box-shadow:none; background:transparent;"><i class="fa-solid fa-list"></i> Lista</button>
                    </div>
                    <div style="display:none; gap:0.4rem; flex-wrap:wrap;" id="citas-range-tabs">
                        <button type="button" class="btn btn-secondary" data-range="hoy">Hoy</button>
                        <button type="button" class="btn btn-secondary" data-range="manana">Mañana</button>
                        <button type="button" class="btn btn-primary" data-range="semana">Próximos 7 días</button>
                        <button type="button" class="btn btn-secondary" data-range="todas">Todas</button>
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:0.55rem; flex-wrap:wrap; flex:1 1 280px; justify-content:flex-end;">
                    <div style="position:relative; flex:1 1 200px; max-width:280px;">
                        <i class="fa-solid fa-magnifying-glass" style="position:absolute; left:0.8rem; top:50%; transform:translateY(-50%); color:#8a94a6; font-size:0.8rem; pointer-events:none;"></i>
                        <input type="text" id="citas-search-input" placeholder="Buscar placa, cliente, tel..." style="width:100%; padding-left:2.1rem; font-size:0.84rem;">
                    </div>
                    <div style="min-width: 185px;">
                        <select id="citas-status-filter" style="width:100%;">
                            <option value="todas">Todos los estados</option>
                            <option value="solicitada">Solicitadas (Online)</option>
                            <option value="confirmada">Confirmadas</option>
                            <option value="en_taller">En Taller</option>
                            <option value="no_asistio">No asistió</option>
                            <option value="cancelada">Canceladas</option>
                        </select>
                    </div>
                </div>
            </div>

            <div id="citas-list-container">
                <div style="text-align:center; padding:2rem; color:var(--text-secondary);">
                    <i class="fa-solid fa-spinner fa-spin"></i> Cargando citas en tiempo real...
                </div>
            </div>
        </div>
    `;

    const badgeFor = (st) => {
        if (st === 'solicitada') return '<span class="badge-tag badge-warning">Solicitada</span>';
        if (st === 'confirmada') return '<span class="badge-tag badge-primary">Confirmada</span>';
        if (st === 'en_taller') return '<span class="badge-tag badge-success">En Taller</span>';
        if (st === 'no_asistio') return '<span class="badge-tag" style="background:#ede9fe; color:#6d28d9;">No asistió</span>';
        if (st === 'cancelada') return '<span class="badge-tag badge-danger">Cancelada</span>';
        return `<span class="badge-tag">${escapeHtml(st || '')}</span>`;
    };

    function getTechList() {
        return (db.tecnicos || []).map(t => ({
            id: t.Tecnico_ID || t.id || '',
            name: t.Nombre_Completo || t.Nombre || t.nombre || 'Técnico'
        })).filter(t => t.id && t.name);
    }

    function getTechOptionsHtml(selectedId = '') {
        const list = getTechList();
        return `<option value="">Sin asignar</option>` + list.map(t =>
            `<option value="${escapeHtml(t.id)}" ${t.id === selectedId ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
        ).join('');
    }

    function getTechNameById(id) {
        if (!id) return '';
        const found = getTechList().find(t => t.id === id);
        return found ? found.name : '';
    }

    function renderBookingCardHtml(c, compact = false) {
        const confirmMsg = `Hola ${c.clienteNombre}, confirmamos tu cita en ${wsName} para el ${c.fecha} a las ${formatHourPretty(c.hora)} (${c.servicio}, placa ${c.placa || 'N/A'}). ¡Te esperamos!`;
        const remindMsg = `Hola ${c.clienteNombre}, te recordamos tu cita en ${wsName} el ${c.fecha} a las ${formatHourPretty(c.hora)} para tu vehículo ${c.placa || ''} (${c.servicio}).`;
        const techLabel = c.tecnicoNombre || getTechNameById(c.tecnicoId);
        return `
            <div style="padding:${compact ? '0.85rem 0.95rem' : '1rem 1.1rem'}; border-radius:18px; background:#ffffff; border:1.5px solid rgba(154,165,188,0.22); box-shadow:0 4px 12px -6px rgba(24,33,50,0.12); display:flex; justify-content:space-between; align-items:center; gap:0.75rem; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:0.8rem; min-width:0; flex:1 1 220px;">
                    <div style="min-width:${compact ? '72px' : '86px'}; text-align:center; padding:0.5rem 0.45rem; border-radius:14px; background:#e3ebff; color:#2855d6;">
                        ${compact ? '' : `<div style="font-size:0.72rem; font-weight:700;">${escapeHtml(c.fecha || '')}</div>`}
                        <div style="font-size:${compact ? '0.86rem' : '0.95rem'}; font-weight:800;">${escapeHtml(formatHourPretty(c.hora))}</div>
                    </div>
                    <div style="min-width:0;">
                        <div style="display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
                            <strong style="font-size:0.95rem; color:#182132;">${escapeHtml(c.clienteNombre || 'Cliente')}</strong>
                            <span class="badge-tag badge-primary" style="font-family:monospace;">${escapeHtml(c.placa || 'S/P')}</span>
                            ${badgeFor(c.estado)}
                            ${c.origen === 'online' ? '<span style="font-size:0.68rem; font-weight:700; padding:0.12rem 0.45rem; border-radius:999px; background:#eef1f7; color:#2855d6;">Online</span>' : ''}
                            ${techLabel ? `<span style="font-size:0.7rem; font-weight:700; padding:0.12rem 0.5rem; border-radius:999px; background:#f1f5f9; color:#334155;"><i class="fa-solid fa-wrench" style="color:#2855d6; font-size:0.65rem;"></i> ${escapeHtml(techLabel)}</span>` : ''}
                        </div>
                        <div style="font-size:0.82rem; color:#4b5563; margin-top:0.2rem;">
                            <strong>${escapeHtml(c.servicio || 'Servicio')}</strong>${c.vehiculoDesc ? ` · ${escapeHtml(c.vehiculoDesc)}` : ''}${c.color ? ` (${escapeHtml(c.color)})` : ''}${c.clienteTelefono ? ` · Tel: ${escapeHtml(c.clienteTelefono)}` : ''}${c.clienteDui ? ` · DUI: ${escapeHtml(c.clienteDui)}` : ''}
                        </div>
                        ${c.notas ? `<div style="font-size:0.78rem; color:#6b778d; margin-top:0.15rem;">"${escapeHtml(c.notas)}"</div>` : ''}
                    </div>
                </div>
                <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                    ${c.estado === 'solicitada' ? `<button type="button" class="btn btn-primary btn-cita-confirm" data-id="${escapeHtml(c.id)}" data-wa="${escapeHtml(buildWaLink(c.clienteTelefono, confirmMsg))}" style="background:#16a34a; border:none; padding:0.35rem 0.7rem; font-size:0.78rem;"><i class="fa-brands fa-whatsapp"></i> Confirmar</button>` : ''}
                    ${c.estado === 'confirmada' ? `<a href="${escapeHtml(buildWaLink(c.clienteTelefono, remindMsg))}" target="_blank" rel="noopener" class="btn btn-secondary" style="padding:0.35rem 0.7rem; font-size:0.78rem; color:#0f7a53; text-decoration:none;"><i class="fa-brands fa-whatsapp"></i> Recordar</a>` : ''}
                    ${(c.estado === 'solicitada' || c.estado === 'confirmada') ? `<button type="button" class="btn btn-secondary btn-cita-reschedule" data-id="${escapeHtml(c.id)}" style="padding:0.35rem 0.65rem; font-size:0.78rem;" title="Reprogramar cita"><i class="fa-regular fa-clock"></i> Reprogramar</button>` : ''}
                    ${(c.estado === 'solicitada' || c.estado === 'confirmada') ? `<button type="button" class="btn btn-primary btn-cita-receive" data-id="${escapeHtml(c.id)}" style="padding:0.35rem 0.7rem; font-size:0.78rem;"><i class="fa-solid fa-car-side"></i> Recibir</button>` : ''}
                    ${(c.estado === 'solicitada' || c.estado === 'confirmada') ? `<button type="button" class="btn btn-secondary btn-cita-noshow" data-id="${escapeHtml(c.id)}" style="padding:0.35rem 0.6rem; font-size:0.78rem; color:#6d28d9;" title="Marcar como No asistió"><i class="fa-solid fa-user-xmark"></i></button>` : ''}
                    ${c.estado !== 'cancelada' && c.estado !== 'en_taller' && c.estado !== 'no_asistio' ? `<button type="button" class="btn btn-secondary btn-cita-cancel" data-id="${escapeHtml(c.id)}" style="padding:0.35rem 0.6rem; font-size:0.78rem; color:#dc2626;" title="Cancelar cita"><i class="fa-solid fa-xmark"></i></button>` : ''}
                </div>
            </div>
        `;
    }

    function findExistingClientAndVehicle(cita) {
        const clientes = db.clientes || [];
        const vehiculos = db.vehiculos || [];
        const cleanPlaca = String(cita.placa || '').trim().toUpperCase();
        const cleanPhone = String(cita.clienteTelefono || '').replace(/\D/g, '');
        const cleanDui = String(cita.clienteDui || '').replace(/\D/g, '');

        let client = null;
        let matchedBy = null;

        if (cleanDui) {
            client = clientes.find(cl => String(cl['Num Doc'] || cl.DUI || '').replace(/\D/g, '') === cleanDui) || null;
            if (client) matchedBy = 'DUI';
        }
        if (!client && cleanPhone) {
            client = clientes.find(cl => String(cl['Telefono 1 '] || cl.Telefono || '').replace(/\D/g, '') === cleanPhone) || null;
            if (client) matchedBy = 'Teléfono';
        }

        const vehicle = cleanPlaca
            ? (vehiculos.find(v => String(v.Placas || v.Placa || '').trim().toUpperCase() === cleanPlaca) || null)
            : null;

        return { client, matchedBy, vehicle };
    }

    function upsertClientAndVehicleFromCita(payload, opts = {}) {
        db.clientes = db.clientes || [];
        db.vehiculos = db.vehiculos || [];
        const { client: matchedClient, vehicle: existingVehicle } = findExistingClientAndVehicle(payload);

        let client = null;
        let createdClient = false;
        let createdVehicle = false;

        if (opts.forceNewClient) {
            client = null;
        } else if (opts.linkClientCode) {
            client = db.clientes.find(cl => cl.Codigo_Cliente === opts.linkClientCode) || matchedClient;
        } else {
            client = matchedClient;
        }

        if (!client && payload.clienteNombre) {
            const code = 'CLIENT-CS-' + Math.floor(1000000 + Math.random() * 8999999);
            client = {
                Codigo_Cliente: code,
                Nombre: String(payload.clienteNombre).trim().toUpperCase(),
                'Telefono 1 ': String(payload.clienteTelefono || '').trim(),
                'Tipo Cliente': 'NATURAL',
                Tipo_Cliente: 'NATURAL',
                'Contribuyente?': 'NO',
                Contribuyente: 'NO',
                'Tipo Doc': payload.clienteDui ? 'DUI' : '',
                'Num Doc': String(payload.clienteDui || '').trim()
            };
            db.clientes.unshift(client);
            createdClient = true;
        } else if (client && payload.clienteDui && !client['Num Doc']) {
            client['Tipo Doc'] = 'DUI';
            client['Num Doc'] = String(payload.clienteDui).trim();
        }

        const cleanPlaca = String(payload.placa || '').trim().toUpperCase();
        if (cleanPlaca && !existingVehicle && client) {
            const parts = String(payload.vehiculoDesc || '').trim().split(/\s+/);
            const vehMarca = (payload.marca || parts[0] || '').trim().toUpperCase();
            const vehModelo = (payload.modelo || parts.slice(1).join(' ') || '').trim().toUpperCase();
            db.vehiculos.unshift({
                ID_Vehiculo: 'VEH-' + Date.now().toString(36).toUpperCase(),
                Codigo_Cliente: client.Codigo_Cliente,
                Nombre_Cliente: client.Nombre,
                Placas: cleanPlaca,
                Placa: cleanPlaca,
                Marca: vehMarca,
                Modelo: vehModelo,
                'Año': String(payload.anio || '').trim(),
                Color: String(payload.color || '').trim().toUpperCase()
            });
            createdVehicle = true;
        }

        saveDatabase(db);
        return { client, createdClient, createdVehicle };
    }

    function openConfirmCitaModal(cita, waUrl) {
        const old = document.getElementById('citas-confirm-modal');
        if (old) old.remove();

        const { client: existingClient, matchedBy, vehicle: existingVehicle } = findExistingClientAndVehicle(cita);
        const parts = String(cita.vehiculoDesc || '').trim().split(/\s+/);
        const preMarca = cita.marca || parts[0] || '';
        const preModelo = cita.modelo || parts.slice(1).join(' ') || '';

        const matchBlockHtml = existingClient
            ? `
                <div style="padding:0.75rem 0.9rem; border-radius:16px; background:#e6f7ef; border:1.5px solid rgba(15,122,83,0.22); display:grid; gap:0.5rem;">
                    <div style="font-size:0.8rem; font-weight:800; color:#0f7a53;">
                        <i class="fa-solid fa-user-check"></i> Posible cliente existente (coincidencia por ${escapeHtml(matchedBy)})
                    </div>
                    <div style="font-size:0.84rem; color:#182132; background:#ffffff; padding:0.55rem 0.75rem; border-radius:12px;">
                        <strong>${escapeHtml(existingClient.Nombre || '')}</strong>
                        <div style="font-size:0.78rem; color:#5a667a; margin-top:0.12rem;">
                            Tel: ${escapeHtml(existingClient['Telefono 1 '] || existingClient.Telefono || 'N/A')} · DUI: ${escapeHtml(existingClient['Num Doc'] || existingClient.DUI || 'N/A')}
                        </div>
                    </div>
                    <div style="display:grid; gap:0.35rem; font-size:0.83rem; font-weight:700; color:#1f2a3d;">
                        <label style="display:flex; align-items:center; gap:0.5rem; cursor:pointer;">
                            <input type="radio" name="cfm-client-mode" value="link" checked style="width:16px; height:16px; min-width:16px; padding:0; margin:0; box-shadow:none; accent-color:#0f7a53;">
                            Vincular a este cliente existente${existingVehicle ? ' (vehículo ya registrado)' : ' y registrar el vehículo si falta'}
                        </label>
                        <label style="display:flex; align-items:center; gap:0.5rem; cursor:pointer;">
                            <input type="radio" name="cfm-client-mode" value="new" style="width:16px; height:16px; min-width:16px; padding:0; margin:0; box-shadow:none; accent-color:#2855d6;">
                            Crear un cliente nuevo aparte con los datos de la cita
                        </label>
                    </div>
                </div>
            `
            : `<div style="padding:0.6rem 0.85rem; border-radius:14px; background:#e3ebff; color:#2855d6; font-size:0.82rem; font-weight:700;"><i class="fa-solid fa-user-plus"></i> No se encontró cliente con ese DUI o teléfono. Puedes crearlo ahora junto con su vehículo.</div>`;

        const showFieldsInitially = !existingClient || !existingVehicle;

        const modal = document.createElement('div');
        modal.id = 'citas-confirm-modal';
        modal.className = 'modal active';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal-content glass-card" style="max-width:540px; width:94%;">
                <div class="modal-header">
                    <h2 style="margin:0; font-size:1.15rem;"><i class="fa-brands fa-whatsapp" style="color:#16a34a;"></i> Confirmar Cita</h2>
                    <button type="button" class="close-modal-btn" id="close-citas-confirm-modal">&times;</button>
                </div>
                <form id="citas-confirm-form" style="margin-top:0.75rem; display:grid; gap:0.8rem;">
                    <div style="padding:0.7rem 0.9rem; border-radius:14px; background:#eef1f7; font-size:0.84rem; color:#1f2a3d;">
                        <strong>${escapeHtml(cita.fecha || '')} · ${escapeHtml(formatHourPretty(cita.hora))}</strong> — ${escapeHtml(cita.servicio || 'Servicio')}
                    </div>

                    ${matchBlockHtml}

                    <div class="form-group" style="margin:0;">
                        <label>Técnico / Asesor asignado (opcional)</label>
                        <select id="cfm-tecnico">${getTechOptionsHtml(cita.tecnicoId || '')}</select>
                    </div>

                    <label style="display:flex; align-items:center; gap:0.55rem; font-weight:700; font-size:0.88rem; cursor:pointer;">
                        <input type="checkbox" id="confirm-create-records" checked style="width:18px; height:18px; min-width:18px; padding:0; margin:0; flex:0 0 auto; box-shadow:none; accent-color:#2855d6;">
                        ${existingClient ? 'Guardar / vincular datos del cliente y vehículo ahora' : 'Crear cliente y vehículo en el sistema con estos datos'}
                    </label>

                    <div id="confirm-records-fields" style="display:${showFieldsInitially ? 'grid' : 'none'}; gap:0.65rem; padding:0.85rem; border-radius:18px; background:#f5f7fb; border:1px solid rgba(154,165,188,0.25);">
                        <div class="form-row">
                            <div class="form-group" style="margin:0;">
                                <label>Nombre del cliente *</label>
                                <input type="text" id="cfm-nombre" value="${escapeHtml(cita.clienteNombre || '')}" ${showFieldsInitially ? 'required' : ''}>
                            </div>
                            <div class="form-group" style="margin:0;">
                                <label>Teléfono / WhatsApp *</label>
                                <input type="tel" id="cfm-tel" value="${escapeHtml(cita.clienteTelefono || '')}" ${showFieldsInitially ? 'required' : ''}>
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group" style="margin:0;">
                                <label>DUI</label>
                                <input type="text" id="cfm-dui" value="${escapeHtml(cita.clienteDui || '')}" placeholder="00000000-0">
                            </div>
                            <div class="form-group" style="margin:0;">
                                <label>Placas *</label>
                                <input type="text" id="cfm-placa" value="${escapeHtml(cita.placa || '')}" style="text-transform:uppercase;" ${showFieldsInitially ? 'required' : ''}>
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group" style="margin:0;">
                                <label>Marca</label>
                                <input type="text" id="cfm-marca" value="${escapeHtml(preMarca)}" placeholder="Ej: TOYOTA">
                            </div>
                            <div class="form-group" style="margin:0;">
                                <label>Modelo</label>
                                <input type="text" id="cfm-modelo" value="${escapeHtml(preModelo)}" placeholder="Ej: HILUX">
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group" style="margin:0;">
                                <label>Año</label>
                                <input type="text" id="cfm-anio" value="${escapeHtml(cita.anio || '')}" placeholder="Ej: 2020">
                            </div>
                            <div class="form-group" style="margin:0;">
                                <label>Color</label>
                                <input type="text" id="cfm-color" value="${escapeHtml(cita.color || '')}" placeholder="Ej: GRIS">
                            </div>
                        </div>
                    </div>

                    <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-top:0.25rem; flex-wrap:wrap;">
                        <button type="button" id="cancel-citas-confirm" class="btn btn-secondary">Cancelar</button>
                        <button type="submit" id="submit-citas-confirm" class="btn btn-primary" style="background:#16a34a; border:none;">
                            <i class="fa-brands fa-whatsapp"></i> Confirmar y enviar WhatsApp
                        </button>
                    </div>
                </form>
            </div>
        `;
        document.body.appendChild(modal);

        const closeM = () => modal.remove();
        modal.querySelector('#close-citas-confirm-modal').addEventListener('click', closeM);
        modal.querySelector('#cancel-citas-confirm').addEventListener('click', closeM);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeM(); });

        const cbCreate = modal.querySelector('#confirm-create-records');
        const fieldsBox = modal.querySelector('#confirm-records-fields');
        const syncFieldsVisibility = () => {
            const on = cbCreate.checked;
            const mode = modal.querySelector('input[name="cfm-client-mode"]:checked')?.value || 'new';
            const showBox = on && (mode === 'new' || !existingVehicle);
            fieldsBox.style.display = showBox ? 'grid' : 'none';
            ['#cfm-nombre', '#cfm-tel', '#cfm-placa'].forEach(sel => {
                const el = modal.querySelector(sel);
                if (el) el.required = showBox;
            });
        };
        cbCreate.addEventListener('change', syncFieldsVisibility);
        modal.querySelectorAll('input[name="cfm-client-mode"]').forEach(r => r.addEventListener('change', syncFieldsVisibility));

        modal.querySelector('#citas-confirm-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const subBtn = modal.querySelector('#submit-citas-confirm');
            subBtn.disabled = true;

            const shouldCreate = cbCreate.checked;
            const selectedMode = modal.querySelector('input[name="cfm-client-mode"]:checked')?.value || 'new';
            const updatedPayload = shouldCreate ? {
                clienteNombre: modal.querySelector('#cfm-nombre').value.trim(),
                clienteTelefono: modal.querySelector('#cfm-tel').value.trim(),
                clienteDui: modal.querySelector('#cfm-dui').value.trim(),
                placa: modal.querySelector('#cfm-placa').value.trim().toUpperCase(),
                marca: modal.querySelector('#cfm-marca').value.trim().toUpperCase(),
                modelo: modal.querySelector('#cfm-modelo').value.trim().toUpperCase(),
                anio: modal.querySelector('#cfm-anio').value.trim(),
                color: modal.querySelector('#cfm-color').value.trim().toUpperCase()
            } : null;

            try {
                const selectedTechId = modal.querySelector('#cfm-tecnico')?.value || '';
                const firestoreUpdate = {
                    estado: 'confirmada',
                    tecnicoId: selectedTechId,
                    tecnicoNombre: getTechNameById(selectedTechId),
                    updatedAt: new Date().toISOString()
                };
                if (updatedPayload) {
                    firestoreUpdate.clienteNombre = updatedPayload.clienteNombre || cita.clienteNombre;
                    firestoreUpdate.clienteTelefono = updatedPayload.clienteTelefono || cita.clienteTelefono;
                    firestoreUpdate.clienteDui = updatedPayload.clienteDui;
                    firestoreUpdate.placa = updatedPayload.placa || cita.placa;
                    firestoreUpdate.marca = updatedPayload.marca;
                    firestoreUpdate.modelo = updatedPayload.modelo;
                    firestoreUpdate.anio = updatedPayload.anio;
                    firestoreUpdate.color = updatedPayload.color;
                    firestoreUpdate.vehiculoDesc = [updatedPayload.marca, updatedPayload.modelo, updatedPayload.anio].filter(Boolean).join(' ') || cita.vehiculoDesc || '';
                }

                await dbFirestore.collection('public_bookings').doc(cita.id).update(firestoreUpdate);

                let toastMsg = 'Cita confirmada';
                if (shouldCreate && updatedPayload) {
                    const upsertOpts = existingClient
                        ? (selectedMode === 'link' ? { linkClientCode: existingClient.Codigo_Cliente } : { forceNewClient: true })
                        : { forceNewClient: true };
                    const res = upsertClientAndVehicleFromCita({ ...cita, ...updatedPayload }, upsertOpts);
                    if (res.createdClient && res.createdVehicle) toastMsg = 'Cita confirmada · Cliente y vehículo creados';
                    else if (res.createdClient) toastMsg = 'Cita confirmada · Cliente nuevo creado';
                    else if (res.createdVehicle) toastMsg = 'Cita confirmada · Vehículo vinculado al cliente';
                    else if (existingClient && selectedMode === 'link') toastMsg = 'Cita confirmada · Vinculada al cliente existente';
                }

                showToast(toastMsg, 'success');
                closeM();
                if (waUrl) window.open(waUrl, '_blank', 'noopener');
            } catch (err) {
                console.error(err);
                subBtn.disabled = false;
                showToast('No se pudo confirmar la cita', 'error');
            }
        });
    }

    function openRescheduleCitaModal(cita) {
        const old = document.getElementById('citas-reschedule-modal');
        if (old) old.remove();
        const cfg = { ...DEFAULT_BOOKING_CONFIG, ...(db.config_taller?.booking_config || {}) };
        const services = cfg.services || DEFAULT_BOOKING_SERVICES;
        const openH = Number(cfg.openHour || 8);
        const closeH = Number(cfg.closeHour || 17);
        const lunchH = (cfg.lunchHour === null || cfg.lunchHour === '' || cfg.lunchHour === undefined) ? null : Number(cfg.lunchHour);

        const hourOpts = [];
        for (let h = openH; h < closeH; h++) {
            if (lunchH !== null && h === lunchH) continue;
            const key = `${String(h).padStart(2, '0')}:00`;
            hourOpts.push(`<option value="${key}" ${cita.hora === key ? 'selected' : ''}>${formatHourPretty(key)}</option>`);
        }

        const modal = document.createElement('div');
        modal.id = 'citas-reschedule-modal';
        modal.className = 'modal active';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal-content glass-card" style="max-width:500px; width:94%;">
                <div class="modal-header">
                    <h2 style="margin:0; font-size:1.15rem;"><i class="fa-regular fa-clock" style="color:#2855d6;"></i> Reprogramar Cita</h2>
                    <button type="button" class="close-modal-btn" id="close-reschedule-modal">&times;</button>
                </div>
                <form id="citas-reschedule-form" style="margin-top:0.75rem; display:grid; gap:0.75rem;">
                    <div style="padding:0.65rem 0.85rem; border-radius:14px; background:#eef1f7; font-size:0.84rem; color:#1f2a3d;">
                        <strong>${escapeHtml(cita.clienteNombre || 'Cliente')}</strong> · <span style="font-family:monospace;">${escapeHtml(cita.placa || 'S/P')}</span>
                    </div>
                    <div class="form-row">
                        <div class="form-group" style="margin:0;">
                            <label>Nueva Fecha *</label>
                            <input type="date" id="resch-fecha" value="${escapeHtml(cita.fecha || formatYMD(new Date()))}" required>
                        </div>
                        <div class="form-group" style="margin:0;">
                            <label>Nueva Hora *</label>
                            <select id="resch-hora" required>${hourOpts.join('')}</select>
                        </div>
                    </div>
                    <div class="form-group" style="margin:0;">
                        <label>Servicio</label>
                        <select id="resch-servicio">
                            ${Array.from(new Set([cita.servicio, ...services].filter(Boolean))).map(s => `<option value="${escapeHtml(s)}" ${s === cita.servicio ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group" style="margin:0;">
                        <label>Técnico / Asesor asignado</label>
                        <select id="resch-tecnico">${getTechOptionsHtml(cita.tecnicoId || '')}</select>
                    </div>
                    <div class="form-group" style="margin:0;">
                        <label>Notas</label>
                        <input type="text" id="resch-notas" value="${escapeHtml(cita.notas || '')}" placeholder="Motivo o detalles...">
                    </div>
                    <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-top:0.25rem; flex-wrap:wrap;">
                        <button type="button" id="cancel-reschedule" class="btn btn-secondary">Cancelar</button>
                        <button type="submit" class="btn btn-primary"><i class="fa-brands fa-whatsapp"></i> Guardar y avisar</button>
                    </div>
                </form>
            </div>
        `;
        document.body.appendChild(modal);
        const closeM = () => modal.remove();
        modal.querySelector('#close-reschedule-modal').addEventListener('click', closeM);
        modal.querySelector('#cancel-reschedule').addEventListener('click', closeM);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeM(); });

        modal.querySelector('#citas-reschedule-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const newFecha = modal.querySelector('#resch-fecha').value;
            const newHora = modal.querySelector('#resch-hora').value;
            const newServicio = modal.querySelector('#resch-servicio').value;
            const newTechId = modal.querySelector('#resch-tecnico').value;
            const newNotas = modal.querySelector('#resch-notas').value.trim();

            try {
                await dbFirestore.collection('public_bookings').doc(cita.id).update({
                    fecha: newFecha,
                    hora: newHora,
                    servicio: newServicio,
                    tecnicoId: newTechId,
                    tecnicoNombre: getTechNameById(newTechId),
                    notas: newNotas,
                    updatedAt: new Date().toISOString()
                });
                if (newFecha) {
                    selectedDateStr = newFecha;
                    const [yy, mm] = newFecha.split('-').map(Number);
                    if (yy && mm) { calYear = yy; calMonth = mm - 1; }
                }
                showToast('Cita reprogramada con éxito', 'success');
                closeM();
                const waMsg = `Hola ${cita.clienteNombre}, tu cita en ${wsName} (${newServicio}, placa ${cita.placa || 'N/A'}) fue reprogramada para el ${newFecha} a las ${formatHourPretty(newHora)}. ¡Te esperamos!`;
                const waHref = buildWaLink(cita.clienteTelefono, waMsg);
                if (cita.clienteTelefono) window.open(waHref, '_blank', 'noopener');
            } catch (err) {
                console.error(err);
                showToast('No se pudo reprogramar la cita', 'error');
            }
        });
    }

    function bindBookingCardActions(rootEl) {
        rootEl.querySelectorAll('.btn-cita-confirm').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const waUrl = btn.getAttribute('data-wa');
                const cita = allBookings.find(x => x.id === id);
                if (!cita) return;
                openConfirmCitaModal(cita, waUrl);
            });
        });

        rootEl.querySelectorAll('.btn-cita-reschedule').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const cita = allBookings.find(x => x.id === id);
                if (!cita) return;
                openRescheduleCitaModal(cita);
            });
        });

        rootEl.querySelectorAll('.btn-cita-noshow').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                if (!confirm('¿Marcar esta cita como "No asistió" y liberar el cupo?')) return;
                try {
                    await dbFirestore.collection('public_bookings').doc(id).update({
                        estado: 'no_asistio',
                        updatedAt: new Date().toISOString()
                    });
                    showToast('Marcada como No asistió (cupo liberado)', 'success');
                } catch (err) {
                    console.error(err);
                    showToast('No se pudo actualizar la cita', 'error');
                }
            });
        });

        rootEl.querySelectorAll('.btn-cita-cancel').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                if (!confirm('¿Cancelar esta cita y liberar el horario?')) return;
                try {
                    await dbFirestore.collection('public_bookings').doc(id).update({
                        estado: 'cancelada',
                        updatedAt: new Date().toISOString()
                    });
                    showToast('Cita cancelada', 'success');
                } catch (err) {
                    console.error(err);
                    showToast('No se pudo cancelar la cita', 'error');
                }
            });
        });

        rootEl.querySelectorAll('.btn-cita-receive').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                const cita = allBookings.find(x => x.id === id);
                if (!cita) return;

                const cleanPlaca = String(cita.placa || '').trim().toUpperCase();
                upsertClientAndVehicleFromCita(cita);

                try {
                    await dbFirestore.collection('public_bookings').doc(id).update({
                        estado: 'en_taller',
                        updatedAt: new Date().toISOString()
                    });
                } catch (_) {}

                showToast(`Vehículo ${cleanPlaca || ''} listo para recepción en taller.`, 'success');
                window.location.hash = 'ingresos';
            });
        });
    }

    function formatPrettyDateES(ymd) {
        if (!ymd) return '';
        const [y, m, d] = ymd.split('-').map(Number);
        const dt = new Date(y, (m || 1) - 1, d || 1);
        const raw = dt.toLocaleDateString('es-SV', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        return raw.charAt(0).toUpperCase() + raw.slice(1);
    }

    function renderKpisAndList() {
        const now = new Date();
        const todayStr = formatYMD(now);
        const tomorrowStr = formatYMD(new Date(now.getTime() + 86400000));
        const weekEndStr = formatYMD(new Date(now.getTime() + 7 * 86400000));

        const activeBookings = allBookings.filter(b => b.estado !== 'cancelada' && b.estado !== 'no_asistio');
        const countHoy = activeBookings.filter(b => b.fecha === todayStr).length;
        const countManana = activeBookings.filter(b => b.fecha === tomorrowStr).length;
        const countSolicitadas = allBookings.filter(b => b.estado === 'solicitada').length;
        const countConfirmadas = allBookings.filter(b => b.estado === 'confirmada' && b.fecha >= todayStr).length;

        const kpiEl = document.getElementById('citas-kpi-strip');
        if (kpiEl) {
            kpiEl.innerHTML = `
                <div style="padding:0.85rem 1rem; border-radius:18px; background:#eef1f7;">
                    <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:#6b778d;">Citas Hoy</div>
                    <div style="font-size:1.55rem; font-weight:800; color:#2855d6;">${countHoy}</div>
                </div>
                <div style="padding:0.85rem 1rem; border-radius:18px; background:#fef3c7;">
                    <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:#b45309;">Por Confirmar</div>
                    <div style="font-size:1.55rem; font-weight:800; color:#b45309;">${countSolicitadas}</div>
                </div>
                <div style="padding:0.85rem 1rem; border-radius:18px; background:#e6f7ef;">
                    <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:#0f7a53;">Confirmadas</div>
                    <div style="font-size:1.55rem; font-weight:800; color:#0f7a53;">${countConfirmadas}</div>
                </div>
                <div style="padding:0.85rem 1rem; border-radius:18px; background:#eef1f7;">
                    <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:#6b778d;">Para Mañana</div>
                    <div style="font-size:1.55rem; font-weight:800; color:#182132;">${countManana}</div>
                </div>
            `;
        }

        const listEl = document.getElementById('citas-list-container');
        if (!listEl) return;

        const q = searchFilter.trim().toLowerCase();
        const statusFiltered = allBookings.filter(b => {
            if (statusFilter !== 'todas' && b.estado !== statusFilter) return false;
            if (q) {
                const hay = [b.clienteNombre, b.placa, b.clienteTelefono, b.clienteDui, b.servicio, b.vehiculoDesc, b.tecnicoNombre]
                    .filter(Boolean).join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (viewMode === 'calendario') {
            const cfg = { ...DEFAULT_BOOKING_CONFIG, ...(db.config_taller?.booking_config || {}) };
            const workingDays = Array.isArray(cfg.workingDays) ? cfg.workingDays : DEFAULT_BOOKING_CONFIG.workingDays;
            const blockedSet = new Set(Array.isArray(cfg.blockedDates) ? cfg.blockedDates : []);

            // Group bookings by YYYY-MM-DD
            const byDate = {};
            statusFiltered.forEach(b => {
                if (!b.fecha) return;
                if (!byDate[b.fecha]) byDate[b.fecha] = [];
                byDate[b.fecha].push(b);
            });
            Object.values(byDate).forEach(arr => arr.sort((a, b) => (a.hora || '').localeCompare(b.hora || '')));

            const firstOfMonth = new Date(calYear, calMonth, 1);
            const monthTitleRaw = firstOfMonth.toLocaleDateString('es-SV', { month: 'long', year: 'numeric' });
            const monthTitle = monthTitleRaw.charAt(0).toUpperCase() + monthTitleRaw.slice(1);

            // Monday-first grid offset (0 = Mon ... 6 = Sun)
            const startDow = (firstOfMonth.getDay() + 6) % 7;
            const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
            const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7;

            let cellsHtml = '';
            for (let idx = 0; idx < totalCells; idx++) {
                const cellDate = new Date(calYear, calMonth, 1 - startDow + idx);
                const ymd = formatYMD(cellDate);
                const isOutside = cellDate.getMonth() !== calMonth;
                const isToday = ymd === todayStr;
                const isSelected = ymd === selectedDateStr;
                const isBlockedDate = blockedSet.has(ymd);
                const isOffDay = !workingDays.includes(cellDate.getDay()) || isBlockedDate;
                const dayItems = byDate[ymd] || [];
                const activeCount = dayItems.filter(x => x.estado !== 'cancelada' && x.estado !== 'no_asistio').length;

                const pills = dayItems.slice(0, 2).map(it => {
                    const shortName = String(it.clienteNombre || 'Cliente').trim().split(/\s+/).slice(0, 2).join(' ');
                    const shortHour = formatHourPretty(it.hora).replace(':00 ', '').toLowerCase();
                    return `<div class="citas-cal-pill st-${escapeHtml(it.estado || 'solicitada')}" title="${escapeHtml(`${formatHourPretty(it.hora)} · ${it.clienteNombre} · ${it.servicio}`)}">${escapeHtml(shortHour)} ${escapeHtml(shortName)}</div>`;
                }).join('');
                const extra = dayItems.length > 2
                    ? `<div style="font-size:0.66rem; font-weight:800; color:#2855d6; padding-left:0.2rem;">+${dayItems.length - 2} más</div>`
                    : '';

                const mobileDots = dayItems.length
                    ? `<div style="display:flex; gap:3px; flex-wrap:wrap; margin-top:auto;">${dayItems.slice(0, 4).map(it => {
                        const dotColor = it.estado === 'confirmada' ? '#16a34a' : (it.estado === 'en_taller' ? '#2563eb' : (it.estado === 'cancelada' ? '#dc2626' : '#d97706'));
                        return `<span style="width:6px; height:6px; border-radius:999px; background:${dotColor};"></span>`;
                    }).join('')}</div>`
                    : '';

                cellsHtml += `
                    <button type="button" class="citas-cal-cell ${isOutside ? 'is-outside' : ''} ${isOffDay ? 'is-offday' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}" data-date="${ymd}">
                        <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                            <span class="citas-cal-daynum">${cellDate.getDate()}</span>
                            ${isBlockedDate && !isOutside ? `<span style="font-size:0.6rem; font-weight:800; padding:0.06rem 0.32rem; border-radius:999px; background:#fee2e2; color:#b91c1c;">Cerrado</span>` : (activeCount > 0 ? `<span style="font-size:0.66rem; font-weight:800; padding:0.08rem 0.38rem; border-radius:999px; background:#e3ebff; color:#2855d6;">${activeCount}</span>` : '')}
                        </div>
                        ${pills}
                        ${extra}
                        ${mobileDots}
                    </button>
                `;
            }

            const selectedDayItems = byDate[selectedDateStr] || [];
            const dayPanelBody = selectedDayItems.length
                ? `<div style="display:grid; gap:0.65rem;">${selectedDayItems.map(c => renderBookingCardHtml(c, true)).join('')}</div>`
                : `
                    <div style="text-align:center; padding:2rem 0.75rem; color:#6b778d;">
                        <i class="fa-regular fa-calendar-check" style="font-size:2rem; opacity:0.4; display:block; margin-bottom:0.5rem;"></i>
                        <div style="font-weight:700; color:#334155; font-size:0.9rem;">Sin citas este día</div>
                        <div style="font-size:0.8rem; margin-top:0.2rem;">Haz clic en <strong>+ Agendar este día</strong> para registrar una reserva.</div>
                    </div>
                `;

            listEl.innerHTML = `
                <div class="citas-cal-layout">
                    <div>
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; flex-wrap:wrap; margin-bottom:0.8rem;">
                            <div style="display:flex; align-items:center; gap:0.45rem;">
                                <button type="button" id="btn-cal-prev" class="btn btn-secondary" style="padding:0.35rem 0.65rem;" aria-label="Mes anterior"><i class="fa-solid fa-chevron-left"></i></button>
                                <strong style="font-size:1.05rem; min-width:155px; text-align:center; color:#182132;">${escapeHtml(monthTitle)}</strong>
                                <button type="button" id="btn-cal-next" class="btn btn-secondary" style="padding:0.35rem 0.65rem;" aria-label="Mes siguiente"><i class="fa-solid fa-chevron-right"></i></button>
                                <button type="button" id="btn-cal-today" class="btn btn-secondary" style="padding:0.35rem 0.75rem; font-size:0.78rem;">Hoy</button>
                            </div>
                            <div style="display:flex; align-items:center; gap:0.65rem; flex-wrap:wrap; font-size:0.72rem; font-weight:700; color:#64748b;">
                                <span style="display:inline-flex; align-items:center; gap:0.25rem;"><span style="width:8px; height:8px; border-radius:999px; background:#d97706;"></span> Solicitada</span>
                                <span style="display:inline-flex; align-items:center; gap:0.25rem;"><span style="width:8px; height:8px; border-radius:999px; background:#16a34a;"></span> Confirmada</span>
                                <span style="display:inline-flex; align-items:center; gap:0.25rem;"><span style="width:8px; height:8px; border-radius:999px; background:#2563eb;"></span> En Taller</span>
                            </div>
                        </div>
                        <div class="citas-cal-grid" style="margin-bottom:0.3rem;">
                            <div class="citas-cal-dow">Lun</div>
                            <div class="citas-cal-dow">Mar</div>
                            <div class="citas-cal-dow">Mié</div>
                            <div class="citas-cal-dow">Jue</div>
                            <div class="citas-cal-dow">Vie</div>
                            <div class="citas-cal-dow">Sáb</div>
                            <div class="citas-cal-dow">Dom</div>
                        </div>
                        <div class="citas-cal-grid">
                            ${cellsHtml}
                        </div>
                    </div>

                    <div class="citas-day-panel">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.6rem; margin-bottom:0.85rem; flex-wrap:wrap;">
                            <div>
                                <div style="font-size:0.7rem; font-weight:800; text-transform:uppercase; letter-spacing:0.05em; color:#2855d6;">Agenda del día</div>
                                <div style="font-size:0.98rem; font-weight:800; color:#182132; margin-top:0.1rem;">${escapeHtml(formatPrettyDateES(selectedDateStr))}</div>
                                <div style="font-size:0.76rem; color:#6b778d;">${selectedDayItems.length} ${selectedDayItems.length === 1 ? 'cita' : 'citas'}</div>
                            </div>
                            <button type="button" id="btn-cal-add-day" class="btn btn-primary" style="padding:0.38rem 0.75rem; font-size:0.78rem;"><i class="fa-solid fa-plus"></i> Agendar este día</button>
                        </div>
                        ${dayPanelBody}
                    </div>
                </div>
            `;

            listEl.querySelector('#btn-cal-prev')?.addEventListener('click', () => {
                calMonth--;
                if (calMonth < 0) { calMonth = 11; calYear--; }
                renderKpisAndList();
            });
            listEl.querySelector('#btn-cal-next')?.addEventListener('click', () => {
                calMonth++;
                if (calMonth > 11) { calMonth = 0; calYear++; }
                renderKpisAndList();
            });
            listEl.querySelector('#btn-cal-today')?.addEventListener('click', () => {
                const n = new Date();
                calYear = n.getFullYear();
                calMonth = n.getMonth();
                selectedDateStr = formatYMD(n);
                renderKpisAndList();
            });
            listEl.querySelectorAll('.citas-cal-cell').forEach(cell => {
                cell.addEventListener('click', () => {
                    const ymd = cell.getAttribute('data-date');
                    if (!ymd) return;
                    selectedDateStr = ymd;
                    const [yy, mm] = ymd.split('-').map(Number);
                    if (yy && mm) {
                        calYear = yy;
                        calMonth = mm - 1;
                    }
                    renderKpisAndList();
                });
            });
            listEl.querySelector('#btn-cal-add-day')?.addEventListener('click', () => openNewCitaModal(selectedDateStr));
            bindBookingCardActions(listEl);
            return;
        }

        // LIST VIEW
        const filtered = statusFiltered.filter(b => {
            if (rangeFilter === 'hoy') return b.fecha === todayStr;
            if (rangeFilter === 'manana') return b.fecha === tomorrowStr;
            if (rangeFilter === 'semana') return b.fecha >= todayStr && b.fecha <= weekEndStr;
            return true;
        }).sort((a, b) => {
            const ka = `${a.fecha || ''} ${a.hora || ''}`;
            const kb = `${b.fecha || ''} ${b.hora || ''}`;
            return ka.localeCompare(kb);
        });

        if (!filtered.length) {
            listEl.innerHTML = `
                <div style="text-align:center; padding:2.5rem 1rem; color:var(--text-secondary);">
                    <i class="fa-regular fa-calendar" style="font-size:2.2rem; opacity:0.45; margin-bottom:0.65rem; display:block;"></i>
                    <p style="margin:0; font-weight:600;">No hay citas para este filtro.</p>
                    <p style="margin:0.35rem 0 0; font-size:0.84rem;">Comparte tu <strong>Link de Reservas</strong> o agenda una manualmente con <strong>+ Nueva Cita</strong>.</p>
                </div>
            `;
            return;
        }

        listEl.innerHTML = `<div style="display:grid; gap:0.75rem;">${filtered.map(c => renderBookingCardHtml(c, false)).join('')}</div>`;
        bindBookingCardActions(listEl);
    }

    // View switcher (Calendario | Lista)
    const rangeTabsEl = document.getElementById('citas-range-tabs');
    container.querySelectorAll('#citas-view-tabs button[data-view]').forEach(btn => {
        btn.addEventListener('click', () => {
            viewMode = btn.getAttribute('data-view');
            container.querySelectorAll('#citas-view-tabs button[data-view]').forEach(b => {
                const active = b === btn;
                b.className = active ? 'btn btn-primary' : 'btn btn-secondary';
                b.style.cssText = active
                    ? 'padding:0.38rem 0.85rem; font-size:0.82rem;'
                    : 'padding:0.38rem 0.85rem; font-size:0.82rem; box-shadow:none; background:transparent;';
            });
            if (rangeTabsEl) rangeTabsEl.style.display = viewMode === 'lista' ? 'flex' : 'none';
            renderKpisAndList();
        });
    });

    // Tabs & filter listeners
    container.querySelectorAll('#citas-range-tabs button[data-range]').forEach(btn => {
        btn.addEventListener('click', () => {
            rangeFilter = btn.getAttribute('data-range');
            container.querySelectorAll('#citas-range-tabs button[data-range]').forEach(b => {
                b.className = b === btn ? 'btn btn-primary' : 'btn btn-secondary';
            });
            renderKpisAndList();
        });
    });

    const statusSel = document.getElementById('citas-status-filter');
    if (statusSel) {
        statusSel.addEventListener('change', () => {
            statusFilter = statusSel.value;
            renderKpisAndList();
        });
    }

    const searchInput = document.getElementById('citas-search-input');
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            searchFilter = searchInput.value || '';
            renderKpisAndList();
        });
    }

    // Public link modal
    document.getElementById('btn-citas-public-link').addEventListener('click', async () => {
        if (!uid) {
            showToast('No se detectó sesión activa de taller.', 'error');
            return;
        }
        try {
            await publishBookingConfig(db, allBookings);
            const url = getBookingPublicUrl(uid);
            const waShare = buildWaLink('', `¡Agenda tu cita en ${wsName} en línea aquí!\n${url}`);

            const old = document.getElementById('citas-link-modal');
            if (old) old.remove();
            const modal = document.createElement('div');
            modal.id = 'citas-link-modal';
            modal.className = 'modal active';
            modal.style.display = 'flex';
            modal.innerHTML = `
                <div class="modal-content glass-card" style="max-width:540px; width:94%;">
                    <div class="modal-header">
                        <h2 style="margin:0; font-size:1.15rem;"><i class="fa-solid fa-link" style="color:#2855d6;"></i> Link Público de Reservas Online</h2>
                        <button type="button" class="close-modal-btn" id="close-citas-link-modal">&times;</button>
                    </div>
                    <p style="margin:0.5rem 0 0.85rem; font-size:0.86rem; color:var(--text-secondary);">
                        Pega este enlace en tu bio de Instagram, Facebook o mensaje automático de WhatsApp para que tus clientes agenden citas solos.
                    </p>
                    <div style="display:flex; gap:0.5rem; margin-bottom:1rem;">
                        <input type="text" id="citas-public-url-input" readonly value="${escapeHtml(url)}" style="flex:1; font-size:0.82rem; font-family:monospace;">
                        <button type="button" id="btn-copy-citas-url" class="btn btn-secondary"><i class="fa-regular fa-copy"></i> Copiar</button>
                    </div>
                    <div style="display:flex; gap:0.55rem; justify-content:flex-end; flex-wrap:wrap;">
                        <a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="btn btn-secondary"><i class="fa-regular fa-eye"></i> Vista previa</a>
                        <a href="${escapeHtml(waShare)}" target="_blank" rel="noopener" class="btn btn-primary" style="background:#16a34a; border:none;"><i class="fa-brands fa-whatsapp"></i> Compartir por WhatsApp</a>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
            modal.querySelector('#close-citas-link-modal').addEventListener('click', () => modal.remove());
            modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
            modal.querySelector('#btn-copy-citas-url').addEventListener('click', async () => {
                try {
                    await navigator.clipboard.writeText(url);
                    showToast('Enlace de reservas copiado', 'success');
                } catch (_) {
                    modal.querySelector('#citas-public-url-input').select();
                    document.execCommand('copy');
                    showToast('Enlace copiado', 'success');
                }
            });
        } catch (err) {
            console.error(err);
            showToast(err.message || 'No se pudo publicar el enlace de reservas.', 'error');
        }
    });

    // Config modal
    document.getElementById('btn-citas-config').addEventListener('click', () => {
        const current = { ...DEFAULT_BOOKING_CONFIG, ...(db.config_taller?.booking_config || {}) };
        const old = document.getElementById('citas-config-modal');
        if (old) old.remove();

        const dayLabels = [
            { d: 1, t: 'Lun' }, { d: 2, t: 'Mar' }, { d: 3, t: 'Mié' },
            { d: 4, t: 'Jue' }, { d: 5, t: 'Vie' }, { d: 6, t: 'Sáb' }, { d: 0, t: 'Dom' }
        ];
        let blockedDates = Array.isArray(current.blockedDates) ? [...current.blockedDates].sort() : [];
        const currentLunch = (current.lunchHour === null || current.lunchHour === '' || current.lunchHour === undefined) ? '' : String(current.lunchHour);

        const modal = document.createElement('div');
        modal.id = 'citas-config-modal';
        modal.className = 'modal active';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal-content glass-card" style="max-width:560px; width:94%; max-height:92dvh; overflow-y:auto;">
                <div class="modal-header">
                    <h2 style="margin:0; font-size:1.15rem;"><i class="fa-solid fa-sliders" style="color:#2855d6;"></i> Configurar Horarios y Cupos</h2>
                    <button type="button" class="close-modal-btn" id="close-citas-config-modal">&times;</button>
                </div>
                <form id="citas-config-form" style="margin-top:0.75rem; display:grid; gap:0.85rem;">
                    <label style="display:flex; align-items:center; gap:0.55rem; font-weight:700; cursor:pointer;">
                        <input type="checkbox" id="cfg-booking-enabled" ${current.enabled !== false ? 'checked' : ''} style="width:18px; height:18px; min-width:18px; padding:0; margin:0; flex:0 0 auto; box-shadow:none; accent-color:#2855d6;">
                        Activar enlace público de reservas online
                    </label>
                    <div class="form-row">
                        <div class="form-group" style="margin:0;">
                            <label>Apertura (0-23)</label>
                            <input type="number" id="cfg-open-hour" min="5" max="20" value="${current.openHour}" required>
                        </div>
                        <div class="form-group" style="margin:0;">
                            <label>Cierre (0-23)</label>
                            <input type="number" id="cfg-close-hour" min="6" max="22" value="${current.closeHour}" required>
                        </div>
                        <div class="form-group" style="margin:0;">
                            <label>Autos / hora</label>
                            <input type="number" id="cfg-capacity" min="1" max="20" value="${current.capacityPerSlot}" required>
                        </div>
                    </div>
                    <div class="form-group" style="margin:0;">
                        <label>Hora de almuerzo (bloqueada en citas online)</label>
                        <select id="cfg-lunch-hour">
                            <option value="" ${currentLunch === '' ? 'selected' : ''}>Sin bloqueo (horario corrido)</option>
                            <option value="11" ${currentLunch === '11' ? 'selected' : ''}>11:00 AM - 12:00 PM</option>
                            <option value="12" ${currentLunch === '12' ? 'selected' : ''}>12:00 PM - 1:00 PM</option>
                            <option value="13" ${currentLunch === '13' ? 'selected' : ''}>1:00 PM - 2:00 PM</option>
                            <option value="14" ${currentLunch === '14' ? 'selected' : ''}>2:00 PM - 3:00 PM</option>
                        </select>
                    </div>
                    <div>
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.4rem; flex-wrap:wrap;">
                            <label style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-secondary); margin:0;">Días laborales (desmarca Sáb/Dom para bloquear fines de semana)</label>
                            <button type="button" id="btn-cfg-block-weekends" class="btn btn-secondary" style="padding:0.2rem 0.55rem; font-size:0.72rem;">Solo Lun–Vie</button>
                        </div>
                        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
                            ${dayLabels.map(x => `
                                <label style="display:inline-flex; align-items:center; gap:0.4rem; width:auto; margin:0; padding:0.4rem 0.75rem; border-radius:12px; background:#eef1f7; font-size:0.82rem; font-weight:700; color:#1c2434; cursor:pointer; white-space:nowrap; user-select:none; box-shadow:inset 1px 1px 2px rgba(255,255,255,0.85), 2px 2px 5px rgba(176,184,200,0.4);">
                                    <input type="checkbox" class="cfg-day-cb" value="${x.d}" ${current.workingDays.includes(x.d) ? 'checked' : ''} style="width:16px; height:16px; min-width:16px; padding:0; margin:0; flex:0 0 auto; box-shadow:none; accent-color:#2855d6; cursor:pointer;">
                                    <span>${x.t}</span>
                                </label>
                            `).join('')}
                        </div>
                    </div>
                    <div>
                        <label style="display:block; font-size:0.75rem; font-weight:700; margin-bottom:0.35rem; text-transform:uppercase; color:var(--text-secondary);">Fechas cerradas / Feriados</label>
                        <div style="display:flex; gap:0.45rem; align-items:center;">
                            <input type="date" id="cfg-block-date-input" style="flex:1;">
                            <button type="button" id="btn-cfg-add-blocked" class="btn btn-secondary" style="white-space:nowrap;"><i class="fa-solid fa-ban"></i> Bloquear fecha</button>
                        </div>
                        <div id="cfg-blocked-dates-list" style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-top:0.5rem;"></div>
                    </div>
                    <div class="form-group" style="margin:0;">
                        <label>Servicios disponibles (uno por línea)</label>
                        <textarea id="cfg-services" rows="4" style="width:100%;">${escapeHtml((current.services || DEFAULT_BOOKING_SERVICES).join('\n'))}</textarea>
                    </div>
                    <div style="display:flex; justify-content:flex-end; gap:0.5rem;">
                        <button type="button" id="cancel-citas-config" class="btn btn-secondary">Cancelar</button>
                        <button type="submit" class="btn btn-primary">Guardar Horarios</button>
                    </div>
                </form>
            </div>
        `;
        document.body.appendChild(modal);
        const closeM = () => modal.remove();
        modal.querySelector('#close-citas-config-modal').addEventListener('click', closeM);
        modal.querySelector('#cancel-citas-config').addEventListener('click', closeM);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeM(); });

        const renderBlockedChips = () => {
            const wrap = modal.querySelector('#cfg-blocked-dates-list');
            if (!wrap) return;
            if (!blockedDates.length) {
                wrap.innerHTML = `<span style="font-size:0.78rem; color:#6b778d;">Sin fechas bloqueadas puntuales.</span>`;
                return;
            }
            wrap.innerHTML = blockedDates.map(dt => `
                <span style="display:inline-flex; align-items:center; gap:0.35rem; padding:0.25rem 0.6rem; border-radius:999px; background:#fee2e2; color:#b91c1c; font-size:0.78rem; font-weight:700;">
                    ${escapeHtml(dt)}
                    <button type="button" class="btn-rm-blocked-date" data-date="${escapeHtml(dt)}" style="border:none; background:none; color:#b91c1c; cursor:pointer; font-weight:900; padding:0; line-height:1;">&times;</button>
                </span>
            `).join('');
            wrap.querySelectorAll('.btn-rm-blocked-date').forEach(b => {
                b.addEventListener('click', () => {
                    const targetD = b.getAttribute('data-date');
                    blockedDates = blockedDates.filter(x => x !== targetD);
                    renderBlockedChips();
                });
            });
        };
        renderBlockedChips();

        modal.querySelector('#btn-cfg-add-blocked')?.addEventListener('click', () => {
            const val = modal.querySelector('#cfg-block-date-input')?.value;
            if (!val) return;
            if (!blockedDates.includes(val)) {
                blockedDates.push(val);
                blockedDates.sort();
                renderBlockedChips();
            }
            modal.querySelector('#cfg-block-date-input').value = '';
        });

        modal.querySelector('#btn-cfg-block-weekends')?.addEventListener('click', () => {
            modal.querySelectorAll('.cfg-day-cb').forEach(cb => {
                const d = parseInt(cb.value, 10);
                cb.checked = d >= 1 && d <= 5;
            });
        });

        modal.querySelector('#citas-config-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const openH = Math.max(5, Math.min(21, parseInt(modal.querySelector('#cfg-open-hour').value, 10) || 8));
            const closeH = Math.max(openH + 1, Math.min(23, parseInt(modal.querySelector('#cfg-close-hour').value, 10) || 17));
            const lunchRaw = modal.querySelector('#cfg-lunch-hour').value;
            const lunchH = lunchRaw === '' ? null : parseInt(lunchRaw, 10);
            const cap = Math.max(1, parseInt(modal.querySelector('#cfg-capacity').value, 10) || 2);
            const days = Array.from(modal.querySelectorAll('.cfg-day-cb:checked')).map(cb => parseInt(cb.value, 10));
            const services = modal.querySelector('#cfg-services').value.split('\n').map(s => s.trim()).filter(Boolean);
            const enabled = modal.querySelector('#cfg-booking-enabled').checked;

            const newCfg = {
                enabled,
                openHour: openH,
                closeHour: closeH,
                lunchHour: lunchH,
                capacityPerSlot: cap,
                workingDays: days.length ? days : [1, 2, 3, 4, 5],
                blockedDates,
                services: services.length ? services : DEFAULT_BOOKING_SERVICES
            };
            db.config_taller = db.config_taller || {};
            db.config_taller.booking_config = newCfg;
            saveDatabase(db);
            try {
                await publishBookingConfig(db, allBookings, newCfg);
                renderKpisAndList();
                showToast('Horarios y bloqueos actualizados', 'success');
                closeM();
            } catch (err) {
                console.error(err);
                showToast('Guardado local, pero no se pudo sincronizar con la nube.', 'warning');
                closeM();
            }
        });
    });

    // Manual new booking modal
    function openNewCitaModal(prefillDate) {
        const old = document.getElementById('citas-new-modal');
        if (old) old.remove();
        const cfg = { ...DEFAULT_BOOKING_CONFIG, ...(db.config_taller?.booking_config || {}) };
        const services = cfg.services || DEFAULT_BOOKING_SERVICES;
        const defaultDate = prefillDate || selectedDateStr || formatYMD(new Date());
        const lunchH = (cfg.lunchHour === null || cfg.lunchHour === '' || cfg.lunchHour === undefined) ? null : Number(cfg.lunchHour);
        const clientsSorted = [...(db.clientes || [])].sort((a, b) => String(a.Nombre || '').localeCompare(String(b.Nombre || '')));

        const hourOpts = [];
        for (let h = Number(cfg.openHour || 8); h < Number(cfg.closeHour || 17); h++) {
            if (lunchH !== null && h === lunchH) continue;
            const key = `${String(h).padStart(2, '0')}:00`;
            hourOpts.push(`<option value="${key}">${formatHourPretty(key)}</option>`);
        }

        const modal = document.createElement('div');
        modal.id = 'citas-new-modal';
        modal.className = 'modal active';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal-content glass-card" style="max-width:540px; width:94%; max-height:92dvh; overflow-y:auto;">
                <div class="modal-header">
                    <h2 style="margin:0; font-size:1.15rem;"><i class="fa-solid fa-calendar-plus" style="color:#2855d6;"></i> Agendar Nueva Cita</h2>
                    <button type="button" class="close-modal-btn" id="close-citas-new-modal">&times;</button>
                </div>
                <form id="citas-new-form" style="margin-top:0.75rem;">
                    <div style="padding:0.75rem; border-radius:16px; background:#eef1f7; margin-bottom:0.85rem; display:grid; gap:0.55rem;">
                        <div class="form-group" style="margin:0;">
                            <label><i class="fa-solid fa-magnifying-glass" style="color:#2855d6;"></i> Buscar cliente ya registrado (opcional)</label>
                            <select id="new-cita-client-picker">
                                <option value="">— Cliente nuevo / escribir manualmente —</option>
                                ${clientsSorted.map(cl => `<option value="${escapeHtml(cl.Codigo_Cliente || '')}">${escapeHtml(cl.Nombre || '')}${cl['Telefono 1 '] ? ` (${escapeHtml(cl['Telefono 1 '])})` : ''}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group" id="new-cita-veh-picker-wrap" style="margin:0; display:none;">
                            <label>Vehículo registrado del cliente</label>
                            <select id="new-cita-veh-picker"></select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Fecha *</label>
                            <input type="date" id="new-cita-fecha" value="${defaultDate}" required>
                        </div>
                        <div class="form-group">
                            <label>Hora *</label>
                            <select id="new-cita-hora" required>
                                ${hourOpts.join('')}
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Cliente *</label>
                            <input type="text" id="new-cita-cliente" required placeholder="Nombre del cliente">
                        </div>
                        <div class="form-group">
                            <label>Teléfono / WhatsApp *</label>
                            <input type="tel" id="new-cita-tel" required placeholder="7815-0614">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>DUI (opcional)</label>
                            <input type="text" id="new-cita-dui" placeholder="00000000-0">
                        </div>
                        <div class="form-group">
                            <label>Placa *</label>
                            <input type="text" id="new-cita-placa" required placeholder="P561457" style="text-transform:uppercase;">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Marca / Modelo</label>
                            <input type="text" id="new-cita-veh" placeholder="Toyota Hilux">
                        </div>
                        <div class="form-group">
                            <label>Técnico / Asesor asignado</label>
                            <select id="new-cita-tecnico">${getTechOptionsHtml('')}</select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Servicio *</label>
                        <select id="new-cita-servicio" required>
                            ${services.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Notas / Falla reportada</label>
                        <input type="text" id="new-cita-notas" placeholder="Detalles adicionales...">
                    </div>
                    <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-top:1rem;">
                        <button type="button" id="cancel-citas-new" class="btn btn-secondary">Cancelar</button>
                        <button type="submit" class="btn btn-primary">Guardar Cita</button>
                    </div>
                </form>
            </div>
        `;
        document.body.appendChild(modal);
        const closeM = () => modal.remove();
        modal.querySelector('#close-citas-new-modal').addEventListener('click', closeM);
        modal.querySelector('#cancel-citas-new').addEventListener('click', closeM);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeM(); });

        const clientPicker = modal.querySelector('#new-cita-client-picker');
        const vehPickerWrap = modal.querySelector('#new-cita-veh-picker-wrap');
        const vehPicker = modal.querySelector('#new-cita-veh-picker');

        const fillVehicleFields = (veh) => {
            if (!veh) return;
            modal.querySelector('#new-cita-placa').value = String(veh.Placas || veh.Placa || '').toUpperCase();
            modal.querySelector('#new-cita-veh').value = [veh.Marca, veh.Modelo, veh['Año'] || veh.Anio].filter(Boolean).join(' ');
        };

        clientPicker?.addEventListener('change', () => {
            const code = clientPicker.value;
            const cl = (db.clientes || []).find(c => c.Codigo_Cliente === code);
            if (!cl) {
                vehPickerWrap.style.display = 'none';
                return;
            }
            modal.querySelector('#new-cita-cliente').value = cl.Nombre || '';
            modal.querySelector('#new-cita-tel').value = cl['Telefono 1 '] || cl.Telefono || '';
            modal.querySelector('#new-cita-dui').value = cl['Num Doc'] || cl.DUI || '';

            const clientVehs = (db.vehiculos || []).filter(v => v.Codigo_Cliente === code);
            if (clientVehs.length) {
                vehPickerWrap.style.display = 'block';
                vehPicker.innerHTML = clientVehs.map(v => {
                    const label = `${v.Placas || v.Placa || 'S/P'} — ${[v.Marca, v.Modelo, v['Año'] || v.Anio].filter(Boolean).join(' ')}`;
                    return `<option value="${escapeHtml(v.ID_Vehiculo || v.Placas || '')}">${escapeHtml(label)}</option>`;
                }).join('');
                fillVehicleFields(clientVehs[0]);
            } else {
                vehPickerWrap.style.display = 'none';
            }
        });

        vehPicker?.addEventListener('change', () => {
            const val = vehPicker.value;
            const veh = (db.vehiculos || []).find(v => (v.ID_Vehiculo || v.Placas || '') === val);
            fillVehicleFields(veh);
        });

        modal.querySelector('#citas-new-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!uid || typeof dbFirestore === 'undefined' || !dbFirestore) {
                showToast('Sin conexión a Firebase', 'error');
                return;
            }
            const id = `CITA-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
            const techId = modal.querySelector('#new-cita-tecnico')?.value || '';
            const data = {
                id,
                workshopId: uid,
                fecha: modal.querySelector('#new-cita-fecha').value,
                hora: modal.querySelector('#new-cita-hora').value,
                clienteNombre: modal.querySelector('#new-cita-cliente').value.trim(),
                clienteTelefono: modal.querySelector('#new-cita-tel').value.trim(),
                clienteDui: modal.querySelector('#new-cita-dui').value.trim(),
                placa: modal.querySelector('#new-cita-placa').value.trim().toUpperCase(),
                vehiculoDesc: modal.querySelector('#new-cita-veh').value.trim(),
                tecnicoId: techId,
                tecnicoNombre: getTechNameById(techId),
                servicio: modal.querySelector('#new-cita-servicio').value,
                notas: modal.querySelector('#new-cita-notas').value.trim(),
                estado: 'confirmada',
                origen: 'manual',
                createdAt: new Date().toISOString()
            };
            try {
                await dbFirestore.collection('public_bookings').doc(id).set(data);
                if (data.fecha) {
                    selectedDateStr = data.fecha;
                    const [yy, mm] = data.fecha.split('-').map(Number);
                    if (yy && mm) { calYear = yy; calMonth = mm - 1; }
                }
                showToast('Cita agendada con éxito', 'success');
                closeM();
            } catch (err) {
                console.error(err);
                showToast('No se pudo guardar la cita', 'error');
            }
        });
    }

    document.getElementById('btn-citas-new').addEventListener('click', () => openNewCitaModal());

    // Subscribe to real-time bookings for this workshop
    if (!uid || typeof dbFirestore === 'undefined' || !dbFirestore) {
        document.getElementById('citas-list-container').innerHTML = `
            <div style="text-align:center; padding:2rem; color:var(--text-secondary);">Conéctate a internet para ver las citas en tiempo real.</div>
        `;
        return;
    }

    _citasUnsub = dbFirestore.collection('public_bookings')
        .where('workshopId', '==', uid)
        .onSnapshot((snap) => {
            allBookings = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            renderKpisAndList();
            // Keep public_booking_config occupiedSlots in sync silently
            publishBookingConfig(db, allBookings).catch(() => {});
        }, (err) => {
            console.error('Error escuchando public_bookings:', err);
            const listEl = document.getElementById('citas-list-container');
            if (listEl) {
                listEl.innerHTML = `<div style="text-align:center; padding:2rem; color:#dc2626;">Error cargando citas. Recarga la página.</div>`;
            }
        });
}
