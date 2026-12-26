/**
 * Mecanic OS - Dashboard View Module
 */

import { saveDatabase } from '../../app.js?v=103';

const DASHBOARD_CLAY_STYLES = `
    .dashboard-clay {
        --clay-surface: #faf9f6;
        --clay-surface-pure: #ffffff;
        --clay-well: #e4e8f0;
        --clay-ink: #182132;
        --clay-ink-soft: #465266;
        --clay-ink-muted: #5a667a;
        --clay-border: rgba(255, 255, 255, 0.92);
        --clay-line: rgba(24, 33, 50, 0.08);

        --clay-cobalt: #2855d6;
        --clay-cobalt-soft: #e6edfc;
        --clay-cobalt-ink: #1d40a8;
        --clay-emerald: #15803d;
        --clay-emerald-soft: #e4f4eb;
        --clay-emerald-ink: #115e30;
        --clay-terracotta: #d45525;
        --clay-terracotta-soft: #fbece5;
        --clay-amber: #b45309;
        --clay-amber-soft: #faefd9;
        --clay-plum: #6d3ec4;
        --clay-plum-soft: #efe9fb;
        --clay-teal: #0f766e;
        --clay-teal-soft: #e2f3f1;
        --clay-rose: #be2b3c;
        --clay-rose-soft: #f9e8ea;

        --clay-shadow-sm:
            0 10px 20px -10px rgba(24, 33, 50, 0.16),
            0 4px 8px -4px rgba(24, 33, 50, 0.08),
            inset 0 4px 8px rgba(255, 255, 255, 0.94),
            inset 0 -5px 10px rgba(154, 165, 188, 0.24);
        --clay-shadow-md:
            0 18px 34px -14px rgba(24, 33, 50, 0.16),
            0 6px 14px -6px rgba(24, 33, 50, 0.08),
            inset 0 6px 12px rgba(255, 255, 255, 0.96),
            inset 0 -8px 14px rgba(152, 163, 186, 0.25);
        --clay-shadow-well:
            inset 0 5px 10px rgba(132, 145, 170, 0.24),
            inset 0 -4px 8px rgba(255, 255, 255, 0.86);

        color: var(--clay-ink);
        display: flex;
        flex-direction: column;
        gap: 1.75rem;
        padding-block-end: 2rem;
    }

    .dashboard-clay .dc-card {
        background: var(--clay-surface);
        border: 1px solid var(--clay-border);
        border-radius: 26px;
        corner-shape: squircle;
        box-shadow: var(--clay-shadow-md);
    }

    .dashboard-clay .dc-well {
        background: var(--clay-well);
        border: 1px solid rgba(255, 255, 255, 0.65);
        border-radius: 22px;
        corner-shape: squircle;
        box-shadow: var(--clay-shadow-well);
    }

    .dashboard-clay .dc-tile {
        inline-size: 52px;
        block-size: 52px;
        border-radius: 18px;
        corner-shape: squircle;
        display: grid;
        place-items: center;
        font-size: 1.3rem;
        flex-shrink: 0;
        box-shadow:
            0 10px 18px -8px rgba(24, 33, 50, 0.22),
            inset 0 4px 7px rgba(255, 255, 255, 0.78),
            inset 0 -5px 9px rgba(24, 33, 50, 0.14);
    }

    .dashboard-clay .dc-tile--lg {
        inline-size: 62px;
        block-size: 62px;
        border-radius: 20px;
        font-size: 1.55rem;
    }

    .dashboard-clay .dc-tile--cobalt { background: var(--clay-cobalt-soft); color: var(--clay-cobalt); }
    .dashboard-clay .dc-tile--emerald { background: var(--clay-emerald-soft); color: var(--clay-emerald); }
    .dashboard-clay .dc-tile--teal { background: var(--clay-teal-soft); color: var(--clay-teal); }
    .dashboard-clay .dc-tile--amber { background: var(--clay-amber-soft); color: var(--clay-amber); }
    .dashboard-clay .dc-tile--plum { background: var(--clay-plum-soft); color: var(--clay-plum); }
    .dashboard-clay .dc-tile--terracotta { background: var(--clay-terracotta-soft); color: var(--clay-terracotta); }
    .dashboard-clay .dc-tile--rose { background: var(--clay-rose-soft); color: var(--clay-rose); }

    /* KPI Row */
    .dashboard-clay .dc-kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
        gap: 1.15rem;
    }

    .dashboard-clay .dc-kpi-card {
        padding: 1.35rem 1.4rem;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.9rem;
    }

    .dashboard-clay .dc-kpi-card--emerald {
        background: linear-gradient(155deg, #ffffff 0%, #eaf6ef 100%);
    }

    .dashboard-clay .dc-kpi-card--rose {
        background: linear-gradient(155deg, #ffffff 0%, #f9ecee 100%);
    }

    .dashboard-clay .dc-kpi-label {
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--clay-ink-muted);
        display: block;
    }

    .dashboard-clay .dc-kpi-value {
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: clamp(1.65rem, 1.35rem + 0.9vw, 2.05rem);
        font-weight: 800;
        line-height: 1.15;
        color: var(--clay-ink);
        display: block;
        margin-block: 0.25rem 0.55rem;
    }

    .dashboard-clay .dc-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 0.22rem 0.65rem;
        border-radius: 999px;
        font-size: 0.74rem;
        font-weight: 700;
        box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.75);
    }

    .dashboard-clay .dc-pill--cobalt { background: var(--clay-cobalt-soft); color: var(--clay-cobalt-ink); }
    .dashboard-clay .dc-pill--teal { background: var(--clay-teal-soft); color: var(--clay-teal); }
    .dashboard-clay .dc-pill--emerald { background: var(--clay-emerald-soft); color: var(--clay-emerald-ink); }
    .dashboard-clay .dc-pill--amber { background: var(--clay-amber-soft); color: var(--clay-amber); }
    .dashboard-clay .dc-pill--rose { background: var(--clay-rose-soft); color: var(--clay-rose); }

    /* App Launcher Grid */
    .dashboard-clay .dc-section-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-block-end: 0.85rem;
        padding-inline: 0.25rem;
    }

    .dashboard-clay .dc-section-title {
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: 1.15rem;
        font-weight: 800;
        color: var(--clay-ink);
        margin: 0;
    }

    .dashboard-clay .dc-section-hint {
        font-size: 0.82rem;
        color: var(--clay-ink-muted);
        font-weight: 500;
    }

    .dashboard-clay .dc-launcher-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 168px), 1fr));
        gap: 1rem;
    }

    .dashboard-clay .dc-app-tile {
        background: var(--clay-surface);
        border: 1px solid var(--clay-border);
        border-radius: 26px;
        corner-shape: squircle;
        box-shadow: var(--clay-shadow-sm);
        padding: 1.35rem 1rem 1.2rem 1rem;
        text-decoration: none;
        color: var(--clay-ink);
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 0.75rem;
        transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease, background-color 0.2s ease;
    }

    .dashboard-clay .dc-app-tile:hover {
        transform: translateY(-4px);
        background: #ffffff;
        box-shadow: var(--clay-shadow-md);
    }

    .dashboard-clay .dc-app-tile:active {
        transform: translateY(1px) scale(0.985);
    }

    .dashboard-clay .dc-app-tile:focus-visible {
        outline: 3px solid var(--clay-cobalt);
        outline-offset: 3px;
    }

    .dashboard-clay .dc-app-name {
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: 0.94rem;
        font-weight: 800;
        line-height: 1.2;
        color: var(--clay-ink);
    }

    .dashboard-clay .dc-app-desc {
        font-size: 0.76rem;
        color: var(--clay-ink-muted);
        line-height: 1.35;
    }

    /* Split Section: Active Vehicles + Technician Workload */
    .dashboard-clay .dc-split {
        display: grid;
        grid-template-columns: minmax(0, 1.55fr) minmax(0, 0.95fr);
        gap: 1.35rem;
        align-items: stretch;
    }

    .dashboard-clay .dc-panel {
        padding: 1.5rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .dashboard-clay .dc-table-well {
        padding: 0.65rem;
        overflow-x: auto;
    }

    .dashboard-clay .dc-table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0 7px;
        font-size: 0.85rem;
    }

    .dashboard-clay .dc-table th {
        text-align: start;
        font-size: 0.72rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--clay-ink-muted);
        padding: 0.45rem 0.75rem;
        border: none;
        background: transparent;
    }

    .dashboard-clay .dc-table tbody tr {
        background: #ffffff;
        box-shadow: 0 4px 10px -6px rgba(24, 33, 50, 0.14);
    }

    .dashboard-clay .dc-table tbody td {
        padding: 0.75rem;
        color: var(--clay-ink-soft);
        border: none;
        vertical-align: middle;
    }

    .dashboard-clay .dc-table tbody td:first-child {
        border-radius: 14px 0 0 14px;
        color: var(--clay-ink);
        font-weight: 800;
    }

    .dashboard-clay .dc-table tbody td:last-child {
        border-radius: 0 14px 14px 0;
    }

    .dashboard-clay .dc-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        border-radius: 14px;
        corner-shape: squircle;
        font-family: 'Outfit', system-ui, sans-serif;
        font-weight: 700;
        text-decoration: none;
        cursor: pointer;
        border: 1px solid transparent;
        transition: transform 0.16s ease, box-shadow 0.16s ease;
    }

    .dashboard-clay .dc-btn:hover {
        transform: translateY(-2px);
    }

    .dashboard-clay .dc-btn-sm {
        padding: 0.38rem 0.8rem;
        font-size: 0.78rem;
        background: var(--clay-surface-pure);
        color: var(--clay-ink);
        border-color: var(--clay-border);
        box-shadow: var(--clay-shadow-sm);
    }

    .dashboard-clay .dc-btn-primary {
        padding: 0.8rem 1.25rem;
        font-size: 0.92rem;
        inline-size: 100%;
        background: var(--clay-cobalt);
        color: #ffffff;
        border-color: rgba(255, 255, 255, 0.28);
        box-shadow:
            0 12px 22px -8px rgba(40, 85, 214, 0.44),
            inset 0 4px 8px rgba(255, 255, 255, 0.32),
            inset 0 -5px 9px rgba(17, 36, 108, 0.44);
    }

    .dashboard-clay .dc-progress-track {
        background: var(--clay-well);
        block-size: 10px;
        border-radius: 999px;
        overflow: hidden;
        box-shadow: inset 0 2px 4px rgba(132, 145, 170, 0.3);
    }

    .dashboard-clay .dc-progress-bar {
        block-size: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, var(--clay-cobalt), #0f766e);
    }

    @media (max-width: 1024px) {
        .dashboard-clay .dc-split {
            grid-template-columns: 1fr;
        }
    }
`;

export function renderTallerDashboard(container) {
    const db = window.getDatabase();

    // Helper to calculate grand total for a budget
    function getBudgetTotal(p) {
        const presId = p['ID Presupuesto'];
        const prodItems = (db.detalle_productos || []).filter(item => item['ID_Presupuesto DPP'] === presId);
        const laborItems = (db.detalle_mano_obra || []).filter(item => item['ID_Presupuesto MO'] === presId);

        let subtotal = 0;
        prodItems.forEach(item => subtotal += parseFloat(item.PrecioUnitario || 0) * parseInt(item.Cantidad || 1));
        laborItems.forEach(item => subtotal += parseFloat(item.PrecioUnitario || 0) * parseInt(item.Cantidad || 1));

        const iva = subtotal * 0.13;
        let grandTotal = subtotal + iva;

        const client = db.clientes.find(c => c.Codigo_Cliente === p.Codigo_Cliente) || { AplicaPercepcion: 0, AplicaRetencion: 0 };
        if (client.AplicaPercepcion > 0) {
            grandTotal += subtotal * parseFloat(client.AplicaPercepcion);
        }
        if (client.AplicaRetencion > 0) {
            grandTotal -= subtotal * parseFloat(client.AplicaRetencion);
        }
        return grandTotal;
    }

    // 1. Calculate Autos en Taller (unique plates of active budgets/diagnostics)
    const activeBudgets = db.presupuestos.filter(p => p.Estado !== 3 && p.Estado !== '3' && p.Estado !== 4 && p.Estado !== '4');
    const activePlates = new Set(activeBudgets.map(p => p.Placas).filter(Boolean));
    const activeVehiclesCount = activePlates.size;

    // received in the last 7 days from db.revisiones
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const receivedThisWeek = (db.revisiones || []).filter(r => {
        if (!r.Fecha) return false;
        const rDate = new Date(r.Fecha);
        return rDate >= sevenDaysAgo;
    }).length;

    // 2. Presupuestos Aprobados
    const approvedBudgetsCount = db.presupuestos.filter(p => p.Estado == 2 || p.Estado == '2').length;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const cotizadosHoy = db.presupuestos.filter(p => {
        if (!p.Fecha) return false;
        const pDate = new Date(p.Fecha);
        return pDate >= startOfToday;
    }).length;

    // 3. Facturado Hoy (DTE)
    let invoicedTodaySum = 0;
    const invoicedTodayBudgets = db.presupuestos.filter(p => {
        if (p.Estado != 3 && p.Estado != '3') return false;
        if (!p.Fecha_Facturacion) return false;
        const fDate = new Date(p.Fecha_Facturacion);
        return fDate >= startOfToday;
    });
    invoicedTodayBudgets.forEach(p => {
        invoicedTodaySum += getBudgetTotal(p);
    });
    const invoicesCountToday = invoicedTodayBudgets.length;

    // 4. Alertas Stock Mínimo
    const lowStockProductsCount = (db.productos || []).filter(p => (p.Minimos || 0) <= 3).length;

    const launcherApps = [
        { hash: '#citas', icon: 'fa-calendar-check', tone: 'cobalt', name: 'Agenda / Citas', desc: 'Citas y reservas online' },
        { hash: '#ingresos', icon: 'fa-file-signature', tone: 'cobalt', name: 'Recepción', desc: 'Hoja de ingreso y fotos' },
        { hash: '#revision-21', icon: 'fa-clipboard-check', tone: 'emerald', name: 'Hoja 21 Puntos', desc: 'Diagnóstico por semáforo' },
        { hash: '#presupuestos', icon: 'fa-file-invoice-dollar', tone: 'teal', name: 'Presupuestos', desc: 'Cotizaciones y servicios' },
        { hash: '#kanban', icon: 'fa-cubes-stacked', tone: 'amber', name: 'Control Taller', desc: 'Tablero Kanban en vivo' },
        { hash: '#facturador', icon: 'fa-wallet', tone: 'emerald', name: 'Facturar DTE', desc: 'FE y CCF a Hacienda' },
        { hash: '#venta-rapida', icon: 'fa-cart-shopping', tone: 'cobalt', name: 'Venta Rápida', desc: 'Mostrador POS directo' },
        { hash: '#caja', icon: 'fa-cash-register', tone: 'plum', name: 'Control de Caja', desc: 'Apertura y corte diario' },
        { hash: '#inventario', icon: 'fa-boxes-stacked', tone: 'terracotta', name: 'Inventario', desc: 'Repuestos y Kárdex' },
        { hash: '#clientes-vehiculos', icon: 'fa-users-gear', tone: 'cobalt', name: 'Clientes y Autos', desc: 'Directorio e historial' },
        { hash: '#trabajos-taller', icon: 'fa-screwdriver-wrench', tone: 'amber', name: 'Trabajos', desc: 'Órdenes en progreso' },
        { hash: '#planilla', icon: 'fa-calculator', tone: 'terracotta', name: 'Planillas SV', desc: 'ISSS, AFP e ISR' },
        { hash: '#dashboard-bi', icon: 'fa-chart-line', tone: 'plum', name: 'Dashboard BI', desc: 'Métricas y rentabilidad' }
    ];

    const activeRowsHtml = activeBudgets.slice(0, 5).map(p => {
        const vehicle = db.vehiculos.find(v => v.ID_Vehiculo === p.ID_Vehiculo) || { Placas: p.Placas || 'N/A' };
        const tech = db.tecnicos.find(t => t.Tecnico_ID === p.Tecnico_Asignado) || { Nombre_Completo: 'Sin Asignar' };
        let statusBadge = '';
        if (p.Estado == 1) statusBadge = '<span class="dc-pill dc-pill--amber">Creado</span>';
        else if (p.Estado == 2) statusBadge = '<span class="dc-pill dc-pill--cobalt">Aprobado</span>';
        else if (p.Estado == 3) statusBadge = '<span class="dc-pill dc-pill--emerald">Facturado</span>';
        else if (p.Estado == 4) statusBadge = '<span class="dc-pill dc-pill--rose">Anulado</span>';
        else statusBadge = '<span class="dc-pill dc-pill--emerald">En Espera</span>';

        return `
            <tr>
                <td>${vehicle.Placas}</td>
                <td>${p.Nombre}</td>
                <td>${tech.Nombre_Completo}</td>
                <td style="max-width: 210px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${p.Fallas_Detectadas || 'Mantenimiento General'}</td>
                <td>${statusBadge}</td>
                <td><a href="#presupuestos?id=${p['ID Presupuesto']}" class="dc-btn dc-btn-sm"><i class="fa-solid fa-eye" aria-hidden="true"></i> Ver</a></td>
            </tr>
        `;
    }).join('');

    const workloadHtml = db.tecnicos.map(t => {
        const count = db.presupuestos.filter(p => p.Tecnico_Asignado === t.Tecnico_ID && p.Estado !== 3 && p.Estado !== '3' && p.Estado !== 4 && p.Estado !== '4').length;
        const percentage = Math.min((count / 5) * 100, 100);
        return `
            <div>
                <div style="display: flex; justify-content: space-between; font-size: 0.85rem; margin-block-end: 0.35rem;">
                    <span style="font-weight: 600; color: var(--clay-ink);">${t.Nombre_Completo}</span>
                    <strong style="color: var(--clay-cobalt-ink);">${count} autos</strong>
                </div>
                <div class="dc-progress-track">
                    <div class="dc-progress-bar" style="width: ${percentage}%;"></div>
                </div>
            </div>
        `;
    }).join('');

    const statsHTML = `
        <div class="dashboard-clay">
            <style>${DASHBOARD_CLAY_STYLES}</style>

            <!-- KPIs -->
            <div class="dc-kpi-grid">
                <div class="dc-card dc-kpi-card">
                    <div>
                        <span class="dc-kpi-label">Autos en Taller</span>
                        <span class="dc-kpi-value">${activeVehiclesCount}</span>
                        <span class="dc-pill dc-pill--cobalt"><i class="fa-solid fa-arrow-trend-up" aria-hidden="true"></i> +${receivedThisWeek} esta semana</span>
                    </div>
                    <div class="dc-tile dc-tile--cobalt" aria-hidden="true"><i class="fa-solid fa-car"></i></div>
                </div>

                <div class="dc-card dc-kpi-card">
                    <div>
                        <span class="dc-kpi-label">Presupuestos Aprobados</span>
                        <span class="dc-kpi-value">${approvedBudgetsCount}</span>
                        <span class="dc-pill dc-pill--teal"><i class="fa-solid fa-file-invoice" aria-hidden="true"></i> ${cotizadosHoy} cotizados hoy</span>
                    </div>
                    <div class="dc-tile dc-tile--teal" aria-hidden="true"><i class="fa-solid fa-file-signature"></i></div>
                </div>

                <div class="dc-card dc-kpi-card dc-kpi-card--emerald">
                    <div>
                        <span class="dc-kpi-label" style="color: var(--clay-emerald-ink);">Facturado Hoy (DTE)</span>
                        <span class="dc-kpi-value" style="color: var(--clay-emerald);">$ ${invoicedTodaySum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        <span class="dc-pill dc-pill--emerald"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> ${invoicesCountToday} emitidos hoy</span>
                    </div>
                    <div class="dc-tile dc-tile--emerald" aria-hidden="true"><i class="fa-solid fa-circle-check"></i></div>
                </div>

                <div class="dc-card dc-kpi-card dc-kpi-card--rose">
                    <div>
                        <span class="dc-kpi-label" style="color: var(--clay-rose);">Alertas Stock Mínimo</span>
                        <span class="dc-kpi-value" style="color: var(--clay-rose);">${lowStockProductsCount}</span>
                        <span class="dc-pill dc-pill--rose"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Repuestos críticos</span>
                    </div>
                    <div class="dc-tile dc-tile--rose" aria-hidden="true"><i class="fa-solid fa-triangle-exclamation"></i></div>
                </div>
            </div>

            <!-- LANZADOR DE APPS TÁCTILES -->
            <section aria-label="Lanzador de módulos">
                <div class="dc-section-head">
                    <h2 class="dc-section-title">Accesos Rápidos del Taller</h2>
                    <span class="dc-section-hint">Toca cualquier módulo para abrirlo</span>
                </div>
                <div class="dc-launcher-grid">
                    ${launcherApps.map(app => `
                        <a href="${app.hash}" class="dc-app-tile">
                            <span class="dc-tile dc-tile--lg dc-tile--${app.tone}" aria-hidden="true">
                                <i class="fa-solid ${app.icon}"></i>
                            </span>
                            <span class="dc-app-name">${app.name}</span>
                            <span class="dc-app-desc">${app.desc}</span>
                        </a>
                    `).join('')}
                </div>
            </section>

            <!-- VEHÍCULOS ACTIVOS + CARGA POR TÉCNICO -->
            <div class="dc-split">
                <div class="dc-card dc-panel">
                    <div class="dc-section-head" style="margin: 0;">
                        <h3 class="dc-section-title">Vehículos Activos en Proceso</h3>
                    </div>
                    <div class="dc-well dc-table-well">
                        <table class="dc-table">
                            <thead>
                                <tr>
                                    <th>Placas</th>
                                    <th>Cliente</th>
                                    <th>Técnico</th>
                                    <th>Fallas Reportadas</th>
                                    <th>Estado</th>
                                    <th>Acción</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${activeRowsHtml || '<tr><td colspan="6" style="text-align:center; padding: 1.5rem; color: var(--clay-ink-muted); border-radius: 14px;">Sin vehículos activos en este momento</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="dc-card dc-panel" style="justify-content: space-between;">
                    <div>
                        <h3 class="dc-section-title" style="margin-block-end: 0.25rem;">Distribución de Carga en Taller</h3>
                        <p style="color: var(--clay-ink-muted); font-size: 0.82rem; margin: 0 0 1.25rem 0;">Carga por técnico asignado</p>

                        <div style="display: flex; flex-direction: column; gap: 0.95rem;">
                            ${workloadHtml}
                        </div>
                    </div>

                    <div style="border-block-start: 1px solid var(--clay-line); padding-block-start: 1rem; margin-block-start: 0.5rem;">
                        <a href="#kanban" class="dc-btn dc-btn-primary">
                            <i class="fa-solid fa-magnifying-glass-chart" aria-hidden="true"></i> Ir al Monitoreo en Tiempo Real
                        </a>
                    </div>
                </div>
            </div>
        </div>
    `;

    container.innerHTML = statsHTML;
}
