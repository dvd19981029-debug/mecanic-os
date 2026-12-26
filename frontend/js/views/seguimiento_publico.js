/**
 * Mecanic OS - Portal Público de Seguimiento y Aprobación Digital para Clientes
 * Ruta pública sin login: #seguimiento?t=<token>
 */

import { getWorkshopConfig, getBudgetGrandTotal } from '../../app.js?v=101';
import { escapeHtml } from '../utils.js?v=72';

function generateSecureToken() {
    const bytes = new Uint8Array(12);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return `ord_${hex}`;
}

function getPublicBaseUrl() {
    if (typeof window === 'undefined') return 'https://mecanicos.forbiddensoluciones.com/';
    const { origin, pathname } = window.location;
    if (origin && origin !== 'null' && !origin.startsWith('file:')) {
        return `${origin}${pathname}`;
    }
    return 'https://mecanicos.forbiddensoluciones.com/';
}

export function buildPublicOrderUrl(token) {
    return `${getPublicBaseUrl()}#seguimiento?t=${encodeURIComponent(token)}`;
}

export function buildWhatsAppOrderUrl(phone, { clienteNombre, tallerNombre, placas, url, requirePin }) {
    const digits = String(phone || '').replace(/\D/g, '');
    const normalizedPhone = digits.length === 8 ? `503${digits}` : digits;
    const greeting = clienteNombre ? `Hola ${clienteNombre}, ` : 'Hola, ';
    const vehiclePart = placas ? ` de su vehículo placa ${placas}` : '';
    const securityNote = requirePin
        ? `\n\nPor seguridad, al abrir le pedirá los últimos 4 dígitos de su teléfono (enlace válido por 7 días).`
        : `\n\n(Enlace válido por 7 días).`;
    const msg = `${greeting}le saludamos de ${tallerNombre || 'su taller'}. Aquí puede ver el diagnóstico, aprobar su presupuesto y seguir en vivo el estado${vehiclePart}:\n\n${url}${securityNote}`;
    const base = normalizedPhone ? `https://wa.me/${normalizedPhone}` : 'https://wa.me/';
    return `${base}?text=${encodeURIComponent(msg)}`;
}

function mapEstadoInfo(estadoCodigo) {
    const code = parseInt(estadoCodigo || 1, 10);
    if (code === 2) return { code: 2, step: 2, label: 'Aprobado · En Reparación', tone: 'cobalt' };
    if (code === 5) return { code: 5, step: 3, label: 'Trabajo Finalizado · Listo para Retirar', tone: 'emerald' };
    if (code === 3) return { code: 3, step: 4, label: 'Facturado · Entregado', tone: 'emerald' };
    if (code === 4) return { code: 4, step: 0, label: 'Presupuesto Anulado', tone: 'danger' };
    return { code: 1, step: 1, label: 'Diagnóstico · Esperando Aprobación', tone: 'amber' };
}

function buildInspectionSummary(budget, db) {
    const revisiones = Array.isArray(db?.revisiones) ? db.revisiones : [];
    if (!revisiones.length) return null;

    let rev = null;
    const linkedId = budget['Revision 21 puntos'];
    if (linkedId) {
        rev = revisiones.find(r => r.ID_Revision === linkedId);
    }
    if (!rev && budget.Placas) {
        const targetPlaca = String(budget.Placas).trim().toUpperCase();
        rev = revisiones.find(r => String(r.Placas || '').trim().toUpperCase() === targetPlaca);
    }
    if (!rev) return null;

    const chequeos = rev.Chequeos && typeof rev.Chequeos === 'object' ? rev.Chequeos : {};
    let okCount = 0;
    let repCount = 0;
    let malCount = 0;
    const findings = [];

    Object.entries(chequeos).forEach(([punto, val]) => {
        const estado = String(val?.estado || '').trim().toUpperCase();
        const obs = String(val?.obs || '').trim();
        if (estado === 'BUENO' || estado === 'OK' || estado === 'VERDE') {
            okCount++;
        } else if (estado === 'REVISAR' || estado === 'REP' || estado === 'REPARAR' || estado === 'REGULAR' || estado === 'AMARILLO') {
            repCount++;
            findings.push({ punto, estado: 'REP', obs });
        } else if (estado === 'CRITICO' || estado === 'CRÍTICO' || estado === 'MAL' || estado === 'MALO' || estado === 'ROJO') {
            malCount++;
            findings.push({ punto, estado: 'MAL', obs });
        }
    });

    const fotos = Array.isArray(rev.Fotos)
        ? rev.Fotos.filter(f => typeof f === 'string' && f.length < 350000).slice(0, 4)
        : [];

    return {
        id: rev.ID_Revision || '',
        fecha: rev.Fecha || '',
        fallasReportadas: String(rev.Fallas_Reportadas || '').trim(),
        observacionesGenerales: String(rev.Observaciones_Generales || '').trim(),
        okCount,
        repCount,
        malCount,
        findings: findings.slice(0, 30),
        fotos
    };
}

/**
 * Publica o actualiza el snapshot seguro de un presupuesto en `public_orders/{token}`.
 */
export async function publishPublicOrderSnapshot(budget, db) {
    if (!budget || !db) throw new Error('Presupuesto o base de datos no disponibles');
    if (typeof dbFirestore === 'undefined' || !dbFirestore) {
        throw new Error('Firebase no está conectado. Verifica tu conexión a internet.');
    }

    const workshopId = (typeof dataService !== 'undefined' && dataService.activeUserUid)
        || (typeof currentFirebaseUser !== 'undefined' && currentFirebaseUser && currentFirebaseUser.uid)
        || localStorage.getItem('mecanic_os_workshop_uid');

    if (!workshopId) {
        throw new Error('No se detectó sesión activa de taller para publicar el enlace.');
    }

    const budgetId = budget['ID Presupuesto'];
    if (!budget.PublicToken) {
        budget.PublicToken = generateSecureToken();
    }
    const token = budget.PublicToken;

    const ws = getWorkshopConfig(db) || {};
    const wsData = db.saas_state?.workshopData || {};
    const client = (db.clientes || []).find(c => c.Codigo_Cliente === budget.Codigo_Cliente) || {};
    const vehicle = (db.vehiculos || []).find(v =>
        (budget.ID_Vehiculo && v.ID_Vehiculo === budget.ID_Vehiculo)
        || (budget.Placas && v.Placas === budget.Placas)
    ) || {};

    const products = (db.detalle_productos || db['21 Detalle Presupuesto Producto'] || [])
        .filter(dp => dp['ID_Presupuesto DPP'] === budgetId);
    const labor = (db.detalle_mano_obra || db['11 Detalle Mano de Obra'] || [])
        .filter(dm => dm['ID_Presupuesto MO'] === budgetId);

    const items = [
        ...labor.map((l, idx) => {
            const qty = parseFloat(l.Cantidad || 1) || 1;
            const unit = parseFloat(l.PrecioUnitario || 0) || 0;
            return {
                key: `mo_${l.ID_MO || idx}`,
                tipo: 'mo',
                descripcion: String(l.Descripcion || l['Descripción'] || l.Servicio || 'Mano de obra').trim(),
                cantidad: qty,
                precioUnitario: unit,
                subtotal: Number((qty * unit).toFixed(2))
            };
        }),
        ...products.map((p, idx) => {
            const qty = parseFloat(p.Cantidad || 1) || 1;
            const unit = parseFloat(p.PrecioUnitario || 0) || 0;
            return {
                key: `prod_${p.ID_DPP || idx}`,
                tipo: 'prod',
                descripcion: String(p.Descripcion || p['Descripción'] || p.Producto || 'Repuesto').trim(),
                cantidad: qty,
                precioUnitario: unit,
                subtotal: Number((qty * unit).toFixed(2))
            };
        })
    ];

    const preciosConIva = wsData?.features?.precios_con_iva === true;
    const taxRate = parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);
    const grandTotal = Number(getBudgetGrandTotal(budget, db).toFixed(2));
    const subtotalItems = Number(items.reduce((s, it) => s + it.subtotal, 0).toFixed(2));
    const logoSafe = (ws.logo && String(ws.logo).length < 220000) ? ws.logo : '';

    const docRef = dbFirestore.collection('public_orders').doc(token);
    let existing = null;
    try {
        const snap = await docRef.get();
        if (snap.exists) existing = snap.data();
    } catch (_) { /* first create */ }

    const clientPhoneRaw = String(budget['Telefono 1 '] || client['Telefono 1 '] || client.Telefono || '').trim();
    const clientPhoneDigits = clientPhoneRaw.replace(/\D/g, '');
    const requirePin = clientPhoneDigits.length >= 4;
    const pinLast4 = requirePin ? clientPhoneDigits.slice(-4) : '';
    const expiresDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const expiresAtValue = (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.Timestamp)
        ? firebase.firestore.Timestamp.fromDate(expiresDate)
        : expiresDate;

    const payload = {
        token,
        workshopId,
        budgetId,
        correlativo: budget.Correlativo || '',
        workshop: {
            nombre: ws.nombre || wsData.nombre || 'Taller Mecánico',
            telefono: ws.telefono || wsData.telefono || '',
            direccion: ws.direccion || wsData.direccion || '',
            logo: logoSafe
        },
        cliente: {
            nombre: budget.Nombre || client.Nombre || 'Cliente',
            telefono: clientPhoneRaw
        },
        requirePin,
        pinLast4,
        expiresAt: expiresAtValue,
        expiresAtIso: expiresDate.toISOString(),
        vehiculo: {
            placas: budget.Placas || vehicle.Placas || vehicle.Placa || 'N/A',
            marca: vehicle.Marca || '',
            modelo: vehicle.Modelo || '',
            anio: vehicle.Año || vehicle.Anio || '',
            kilometraje: budget.Kilometraje || vehicle.Kilometraje || '',
            color: vehicle.Color || '',
            numEquipo: vehicle.N_Equipo || ''
        },
        estadoCodigo: parseInt(budget.Estado || 1, 10),
        fecha: budget.Fecha || Date.now(),
        observaciones: String(budget.Fallas_Detectadas || budget.Observaciones || '').trim(),
        preciosConIva,
        taxRate: isNaN(taxRate) ? 0.13 : taxRate,
        subtotalItems,
        grandTotal,
        items,
        inspeccion21: buildInspectionSummary(budget, db),
        clientDecision: existing?.clientDecision || 'pending',
        updatedAt: new Date().toISOString()
    };

    if (!existing) {
        payload.createdAt = new Date().toISOString();
    }

    await docRef.set(payload, { merge: true });

    const url = buildPublicOrderUrl(token);
    const whatsappUrl = buildWhatsAppOrderUrl(payload.cliente.telefono, {
        clienteNombre: payload.cliente.nombre,
        tallerNombre: payload.workshop.nombre,
        placas: payload.vehiculo.placas,
        url,
        requirePin: payload.requirePin
    });

    return { token, url, whatsappUrl, payload: existing ? { ...existing, ...payload } : payload };
}

export async function fetchPublicOrderStatus(token) {
    if (!token || typeof dbFirestore === 'undefined' || !dbFirestore) return null;
    try {
        const snap = await dbFirestore.collection('public_orders').doc(token).get();
        return snap.exists ? snap.data() : null;
    } catch (_) {
        return null;
    }
}

export async function syncPublicOrderState(budget) {
    if (!budget || !budget.PublicToken || typeof dbFirestore === 'undefined' || !dbFirestore) return;
    try {
        await dbFirestore.collection('public_orders').doc(budget.PublicToken).set({
            estadoCodigo: parseInt(budget.Estado || 1, 10),
            updatedAt: new Date().toISOString()
        }, { merge: true });
    } catch (_) {
        // Silent background sync
    }
}

function getTokenFromHash() {
    const hash = window.location.hash || '';
    const qIdx = hash.indexOf('?');
    if (qIdx === -1) return '';
    const params = new URLSearchParams(hash.slice(qIdx + 1));
    return (params.get('t') || params.get('token') || '').trim();
}

function formatMoney(n) {
    return `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function injectPublicPortalStyles() {
    if (document.getElementById('seguimiento-clay-styles')) return;
    const style = document.createElement('style');
    style.id = 'seguimiento-clay-styles';
    style.textContent = `
        :where(html, body, #app, .app-container, .main-content, #view-container, main):has(.seguimiento-clay) {
            background: #f5f2ec !important;
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
        }
        .seguimiento-clay {
            min-height: 100dvh;
            background:
                radial-gradient(circle at 12% 8%, rgba(40, 85, 214, 0.09), transparent 42%),
                radial-gradient(circle at 88% 18%, rgba(16, 185, 129, 0.08), transparent 38%),
                #f5f2ec;
            color: #182132;
            font-family: 'Outfit', system-ui, -apple-system, sans-serif;
            padding: 1rem 0.9rem 2.75rem;
            box-sizing: border-box;
        }
        .seg-shell {
            max-width: 720px;
            margin: 0 auto;
            display: flex;
            flex-direction: column;
            gap: 1rem;
        }
        .seg-card {
            background: #faf9f6;
            border: 1.5px solid rgba(255, 255, 255, 0.96);
            border-radius: 26px;
            padding: 1.25rem;
            box-shadow:
                0 18px 36px -18px rgba(24, 33, 50, 0.18),
                inset 0 4px 8px rgba(255, 255, 255, 0.96),
                inset 0 -4px 10px rgba(154, 165, 188, 0.22);
        }
        .seg-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.9rem;
            flex-wrap: wrap;
        }
        .seg-brand {
            display: flex;
            align-items: center;
            gap: 0.85rem;
            min-width: 0;
        }
        .seg-logo {
            width: 52px;
            height: 52px;
            border-radius: 16px;
            object-fit: cover;
            background: #eef1f7;
            box-shadow: 0 8px 18px -8px rgba(40, 85, 214, 0.35);
            flex-shrink: 0;
        }
        .seg-ws-name {
            margin: 0;
            font-size: 1.15rem;
            font-weight: 800;
            color: #182132;
            line-height: 1.2;
        }
        .seg-ws-sub {
            margin: 0.2rem 0 0;
            font-size: 0.82rem;
            color: #5a667a;
        }
        .seg-call-btn {
            display: inline-flex;
            align-items: center;
            gap: 0.45rem;
            padding: 0.55rem 0.95rem;
            border-radius: 999px;
            background: #e6f7ef;
            color: #0f7a53;
            font-weight: 700;
            font-size: 0.82rem;
            text-decoration: none;
            box-shadow:
                0 6px 14px -8px rgba(15, 122, 83, 0.35),
                inset 0 2px 4px rgba(255, 255, 255, 0.9);
        }
        .seg-vehicle-well {
            margin-top: 1rem;
            padding: 0.9rem 1rem;
            border-radius: 18px;
            background: #eef1f7;
            box-shadow:
                inset 0 2px 6px rgba(154, 165, 188, 0.28),
                inset 0 -2px 4px rgba(255, 255, 255, 0.85);
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
            gap: 0.7rem;
        }
        .seg-meta-label {
            display: block;
            font-size: 0.68rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            color: #6b778d;
        }
        .seg-meta-val {
            font-size: 0.92rem;
            font-weight: 700;
            color: #182132;
        }
        .seg-plate-pill {
            display: inline-block;
            padding: 0.16rem 0.6rem;
            border-radius: 10px;
            background: #2855d6;
            color: #fff;
            font-family: ui-monospace, monospace;
            font-size: 0.88rem;
            letter-spacing: 0.04em;
        }
        .seg-section-title {
            margin: 0 0 0.85rem;
            font-size: 1rem;
            font-weight: 800;
            color: #182132;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .seg-live-dot {
            display: inline-flex;
            align-items: center;
            gap: 0.4rem;
            font-size: 0.74rem;
            font-weight: 700;
            color: #0f7a53;
            background: #e6f7ef;
            padding: 0.25rem 0.65rem;
            border-radius: 999px;
        }
        .seg-live-dot::before {
            content: "";
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: #10b981;
            box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.25);
        }
        .seg-stepper {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 0.5rem;
        }
        .seg-step {
            display: flex;
            flex-direction: column;
            align-items: center;
            text-align: center;
            gap: 0.4rem;
            padding: 0.7rem 0.35rem;
            border-radius: 18px;
            background: #eef1f7;
            color: #7c889d;
            font-size: 0.74rem;
            font-weight: 700;
            box-shadow: inset 0 2px 5px rgba(154, 165, 188, 0.25);
        }
        .seg-step-icon {
            width: 34px;
            height: 34px;
            border-radius: 12px;
            display: grid;
            place-items: center;
            background: #faf9f6;
            color: #7c889d;
            font-size: 0.9rem;
            box-shadow: 0 4px 10px -4px rgba(24, 33, 50, 0.16);
        }
        .seg-step.is-done {
            background: #e6f7ef;
            color: #0f7a53;
            box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.9), 0 6px 14px -10px rgba(15, 122, 83, 0.35);
        }
        .seg-step.is-done .seg-step-icon {
            background: #10b981;
            color: #fff;
        }
        .seg-step.is-active {
            background: #e3ebff;
            color: #1e40af;
            box-shadow:
                0 10px 20px -12px rgba(40, 85, 214, 0.45),
                inset 0 2px 4px rgba(255, 255, 255, 0.95);
        }
        .seg-step.is-active .seg-step-icon {
            background: #2855d6;
            color: #fff;
        }
        .seg-traffic-pills {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 0.6rem;
            margin-bottom: 0.85rem;
        }
        .seg-pill {
            padding: 0.65rem 0.5rem;
            border-radius: 16px;
            text-align: center;
            font-weight: 800;
            font-size: 0.85rem;
        }
        .seg-pill span { display: block; font-size: 0.7rem; font-weight: 600; opacity: 0.85; }
        .seg-pill.ok { background: #e6f7ef; color: #0f7a53; }
        .seg-pill.rep { background: #fef3c7; color: #b45309; }
        .seg-pill.mal { background: #fee2e2; color: #b91c1c; }
        .seg-finding {
            display: flex;
            align-items: flex-start;
            gap: 0.6rem;
            padding: 0.65rem 0.8rem;
            border-radius: 14px;
            background: #eef1f7;
            margin-bottom: 0.45rem;
            font-size: 0.86rem;
        }
        .seg-finding-badge {
            flex-shrink: 0;
            padding: 0.15rem 0.5rem;
            border-radius: 8px;
            font-size: 0.7rem;
            font-weight: 800;
        }
        .seg-finding-badge.MAL { background: #dc2626; color: #fff; }
        .seg-finding-badge.REP { background: #d97706; color: #fff; }
        .seg-photos-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
            gap: 0.55rem;
            margin-top: 0.75rem;
        }
        .seg-photos-grid img {
            width: 100%;
            height: 92px;
            object-fit: cover;
            border-radius: 14px;
            cursor: pointer;
            box-shadow: 0 6px 14px -8px rgba(24, 33, 50, 0.25);
        }
        .seg-item-row {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            padding: 0.8rem 0.9rem;
            border-radius: 18px;
            background: #ffffff;
            border: 1.5px solid rgba(154, 165, 188, 0.2);
            margin-bottom: 0.55rem;
            transition: opacity 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
        }
        .seg-item-row.is-unchecked {
            opacity: 0.55;
            background: #eef1f7;
            text-decoration: line-through;
        }
        .seg-item-cb {
            width: 22px;
            height: 22px;
            accent-color: #2855d6;
            cursor: pointer;
            flex-shrink: 0;
        }
        .seg-item-info {
            flex: 1 1 auto;
            min-width: 0;
        }
        .seg-item-desc {
            font-size: 0.92rem;
            font-weight: 700;
            color: #182132;
            word-break: break-word;
        }
        .seg-item-sub {
            font-size: 0.76rem;
            color: #6b778d;
            margin-top: 0.15rem;
        }
        .seg-item-price {
            font-weight: 800;
            font-size: 0.95rem;
            color: #2855d6;
            white-space: nowrap;
        }
        .seg-totals-box {
            margin-top: 0.85rem;
            padding: 0.95rem 1.05rem;
            border-radius: 18px;
            background: #eef1f7;
            display: flex;
            flex-direction: column;
            gap: 0.35rem;
        }
        .seg-total-line {
            display: flex;
            justify-content: space-between;
            font-size: 0.88rem;
            color: #4b5563;
        }
        .seg-total-line.grand {
            margin-top: 0.3rem;
            padding-top: 0.45rem;
            border-top: 1px dashed rgba(154, 165, 188, 0.45);
            font-size: 1.15rem;
            font-weight: 800;
            color: #182132;
        }
        .seg-input {
            width: 100%;
            box-sizing: border-box;
            padding: 0.72rem 0.95rem;
            border-radius: 15px;
            border: 1.5px solid rgba(154, 165, 188, 0.3);
            background: #eef1f7;
            color: #182132;
            font-family: inherit;
            font-size: 0.95rem;
            box-shadow: inset 0 2px 5px rgba(154, 165, 188, 0.25);
        }
        .seg-input:focus {
            outline: none;
            border-color: #2855d6;
            background: #fff;
            box-shadow: 0 0 0 3px rgba(40, 85, 214, 0.16);
        }
        .seg-sig-wrap {
            position: relative;
            border-radius: 18px;
            background: #ffffff;
            border: 2px dashed rgba(40, 85, 214, 0.35);
            overflow: hidden;
            touch-action: none;
        }
        .seg-sig-canvas {
            width: 100%;
            height: 165px;
            display: block;
            cursor: crosshair;
            touch-action: none;
        }
        .seg-sig-placeholder {
            position: absolute;
            inset: 0;
            display: grid;
            place-items: center;
            pointer-events: none;
            color: #9aa5bc;
            font-size: 0.88rem;
            font-weight: 600;
        }
        .seg-btn-primary {
            width: 100%;
            min-block-size: 50px;
            border: none;
            border-radius: 18px;
            background: #2855d6;
            color: #ffffff;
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
        .seg-btn-primary:disabled {
            opacity: 0.6;
            cursor: not-allowed;
        }
        .seg-btn-secondary {
            border: none;
            border-radius: 14px;
            padding: 0.6rem 0.95rem;
            background: #eef1f7;
            color: #4b5563;
            font-family: inherit;
            font-size: 0.86rem;
            font-weight: 700;
            cursor: pointer;
        }
        .seg-btn-decline {
            width: 100%;
            margin-top: 0.55rem;
            padding: 0.65rem;
            border-radius: 15px;
            border: 1.5px solid rgba(220, 38, 38, 0.28);
            background: #fff5f5;
            color: #b91c1c;
            font-family: inherit;
            font-size: 0.88rem;
            font-weight: 700;
            cursor: pointer;
        }
        .seg-decision-banner {
            padding: 1rem 1.1rem;
            border-radius: 20px;
            display: flex;
            flex-direction: column;
            gap: 0.6rem;
        }
        .seg-decision-banner.approved,
        .seg-decision-banner.partial {
            background: #e6f7ef;
            color: #0f7a53;
            border: 1.5px solid rgba(16, 185, 129, 0.35);
        }
        .seg-decision-banner.declined {
            background: #fee2e2;
            color: #b91c1c;
            border: 1.5px solid rgba(220, 38, 38, 0.3);
        }
        .seg-footer {
            text-align: center;
            font-size: 0.78rem;
            color: #7c889d;
            margin-top: 0.5rem;
        }
        @media (max-width: 520px) {
            .seg-stepper { grid-template-columns: repeat(2, 1fr); }
            .seg-card { padding: 1rem; border-radius: 22px; }
        }
    `;
    document.head.appendChild(style);
}

let _activePublicUnsub = null;

export function renderSeguimientoPublico(container) {
    injectPublicPortalStyles();

    if (typeof _activePublicUnsub === 'function') {
        _activePublicUnsub();
        _activePublicUnsub = null;
    }

    const token = getTokenFromHash();
    if (!token) {
        container.innerHTML = `
            <div class="seguimiento-clay">
                <div class="seg-shell">
                    <div class="seg-card" style="text-align:center; padding: 2.5rem 1.25rem;">
                        <img src="assets/mecanic-os-icon.png" alt="Mecanic OS" class="seg-logo" style="margin: 0 auto 0.85rem;">
                        <h2 style="margin:0 0 0.5rem; font-size:1.25rem;">Enlace de seguimiento incompleto</h2>
                        <p style="margin:0; color:#5a667a; font-size:0.92rem;">Solicita nuevamente el enlace de tu vehículo al taller para ver el estado y tu presupuesto.</p>
                    </div>
                </div>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="seguimiento-clay">
            <div class="seg-shell">
                <div class="seg-card" style="text-align:center; padding: 2.5rem 1.25rem;">
                    <i class="fa-solid fa-spinner fa-spin" style="font-size:2rem; color:#2855d6; margin-bottom:0.75rem;"></i>
                    <p style="margin:0; color:#5a667a; font-weight:600;">Cargando información de tu vehículo en vivo...</p>
                </div>
            </div>
        </div>
    `;

    if (typeof dbFirestore === 'undefined' || !dbFirestore) {
        container.innerHTML = `
            <div class="seguimiento-clay">
                <div class="seg-shell">
                    <div class="seg-card" style="text-align:center; padding: 2rem;">
                        <h2 style="margin:0 0 0.5rem;">Sin conexión al servidor</h2>
                        <p style="margin:0; color:#5a667a;">No pudimos conectar con el servicio en la nube. Recarga la página en unos segundos.</p>
                    </div>
                </div>
            </div>
        `;
        return;
    }

    const docRef = dbFirestore.collection('public_orders').doc(token);
    let selectedKeys = null;
    const pinSessionKey = `seg_pin_ok_${token}`;
    let verifiedPin = '';
    try {
        verifiedPin = sessionStorage.getItem(pinSessionKey) || '';
    } catch (_) { verifiedPin = ''; }

    function isExpiredData(data) {
        if (!data) return false;
        if (data.expiresAt && typeof data.expiresAt.toMillis === 'function') {
            return Date.now() > data.expiresAt.toMillis();
        }
        if (data.expiresAtIso) {
            return Date.now() > new Date(data.expiresAtIso).getTime();
        }
        return false;
    }

    function renderExpiredState() {
        container.innerHTML = `
            <div class="seguimiento-clay">
                <div class="seg-shell">
                    <div class="seg-card" style="text-align:center; padding: 2.5rem 1.25rem;">
                        <img src="assets/mecanic-os-icon.png" alt="Mecanic OS" class="seg-logo" style="margin: 0 auto 0.85rem;">
                        <h2 style="margin:0 0 0.5rem; font-size:1.25rem;">Este enlace ha vencido</h2>
                        <p style="margin:0; color:#5a667a; font-size:0.92rem;">Por seguridad, los enlaces de seguimiento tienen una vigencia de 7 días. Solicita un enlace actualizado al taller.</p>
                    </div>
                </div>
            </div>
        `;
    }

    function renderPinGate(data) {
        const ws = data.workshop || {};
        const logoSrc = ws.logo || 'assets/mecanic-os-icon.png';
        container.innerHTML = `
            <div class="seguimiento-clay">
                <div class="seg-shell" style="max-width: 440px; padding-top: 2rem;">
                    <div class="seg-card" style="text-align:center; padding: 2rem 1.35rem;">
                        <img src="${logoSrc}" alt="${escapeHtml(ws.nombre || 'Taller')}" class="seg-logo" style="margin: 0 auto 0.9rem; width: 60px; height: 60px;">
                        <h1 class="seg-ws-name" style="margin-bottom:0.25rem;">${escapeHtml(ws.nombre || 'Taller Mecánico')}</h1>
                        <p style="margin:0 0 1.25rem; color:#5a667a; font-size:0.88rem;">
                            <i class="fa-solid fa-shield-halved" style="color:#2855d6;"></i> Verificación de seguridad
                        </p>
                        <label for="seg-pin-input" class="seg-meta-label" style="margin-bottom:0.5rem; text-align:left;">
                            Ingresa los últimos 4 dígitos de tu teléfono
                        </label>
                        <input
                            id="seg-pin-input"
                            class="seg-input"
                            type="tel"
                            inputmode="numeric"
                            pattern="[0-9]*"
                            maxlength="4"
                            autocomplete="one-time-code"
                            placeholder="••••"
                            style="text-align:center; font-size:1.55rem; letter-spacing:0.45em; font-weight:800; margin-bottom:0.85rem;"
                        >
                        <button type="button" id="seg-pin-submit" class="seg-btn-primary">
                            <i class="fa-solid fa-lock-open"></i> Ver estado y presupuesto
                        </button>
                        <p id="seg-pin-error" style="display:none; margin:0.7rem 0 0; color:#dc2626; font-size:0.84rem; font-weight:700;"></p>
                    </div>
                    <div class="seg-footer">
                        Enlace protegido · <strong>Mecanic OS</strong>
                    </div>
                </div>
            </div>
        `;

        const input = document.getElementById('seg-pin-input');
        const btn = document.getElementById('seg-pin-submit');
        const errEl = document.getElementById('seg-pin-error');
        if (input) input.focus();

        const attemptUnlock = () => {
            const digits = String(input?.value || '').replace(/\D/g, '').slice(0, 4);
            if (digits.length !== 4) {
                if (errEl) {
                    errEl.textContent = 'Ingresa los 4 últimos dígitos de tu teléfono.';
                    errEl.style.display = 'block';
                }
                return;
            }
            if (digits === String(data.pinLast4 || '')) {
                verifiedPin = digits;
                try { sessionStorage.setItem(pinSessionKey, digits); } catch (_) {}
                renderOrder(data);
            } else {
                if (errEl) {
                    errEl.textContent = 'Los dígitos no coinciden con el teléfono registrado.';
                    errEl.style.display = 'block';
                }
                if (input) {
                    input.value = '';
                    input.focus();
                }
            }
        };

        if (btn) btn.addEventListener('click', attemptUnlock);
        if (input) {
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    attemptUnlock();
                }
            });
            input.addEventListener('input', () => {
                input.value = input.value.replace(/\D/g, '').slice(0, 4);
                if (errEl) errEl.style.display = 'none';
            });
        }
    }

    function renderOrder(data) {
        if (isExpiredData(data)) {
            renderExpiredState();
            return;
        }
        if (data.requirePin && verifiedPin !== String(data.pinLast4 || '')) {
            renderPinGate(data);
            return;
        }
        const estadoInfo = mapEstadoInfo(data.estadoCodigo);
        const ws = data.workshop || {};
        const veh = data.vehiculo || {};
        const cli = data.cliente || {};
        const items = Array.isArray(data.items) ? data.items : [];
        const insp = data.inspeccion21 || null;
        const isPendingDecision = (data.clientDecision || 'pending') === 'pending' && estadoInfo.code !== 4 && estadoInfo.code !== 3;

        if (!selectedKeys) {
            if (Array.isArray(data.approvedItemKeys) && data.approvedItemKeys.length > 0) {
                selectedKeys = new Set(data.approvedItemKeys);
            } else {
                selectedKeys = new Set(items.map(it => it.key));
            }
        }

        const wsPhoneClean = String(ws.telefono || '').replace(/\D/g, '');
        const wsWaPhone = wsPhoneClean.length === 8 ? `503${wsPhoneClean}` : wsPhoneClean;
        const logoSrc = ws.logo || 'assets/mecanic-os-icon.png';

        const steps = [
            { num: 1, icon: 'fa-clipboard-check', label: 'Diagnóstico' },
            { num: 2, icon: 'fa-wrench', label: 'En Reparación' },
            { num: 3, icon: 'fa-circle-check', label: 'Listo' },
            { num: 4, icon: 'fa-car-side', label: 'Entregado' }
        ];

        const stepperHtml = estadoInfo.code === 4
            ? `<div class="seg-decision-banner declined"><strong><i class="fa-solid fa-ban"></i> Esta orden/presupuesto fue anulada por el taller.</strong></div>`
            : `<div class="seg-stepper">${steps.map(s => {
                const cls = estadoInfo.step > s.num ? 'is-done' : (estadoInfo.step === s.num ? 'is-active' : '');
                return `
                    <div class="seg-step ${cls}">
                        <div class="seg-step-icon"><i class="fa-solid ${s.icon}"></i></div>
                        <span>${s.label}</span>
                    </div>
                `;
            }).join('')}</div>`;

        const inspHtml = insp ? `
            <div class="seg-card">
                <h3 class="seg-section-title">
                    <span><i class="fa-solid fa-traffic-light" style="color:#2855d6;"></i> Inspección de 21 Puntos</span>
                    ${insp.fecha ? `<span style="font-size:0.76rem; color:#6b778d; font-weight:600;">${escapeHtml(insp.fecha)}</span>` : ''}
                </h3>
                <div class="seg-traffic-pills">
                    <div class="seg-pill ok">${insp.okCount || 0}<span>En buen estado</span></div>
                    <div class="seg-pill rep">${insp.repCount || 0}<span>Revisar pronto</span></div>
                    <div class="seg-pill mal">${insp.malCount || 0}<span>Atención urgente</span></div>
                </div>
                ${insp.fallasReportadas ? `<p style="margin:0 0 0.65rem; font-size:0.86rem; color:#4b5563;"><strong>Motivo de visita:</strong> ${escapeHtml(insp.fallasReportadas)}</p>` : ''}
                ${(insp.findings || []).length > 0
                    ? insp.findings.map(f => `
                        <div class="seg-finding">
                            <span class="seg-finding-badge ${escapeHtml(f.estado)}">${f.estado === 'MAL' ? 'URGENTE' : 'REVISAR'}</span>
                            <div>
                                <strong>${escapeHtml(f.punto)}</strong>
                                ${f.obs ? `<div style="color:#5a667a; font-size:0.8rem; margin-top:0.15rem;">${escapeHtml(f.obs)}</div>` : ''}
                            </div>
                        </div>
                    `).join('')
                    : `<p style="margin:0; font-size:0.86rem; color:#0f7a53; font-weight:600;"><i class="fa-solid fa-check-circle"></i> Sin hallazgos críticos reportados.</p>`
                }
                ${(insp.fotos || []).length > 0
                    ? `<div class="seg-photos-grid">${insp.fotos.map(src => `<img src="${src}" alt="Evidencia del vehículo" onclick="window.open(this.src,'_blank')">`).join('')}</div>`
                    : ''
                }
            </div>
        ` : '';

        const itemsHtml = items.length > 0
            ? items.map(it => {
                const checked = selectedKeys.has(it.key);
                const badge = it.tipo === 'mo' ? 'Mano de obra' : 'Repuesto';
                return `
                    <label class="seg-item-row ${checked ? '' : 'is-unchecked'}" data-item-key="${escapeHtml(it.key)}">
                        ${isPendingDecision
                            ? `<input type="checkbox" class="seg-item-cb" data-key="${escapeHtml(it.key)}" ${checked ? 'checked' : ''}>`
                            : `<i class="fa-solid ${checked ? 'fa-circle-check' : 'fa-circle-xmark'}" style="font-size:1.15rem; color:${checked ? '#10b981' : '#9ca3af'};"></i>`
                        }
                        <div class="seg-item-info">
                            <div class="seg-item-desc">${escapeHtml(it.descripcion)}</div>
                            <div class="seg-item-sub">${badge} · Cant: ${it.cantidad} × ${formatMoney(it.precioUnitario)}</div>
                        </div>
                        <div class="seg-item-price">${formatMoney(it.subtotal)}</div>
                    </label>
                `;
            }).join('')
            : `<p style="margin:0; color:#5a667a; font-size:0.9rem;">El taller aún está detallando los ítems de tu presupuesto.</p>`;

        const decisionSectionHtml = isPendingDecision
            ? `
                <div class="seg-card" id="seg-approval-card">
                    <h3 class="seg-section-title">
                        <span><i class="fa-solid fa-pen-nib" style="color:#2855d6;"></i> Aprobación y Firma Digital</span>
                    </h3>
                    <p style="margin:0 0 0.85rem; font-size:0.86rem; color:#5a667a;">
                        Marca arriba los trabajos que deseas autorizar, escribe tu nombre y firma con tu dedo o mouse.
                    </p>
                    <div style="margin-bottom:0.75rem;">
                        <label for="seg-signer-name" class="seg-meta-label" style="margin-bottom:0.35rem;">Tu Nombre Completo</label>
                        <input id="seg-signer-name" class="seg-input" type="text" value="${escapeHtml(cli.nombre || '')}" placeholder="Ej: Carlos Méndez">
                    </div>
                    <div style="margin-bottom:0.75rem;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.35rem;">
                            <span class="seg-meta-label">Firma aquí</span>
                            <button type="button" id="seg-clear-sig" class="seg-btn-secondary" style="padding:0.3rem 0.65rem; font-size:0.76rem;">Limpiar</button>
                        </div>
                        <div class="seg-sig-wrap">
                            <canvas id="seg-sig-canvas" class="seg-sig-canvas"></canvas>
                            <div id="seg-sig-placeholder" class="seg-sig-placeholder">Dibuja tu firma aquí</div>
                        </div>
                    </div>
                    <div style="margin-bottom:0.95rem;">
                        <label for="seg-comments" class="seg-meta-label" style="margin-bottom:0.35rem;">Comentarios para el taller (opcional)</label>
                        <input id="seg-comments" class="seg-input" type="text" placeholder="Ej: Avísenme antes de las 4pm">
                    </div>
                    <button type="button" id="seg-btn-approve" class="seg-btn-primary">
                        <i class="fa-solid fa-check-double"></i> Aprobar y Firmar Presupuesto
                    </button>
                    <button type="button" id="seg-btn-decline" class="seg-btn-decline">
                        Posponer / No aprobar por ahora
                    </button>
                    <p id="seg-form-error" style="display:none; margin:0.65rem 0 0; color:#dc2626; font-size:0.84rem; font-weight:700; text-align:center;"></p>
                </div>
            `
            : (data.clientDecision && data.clientDecision !== 'pending'
                ? `
                    <div class="seg-card">
                        <div class="seg-decision-banner ${escapeHtml(data.clientDecision)}">
                            <strong style="font-size:1rem;">
                                <i class="fa-solid ${data.clientDecision === 'declined' ? 'fa-clock' : 'fa-circle-check'}"></i>
                                ${data.clientDecision === 'declined'
                                    ? 'Presupuesto pospuesto por el cliente'
                                    : (data.clientDecision === 'partial' ? 'Presupuesto aprobado parcialmente' : 'Presupuesto aprobado y firmado')
                                }
                            </strong>
                            ${data.clientSignatureName ? `<span style="font-size:0.86rem;">Firmado por: <strong>${escapeHtml(data.clientSignatureName)}</strong></span>` : ''}
                            ${data.clientDecidedAt ? `<span style="font-size:0.78rem; opacity:0.85;">Fecha: ${new Date(data.clientDecidedAt).toLocaleString('es-SV')}</span>` : ''}
                            ${data.clientComments ? `<span style="font-size:0.84rem;">Nota: "${escapeHtml(data.clientComments)}"</span>` : ''}
                            ${data.clientSignature ? `<img src="${data.clientSignature}" alt="Firma del cliente" style="max-height:110px; max-width:260px; background:#fff; border-radius:12px; padding:0.4rem; border:1px solid rgba(0,0,0,0.08);">` : ''}
                        </div>
                    </div>
                `
                : '');

        container.innerHTML = `
            <div class="seguimiento-clay">
                <div class="seg-shell">
                    <div class="seg-card">
                        <div class="seg-header">
                            <div class="seg-brand">
                                <img src="${logoSrc}" alt="${escapeHtml(ws.nombre || 'Taller')}" class="seg-logo">
                                <div style="min-width:0;">
                                    <h1 class="seg-ws-name">${escapeHtml(ws.nombre || 'Taller Mecánico')}</h1>
                                    <p class="seg-ws-sub">Orden ${escapeHtml(data.correlativo ? `#${data.correlativo}` : data.budgetId || '')}${ws.direccion ? ` · ${escapeHtml(ws.direccion)}` : ''}</p>
                                </div>
                            </div>
                            ${wsWaPhone ? `<a class="seg-call-btn" href="https://wa.me/${wsWaPhone}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp"></i> Escribir al taller</a>` : ''}
                        </div>

                        <div class="seg-vehicle-well">
                            <div>
                                <span class="seg-meta-label">Placa</span>
                                <span class="seg-plate-pill">${escapeHtml(veh.placas || 'N/A')}</span>
                            </div>
                            <div>
                                <span class="seg-meta-label">Vehículo</span>
                                <span class="seg-meta-val">${escapeHtml([veh.marca, veh.modelo, veh.anio].filter(Boolean).join(' ') || 'Vehículo')}</span>
                            </div>
                            <div>
                                <span class="seg-meta-label">Cliente</span>
                                <span class="seg-meta-val">${escapeHtml(cli.nombre || 'Cliente')}</span>
                            </div>
                            ${veh.kilometraje ? `<div><span class="seg-meta-label">Odómetro</span><span class="seg-meta-val">${escapeHtml(String(veh.kilometraje))} Km</span></div>` : ''}
                        </div>
                    </div>

                    <div class="seg-card">
                        <h3 class="seg-section-title">
                            <span><i class="fa-solid fa-route" style="color:#2855d6;"></i> Estado en Vivo</span>
                            <span class="seg-live-dot">${escapeHtml(estadoInfo.label)}</span>
                        </h3>
                        ${stepperHtml}
                    </div>

                    ${inspHtml}

                    <div class="seg-card">
                        <h3 class="seg-section-title">
                            <span><i class="fa-solid fa-file-invoice-dollar" style="color:#2855d6;"></i> Detalle del Presupuesto</span>
                            <span style="font-size:0.78rem; color:#6b778d; font-weight:600;">${items.length} ítem(s)</span>
                        </h3>
                        <div id="seg-items-list">${itemsHtml}</div>
                        <div class="seg-totals-box" id="seg-totals-box"></div>
                    </div>

                    ${decisionSectionHtml}

                    <div class="seg-footer">
                        Seguimiento en vivo impulsado por <strong>Mecanic OS</strong> · Una Marca de Grupo Kode
                    </div>
                </div>
            </div>
        `;

        // Recalculate approved totals dynamically
        function computeSelectedTotal() {
            const approvedSum = items
                .filter(it => selectedKeys.has(it.key))
                .reduce((s, it) => s + (Number(it.subtotal) || 0), 0);
            const taxRate = Number(data.taxRate || 0);
            const preciosConIva = data.preciosConIva === true;
            let subtotal = approvedSum;
            let iva = 0;
            let total = approvedSum;
            if (!preciosConIva && taxRate > 0) {
                iva = Number((approvedSum * taxRate).toFixed(2));
                total = Number((approvedSum + iva).toFixed(2));
            } else if (preciosConIva && taxRate > 0) {
                subtotal = Number((approvedSum / (1 + taxRate)).toFixed(2));
                iva = Number((approvedSum - subtotal).toFixed(2));
                total = Number(approvedSum.toFixed(2));
            }
            return { subtotal, iva, total };
        }

        function refreshTotalsUI() {
            const box = document.getElementById('seg-totals-box');
            if (!box) return;
            const { subtotal, iva, total } = computeSelectedTotal();
            const showIva = (Number(data.taxRate || 0) > 0);
            box.innerHTML = `
                ${showIva ? `<div class="seg-total-line"><span>Subtotal seleccionado</span><span>${formatMoney(subtotal)}</span></div>` : ''}
                ${showIva ? `<div class="seg-total-line"><span>IVA (${Math.round((data.taxRate || 0.13) * 100)}%)</span><span>${formatMoney(iva)}</span></div>` : ''}
                <div class="seg-total-line grand">
                    <span>${isPendingDecision ? 'Total a aprobar' : 'Total'}</span>
                    <span style="color:#2855d6;">${formatMoney(items.length > 0 ? total : (data.grandTotal || 0))}</span>
                </div>
            `;
        }
        refreshTotalsUI();

        // Bind item checkboxes
        container.querySelectorAll('.seg-item-cb').forEach(cb => {
            cb.addEventListener('change', () => {
                const key = cb.getAttribute('data-key');
                const row = cb.closest('.seg-item-row');
                if (cb.checked) {
                    selectedKeys.add(key);
                    if (row) row.classList.remove('is-unchecked');
                } else {
                    selectedKeys.delete(key);
                    if (row) row.classList.add('is-unchecked');
                }
                refreshTotalsUI();
            });
        });

        // Signature pad + submission handlers
        if (isPendingDecision) {
            const canvas = document.getElementById('seg-sig-canvas');
            const placeholder = document.getElementById('seg-sig-placeholder');
            const clearBtn = document.getElementById('seg-clear-sig');
            const approveBtn = document.getElementById('seg-btn-approve');
            const declineBtn = document.getElementById('seg-btn-decline');
            const errorEl = document.getElementById('seg-form-error');

            let hasInk = false;
            let drawing = false;
            let ctx = null;

            if (canvas) {
                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                const rect = canvas.getBoundingClientRect();
                canvas.width = Math.max(300, Math.floor(rect.width * dpr));
                canvas.height = Math.floor(165 * dpr);
                ctx = canvas.getContext('2d');
                ctx.scale(dpr, dpr);
                ctx.lineWidth = 2.6;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.strokeStyle = '#182132';

                const getPos = (e) => {
                    const r = canvas.getBoundingClientRect();
                    return { x: e.clientX - r.left, y: e.clientY - r.top };
                };

                canvas.addEventListener('pointerdown', (e) => {
                    drawing = true;
                    canvas.setPointerCapture(e.pointerId);
                    const p = getPos(e);
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    hasInk = true;
                    if (placeholder) placeholder.style.display = 'none';
                });
                canvas.addEventListener('pointermove', (e) => {
                    if (!drawing) return;
                    const p = getPos(e);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                });
                const endDraw = () => { drawing = false; };
                canvas.addEventListener('pointerup', endDraw);
                canvas.addEventListener('pointercancel', endDraw);

                if (clearBtn) {
                    clearBtn.addEventListener('click', () => {
                        ctx.clearRect(0, 0, canvas.width, canvas.height);
                        hasInk = false;
                        if (placeholder) placeholder.style.display = 'grid';
                    });
                }
            }

            const showErr = (msg) => {
                if (!errorEl) return;
                errorEl.textContent = msg;
                errorEl.style.display = 'block';
            };

            if (approveBtn) {
                approveBtn.addEventListener('click', async () => {
                    const signerName = (document.getElementById('seg-signer-name')?.value || '').trim();
                    const comments = (document.getElementById('seg-comments')?.value || '').trim();
                    if (items.length > 0 && selectedKeys.size === 0) {
                        showErr('Selecciona al menos un ítem para aprobar, o usa el botón de posponer.');
                        return;
                    }
                    if (!signerName) {
                        showErr('Por favor escribe tu nombre completo.');
                        return;
                    }
                    if (!hasInk) {
                        showErr('Por favor dibuja tu firma en el recuadro antes de aprobar.');
                        return;
                    }

                    approveBtn.disabled = true;
                    approveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando aprobación...';
                    try {
                        const approvedKeys = items.filter(it => selectedKeys.has(it.key)).map(it => it.key);
                        const declinedKeys = items.filter(it => !selectedKeys.has(it.key)).map(it => it.key);
                        const decision = declinedKeys.length > 0 ? 'partial' : 'approved';
                        const { total } = computeSelectedTotal();
                        const signatureData = canvas ? canvas.toDataURL('image/png') : '';

                        const updatePayload = {
                            clientDecision: decision,
                            approvedItemKeys: approvedKeys,
                            declinedItemKeys: declinedKeys,
                            approvedTotal: items.length > 0 ? total : (data.grandTotal || 0),
                            clientSignature: signatureData,
                            clientSignatureName: signerName,
                            clientComments: comments,
                            clientDecidedAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString()
                        };
                        if (data.requirePin) {
                            updatePayload.clientPinCheck = verifiedPin;
                        }
                        await docRef.update(updatePayload);
                    } catch (err) {
                        approveBtn.disabled = false;
                        approveBtn.innerHTML = '<i class="fa-solid fa-check-double"></i> Aprobar y Firmar Presupuesto';
                        showErr('No se pudo guardar tu aprobación. Verifica tu internet e inténtalo de nuevo.');
                        console.error('Public approval error:', err);
                    }
                });
            }

            if (declineBtn) {
                declineBtn.addEventListener('click', async () => {
                    if (!confirm('¿Deseas posponer este presupuesto por ahora?')) return;
                    const signerName = (document.getElementById('seg-signer-name')?.value || '').trim();
                    const comments = (document.getElementById('seg-comments')?.value || '').trim();
                    declineBtn.disabled = true;
                    try {
                        const declinePayload = {
                            clientDecision: 'declined',
                            approvedItemKeys: [],
                            declinedItemKeys: items.map(it => it.key),
                            approvedTotal: 0,
                            clientSignature: '',
                            clientSignatureName: signerName || (cli.nombre || 'Cliente'),
                            clientComments: comments,
                            clientDecidedAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString()
                        };
                        if (data.requirePin) {
                            declinePayload.clientPinCheck = verifiedPin;
                        }
                        await docRef.update(declinePayload);
                    } catch (err) {
                        declineBtn.disabled = false;
                        showErr('No se pudo registrar tu respuesta. Intenta nuevamente.');
                        console.error('Public decline error:', err);
                    }
                });
            }
        }
    }

    _activePublicUnsub = docRef.onSnapshot((snap) => {
        if (!snap.exists) {
            container.innerHTML = `
                <div class="seguimiento-clay">
                    <div class="seg-shell">
                        <div class="seg-card" style="text-align:center; padding: 2.5rem 1.25rem;">
                            <img src="assets/mecanic-os-icon.png" alt="Mecanic OS" class="seg-logo" style="margin: 0 auto 0.85rem;">
                            <h2 style="margin:0 0 0.5rem; font-size:1.2rem;">Orden no encontrada</h2>
                            <p style="margin:0; color:#5a667a; font-size:0.9rem;">Este enlace ya no está disponible o el presupuesto fue eliminado.</p>
                        </div>
                    </div>
                </div>
            `;
            return;
        }
        renderOrder(snap.data());
    }, (err) => {
        console.error('Error escuchando public_orders:', err);
        if (err && (err.code === 'permission-denied' || String(err.message || '').includes('permission'))) {
            renderExpiredState();
            return;
        }
        container.innerHTML = `
            <div class="seguimiento-clay">
                <div class="seg-shell">
                    <div class="seg-card" style="text-align:center; padding: 2rem;">
                        <h2 style="margin:0 0 0.5rem;">No pudimos cargar tu orden</h2>
                        <p style="margin:0; color:#5a667a;">Verifica tu conexión e intenta recargar la página.</p>
                    </div>
                </div>
            </div>
        `;
    });
}
