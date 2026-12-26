/**
 * Mecanic OS - Portal Público de Reserva de Citas Online
 * Ruta pública sin login: #cita?w=<workshopId>
 */

import { escapeHtml } from '../utils.js?v=95';

export const DEFAULT_BOOKING_SERVICES = [
    'Cambio de aceite y filtros',
    'Revisión de frenos',
    'Diagnóstico / Escáner',
    'Revisión de 21 Puntos',
    'Aire Acondicionado (A/C)',
    'Suspensión y dirección',
    'Mantenimiento preventivo',
    'Otro servicio'
];

export const DEFAULT_BOOKING_CONFIG = {
    enabled: true,
    openHour: 8,
    closeHour: 17,
    lunchHour: 12, // 12:00 PM bloqueada por almuerzo (null = sin bloqueo)
    capacityPerSlot: 2,
    workingDays: [1, 2, 3, 4, 5, 6], // Lun-Sab (0=Dom)
    blockedDates: [], // Fechas cerradas YYYY-MM-DD (feriados / fines de semana puntuales)
    services: DEFAULT_BOOKING_SERVICES
};

export const DEFAULT_VEHICLE_CATALOG = {
    'TOYOTA': ['COROLLA', 'HILUX', 'RAV4', 'YARIS', 'PRADO', 'TACOMA', 'FORTUNER', 'HIACE', '4RUNNER', 'CAMRY', 'TERCEL'],
    'HONDA': ['CIVIC', 'CR-V', 'FIT', 'HR-V', 'ACCORD', 'PILOT', 'CITY', 'ODYSSEY'],
    'HYUNDAI': ['ELANTRA', 'TUCSON', 'ACCENT', 'SANTA FE', 'H1', 'H100', 'GRAND I10', 'CRETA', 'KONA'],
    'KIA': ['RIO', 'SPORTAGE', 'SOUL', 'SORENTO', 'FORTE', 'PICANTO', 'SELTOS', 'K2700'],
    'NISSAN': ['SENTRA', 'FRONTIER', 'VERSA', 'ROGUE', 'X-TRAIL', 'KICKS', 'PATHFINDER', 'NAVARA', 'URVAN'],
    'MAZDA': ['MAZDA 3', 'MAZDA 2', 'CX-5', 'CX-3', 'CX-30', 'BT-50', 'MAZDA 6'],
    'MITSUBISHI': ['L200', 'LANCER', 'OUTLANDER', 'MONTERO', 'ASX', 'MIRAGE', 'XPANDER'],
    'FORD': ['RANGER', 'ESCAPE', 'EXPLORER', 'F-150', 'FOCUS', 'FIESTA', 'ECOSPORT', 'EDGE'],
    'CHEVROLET': ['SPARK', 'AVEO', 'CRUZE', 'TRACKER', 'TRAX', 'COLORADO', 'SILVERADO', 'CAPTIVA'],
    'VOLKSWAGEN': ['JETTA', 'TIGUAN', 'AMAROK', 'GOLF', 'POLO', 'PASSAT', 'TAOS'],
    'SUZUKI': ['SWIFT', 'VITARA', 'JIMNY', 'ERTIGA', 'ALTO', 'BALENO', 'S-CROSS'],
    'ISUZU': ['D-MAX', 'MU-X', 'NKR', 'NPR', 'NHR'],
    'BMW': ['SERIE 3', 'SERIE 5', 'X1', 'X3', 'X5'],
    'MERCEDES-BENZ': ['CLASE C', 'CLASE E', 'GLA', 'GLC', 'SPRINTER'],
    'AUDI': ['A3', 'A4', 'Q3', 'Q5', 'Q7'],
    'JEEP': ['WRANGLER', 'CHEROKEE', 'GRAND CHEROKEE', 'COMPASS', 'RENEGADE'],
    'SUBARU': ['FORESTER', 'XV', 'IMPREZA', 'OUTBACK']
};

function getWorkshopIdFromHash() {
    const hash = window.location.hash || '';
    const qIdx = hash.indexOf('?');
    if (qIdx === -1) return '';
    const params = new URLSearchParams(hash.slice(qIdx + 1));
    return (params.get('w') || params.get('taller') || '').trim();
}

function formatDateYMD(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatHourLabel(hourInt) {
    const h = Number(hourInt);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:00 ${suffix}`;
}

function formatHourKey(hourInt) {
    return `${String(hourInt).padStart(2, '0')}:00`;
}

function buildIcsDownload({ workshopName, workshopAddress, fecha, hora, servicio, placas }) {
    const [y, m, d] = fecha.split('-');
    const [hh, mm] = hora.split(':');
    const startStr = `${y}${m}${d}T${hh}${mm}00`;
    const endHour = String(Math.min(23, parseInt(hh, 10) + 1)).padStart(2, '0');
    const endStr = `${y}${m}${d}T${endHour}${mm}00`;
    const summary = `Cita Taller: ${workshopName} (${servicio})`;
    const desc = `Servicio: ${servicio}${placas ? ` | Placa: ${placas}` : ''}`;
    const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Mecanic OS//Agenda Citas//ES',
        'BEGIN:VEVENT',
        `DTSTART:${startStr}`,
        `DTEND:${endStr}`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${desc}`,
        workshopAddress ? `LOCATION:${workshopAddress}` : '',
        'END:VEVENT',
        'END:VCALENDAR'
    ].filter(Boolean).join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cita-${fecha}-${hh}h.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function injectBookingStyles() {
    if (document.getElementById('cita-publica-clay-styles')) return;
    const style = document.createElement('style');
    style.id = 'cita-publica-clay-styles';
    style.textContent = `
        :where(html, body, #app, .app-container, .main-content, #view-container, main):has(.cita-clay) {
            background: #f5f2ec !important;
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
        }
        .cita-clay {
            min-height: 100dvh;
            background:
                radial-gradient(circle at 12% 8%, rgba(40, 85, 214, 0.09), transparent 42%),
                radial-gradient(circle at 88% 16%, rgba(16, 185, 129, 0.08), transparent 38%),
                #f5f2ec;
            color: #182132;
            font-family: 'Outfit', system-ui, -apple-system, sans-serif;
            padding: 1rem 0.9rem 2.75rem;
            box-sizing: border-box;
        }
        .cita-shell {
            max-width: 680px;
            margin: 0 auto;
            display: flex;
            flex-direction: column;
            gap: 1rem;
        }
        .cita-card {
            background: #faf9f6;
            border: 1.5px solid rgba(255, 255, 255, 0.96);
            border-radius: 26px;
            padding: 1.25rem;
            box-shadow:
                0 18px 36px -18px rgba(24, 33, 50, 0.18),
                inset 0 4px 8px rgba(255, 255, 255, 0.96),
                inset 0 -4px 10px rgba(154, 165, 188, 0.22);
        }
        .cita-brand {
            display: flex;
            align-items: center;
            gap: 0.85rem;
        }
        .cita-logo {
            width: 54px;
            height: 54px;
            border-radius: 16px;
            object-fit: cover;
            background: #eef1f7;
            box-shadow: 0 8px 18px -8px rgba(40, 85, 214, 0.35);
            flex-shrink: 0;
        }
        .cita-title {
            margin: 0 0 0.85rem;
            font-size: 0.98rem;
            font-weight: 800;
            color: #182132;
            display: flex;
            align-items: center;
            gap: 0.45rem;
        }
        .cita-service-grid {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
        }
        .cita-pill-btn {
            border: 1.5px solid rgba(154, 165, 188, 0.25);
            background: #eef1f7;
            color: #1f2a3d;
            border-radius: 15px;
            padding: 0.55rem 0.85rem;
            font-family: inherit;
            font-size: 0.85rem;
            font-weight: 700;
            cursor: pointer;
            transition: all 0.15s ease;
        }
        .cita-pill-btn:hover {
            border-color: rgba(40, 85, 214, 0.4);
            background: #f4f6fb;
        }
        .cita-pill-btn.is-selected {
            background: #2855d6;
            color: #fff;
            border-color: #2855d6;
            box-shadow: 0 8px 18px -8px rgba(40, 85, 214, 0.55);
        }
        .cita-days-strip {
            display: flex;
            gap: 0.5rem;
            overflow-x: auto;
            padding-bottom: 0.4rem;
            margin-bottom: 0.9rem;
        }
        .cita-day-btn {
            min-width: 72px;
            padding: 0.6rem 0.45rem;
            border-radius: 16px;
            border: 1.5px solid rgba(154, 165, 188, 0.25);
            background: #eef1f7;
            color: #1f2a3d;
            font-family: inherit;
            cursor: pointer;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.12rem;
            flex-shrink: 0;
        }
        .cita-day-btn span { font-size: 0.68rem; text-transform: uppercase; font-weight: 700; opacity: 0.72; }
        .cita-day-btn strong { font-size: 1.05rem; font-weight: 800; }
        .cita-day-btn.is-selected {
            background: #2855d6;
            color: #fff;
            border-color: #2855d6;
            box-shadow: 0 8px 18px -8px rgba(40, 85, 214, 0.55);
        }
        .cita-hours-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(105px, 1fr));
            gap: 0.5rem;
        }
        .cita-hour-btn {
            padding: 0.62rem 0.5rem;
            border-radius: 14px;
            border: 1.5px solid rgba(154, 165, 188, 0.25);
            background: #ffffff;
            color: #182132;
            font-family: inherit;
            font-size: 0.85rem;
            font-weight: 700;
            cursor: pointer;
        }
        .cita-hour-btn.is-selected {
            background: #2855d6;
            color: #fff;
            border-color: #2855d6;
            box-shadow: 0 8px 16px -8px rgba(40, 85, 214, 0.55);
        }
        .cita-hour-btn:disabled {
            opacity: 0.4;
            cursor: not-allowed;
            background: #eef1f7;
            text-decoration: line-through;
        }
        .cita-form-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 0.75rem;
        }
        .cita-label {
            display: block;
            font-size: 0.72rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #5a667a;
            margin-bottom: 0.3rem;
        }
        .cita-input {
            width: 100%;
            box-sizing: border-box;
            padding: 0.7rem 0.9rem;
            border-radius: 15px;
            border: 1.5px solid rgba(154, 165, 188, 0.3);
            background: #eef1f7;
            color: #182132;
            font-family: inherit;
            font-size: 0.94rem;
            box-shadow: inset 0 2px 5px rgba(154, 165, 188, 0.25);
        }
        .cita-input:focus {
            outline: none;
            border-color: #2855d6;
            background: #fff;
            box-shadow: 0 0 0 3px rgba(40, 85, 214, 0.16);
        }
        .cita-btn-primary {
            width: 100%;
            min-block-size: 50px;
            border: none;
            border-radius: 18px;
            background: #2855d6;
            color: #fff;
            font-family: inherit;
            font-size: 1rem;
            font-weight: 800;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.5rem;
            box-shadow:
                0 12px 24px -10px rgba(40, 85, 214, 0.55),
                inset 0 3px 6px rgba(255, 255, 255, 0.34),
                inset 0 -4px 8px rgba(17, 36, 108, 0.4);
        }
        .cita-btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
        .cita-footer {
            text-align: center;
            font-size: 0.78rem;
            color: #7c889d;
            margin-top: 0.4rem;
        }
        @media (max-width: 540px) {
            .cita-form-grid { grid-template-columns: 1fr; }
        }
    `;
    document.head.appendChild(style);
}

export async function renderCitaPublica(container) {
    injectBookingStyles();

    const workshopId = getWorkshopIdFromHash();
    if (!workshopId) {
        container.innerHTML = `
            <div class="cita-clay">
                <div class="cita-shell">
                    <div class="cita-card" style="text-align:center; padding: 2.5rem 1.25rem;">
                        <img src="assets/mecanic-os-icon.png" alt="Mecanic OS" class="cita-logo" style="margin: 0 auto 0.85rem;">
                        <h2 style="margin:0 0 0.5rem; font-size:1.25rem;">Enlace de citas incompleto</h2>
                        <p style="margin:0; color:#5a667a; font-size:0.92rem;">Pide al taller su enlace de reservas online para agendar tu cita.</p>
                    </div>
                </div>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="cita-clay">
            <div class="cita-shell">
                <div class="cita-card" style="text-align:center; padding: 2.5rem 1.25rem;">
                    <i class="fa-solid fa-spinner fa-spin" style="font-size:2rem; color:#2855d6; margin-bottom:0.75rem;"></i>
                    <p style="margin:0; color:#5a667a; font-weight:600;">Cargando horarios disponibles...</p>
                </div>
            </div>
        </div>
    `;

    if (typeof dbFirestore === 'undefined' || !dbFirestore) {
        container.innerHTML = `
            <div class="cita-clay"><div class="cita-shell"><div class="cita-card" style="text-align:center; padding:2rem;">
                <h2 style="margin:0 0 0.5rem;">Sin conexión</h2>
                <p style="margin:0; color:#5a667a;">Verifica tu internet y vuelve a intentar.</p>
            </div></div></div>
        `;
        return;
    }

    let cfg = null;
    try {
        const snap = await dbFirestore.collection('public_booking_config').doc(workshopId).get();
        if (snap.exists) cfg = snap.data();
    } catch (err) {
        console.error('Error cargando public_booking_config:', err);
    }

    if (!cfg || cfg.enabled === false) {
        container.innerHTML = `
            <div class="cita-clay">
                <div class="cita-shell">
                    <div class="cita-card" style="text-align:center; padding: 2.5rem 1.25rem;">
                        <img src="assets/mecanic-os-icon.png" alt="Mecanic OS" class="cita-logo" style="margin: 0 auto 0.85rem;">
                        <h2 style="margin:0 0 0.5rem; font-size:1.2rem;">Reservas online no disponibles</h2>
                        <p style="margin:0; color:#5a667a; font-size:0.92rem;">Este taller aún no ha activado las citas en línea. Contáctalos directamente por WhatsApp o teléfono.</p>
                    </div>
                </div>
            </div>
        `;
        return;
    }

    const wsName = cfg.workshopName || 'Taller Mecánico';
    const wsAddress = cfg.workshopAddress || '';
    const wsPhone = cfg.workshopPhone || '';
    const wsLogo = cfg.workshopLogo || 'assets/mecanic-os-icon.png';
    const services = Array.isArray(cfg.services) && cfg.services.length ? cfg.services : DEFAULT_BOOKING_SERVICES;
    const workingDays = Array.isArray(cfg.workingDays) && cfg.workingDays.length ? cfg.workingDays : DEFAULT_BOOKING_CONFIG.workingDays;
    const openHour = Number.isFinite(Number(cfg.openHour)) ? Number(cfg.openHour) : 8;
    const closeHour = Number.isFinite(Number(cfg.closeHour)) ? Number(cfg.closeHour) : 17;
    const lunchHour = (cfg.lunchHour === null || cfg.lunchHour === '' || cfg.lunchHour === undefined)
        ? null
        : (Number.isFinite(Number(cfg.lunchHour)) ? Number(cfg.lunchHour) : null);
    const blockedDatesSet = new Set(Array.isArray(cfg.blockedDates) ? cfg.blockedDates : []);
    const capacityPerSlot = Math.max(1, Number(cfg.capacityPerSlot || 2));
    const occupiedSlots = (cfg.occupiedSlots && typeof cfg.occupiedSlots === 'object') ? cfg.occupiedSlots : {};

    // Build next 14 available working days (excluding off-days & blocked holiday/weekend dates)
    const availableDays = [];
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    for (let i = 0; i < 45 && availableDays.length < 14; i++) {
        const d = new Date(cursor.getTime() + i * 86400000);
        const ymd = formatDateYMD(d);
        if (workingDays.includes(d.getDay()) && !blockedDatesSet.has(ymd)) {
            availableDays.push(d);
        }
    }

    let selectedService = services[0];
    let selectedDateYMD = availableDays[0] ? formatDateYMD(availableDays[0]) : formatDateYMD(new Date());
    let selectedHour = '';

    // Merge workshop vehicle catalog with defaults so dropdowns always have rich options
    const rawCatalog = (cfg.vehicleCatalog && typeof cfg.vehicleCatalog === 'object' && Object.keys(cfg.vehicleCatalog).length)
        ? cfg.vehicleCatalog
        : DEFAULT_VEHICLE_CATALOG;
    const brandList = Object.keys(rawCatalog).sort((a, b) => a.localeCompare(b));
    const currentYear = new Date().getFullYear();
    const yearOptions = Array.from({ length: (currentYear + 1) - 1975 + 1 }, (_, i) => String(currentYear + 1 - i));

    const formDraft = {
        nombre: '',
        telefono: '',
        dui: '',
        placa: '',
        marca: '',
        marcaCustom: '',
        modelo: '',
        modeloCustom: '',
        anio: '',
        color: '',
        notas: ''
    };

    function syncDraftFromDom() {
        const g = (id) => document.getElementById(id)?.value;
        if (g('cita-nombre') !== undefined) formDraft.nombre = g('cita-nombre');
        if (g('cita-tel') !== undefined) formDraft.telefono = g('cita-tel');
        if (g('cita-dui') !== undefined) formDraft.dui = g('cita-dui');
        if (g('cita-placa') !== undefined) formDraft.placa = g('cita-placa');
        if (g('cita-marca') !== undefined) formDraft.marca = g('cita-marca');
        if (g('cita-marca-custom') !== undefined) formDraft.marcaCustom = g('cita-marca-custom');
        if (g('cita-modelo') !== undefined) formDraft.modelo = g('cita-modelo');
        if (g('cita-modelo-custom') !== undefined) formDraft.modeloCustom = g('cita-modelo-custom');
        if (g('cita-anio') !== undefined) formDraft.anio = g('cita-anio');
        if (g('cita-color') !== undefined) formDraft.color = g('cita-color');
        if (g('cita-notas') !== undefined) formDraft.notas = g('cita-notas');
    }

    function formatDuiInput(val) {
        const digits = String(val || '').replace(/\D/g, '').slice(0, 9);
        if (digits.length > 8) return `${digits.slice(0, 8)}-${digits.slice(8)}`;
        return digits;
    }

    const dayNamesShort = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const monthNamesShort = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    function renderForm() {
        const now = new Date();
        const todayYMD = formatDateYMD(now);
        const currentHour = now.getHours();

        const hours = [];
        for (let h = openHour; h < closeHour; h++) {
            if (lunchHour !== null && h === lunchHour) continue;
            const key = formatHourKey(h);
            const occKey = `${selectedDateYMD}_${key}`;
            const count = Number(occupiedSlots[occKey] || 0);
            const isPast = selectedDateYMD === todayYMD && h <= currentHour;
            const isFull = count >= capacityPerSlot;
            hours.push({ h, key, label: formatHourLabel(h), disabled: isPast || isFull });
        }

        if (!selectedHour || hours.some(x => x.key === selectedHour && x.disabled)) {
            const firstFree = hours.find(x => !x.disabled);
            selectedHour = firstFree ? firstFree.key : '';
        }

        const modelsForBrand = (formDraft.marca && formDraft.marca !== '__OTRA__' && Array.isArray(rawCatalog[formDraft.marca]))
            ? rawCatalog[formDraft.marca]
            : [];

        container.innerHTML = `
            <div class="cita-clay">
                <div class="cita-shell">
                    <div class="cita-card">
                        <div class="cita-brand">
                            <img src="${wsLogo}" alt="${escapeHtml(wsName)}" class="cita-logo">
                            <div>
                                <span style="display:inline-block; padding:0.15rem 0.55rem; border-radius:999px; background:#e3ebff; color:#2855d6; font-size:0.68rem; font-weight:800; text-transform:uppercase; letter-spacing:0.05em;">Reserva Online</span>
                                <h1 style="margin:0.2rem 0 0; font-size:1.22rem; font-weight:800; color:#182132;">${escapeHtml(wsName)}</h1>
                                ${wsAddress ? `<p style="margin:0.18rem 0 0; font-size:0.82rem; color:#5a667a;"><i class="fa-solid fa-location-dot" style="color:#2855d6;"></i> ${escapeHtml(wsAddress)}</p>` : ''}
                            </div>
                        </div>
                    </div>

                    <div class="cita-card">
                        <h3 class="cita-title"><i class="fa-solid fa-wrench" style="color:#2855d6;"></i> 1. ¿Qué servicio necesitas?</h3>
                        <div class="cita-service-grid">
                            ${services.map(s => `
                                <button type="button" class="cita-pill-btn ${s === selectedService ? 'is-selected' : ''}" data-service="${escapeHtml(s)}">${escapeHtml(s)}</button>
                            `).join('')}
                        </div>
                    </div>

                    <div class="cita-card">
                        <h3 class="cita-title"><i class="fa-regular fa-calendar" style="color:#2855d6;"></i> 2. Elige fecha y hora</h3>
                        <div class="cita-days-strip">
                            ${availableDays.map(d => {
                                const ymd = formatDateYMD(d);
                                return `
                                    <button type="button" class="cita-day-btn ${ymd === selectedDateYMD ? 'is-selected' : ''}" data-day="${ymd}">
                                        <span>${dayNamesShort[d.getDay()]}</span>
                                        <strong>${d.getDate()}</strong>
                                        <span>${monthNamesShort[d.getMonth()]}</span>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                        <div class="cita-hours-grid">
                            ${hours.map(hr => `
                                <button type="button" class="cita-hour-btn ${hr.key === selectedHour ? 'is-selected' : ''}" data-hour="${hr.key}" ${hr.disabled ? 'disabled' : ''}>${hr.label}</button>
                            `).join('')}
                        </div>
                        ${!selectedHour ? `<p style="margin:0.7rem 0 0; font-size:0.84rem; color:#b45309; font-weight:600;">No quedan horarios disponibles para este día. Elige otra fecha.</p>` : ''}
                    </div>

                    <form class="cita-card" id="cita-public-form">
                        <h3 class="cita-title"><i class="fa-solid fa-car" style="color:#2855d6;"></i> 3. Tus datos y vehículo</h3>
                        <div class="cita-form-grid">
                            <div>
                                <label class="cita-label" for="cita-nombre">Nombre completo *</label>
                                <input id="cita-nombre" class="cita-input" type="text" required placeholder="Ej: Carlos Méndez" value="${escapeHtml(formDraft.nombre)}">
                            </div>
                            <div>
                                <label class="cita-label" for="cita-tel">WhatsApp / Teléfono *</label>
                                <input id="cita-tel" class="cita-input" type="tel" required placeholder="Ej: 7815-0614" value="${escapeHtml(formDraft.telefono)}">
                            </div>
                            <div>
                                <label class="cita-label" for="cita-dui">DUI *</label>
                                <input id="cita-dui" class="cita-input" type="text" inputmode="numeric" maxlength="10" required placeholder="00000000-0" value="${escapeHtml(formDraft.dui)}">
                            </div>
                            <div>
                                <label class="cita-label" for="cita-placa">Placa del vehículo *</label>
                                <input id="cita-placa" class="cita-input" type="text" required placeholder="Ej: P561457" style="text-transform:uppercase;" value="${escapeHtml(formDraft.placa)}">
                            </div>
                            <div>
                                <label class="cita-label" for="cita-marca">Marca *</label>
                                <select id="cita-marca" class="cita-input" required>
                                    <option value="">Selecciona marca...</option>
                                    ${brandList.map(m => `<option value="${escapeHtml(m)}" ${formDraft.marca === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
                                    <option value="__OTRA__" ${formDraft.marca === '__OTRA__' ? 'selected' : ''}>Otra marca...</option>
                                </select>
                                <input id="cita-marca-custom" class="cita-input" type="text" placeholder="Escribe la marca" value="${escapeHtml(formDraft.marcaCustom)}" style="margin-top:0.45rem; display:${formDraft.marca === '__OTRA__' ? 'block' : 'none'};" ${formDraft.marca === '__OTRA__' ? 'required' : ''}>
                            </div>
                            <div>
                                <label class="cita-label" for="cita-modelo">Modelo *</label>
                                <select id="cita-modelo" class="cita-input" ${formDraft.marca === '__OTRA__' ? '' : 'required'} style="display:${formDraft.marca === '__OTRA__' ? 'none' : 'block'};">
                                    <option value="">${formDraft.marca ? 'Selecciona modelo...' : 'Primero elige marca...'}</option>
                                    ${modelsForBrand.map(mod => `<option value="${escapeHtml(mod)}" ${formDraft.modelo === mod ? 'selected' : ''}>${escapeHtml(mod)}</option>`).join('')}
                                    ${formDraft.marca ? `<option value="__OTRO__" ${formDraft.modelo === '__OTRO__' ? 'selected' : ''}>Otro modelo...</option>` : ''}
                                </select>
                                <input id="cita-modelo-custom" class="cita-input" type="text" placeholder="Escribe el modelo" value="${escapeHtml(formDraft.modeloCustom)}" style="margin-top:${formDraft.marca === '__OTRA__' ? '0' : '0.45rem'}; display:${(formDraft.marca === '__OTRA__' || formDraft.modelo === '__OTRO__') ? 'block' : 'none'};" ${(formDraft.marca === '__OTRA__' || formDraft.modelo === '__OTRO__') ? 'required' : ''}>
                            </div>
                            <div>
                                <label class="cita-label" for="cita-anio">Año *</label>
                                <select id="cita-anio" class="cita-input" required>
                                    <option value="">Selecciona año...</option>
                                    ${yearOptions.map(y => `<option value="${y}" ${formDraft.anio === y ? 'selected' : ''}>${y}</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label class="cita-label" for="cita-color">Color (opcional)</label>
                                <input id="cita-color" class="cita-input" type="text" placeholder="Ej: Gris, Blanco, Rojo" value="${escapeHtml(formDraft.color)}">
                            </div>
                        </div>
                        <div style="margin-top:0.75rem; margin-bottom:1rem;">
                            <label class="cita-label" for="cita-notas">¿Alguna falla o detalle? (opcional)</label>
                            <input id="cita-notas" class="cita-input" type="text" placeholder="Ej: Ruido en frenos delanteros" value="${escapeHtml(formDraft.notas)}">
                        </div>
                        <button type="submit" id="cita-submit-btn" class="cita-btn-primary" ${!selectedHour ? 'disabled' : ''}>
                            <i class="fa-solid fa-calendar-check"></i> Solicitar Cita
                        </button>
                        <p id="cita-form-error" style="display:none; margin:0.65rem 0 0; color:#dc2626; font-size:0.85rem; font-weight:700; text-align:center;"></p>
                    </form>

                    <div class="cita-footer">
                        Agenda online impulsada por <strong>Mecanic OS</strong> · Una Marca de Grupo Kode
                    </div>
                </div>
            </div>
        `;

        const duiInput = document.getElementById('cita-dui');
        if (duiInput) {
            duiInput.addEventListener('input', () => {
                duiInput.value = formatDuiInput(duiInput.value);
                formDraft.dui = duiInput.value;
            });
        }

        const marcaSel = document.getElementById('cita-marca');
        const marcaCustomEl = document.getElementById('cita-marca-custom');
        const modeloSel = document.getElementById('cita-modelo');
        const modeloCustomEl = document.getElementById('cita-modelo-custom');

        if (marcaSel) {
            marcaSel.addEventListener('change', () => {
                syncDraftFromDom();
                formDraft.marca = marcaSel.value;
                formDraft.modelo = '';
                formDraft.modeloCustom = '';
                renderForm();
            });
        }
        if (modeloSel) {
            modeloSel.addEventListener('change', () => {
                formDraft.modelo = modeloSel.value;
                const isOther = modeloSel.value === '__OTRO__';
                if (modeloCustomEl) {
                    modeloCustomEl.style.display = isOther ? 'block' : 'none';
                    modeloCustomEl.required = isOther;
                    if (isOther) modeloCustomEl.focus();
                }
            });
        }
        if (marcaCustomEl && formDraft.marca === '__OTRA__') {
            marcaCustomEl.addEventListener('input', () => { formDraft.marcaCustom = marcaCustomEl.value; });
        }

        container.querySelectorAll('.cita-pill-btn[data-service]').forEach(btn => {
            btn.addEventListener('click', () => {
                selectedService = btn.getAttribute('data-service');
                container.querySelectorAll('.cita-pill-btn[data-service]').forEach(b => b.classList.toggle('is-selected', b === btn));
            });
        });

        container.querySelectorAll('.cita-day-btn[data-day]').forEach(btn => {
            btn.addEventListener('click', () => {
                syncDraftFromDom();
                selectedDateYMD = btn.getAttribute('data-day');
                renderForm();
            });
        });

        container.querySelectorAll('.cita-hour-btn[data-hour]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.disabled) return;
                selectedHour = btn.getAttribute('data-hour');
                container.querySelectorAll('.cita-hour-btn[data-hour]').forEach(b => b.classList.toggle('is-selected', b === btn));
                const subBtn = document.getElementById('cita-submit-btn');
                if (subBtn) subBtn.disabled = false;
            });
        });

        const form = document.getElementById('cita-public-form');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                syncDraftFromDom();
                const errEl = document.getElementById('cita-form-error');
                const subBtn = document.getElementById('cita-submit-btn');
                const nombre = (formDraft.nombre || '').trim();
                const telefono = (formDraft.telefono || '').trim();
                const dui = formatDuiInput(formDraft.dui || '').trim();
                const placa = (formDraft.placa || '').trim().toUpperCase();
                const marca = (formDraft.marca === '__OTRA__' ? formDraft.marcaCustom : formDraft.marca || '').trim().toUpperCase();
                const modelo = ((formDraft.marca === '__OTRA__' || formDraft.modelo === '__OTRO__') ? formDraft.modeloCustom : formDraft.modelo || '').trim().toUpperCase();
                const anio = (formDraft.anio || '').trim();
                const color = (formDraft.color || '').trim().toUpperCase();
                const notas = (formDraft.notas || '').trim();
                const vehiculoDesc = [marca, modelo, anio].filter(Boolean).join(' ');

                if (!selectedHour || !nombre || !telefono || !dui || !placa || !marca || !modelo || !anio) {
                    if (errEl) {
                        errEl.textContent = 'Completa tu nombre, teléfono, DUI, placa, marca, modelo, año y horario.';
                        errEl.style.display = 'block';
                    }
                    return;
                }

                subBtn.disabled = true;
                subBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Agendando tu cita...';

                try {
                    const bookingId = `CITA-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
                    const bookingData = {
                        id: bookingId,
                        workshopId,
                        fecha: selectedDateYMD,
                        hora: selectedHour,
                        servicio: selectedService,
                        clienteNombre: nombre,
                        clienteTelefono: telefono,
                        clienteDui: dui,
                        placa,
                        marca,
                        modelo,
                        anio,
                        color,
                        vehiculoDesc,
                        notas,
                        estado: 'solicitada',
                        origen: 'online',
                        createdAt: new Date().toISOString()
                    };

                    await dbFirestore.collection('public_bookings').doc(bookingId).set(bookingData);

                    const wsDigits = String(wsPhone || '').replace(/\D/g, '');
                    const wsWa = wsDigits.length === 8 ? `503${wsDigits}` : wsDigits;
                    const waMsg = `Hola ${wsName}, acabo de agendar una cita online:\n• Código: ${bookingId}\n• Fecha: ${selectedDateYMD} a las ${formatHourLabel(parseInt(selectedHour, 10))}\n• Servicio: ${selectedService}\n• Placa: ${placa}`;
                    const waHref = wsWa ? `https://wa.me/${wsWa}?text=${encodeURIComponent(waMsg)}` : '';

                    container.innerHTML = `
                        <div class="cita-clay">
                            <div class="cita-shell">
                                <div class="cita-card" style="text-align:center; padding: 2rem 1.35rem;">
                                    <div style="width:64px; height:64px; border-radius:20px; background:#e6f7ef; color:#0f7a53; display:grid; place-items:center; font-size:1.85rem; margin: 0 auto 0.9rem;">
                                        <i class="fa-solid fa-calendar-check"></i>
                                    </div>
                                    <h2 style="margin:0 0 0.35rem; font-size:1.35rem; color:#182132;">¡Cita solicitada con éxito!</h2>
                                    <p style="margin:0 0 1.25rem; color:#5a667a; font-size:0.92rem;">
                                        El equipo de <strong>${escapeHtml(wsName)}</strong> recibió tu solicitud y te confirmará por WhatsApp.
                                    </p>

                                    <div style="text-align:left; padding:1rem; border-radius:18px; background:#eef1f7; margin-bottom:1.15rem; display:grid; gap:0.45rem; font-size:0.9rem;">
                                        <div><strong>Código:</strong> <span style="font-family:monospace;">${escapeHtml(bookingId)}</span></div>
                                        <div><strong>Fecha y Hora:</strong> ${escapeHtml(selectedDateYMD)} · ${escapeHtml(formatHourLabel(parseInt(selectedHour, 10)))}</div>
                                        <div><strong>Servicio:</strong> ${escapeHtml(selectedService)}</div>
                                        <div><strong>Vehículo:</strong> ${escapeHtml(placa)}${vehiculoDesc ? ` · ${escapeHtml(vehiculoDesc)}` : ''}</div>
                                        ${wsAddress ? `<div><strong>Dirección:</strong> ${escapeHtml(wsAddress)}</div>` : ''}
                                    </div>

                                    <div style="display:flex; flex-direction:column; gap:0.6rem;">
                                        <button type="button" id="btn-download-ics" class="cita-btn-primary">
                                            <i class="fa-regular fa-calendar-plus"></i> Guardar en mi calendario (iPhone / Google)
                                        </button>
                                        ${waHref ? `<a href="${waHref}" target="_blank" rel="noopener" class="cita-btn-primary" style="background:#16a34a; text-decoration:none;"><i class="fa-brands fa-whatsapp"></i> Confirmar por WhatsApp con el taller</a>` : ''}
                                    </div>
                                </div>
                                <div class="cita-footer">
                                    Agenda online impulsada por <strong>Mecanic OS</strong> · Una Marca de Grupo Kode
                                </div>
                            </div>
                        </div>
                    `;

                    const icsBtn = document.getElementById('btn-download-ics');
                    if (icsBtn) {
                        icsBtn.addEventListener('click', () => buildIcsDownload({
                            workshopName: wsName,
                            workshopAddress: wsAddress,
                            fecha: selectedDateYMD,
                            hora: selectedHour,
                            servicio: selectedService,
                            placas: placa
                        }));
                    }
                } catch (err) {
                    console.error('Error creando cita online:', err);
                    subBtn.disabled = false;
                    subBtn.innerHTML = '<i class="fa-solid fa-calendar-check"></i> Solicitar Cita';
                    if (errEl) {
                        errEl.textContent = 'No se pudo enviar tu cita. Verifica tu internet e intenta nuevamente.';
                        errEl.style.display = 'block';
                    }
                }
            });
        }
    }

    renderForm();
}
