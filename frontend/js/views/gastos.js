import {
    getDatabase,
    getActiveUser
} from '../../app.js?v=103';
import { renderEgresosTab } from './gastos/egresos.js?v=13';
import { renderComprasTab } from './gastos/compras.js?v=14';
import { renderCxpTab, renderProveedoresTab } from './gastos/cxp_proveedores.js?v=14';
import { renderDtesRecibidosTab } from './gastos/dtes_recibidos.js?v=13';
import { renderReporteriaTab } from './gastos/reporteria.js?v=13';

let activeGastosTab = 'egresos';

export function renderGastos(container) {
    const db = getDatabase();

    const activeUser = typeof getActiveUser === 'function' ? getActiveUser() : null;
    const roleName = activeUser ? (activeUser.Nivel_Acceso || activeUser.Tecnico_Rol || activeUser.Rol || "Mecánico") : "Mecánico";
    const searchRole = roleName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const isAdmin = searchRole === "administrador" || searchRole === "admin";

    // Set up structures
    db.gastos = db.gastos || [];
    db.proveedores = db.proveedores || [];
    db.compras = db.compras || [];
    db.abonos_proveedores = db.abonos_proveedores || [];
    db.productos = db.productos || [];

    const ctx = {
        db,
        container,
        isAdmin,
        refresh: () => renderGastos(container),
        switchTab: (tab) => {
            activeGastosTab = tab;
            renderGastos(container);
        }
    };

    container.innerHTML = html`
        <div class="saas-tabs" style="display:flex; gap:0.5rem; margin-bottom:1.5rem; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem; overflow-x:auto;">
            <button class="saas-tab-btn ${activeGastosTab === 'egresos' ? 'active' : ''}" data-tab="egresos" style="padding:0.6rem 1.25rem; border:none; background:none; color:var(--text-secondary); cursor:pointer; font-weight:600; border-radius:6px; transition:all 0.2s;"><i class="fa-solid fa-receipt"></i> Gastos Operativos</button>
            <button class="saas-tab-btn ${activeGastosTab === 'compras' ? 'active' : ''}" data-tab="compras" style="padding:0.6rem 1.25rem; border:none; background:none; color:var(--text-secondary); cursor:pointer; font-weight:600; border-radius:6px; transition:all 0.2s;"><i class="fa-solid fa-cart-shopping"></i> Registrar Compra</button>
            <button class="saas-tab-btn ${activeGastosTab === 'cxp' ? 'active' : ''}" data-tab="cxp" style="padding:0.6rem 1.25rem; border:none; background:none; color:var(--text-secondary); cursor:pointer; font-weight:600; border-radius:6px; transition:all 0.2s;"><i class="fa-solid fa-file-invoice-dollar"></i> Compras</button>
            <button class="saas-tab-btn ${activeGastosTab === 'proveedores' ? 'active' : ''}" data-tab="proveedores" style="padding:0.6rem 1.25rem; border:none; background:none; color:var(--text-secondary); cursor:pointer; font-weight:600; border-radius:6px; transition:all 0.2s;"><i class="fa-solid fa-truck-field"></i> Proveedores</button>
            <button class="saas-tab-btn ${activeGastosTab === 'dtes_recibidos' ? 'active' : ''}" data-tab="dtes_recibidos" style="padding:0.6rem 1.25rem; border:none; background:none; color:var(--text-secondary); cursor:pointer; font-weight:600; border-radius:6px; transition:all 0.2s;"><i class="fa-solid fa-envelope-open-text"></i> DTEs Recibidos (Gmail)</button>
            <button class="saas-tab-btn ${activeGastosTab === 'reporteria' ? 'active' : ''}" data-tab="reporteria" style="padding:0.6rem 1.25rem; border:none; background:none; color:var(--text-secondary); cursor:pointer; font-weight:600; border-radius:6px; transition:all 0.2s;"><i class="fa-solid fa-chart-line"></i> Reportería</button>
        </div>
        <div id="gastos-tab-content"></div>
    `;

    // Bind tabs switcher
    container.querySelectorAll('.saas-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            activeGastosTab = btn.getAttribute('data-tab');
            renderGastos(container);
        });
    });

    const contentArea = document.getElementById('gastos-tab-content');

    if (activeGastosTab === 'egresos') {
        renderEgresosTab(contentArea, ctx);
    } else if (activeGastosTab === 'compras') {
        renderComprasTab(contentArea, ctx);
    } else if (activeGastosTab === 'cxp') {
        renderCxpTab(contentArea, ctx);
    } else if (activeGastosTab === 'proveedores') {
        renderProveedoresTab(contentArea, ctx);
    } else if (activeGastosTab === 'dtes_recibidos') {
        renderDtesRecibidosTab(contentArea, ctx);
    } else if (activeGastosTab === 'reporteria') {
        renderReporteriaTab(contentArea, ctx);
    }
}
