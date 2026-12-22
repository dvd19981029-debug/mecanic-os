import {
    getDatabase,
    getActiveUser,
    getBudgetGrandTotal
} from '../../app.js?v=98';
import { safe } from '../utils.js?v=71';
import { exportBudgetPDF } from './presupuestos.js?v=174';
import { renderInvoicingWorkspace } from './facturador/workspace.js?v=15';
import {
    viewDtePdf,
    sendDteEmailToClient,
    printDteTicket
} from './facturador/dte_documents.js?v=15';
import {
    openInvalidatedBudgetsModal,
    reemitBudget,
    queryDteStatusMH,
    openInvalidateDteModal,
    openEmitNcDteModal
} from './facturador/dte_actions.js?v=15';

export { renderInvoicingWorkspace } from './facturador/workspace.js?v=15';
export {
    viewDtePdf,
    sendDteEmailToClient,
    printDteTicket
} from './facturador/dte_documents.js?v=15';
export {
    openInvalidateDteModal,
    openEmitNcDteModal
} from './facturador/dte_actions.js?v=15';

// Expose functions globally for other views (like clientes_vehiculos)
if (typeof window !== 'undefined') {
    window.viewDtePdf = viewDtePdf;
    window.printDteTicket = printDteTicket;
}

export function renderFacturador(container, queryParams) {
    const db = getDatabase();
    
    // Check if we are in direct invoicing mode (presId is present)
    const selectedPresId = queryParams.presId || '';
    
    if (selectedPresId) {
        // Render Invoicing Form Workspace
        renderInvoicingWorkspace(container, selectedPresId);
    } else {
        // Render Tabbed List Workspace
        renderTabbedListWorkspace(container);
    }
}

export function renderTabbedListWorkspace(container) {
    const activeUser = getActiveUser();
    const isAdmin = activeUser && (activeUser.Nivel_Acceso === 'Administrador');
    
    container.innerHTML = html`
        <div class="tabs-container" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2rem; border-bottom: 1px solid var(--border-color); padding-bottom: 0.5rem; flex-wrap: wrap; gap: 1rem;">
            <div style="display: flex; gap: 1rem;">
                <button class="tab-btn" id="tab-btn-pending" style="background: none; border: none; color: var(--text-secondary); font-size: 1.1rem; font-weight: 600; cursor: pointer; padding: 0.5rem 1rem; transition: all 0.2s;">
                    <i class="fa-solid fa-clock-rotate-left"></i> Pendientes de Facturar
                </button>
                <button class="tab-btn" id="tab-btn-issued" style="background: none; border: none; color: var(--text-secondary); font-size: 1.1rem; font-weight: 600; cursor: pointer; padding: 0.5rem 1rem; transition: all 0.2s;">
                    <i class="fa-solid fa-file-invoice-dollar"></i> Historial DTEs Emitidos
                </button>
            </div>
            ${safe(isAdmin ? `<button class="btn btn-warning" id="view-invalidated-budgets-btn" style="padding: 0.5rem 1rem; font-size: 0.9rem; display: flex; align-items: center; gap: 0.35rem; margin-bottom: 0.25rem;"><i class="fa-solid fa-ban"></i> Presupuestos Anulados</button>` : '')}
        </div>
        
        <div id="tab-content-area">
            <!-- Dynamic Tab Content -->
        </div>
    `;
    
    const tabBtnPending = document.getElementById('tab-btn-pending');
    const tabBtnIssued = document.getElementById('tab-btn-issued');
    const tabContentArea = document.getElementById('tab-content-area');
    const viewInvalidatedBtn = document.getElementById('view-invalidated-budgets-btn');
    
    let currentTab = localStorage.getItem('mecanic_os_facturador_active_tab') || 'pending';
    
    function switchTab(tabName) {
        currentTab = tabName;
        localStorage.setItem('mecanic_os_facturador_active_tab', tabName);
        
        // Remove active styles from both
        tabBtnPending.classList.remove('active');
        tabBtnPending.style.color = 'var(--text-secondary)';
        tabBtnPending.style.borderBottom = 'none';
        
        tabBtnIssued.classList.remove('active');
        tabBtnIssued.style.color = 'var(--text-secondary)';
        tabBtnIssued.style.borderBottom = 'none';
        
        if (tabName === 'pending') {
            tabBtnPending.classList.add('active');
            tabBtnPending.style.color = 'var(--text-primary)';
            tabBtnPending.style.borderBottom = '2px solid var(--primary)';
            renderPendingTab(tabContentArea);
        } else {
            tabBtnIssued.classList.add('active');
            tabBtnIssued.style.color = 'var(--text-primary)';
            tabBtnIssued.style.borderBottom = '2px solid var(--primary)';
            renderIssuedTab(tabContentArea);
        }
    }
    
    tabBtnPending.addEventListener('click', () => switchTab('pending'));
    tabBtnIssued.addEventListener('click', () => switchTab('issued'));
    if (viewInvalidatedBtn) {
        viewInvalidatedBtn.addEventListener('click', () => {
            openInvalidatedBudgetsModal();
        });
    }
    
    // Initial load
    switchTab(currentTab);
}

export function renderPendingTab(container) {
    const db = getDatabase();
    if (!db.detalle_productos) db.detalle_productos = db['21 Detalle Presupuesto Producto'] || [];
    if (!db.detalle_mano_obra) db.detalle_mano_obra = db['11 Detalle Mano de Obra'] || [];

    const pending = db.presupuestos.filter(p => p.Estado == 5);
    
    container.innerHTML = html`
        <div class="glass-card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; gap: 1rem; flex-wrap: wrap;">
                <h3 style="margin: 0;"><i class="fa-solid fa-clock-rotate-left"></i> Presupuestos Aprobados por Facturar</h3>
                <div class="search-bar-container" style="max-width: 350px; flex-grow: 1; margin: 0;">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="text" id="pending-dte-search" placeholder="Buscar por número, cliente, placa o monto...">
                </div>
            </div>
            
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Código Presupuesto</th>
                            <th>Fecha Aprobación</th>
                            <th>Cliente</th>
                            <th>Placas Auto</th>
                            <th>Total (Con IVA)</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody id="pending-dte-rows">
                        <!-- Loaded dynamically -->
                    </tbody>
                </table>
            </div>
        </div>
    `;
    
    const rowsContainer = document.getElementById('pending-dte-rows');
    const searchInput = document.getElementById('pending-dte-search');
    
    function populate(filter = '') {
        rowsContainer.innerHTML = '';
        
        const filtered = pending.filter(p => {
            const grandTotal = getBudgetGrandTotal(p, db);
            const grandTotalString = grandTotal.toFixed(2);
            const grandTotalFormatted = grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            
            const term = filter.toLowerCase().trim();
            const termWithDot = term.replace(',', '.');
            return (p['ID Presupuesto'] || '').toLowerCase().includes(term) ||
                (p.Nombre || '').toLowerCase().includes(term) ||
                (p.Placas || '').toLowerCase().includes(term) ||
                grandTotalString.includes(term) ||
                grandTotalString.includes(termWithDot) ||
                grandTotalFormatted.toLowerCase().includes(term);
        });
        
        if (filtered.length === 0) {
            rowsContainer.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 2rem;">No hay presupuestos pendientes de facturación</td></tr>';
            return;
        }
        
        filtered.forEach(p => {
            const grandTotal = getBudgetGrandTotal(p, db);
            
            const tr = document.createElement('tr');
            tr.innerHTML = html`
                <td><strong>${p['ID Presupuesto']}</strong></td>
                <td>${p.Fecha ? new Date(p.Fecha).toLocaleDateString('es-SV') : 'N/A'}</td>
                <td>${p.Nombre}</td>
                <td><span class="badge-tag badge-primary">${p.Placas || 'N/A'}</span></td>
                <td><strong>$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></td>
                <td><span class="badge-tag badge-primary" style="background: rgba(99, 102, 241, 0.2); color: #818cf8;">Aprobado</span></td>
                <td>
                    <div style="display: flex; gap: 0.35rem;">
                        <a href="#facturador?presId=${p['ID Presupuesto']}" class="btn btn-success" style="padding: 0.35rem 0.6rem; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 0.25rem;"><i class="fa-solid fa-file-signature"></i> Facturar DTE</a>
                        <a href="#presupuestos?id=${p['ID Presupuesto']}" class="btn btn-secondary" style="padding: 0.35rem 0.6rem; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 0.25rem;"><i class="fa-solid fa-eye"></i> Ver Detalle</a>
                        <button class="btn btn-secondary btn-print-budget-pdf" data-id="${p['ID Presupuesto']}" style="padding: 0.35rem 0.6rem; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 0.25rem; background: rgba(231, 76, 60, 0.12); border: 1px solid rgba(231, 76, 60, 0.35); color: #e74c3c; cursor: pointer;" title="Imprimir PDF del Presupuesto">
                            <i class="fa-solid fa-file-pdf"></i>
                        </button>
                    </div>
                </td>
            `;
            rowsContainer.appendChild(tr);
        });

        // Bind print PDF buttons
        rowsContainer.querySelectorAll('.btn-print-budget-pdf').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const id = btn.getAttribute('data-id');
                exportBudgetPDF(id);
            });
        });
    }
    
    searchInput.addEventListener('input', (e) => populate(e.target.value));
    populate();
}

export function renderIssuedTab(container) {
    const db = getDatabase();
    const activeUser = getActiveUser();
    const roleName = activeUser ? (activeUser.Nivel_Acceso || activeUser.Tecnico_Rol || activeUser.Rol || "Mecánico") : "Mecánico";
    const searchRole = roleName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const isAdmin = searchRole === "administrador" || searchRole === "admin";

    if (!db.detalle_productos) db.detalle_productos = db['21 Detalle Presupuesto Producto'] || [];
    if (!db.detalle_mano_obra) db.detalle_mano_obra = db['11 Detalle Mano de Obra'] || [];

    // Helper to format local date YYYY-MM-DD
    const formatLocalYYYYMMDD = (d) => {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const today = new Date();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(today.getDate() - 7);
    
    const defaultStart = formatLocalYYYYMMDD(sevenDaysAgo);
    const defaultEnd = formatLocalYYYYMMDD(today);
    
    container.innerHTML = html`
        <div class="glass-card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; gap: 1rem; flex-wrap: wrap;">
                <h3 style="margin: 0;"><i class="fa-solid fa-file-invoice-dollar"></i> Historial de DTEs Emitidos a Hacienda</h3>
                <div class="search-bar-container" style="max-width: 350px; flex-grow: 1; margin: 0;">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="text" id="issued-dte-search" placeholder="Buscar por DTE, cliente, placa o monto...">
                </div>
            </div>

            <div style="display: flex; gap: 1rem; align-items: center; background: rgba(255, 255, 255, 0.03); border: 1px solid var(--border-color); padding: 0.75rem 1.25rem; border-radius: 8px; margin-bottom: 1.5rem; flex-wrap: wrap;">
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                    <label for="dte-date-start" style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 500;">Desde:</label>
                    <input type="date" id="dte-date-start" style="background: var(--bg-primary); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; padding: 0.35rem 0.6rem; font-size: 0.85rem; outline: none; font-family: inherit;">
                </div>
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                    <label for="dte-date-end" style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 500;">Hasta:</label>
                    <input type="date" id="dte-date-end" style="background: var(--bg-primary); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; padding: 0.35rem 0.6rem; font-size: 0.85rem; outline: none; font-family: inherit;">
                </div>
                <button class="btn btn-primary" id="btn-filter-dte-dates" style="padding: 0.35rem 1rem; font-size: 0.85rem; display: flex; align-items: center; gap: 0.35rem;">
                    <i class="fa-solid fa-filter"></i> Filtrar Fechas
                </button>
                <button class="btn btn-secondary" id="btn-clear-dte-dates" style="padding: 0.35rem 1rem; font-size: 0.85rem; display: flex; align-items: center; gap: 0.35rem;">
                    <i class="fa-solid fa-rotate-left"></i> Todo
                </button>
            </div>
            
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Número de Control / DTE</th>
                            <th>Fecha Emisión</th>
                            <th>Cliente</th>
                            <th>Placas Auto</th>
                            <th>Tipo DTE</th>
                            <th>Total (Con IVA)</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody id="issued-dte-rows">
                        <!-- Loaded dynamically -->
                    </tbody>
                </table>
            </div>
        </div>
    `;
    
    const rowsContainer = document.getElementById('issued-dte-rows');
    const searchInput = document.getElementById('issued-dte-search');
    const dateStartInput = document.getElementById('dte-date-start');
    const dateEndInput = document.getElementById('dte-date-end');
    const btnFilterDates = document.getElementById('btn-filter-dte-dates');
    const btnClearDates = document.getElementById('btn-clear-dte-dates');
    
    // Initialize default range (last 7 days)
    dateStartInput.value = defaultStart;
    dateEndInput.value = defaultEnd;
    
    function showFloatingDropdown(button, itemsHtml) {
        let existing = document.getElementById('global-dte-dropdown');
        if (existing) existing.remove();

        const dropdown = document.createElement('div');
        dropdown.id = 'global-dte-dropdown';
        dropdown.className = 'dte-actions-dropdown';
        dropdown.style.display = 'flex';
        dropdown.style.position = 'fixed';
        dropdown.style.zIndex = '99999';
        dropdown.style.background = '#1e293b';
        dropdown.style.border = '1px solid #334155';
        dropdown.style.borderRadius = '6px';
        dropdown.style.boxShadow = '0 10px 25px -5px rgba(0,0,0,0.5), 0 8px 10px -6px rgba(0,0,0,0.5)';
        dropdown.style.minWidth = '160px';
        dropdown.style.flexDirection = 'column';
        dropdown.style.padding = '0.35rem 0';
        
        dropdown.innerHTML = itemsHtml;
        document.body.appendChild(dropdown);
        
        const rect = button.getBoundingClientRect();
        const dropdownHeight = dropdown.offsetHeight || 180;
        const spaceBelow = window.innerHeight - rect.bottom;
        
        if (spaceBelow < dropdownHeight + 10 && rect.top > dropdownHeight + 10) {
            dropdown.style.top = `${rect.top - dropdownHeight - 4}px`;
        } else {
            dropdown.style.top = `${rect.bottom + 4}px`;
        }
        
        dropdown.style.left = `${rect.right - dropdown.offsetWidth}px`;
        
        dropdown.querySelectorAll('.btn-view-dte-pdf').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                viewDtePdf(btn.getAttribute('data-id'));
                dropdown.remove();
            });
        });

        dropdown.querySelectorAll('.btn-send-dte-email').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                sendDteEmailToClient(btn.getAttribute('data-id'), btn.getAttribute('data-presid'));
                dropdown.remove();
            });
        });
        
        dropdown.querySelectorAll('.btn-print-dte-ticket').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                printDteTicket(btn.getAttribute('data-id'));
                dropdown.remove();
            });
        });
        
        dropdown.querySelectorAll('.btn-query-dte').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                queryDteStatusMH(btn.getAttribute('data-id'));
                dropdown.remove();
            });
        });
        
        dropdown.querySelectorAll('.btn-invalidate-dte').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                openInvalidateDteModal(btn.getAttribute('data-id'), btn.getAttribute('data-presid'));
                dropdown.remove();
            });
        });

        dropdown.querySelectorAll('.btn-emit-nc-dte').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                openEmitNcDteModal(btn.getAttribute('data-id'), btn.getAttribute('data-presid'));
                dropdown.remove();
            });
        });

        
        dropdown.querySelectorAll('.btn-reemit-dte').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                reemitBudget(btn.getAttribute('data-id'));
                dropdown.remove();
            });
        });
        
        const closeHandler = (e) => {
            if (!dropdown.contains(e.target) && !button.contains(e.target)) {
                dropdown.remove();
                document.removeEventListener('click', closeHandler);
            }
        };
        setTimeout(() => {
            document.addEventListener('click', closeHandler);
        }, 50);
    }
    
    function populate(filter = '') {
        rowsContainer.innerHTML = '';
        
        const startVal = dateStartInput.value;
        const endVal = dateEndInput.value;
        
        const startTime = startVal ? new Date(startVal + 'T00:00:00').getTime() : 0;
        const endTime = endVal ? new Date(endVal + 'T23:59:59').getTime() : Infinity;
        
        // Only show budgets that have actually been issued/emitted to MH (has DTE control number or is explicitly marked as billed/NC)
        const allIssued = db.presupuestos.filter(p => {
            const hasDteControl = Boolean(p.mhControlNumber || p.controlNumber);
            const isBilledOrReverted = p.Estado == 3 || p.Estado == 4 || p.Nota_Credito || p.Estado_DTE === 'REVERTIDO_NC';
            return hasDteControl || (isBilledOrReverted && p.Estado != 5 && !p.Nota_Credito ? true : (p.Nota_Credito || p.Estado_DTE === 'REVERTIDO_NC'));
        });
        
        const dateFiltered = allIssued.filter(p => {
            const itemTime = p.Fecha_Facturacion ? new Date(p.Fecha_Facturacion).getTime() : new Date(p.Fecha).getTime();
            return itemTime >= startTime && itemTime <= endTime;
        });
        
        const filtered = dateFiltered.filter(p => {
            const grandTotal = getBudgetGrandTotal(p, db);
            const grandTotalString = grandTotal.toFixed(2);
            const grandTotalFormatted = grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            
            const term = filter.toLowerCase().trim();
            const termWithDot = term.replace(',', '.');
            return (p.controlNumber || '').toLowerCase().includes(term) ||
                (p['ID Presupuesto'] || '').toLowerCase().includes(term) ||
                (p.Nombre || '').toLowerCase().includes(term) ||
                (p.Placas || '').toLowerCase().includes(term) ||
                grandTotalString.includes(term) ||
                grandTotalString.includes(termWithDot) ||
                grandTotalFormatted.toLowerCase().includes(term);
        });
        
        // Sort by billing date descending (newest first)
        filtered.sort((a, b) => {
            const timeA = a.Fecha_Facturacion ? new Date(a.Fecha_Facturacion).getTime() : new Date(a.Fecha).getTime();
            const timeB = b.Fecha_Facturacion ? new Date(b.Fecha_Facturacion).getTime() : new Date(b.Fecha).getTime();
            return timeB - timeA;
        });

        if (filtered.length === 0) {
            rowsContainer.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 2rem;">No hay DTEs emitidos registrados en este rango de fechas</td></tr>';
            return;
        }
        
        filtered.forEach(p => {
            const grandTotal = getBudgetGrandTotal(p, db);
            
            const isAnulado = p.Estado == 4 || p.Anulado;
            const isNc = Boolean(p.Nota_Credito || p.Estado_DTE === 'REVERTIDO_NC');
            const dteLabel = p.Doc_a_Emitir === 'CREDITO FISCAL' ? 'Crédito Fiscal (CCF)' : 'Factura (FE)';
            
            let typeBadge = `<span class="badge-tag badge-secondary">${dteLabel}</span>`;
            if (isNc) {
                const ncNumber = p.numNc ? ` (${p.numNc})` : '';
                typeBadge = `<span class="badge-tag badge-secondary">${dteLabel}</span> <span class="badge-tag" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.3); font-weight: bold; font-size: 0.75rem;"><i class="fa-solid fa-rotate-left"></i> NOTA DE CRÉDITO${ncNumber}</span>`;
            } else if (isAnulado) {
                typeBadge = `<span class="badge-tag badge-secondary">${dteLabel}</span> <span class="badge-tag" style="background: rgba(231, 76, 60, 0.15); color: #e74c3c; border: 1px solid rgba(231, 76, 60, 0.3); font-weight: bold; font-size: 0.75rem;">ANULADO</span>`;
            }
                
            const genCode = p.controlNumber || 'MOCK-DTE-123456';
            const ctrlNum = p.mhControlNumber || p.controlNumber || 'N/A';
            const displayCtrl = ctrlNum;
            const uuidText = p.controlNumber && p.controlNumber !== p.mhControlNumber ? p.controlNumber : '';
            const uuidSub = uuidText ? `<div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.15rem; font-family: monospace;" title="Código de Generación (UUID): ${uuidText}">Gen: ${uuidText.substring(0, 8)}...</div>` : '';
            
            // Actions element
            const actionsHtml = `
                <div style="position: relative; display: inline-block;">
                    <button class="btn btn-secondary btn-dte-actions" data-id="${p['ID Presupuesto']}" data-anulado="${isAnulado}" data-nc="${isNc}" data-control="${genCode}" style="padding: 0.35rem 0.65rem; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 0.3rem;" title="Ver Opciones">
                        <i class="fa-solid fa-ellipsis-vertical"></i> Acciones <i class="fa-solid fa-chevron-down" style="font-size: 0.7rem;"></i>
                    </button>
                </div>
            `;
            
            const tr = document.createElement('tr');
            if (isAnulado || isNc) {
                tr.style.opacity = '0.85';
                tr.style.background = isNc ? 'rgba(245, 158, 11, 0.03)' : 'rgba(231, 76, 60, 0.03)';
            }
            tr.innerHTML = html`
                <td>
                    <strong style="font-family: monospace; font-size: 0.85rem;" title="Número de Control: ${ctrlNum}">${displayCtrl}</strong>
                    ${safe(uuidSub)}
                </td>
                <td>${p.Fecha_Facturacion ? new Date(p.Fecha_Facturacion).toLocaleDateString('es-SV') : 'N/A'}</td>
                <td>${p.Nombre}</td>
                <td><span class="badge-tag badge-primary">${p.Placas || 'N/A'}</span></td>
                <td>${safe(typeBadge)}</td>
                <td><strong>$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></td>
                <td>
                    <div>
                        ${safe(actionsHtml)}
                    </div>
                </td>
            `;
            rowsContainer.appendChild(tr);
        });
        
        // Bind DTE Actions Button
        rowsContainer.querySelectorAll('.btn-dte-actions').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                
                const budgetId = btn.getAttribute('data-id');
                const isAnulado = btn.getAttribute('data-anulado') === 'true';
                const isNc = btn.getAttribute('data-nc') === 'true';
                const genCode = btn.getAttribute('data-control');
                
                let menuHtml = '';
                if (isAnulado || isNc) {
                    menuHtml = `
                        <a href="#presupuestos?id=${budgetId}" class="dte-dropdown-item" title="Ver Detalle Presupuesto"><i class="fa-solid fa-eye"></i> Detalle</a>
                        <button class="dte-dropdown-item btn-view-dte-pdf" data-id="${genCode}" title="Ver Representación Gráfica DTE (MH)"><i class="fa-solid fa-file-pdf"></i> PDF</button>
                        <button class="dte-dropdown-item btn-print-dte-ticket" data-id="${budgetId}" title="Imprimir Ticket"><i class="fa-solid fa-receipt"></i> Ticket</button>
                        <button class="dte-dropdown-item btn-reemit-dte" data-id="${budgetId}" title="Clonar presupuesto para re-facturar"><i class="fa-solid fa-copy"></i> Re-emitir</button>
                        ${safe(isNc ? `<button class="dte-dropdown-item btn-emit-nc-dte" data-id="${genCode}" data-presid="${budgetId}" style="color: #f59e0b;" title="Re-intentar o emitir Nota de Crédito en FacturaLlama"><i class="fa-solid fa-rotate-left"></i> Re-emitir NC</button>` : '')}
                    `;
                } else {
                    menuHtml = `
                        <a href="#presupuestos?id=${budgetId}" class="dte-dropdown-item" title="Ver Detalle Presupuesto / Factura"><i class="fa-solid fa-eye"></i> Detalle</a>
                        <button class="dte-dropdown-item btn-view-dte-pdf" data-id="${genCode}" title="Ver Representación Gráfica DTE (MH)"><i class="fa-solid fa-file-pdf"></i> PDF</button>
                        <button class="dte-dropdown-item btn-send-dte-email" data-id="${genCode}" data-presid="${budgetId}" style="color: #60a5fa;" title="Reenviar DTE por correo electrónico al cliente"><i class="fa-solid fa-paper-plane"></i> Reenviar Correo</button>
                        <button class="dte-dropdown-item btn-print-dte-ticket" data-id="${budgetId}" title="Imprimir Ticket"><i class="fa-solid fa-receipt"></i> Ticket</button>
                        <button class="dte-dropdown-item btn-query-dte" data-id="${genCode}" title="Consultar Estado en MH"><i class="fa-solid fa-magnifying-glass"></i> Consultar</button>
                        <div style="border-top: 1px solid var(--border-color); margin: 0.25rem 0;"></div>
                        <button class="dte-dropdown-item btn-invalidate-dte" data-id="${genCode}" data-presid="${budgetId}" style="color: #ef4444;" title="Anular DTE"><i class="fa-solid fa-ban"></i> Anular</button>
                        ${safe(isAdmin ? `
                            <button class="dte-dropdown-item btn-emit-nc-dte" data-id="${genCode}" data-presid="${budgetId}" style="color: #f59e0b;" title="Emitir Nota de Crédito DTE en MH"><i class="fa-solid fa-rotate-left"></i> Nota de Crédito</button>
                        ` : '')}
                    `;
                }
                
                showFloatingDropdown(btn, menuHtml);
            });
        });
    }
    
    btnFilterDates.addEventListener('click', () => {
        populate(searchInput.value);
    });
    
    btnClearDates.addEventListener('click', () => {
        dateStartInput.value = '';
        dateEndInput.value = '';
        populate(searchInput.value);
    });

    searchInput.addEventListener('input', (e) => populate(e.target.value));
    populate();
}
