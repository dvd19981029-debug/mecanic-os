/**
 * Mecanic OS - Módulo Agenda / Citas y Reserva Online por Taller
 */

import {
    getDatabase,
    saveDatabase,
    getWorkshopConfig
} from '../../app.js?v=102';
import {
    showToast,
    escapeHtml
} from '../utils.js?v=95';
import {
    DEFAULT_BOOKING_CONFIG,
    DEFAULT_BOOKING_SERVICES
} from './cita_publica.js?v=3';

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
        if (!b || b.estado === 'cancelada') return;
        if (!b.fecha || !b.hora) return;
        const key = `${b.fecha}_${b.hora}`;
        map[key] = (map[key] || 0) + 1;
    });
    return map;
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
        capacityPerSlot: Math.max(1, Number(merged.capacityPerSlot || 2)),
        workingDays: Array.isArray(merged.workingDays) && merged.workingDays.length ? merged.workingDays : DEFAULT_BOOKING_CONFIG.workingDays,
        services: Array.isArray(merged.services) && merged.services.length ? merged.services : DEFAULT_BOOKING_SERVICES,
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
    let rangeFilter = 'semana'; // 'hoy' | 'manana' | 'semana' | 'todas'
    let statusFilter = 'todas';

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
                <div style="display:flex; gap:0.4rem; flex-wrap:wrap;" id="citas-range-tabs">
                    <button type="button" class="btn btn-secondary" data-range="hoy">Hoy</button>
                    <button type="button" class="btn btn-secondary" data-range="manana">Mañana</button>
                    <button type="button" class="btn btn-primary" data-range="semana">Próximos 7 días</button>
                    <button type="button" class="btn btn-secondary" data-range="todas">Todas</button>
                </div>
                <div style="min-width: 190px;">
                    <select id="citas-status-filter" style="width:100%;">
                        <option value="todas">Todos los estados</option>
                        <option value="solicitada">Solicitadas (Online)</option>
                        <option value="confirmada">Confirmadas</option>
                        <option value="en_taller">En Taller</option>
                        <option value="cancelada">Canceladas</option>
                    </select>
                </div>
            </div>

            <div id="citas-list-container">
                <div style="text-align:center; padding:2rem; color:var(--text-secondary);">
                    <i class="fa-solid fa-spinner fa-spin"></i> Cargando citas en tiempo real...
                </div>
            </div>
        </div>
    `;

    function renderKpisAndList() {
        const now = new Date();
        const todayStr = formatYMD(now);
        const tomorrowStr = formatYMD(new Date(now.getTime() + 86400000));
        const weekEndStr = formatYMD(new Date(now.getTime() + 7 * 86400000));

        const activeBookings = allBookings.filter(b => b.estado !== 'cancelada');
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

        const filtered = allBookings.filter(b => {
            if (statusFilter !== 'todas' && b.estado !== statusFilter) return false;
            if (rangeFilter === 'hoy') return b.fecha === todayStr;
            if (rangeFilter === 'manana') return b.fecha === tomorrowStr;
            if (rangeFilter === 'semana') return b.fecha >= todayStr && b.fecha <= weekEndStr;
            return true;
        }).sort((a, b) => {
            const ka = `${a.fecha || ''} ${a.hora || ''}`;
            const kb = `${b.fecha || ''} ${b.hora || ''}`;
            return ka.localeCompare(kb);
        });

        const listEl = document.getElementById('citas-list-container');
        if (!listEl) return;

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

        const badgeFor = (st) => {
            if (st === 'solicitada') return '<span class="badge-tag badge-warning">Solicitada</span>';
            if (st === 'confirmada') return '<span class="badge-tag badge-primary">Confirmada</span>';
            if (st === 'en_taller') return '<span class="badge-tag badge-success">En Taller</span>';
            if (st === 'cancelada') return '<span class="badge-tag badge-danger">Cancelada</span>';
            return `<span class="badge-tag">${escapeHtml(st || '')}</span>`;
        };

        listEl.innerHTML = `
            <div style="display:grid; gap:0.75rem;">
                ${filtered.map(c => {
                    const confirmMsg = `Hola ${c.clienteNombre}, confirmamos tu cita en ${wsName} para el ${c.fecha} a las ${formatHourPretty(c.hora)} (${c.servicio}, placa ${c.placa || 'N/A'}). ¡Te esperamos!`;
                    const remindMsg = `Hola ${c.clienteNombre}, te recordamos tu cita en ${wsName} el ${c.fecha} a las ${formatHourPretty(c.hora)} para tu vehículo ${c.placa || ''} (${c.servicio}).`;
                    return `
                        <div style="padding:1rem 1.1rem; border-radius:20px; background:#ffffff; border:1.5px solid rgba(154,165,188,0.22); display:flex; justify-content:space-between; align-items:center; gap:0.9rem; flex-wrap:wrap;">
                            <div style="display:flex; align-items:center; gap:0.9rem; min-width:0; flex:1 1 280px;">
                                <div style="min-width:86px; text-align:center; padding:0.55rem 0.5rem; border-radius:15px; background:#e3ebff; color:#2855d6;">
                                    <div style="font-size:0.72rem; font-weight:700;">${escapeHtml(c.fecha || '')}</div>
                                    <div style="font-size:0.95rem; font-weight:800;">${escapeHtml(formatHourPretty(c.hora))}</div>
                                </div>
                                <div style="min-width:0;">
                                    <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
                                        <strong style="font-size:0.98rem; color:#182132;">${escapeHtml(c.clienteNombre || 'Cliente')}</strong>
                                        <span class="badge-tag badge-primary" style="font-family:monospace;">${escapeHtml(c.placa || 'S/P')}</span>
                                        ${badgeFor(c.estado)}
                                        ${c.origen === 'online' ? '<span style="font-size:0.68rem; font-weight:700; padding:0.12rem 0.45rem; border-radius:999px; background:#eef1f7; color:#2855d6;">Online</span>' : ''}
                                    </div>
                                    <div style="font-size:0.84rem; color:#4b5563; margin-top:0.2rem;">
                                        <strong>${escapeHtml(c.servicio || 'Servicio')}</strong>${c.vehiculoDesc ? ` · ${escapeHtml(c.vehiculoDesc)}` : ''}${c.clienteTelefono ? ` · Tel: ${escapeHtml(c.clienteTelefono)}` : ''}
                                    </div>
                                    ${c.notas ? `<div style="font-size:0.8rem; color:#6b778d; margin-top:0.15rem;">"${escapeHtml(c.notas)}"</div>` : ''}
                                </div>
                            </div>
                            <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
                                ${c.estado === 'solicitada' ? `<button type="button" class="btn btn-primary btn-cita-confirm" data-id="${escapeHtml(c.id)}" data-wa="${escapeHtml(buildWaLink(c.clienteTelefono, confirmMsg))}" style="background:#16a34a; border:none; padding:0.35rem 0.7rem; font-size:0.78rem;"><i class="fa-brands fa-whatsapp"></i> Confirmar</button>` : ''}
                                ${c.estado === 'confirmada' ? `<a href="${escapeHtml(buildWaLink(c.clienteTelefono, remindMsg))}" target="_blank" rel="noopener" class="btn btn-secondary" style="padding:0.35rem 0.7rem; font-size:0.78rem; color:#0f7a53; text-decoration:none;"><i class="fa-brands fa-whatsapp"></i> Recordar</a>` : ''}
                                ${(c.estado === 'solicitada' || c.estado === 'confirmada') ? `<button type="button" class="btn btn-primary btn-cita-receive" data-id="${escapeHtml(c.id)}" style="padding:0.35rem 0.7rem; font-size:0.78rem;"><i class="fa-solid fa-car-side"></i> Recibir</button>` : ''}
                                ${c.estado !== 'cancelada' && c.estado !== 'en_taller' ? `<button type="button" class="btn btn-secondary btn-cita-cancel" data-id="${escapeHtml(c.id)}" style="padding:0.35rem 0.65rem; font-size:0.78rem; color:#dc2626;" title="Cancelar cita"><i class="fa-solid fa-xmark"></i></button>` : ''}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;

        listEl.querySelectorAll('.btn-cita-confirm').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                const waUrl = btn.getAttribute('data-wa');
                try {
                    await dbFirestore.collection('public_bookings').doc(id).update({
                        estado: 'confirmada',
                        updatedAt: new Date().toISOString()
                    });
                    showToast('Cita confirmada', 'success');
                    if (waUrl) window.open(waUrl, '_blank', 'noopener');
                } catch (err) {
                    console.error(err);
                    showToast('No se pudo confirmar la cita', 'error');
                }
            });
        });

        listEl.querySelectorAll('.btn-cita-cancel').forEach(btn => {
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

        listEl.querySelectorAll('.btn-cita-receive').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                const cita = allBookings.find(x => x.id === id);
                if (!cita) return;

                // Ensure client & vehicle exist in workshop DB so reception/21-points has them ready
                db.clientes = db.clientes || [];
                db.vehiculos = db.vehiculos || [];
                const cleanPlaca = String(cita.placa || '').trim().toUpperCase();
                const cleanPhone = String(cita.clienteTelefono || '').replace(/\D/g, '');

                let client = db.clientes.find(cl =>
                    (cleanPhone && String(cl['Telefono 1 '] || cl.Telefono || '').replace(/\D/g, '') === cleanPhone)
                    || (cita.clienteNombre && String(cl.Nombre || '').trim().toLowerCase() === cita.clienteNombre.trim().toLowerCase())
                );
                if (!client && cita.clienteNombre) {
                    const code = 'CLIENT-CS-' + Math.floor(1000000 + Math.random() * 8999999);
                    client = {
                        Codigo_Cliente: code,
                        Nombre: cita.clienteNombre.toUpperCase(),
                        'Telefono 1 ': cita.clienteTelefono || '',
                        Tipo_Cliente: 'NATURAL',
                        Contribuyente: 'NO'
                    };
                    db.clientes.unshift(client);
                }

                if (cleanPlaca) {
                    const existsVeh = db.vehiculos.find(v => String(v.Placas || v.Placa || '').trim().toUpperCase() === cleanPlaca);
                    if (!existsVeh && client) {
                        const parts = String(cita.vehiculoDesc || '').trim().split(/\s+/);
                        db.vehiculos.unshift({
                            ID_Vehiculo: 'VEH-' + Date.now().toString(36).toUpperCase(),
                            Codigo_Cliente: client.Codigo_Cliente,
                            Placas: cleanPlaca,
                            Placa: cleanPlaca,
                            Marca: parts[0] || '',
                            Modelo: parts.slice(1).join(' ') || ''
                        });
                    }
                }
                saveDatabase(db);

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

        const modal = document.createElement('div');
        modal.id = 'citas-config-modal';
        modal.className = 'modal active';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal-content glass-card" style="max-width:540px; width:94%;">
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
                        <div class="form-group">
                            <label>Hora apertura (0-23)</label>
                            <input type="number" id="cfg-open-hour" min="5" max="20" value="${current.openHour}" required>
                        </div>
                        <div class="form-group">
                            <label>Hora cierre (0-23)</label>
                            <input type="number" id="cfg-close-hour" min="6" max="22" value="${current.closeHour}" required>
                        </div>
                        <div class="form-group">
                            <label>Autos por hora</label>
                            <input type="number" id="cfg-capacity" min="1" max="20" value="${current.capacityPerSlot}" required>
                        </div>
                    </div>
                    <div>
                        <label style="display:block; font-size:0.75rem; font-weight:700; margin-bottom:0.4rem; text-transform:uppercase; color:var(--text-secondary);">Días laborales</label>
                        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
                            ${dayLabels.map(x => `
                                <label style="display:inline-flex; align-items:center; gap:0.4rem; width:auto; margin:0; padding:0.4rem 0.75rem; border-radius:12px; background:#eef1f7; font-size:0.82rem; font-weight:700; color:#1c2434; cursor:pointer; white-space:nowrap; user-select:none; box-shadow:inset 1px 1px 2px rgba(255,255,255,0.85), 2px 2px 5px rgba(176,184,200,0.4);">
                                    <input type="checkbox" class="cfg-day-cb" value="${x.d}" ${current.workingDays.includes(x.d) ? 'checked' : ''} style="width:16px; height:16px; min-width:16px; padding:0; margin:0; flex:0 0 auto; box-shadow:none; accent-color:#2855d6; cursor:pointer;">
                                    <span>${x.t}</span>
                                </label>
                            `).join('')}
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Servicios disponibles (uno por línea)</label>
                        <textarea id="cfg-services" rows="5" style="width:100%;">${escapeHtml((current.services || DEFAULT_BOOKING_SERVICES).join('\n'))}</textarea>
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

        modal.querySelector('#citas-config-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const openH = Math.max(5, Math.min(21, parseInt(modal.querySelector('#cfg-open-hour').value, 10) || 8));
            const closeH = Math.max(openH + 1, Math.min(23, parseInt(modal.querySelector('#cfg-close-hour').value, 10) || 17));
            const cap = Math.max(1, parseInt(modal.querySelector('#cfg-capacity').value, 10) || 2);
            const days = Array.from(modal.querySelectorAll('.cfg-day-cb:checked')).map(cb => parseInt(cb.value, 10));
            const services = modal.querySelector('#cfg-services').value.split('\n').map(s => s.trim()).filter(Boolean);
            const enabled = modal.querySelector('#cfg-booking-enabled').checked;

            const newCfg = {
                enabled,
                openHour: openH,
                closeHour: closeH,
                capacityPerSlot: cap,
                workingDays: days.length ? days : [1, 2, 3, 4, 5, 6],
                services: services.length ? services : DEFAULT_BOOKING_SERVICES
            };
            db.config_taller = db.config_taller || {};
            db.config_taller.booking_config = newCfg;
            saveDatabase(db);
            try {
                await publishBookingConfig(db, allBookings, newCfg);
                showToast('Horarios y reservas online actualizados', 'success');
                closeM();
            } catch (err) {
                console.error(err);
                showToast('Guardado local, pero no se pudo sincronizar con la nube.', 'warning');
                closeM();
            }
        });
    });

    // Manual new booking modal
    document.getElementById('btn-citas-new').addEventListener('click', () => {
        const old = document.getElementById('citas-new-modal');
        if (old) old.remove();
        const cfg = { ...DEFAULT_BOOKING_CONFIG, ...(db.config_taller?.booking_config || {}) };
        const services = cfg.services || DEFAULT_BOOKING_SERVICES;
        const todayStr = formatYMD(new Date());

        const modal = document.createElement('div');
        modal.id = 'citas-new-modal';
        modal.className = 'modal active';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal-content glass-card" style="max-width:520px; width:94%;">
                <div class="modal-header">
                    <h2 style="margin:0; font-size:1.15rem;"><i class="fa-solid fa-calendar-plus" style="color:#2855d6;"></i> Agendar Nueva Cita</h2>
                    <button type="button" class="close-modal-btn" id="close-citas-new-modal">&times;</button>
                </div>
                <form id="citas-new-form" style="margin-top:0.75rem;">
                    <div class="form-row">
                        <div class="form-group">
                            <label>Fecha *</label>
                            <input type="date" id="new-cita-fecha" value="${todayStr}" required>
                        </div>
                        <div class="form-group">
                            <label>Hora *</label>
                            <select id="new-cita-hora" required>
                                ${Array.from({ length: Math.max(1, (cfg.closeHour || 17) - (cfg.openHour || 8)) }, (_, i) => {
                                    const h = (cfg.openHour || 8) + i;
                                    const key = `${String(h).padStart(2, '0')}:00`;
                                    return `<option value="${key}">${formatHourPretty(key)}</option>`;
                                }).join('')}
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
                            <label>Placa *</label>
                            <input type="text" id="new-cita-placa" required placeholder="P561457" style="text-transform:uppercase;">
                        </div>
                        <div class="form-group">
                            <label>Marca / Modelo</label>
                            <input type="text" id="new-cita-veh" placeholder="Toyota Hilux">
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

        modal.querySelector('#citas-new-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!uid || typeof dbFirestore === 'undefined' || !dbFirestore) {
                showToast('Sin conexión a Firebase', 'error');
                return;
            }
            const id = `CITA-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
            const data = {
                id,
                workshopId: uid,
                fecha: modal.querySelector('#new-cita-fecha').value,
                hora: modal.querySelector('#new-cita-hora').value,
                clienteNombre: modal.querySelector('#new-cita-cliente').value.trim(),
                clienteTelefono: modal.querySelector('#new-cita-tel').value.trim(),
                placa: modal.querySelector('#new-cita-placa').value.trim().toUpperCase(),
                vehiculoDesc: modal.querySelector('#new-cita-veh').value.trim(),
                servicio: modal.querySelector('#new-cita-servicio').value,
                notas: modal.querySelector('#new-cita-notas').value.trim(),
                estado: 'confirmada',
                origen: 'manual',
                createdAt: new Date().toISOString()
            };
            try {
                await dbFirestore.collection('public_bookings').doc(id).set(data);
                showToast('Cita agendada con éxito', 'success');
                closeM();
            } catch (err) {
                console.error(err);
                showToast('No se pudo guardar la cita', 'error');
            }
        });
    });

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
