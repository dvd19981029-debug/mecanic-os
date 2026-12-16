import {
    getDatabase,
    saveDatabase,
    getActiveUser,
    setActiveUser,
    getWorkshopConfig,
    getBudgetGrandTotal,
    getClientPendingBalance,
    generateUUID,
    updateUserUI,
    updateSidebarBrand,
    updateNotifications,
    setSecureDteConfig,
    getSecureDteConfig,
    setupMunicipiosSelect,
    setupOfficialCatalogsSelect,
    getGirosOptionsHtml,
    getValidEconomicActivityCode,
    calculateElSalvadorPeriodPayroll
} from '../../app.js?v=90';
import {
    showToast,
    escapeHtml,
    hashPassword,
    encryptString,
    decryptString,
    sanitizeBackendUrl,
    getBackendUrl,
    downloadExcelReport,
    makeSelectSearchable,
    matchesMultiFieldSearch,
    getNombreProducto
} from '../utils.js?v=92';
import { peekNextBudgetCorrelativo, assignBudgetCorrelativo } from '../correlativo.js?v=1';

function stripProductApplication(desc, prod) {
    if (!desc || typeof desc !== 'string') return desc || '';
    if (!prod || !prod['Aplicación'] || !String(prod['Aplicación']).trim()) return desc;
    const appStr = String(prod['Aplicación']).trim();
    const regex = new RegExp(appStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (regex.test(desc)) {
        return desc.replace(regex, '').replace(/\s+/g, ' ').trim();
    }
    return desc;
}

export function renderPresupuestos(container, queryParams) {
    const db = getDatabase();
    
    // If action=new, load editor in creation mode
    if (queryParams.action === 'new') {
        renderBudgetEditor(container, null);
        return;
    }
    
    // If we have an ID, load that budget editor in edit mode
    if (queryParams.id) {
        const budget = db.presupuestos.find(p => p['ID Presupuesto'] === queryParams.id);
        if (!budget) {
            container.innerHTML = html`<div class="glass-card" style="text-align: center; padding: 2rem;"><h2>Presupuesto no encontrado</h2></div>`;
            return;
        }
        renderBudgetEditor(container, budget);
        return;
    }

    // Otherwise, show list of budgets
    container.innerHTML = html`
        <div class="glass-card" style="margin-bottom: 2rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
                <div class="search-bar-container" style="max-width: 320px;">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="text" id="budget-search" placeholder="Buscar por número o cliente...">
                </div>
                <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                    <button class="btn btn-secondary" id="bulk-email-btn" style="display: none; color: #60a5fa;" disabled><i class="fa-regular fa-paper-plane"></i> Enviar por correo (0)</button>
                    <button class="btn" id="bulk-approve-btn" style="display: none; background: #2ecc71; color: white; border: none;" disabled><i class="fa-regular fa-circle-check"></i> Aprobar (0)</button>
                    <button class="btn btn-secondary" id="select-mode-btn"><i class="fa-regular fa-square-check"></i> Seleccionar</button>
                    <button class="btn btn-secondary" id="history-budget-btn" style="background: rgba(255,255,255,0.05); color: var(--text-primary); border: 1px solid var(--border-color); display: inline-flex; align-items: center; gap: 0.5rem;"><i class="fa-solid fa-clock-rotate-left"></i> Historial</button>
                    <button class="btn btn-primary" id="new-budget-direct-btn"><i class="fa-solid fa-file-circle-plus"></i> Nueva Cotización</button>
                </div>
            </div>
            
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th class="sel-col" style="display: none; width: 36px;"></th>
                            <th>Correlativo</th>
                            <th>Código Presupuesto</th>
                            <th>Fecha</th>
                            <th>Cliente</th>
                            <th>Placas Auto</th>
                            <th>N° Equipo</th>
                            <th>Total (Con IVA)</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody id="budgets-list-rows">
                        <!-- Loaded dynamically -->
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Budget History Modal -->
        <div id="budget-history-modal" class="modal" style="display: none; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; overflow: auto; background-color: rgba(0,0,0,0.6); backdrop-filter: blur(4px);">
            <div class="modal-content glass-card" style="margin: 2% auto; width: 90%; max-width: 1200px; padding: 2rem; border-radius: 12px; border: 1px solid var(--border-color); background: var(--bg-sidebar); max-height: 90vh; display: flex; flex-direction: column; gap: 1.5rem;">
                <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-color); padding-bottom: 1rem;">
                    <h2 style="margin: 0; font-family: 'Outfit', sans-serif; color: var(--primary);"><i class="fa-solid fa-clock-rotate-left"></i> Historial de Presupuestos</h2>
                    <span class="close-modal" id="close-history-modal" style="font-size: 1.8rem; cursor: pointer; color: var(--text-secondary);">&times;</span>
                </div>
                
                <!-- Filters Section -->
                <div class="glass-card" style="padding: 1rem; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; background: rgba(0,0,0,0.2); border: 1px solid var(--border-color); border-radius: 8px;">
                    <div class="form-group" style="margin: 0;">
                        <label style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.25rem; display: block; font-weight: 600;">Cliente / Código / Placas</label>
                        <input type="text" id="hist-filter-search" placeholder="Buscar..." style="padding: 0.45rem 0.6rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%; font-size: 0.85rem; box-sizing: border-box; height: 35px;">
                    </div>
                    <div class="form-group" style="margin: 0;">
                        <label style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.25rem; display: block; font-weight: 600;">Nº Equipo</label>
                        <input type="text" id="hist-filter-equipo" placeholder="Buscar Nº Equipo..." style="padding: 0.45rem 0.6rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%; font-size: 0.85rem; box-sizing: border-box; height: 35px;">
                    </div>
                    <div class="form-group" style="margin: 0;">
                        <label style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.25rem; display: block; font-weight: 600;">Estado</label>
                        <select id="hist-filter-state" style="padding: 0.45rem 0.6rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%; font-size: 0.85rem; box-sizing: border-box; height: 35px;">
                            <option value="">-- Todos los Estados --</option>
                            <option value="1">1 - Creado (Borrador)</option>
                            <option value="2">2 - Aprobado</option>
                            <option value="5">5 - Trabajo Finalizado</option>
                            <option value="3">3 - Facturado / Entregado</option>
                            <option value="4">4 - Anulado / Rechazado</option>
                        </select>
                    </div>
                    <div class="form-group" style="margin: 0;">
                        <label style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.25rem; display: block; font-weight: 600;">Desde</label>
                        <input type="date" id="hist-filter-from-date" style="padding: 0.45rem 0.6rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%; font-size: 0.85rem; box-sizing: border-box; height: 35px;">
                    </div>
                    <div class="form-group" style="margin: 0;">
                        <label style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.25rem; display: block; font-weight: 600;">Hasta</label>
                        <input type="date" id="hist-filter-to-date" style="padding: 0.45rem 0.6rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%; font-size: 0.85rem; box-sizing: border-box; height: 35px;">
                    </div>
                    <div class="form-group" style="margin: 0;">
                        <label style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.25rem; display: block; font-weight: 600;">Monto Mínimo</label>
                        <input type="number" id="hist-filter-min-amount" placeholder="Min $" style="padding: 0.45rem 0.6rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%; font-size: 0.85rem; box-sizing: border-box; height: 35px;">
                    </div>
                </div>
                
                <!-- Table Area -->
                <div style="flex: 1; overflow-y: auto; min-height: 250px; border: 1px solid var(--border-color); border-radius: 8px;" class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Código</th>
                                <th>Fecha</th>
                                <th>Cliente</th>
                                <th>Placas</th>
                                <th>Nº Equipo</th>
                                <th>Total (Con IVA)</th>
                                <th>Estado</th>
                                <th style="text-align: right;">Acciones</th>
                            </tr>
                        </thead>
                        <tbody id="hist-table-body">
                            <!-- Loaded dynamically -->
                        </tbody>
                    </table>
                </div>
                
                <!-- Pagination -->
                <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 1rem; border-top: 1px solid var(--border-color); flex-wrap: wrap; gap: 1rem;">
                    <div style="font-size: 0.85rem; color: var(--text-secondary);" id="hist-pagination-info">
                        Mostrando 0-0 de 0 registros
                    </div>
                    <div style="display: flex; gap: 0.5rem; align-items: center;">
                        <button class="btn btn-secondary" id="hist-prev-page-btn" style="padding: 0.4rem 0.8rem; font-size: 0.8rem;"><i class="fa-solid fa-chevron-left"></i> Anterior</button>
                        <span style="font-size: 0.85rem; font-weight: bold; padding: 0 0.5rem; color: var(--primary);" id="hist-current-page-num">1</span>
                        <button class="btn btn-secondary" id="hist-next-page-btn" style="padding: 0.4rem 0.8rem; font-size: 0.8rem;">Siguiente <i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                </div>
            </div>
        </div>
    `;

    const rowsContainer = document.getElementById('budgets-list-rows');
    const searchInput = document.getElementById('budget-search');

    // ---- Modo selección (aprobar / enviar por correo varios presupuestos del mismo cliente) ----
    let selectionMode = false;
    const selectedIds = new Set();
    const budgetClientKey = (b) => String(b.Codigo_Cliente || b['Codigo Cliente'] || b.Nombre || '').trim();

    function refreshSelectionUI() {
        const firstSelected = selectedIds.size > 0
            ? db.presupuestos.find(b => selectedIds.has(b['ID Presupuesto']))
            : null;
        const lockedClient = firstSelected ? budgetClientKey(firstSelected) : null;

        rowsContainer.querySelectorAll('.sel-budget-cb').forEach(cb => {
            const id = cb.getAttribute('data-id');
            const b = db.presupuestos.find(x => x['ID Presupuesto'] === id);
            cb.checked = selectedIds.has(id);
            let blocked = '';
            if (!b || b.Estado != 1) blocked = 'Solo se pueden seleccionar presupuestos en estado Creado';
            else if (lockedClient && budgetClientKey(b) !== lockedClient) blocked = 'Solo se pueden seleccionar presupuestos del mismo cliente';
            cb.disabled = Boolean(blocked) && !cb.checked;
            cb.title = cb.disabled ? blocked : '';
        });

        document.querySelectorAll('.sel-col').forEach(el => { el.style.display = selectionMode ? '' : 'none'; });
        const n = selectedIds.size;
        const selectBtn = document.getElementById('select-mode-btn');
        const approveBtn = document.getElementById('bulk-approve-btn');
        const emailBtn = document.getElementById('bulk-email-btn');
        if (selectBtn) selectBtn.innerHTML = selectionMode
            ? '<i class="fa-solid fa-xmark"></i> Cancelar selección'
            : '<i class="fa-regular fa-square-check"></i> Seleccionar';
        if (approveBtn) {
            approveBtn.style.display = selectionMode ? '' : 'none';
            approveBtn.disabled = n === 0;
            approveBtn.innerHTML = `<i class="fa-regular fa-circle-check"></i> Aprobar (${n})`;
        }
        if (emailBtn) {
            emailBtn.style.display = selectionMode ? '' : 'none';
            emailBtn.disabled = n === 0;
            emailBtn.innerHTML = `<i class="fa-regular fa-paper-plane"></i> Enviar por correo (${n})`;
        }
    }

    function populateBudgetsList(filter = '') {
        if (!db.detalle_productos) db.detalle_productos = db['21 Detalle Presupuesto Producto'] || [];
        if (!db.detalle_mano_obra) db.detalle_mano_obra = db['11 Detalle Mano de Obra'] || [];

        rowsContainer.innerHTML = '';
        const filtered = db.presupuestos.filter(p => {
            if (p.Estado == 2 || p.Estado == 3 || p.Estado == 4 || p.Estado == 5) return false;
            
            const termMatch = (p['ID Presupuesto'] || '').toLowerCase().includes(filter.toLowerCase()) ||
                (p.Nombre || '').toLowerCase().includes(filter.toLowerCase()) ||
                (p.Placas || '').toLowerCase().includes(filter.toLowerCase());
                
            if (termMatch) return true;
            
            const vehicle = db.vehiculos.find(v => v.Placas === p.Placas || v.ID_Vehiculo === p.ID_Vehiculo) || {};
            return (vehicle.N_Equipo || '').toLowerCase().includes(filter.toLowerCase());
        });

        // Sort by creation date descending (newest first)
        filtered.sort((a, b) => {
            const dateA = new Date(a.Fecha).getTime() || 0;
            const dateB = new Date(b.Fecha).getTime() || 0;
            return dateB - dateA;
        });

        if (filtered.length === 0) {
            rowsContainer.innerHTML = '<tr><td colspan="10" style="text-align: center; color: var(--text-muted);">Sin resultados</td></tr>';
            return;
        }

        filtered.forEach(p => {
            let statusBadge = '';
            if (p.Estado == 1) statusBadge = '<span class="badge-tag badge-warning">Creado</span>';
            else if (p.Estado == 2) statusBadge = '<span class="badge-tag badge-primary">Aprobado</span>';
            else if (p.Estado == 3) statusBadge = '<span class="badge-tag badge-success">Facturado</span>';
            else if (p.Estado == 4) statusBadge = '<span class="badge-tag badge-danger">Anulado</span>';
            else statusBadge = '<span class="badge-tag badge-success">En Espera</span>';
            
            const isFacturado = p.Estado == 3;
            const isAnulado = p.Estado == 4;
            const isReadonly = isFacturado || isAnulado;
            const actionText = isReadonly ? '<i class="fa-regular fa-eye"></i> Ver' : '<i class="fa-regular fa-pen-to-square"></i> Editar';
            
            const deleteBtnHtml = isReadonly 
                ? `<button class="btn" style="padding: 0.2rem 0.45rem; font-size: 0.7rem; display: inline-flex; align-items: center; gap: 0.2rem; white-space: nowrap; background: rgba(255,255,255,0.05); color: var(--text-muted); border: none; cursor: not-allowed;" disabled title="No se puede eliminar un presupuesto facturado o anulado"><i class="fa-regular fa-trash-can"></i> Eliminar</button>`
                : `<button class="btn btn-delete-budget" data-id="${p['ID Presupuesto']}" style="padding: 0.2rem 0.45rem; font-size: 0.7rem; display: inline-flex; align-items: center; gap: 0.2rem; white-space: nowrap; background: #e74c3c; color: white; border: none; cursor: pointer;" title="Eliminar presupuesto"><i class="fa-regular fa-trash-can"></i> Eliminar</button>`;
            
            const vehicle = db.vehiculos.find(v => v.Placas === p.Placas || v.ID_Vehiculo === p.ID_Vehiculo) || {};
            const numEquipo = vehicle.N_Equipo || 'N/A';
            const grandTotal = getBudgetGrandTotal(p, db);

            const tr = document.createElement('tr');
            tr.innerHTML = html`
                <td class="sel-col" style="display: ${selectionMode ? '' : 'none'};"><input type="checkbox" class="sel-budget-cb" data-id="${escapeHtml(p['ID Presupuesto'])}"></td>
                <td><strong style="font-family:monospace;">${escapeHtml(p.Correlativo ? String(p.Correlativo) : '—')}</strong></td>
                <td><strong>${escapeHtml(p['ID Presupuesto'])}</strong></td>
                <td>${p.Fecha ? new Date(p.Fecha).toLocaleDateString('es-SV') : 'N/A'}</td>
                <td>${escapeHtml(p.Nombre)}</td>
                <td><span class="badge-tag badge-primary">${escapeHtml(p.Placas || 'N/A')}</span></td>
                <td><strong style="color:var(--cyan); font-family:monospace;">${escapeHtml(numEquipo)}</strong></td>
                <td><strong>$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></td>
                <td>${safe(statusBadge)}</td>
                <td>
                    <div style="display: flex; gap: 0.3rem;">
                        <a href="#presupuestos?id=${escapeHtml(p['ID Presupuesto'])}" class="btn btn-secondary" style="padding: 0.2rem 0.45rem; font-size: 0.7rem; display: inline-flex; align-items: center; gap: 0.2rem; white-space: nowrap;">${safe(actionText)}</a>
                        <button class="btn btn-secondary btn-view-budget-pdf" data-id="${escapeHtml(p['ID Presupuesto'])}" style="padding: 0.2rem 0.45rem; font-size: 0.7rem; display: inline-flex; align-items: center; gap: 0.2rem; white-space: nowrap;" title="Ver el presupuesto"><i class="fa-regular fa-eye"></i> Ver</button>
                        <button class="btn btn-secondary btn-download-budget-pdf" data-id="${escapeHtml(p['ID Presupuesto'])}" style="padding: 0.2rem 0.45rem; font-size: 0.7rem; display: inline-flex; align-items: center; gap: 0.2rem; white-space: nowrap;" title="Descargar el PDF"><i class="fa-solid fa-download"></i> Descargar</button>
                        <button class="btn btn-secondary btn-send-budget-email-row" data-id="${escapeHtml(p['ID Presupuesto'])}" style="padding: 0.2rem 0.45rem; font-size: 0.7rem; display: inline-flex; align-items: center; gap: 0.2rem; white-space: nowrap; color:#60a5fa;" title="Enviar presupuesto por correo electrónico al cliente"><i class="fa-regular fa-paper-plane"></i> Enviar por correo</button>
                        <button class="btn btn-approve-budget-shortcut" data-id="${escapeHtml(p['ID Presupuesto'])}" style="padding: 0.2rem 0.45rem; font-size: 0.7rem; display: inline-flex; align-items: center; gap: 0.2rem; white-space: nowrap; background: #2ecc71; color: white; border: none; cursor: pointer;" title="Aprobar presupuesto"><i class="fa-regular fa-circle-check"></i> Aprobar</button>
                        ${safe(deleteBtnHtml)}
                    </div>
                </td>
            `;
            rowsContainer.appendChild(tr);
        });
        refreshSelectionUI();

        // Bind ver / descargar PDF buttons
        rowsContainer.querySelectorAll('.btn-view-budget-pdf').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                exportBudgetPDF(btn.getAttribute('data-id'));
            });
        });
        rowsContainer.querySelectorAll('.btn-download-budget-pdf').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                downloadBudgetPdf(btn.getAttribute('data-id'));
            });
        });

        // Bind send budget email buttons
        rowsContainer.querySelectorAll('.btn-send-budget-email-row').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const id = btn.getAttribute('data-id');
                openSendBudgetEmailModal(id);
            });
        });

        // Bind approve buttons
        rowsContainer.querySelectorAll('.btn-approve-budget-shortcut').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const id = btn.getAttribute('data-id');
                const budgetObj = db.presupuestos.find(b => b['ID Presupuesto'] === id);
                if (!budgetObj) return;

                if (confirm(`¿Estás seguro de que deseas aprobar el presupuesto ${id}? El vehículo pasará al estado de reparación activa en el taller (Kanban).`)) {
                    budgetObj.Estado = 2;
                    saveDatabase(db);
                    showToast(`Presupuesto ${id} aprobado con éxito.`, "success");
                    populateBudgetsList(searchInput.value || '');
                }
            });
        });

        // Bind delete buttons
        rowsContainer.querySelectorAll('.btn-delete-budget').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const id = btn.getAttribute('data-id');
                if (confirm(`¿Estás seguro de que deseas eliminar permanentemente el presupuesto ${id}? Esta acción no se puede deshacer.`)) {
                    db.presupuestos = db.presupuestos.filter(b => b['ID Presupuesto'] !== id);
                    saveDatabase(db);
                    showToast("Presupuesto eliminado correctamente", "success");
                    populateBudgetsList(searchInput.value || '');
                }
            });
        });
    }

    searchInput.addEventListener('input', (e) => {
        populateBudgetsList(e.target.value);
    });

    rowsContainer.addEventListener('change', (e) => {
        const cb = e.target.closest('.sel-budget-cb');
        if (!cb) return;
        const id = cb.getAttribute('data-id');
        if (cb.checked) selectedIds.add(id); else selectedIds.delete(id);
        refreshSelectionUI();
    });

    document.getElementById('select-mode-btn').addEventListener('click', () => {
        selectionMode = !selectionMode;
        if (!selectionMode) selectedIds.clear();
        refreshSelectionUI();
    });

    document.getElementById('bulk-approve-btn').addEventListener('click', () => {
        const ids = [...selectedIds];
        if (ids.length === 0) return;
        if (!confirm(`¿Estás seguro de que deseas aprobar ${ids.length} presupuesto(s)? Los vehículos pasarán al estado de reparación activa en el taller (Kanban).`)) return;
        let approved = 0;
        ids.forEach(id => {
            const b = db.presupuestos.find(x => x['ID Presupuesto'] === id);
            if (b && b.Estado == 1) { b.Estado = 2; approved++; }
        });
        saveDatabase(db);
        showToast(`${approved} presupuesto(s) aprobado(s) con éxito.`, "success");
        selectedIds.clear();
        selectionMode = false;
        populateBudgetsList(searchInput.value || '');
    });

    document.getElementById('bulk-email-btn').addEventListener('click', () => {
        const ids = [...selectedIds];
        if (ids.length === 0) return;
        openBulkBudgetEmailModal(ids, () => {
            selectedIds.clear();
            selectionMode = false;
            populateBudgetsList(searchInput.value || '');
        });
    });

    document.getElementById('new-budget-direct-btn').addEventListener('click', () => {
        window.location.hash = '#presupuestos?action=new';
    });

    // Budget History Modal Logic
    let histCurrentPage = 1;
    const histPageSize = 20;
    let histFilteredBudgets = [];

    function populateHistoryList() {
        const histTableBody = document.getElementById('hist-table-body');
        if (!histTableBody) return;

        const term = document.getElementById('hist-filter-search').value.toLowerCase().trim();
        const equipo = document.getElementById('hist-filter-equipo').value.toLowerCase().trim();
        const stateFilter = document.getElementById('hist-filter-state').value;
        const fromDateStr = document.getElementById('hist-filter-from-date').value;
        const toDateStr = document.getElementById('hist-filter-to-date').value;
        const minAmountStr = document.getElementById('hist-filter-min-amount').value;

        // Perform memory-efficient filtering across all budgets
        histFilteredBudgets = db.presupuestos.filter(p => {
            // 1. Search term (Client name, budget ID, or plate number)
            if (term) {
                const idMatch = (p['ID Presupuesto'] || '').toLowerCase().includes(term);
                const nameMatch = (p.Nombre || '').toLowerCase().includes(term);
                const platesMatch = (p.Placas || '').toLowerCase().includes(term);
                if (!idMatch && !nameMatch && !platesMatch) return false;
            }

            // 2. Status filter
            if (stateFilter) {
                if (parseInt(p.Estado || 1) !== parseInt(stateFilter)) return false;
            }

            // 3. Date range filter
            if (fromDateStr) {
                const fromTime = new Date(fromDateStr + 'T00:00:00').getTime();
                const bTime = new Date(p.Fecha).getTime();
                if (isNaN(bTime) || bTime < fromTime) return false;
            }
            if (toDateStr) {
                const toTime = new Date(toDateStr + 'T23:59:59').getTime();
                const bTime = new Date(p.Fecha).getTime();
                if (isNaN(bTime) || bTime > toTime) return false;
            }

            // Look up vehicle for equipment number or total calculations if needed
            const vehicle = db.vehiculos.find(v => v.Placas === p.Placas || v.ID_Vehiculo === p.ID_Vehiculo) || {};

            // 4. Equipment Number filter
            if (equipo) {
                const eqMatch = (vehicle.N_Equipo || '').toLowerCase().includes(equipo);
                if (!eqMatch) return false;
            }

            const grandTotal = getBudgetGrandTotal(p, db);
            p._cachedTotal = grandTotal;
            p._cachedEquipo = vehicle.N_Equipo || 'N/A';

            // 5. Min amount filter
            if (minAmountStr) {
                const minVal = parseFloat(minAmountStr);
                if (isNaN(minVal) || grandTotal < minVal) return false;
            }

            return true;
        });

        // Sort filtered budgets by date descending
        histFilteredBudgets.sort((a, b) => {
            const dateA = new Date(a.Fecha).getTime() || 0;
            const dateB = new Date(b.Fecha).getTime() || 0;
            return dateB - dateA;
        });

        // Pagination calculations
        const totalRecords = histFilteredBudgets.length;
        const totalPages = Math.max(1, Math.ceil(totalRecords / histPageSize));
        
        if (histCurrentPage > totalPages) {
            histCurrentPage = totalPages;
        }

        const startIndex = (histCurrentPage - 1) * histPageSize;
        const endIndex = Math.min(startIndex + histPageSize, totalRecords);
        const pageBudgets = histFilteredBudgets.slice(startIndex, endIndex);

        // Update pagination labels
        document.getElementById('hist-current-page-num').textContent = histCurrentPage.toString();
        document.getElementById('hist-pagination-info').textContent = totalRecords === 0
            ? 'Mostrando 0-0 de 0 registros'
            : `Mostrando ${startIndex + 1}-${endIndex} de ${totalRecords} registros`;

        // Enable/Disable pagination buttons
        document.getElementById('hist-prev-page-btn').disabled = (histCurrentPage === 1);
        document.getElementById('hist-next-page-btn').disabled = (histCurrentPage === totalPages);

        histTableBody.innerHTML = '';

        if (pageBudgets.length === 0) {
            histTableBody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 2rem;">Sin registros coincidentes</td></tr>';
            return;
        }

        pageBudgets.forEach(p => {
            let statusBadge = '';
            const st = parseInt(p.Estado || 1);
            if (st === 1) statusBadge = '<span class="badge-tag badge-warning">Creado</span>';
            else if (st === 2) statusBadge = '<span class="badge-tag badge-primary">Aprobado</span>';
            else if (st === 3) statusBadge = '<span class="badge-tag badge-success">Facturado</span>';
            else if (st === 4) statusBadge = '<span class="badge-tag badge-danger">Anulado</span>';
            else if (st === 5) statusBadge = '<span class="badge-tag" style="background:rgba(168,85,247,0.1); color:#a855f7;">Finalizado</span>';
            else statusBadge = `<span class="badge-tag badge-secondary">Estado ${st}</span>`;

            const tr = document.createElement('tr');
            tr.innerHTML = html`
                <td><strong>${escapeHtml(p['ID Presupuesto'])}</strong></td>
                <td>${p.Fecha ? new Date(p.Fecha).toLocaleDateString('es-SV') : 'N/A'}</td>
                <td>${escapeHtml(p.Nombre)}</td>
                <td><span class="badge-tag badge-primary">${escapeHtml(p.Placas || 'N/A')}</span></td>
                <td><strong style="color:var(--cyan); font-family:monospace;">${escapeHtml(p._cachedEquipo)}</strong></td>
                <td><strong>$ ${p._cachedTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></td>
                <td>${safe(statusBadge)}</td>
                <td style="text-align: right;">
                    <div style="display: flex; gap: 0.5rem; justify-content: flex-end;">
                        <a href="#presupuestos?id=${escapeHtml(p['ID Presupuesto'])}" class="btn btn-secondary btn-hist-view" style="padding: 0.35rem 0.6rem; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 0.25rem;"><i class="fa-solid fa-eye"></i> Ver/Editar</a>
                    </div>
                </td>
            `;
            histTableBody.appendChild(tr);
        });

        // Close modal on detail view navigation clicks
        histTableBody.querySelectorAll('.btn-hist-view').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('budget-history-modal').style.display = 'none';
            });
        });
    }

    // Modal toggle
    const historyBtn = document.getElementById('history-budget-btn');
    const historyModal = document.getElementById('budget-history-modal');
    
    if (historyBtn && historyModal) {
        historyBtn.addEventListener('click', (e) => {
            e.preventDefault();
            historyModal.style.display = 'block';
            histCurrentPage = 1;
            populateHistoryList();
        });
    }

    const closeHistoryBtn = document.getElementById('close-history-modal');
    if (closeHistoryBtn && historyModal) {
        closeHistoryBtn.addEventListener('click', () => {
            historyModal.style.display = 'none';
        });
    }

    window.addEventListener('click', (e) => {
        if (e.target === historyModal) {
            historyModal.style.display = 'none';
        }
    });

    // Pagination events
    const prevBtn = document.getElementById('hist-prev-page-btn');
    if (prevBtn) {
        prevBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (histCurrentPage > 1) {
                histCurrentPage--;
                populateHistoryList();
            }
        });
    }

    const nextBtn = document.getElementById('hist-next-page-btn');
    if (nextBtn) {
        nextBtn.addEventListener('click', (e) => {
            e.preventDefault();
            const totalRecords = histFilteredBudgets.length;
            const totalPages = Math.ceil(totalRecords / histPageSize);
            if (histCurrentPage < totalPages) {
                histCurrentPage++;
                populateHistoryList();
            }
        });
    }

    // Filter change/input events
    const filterInputs = [
        'hist-filter-search',
        'hist-filter-equipo',
        'hist-filter-state',
        'hist-filter-from-date',
        'hist-filter-to-date',
        'hist-filter-min-amount'
    ];

    filterInputs.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            const evType = el.tagName === 'SELECT' || el.type === 'date' ? 'change' : 'input';
            el.addEventListener(evType, () => {
                histCurrentPage = 1;
                populateHistoryList();
            });
        }
    });

    populateBudgetsList();
}

// BUDGET EDITOR SUB-VIEW
export function renderBudgetEditor(container, budget) {
    const db = getDatabase();
    const isNew = (budget === null);
    const activeUser = getActiveUser();
    const isAdmin = activeUser && (activeUser.Nivel_Acceso === 'Administrador');
    const config = getWorkshopConfig(db);
    const tipoComision = config.tipo_comision || 'general';
    const isDetailed = tipoComision === 'detallada';
    const habilitarRepuestosCliente = db.saas_state?.workshopData?.features?.habilitar_repuestos_cliente === true;
    
    if (isNew) {
        budget = {
            "ID Presupuesto": "PRES-CS-" + Math.floor(Date.now() / 1000).toString().substring(3),
            Fecha: Date.now(),
            Codigo_Cliente: '',
            Nombre: '',
            ID_Vehiculo: '',
            Placas: '',
            Kilometraje: '',
            Estado: 1, // Iniciado
            "% Impuesto": 0.13,
            AplicaPercepcion: 0,
            AplicaRetencion: 0,
            Tecnico_Asignado: db.tecnicos[0] ? db.tecnicos[0].Tecnico_ID : '',
            Asesor_Asignado: '',
            Orden_Compra: '',
            Fallas_Detectadas: '',
            "Pagado?": "NO"
        };
    }

    window.currentEditingBudgetId = budget['ID Presupuesto'];
    
    if (!db.detalle_productos) db.detalle_productos = db['21 Detalle Presupuesto Producto'] || [];
    if (!db.detalle_mano_obra) db.detalle_mano_obra = db['11 Detalle Mano de Obra'] || [];
    
    let budgetProducts = isNew ? [] : db.detalle_productos.filter(dp => dp['ID_Presupuesto DPP'] === budget['ID Presupuesto']);
    let budgetLabor = isNew ? [] : db.detalle_mano_obra.filter(dm => dm['ID_Presupuesto MO'] === budget['ID Presupuesto']);
    
    const client = isNew ? null : (db.clientes.find(c => c.Codigo_Cliente === budget.Codigo_Cliente) || { Nombre: budget.Nombre });
    const vehicle = isNew ? null : (db.vehiculos.find(v => v.ID_Vehiculo === budget.ID_Vehiculo) || { Placas: budget.Placas || 'N/A', Marca: 'N/A', Modelo: 'N/A' });
    const techsHTML = db.tecnicos.map(t => `<option value="${t.Tecnico_ID}" ${budget.Tecnico_Asignado === t.Tecnico_ID ? 'selected' : ''}>${t.Nombre_Completo}</option>`).join('');
    const advisorsHTML = db.tecnicos.map(t => `<option value="${t.Tecnico_ID}" ${budget.Asesor_Asignado === t.Tecnico_ID ? 'selected' : ''}>${t.Nombre_Completo}</option>`).join('');

    // Generate header HTML
    let headerHTML = '';
    if (isNew) {
        headerHTML = `
            <div class="glass-card" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                <button type="button" class="btn btn-secondary" style="cursor: default; padding: 0.3rem 0.7rem; font-size: 0.8rem; margin-bottom: 0.75rem; display: inline-flex; align-items: center; gap: 0.4rem;" title="Número correlativo de este presupuesto"><i class="fa-solid fa-hashtag"></i> Correlativo: <strong>${peekNextBudgetCorrelativo(db)}</strong></button>
                <h3 style="margin-bottom: 1.25rem; color: var(--primary); font-family: var(--font-heading); display:flex; align-items:center; gap:0.5rem;"><i class="fa-solid fa-file-invoice-dollar"></i> Crear Nueva Cotización</h3>
                <div class="form-row">
                    <div class="form-group">
                        <label>1. Seleccionar Cliente</label>
                        <select id="editor-client-select" required style="padding: 0.65rem;">
                            <option value="">-- Busque y seleccione Cliente --</option>
                            ${safe(db.clientes.map(c => `<option value="${escapeHtml(c.Codigo_Cliente)}">${escapeHtml(c.Nombre)}</option>`).join(''))}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>2. Seleccionar Vehículo</label>
                        <select id="editor-vehicle-select" required disabled style="padding: 0.65rem;">
                            <option value="">-- Elija vehículo (seleccione cliente primero) --</option>
                        </select>
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Kilometraje / Odómetro</label>
                        <input type="text" id="editor-odo" placeholder="Ej. 120,000 Km" style="padding: 0.6rem;">
                    </div>
                    <div class="form-group">
                        <label>Técnico Asignado</label>
                        <select id="editor-tech-select" style="padding: 0.6rem;">
                            ${safe(techsHTML)}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Asesor Comercial</label>
                        <select id="editor-advisor-select" style="padding: 0.6rem;">
                            <option value="">-- Sin Asignar --</option>
                            ${safe(advisorsHTML)}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Orden de Compra</label>
                        <input type="text" id="editor-purchase-order" placeholder="N° Orden de Compra" style="padding: 0.6rem;" value="${escapeHtml(budget.Orden_Compra || '')}">
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Fallas Detectadas / Diagnóstico Final</label>
                    <input type="text" id="editor-fallas" placeholder="Escriba fallas reportadas o diagnóstico inicial..." style="padding: 0.65rem;">
                </div>
                <div class="form-group" style="margin-top: 1rem;">
                    <label>Observaciones Generales / Recomendaciones</label>
                    <input type="text" id="editor-observaciones" placeholder="Escriba observaciones o recomendaciones adicionales..." style="padding: 0.65rem;">
                </div>
            </div>
        `;
    } else {
        const ingestLinkHTML = budget.Ingreso_ID ? `
            <p style="margin-top: 0.5rem; font-size: 0.8rem; color: var(--primary);">
                <i class="fa-solid fa-file-signature"></i> Recepción enlazada: 
                <a href="#ingresos?id=${escapeHtml(budget.Ingreso_ID)}" style="color: var(--primary); font-weight: bold; text-decoration: underline;">${escapeHtml(budget.Ingreso_ID)}</a>
            </p>
        ` : '';

        headerHTML = `
            <div class="glass-card" style="padding: 1.25rem; margin-bottom: 1.5rem;">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
                    <div>
                        ${budget.Correlativo ? `<button type="button" class="btn btn-secondary" style="cursor: default; padding: 0.3rem 0.7rem; font-size: 0.8rem; margin-right: 0.5rem; display: inline-flex; align-items: center; gap: 0.4rem;" title="Número correlativo de este presupuesto"><i class="fa-solid fa-hashtag"></i> Correlativo: <strong>${escapeHtml(String(budget.Correlativo))}</strong></button>` : ''}
                        <span class="badge-tag badge-primary" style="font-family: var(--font-heading); font-size: 1rem;">${escapeHtml(budget['ID Presupuesto'])}</span>
                        <h2 style="margin-top: 0.5rem;">${escapeHtml(client.Nombre)}</h2>
                        <p style="color: var(--text-secondary); font-size: 0.85rem;">Vehículo: <strong>${escapeHtml(vehicle.Placas)} (${escapeHtml(vehicle.Marca)} ${escapeHtml(vehicle.Modelo)})</strong> • Nº Equipo: <strong>${escapeHtml(vehicle.N_Equipo || 'N/A')}</strong> • Odómetro: ${escapeHtml(budget.Kilometraje || '0')}</p>
                        ${ingestLinkHTML}
                    </div>
                    <div style="display: flex; gap: 0.75rem;">
                        <div class="form-group" style="width: 160px;">
                            <label>Asesor</label>
                            <select id="editor-advisor-select" style="padding: 0.5rem;" ${budget.Estado != 1 ? 'disabled' : ''}>
                                <option value="">-- Sin Asignar --</option>
                                ${safe(advisorsHTML)}
                            </select>
                        </div>
                        <div class="form-group" style="width: 160px;">
                            <label>Técnico Asignado</label>
                            <select id="editor-tech-select" style="padding: 0.5rem;" ${budget.Estado != 1 ? 'disabled' : ''}>
                                ${safe(techsHTML)}
                            </select>
                        </div>
                        <div class="form-group" style="width: 160px;">
                            <label>Orden de Compra</label>
                            <input type="text" id="editor-purchase-order" placeholder="N° Orden de Compra" style="padding: 0.5rem;" value="${escapeHtml(budget.Orden_Compra || '')}" ${(budget.Estado == 3 || budget.Estado == 4) ? 'disabled' : ''}>
                        </div>
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Fallas Detectadas / Diagnóstico Final</label>
                    <input type="text" id="editor-fallas" value="${escapeHtml(budget.Fallas_Detectadas || 'Diagnóstico general')}" style="padding: 0.6rem;" ${budget.Estado != 1 ? 'disabled' : ''}>
                </div>
                <div class="form-group" style="margin-top: 1rem;">
                    <label>Observaciones Generales / Recomendaciones</label>
                    <input type="text" id="editor-observaciones" value="${escapeHtml(budget.Observaciones || '')}" placeholder="Escriba observaciones o recomendaciones adicionales..." style="padding: 0.6rem;" ${budget.Estado != 1 ? 'disabled' : ''}>
                </div>
            </div>
        `;
    }

    const promoOptions = (db.promociones || []).filter(p => p.Estado === 'Activo' || (budget.ID_Promocion && p.ID_Promocion === budget.ID_Promocion)).map(p => {
        const isSelected = budget.ID_Promocion === p.ID_Promocion ? 'selected' : '';
        const desc = p.Tipo === 'monto_fijo' ? `$${parseFloat(p.Valor).toFixed(2)}` : `${parseFloat(p.Valor)}%`;
        return `<option value="${escapeHtml(p.ID_Promocion)}" ${isSelected}>${escapeHtml(p.Nombre)} (${desc})</option>`;
    }).join('');

    container.innerHTML = html`
        <div class="budget-editor" id="budget-editor-layout">
            <div class="items-section">
                <!-- Header Info Card -->
                ${safe(headerHTML)}

                <!-- Products (Spare Parts) Detail -->
                <div class="glass-card" id="editor-products-card" style="${isNew ? 'opacity: 0.4; pointer-events: none; transition: opacity 0.3s;' : ''}">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                        <h3>Repuestos y Refacciones</h3>
                        <button class="btn btn-primary" id="add-prod-item-btn" style="padding: 0.4rem 0.8rem; font-size: 0.8rem;" ${isNew || budget.Estado != 1 ? 'disabled' : ''}><i class="fa-solid fa-plus"></i> Agregar Repuesto</button>
                    </div>
                    
                    <div class="item-row" style="grid-template-columns: 80px 2.2fr 1.3fr 0.8fr 1fr 1fr 50px; background-color: var(--border-color); font-weight: bold; border: none; padding: 0.5rem 0.75rem; border-radius: var(--radius-sm); font-size: 0.8rem;">
                        <div>Código</div>
                        <div>Descripción</div>
                        <div>Técnico</div>
                        <div>Cantidad</div>
                        <div>Precio Unit.</div>
                        <div style="text-align: right;">Total</div>
                        <div></div>
                    </div>
                    
                    <div id="budget-products-rows" style="margin-top: 0.5rem;">
                        <!-- Injected -->
                    </div>
                </div>

                <!-- Labor Detail -->
                <div class="glass-card" id="editor-labor-card" style="${isNew ? 'opacity: 0.4; pointer-events: none; transition: opacity 0.3s;' : ''}">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                        <h3>Mano de Obra y Servicios</h3>
                        <button class="btn btn-primary" id="add-labor-item-btn" style="padding: 0.4rem 0.8rem; font-size: 0.8rem;" ${isNew || budget.Estado != 1 ? 'disabled' : ''}><i class="fa-solid fa-plus"></i> Agregar Servicio</button>
                    </div>
                    
                    <div class="item-row" style="grid-template-columns: 80px 2.2fr 1.3fr 0.8fr 1fr 1fr 50px; background-color: var(--border-color); font-weight: bold; border: none; padding: 0.5rem 0.75rem; border-radius: var(--radius-sm); font-size: 0.8rem;">
                        <div>Código</div>
                        <div>Descripción del Servicio</div>
                        <div>Técnico</div>
                        <div>Cantidad</div>
                        <div>Precio Unit.</div>
                        <div style="text-align: right;">Total</div>
                        <div></div>
                    </div>
                    
                    <div id="budget-labor-rows" style="margin-top: 0.5rem;">
                        <!-- Injected -->
                    </div>
                </div>

                <!-- Customer-provided Parts (Solicitud de Repuestos) -->
                ${habilitarRepuestosCliente ? safe(`
                <div class="glass-card" id="editor-customer-parts-card" style="${isNew ? 'opacity: 0.4; pointer-events: none; transition: opacity 0.3s;' : ''}">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                        <h3>Solicitud de Repuestos (Traídos por Cliente)</h3>
                        <button class="btn btn-primary" id="add-customer-part-btn" style="padding: 0.4rem 0.8rem; font-size: 0.8rem;" ${(isNew || (budget.Estado == 3 || budget.Estado == 4)) ? 'disabled' : ''}><i class="fa-solid fa-plus"></i> Agregar Fila</button>
                    </div>
                    
                    <div class="item-row" style="grid-template-columns: 2.2fr 1fr 50px; background-color: var(--border-color); font-weight: bold; border: none; padding: 0.5rem 0.75rem; border-radius: var(--radius-sm); font-size: 0.8rem;">
                        <div>Descripción del Repuesto</div>
                        <div>Cantidad</div>
                        <div></div>
                    </div>
                    
                    <div id="budget-customer-parts-rows" style="margin-top: 0.5rem;">
                        <!-- Injected -->
                    </div>
                </div>
                `) : ''}
            </div>

            <!-- Summary Sticky Sidebar -->
            <div class="summary-sidebar glass-card" id="editor-summary-card" style="${isNew ? 'opacity: 0.4; pointer-events: none; transition: opacity 0.3s;' : ''}">
                <h3>Resumen Presupuesto</h3>
                <p style="color: var(--text-secondary); font-size: 0.8rem; margin-bottom: 1.5rem;">Condiciones fiscales aplicadas</p>
                
                <div class="form-group">
                    <label>Estado del Presupuesto</label>
                    <select id="editor-state" style="padding: 0.5rem; font-weight: 600;" ${budget.Estado != 1 ? 'disabled' : ''}>
                        <option value="1" ${budget.Estado == 1 ? 'selected' : ''}>1 - Creado</option>
                        <option value="2" ${budget.Estado == 2 ? 'selected' : ''} ${!isAdmin ? 'disabled' : ''}>2 - Aprobado ${!isAdmin ? '(Solo Admin)' : ''}</option>
                        <option value="5" ${budget.Estado == 5 ? 'selected' : ''} disabled>5 - Trabajos Finalizados</option>
                        <option value="3" ${budget.Estado == 3 ? 'selected' : ''} disabled>3 - Facturado</option>
                        <option value="4" ${budget.Estado == 4 ? 'selected' : ''} disabled>4 - Anulado</option>
                    </select>
                </div>

                <div class="form-group" style="margin-top: 1rem;">
                    <label>Aplicar Promoción</label>
                    <select id="editor-promocion-select" style="padding: 0.5rem;" ${budget.Estado != 1 ? 'disabled' : ''}>
                        <option value="">Sin promoción / descuento</option>
                        ${safe(promoOptions)}
                    </select>
                </div>
                
                <div style="border-top: 1px solid var(--border-color); margin-top: 1rem; padding-top: 1rem;">
                    <div class="summary-row"><span>Suma Repuestos:</span><span id="sum-products">$0.00</span></div>
                    <div class="summary-row"><span>Suma Mano Obra:</span><span id="sum-labor">$0.00</span></div>
                    <div class="summary-row"><span>Subtotal:</span><span id="sum-subtotal" style="font-weight: 600;">$0.00</span></div>
                    
                    <div id="discount-section">
                        <!-- Shows discount if applicable -->
                    </div>

                    <div class="summary-row" id="subtotal-neto-row" style="display: none;"><span>Subtotal Neto:</span><span id="subtotal-neto" style="font-weight: 600;">$0.00</span></div>
                    
                    <div class="summary-row"><span>IVA (13%):</span><span id="tax-iva">$0.00</span></div>
                    
                    <div id="ret-per-section">
                        <!-- Shows retention/perception if applicable -->
                    </div>
                    
                    <div class="summary-total">Total: <span id="grand-total">$0.00</span></div>
                </div>

                ${safe((budget.Estado != 1) ? `
                <div style="background: ${budget.Estado == 4 ? 'rgba(231, 76, 60, 0.1)' : budget.Estado == 5 ? 'rgba(168, 85, 247, 0.1)' : budget.Estado == 2 ? 'rgba(52, 152, 219, 0.1)' : 'rgba(46, 204, 113, 0.1)'}; border: 1px solid ${budget.Estado == 4 ? 'var(--danger)' : budget.Estado == 5 ? '#a855f7' : budget.Estado == 2 ? 'var(--primary)' : 'var(--success)'}; padding: 0.75rem; border-radius: 6px; font-size: 0.8rem; color: ${budget.Estado == 4 ? 'var(--danger)' : budget.Estado == 5 ? '#a855f7' : budget.Estado == 2 ? 'var(--primary)' : 'var(--success)'}; display: flex; align-items: center; gap: 0.5rem; margin-top: 1rem;">
                    <i class="fa-solid ${budget.Estado == 4 ? 'fa-ban' : budget.Estado == 5 ? 'fa-circle-check' : budget.Estado == 2 ? 'fa-screwdriver-wrench' : 'fa-circle-check'}"></i>
                    <span>${
                        budget.Estado == 2 ? 'Presupuesto aprobado. Reparaciones en proceso en el taller (Lectura).' : 
                        budget.Estado == 5 ? 'Trabajos finalizados en el taller. Listo para facturación (Lectura).' : 
                        budget.Estado == 4 ? 'DTE o Presupuesto Anulado / Rechazado (Lectura).' : 
                        'Presupuesto facturado y entregado (Lectura).'
                    }</span>
                </div>
                ` : '')}

                <div style="display: flex; flex-direction: column; gap: 0.75rem; margin-top: 1.5rem;">
                    ${safe((!isNew && budget.Estado == 1 && isAdmin) ? `
                        <button class="btn btn-success" id="approve-budget-shortcut-btn" style="background: var(--success);"><i class="fa-solid fa-check-double"></i> Aprobar Presupuesto</button>
                        <button class="btn btn-danger" id="reject-budget-shortcut-btn" style="background: var(--danger); border: none; color: white;"><i class="fa-solid fa-ban"></i> Rechazar Cotización</button>
                    ` : '')}
                    <button class="btn btn-primary" id="save-budget-btn" ${(budget.Estado == 3 || budget.Estado == 4) ? 'disabled style="opacity: 0.5; pointer-events: none;"' : ''}><i class="fa-solid fa-floppy-disk"></i> Guardar Cotización</button>
                    ${safe((!isNew && budget.Estado == 2) ? `
                        <button class="btn btn-success" id="finalize-work-btn" style="background: #a855f7; border: none; color: white;"><i class="fa-solid fa-circle-check"></i> Finalizar Trabajos</button>
                        <button class="btn btn-warning" id="revert-to-draft-btn" style="background: #f59e0b; color: white; border: none;"><i class="fa-solid fa-rotate-left"></i> Devolver a Borrador</button>
                    ` : '')}
                    ${safe((!isNew && budget.Estado == 5) ? `
                        <button class="btn btn-success" id="facturar-budget-shortcut-btn"><i class="fa-solid fa-wallet"></i> Facturar DTE</button>
                        <button class="btn btn-warning" id="reopen-work-btn" style="background: #f59e0b; color: white; border: none;"><i class="fa-solid fa-wrench"></i> Reabrir Reparación</button>
                    ` : '')}
                    ${safe((!isNew && budget.Estado == 4 && isAdmin) ? `<button class="btn btn-warning" id="recover-budget-btn" style="background: #f59e0b; color: white; font-weight: bold; border: none; box-shadow: 0 0 10px rgba(245, 158, 11, 0.4);"><i class="fa-solid fa-rotate-left"></i> Recuperar Presupuesto</button>` : '')}
                    ${safe(!isNew ? `<button class="btn btn-secondary" id="send-budget-email-editor-btn" type="button" style="color: #60a5fa;"><i class="fa-solid fa-paper-plane"></i> Enviar por correo</button>` : '')}
                    ${safe(!isNew ? `<button class="btn btn-secondary" id="view-budget-btn" type="button"><i class="fa-regular fa-eye"></i> Ver</button><button class="btn btn-secondary" id="download-budget-btn" type="button"><i class="fa-solid fa-download"></i> Descargar</button>` : '')}
                    <button class="btn btn-secondary" onclick="window.location.hash='${
                        (budget.Estado == 3 || budget.Estado == 5) ? '#facturador' : 
                        (budget.Estado == 2) ? '#kanban' : '#presupuestos'
                    }'"><i class="fa-solid fa-arrow-left"></i> Volver</button>
                </div>
            </div>
        </div>

        <!-- Add Product Item Modal -->
        <div id="item-prod-modal" class="modal">
            <div class="modal-content glass-card">
                <div class="modal-header">
                    <h2>Buscar Repuesto</h2>
                    <button class="close-modal-btn" id="close-item-prod-modal">&times;</button>
                </div>
                <div class="form-group">
                    <label>Buscar en catálogo</label>
                    <input type="text" id="search-catalogo-prod" placeholder="Escribe descripción o código...">
                </div>
                <div class="scrollable-list" id="catalogo-prod-results" style="max-height: 420px; overflow-y: auto;">
                    <!-- Results dynamic -->
                </div>
            </div>
        </div>

        <!-- Add Labor Item Modal -->
        <div id="item-labor-modal" class="modal">
            <div class="modal-content glass-card">
                <div class="modal-header">
                    <h2>Buscar Servicio (Mano de Obra)</h2>
                    <button class="close-modal-btn" id="close-item-labor-modal">&times;</button>
                </div>
                <div class="form-group">
                    <label>Buscar en catálogo</label>
                    <input type="text" id="search-catalogo-labor" placeholder="Escribe descripción de servicio...">
                </div>
                <div class="scrollable-list" id="catalogo-labor-results" style="max-height: 420px; overflow-y: auto;">
                    <!-- Results dynamic -->
                </div>
            </div>
        </div>
    `;

    const productsContainer = document.getElementById('budget-products-rows');
    const laborContainer = document.getElementById('budget-labor-rows');

    // Load actual catalog products & labor for modals
    const prodModal = document.getElementById('item-prod-modal');
    const laborModal = document.getElementById('item-labor-modal');
    const searchProdInput = document.getElementById('search-catalogo-prod');
    const searchLaborInput = document.getElementById('search-catalogo-labor');
    const prodResults = document.getElementById('catalogo-prod-results');
    const laborResults = document.getElementById('catalogo-labor-results');

    // Local temporary copies of products/labor rows so we don't save to db until user clicks save
    let tempProducts = budgetProducts.map(item => {
        const prod = db.productos && db.productos.find(x => x['ID_ Producto'] === item['ID_Producto DPP']);
        return {
            ...item,
            Descripcion: stripProductApplication(item.Descripcion, prod)
        };
    });
    let tempLabor = [...budgetLabor];
    let tempRepuestosCliente = [...(budget.Repuestos_Cliente || [])];
    let _autoSaveTimer = null;

    function autoSaveBudget(immediate = false) {
        if (!budget || !budget['ID Presupuesto']) return;

        const performAutoSave = () => {
            // El sincronizador puede reemplazar el presupuesto en memoria mientras el editor esta abierto:
            // se adopta la version vigente para que los cambios se guarden sobre la que se sube a la nube.
            const liveBudget = (db.presupuestos || []).find(b => b['ID Presupuesto'] === budget['ID Presupuesto']);
            if (liveBudget && liveBudget !== budget) budget = liveBudget;
            // Auto-update header fields if elements exist
            const fallasEl = document.getElementById('editor-fallas');
            if (fallasEl) {
                budget.Fallas_Detectadas = fallasEl.value;
            }
            const obsEl = document.getElementById('editor-observaciones');
            if (obsEl) {
                budget.Observaciones = obsEl.value;
            }
            const techEl = document.getElementById('editor-tech-select');
            if (techEl) {
                budget.Tecnico_Asignado = techEl.value;
            }
            const advisorEl = document.getElementById('editor-advisor-select');
            if (advisorEl) {
                budget.Asesor_Asignado = advisorEl.value;
            }
            const poEl = document.getElementById('editor-purchase-order');
            if (poEl) {
                budget.Orden_Compra = poEl.value.trim().toUpperCase();
            }
            const stateEl = document.getElementById('editor-state');
            if (stateEl) {
                budget.Estado = parseInt(stateEl.value);
            }
            const odoEl = document.getElementById('editor-odo');
            if (odoEl) {
                budget.Kilometraje = odoEl.value;
            }

            const config = getWorkshopConfig(db);
            budget.Tipo_Comision = config.tipo_comision || 'general';

            // Save details
            db.detalle_productos = db.detalle_productos.filter(dp => dp['ID_Presupuesto DPP'] !== budget['ID Presupuesto']).concat(tempProducts);
            db.detalle_mano_obra = db.detalle_mano_obra.filter(dm => dm['ID_Presupuesto MO'] !== budget['ID Presupuesto']).concat(tempLabor);
            db['21 Detalle Presupuesto Producto'] = db.detalle_productos;
            db['11 Detalle Mano de Obra'] = db.detalle_mano_obra;
            if (habilitarRepuestosCliente) {
                budget.Repuestos_Cliente = tempRepuestosCliente;
            }

            // If it is a new budget and client+vehicle are selected, make sure it's in the list
            if (isNew && budget.Codigo_Cliente && budget.ID_Vehiculo) {
                const exists = db.presupuestos.some(b => b['ID Presupuesto'] === budget['ID Presupuesto']);
                if (!exists) {
                    assignBudgetCorrelativo(db, budget);
                    db.presupuestos.unshift(budget);
                }
            }

            saveDatabase(db);
        };

        if (immediate) {
            clearTimeout(_autoSaveTimer);
            performAutoSave();
        } else {
            clearTimeout(_autoSaveTimer);
            _autoSaveTimer = setTimeout(performAutoSave, 400);
        }
    }

    // Helper functions for Creation Mode dropdowns
    if (isNew) {
        makeSelectSearchable('editor-client-select', 'Buscar cliente...');
        makeSelectSearchable('editor-vehicle-select', 'Buscar vehículo...');
        
        const clientSelect = document.getElementById('editor-client-select');
        const vehicleSelect = document.getElementById('editor-vehicle-select');
        
        clientSelect.addEventListener('change', (e) => {
            const clientCode = e.target.value;
            if (!clientCode) {
                vehicleSelect.innerHTML = '<option value="">-- Elija vehículo (seleccione cliente primero) --</option>';
                vehicleSelect.disabled = true;
                disableEditorModules();
                return;
            }
            
            const selectedClient = db.clientes.find(c => c.Codigo_Cliente === clientCode);
            budget.Codigo_Cliente = clientCode;
            budget.Nombre = selectedClient.Nombre;
            budget['% Impuesto'] = selectedClient['% Impuesto'] || 0.13;
            budget.AplicaPercepcion = selectedClient.AplicaPercepcion || 0;
            budget.AplicaRetencion = selectedClient.AplicaRetencion || 0;
            
            // Populate vehicles
            const clientVehicles = db.vehiculos.filter(v => v.Codigo_Cliente === clientCode);
            vehicleSelect.innerHTML = '<option value="">-- Seleccione Vehículo --</option>';
            clientVehicles.forEach(v => {
                const opt = document.createElement('option');
                opt.value = v.ID_Vehiculo;
                opt.textContent = `${v.Placas} - ${v.Marca} ${v.Modelo} (${v.Año})${v.N_Equipo ? ' • Eq: ' + v.N_Equipo : ''}`;
                vehicleSelect.appendChild(opt);
            });
            
            if (clientVehicles.length > 0) {
                vehicleSelect.disabled = false;
            } else {
                vehicleSelect.innerHTML = '<option value="">-- Sin vehículos (Registrar primero) --</option>';
                vehicleSelect.disabled = true;
                showToast("Este cliente no tiene vehículos. Regístralo en Clientes y Autos primero.", "warning");
            }
            disableEditorModules();
        });
        
        vehicleSelect.addEventListener('change', (e) => {
            const vehId = e.target.value;
            if (!vehId) {
                disableEditorModules();
                return;
            }
            
            const selectedVeh = db.vehiculos.find(v => v.ID_Vehiculo === vehId);
            budget.ID_Vehiculo = vehId;
            budget.Placas = selectedVeh.Placas;
            
            // Enable items editor
            enableEditorModules();
            calculateTotals();
            autoSaveBudget();
        });
        
        function disableEditorModules() {
            document.getElementById('editor-products-card').style.opacity = '0.4';
            document.getElementById('editor-products-card').style.pointerEvents = 'none';
            document.getElementById('add-prod-item-btn').disabled = true;
            
            document.getElementById('editor-labor-card').style.opacity = '0.4';
            document.getElementById('editor-labor-card').style.pointerEvents = 'none';
            document.getElementById('add-labor-item-btn').disabled = true;
            
            if (habilitarRepuestosCliente) {
                const card = document.getElementById('editor-customer-parts-card');
                if (card) {
                    card.style.opacity = '0.4';
                    card.style.pointerEvents = 'none';
                }
                const btn = document.getElementById('add-customer-part-btn');
                if (btn) {
                    btn.disabled = true;
                }
            }
            
            document.getElementById('editor-summary-card').style.opacity = '0.4';
            document.getElementById('editor-summary-card').style.pointerEvents = 'none';
        }
        
        function enableEditorModules() {
            document.getElementById('editor-products-card').style.opacity = '1';
            document.getElementById('editor-products-card').style.pointerEvents = 'all';
            document.getElementById('add-prod-item-btn').disabled = false;
            
            document.getElementById('editor-labor-card').style.opacity = '1';
            document.getElementById('editor-labor-card').style.pointerEvents = 'all';
            document.getElementById('add-labor-item-btn').disabled = false;
            
            if (habilitarRepuestosCliente) {
                const card = document.getElementById('editor-customer-parts-card');
                if (card) {
                    card.style.opacity = '1';
                    card.style.pointerEvents = 'all';
                }
                const btn = document.getElementById('add-customer-part-btn');
                if (btn) {
                    btn.disabled = false;
                }
            }
            
            document.getElementById('editor-summary-card').style.opacity = '1';
            document.getElementById('editor-summary-card').style.pointerEvents = 'all';
        }
    }

    function renderTempRows() {
        const isLocked = budget.Estado != 1;
        productsContainer.innerHTML = '';
        tempProducts.forEach((item, index) => {
            const prod = db.productos && db.productos.find(x => x['ID_ Producto'] === item['ID_Producto DPP']);
            if (prod) {
                item.Descripcion = stripProductApplication(item.Descripcion, prod);
            }
            const row = document.createElement('div');
            row.className = 'item-row';
            
            row.style.gridTemplateColumns = '80px 2.2fr 1.3fr 0.8fr 1fr 1fr 50px';
            const currentTechId = item.Tecnico_ID || '';
            const tech = db.tecnicos.find(t => t.Tecnico_ID === currentTechId) || { Nombre_Completo: 'Sin Técnico' };
            const techOptions = '<option value="">-- Seleccione Técnico --</option>' + db.tecnicos.map(t => `<option value="${t.Tecnico_ID}" ${currentTechId === t.Tecnico_ID ? 'selected' : ''}>${t.Nombre_Completo}</option>`).join('');
            let techCol = isAdmin 
                ? `<div><select class="row-tech" data-type="product" data-idx="${index}" style="padding: 0.25rem 0.35rem; font-size: 0.8rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%;" ${isLocked ? 'disabled' : ''}>${techOptions}</select></div>`
                : `<div><span class="badge-tag badge-secondary" style="font-size: 0.75rem;">${escapeHtml(tech.Nombre_Completo)}</span></div>`;

            row.innerHTML = html`
                <div><small class="text-muted">${escapeHtml(item['ID_Producto DPP'] || 'PROD')}</small></div>
                <div><strong>${escapeHtml(item.Descripcion)}</strong></div>
                ${safe(techCol)}
                <div><input type="number" class="row-qty" data-type="product" data-idx="${index}" value="${item.Cantidad}" min="1" style="padding: 0.35rem; width: 60px;" ${isLocked ? 'disabled' : ''}></div>
                <div><input type="number" class="row-price" data-type="product" data-idx="${index}" value="${item.PrecioUnitario}" step="0.01" style="padding: 0.35rem; width: 80px;" ${isLocked ? 'disabled' : ''}></div>
                <div style="text-align: right; font-weight: bold;">$ ${(parseFloat(item.PrecioUnitario || 0) * parseInt(item.Cantidad || 1)).toFixed(2)}</div>
                <div><button class="icon-btn btn-danger delete-row-btn" data-type="product" data-idx="${index}" style="width: 30px; height: 30px;" ${isLocked ? 'disabled style="opacity: 0.4; pointer-events: none;"' : ''}><i class="fa-solid fa-trash"></i></button></div>
            `;
            productsContainer.appendChild(row);
        });

        laborContainer.innerHTML = '';
        tempLabor.forEach((item, index) => {
            const moCatalog = db.mano_obra.find(m => m.ID_ManoObra === item.ID_ManoObra);
            const isPriceEditable = !moCatalog || moCatalog.PrecioEditable !== 'NO';
            const priceDisabled = isLocked || !isPriceEditable;

            const row = document.createElement('div');
            row.className = 'item-row';

            row.style.gridTemplateColumns = '80px 2.2fr 1.3fr 0.8fr 1fr 1fr 50px';
            const currentTechId = item.Tecnico_ID || '';
            const tech = db.tecnicos.find(t => t.Tecnico_ID === currentTechId) || { Nombre_Completo: 'Sin Técnico' };
            const techOptions = '<option value="">-- Seleccione Técnico --</option>' + db.tecnicos.map(t => `<option value="${t.Tecnico_ID}" ${currentTechId === t.Tecnico_ID ? 'selected' : ''}>${t.Nombre_Completo}</option>`).join('');
            let techCol = isAdmin 
                ? `<div><select class="row-tech" data-type="labor" data-idx="${index}" style="padding: 0.25rem 0.35rem; font-size: 0.8rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%;" ${isLocked ? 'disabled' : ''}>${techOptions}</select></div>`
                : `<div><span class="badge-tag badge-secondary" style="font-size: 0.75rem;">${escapeHtml(tech.Nombre_Completo)}</span></div>`;

            row.innerHTML = html`
                <div><small class="text-muted">${escapeHtml(item.ID_ManoObra || 'MO')}</small></div>
                <div>
                    ${isPriceEditable ? safe(`
                        <input type="text" class="row-desc" data-type="labor" data-idx="${index}" value="${escapeHtml(item.Descripcion)}" style="padding: 0.35rem; width: 100%; font-weight: bold; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; box-sizing: border-box;" ${isLocked ? 'disabled' : ''}>
                    `) : safe(`
                        <strong>${escapeHtml(item.Descripcion)}</strong>
                    `)}
                </div>
                ${safe(techCol)}
                <div><input type="number" class="row-qty" data-type="labor" data-idx="${index}" value="${item.Cantidad}" min="1" style="padding: 0.35rem; width: 60px;" ${isLocked ? 'disabled' : ''}></div>
                <div><input type="number" class="row-price" data-type="labor" data-idx="${index}" value="${item.PrecioUnitario}" step="0.01" style="padding: 0.35rem; width: 80px; ${!isPriceEditable ? 'background:rgba(255,255,255,0.05); color:var(--text-muted); cursor:not-allowed;' : ''}" ${priceDisabled ? 'disabled title="Este precio es fijo (no editable)"' : ''}></div>
                <div style="text-align: right; font-weight: bold;">$ ${(parseFloat(item.PrecioUnitario || 0) * parseInt(item.Cantidad || 1)).toFixed(2)}</div>
                <div><button class="icon-btn btn-danger delete-row-btn" data-type="labor" data-idx="${index}" style="width: 30px; height: 30px;" ${isLocked ? 'disabled style="opacity: 0.4; pointer-events: none;"' : ''}><i class="fa-solid fa-trash"></i></button></div>
            `;
            laborContainer.appendChild(row);
        });

        if (habilitarRepuestosCliente) {
            const customerPartsContainer = document.getElementById('budget-customer-parts-rows');
            if (customerPartsContainer) {
                customerPartsContainer.innerHTML = '';
                tempRepuestosCliente.forEach((item, index) => {
                    const row = document.createElement('div');
                    row.className = 'item-row';
                    row.style.gridTemplateColumns = '2.2fr 1fr 50px';
                    row.innerHTML = html`
                        <div><input type="text" class="row-cust-desc" data-idx="${index}" value="${item.Descripcion || ''}" placeholder="Ej. Filtro de aceite marca K&N traído por cliente" style="padding: 0.35rem; width: 100%; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px;" ${isLocked ? 'disabled' : ''}></div>
                        <div><input type="number" class="row-cust-qty" data-idx="${index}" value="${item.Cantidad || 1}" min="1" style="padding: 0.35rem; width: 80px; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px;" ${isLocked ? 'disabled' : ''}></div>
                        <div><button class="icon-btn btn-danger delete-cust-row-btn" data-idx="${index}" style="width: 30px; height: 30px;" ${isLocked ? 'disabled style="opacity: 0.4; pointer-events: none;"' : ''}><i class="fa-solid fa-trash"></i></button></div>
                    `;
                    customerPartsContainer.appendChild(row);
                });

                // Wire up change events for customer parts
                customerPartsContainer.querySelectorAll('.row-cust-desc').forEach(input => {
                    input.addEventListener('change', (e) => {
                        const idx = parseInt(e.target.getAttribute('data-idx'));
                        tempRepuestosCliente[idx].Descripcion = e.target.value;
                        autoSaveBudget();
                    });
                });
                customerPartsContainer.querySelectorAll('.row-cust-qty').forEach(input => {
                    input.addEventListener('change', (e) => {
                        const idx = parseInt(e.target.getAttribute('data-idx'));
                        tempRepuestosCliente[idx].Cantidad = parseInt(e.target.value) || 1;
                        autoSaveBudget();
                    });
                });
                customerPartsContainer.querySelectorAll('.delete-cust-row-btn').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const idx = parseInt(e.currentTarget.getAttribute('data-idx'));
                        tempRepuestosCliente.splice(idx, 1);
                        renderTempRows();
                        autoSaveBudget();
                    });
                });
            }
        }

        // Wire up change events
        document.querySelectorAll('.row-qty, .row-price').forEach(input => {
            input.addEventListener('change', (e) => {
                const type = e.target.getAttribute('data-type');
                const idx = parseInt(e.target.getAttribute('data-idx'));
                const val = parseFloat(e.target.value);
                const isQty = e.target.classList.contains('row-qty');

                if (type === 'product') {
                    if (isQty) tempProducts[idx].Cantidad = parseInt(val);
                    else tempProducts[idx].PrecioUnitario = val;
                } else {
                    if (isQty) tempLabor[idx].Cantidad = parseInt(val);
                    else tempLabor[idx].PrecioUnitario = val;
                }
                renderTempRows();
                calculateTotals();
                autoSaveBudget();
            });
        });

        // Wire up description change events
        document.querySelectorAll('.row-desc').forEach(input => {
            input.addEventListener('change', (e) => {
                const type = e.target.getAttribute('data-type');
                const idx = parseInt(e.target.getAttribute('data-idx'));
                const val = e.target.value;

                if (type === 'labor') {
                    tempLabor[idx].Descripcion = val;
                } else if (type === 'product') {
                    tempProducts[idx].Descripcion = val;
                }
                autoSaveBudget();
            });
        });

        // Wire up technician change events
        document.querySelectorAll('.row-tech').forEach(select => {
            select.addEventListener('change', (e) => {
                const type = e.target.getAttribute('data-type');
                const idx = parseInt(e.target.getAttribute('data-idx'));
                const val = e.target.value;
                
                if (type === 'product') {
                    tempProducts[idx].Tecnico_ID = val;
                } else {
                    tempLabor[idx].Tecnico_ID = val;
                }
                autoSaveBudget();
            });
        });

        // Wire up delete events
        document.querySelectorAll('.delete-row-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const type = btn.getAttribute('data-type');
                const idx = parseInt(btn.getAttribute('data-idx'));

                if (type === 'product') {
                    tempProducts.splice(idx, 1);
                } else {
                    tempLabor.splice(idx, 1);
                }
                renderTempRows();
                calculateTotals();
                autoSaveBudget();
            });
        });
    }

    function calculateTotals() {
        let sumProd = 0;
        let sumLab = 0;
        
        tempProducts.forEach(p => sumProd += parseFloat(p.PrecioUnitario || 0) * parseInt(p.Cantidad || 1));
        tempLabor.forEach(l => sumLab += parseFloat(l.PrecioUnitario || 0) * parseInt(l.Cantidad || 1));
        
        const subtotal = sumProd + sumLab;
        
        // Find promotion
        const promoSelect = document.getElementById('editor-promocion-select');
        const selectedPromoId = promoSelect ? promoSelect.value : (budget.ID_Promocion || '');
        const promo = (db.promociones || []).find(p => p.ID_Promocion === selectedPromoId);
        
        let discount = 0;
        const wsConfig = getWorkshopConfig(db);
        const selectedClientCode = isNew ? document.getElementById('editor-client-select').value : budget.Codigo_Cliente;
        const selectedClient = db.clientes.find(c => c.Codigo_Cliente === selectedClientCode) || { AplicaPercepcion: 0, AplicaRetencion: 0 };

        if (promoSelect) {
            budget.ID_Promocion = selectedPromoId;
            if (!selectedPromoId) {
                budget.Descuento = 0; // Clear residual discount to prevent ghost global manual discounts
            }
        }

        const calc = calculateBudgetTotals({
            budget,
            products: tempProducts,
            labor: tempLabor,
            ws: wsConfig,
            client: selectedClient,
            db
        });

        let promoRowHtml = '';
        if (promo) {
            if (promo.Tipo === 'desc_mano_obra') {
                promoRowHtml = `<div class="summary-row" style="color: var(--warning);"><span>Desc. MO (${promo.Valor}%):</span><span>- $ ${calc.totals.discount.toFixed(2)}</span></div>`;
            } else if (promo.Tipo === 'desc_productos') {
                promoRowHtml = `<div class="summary-row" style="color: var(--warning);"><span>Desc. Prod (${promo.Valor}%):</span><span>- $ ${calc.totals.discount.toFixed(2)}</span></div>`;
            } else if (promo.Tipo === 'monto_fijo') {
                promoRowHtml = `<div class="summary-row" style="color: var(--warning);"><span>Descuento Fijo:</span><span>- $ ${calc.totals.discount.toFixed(2)}</span></div>`;
            }
        }

        budget.Descuento = calc.totals.discount;
        if (promoSelect) {
            budget.ID_Promocion = selectedPromoId;
        }

        document.getElementById('sum-products').textContent = '$' + calc.totals.sumProducts.toFixed(2);
        document.getElementById('sum-labor').textContent = '$' + calc.totals.sumLabor.toFixed(2);
        const sumSubtotalEl = document.getElementById('sum-subtotal');
        if (sumSubtotalEl) {
            sumSubtotalEl.textContent = '$' + calc.totals.subtotal.toFixed(2);
        }

        const discountSection = document.getElementById('discount-section');
        if (discountSection) {
            discountSection.innerHTML = calc.totals.discount > 0 
                ? (promoRowHtml || `<div class="summary-row" style="color: var(--warning);"><span>Descuento:</span><span>- $ ${calc.totals.discount.toFixed(2)}</span></div>`)
                : '';
        }

        const subtotalNetoRow = document.getElementById('subtotal-neto-row');
        const subtotalNetoEl = document.getElementById('subtotal-neto');
        if (subtotalNetoEl) {
            subtotalNetoEl.textContent = '$' + calc.totals.netSubtotal.toFixed(2);
        }
        if (subtotalNetoRow) {
            subtotalNetoRow.style.display = (calc.totals.discount > 0) ? 'flex' : 'none';
        }

        const taxIvaEl = document.getElementById('tax-iva');
        if (taxIvaEl) {
            const ivaRow = taxIvaEl.closest('.summary-row');
            if (ivaRow) {
                if (calc.config.mostrarIva) {
                    ivaRow.style.display = 'flex';
                    taxIvaEl.textContent = '$' + calc.totals.iva.toFixed(2);
                } else {
                    ivaRow.style.display = 'none';
                    taxIvaEl.textContent = '$ 0.00';
                }
            }
        }

        // Retention and Perception rules for El Salvador
        const retPerEl = document.getElementById('ret-per-section');
        retPerEl.innerHTML = '';
        if (calc.totals.percVal > 0) {
            retPerEl.innerHTML += `<div class="summary-row"><span>Percepción (2%):</span><span style="color: var(--cyan);">+ $ ${calc.totals.percVal.toFixed(2)}</span></div>`;
        }
        if (calc.totals.retVal > 0) {
            retPerEl.innerHTML += `<div class="summary-row"><span>Retención (1%):</span><span style="color: var(--warning);">- $ ${calc.totals.retVal.toFixed(2)}</span></div>`;
        }

        document.getElementById('grand-total').textContent = '$' + calc.totals.grandTotal.toFixed(2);
    }

    // Product search modal triggers
    function openCreateProductModal(initialDesc, onCreated) {
        const modalId = 'create-custom-product-modal';
        const existing = document.getElementById(modalId);
        if (existing) existing.remove();

        const wsConfig = getWorkshopConfig(db);
        const preciosConIva = wsConfig.features && wsConfig.features.precios_con_iva === true;

        const newProdId = "PROD-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100);

        const modalHtml = html`
            <div id="${modalId}" style="position:fixed; top:0; left:0; width:100%; height:100dvh; background:rgba(0,0,0,0.6); display:flex; align-items:flex-start; justify-content:center; z-index:10000; backdrop-filter:blur(4px); overflow-y:auto; -webkit-overflow-scrolling:touch; padding:1rem 0.75rem 3rem 0.75rem; box-sizing:border-box;">
                <div class="glass-card" style="width:100%; max-width:480px; padding:1.5rem; border:1px solid var(--border-color); box-shadow:0 20px 40px rgba(0,0,0,0.5); margin:auto; box-sizing:border-box;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem;">
                        <h3 style="margin:0; color:var(--primary);"><i class="fa-solid fa-plus-circle"></i> Registrar Nuevo Repuesto</h3>
                        <button id="close-create-prod-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                    </div>

                    <form id="create-prod-form" style="display:flex; flex-direction:column; gap:1rem; font-size:0.9rem;">
                        <div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:1rem;">
                            <div class="form-group">
                                <label>Código de Producto / Repuesto</label>
                                <input type="text" id="new-prod-id" required value="${newProdId}" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                            </div>
                            <div class="form-group">
                                <label><i class="fa-solid fa-barcode"></i> Código Barra (Barra)</label>
                                <input type="text" id="new-prod-barra" placeholder="Ej. 750123456789" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                            </div>
                        </div>
                        <div class="form-group">
                            <label>Descripción / Nombre</label>
                            <input type="text" id="new-prod-desc" required value="${escapeHtml(initialDesc)}" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label><i class="fa-solid fa-car-side"></i> Aplicación (Modelos compatibles)</label>
                            <input type="text" id="new-prod-aplicacion" placeholder="Ej. Toyota Hilux / Corolla" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                        </div>
                        <div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:1rem;">
                            <div class="form-group">
                                <label>Marca</label>
                                <input type="text" id="new-prod-brand" value="Genérico" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                            </div>
                            <div class="form-group">
                                <label>Unidad de Medida</label>
                                <select id="new-prod-unit" style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:36px; width:100%;">
                                    <option value="Pza" selected>Pieza (Pza)</option>
                                    <option value="Ltr">Litro (Ltr)</option>
                                    <option value="Gal">Galón (Gal)</option>
                                    <option value="Jgo">Juego (Jgo)</option>
                                    <option value="Kit">Kit</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:1rem;">
                            <div class="form-group">
                                <label>${preciosConIva ? 'Precio Venta (Con IVA)' : 'Precio Venta ($)'}</label>
                                <input type="number" id="new-prod-price-sell" required value="15.00" step="0.01" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                            </div>
                            <div class="form-group">
                                <label>Precio Costo ($)</label>
                                <input type="number" id="new-prod-price-cost" required value="10.00" step="0.01" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                            </div>
                        </div>
                        <div class="form-group">
                            <label>Existencia Inicial (Stock)</label>
                            <input type="number" id="new-prod-stock" required value="0" min="0" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                        </div>

                        <div style="display:flex; justify-content:flex-end; gap:1rem; border-top:1px solid var(--border-color); padding-top:1.25rem; margin-top:0.5rem;">
                            <button type="button" class="btn btn-secondary" id="btn-cancel-create-prod" style="padding:0.5rem 1rem;">Cancelar</button>
                            <button type="submit" class="btn btn-primary" style="padding:0.5rem 1.25rem;"><i class="fa-solid fa-check"></i> Guardar y Añadir</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);

        const closeModal = () => document.getElementById(modalId).remove();
        document.getElementById('close-create-prod-modal').addEventListener('click', closeModal);
        document.getElementById('btn-cancel-create-prod').addEventListener('click', closeModal);

        document.getElementById('create-prod-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const code = document.getElementById('new-prod-id').value.trim();
            const barra = (document.getElementById('new-prod-barra').value || '').trim();
            const desc = document.getElementById('new-prod-desc').value.trim();
            const aplicacion = (document.getElementById('new-prod-aplicacion').value || '').trim();
            const brand = document.getElementById('new-prod-brand').value.trim();
            const unit = document.getElementById('new-prod-unit').value;
            const priceSell = parseFloat(document.getElementById('new-prod-price-sell').value) || 0;
            const priceCost = parseFloat(document.getElementById('new-prod-price-cost').value) || 0;
            const stock = parseFloat(document.getElementById('new-prod-stock').value) || 0;

            if (db.productos.some(p => p['ID_ Producto'] === code)) {
                showToast("Ya existe un producto con este código de repuesto", "danger");
                return;
            }

            const finalPrecioBase = preciosConIva ? parseFloat((priceSell / 1.13).toFixed(4)) : priceSell;
            const finalPrecioIvaInc = preciosConIva ? priceSell : parseFloat((priceSell * 1.13).toFixed(2));

            const newProd = {
                'ID_ Producto': code,
                Descripcion: desc,
                Marca: brand,
                Barra: barra,
                'Aplicación': aplicacion,
                'Notas Producto': '',
                'Descuento': 'SI',
                'Unidad de Medida': unit,
                'Precio Compra': priceCost,
                'Precio Costo': priceCost,
                'Precio Venta': finalPrecioBase,
                'Precio Unit': finalPrecioBase,
                'Precio Venta Unit Iva Inc': finalPrecioIvaInc,
                'Precio Unit Iva Inc': finalPrecioIvaInc,
                Minimos: stock,
                Presentacion: unit === 'Pza' ? 'Unidad' : unit,
                Categoría: '100101',
                Division: '1001',
                Margen: 0,
                'Fecha Creacion': Math.floor(Date.now() / 1000),
                Usuario: activeUser ? activeUser.Tecnico_ID : ''
            };

            db.productos.unshift(newProd);
            saveDatabase(db);
            closeModal();

            onCreated(newProd);
        });
    }

    function openCreateLaborModal(initialDesc, onCreated) {
        const modalId = 'create-custom-labor-modal';
        const existing = document.getElementById(modalId);
        if (existing) existing.remove();

        const wsConfig = getWorkshopConfig(db);
        const preciosConIva = wsConfig.features && wsConfig.features.precios_con_iva === true;

        const newMoId = "MO-" + Math.floor(Date.now() / 1000).toString().substring(4) + "-" + Math.floor(Math.random()*10);

        const modalHtml = html`
            <div id="${modalId}" style="position:fixed; top:0; left:0; width:100%; height:100dvh; background:rgba(0,0,0,0.6); display:flex; align-items:flex-start; justify-content:center; z-index:10000; backdrop-filter:blur(4px); overflow-y:auto; -webkit-overflow-scrolling:touch; padding:1rem 0.75rem 3rem 0.75rem; box-sizing:border-box;">
                <div class="glass-card" style="width:100%; max-width:450px; padding:1.5rem; border:1px solid var(--border-color); box-shadow:0 20px 40px rgba(0,0,0,0.5); margin:auto; box-sizing:border-box;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem;">
                        <h3 style="margin:0; color:var(--primary);"><i class="fa-solid fa-plus-circle"></i> Registrar Nueva Mano de Obra</h3>
                        <button id="close-create-labor-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                    </div>

                    <form id="create-labor-form" style="display:flex; flex-direction:column; gap:1rem; font-size:0.9rem;">
                        <div class="form-group">
                            <label>Código del Servicio</label>
                            <input type="text" id="new-mo-id" required value="${newMoId}" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>Descripción / Nombre del Servicio</label>
                            <input type="text" id="new-mo-desc" required value="${escapeHtml(initialDesc)}" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>${preciosConIva ? 'Precio Unitario (Con IVA)' : 'Precio Base ($)'}</label>
                            <input type="number" id="new-mo-price" required value="10.00" step="0.01" style="padding:0.5rem; background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>¿Precio Editable en Presupuestos?</label>
                            <select id="new-mo-editable" style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:36px; width:100%;">
                                <option value="SI" selected>Sí, se puede cambiar el precio en cada cotización</option>
                                <option value="NO">No, el precio es fijo</option>
                            </select>
                        </div>

                        <div style="display:flex; justify-content:flex-end; gap:1rem; border-top:1px solid var(--border-color); padding-top:1.25rem; margin-top:0.5rem;">
                            <button type="button" class="btn btn-secondary" id="btn-cancel-create-labor" style="padding:0.5rem 1rem;">Cancelar</button>
                            <button type="submit" class="btn btn-primary" style="padding:0.5rem 1.25rem;"><i class="fa-solid fa-check"></i> Guardar y Añadir</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);

        const closeModal = () => document.getElementById(modalId).remove();
        document.getElementById('close-create-labor-modal').addEventListener('click', closeModal);
        document.getElementById('btn-cancel-create-labor').addEventListener('click', closeModal);

        document.getElementById('create-labor-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const code = document.getElementById('new-mo-id').value.trim();
            const desc = document.getElementById('new-mo-desc').value.trim();
            const price = parseFloat(document.getElementById('new-mo-price').value) || 0;
            const editable = document.getElementById('new-mo-editable').value;

            if (db.mano_obra.some(m => m.ID_ManoObra === code)) {
                showToast("Ya existe un servicio con este código", "danger");
                return;
            }

            const finalPrecioBase = preciosConIva ? parseFloat((price / 1.13).toFixed(4)) : price;
            const finalPrecioIvaInc = preciosConIva ? price : parseFloat((price * 1.13).toFixed(2));

            const newMo = {
                ID_ManoObra: code,
                Descripcion: desc,
                PrecioUnitario: finalPrecioBase,
                PrecioUnitarioIvaInc: finalPrecioIvaInc,
                PrecioEditable: editable
            };

            db.mano_obra.unshift(newMo);
            saveDatabase(db);
            closeModal();

            onCreated(newMo);
        });
    }

    document.getElementById('add-prod-item-btn').addEventListener('click', () => {
        prodModal.classList.add('active');
        searchProdInput.value = '';
        populateProdCatalog();
    });
    document.getElementById('close-item-prod-modal').addEventListener('click', () => prodModal.classList.remove('active'));

    if (habilitarRepuestosCliente) {
        const addCustBtn = document.getElementById('add-customer-part-btn');
        if (addCustBtn) {
            addCustBtn.addEventListener('click', () => {
                tempRepuestosCliente.push({ Descripcion: '', Cantidad: 1 });
                renderTempRows();
                autoSaveBudget();
            });
        }
    }

    function populateProdCatalog(filter = '') {
        prodResults.innerHTML = '';
        const filtered = db.productos.filter(p => {
            const fullName = getNombreProducto(p);
            return matchesMultiFieldSearch([
                fullName,
                p.Descripcion,
                p['ID_ Producto'],
                p.Barra,
                p['Aplicación'],
                p['Notas Producto'],
                p.Marca,
                p.Categoria
            ], filter);
        });

        const wsConfig = getWorkshopConfig(db);
        const preciosConIva = wsConfig.features && wsConfig.features.precios_con_iva === true;

        const maxDisplay = filter.trim() ? 200 : 50;
        const toShow = filtered.slice(0, maxDisplay);

        toShow.forEach(p => {
            const item = document.createElement('div');
            item.className = 'list-item';
            
            const displayPrice = preciosConIva
                ? parseFloat(p['Precio Unit Iva Inc'] || p['Precio Venta Unit Iva Inc'] || ((p['Precio Unit'] || p['Precio Venta'] || 0) * 1.13))
                : parseFloat(p['Precio Unit'] || p['Precio Venta'] || 0);

            const nameWithBarra = [p.Descripcion, p.Barra].filter(Boolean).join(' ').trim() || p.Descripcion || '';
            const extraDetails = [];
            if (p['ID_ Producto']) extraDetails.push(`Cód: ${p['ID_ Producto']}`);
            if (p.Barra) extraDetails.push(`Barra: ${p.Barra}`);
            if (p['Aplicación']) extraDetails.push(`Aplica: ${p['Aplicación']}`);
            extraDetails.push(`Unitario: $${displayPrice.toFixed(2)}`);

            item.innerHTML = html`
                <div class="list-item-main">
                    <span class="list-item-title">${escapeHtml(nameWithBarra)}</span>
                    <span class="list-item-subtitle">${escapeHtml(extraDetails.join(' • '))}</span>
                </div>
                <button class="btn btn-primary btn-add" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;"><i class="fa-solid fa-plus"></i></button>
            `;
            
            item.querySelector('.btn-add').addEventListener('click', () => {
                const activeUser = getActiveUser();
                const defaultTechId = (activeUser && activeUser.Tecnico_ID) ? activeUser.Tecnico_ID : (budget.Tecnico_Asignado || '');
                tempProducts.push({
                    DPP: "DETPP-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100),
                    'ID_Presupuesto DPP': budget['ID Presupuesto'],
                    'ID_Producto DPP': p['ID_ Producto'],
                    Descripcion: nameWithBarra,
                    Cantidad: 1,
                    UnidadMedida: p['Unidad de Medida'] || 'Pza',
                    PrecioUnitario: displayPrice,
                    ImpuestoCodigo: 'IVA13',
                    Tecnico_ID: defaultTechId
                });
                renderTempRows();
                calculateTotals();
                autoSaveBudget();
                prodModal.classList.remove('active');
                showToast("Repuesto añadido al presupuesto", "success");
            });
            prodResults.appendChild(item);
        });

        if (filtered.length > maxDisplay) {
            const moreInfo = document.createElement('div');
            moreInfo.style = 'text-align:center; padding:0.6rem; font-size:0.75rem; color:var(--text-secondary); background:rgba(255,255,255,0.02); border-radius:4px; margin-top:0.4rem;';
            moreInfo.textContent = `Mostrando los primeros ${maxDisplay} de ${filtered.length} repuestos encontrados. Escribe más letras para afinar la búsqueda.`;
            prodResults.appendChild(moreInfo);
        }

        // Fallback or Option to create a new product via modal if search term is provided
        if (filter.trim().length > 1) {
            const createItem = document.createElement('div');
            createItem.className = 'list-item';
            createItem.style.background = 'rgba(110, 68, 255, 0.08)';
            createItem.style.border = '1px dashed var(--primary)';
            createItem.style.marginTop = '0.75rem';
            createItem.style.borderRadius = '6px';
            createItem.style.display = 'flex';
            createItem.style.justifyContent = 'space-between';
            createItem.style.alignItems = 'center';
            createItem.style.padding = '0.75rem 1rem';
            createItem.innerHTML = html`
                <div class="list-item-main">
                    <span class="list-item-title" style="color:var(--primary); font-weight:700;"><i class="fa-solid fa-circle-plus"></i> ¿Registrar nuevo repuesto?</span>
                    <span class="list-item-subtitle" style="font-style:italic;">"${escapeHtml(filter)}"</span>
                </div>
                <button type="button" class="btn btn-primary btn-open-create-prod" style="padding: 0.35rem 0.75rem; font-size: 0.8rem; font-weight:600;"><i class="fa-solid fa-plus"></i> Registrar</button>
            `;
            
            createItem.querySelector('.btn-open-create-prod').addEventListener('click', () => {
                openCreateProductModal(filter.trim(), (newProd) => {
                    const activeUser = getActiveUser();
                    const defaultTechId = (activeUser && activeUser.Tecnico_ID) ? activeUser.Tecnico_ID : (budget.Tecnico_Asignado || '');
                    
                    const addedPrice = preciosConIva
                        ? parseFloat(newProd['Precio Unit Iva Inc'] || newProd['Precio Venta Unit Iva Inc'] || 0)
                        : parseFloat(newProd['Precio Unit'] || newProd['Precio Venta'] || 0);

                    tempProducts.push({
                        DPP: "DETPP-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100),
                        'ID_Presupuesto DPP': budget['ID Presupuesto'],
                        'ID_Producto DPP': newProd['ID_ Producto'],
                        Descripcion: [newProd.Descripcion, newProd.Barra].filter(Boolean).join(' ').trim() || newProd.Descripcion,
                        Cantidad: 1,
                        UnidadMedida: newProd['Unidad de Medida'],
                        PrecioUnitario: addedPrice,
                        ImpuestoCodigo: 'IVA13',
                        Tecnico_ID: defaultTechId
                    });
                    
                    renderTempRows();
                    calculateTotals();
                    autoSaveBudget();
                    prodModal.classList.remove('active');
                    showToast(`Repuesto "${newProd.Descripcion}" creado y añadido`, "success");
                });
            });
            prodResults.appendChild(createItem);
        }
    }

    searchProdInput.addEventListener('input', (e) => populateProdCatalog(e.target.value));

    // Labor search modal triggers
    document.getElementById('add-labor-item-btn').addEventListener('click', () => {
        laborModal.classList.add('active');
        searchLaborInput.value = '';
        populateLaborCatalog();
    });
    document.getElementById('close-item-labor-modal').addEventListener('click', () => laborModal.classList.remove('active'));

    function populateLaborCatalog(filter = '') {
        laborResults.innerHTML = '';
        const filtered = db.mano_obra.filter(mo => 
            matchesMultiFieldSearch([
                mo.Descripcion,
                (mo.ID_ManoObra || '').toString()
            ], filter)
        );

        const wsConfig = getWorkshopConfig(db);
        const preciosConIva = wsConfig.features && wsConfig.features.precios_con_iva === true;

        const maxDisplay = filter.trim() ? 200 : 50;
        const toShow = filtered.slice(0, maxDisplay);

        toShow.forEach(mo => {
            const item = document.createElement('div');
            item.className = 'list-item';
            
            const displayPrice = preciosConIva
                ? parseFloat(mo.PrecioUnitarioIvaInc || ((mo.PrecioUnitario || 0) * 1.13))
                : parseFloat(mo.PrecioUnitario || 0);

            item.innerHTML = html`
                <div class="list-item-main">
                    <span class="list-item-title">${mo.Descripcion}</span>
                    <span class="list-item-subtitle">Servicio: ${mo.ID_ManoObra} • ${preciosConIva ? 'Unitario (Con IVA)' : 'Base'}: $${displayPrice.toFixed(2)}</span>
                </div>
                <button class="btn btn-primary btn-add" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;"><i class="fa-solid fa-plus"></i></button>
            `;
            
            item.querySelector('.btn-add').addEventListener('click', () => {
                const activeUser = getActiveUser();
                const defaultTechId = (activeUser && activeUser.Tecnico_ID) ? activeUser.Tecnico_ID : (budget.Tecnico_Asignado || '');
                tempLabor.push({
                    ID_DetalleMO: "DETMO-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100),
                    'ID_Presupuesto MO': budget['ID Presupuesto'],
                    ID_ManoObra: mo.ID_ManoObra,
                    Descripcion: mo.Descripcion,
                    Cantidad: 1,
                    PrecioUnitario: displayPrice,
                    FechaCreacion: Date.now(),
                    Tecnico_ID: defaultTechId
                });
                renderTempRows();
                calculateTotals();
                autoSaveBudget();
                laborModal.classList.remove('active');
                showToast("Servicio añadido al presupuesto", "success");
            });
            laborResults.appendChild(item);
        });

        if (filtered.length > maxDisplay) {
            const moreInfo = document.createElement('div');
            moreInfo.style = 'text-align:center; padding:0.6rem; font-size:0.75rem; color:var(--text-secondary); background:rgba(255,255,255,0.02); border-radius:4px; margin-top:0.4rem;';
            moreInfo.textContent = `Mostrando los primeros ${maxDisplay} de ${filtered.length} servicios encontrados. Escribe más letras para afinar la búsqueda.`;
            laborResults.appendChild(moreInfo);
        }

        // Fallback or Option to create a new labor service via modal if search term is provided
        if (filter.trim().length > 1) {
            const createItem = document.createElement('div');
            createItem.className = 'list-item';
            createItem.style.background = 'rgba(110, 68, 255, 0.08)';
            createItem.style.border = '1px dashed var(--primary)';
            createItem.style.marginTop = '0.75rem';
            createItem.style.borderRadius = '6px';
            createItem.style.display = 'flex';
            createItem.style.justifyContent = 'space-between';
            createItem.style.alignItems = 'center';
            createItem.style.padding = '0.75rem 1rem';
            createItem.innerHTML = html`
                <div class="list-item-main">
                    <span class="list-item-title" style="color:var(--primary); font-weight:700;"><i class="fa-solid fa-circle-plus"></i> ¿Registrar nuevo servicio?</span>
                    <span class="list-item-subtitle" style="font-style:italic;">"${escapeHtml(filter)}"</span>
                </div>
                <button type="button" class="btn btn-primary btn-open-create-labor" style="padding: 0.35rem 0.75rem; font-size: 0.8rem; font-weight:600;"><i class="fa-solid fa-plus"></i> Registrar</button>
            `;
            
            createItem.querySelector('.btn-open-create-labor').addEventListener('click', () => {
                openCreateLaborModal(filter.trim(), (newMo) => {
                    const activeUser = getActiveUser();
                    const defaultTechId = (activeUser && activeUser.Tecnico_ID) ? activeUser.Tecnico_ID : (budget.Tecnico_Asignado || '');
                    
                    const addedPrice = preciosConIva
                        ? parseFloat(newMo.PrecioUnitarioIvaInc || 0)
                        : parseFloat(newMo.PrecioUnitario || 0);

                    tempLabor.push({
                        ID_DetalleMO: "DETMO-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100),
                        'ID_Presupuesto MO': budget['ID Presupuesto'],
                        ID_ManoObra: newMo.ID_ManoObra,
                        Descripcion: newMo.Descripcion,
                        Cantidad: 1,
                        PrecioUnitario: addedPrice,
                        FechaCreacion: Date.now(),
                        Tecnico_ID: defaultTechId
                    });
                    
                    renderTempRows();
                    calculateTotals();
                    autoSaveBudget();
                    laborModal.classList.remove('active');
                    showToast(`Servicio "${newMo.Descripcion}" creado y añadido`, "success");
                });
            });
            laborResults.appendChild(createItem);
        }
    }

    searchLaborInput.addEventListener('input', (e) => populateLaborCatalog(e.target.value));

    // Save budget changes helper
    const saveBudget = (newState = null) => {
        if (isNew) {
            const clientSelect = document.getElementById('editor-client-select');
            const vehicleSelect = document.getElementById('editor-vehicle-select');
            if (!clientSelect.value || !vehicleSelect.value) {
                showToast("Debes seleccionar un cliente y un vehículo", "danger");
                return;
            }
            budget.Kilometraje = document.getElementById('editor-odo').value;
        }

        // Save headers
        budget.Fallas_Detectadas = document.getElementById('editor-fallas').value;
        const obsEl = document.getElementById('editor-observaciones');
        if (obsEl) {
            budget.Observaciones = obsEl.value;
        }
        budget.Tecnico_Asignado = document.getElementById('editor-tech-select').value;
        const advisorSelect = document.getElementById('editor-advisor-select');
        if (advisorSelect) {
            budget.Asesor_Asignado = advisorSelect.value;
        }
        const poEl = document.getElementById('editor-purchase-order');
        if (poEl) {
            budget.Orden_Compra = poEl.value.trim().toUpperCase();
        }
        
        // Validate technician assignment on every row if in Detailed Commission model (unless rejecting)
        const config = getWorkshopConfig(db);
        if (config.tipo_comision === 'detallada' && newState !== 4) {
            const hasEmptyProductTech = tempProducts.some(dp => !dp.Tecnico_ID);
            const hasEmptyLaborTech = tempLabor.some(dm => !dm.Tecnico_ID);
            if (hasEmptyProductTech || hasEmptyLaborTech) {
                showToast("En modo de Comisión Detallada, es obligatorio asignar un técnico a cada fila de repuestos y servicios", "danger");
                return;
            }
        }
        
        // Use explicit newState if provided to bypass disabled select/option browser limits
        if (newState !== null) {
            budget.Estado = newState;
            const stateSelect = document.getElementById('editor-state');
            if (stateSelect) {
                stateSelect.disabled = false;
                Array.from(stateSelect.options).forEach(opt => opt.disabled = false);
                stateSelect.value = newState.toString();
            }
        } else {
            budget.Estado = parseInt(document.getElementById('editor-state').value);
        }
        
        // Save details
        db.detalle_productos = db.detalle_productos.filter(dp => dp['ID_Presupuesto DPP'] !== budget['ID Presupuesto']).concat(tempProducts);
        db.detalle_mano_obra = db.detalle_mano_obra.filter(dm => dm['ID_Presupuesto MO'] !== budget['ID Presupuesto']).concat(tempLabor);
        db['21 Detalle Presupuesto Producto'] = db.detalle_productos;
        db['11 Detalle Mano de Obra'] = db.detalle_mano_obra;
        if (habilitarRepuestosCliente) {
            budget.Repuestos_Cliente = tempRepuestosCliente;
        }
        
        if (isNew) {
            const exists = db.presupuestos.some(b => b['ID Presupuesto'] === budget['ID Presupuesto']);
            if (!exists) {
                assignBudgetCorrelativo(db, budget);
                db.presupuestos.unshift(budget);
            }
        }

        // Save to LocalStorage and Cloud
        if (_autoSaveTimer) clearTimeout(_autoSaveTimer);
        saveDatabase(db);
        showToast("Presupuesto guardado correctamente", "success");
        
        // Dynamic redirection based on new state
        if (budget.Estado === 5) {
            window.location.hash = '#facturador';
        } else if (budget.Estado === 2) {
            window.location.hash = '#kanban';
        } else {
            window.location.hash = '#presupuestos';
        }
    };

    document.getElementById('save-budget-btn').addEventListener('click', () => saveBudget(null));

    const approveBtn = document.getElementById('approve-budget-shortcut-btn');
    if (approveBtn) {
        approveBtn.addEventListener('click', () => {
            saveBudget(2);
        });
    }

    const rejectBtn = document.getElementById('reject-budget-shortcut-btn');
    if (rejectBtn) {
        rejectBtn.addEventListener('click', () => {
            if (confirm("¿Estás seguro de que deseas rechazar esta cotización? El auto pasará al estado de salida/anulado.")) {
                saveBudget(4);
            }
        });
    }

    const finalizeBtn = document.getElementById('finalize-work-btn');
    if (finalizeBtn) {
        finalizeBtn.addEventListener('click', () => {
            if (confirm("¿Confirmas que los trabajos físicos han sido finalizados y el presupuesto está listo para facturar?")) {
                saveBudget(5);
            }
        });
    }

    const revertDraftBtn = document.getElementById('revert-to-draft-btn');
    if (revertDraftBtn) {
        revertDraftBtn.addEventListener('click', () => {
            if (confirm("¿Deseas devolver este presupuesto al estado inicial (Borrador)? Se desbloqueará el presupuesto para que puedas realizar modificaciones o anularlo.")) {
                saveBudget(1);
            }
        });
    }

    const reopenBtn = document.getElementById('reopen-work-btn');
    if (reopenBtn) {
        reopenBtn.addEventListener('click', () => {
            if (confirm("¿Deseas reabrir la orden de reparación en el taller? El auto volverá al estado 'Trabajando'.")) {
                saveBudget(2);
            }
        });
    }

    if (document.getElementById('facturar-budget-shortcut-btn')) {
        document.getElementById('facturar-budget-shortcut-btn').addEventListener('click', () => {
            window.location.hash = `#facturador?presId=${budget['ID Presupuesto']}`;
        });
    }

    if (document.getElementById('recover-budget-btn')) {
        document.getElementById('recover-budget-btn').addEventListener('click', () => {
            if (confirm("¿Estás seguro de que deseas recuperar este presupuesto anulado? Se borrarán sus datos de emisión anteriores y volverá al estado inicial (Borrador) para que pueda editarlo o aprobarlo nuevamente.")) {
                budget.Estado = 1; // Revert to Borrador
                delete budget.Anulado;
                delete budget.Fecha_Anulacion;
                delete budget.controlNumber;
                delete budget.mhControlNumber;
                delete budget.receptionSeal;
                delete budget.Doc_a_Emitir;
                delete budget.Fecha_Facturacion;
                delete budget.Condicion;
                saveDatabase(db);
                showToast("Presupuesto recuperado al estado inicial (Borrador) y listo para editar o aprobar.", "success");
                window.location.hash = '#presupuestos';
            }
        });
    }

    if (document.getElementById('send-budget-email-editor-btn')) {
        document.getElementById('send-budget-email-editor-btn').addEventListener('click', () => {
            openSendBudgetEmailModal(budget['ID Presupuesto']);
        });
    }

    if (document.getElementById('view-budget-btn')) {
        document.getElementById('view-budget-btn').addEventListener('click', () => {
            exportBudgetPDF(budget['ID Presupuesto']);
        });
    }
    if (document.getElementById('download-budget-btn')) {
        document.getElementById('download-budget-btn').addEventListener('click', () => {
            downloadBudgetPdf(budget['ID Presupuesto']);
        });
    }

    // Run loaders
    renderTempRows();
    calculateTotals();

    // Wire up header listeners to auto-save on change/input
    const odoEl = document.getElementById('editor-odo');
    if (odoEl) odoEl.addEventListener('change', autoSaveBudget);
    
    const techEl = document.getElementById('editor-tech-select');
    if (techEl) techEl.addEventListener('change', autoSaveBudget);

    const advisorEl = document.getElementById('editor-advisor-select');
    if (advisorEl) advisorEl.addEventListener('change', autoSaveBudget);
    
    const poEl = document.getElementById('editor-purchase-order');
    if (poEl) {
        poEl.addEventListener('input', autoSaveBudget);
        poEl.addEventListener('change', autoSaveBudget);
    }
    
    const fallasEl = document.getElementById('editor-fallas');
    if (fallasEl) {
        fallasEl.addEventListener('input', autoSaveBudget);
        fallasEl.addEventListener('change', autoSaveBudget);
    }
    
    const obsEl = document.getElementById('editor-observaciones');
    if (obsEl) {
        obsEl.addEventListener('input', autoSaveBudget);
        obsEl.addEventListener('change', autoSaveBudget);
    }
    
    const stateEl = document.getElementById('editor-state');
    if (stateEl) stateEl.addEventListener('change', autoSaveBudget);

    const promoEl = document.getElementById('editor-promocion-select');
    if (promoEl) {
        promoEl.addEventListener('change', () => {
            calculateTotals();
            autoSaveBudget();
        });
    }
}

// 5. KANBAN BOARD VIEW


function numeroALetras(num) {
    const unidades = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
    const decenas = ['', 'DIEZ', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
    const diezADiecinueve = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISITE', 'DIECIOCHO', 'DIECINUEVE'];
    const veintiunoAVeintinueve = ['VEINTE', 'VEINTIUNO', 'VEINTIDOS', 'VEINTITRES', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISEIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
    const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

    function convertirGrupo(n) {
        let output = '';
        if (n >= 100) {
            if (n === 100) return 'CIEN ';
            output += centenas[Math.floor(n / 100)] + ' ';
            n %= 100;
        }
        if (n >= 20) {
            if (n >= 20 && n <= 29) {
                output += veintiunoAVeintinueve[n - 20] + ' ';
            } else {
                output += decenas[Math.floor(n / 10)] + ' ';
                n %= 10;
                if (n > 0) {
                    output += 'Y ' + unidades[n] + ' ';
                }
            }
        } else if (n >= 10) {
            output += diezADiecinueve[n - 10] + ' ';
        } else if (n > 0) {
            output += unidades[n] + ' ';
        }
        return output;
    }

    if (num === 0) return 'CERO CON 00/100 DÓLARES';
    
    let entero = Math.floor(num);
    let decimales = Math.round((num - entero) * 100);
    let letras = '';

    if (entero >= 1000000) {
        let millones = Math.floor(entero / 1000000);
        if (millones === 1) {
            letras += 'UN MILLÓN ';
        } else {
            letras += convertirGrupo(millones) + 'MILLONES ';
        }
        entero %= 1000000;
    }

    if (entero >= 1000) {
        let miles = Math.floor(entero / 1000);
        if (miles === 1) {
            letras += 'MIL ';
        } else {
            letras += convertirGrupo(miles) + 'MIL ';
        }
        entero %= 1000;
    }

    if (entero > 0) {
        letras += convertirGrupo(entero);
    }

    const centavos = (decimales < 10 ? '0' : '') + decimales;
    return `${letras.trim()} CON ${centavos}/100 DÓLARES`;
}

/**
 * Motor Central Estandarizado de Totales e Impuestos - Mecanic OS
 */
export function calculateBudgetTotals({
    budget = {},
    products = [],
    labor = [],
    ws = {},
    client = {},
    db = {}
}) {
    const taxRate = parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);
    const taxMultiplier = 1 + taxRate;
    const mostrarIva = Boolean(!ws || ws.mostrar_iva_presupuesto !== 'no');
    const preciosConIva = Boolean(ws && ws.features && ws.features.precios_con_iva === true);

    const rawProducts = (products || []).map((p, idx) => {
        const qty = parseFloat(p.Cantidad !== undefined ? p.Cantidad : (p.qty || 1)) || 1;
        const rawUnitPrice = parseFloat(p.PrecioUnitario !== undefined ? p.PrecioUnitario : (p.unitPrice || 0)) || 0;
        const rawLine = Math.round(qty * rawUnitPrice * 100) / 100;
        
        const id = p['ID_Producto DPP'] || p.DPP || `PROD-${idx}`;
        const inventoryProd = db && db.productos ? db.productos.find(x => x['ID_ Producto'] === id) : null;
        const allowDiscount = inventoryProd ? String(inventoryProd.Descuento || '').trim().toUpperCase() !== 'NO' : true;
        
        const itemDisc = allowDiscount ? Math.min(parseFloat(p.Descuento || 0) || 0, rawLine) : 0;
        const baseAfterItem = Math.round((rawLine - itemDisc) * 100) / 100;
        const desc = p.Descripcion || p.description || 'Repuesto / Producto';
        return {
            ...p,
            Descripcion: desc,
            description: desc,
            Cantidad: qty,
            qty,
            PrecioUnitario: rawUnitPrice,
            rawUnitPrice,
            source: p,
            type: 'product',
            index: idx,
            id,
            unitMeasure: p.UnidadMedida || p.unidad || 'Pieza',
            allowDiscount,
            rawLine,
            itemDisc,
            baseAfterItem,
            catDisc: 0,
            globalDisc: 0,
            totalDisc: 0,
            effLine: 0
        };
    });

    const rawLabor = (labor || []).map((l, idx) => {
        const qty = parseFloat(l.Cantidad !== undefined ? l.Cantidad : (l.qty || 1)) || 1;
        const rawUnitPrice = parseFloat(l.PrecioUnitario !== undefined ? l.PrecioUnitario : (l.unitPrice || 0)) || 0;
        const rawLine = Math.round(qty * rawUnitPrice * 100) / 100;
        const itemDisc = Math.min(parseFloat(l.Descuento || 0) || 0, rawLine);
        const baseAfterItem = Math.round((rawLine - itemDisc) * 100) / 100;
        const desc = l.Descripcion || l.description || 'Mano de Obra / Servicio';
        return {
            ...l,
            Descripcion: desc,
            description: desc,
            Cantidad: qty,
            qty,
            PrecioUnitario: rawUnitPrice,
            rawUnitPrice,
            source: l,
            type: 'labor',
            index: idx,
            id: l.ID_ManoObra || l.ID_DetalleMO || `MO-${idx}`,
            unitMeasure: l.UnidadMedida || l.unidad || 'Servicio',
            allowDiscount: true,
            rawLine,
            itemDisc,
            baseAfterItem,
            catDisc: 0,
            globalDisc: 0,
            totalDisc: 0,
            effLine: 0
        };
    });

    const allLines = [...rawProducts, ...rawLabor];
    const sumProdRaw = Math.round(rawProducts.reduce((s, p) => s + p.rawLine, 0) * 100) / 100;
    const sumLabRaw = Math.round(rawLabor.reduce((s, l) => s + l.rawLine, 0) * 100) / 100;
    const rawSubtotal = Math.round((sumProdRaw + sumLabRaw) * 100) / 100;

    const promoId = budget.ID_Promocion || '';
    const promo = (db.promociones || []).find(pr => pr.ID_Promocion === promoId);

    let promoInfo = {
        applied: false,
        id: promoId,
        name: promo ? promo.Nombre : '',
        type: promo ? promo.Tipo : '',
        value: promo ? parseFloat(promo.Valor || 0) : 0,
        label: ''
    };

    if (promo) {
        promoInfo.applied = true;
        if (promo.Tipo === 'desc_mano_obra') {
            const pct = (parseFloat(promo.Valor || 0) || 0) / 100;
            promoInfo.label = `Desc. MO (${promo.Valor}%)`;
            rawLabor.forEach(l => {
                if (l.allowDiscount) {
                    l.catDisc = Math.round(l.baseAfterItem * pct * 100) / 100;
                }
            });
        } else if (promo.Tipo === 'desc_productos') {
            const pct = (parseFloat(promo.Valor || 0) || 0) / 100;
            promoInfo.label = `Desc. Prod (${promo.Valor}%)`;
            rawProducts.forEach(p => {
                if (p.allowDiscount) {
                    p.catDisc = Math.round(p.baseAfterItem * pct * 100) / 100;
                }
            });
        } else if (promo.Tipo === 'monto_fijo') {
            promoInfo.label = `Descuento Fijo ($${parseFloat(promo.Valor || 0).toFixed(2)})`;
        }
    }

    allLines.forEach(l => {
        l.baseAfterCat = Math.round(Math.max(0, l.baseAfterItem - l.catDisc) * 100) / 100;
    });

    const totalBaseAfterCat = Math.round(allLines.reduce((s, l) => s + l.baseAfterCat, 0) * 100) / 100;
    const totalBaseAfterCatEligible = Math.round(allLines.reduce((s, l) => s + (l.allowDiscount ? l.baseAfterCat : 0), 0) * 100) / 100;

    let targetGlobalDisc = 0;
    if (promo && promo.Tipo === 'monto_fijo') {
        targetGlobalDisc = parseFloat(promo.Valor || 0) || 0;
    } else if (!promo && budget.Descuento !== undefined) {
        targetGlobalDisc = parseFloat(budget.Descuento || 0) || 0;
    }
    targetGlobalDisc = Math.min(targetGlobalDisc, totalBaseAfterCatEligible);

    // Prorrateo sin fuga de centavos (Largest Remainder)
    if (targetGlobalDisc > 0 && totalBaseAfterCatEligible > 0) {
        const totalCentsToDistribute = Math.round(targetGlobalDisc * 100);
        let sumBaseCents = 0;

        const allocations = allLines.map((line, idx) => {
            if (!line.allowDiscount) {
                return { idx, baseCents: 0, rem: 0, allocatedCents: 0 };
            }
            const exactCents = (line.baseAfterCat / totalBaseAfterCatEligible) * totalCentsToDistribute;
            const baseCents = Math.floor(exactCents);
            const rem = exactCents - baseCents;
            sumBaseCents += baseCents;
            return { idx, baseCents, rem, allocatedCents: baseCents };
        });

        const deltaCents = totalCentsToDistribute - sumBaseCents;
        const sortedByRem = [...allocations].sort((a, b) => b.rem - a.rem);
        for (let i = 0; i < deltaCents; i++) {
            sortedByRem[i].allocatedCents += 1;
        }

        allocations.forEach(alloc => {
            allLines[alloc.idx].globalDisc = Math.round(alloc.allocatedCents) / 100;
        });
    }

    allLines.forEach(line => {
        line.totalDisc = Math.round((line.itemDisc + line.catDisc + line.globalDisc) * 100) / 100;
        line.effLine = Math.round(Math.max(0, line.rawLine - line.totalDisc) * 100) / 100;
    });

    const nativeTotalDiscount = Math.round(allLines.reduce((s, l) => s + l.totalDisc, 0) * 100) / 100;
    const nativeNetSubtotal = Math.round((rawSubtotal - nativeTotalDiscount) * 100) / 100;

    let taxBase = 0;
    let commercialGross = 0;

    if (preciosConIva) {
        taxBase = Math.round((nativeNetSubtotal / taxMultiplier) * 100) / 100;
        commercialGross = nativeNetSubtotal;
    } else {
        taxBase = nativeNetSubtotal;
        let rawGross = Math.round(nativeNetSubtotal * taxMultiplier * 100) / 100;
        // Reconciliación de decimales periódicos al deflactar entre 1.13
        // Detecta cuando el subtotal proviene de números redondos (ej. $100 / 1.13 = $88.50, $190 / 1.13 = $168.15)
        const exactGross = nativeNetSubtotal * taxMultiplier;
        for (const step of [1.0, 0.50, 0.25, 0.10]) {
            const target = Math.round(exactGross / step) * step;
            if (Math.abs(exactGross - target) < 0.012 && Math.abs(target - rawGross) >= 0.009) {
                rawGross = Math.round(target * 100) / 100;
                break;
            }
        }
        commercialGross = rawGross;
    }

    let percVal = 0;
    let retVal = 0;
    if (client.AplicaPercepcion > 0) {
        percVal = Math.round(taxBase * parseFloat(client.AplicaPercepcion) * 100) / 100;
    }
    const isGranContrib = client['Categoría Contribuyente'] === 'GRANDE' || (client.AplicaRetencion > 0);
    if (isGranContrib && taxBase >= 100.00) {
        const retRate = parseFloat(client.AplicaRetencion || 0.01);
        retVal = Math.round(taxBase * retRate * 100) / 100;
    }

    let displayFactor = 1;
    if (preciosConIva && mostrarIva) {
        displayFactor = 1 / taxMultiplier;
    } else if (!preciosConIva && !mostrarIva) {
        displayFactor = taxMultiplier;
    } else {
        displayFactor = 1;
    }

    function transformLineForDisplay(line) {
        let dispUnitPrice, dispRawLine, dispLineDisc, dispEffLine;

        if (displayFactor === 1) {
            dispUnitPrice = line.rawUnitPrice;
            dispRawLine = line.rawLine;
            dispLineDisc = line.totalDisc;
            dispEffLine = line.effLine;
        } else {
            dispUnitPrice = Math.round(line.rawUnitPrice * displayFactor * 100) / 100;
            dispRawLine = Math.round(dispUnitPrice * line.qty * 100) / 100;
            dispLineDisc = Math.round(line.totalDisc * displayFactor * 100) / 100;
            dispEffLine = Math.round((dispRawLine - dispLineDisc) * 100) / 100;
        }

        return {
            ...line,
            Descripcion: line.Descripcion || line.description || '',
            description: line.Descripcion || line.description || '',
            Cantidad: line.qty,
            qty: line.qty,
            PrecioUnitario: dispUnitPrice,
            unitPrice: dispUnitPrice,
            rawLineTotal: dispRawLine,
            discountAmount: dispLineDisc,
            effectiveLineTotal: dispEffLine
        };
    }

    const displayProducts = rawProducts.map(transformLineForDisplay);
    const displayLabor = rawLabor.map(transformLineForDisplay);

    const sumProducts = Math.round(displayProducts.reduce((s, p) => s + p.rawLineTotal, 0) * 100) / 100;
    const sumLabor = Math.round(displayLabor.reduce((s, l) => s + l.rawLineTotal, 0) * 100) / 100;
    const subtotal = Math.round((sumProducts + sumLabor) * 100) / 100;
    const discount = Math.round((
        displayProducts.reduce((s, p) => s + p.discountAmount, 0) +
        displayLabor.reduce((s, l) => s + l.discountAmount, 0)
    ) * 100) / 100;
    const netSubtotal = Math.round((subtotal - discount) * 100) / 100;

    let iva = 0;
    let grandTotal = 0;

    if (mostrarIva) {
        iva = Math.round((commercialGross - netSubtotal) * 100) / 100;
        grandTotal = Math.round((netSubtotal + iva + percVal - retVal) * 100) / 100;
    } else {
        iva = 0;
        grandTotal = Math.round((netSubtotal + percVal - retVal) * 100) / 100;
    }

    return {
        config: {
            mostrarIva,
            preciosConIva,
            taxRate,
            taxMultiplier,
            displayFactor
        },
        items: {
            products: displayProducts,
            labor: displayLabor,
            all: [...displayProducts, ...displayLabor]
        },
        totals: {
            sumProducts,
            sumLabor,
            subtotal,
            discount,
            netSubtotal,
            taxBase,
            iva,
            percVal,
            retVal,
            grandTotal,
            commercialGross
        },
        promotion: promoInfo
    };
}

// Format 1: Clásico Mecanic OS


function getClasicoMecanicOSHTML(ws, budget, client, vehicle, products, labor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount = 0, options = {}) {
    const mostrarIva = options.mostrarIva !== undefined ? options.mostrarIva : (ws && ws.mostrar_iva_presupuesto !== 'no');
    const taxRate = options.taxRate !== undefined ? options.taxRate : parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);

    const productsHTML = products.length === 0
        ? '<tr><td colspan="4" style="text-align: center; color: #64748b; padding: 12px;">No se cotizan repuestos y lubricantes</td></tr>'
        : products.map(p => {
            const unitPrice = p.unitPrice !== undefined ? p.unitPrice : parseFloat(p.PrecioUnitario || 0);
            const lineTotal = p.rawLineTotal !== undefined ? p.rawLineTotal : (unitPrice * parseInt(p.Cantidad || 1));
            const discNote = (p.discountAmount > 0 && p.effectiveLineTotal !== undefined)
                ? `<br><small style="color: #16a34a; font-size: 0.75rem;">(Desc: -$${p.discountAmount.toFixed(2)} &rarr; Neto: $${p.effectiveLineTotal.toFixed(2)})</small>`
                : '';
            return `
            <tr>
                <td style="text-align: center; width: 8%;">${p.Cantidad}</td>
                <td style="width: 62%;">${p.Descripcion || p.description || ''}${discNote}</td>
                <td style="text-align: right; width: 15%;">$ ${unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="text-align: right; width: 15%;">$ ${lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
            `;
        }).join('');

    const laborHTML = labor.length === 0
        ? '<tr><td colspan="4" style="text-align: center; color: #64748b; padding: 12px;">No se cotiza mano de obra</td></tr>'
        : labor.map(l => {
            const unitPrice = l.unitPrice !== undefined ? l.unitPrice : parseFloat(l.PrecioUnitario || 0);
            const lineTotal = l.rawLineTotal !== undefined ? l.rawLineTotal : (unitPrice * parseInt(l.Cantidad || 1));
            const discNote = (l.discountAmount > 0 && l.effectiveLineTotal !== undefined)
                ? `<br><small style="color: #16a34a; font-size: 0.75rem;">(Desc: -$${l.discountAmount.toFixed(2)} &rarr; Neto: $${l.effectiveLineTotal.toFixed(2)})</small>`
                : '';
            return `
            <tr>
                <td style="text-align: center; width: 8%;">${l.Cantidad}</td>
                <td style="width: 62%;">${l.Descripcion || l.description || ''}${discNote}</td>
                <td style="text-align: right; width: 15%;">$ ${unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="text-align: right; width: 15%;">$ ${lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
            `;
        }).join('');

    let percRow = '';
    if (percVal > 0) {
        percRow = `
            <tr>
                <td class="totals-label">(+) IVA PERCIBIDO</td>
                <td class="totals-val">$ ${percVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let retRow = '';
    if (retVal > 0) {
        retRow = `
            <tr>
                <td class="totals-label">(-) IVA RETENIDO</td>
                <td class="totals-val">$ ${retVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Orden de Trabajo - ${budget['ID Presupuesto']}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        :root {
            --primary-color: ${ws.color_presupuesto || '#1e293b'};
            --secondary-color: #475569;
            --bg-label: #dce2e6;
            --border-color: #b0b8c0;
            --text-color: #000;
        }

        body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            padding: 0;
            color: var(--text-color);
            background-color: #f8fafc;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }

        .no-print-toolbar {
            background-color: #1e293b;
            padding: 12px 24px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            color: #fff;
            box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);
        }
        .no-print-toolbar h3 {
            margin: 0;
            font-family: 'Outfit', sans-serif;
            font-size: 1.15rem;
            font-weight: 600;
        }
        .toolbar-buttons {
            display: flex;
            gap: 12px;
        }
        .btn-action {
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: 600;
            font-size: 0.9rem;
            cursor: pointer;
            border: none;
            display: flex;
            align-items: center;
            gap: 8px;
            transition: all 0.2s;
        }
        .btn-print {
            background-color: #10b981;
            color: #fff;
        }
        .btn-print:hover {
            background-color: #059669;
        }
        .btn-close {
            background-color: #64748b;
            color: #fff;
        }
        .btn-close:hover {
            background-color: #475569;
        }

        .page-container {
            width: 820px;
            margin: 30px auto;
            background-color: #fff;
            padding: 40px;
            box-sizing: border-box;
            box-shadow: 0 10px 25px rgba(0,0,0,0.05);
            border-radius: 8px;
        }

        .pdf-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 25px;
        }
        .company-details {
            max-width: 500px;
        }
        .company-title {
            font-family: 'Outfit', sans-serif;
            font-weight: 800;
            font-size: 1.5rem;
            margin: 0 0 6px 0;
            color: var(--primary-color);
            letter-spacing: -0.02em;
        }
        .company-info {
            font-size: 0.85rem;
            line-height: 1.5;
            color: #334155;
        }
        .company-email {
            color: #0b5ed7;
            text-decoration: none;
            font-weight: 600;
        }
        .company-email:hover {
            text-decoration: underline;
        }
        .logo-container {
            width: 220px;
            text-align: center;
        }

        .document-title {
            text-align: right;
            font-family: 'Outfit', sans-serif;
            font-size: 1.25rem;
            font-weight: 500;
            color: #64748b;
            letter-spacing: 0.08em;
            margin: 10px 0 15px 0;
            text-transform: uppercase;
        }

        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 0.85rem;
            margin-bottom: 20px;
        }
        table, th, td {
            border: 1px solid var(--border-color);
        }

        .meta-table td {
            padding: 6px 10px;
            vertical-align: middle;
        }
        .meta-label {
            background-color: var(--bg-label);
            font-weight: bold;
            text-transform: uppercase;
            font-size: 0.72rem;
            width: 18%;
            text-align: center;
            color: #1e293b;
        }
        .meta-val {
            background-color: #fff;
            width: 32%;
            font-size: 0.8rem;
            color: #0f172a;
        }

        .section-title-bar {
            background-color: var(--primary-color);
            color: #fff;
            text-align: center;
            font-family: 'Outfit', sans-serif;
            font-size: 0.8rem;
            font-weight: 700;
            padding: 6px;
            letter-spacing: 0.06em;
            text-transform: uppercase;
        }
        .section-desc-box {
            border: 1px solid var(--border-color);
            border-top: none;
            padding: 10px 15px;
            min-height: 40px;
            font-size: 0.85rem;
            margin-bottom: 25px;
            background-color: #fff;
            color: #1e293b;
            border-radius: 0 0 4px 4px;
        }

        .data-table th {
            background-color: var(--primary-color);
            color: #ffffff;
            font-weight: 700;
            text-align: center;
            padding: 8px;
            font-size: 0.78rem;
            text-transform: uppercase;
            letter-spacing: 0.02em;
        }
        .data-table td {
            padding: 8px 10px;
            font-size: 0.82rem;
            color: #1e293b;
        }
        .table-footer-row {
            background-color: var(--primary-color);
            font-weight: bold;
            font-size: 0.8rem;
        }
        .table-footer-row td {
            color: #ffffff !important;
            padding: 8px 10px;
        }

        .bottom-section {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-top: 25px;
            page-break-inside: avoid;
        }
        .auth-box {
            width: 55%;
            border: 1.5px solid var(--border-color);
            padding: 15px;
            box-sizing: border-box;
            border-radius: 6px;
            min-height: 120px;
            font-size: 0.8rem;
            background-color: #fff;
        }
        .auth-title {
            font-weight: bold;
            text-transform: uppercase;
            margin-bottom: 30px;
            color: #0f172a;
            font-size: 0.75rem;
            letter-spacing: 0.04em;
        }
        .auth-line {
            border-bottom: 1.5px dashed var(--border-color);
            margin-top: 20px;
            width: 80%;
        }

        .totals-table {
            width: 40%;
            margin-bottom: 0;
        }
        .totals-table td {
            padding: 6px 10px;
        }
        .totals-label {
            background-color: var(--bg-label);
            font-weight: bold;
            text-transform: uppercase;
            font-size: 0.72rem;
            width: 50%;
            text-align: center;
            color: #0f172a;
        }
        .totals-val {
            text-align: right;
            font-size: 0.85rem;
            width: 50%;
            color: #1e293b;
        }
        .grand-total-row {
            font-weight: bold;
            font-size: 1rem;
        }

        @media print {
            body {
                background-color: #fff;
                color: #000;
            }
            .no-print-toolbar {
                display: none !important;
            }
            .page-container {
                width: 100%;
                margin: 0;
                padding: 0;
                box-shadow: none;
                border-radius: 0;
            }
            @page {
                size: portrait;
                margin: 1.2cm;
            }
        }
    </style>
</head>
<body>

    <div class="no-print-toolbar">
        <h3>Vista Previa de Impresión - Mecanic OS</h3>
        <div class="toolbar-buttons">
            <button class="btn-action btn-print" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir o Guardar PDF</button>
            <button class="btn-action btn-close" onclick="window.close()"><i class="fa-solid fa-xmark"></i> Cerrar Vista Previa</button>
        </div>
    </div>

    <div class="page-container">
        <!-- Header -->
        <div class="pdf-header">
            <div class="company-details">
                <h1 class="company-title">${ws.nombre_comercial || ws.nombre}</h1>
                <div class="company-info">
                    ${ws.nombre_comercial && ws.nombre_comercial !== ws.nombre ? `Razón Social: ${ws.nombre}<br>` : ''}
                    Dirección: ${ws.direccion || ''}${ws.municipio || ws.departamento || ws.pais ? `, ${[ws.municipio, ws.departamento, ws.pais].filter(Boolean).join(', ')}` : ''}<br>
                    Tel: ${ws.telefono || ''} | Correo: <a href="mailto:${ws.correo || ''}" class="company-email">${ws.correo || ''}</a><br>
                    ${ws.tipo_documento || 'NIT'}: ${ws.num_documento || ws.nit || ''} ${ws.nrc ? ` | NRC: ${ws.nrc}` : ''}<br>
                    Giro: ${ws.actividad_economica || ws.giro || 'Servicios Automotrices'}
                </div>
            </div>
            <div class="logo-container" style="display: flex; justify-content: center; align-items: center; min-height: 90px;">
                ${safe(ws.logo ? `
                    <img src="${ws.logo}" style="max-width: 220px; max-height: 90px; object-fit: contain; border-radius: 4px;" />
                ` : `
                    <svg width="220" height="90" viewBox="0 0 220 90" xmlns="http://www.w3.org/2000/svg">
                        <rect x="1" y="1" width="218" height="88" rx="8" fill="#f8fafc" stroke="#b0b8c0" stroke-width="1.2"/>
                        <path d="M10,75 L210,75 M10,79 L210,79" stroke="#64748b" stroke-width="0.8" stroke-dasharray="2,2"/>
                        <g transform="translate(14, 16) scale(0.052)" fill="#1e293b">
                            <path d="M190 280 L160 210 Q150 190 130 190 L60 190 Q40 190 30 210 L5 280 L5 360 L190 360 Z M190 360 M120 220 L70 220 L70 260 L120 260 Z" fill="#64748b"/>
                            <circle cx="50" cy="370" r="22"/>
                            <circle cx="150" cy="370" r="22"/>
                            <path d="M420 250 L380 160 Q360 130 330 130 L230 130 Q200 130 180 160 L140 250 L140 370 L420 370 Z M280 170 L210 170 L210 220 L280 220 Z M370 170 L300 170 L300 220 L370 220 Z" fill="#1e293b"/>
                            <circle cx="210" cy="385" r="28"/>
                            <circle cx="350" cy="385" r="28"/>
                        </g>
                        <text x="76" y="24" font-family="'Outfit', sans-serif" font-size="11.5" font-weight="800" fill="#1e293b">${ws.logoText || 'TALLER'}</text>
                        <text x="76" y="37" font-family="'Outfit', sans-serif" font-size="9" font-weight="700" fill="#64748b">${ws.nombre.includes('C.V.') || ws.nombre.includes('c.v.') ? 'S.A. DE C.V.' : ''}</text>
                        <text x="76" y="55" font-family="'Inter', sans-serif" font-size="6" font-weight="600" fill="#1e293b">${(ws.logoTagline || '').toUpperCase()}</text>
                        <text x="76" y="65" font-family="'Inter', sans-serif" font-size="5.5" font-weight="600" fill="#64748b">${(ws.giro || '').substring(0, 50).toUpperCase()}</text>
                    </svg>
                `)}
            </div>
        </div>

        <div class="document-title">Orden de Trabajo</div>

        <!-- Meta Grid -->
        <table class="meta-table">
            <tr>
                <td class="meta-label">Cliente</td>
                <td class="meta-val">${budget.Nombre}</td>
                <td class="meta-label">Placa</td>
                <td class="meta-val">${vehicle.Placas || 'N/A'}</td>
            </tr>
            <tr>
                <td class="meta-label">Teléfono</td>
                <td class="meta-val">${budget['Telefono 1 '] || client['Telefono 1 '] || 'N/A'}</td>
                <td class="meta-label">Condición</td>
                <td class="meta-val">${budget.Condicion || (client['Credito?'] === 'SI' ? 'CREDITO' : 'CONTADO')}</td>
            </tr>
            <tr>
                <td class="meta-label">Fecha Ingreso</td>
                <td class="meta-val">${new Date(budget.Fecha).toLocaleDateString('es-SV')}</td>
                <td class="meta-label">Fecha Prometida</td>
                <td class="meta-val">${budget['Fecha Prometida'] ? new Date(budget['Fecha Prometida']).toLocaleDateString('es-SV') : new Date(budget.Fecha + 5 * 24 * 60 * 60 * 1000).toLocaleDateString('es-SV')}</td>
            </tr>
            <tr>
                <td class="meta-label">V I N</td>
                <td class="meta-val">${vehicle.Nª_VIN || 'N/A'}</td>
                <td class="meta-label">Marca</td>
                <td class="meta-val">${vehicle.Marca || 'N/A'}</td>
            </tr>
            <tr>
                <td class="meta-label">Odómetro</td>
                <td class="meta-val">${budget.Kilometraje || vehicle.Odometro || '0'}</td>
                <td class="meta-label">Modelo</td>
                <td class="meta-val">${vehicle.Modelo || 'N/A'}</td>
            </tr>
            <tr>
                <td class="meta-label">Motor</td>
                <td class="meta-val">${vehicle.Nª_Motor || 'N/A'}</td>
                <td class="meta-label">Año</td>
                <td class="meta-val">${vehicle.Año || 'N/A'}</td>
            </tr>
            <tr>
                <td class="meta-label">Nº Equipo</td>
                <td class="meta-val">${vehicle.N_Equipo || 'N/A'}</td>
                <td class="meta-label"></td>
                <td class="meta-val"></td>
            </tr>
        </table>

        <!-- Fallas Detectadas Box -->
        <div class="section-title-bar">Fallas Detectadas</div>
        <div class="section-desc-box">${budget.Fallas_Detectadas || budget['Fallas Detectadas'] || 'Diagnóstico general de taller'}</div>

        ${budget.Observaciones ? `
        <div class="section-title-bar" style="margin-top: 10px;">Observaciones / Recomendaciones</div>
        <div class="section-desc-box">${budget.Observaciones}</div>
        ` : ''}

        <!-- Products Table -->
        <table class="data-table">
            <thead>
                <tr>
                    <th class="col-cant">Cant</th>
                    <th class="col-desc">Descripción Repuestos y Lubricantes</th>
                    <th class="col-price">P. Unitario</th>
                    <th class="col-total">Total ($)</th>
                </tr>
            </thead>
            <tbody>
                ${safe(productsHTML)}
                <tr class="table-footer-row">
                    <td colspan="3">Total Repuestos y Lubricantes</td>
                    <td style="text-align: right;">$ ${sumProd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            </tbody>
        </table>

        <!-- Labor Table -->
        <table class="data-table">
            <thead>
                <tr>
                    <th class="col-cant">Cant</th>
                    <th class="col-desc">Descripción Mano de Obra</th>
                    <th class="col-price">P. Unitario</th>
                    <th class="col-total">Total ($)</th>
                </tr>
            </thead>
            <tbody>
                ${safe(laborHTML)}
                <tr class="table-footer-row">
                    <td colspan="3">Total Mano de obra</td>
                    <td style="text-align: right;">$ ${sumLab.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            </tbody>
        </table>

        <!-- Repuestos Traídos por Cliente (Solicitud de Repuestos) -->
        ${(budget.Repuestos_Cliente && budget.Repuestos_Cliente.length > 0) ? `
        <table class="data-table" style="margin-top: 15px;">
            <thead>
                <tr>
                    <th class="col-cant">Cant</th>
                    <th class="col-desc">Solicitud de Repuestos</th>
                    <th class="col-price">P. Unitario</th>
                    <th class="col-total">Total ($)</th>
                </tr>
            </thead>
            <tbody>
                ${budget.Repuestos_Cliente.map(rc => `
                    <tr>
                        <td style="text-align: center; width: 8%;">${rc.Cantidad}</td>
                        <td style="width: 62%;">${rc.Descripcion}</td>
                        <td style="text-align: right; width: 15%;">-</td>
                        <td style="text-align: right; width: 15%;">-</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
        ` : ''}

        <!-- Bottom Layout -->
        <div class="bottom-section">
            <div class="auth-box">
                <div class="auth-title">Trabajos Autorizados Por:</div>
                <div style="font-weight: 500; font-size: 0.85rem; color: #334155; margin-top: 15px;">
                    ${budget.Nombre}
                </div>
                <div class="auth-line"></div>
            </div>
            
            <table class="totals-table">
                <tr>
                    <td class="totals-label">Sumas</td>
                    <td class="totals-val">$ ${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ${safe(discount > 0 ? `
                <tr>
                    <td class="totals-label">(-) Descuento</td>
                    <td class="totals-val" style="color: #b91c1c;">- $ ${discount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                <tr>
                    <td class="totals-label">Subtotal Neto</td>
                    <td class="totals-val" style="font-weight: 700;">$ ${(subtotal - discount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ` : '')}
                ${mostrarIva ? `
                <tr>
                    <td class="totals-label">IVA (${(taxRate * 100).toFixed(0)}%)</td>
                    <td class="totals-val">$ ${iva.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ` : ''}
                ${percRow}
                ${retRow}

                <tr class="grand-total-row">
                    <td class="totals-label" style="background-color: var(--primary-color); color: #fff;">Total a Pagar</td>
                    <td class="totals-val" style="font-weight: bold; font-size: 1.05rem;">$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            </table>
        </div>
    </div>
</body>
</html>
    `;
}

// Format 2: Moderno FacturaLlama DTE


function getModernoFacturaLlamaHTML(ws, budget, client, vehicle, products, labor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount = 0, options = {}) {
    const mostrarIva = options.mostrarIva !== undefined ? options.mostrarIva : (ws && ws.mostrar_iva_presupuesto !== 'no');
    const taxRate = options.taxRate !== undefined ? options.taxRate : parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);

    const db = typeof getDatabase === 'function' ? getDatabase() : { promociones: [] };
    const tech = (db.tecnicos || []).find(t => t.Tecnico_ID === budget.Tecnico_Asignado) || { Nombre_Completo: 'Sin Asignar' };
    const advisor = (db.tecnicos || []).find(t => t.Tecnico_ID === budget.Asesor_Asignado) || { Nombre_Completo: 'Sin Asignar' };
    
    // Extract formatted time of generation from budget.Hora or budget.Fecha timestamp
    let horaStr = '12:00:00';
    if (budget.Hora) {
        horaStr = budget.Hora;
    } else if (budget.Fecha) {
        const dateObj = new Date(budget.Fecha);
        if (!isNaN(dateObj.getTime())) {
            const h = dateObj.getHours().toString().padStart(2, '0');
            const m = dateObj.getMinutes().toString().padStart(2, '0');
            const s = dateObj.getSeconds().toString().padStart(2, '0');
            if (!(dateObj.getHours() === 0 && dateObj.getMinutes() === 0 && dateObj.getSeconds() === 0)) {
                horaStr = `${h}:${m}:${s}`;
            }
        }
    }

    // Generate WhatsApp QR Code dynamically
    const phoneInput = ws.qr_whatsapp || ws.telefono || '';
    const cleanNumber = phoneInput.replace(/\D/g, '');
    let waNumber = cleanNumber;
    if (waNumber && waNumber.length === 8) {
        waNumber = '503' + waNumber;
    }
    const plate = vehicle.Placas || 'N/A';
    const quoteId = budget['ID Presupuesto'];
    const waText = `Hola, me gustaría consultar/aceptar la cotización ${quoteId} del vehículo con placas ${plate}.`;
    const waUrl = waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}` : '';
    const qrImgUrl = waUrl ? `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(waUrl)}` : '';

    const promo = (db.promociones || []).find(p => p.ID_Promocion === budget.ID_Promocion);

    let prodDiscountPercent = 0;
    let laborDiscountPercent = 0;
    let isProportional = true;

    if (promo) {
        if (promo.Tipo === 'desc_mano_obra') {
            laborDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        } else if (promo.Tipo === 'desc_productos') {
            prodDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        }
    }

    if (isProportional) {
        const discountPercent = subtotal > 0 ? (discount / subtotal) : 0;
        prodDiscountPercent = discountPercent;
        laborDiscountPercent = discountPercent;
    }

    let items = [];
    products.forEach(p => {
        const itemPrice = p.unitPrice !== undefined ? p.unitPrice : parseFloat(p.PrecioUnitario || 0);
        const itemQty = parseFloat(p.Cantidad || 1);
        const itemSubtotal = p.rawLineTotal !== undefined ? p.rawLineTotal : (itemPrice * itemQty);
        const itemDiscount = p.discountAmount !== undefined ? p.discountAmount : (itemSubtotal * prodDiscountPercent);
        const itemTotal = p.effectiveLineTotal !== undefined ? p.effectiveLineTotal : (itemSubtotal - itemDiscount);
        items.push({
            cant: itemQty.toFixed(2),
            unidad: p.UnidadMedida || 'Pieza',
            desc: `${p.Descripcion || p.description || ''}`,
            precio: itemPrice,
            descItem: itemDiscount,
            total: itemTotal
        });
    });
    labor.forEach(l => {
        const itemPrice = l.unitPrice !== undefined ? l.unitPrice : parseFloat(l.PrecioUnitario || 0);
        const itemQty = parseFloat(l.Cantidad || 1);
        const itemSubtotal = l.rawLineTotal !== undefined ? l.rawLineTotal : (itemPrice * itemQty);
        const itemDiscount = l.discountAmount !== undefined ? l.discountAmount : (itemSubtotal * laborDiscountPercent);
        const itemTotal = l.effectiveLineTotal !== undefined ? l.effectiveLineTotal : (itemSubtotal - itemDiscount);
        items.push({
            cant: itemQty.toFixed(2),
            unidad: l.UnidadMedida || 'Servicio',
            desc: `${l.Descripcion || l.description || ''}`,
            precio: itemPrice,
            descItem: itemDiscount,
            total: itemTotal
        });
    });

    let custPartsHTML = '';
    if (budget.Repuestos_Cliente && budget.Repuestos_Cliente.length > 0) {
        custPartsHTML = `
            <tr style="background-color: #f8fafc; font-weight: bold;">
                <td colspan="7" style="padding: 6px 12px; border-bottom: 2px solid #cbd5e1; font-size: 0.75rem; text-align: left;">SOLICITUD DE REPUESTOS</td>
            </tr>
        ` + budget.Repuestos_Cliente.map((rc, idx) => `
            <tr>
                <td style="text-align: center; width: 4%;">${items.length + idx + 1}</td>
                <td style="text-align: center; width: 6%;">${rc.Cantidad}</td>
                <td style="text-align: center; width: 8%;">Pieza (C)</td>
                <td style="width: 52%;">${rc.Descripcion}</td>
                <td style="text-align: center; width: 10%;">-</td>
                <td style="text-align: center; width: 10%;">-</td>
                <td style="text-align: center; width: 10%;">-</td>
            </tr>
        `).join('');
    }

    const itemsHTML = (items.length === 0 && custPartsHTML === '')
        ? '<tr><td colspan="7" style="text-align: center; color: #64748b; padding: 12px;">No se registran items cotizados</td></tr>'
        : (items.map((item, idx) => `
            <tr>
                <td style="text-align: center; width: 4%;">${idx + 1}</td>
                <td style="text-align: center; width: 6%;">${item.cant}</td>
                <td style="text-align: center; width: 8%;">${item.unidad}</td>
                <td style="width: 52%;">${item.desc}</td>
                <td style="text-align: center; width: 10%;">$ ${item.precio.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="text-align: center; width: 10%;">$ ${item.descItem.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="text-align: center; width: 10%;">$ ${item.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `).join('') + custPartsHTML);

    const totalLetras = numeroALetras(grandTotal).toUpperCase();
    const conditionStr = budget.Condicion || (client['Credito?'] === 'SI' ? 'CRÉDITO' : 'CONTADO');

    let percRow = '';
    if (percVal > 0) {
        percRow = `
            <tr>
                <td class="totals-label">(+) IVA Percibido</td>
                <td class="totals-val">$ ${percVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let retRow = '';
    if (retVal > 0) {
        retRow = `
            <tr>
                <td class="totals-label">(-) IVA Retenido</td>
                <td class="totals-val">$ ${retVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let logoHTML = '';
    if (ws.logo) {
        logoHTML = `<img src="${ws.logo}" style="max-height: 85px; max-width: 200px; object-fit: contain; border-radius: 4px;" />`;
    } else {
        logoHTML = `
            <div style="border:1.2px solid var(--border-color); padding: 6px; border-radius:6px; background:#f8fafc; font-family:'Outfit',sans-serif; text-align:center; font-weight:800; color:var(--primary-color); width:100%;">
                <div style="font-size:1.15rem;">${ws.logoText || 'TALLER'}</div>
                <div style="font-size:0.6rem; color:#64748b; font-weight:600; text-transform:uppercase;">${(ws.logoTagline || '').substring(0,35)}</div>
            </div>
        `;
    }

    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Presupuesto DTE - ${budget['ID Presupuesto']}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        :root {
            --primary-color: ${ws.color_presupuesto || '#5a626a'};
            --border-color: #cbd5e1;
            --text-color: #0f172a;
            --bg-label: #f1f5f9;
        }

        body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            padding: 0;
            color: var(--text-color);
            background-color: #f8fafc;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            font-size: 0.72rem;
        }

        .no-print-toolbar {
            background-color: #1e293b;
            padding: 12px 24px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            color: #fff;
            box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);
        }
        .no-print-toolbar h3 {
            margin: 0;
            font-family: 'Outfit', sans-serif;
            font-size: 1.15rem;
            font-weight: 600;
        }
        .toolbar-buttons {
            display: flex;
            gap: 12px;
        }
        .btn-action {
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: 600;
            font-size: 0.9rem;
            cursor: pointer;
            border: none;
            display: flex;
            align-items: center;
            gap: 8px;
            transition: all 0.2s;
        }
        .btn-print {
            background-color: #10b981;
            color: #fff;
        }
        .btn-print:hover {
            background-color: #059669;
        }
        .btn-close {
            background-color: #64748b;
            color: #fff;
        }
        .btn-close:hover {
            background-color: #475569;
        }

        .page-container {
            width: 820px;
            margin: 30px auto;
            background-color: #fff;
            padding: 25px;
            box-sizing: border-box;
            box-shadow: 0 10px 25px rgba(0,0,0,0.05);
            border-radius: 8px;
        }

        .pdf-header {
            display: grid;
            grid-template-columns: 1.3fr 1fr 0.8fr;
            gap: 10px;
            margin-bottom: 15px;
            align-items: start;
        }
        .company-details {
            font-size: 0.72rem;
            line-height: 1.4;
        }
        .company-title {
            font-family: 'Outfit', sans-serif;
            font-weight: 800;
            font-size: 1.25rem;
            margin: 0 0 4px 0;
            color: var(--primary-color);
        }
        .logo-container {
            text-align: center;
            display: flex;
            justify-content: center;
            align-items: center;
        }

        .section-header-bar {
            background-color: var(--primary-color);
            color: #fff;
            font-family: 'Outfit', sans-serif;
            font-size: 0.75rem;
            font-weight: 700;
            padding: 4px 10px;
            letter-spacing: 0.05em;
            text-transform: uppercase;
            text-align: center;
            border-radius: 4px 4px 0 0;
        }

        .box-container {
            border: 1px solid var(--border-color);
            border-top: none;
            padding: 10px;
            background-color: #fff;
            border-radius: 0 0 4px 4px;
            margin-bottom: 12px;
        }

        .dte-grid {
            display: grid;
            grid-template-columns: 85px 1fr;
            gap: 12px;
            align-items: center;
        }
        .dte-details {
            display: grid;
            grid-template-columns: 1.2fr 1fr;
            gap: 5px;
            font-size: 0.7rem;
            line-height: 1.3;
        }

        .receptor-grid {
            display: grid;
            grid-template-columns: 1.2fr 1fr;
            gap: 15px;
            font-size: 0.7rem;
            line-height: 1.3;
        }

        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 0.68rem;
            margin-bottom: 12px;
        }
        table, th, td {
            border: 1px solid var(--border-color);
        }
        th {
            background-color: var(--primary-color);
            color: #ffffff;
            font-weight: 700;
            text-align: center;
            padding: 4px 5px;
            font-size: 0.7rem;
        }
        td {
            padding: 2.5px 6px;
            line-height: 1.15;
        }

        .bottom-grid {
            display: grid;
            grid-template-columns: 1.3fr 1fr;
            gap: 15px;
            margin-top: 10px;
            page-break-inside: avoid;
        }
        .left-notes {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .notes-box {
            border: 1px solid var(--border-color);
            padding: 8px;
            background-color: #fafbfc;
            border-radius: 4px;
            min-height: 40px;
            font-size: 0.68rem;
            line-height: 1.3;
        }
        .extension-box {
            border: 1px solid var(--border-color);
            border-radius: 4px;
            overflow: hidden;
        }
        .extension-header {
            background-color: var(--primary-color);
            color: #fff;
            text-align: center;
            font-weight: 700;
            padding: 3px;
            font-size: 0.7rem;
        }
        .extension-body {
            padding: 8px;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            font-size: 0.65rem;
        }
        .sig-line {
            border-bottom: 1px dashed #b0b8c0;
            margin-top: 15px;
            height: 10px;
        }

        .totals-table {
            width: 100%;
            margin-bottom: 0;
        }
        .totals-table td {
            padding: 4px 8px;
        }
        .totals-label {
            font-weight: 600;
            font-size: 0.65rem;
            color: #334155;
            background-color: var(--bg-label);
        }
        .totals-val {
            text-align: center;
            font-weight: 600;
        }
        .grand-total-row td {
            background-color: var(--primary-color);
            color: #fff;
            font-size: 0.8rem;
        }

        @media print {
            body {
                background-color: #fff;
                color: #000;
            }
            .no-print-toolbar {
                display: none !important;
            }
            .page-container {
                width: 100%;
                margin: 0;
                padding: 0;
                box-shadow: none;
                border-radius: 0;
            }
            @page {
                size: portrait;
                margin: 1.2cm;
            }
        }
    </style>
</head>
<body>

    <div class="no-print-toolbar">
        <h3>Vista Previa de Impresión (Formato DTE) - Mecanic OS</h3>
        <div class="toolbar-buttons">
            <button class="btn-action btn-print" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir o Guardar PDF</button>
            <button class="btn-action btn-close" onclick="window.close()"><i class="fa-solid fa-xmark"></i> Cerrar Vista Previa</button>
        </div>
    </div>

    <div class="page-container">
        <!-- Header -->
        <div class="pdf-header">
            <div class="company-details">
                <h1 class="company-title">${ws.nombre_comercial || ws.nombre}</h1>
                <div><strong>Nombre o Razón Social:</strong> ${ws.nombre}</div>
                <div><strong>NIT:</strong> ${ws.num_documento || ws.nit || ''} &nbsp;&nbsp; <strong>NRC:</strong> ${ws.nrc || ''}</div>
                <div><strong>Correo Electrónico:</strong> ${ws.correo}</div>
            </div>
            <div class="company-details">
                <div><strong>Dirección:</strong> ${ws.direccion || ''}</div>
                <div>MUNICIPIO DE ${ws.municipio ? ws.municipio.toUpperCase() : ''}</div>
                <div>DEPARTAMENTO DE ${ws.departamento ? ws.departamento.toUpperCase() : ''}</div>
                <div><strong>Teléfono:</strong> ${ws.telefono}</div>
            </div>
            <div class="logo-container">
                ${safe(logoHTML)}
            </div>
        </div>

        <!-- DTE Box -->
        <div class="section-header-bar">Detalles del Presupuesto / Cotización</div>
        <div class="box-container dte-grid">
            <div style="display:flex; justify-content:center; align-items:center;">
                ${qrImgUrl ? `
                    <div style="display:flex; flex-direction:column; align-items:center; gap:4px; text-align:center;">
                        <img src="${qrImgUrl}" width="80" height="80" style="border: 1px solid var(--border-color); border-radius: 4px; padding: 2px;" alt="QR WhatsApp" />
                        <span style="font-size:0.5rem; font-weight:700; color:var(--primary-color); text-transform:uppercase; letter-spacing:0.02em;">Escanear WA</span>
                    </div>
                ` : `
                    <!-- Mock QR Code -->
                    <svg width="80" height="80" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                        <rect width="100" height="100" fill="#f8fafc" rx="4" stroke="#b0b8c0" stroke-width="1"/>
                        <rect x="10" y="10" width="25" height="25" fill="none" stroke="#5a626a" stroke-width="6"/>
                        <rect x="15" y="15" width="15" height="15" fill="#f8fafc"/>
                        <rect x="17" y="17" width="11" height="11" fill="#5a626a"/>
                        
                        <rect x="65" y="10" width="25" height="25" fill="none" stroke="#5a626a" stroke-width="6"/>
                        <rect x="70" y="15" width="15" height="15" fill="#f8fafc"/>
                        <rect x="72" y="17" width="11" height="11" fill="#5a626a"/>
                        
                        <rect x="10" y="65" width="25" height="25" fill="none" stroke="#5a626a" stroke-width="6"/>
                        <rect x="15" y="70" width="15" height="15" fill="#f8fafc"/>
                        <rect x="17" y="72" width="11" height="11" fill="#5a626a"/>
                        
                        <rect x="65" y="65" width="10" height="10" fill="#5a626a"/>
                        <rect x="42" y="12" width="6" height="6" fill="#5a626a"/>
                        <rect x="48" y="18" width="6" height="12" fill="#5a626a"/>
                        <rect x="12" y="42" width="12" height="6" fill="#5a626a"/>
                        <rect x="24" y="48" width="6" height="6" fill="#5a626a"/>
                        <rect x="42" y="42" width="18" height="18" fill="#5a626a"/>
                        <rect x="72" y="42" width="12" height="12" fill="#5a626a"/>
                        <rect x="42" y="72" width="12" height="6" fill="#5a626a"/>
                        <rect x="78" y="78" width="10" height="10" fill="#5a626a"/>
                        <rect x="54" y="60" width="6" height="18" fill="#5a626a"/>
                    </svg>
                `}
            </div>
            <div class="dte-details">
                <div><strong>N° de Cotización:</strong><br><span style="font-family:monospace; font-weight:700; font-size:0.75rem; color:var(--primary-color);">${budget['ID Presupuesto'].toUpperCase()}</span></div>
                <div><strong>Vigencia / Validez:</strong><br>15 días calendario</div>
                
                <div><strong>Fecha de Generación:</strong><br>${new Date(budget.Fecha).toLocaleDateString('es-SV')}</div>
                <div><strong>Hora de Generación:</strong><br>${horaStr}</div>
                
                <div><strong>Técnico Asignado:</strong><br>${tech.Nombre_Completo}</div>
                <div><strong>Asesor:</strong><br>${advisor.Nombre_Completo}</div>
                ${budget.Orden_Compra ? safe(`<div><strong>Orden de Compra:</strong><br>${escapeHtml(budget.Orden_Compra)}</div>`) : ''}
            </div>
        </div>

        <!-- Receptor Box -->
        <div class="section-header-bar">Receptor / Cliente y Vehículo</div>
        <div class="box-container receptor-grid">
            <div>
                <div><strong>Nombre o Razón Social:</strong> ${client.Nombre}</div>
                <div><strong>Tipo de Documento:</strong> ${client['Tipo Doc'] || client.Tipo_Documento || 'DUI'}</div>
                <div><strong>N° Documento:</strong> ${client['Num Doc'] || client.Num_Documento || client.NIT || client.DUI || 'N/A'}</div>
                <div><strong>Dirección:</strong> ${client.Direccion || 'Dirección de cliente registrada'}</div>
                <div><strong>Correo Electrónico:</strong> ${client.Correo || 'N/A'}</div>
                <div><strong>Teléfono:</strong> ${budget['Telefono 1 '] || client['Telefono 1 '] || 'N/A'}</div>
            </div>
            <div>
                <div><strong>Placa:</strong> ${vehicle.Placas || 'N/A'} &nbsp;&nbsp;&nbsp; <strong>Año:</strong> ${vehicle.Año || 'N/A'}</div>
                <div><strong>Marca / Modelo:</strong> ${vehicle.Marca || 'N/A'} ${vehicle.Modelo || 'N/A'}</div>
                <div><strong>VIN / Motor:</strong> ${vehicle.Nª_VIN || 'N/A'} / ${vehicle.Nª_Motor || 'N/A'}</div>
                <div><strong>Nº Equipo:</strong> ${vehicle.N_Equipo || 'N/A'}</div>
                <div><strong>Odómetro / Recorrido:</strong> ${budget.Kilometraje || vehicle.Odometro || '0'} km</div>
            </div>
        </div>

        <!-- Cuerpo de Documento -->
        <div class="section-header-bar">Cuerpo del Documento</div>
        <table>
            <thead>
                <tr>
                    <th>N°</th>
                    <th>Cant.</th>
                    <th>Unidad</th>
                    <th>Descripción</th>
                    <th>Precio Unitario</th>
                    <th>Descuento</th>
                    <th>${mostrarIva ? 'Ventas Gravadas' : 'Total ($)'}</th>
                </tr>
            </thead>
            <tbody>
                ${safe(itemsHTML)}
            </tbody>
        </table>

        <!-- Bottom -->
        <div class="bottom-grid">
            <div class="left-notes">
                <div><strong>Total en Letras:</strong> <span style="font-weight: 700;">${totalLetras}</span></div>
                <div><strong>Condición de la Operación:</strong> ${conditionStr.toUpperCase()}</div>
                <div><strong>Observaciones / Diagnóstico:</strong></div>
                <div class="notes-box">
                    <div><strong>Fallas Detectadas / Diagnóstico Final:</strong></div>
                    <div style="color: #475569; margin-bottom: 8px; font-style: italic; font-size: 0.75rem;">
                        ${budget.Fallas_Detectadas || budget['Fallas Detectadas'] || 'Servicio y mantenimiento técnico automotriz.'}
                    </div>
                    
                    ${budget.Observaciones ? `
                        <div style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #cbd5e1;">
                            <strong>Observaciones / Recomendaciones adicionales:</strong>
                        </div>
                        <div style="color: #475569; font-style: italic; font-size: 0.75rem; margin-top: 2px;">
                            ${budget.Observaciones}
                        </div>
                    ` : ''}
                </div>
                
                <!-- Extensión Firmas -->
                <div class="extension-box">
                    <div class="extension-header">Extensión</div>
                    <div class="extension-body">
                        <div>
                            <strong>Nombre Entrega:</strong>
                            <div class="sig-line"></div>
                            <div style="margin-top:5px;">N° Documento:</div>
                        </div>
                        <div>
                            <strong>Nombre Recibe:</strong>
                            <div class="sig-line"></div>
                            <div style="margin-top:5px;">N° Documento:</div>
                        </div>
                    </div>
                </div>
            </div>
            <div>
                <table class="totals-table">
                    <tr>
                        <td class="totals-label">Sumatoria de Ventas</td>
                        <td class="totals-val">$ ${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    ${discount > 0 ? `
                    <tr>
                        <td class="totals-label">Monto Global de Descuento</td>
                        <td class="totals-val">$ ${discount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    ` : ''}
                    <tr>
                        <td class="totals-label">Sub Total</td>
                        <td class="totals-val">$ ${(subtotal - discount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    ${mostrarIva ? `
                    <tr>
                        <td class="totals-label">(+) IVA (${(taxRate * 100).toFixed(0)}%)</td>
                        <td class="totals-val">$ ${iva.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    ` : ''}
                    ${percRow}
                    ${retRow}

                    <tr class="grand-total-row">
                        <td class="totals-label">Total a Pagar</td>
                        <td class="totals-val">$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                </table>
            </div>
        </div>
    </div>
</body>
</html>
    `;
}

// Format 3: Elegante / Ejecutivo


function getEleganteEjecutivoHTML(ws, budget, client, vehicle, products, labor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount = 0, options = {}) {
    const mostrarIva = options.mostrarIva !== undefined ? options.mostrarIva : (ws && ws.mostrar_iva_presupuesto !== 'no');
    const taxRate = options.taxRate !== undefined ? options.taxRate : parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);

    const db = typeof getDatabase === 'function' ? getDatabase() : { promociones: [] };
    const promo = (db.promociones || []).find(p => p.ID_Promocion === budget.ID_Promocion);

    let prodDiscountPercent = 0;
    let laborDiscountPercent = 0;
    let isProportional = true;

    if (promo) {
        if (promo.Tipo === 'desc_mano_obra') {
            laborDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        } else if (promo.Tipo === 'desc_productos') {
            prodDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        }
    }

    if (isProportional) {
        const rawTotal = (sumProd + sumLab);
        const discountPercent = rawTotal > 0 ? (discount / rawTotal) : 0;
        prodDiscountPercent = discountPercent;
        laborDiscountPercent = discountPercent;
    }

    const productsHTML = products.length === 0
        ? '<tr><td colspan="4" style="text-align: center; color: #94a3b8; padding: 12px; font-style:italic;">Sin repuestos ni lubricantes cotizados</td></tr>'
        : products.map(p => {
            const unitPrice = p.unitPrice !== undefined ? p.unitPrice : parseFloat(p.PrecioUnitario || 0);
            const qty = parseInt(p.Cantidad || 1);
            const lineTotal = p.effectiveLineTotal !== undefined ? p.effectiveLineTotal : (p.rawLineTotal !== undefined ? p.rawLineTotal : (unitPrice * qty));
            return `
                <tr>
                    <td style="text-align: center; font-weight: 500;">${qty}</td>
                    <td>${p.Descripcion || p.description || ''}</td>
                    <td style="text-align: right;">$ ${unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td style="text-align: right; font-weight: 600;">$ ${lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            `;
        }).join('');

    const laborHTML = labor.length === 0
        ? '<tr><td colspan="4" style="text-align: center; color: #94a3b8; padding: 12px; font-style:italic;">Sin mano de obra cotizada</td></tr>'
        : labor.map(l => {
            const unitPrice = l.unitPrice !== undefined ? l.unitPrice : parseFloat(l.PrecioUnitario || 0);
            const qty = parseInt(l.Cantidad || 1);
            const lineTotal = l.effectiveLineTotal !== undefined ? l.effectiveLineTotal : (l.rawLineTotal !== undefined ? l.rawLineTotal : (unitPrice * qty));
            return `
                <tr>
                    <td style="text-align: center; font-weight: 500;">${qty}</td>
                    <td>${l.Descripcion || l.description || ''}</td>
                    <td style="text-align: right;">$ ${unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td style="text-align: right; font-weight: 600;">$ ${lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            `;
        }).join('');

    let percRow = '';
    if (percVal > 0) {
        percRow = `
            <tr>
                <td class="total-label">(+) IVA Percibido</td>
                <td class="total-val">$ ${percVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let retRow = '';
    if (retVal > 0) {
        retRow = `
            <tr>
                <td class="total-label">(-) IVA Retenido</td>
                <td class="total-val">$ ${retVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let logoHTML = '';
    if (ws.logo) {
        logoHTML = `<img src="${ws.logo}" style="max-height: 90px; max-width: 250px; object-fit: contain; border-radius: 4px;" />`;
    } else {
        logoHTML = `<div style="font-family:'Outfit', sans-serif; font-size: 2.2rem; font-weight:800; color:var(--primary-color); margin: 0; letter-spacing: -0.03em;">${ws.logoText || 'MECANIC OS'}</div>`;
    }

    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Presupuesto Comercial - ${budget['ID Presupuesto']}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        :root {
            --primary-color: ${ws.color_presupuesto || '#0f172a'};
            --accent-color: ${ws.color_presupuesto || '#b45309'};
            --border-color: #e2e8f0;
            --text-color: #334155;
            --bg-light: #f8fafc;
        }

        body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            padding: 0;
            color: var(--text-color);
            background-color: #f8fafc;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            font-size: 0.8rem;
        }

        .no-print-toolbar {
            background-color: var(--primary-color);
            padding: 12px 24px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            color: #fff;
        }
        .no-print-toolbar h3 {
            margin: 0;
            font-family: 'Outfit', sans-serif;
            font-size: 1.1rem;
            font-weight: 600;
        }
        .toolbar-buttons {
            display: flex;
            gap: 12px;
        }
        .btn-action {
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: 600;
            font-size: 0.85rem;
            cursor: pointer;
            border: none;
            display: flex;
            align-items: center;
            gap: 8px;
            transition: all 0.2s;
        }
        .btn-print {
            background-color: var(--accent-color);
            color: #fff;
        }
        .btn-print:hover {
            opacity: 0.9;
        }
        .btn-close {
            background-color: #64748b;
            color: #fff;
        }

        .page-container {
            width: 820px;
            margin: 30px auto;
            background-color: #fff;
            padding: 40px;
            box-sizing: border-box;
            box-shadow: 0 10px 25px rgba(0,0,0,0.05);
            border-radius: 8px;
        }

        .pdf-header {
            display: grid;
            grid-template-columns: 1.3fr 1.1fr 0.8fr;
            gap: 15px;
            margin-bottom: 20px;
            align-items: start;
            border-bottom: 1px solid var(--border-color);
            padding-bottom: 15px;
        }
        .company-details {
            font-size: 0.72rem;
            line-height: 1.4;
        }
        .company-title {
            font-family: 'Outfit', sans-serif;
            font-weight: 800;
            font-size: 1.25rem;
            margin: 0 0 4px 0;
            color: var(--primary-color);
        }
        .logo-container {
            text-align: center;
            display: flex;
            justify-content: flex-end;
            align-items: center;
        }

        .doc-meta-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 25px;
            background-color: var(--bg-light);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 15px 25px;
        }
        .meta-col h4 {
            margin: 0 0 4px 0;
            font-size: 0.7rem;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            color: #94a3b8;
        }
        .meta-col div {
            font-size: 0.95rem;
            font-weight: 700;
            color: var(--primary-color);
        }

        .grid-cards {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
            margin-bottom: 30px;
        }
        .info-card {
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 15px;
        }
        .card-title {
            font-family: 'Outfit', sans-serif;
            font-size: 0.85rem;
            font-weight: 700;
            color: var(--primary-color);
            border-bottom: 1.5px solid var(--accent-color);
            padding-bottom: 5px;
            margin: 0 0 10px 0;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        .card-body div {
            margin-bottom: 4px;
            font-size: 0.72rem;
            line-height: 1.25;
        }

        .section-title {
            font-family: 'Outfit', sans-serif;
            font-size: 1rem;
            font-weight: 700;
            color: var(--primary-color);
            margin: 20px 0 10px 0;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }

        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 0.72rem;
            margin-bottom: 20px;
        }
        th {
            border-bottom: 2px solid var(--primary-color);
            color: var(--primary-color);
            font-weight: 700;
            text-align: left;
            padding: 6px 8px;
            font-size: 0.68rem;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        td {
            border-bottom: 1px solid var(--border-color);
            padding: 6px 8px;
        }
        
        .totals-block {
            display: flex;
            justify-content: flex-end;
            margin-top: 15px;
            page-break-inside: avoid;
        }
        .totals-subtable {
            width: 320px;
        }
        .totals-subtable td {
            border-bottom: 1px solid var(--border-color);
            padding: 5px 8px;
            font-size: 0.72rem;
        }
        .total-label {
            font-weight: 600;
            color: var(--primary-color);
        }
        .total-val {
            text-align: right;
        }
        .grand-total-row td {
            border-top: 2px solid var(--accent-color);
            border-bottom: 2px solid var(--accent-color);
            background-color: var(--bg-light);
            font-size: 0.95rem;
            font-weight: 800;
            color: var(--primary-color);
        }

        .notes-section {
            margin-top: 25px;
            font-size: 0.75rem;
            color: #64748b;
            line-height: 1.4;
            border-top: 1px solid var(--border-color);
            padding-top: 15px;
            page-break-inside: avoid;
        }

        @media print {
            .no-print-toolbar {
                display: none !important;
            }
            @page {
                size: portrait;
                margin: 1.2cm;
            }
            body {
                background-color: #fff;
            }
        }
    </style>
</head>
<body>

    <div class="no-print-toolbar">
        <h3>Vista Previa - Presupuesto Ejecutivo</h3>
        <div class="toolbar-buttons">
            <button class="btn-action btn-print" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir Presupuesto</button>
            <button class="btn-action btn-close" onclick="window.close()"><i class="fa-solid fa-xmark"></i> Cerrar</button>
        </div>
    </div>

    <div class="page-container">
        <!-- Header -->
        <div class="pdf-header">
            <div class="company-details">
                <h1 class="company-title">${ws.nombre_comercial || ws.nombre}</h1>
                ${ws.nombre_comercial && ws.nombre_comercial !== ws.nombre ? `<div><strong>Razón Social:</strong> ${ws.nombre}</div>` : ''}
                <div><strong>NIT:</strong> ${ws.num_documento || ws.nit || ''} ${ws.nrc ? `&nbsp;&nbsp; <strong>NRC:</strong> ${ws.nrc}` : ''}</div>
                <div><strong>Giro:</strong> ${ws.actividad_economica || ws.giro || 'Servicios Automotrices'}</div>
            </div>
            <div class="company-details">
                <div><strong>Dirección:</strong> ${ws.direccion || ''}${ws.municipio || ws.departamento || ws.pais ? `, ${[ws.municipio, ws.departamento, ws.pais].filter(Boolean).join(', ')}` : ''}</div>
                <div><strong>Teléfono:</strong> ${ws.telefono}</div>
                <div><strong>Correo:</strong> ${ws.correo}</div>
            </div>
            <div class="logo-container">
                ${safe(logoHTML)}
            </div>
        </div>

        <!-- Document Metadata -->
        <div class="doc-meta-row">
            <div class="meta-col">
                <h4>Presupuesto ID</h4>
                <div>${budget['ID Presupuesto']}</div>
            </div>
            <div class="meta-col">
                <h4>Fecha Emisión</h4>
                <div>${new Date(budget.Fecha).toLocaleDateString('es-SV')}</div>
            </div>
            <div class="meta-col">
                <h4>Condición</h4>
                <div>${(budget.Condicion || (client['Credito?'] === 'SI' ? 'CRÉDITO' : 'CONTADO')).toUpperCase()}</div>
            </div>
            <div class="meta-col">
                <h4>Total Cotizado</h4>
                <div style="color:var(--accent-color); font-weight: 800;">$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            </div>
        </div>

        <!-- Receptor Details -->
        <div class="grid-cards">
            <div class="info-card">
                <div class="card-title" style="text-align: center;">Cliente</div>
                <div class="card-body">
                    <div><strong>Nombre:</strong> ${client.Nombre}</div>
                    <div><strong>Documento:</strong> ${client['Tipo Doc'] || client.Tipo_Documento || 'DUI'}: ${client['Num Doc'] || client.Num_Documento || client.NIT || client.DUI || 'N/A'}</div>
                    <div><strong>Dirección:</strong> ${client.Direccion || 'Dirección de cliente registrada'}</div>
                    <div><strong>Teléfono:</strong> ${budget['Telefono 1 '] || client['Telefono 1 '] || 'N/A'}</div>
                    <div><strong>Email:</strong> ${client.Correo || 'N/A'}</div>
                </div>
            </div>
            <div class="info-card">
                <div class="card-title" style="text-align: center;">Vehículo</div>
                <div class="card-body">
                    <div><strong>Placa:</strong> ${vehicle.Placas || 'N/A'} &nbsp;&nbsp;&nbsp; <strong>Año:</strong> ${vehicle.Año || 'N/A'}</div>
                    <div><strong>Marca / Modelo:</strong> ${vehicle.Marca || 'N/A'} ${vehicle.Modelo || 'N/A'}</div>
                    <div><strong>VIN / Motor:</strong> ${vehicle.Nª_VIN || 'N/A'} / ${vehicle.Nª_Motor || 'N/A'}</div>
                    <div><strong>Nº Equipo:</strong> ${vehicle.N_Equipo || 'N/A'}</div>
                    <div><strong>Kilometraje / Odómetro:</strong> ${budget.Kilometraje || vehicle.Odometro || '0'} km</div>
                    <div><strong>Fallas Reportadas:</strong> ${budget.Fallas_Detectadas || 'Diagnóstico de taller'}</div>
                    ${budget.Observaciones ? `<div><strong>Observaciones:</strong> ${budget.Observaciones}</div>` : ''}
                </div>
            </div>
        </div>

        <!-- Tables -->
        <div class="section-title">Repuestos y Lubricantes</div>
        <table>
            <thead>
                <tr>
                    <th style="width: 8%; text-align: center;">Cant</th>
                    <th style="width: 62%;">Descripción del Item</th>
                    <th style="width: 15%; text-align: right;">P. Unitario</th>
                    <th style="width: 15%; text-align: right;">Total</th>
                </tr>
            </thead>
            <tbody>
                ${safe(productsHTML)}
            </tbody>
        </table>

        <div class="section-title">Mano de Obra y Servicios</div>
        <table>
            <thead>
                <tr>
                    <th style="width: 8%; text-align: center;">Cant</th>
                    <th style="width: 62%;">Descripción del Servicio</th>
                    <th style="width: 15%; text-align: right;">P. Unitario</th>
                    <th style="width: 15%; text-align: right;">Total</th>
                </tr>
            </thead>
            <tbody>
                ${safe(laborHTML)}
            </tbody>
        </table>

        <!-- Repuestos Traídos por Cliente (Solicitud de Repuestos) -->
        ${(budget.Repuestos_Cliente && budget.Repuestos_Cliente.length > 0) ? `
        <div class="section-title">Solicitud de Repuestos</div>
        <table>
            <thead>
                <tr>
                    <th style="width: 8%; text-align: center;">Cant</th>
                    <th style="width: 62%;">Descripción del Item</th>
                    <th style="width: 15%; text-align: right;">P. Unitario</th>
                    <th style="width: 15%; text-align: right;">Total</th>
                </tr>
            </thead>
            <tbody>
                ${budget.Repuestos_Cliente.map(rc => `
                    <tr>
                        <td style="text-align: center; font-weight: 500;">${rc.Cantidad}</td>
                        <td>${rc.Descripcion}</td>
                        <td style="text-align: right;">-</td>
                        <td style="text-align: right;">-</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
        ` : ''}

        <!-- Totals Block -->
        <div class="totals-block">
            <table class="totals-subtable">
                <tr>
                    <td class="total-label">Subtotal</td>
                    <td class="total-val">$ ${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ${discount > 0 ? `
                <tr>
                    <td class="total-label">(-) Descuento</td>
                    <td class="total-val" style="color: #b91c1c;">- $ ${discount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                <tr>
                    <td class="total-label">Subtotal Neto</td>
                    <td class="total-val" style="font-weight: 700;">$ ${(subtotal - discount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ` : ''}
                ${mostrarIva ? `
                <tr>
                    <td class="total-label">(+) IVA (${(taxRate * 100).toFixed(0)}%)</td>
                    <td class="total-val">$ ${iva.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ` : ''}
                ${percRow}
                ${retRow}
                <tr class="grand-total-row">
                    <td class="total-label">Total a Pagar</td>
                    <td class="total-val">$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            </table>
        </div>

        <!-- Notes and terms -->
        <div class="notes-section">
            <strong>Observaciones Generales:</strong><br>
            Este presupuesto es válido por un período de 15 días a partir de su emisión. Los trabajos adicionales no contemplados en este documento serán consultados previamente con el cliente.
        </div>
    </div>
</body>
</html>
    `;
}

// ----------------------------------------------------
// BUDGET PDF EXPORT (CONDITIONAL FORMAT SELECTOR)
// ----------------------------------------------------


export function getBudgetFullHtml(budgetId) {
    const db = getDatabase();
    const ws = getWorkshopConfig(db);
    const budget = db.presupuestos.find(p => p['ID Presupuesto'] === budgetId);
    if (!budget) return null;

    const client = db.clientes.find(c => c.Codigo_Cliente === budget.Codigo_Cliente) || { 
        Nombre: budget.Nombre, 
        'Telefono 1 ': budget['Telefono 1 '] || '', 
        Direccion: budget.Direccion || '',
        Correo: budget.Correo || budget.Email || ''
    };
    
    const vehicle = db.vehiculos.find(v => v.ID_Vehiculo === budget.ID_Vehiculo) || { 
        Placas: budget.Placas || 'N/A', 
        Marca: 'N/A', 
        Modelo: 'N/A', 
        Año: 'N/A' 
    };

    if (!db.detalle_productos) db.detalle_productos = db['21 Detalle Presupuesto Producto'] || [];
    if (!db.detalle_mano_obra) db.detalle_mano_obra = db['11 Detalle Mano de Obra'] || [];

    const products = db.detalle_productos.filter(dp => dp['ID_Presupuesto DPP'] === budgetId).map(dp => {
        const prod = db.productos && db.productos.find(x => x['ID_ Producto'] === dp['ID_Producto DPP']);
        return {
            ...dp,
            Descripcion: stripProductApplication(dp.Descripcion, prod)
        };
    });
    const labor = db.detalle_mano_obra.filter(dm => dm['ID_Presupuesto MO'] === budgetId);

    // Motor central estandarizado de totales e IVA
    const calc = calculateBudgetTotals({
        budget,
        products,
        labor,
        ws,
        client,
        db
    });

    const displayProducts = calc.items.products;
    const displayLabor = calc.items.labor;
    const sumProd = calc.totals.sumProducts;
    const sumLab = calc.totals.sumLabor;
    const subtotal = calc.totals.subtotal;
    const discount = calc.totals.discount;
    const iva = calc.totals.iva;
    const retVal = calc.totals.retVal;
    const percVal = calc.totals.percVal;
    const grandTotal = calc.totals.grandTotal;

    const templateOptions = {
        mostrarIva: calc.config.mostrarIva,
        preciosConIva: calc.config.preciosConIva,
        taxRate: calc.config.taxRate,
        factorIva: calc.config.displayFactor !== 1 ? (1 / calc.config.displayFactor) : 1,
        rawSubtotal: subtotal,
        originalDiscount: discount,
        calc
    };

    const format = ws.formato_presupuesto || 'moderno_facturallama';
    let pdfHTML = '';

    if (format === 'clasico_mecanicos') {
        pdfHTML = getClasicoMecanicOSHTML(ws, budget, client, vehicle, displayProducts, displayLabor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount, templateOptions);
    } else if (format === 'elegante_ejecutivo') {
        pdfHTML = getEleganteEjecutivoHTML(ws, budget, client, vehicle, displayProducts, displayLabor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount, templateOptions);
    } else if (format === 'compacto_orden') {
        pdfHTML = getCompactoOrdenHTML(ws, budget, client, vehicle, displayProducts, displayLabor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount, templateOptions);
    } else {
        pdfHTML = getModernoFacturaLlamaHTML(ws, budget, client, vehicle, displayProducts, displayLabor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount, templateOptions);
    }

    return {
        html: pdfHTML,
        budget,
        client,
        vehicle,
        subtotal: calc.totals.netSubtotal,
        iva,
        grandTotal,
        discount,
        calc,
        pdfCtx: {
            ws, budget, client, vehicle,
            products: displayProducts,
            labor: displayLabor,
            subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount,
            options: templateOptions,
            numeroALetras,
            techName: ((db.tecnicos || []).find(t => t.Tecnico_ID === budget.Tecnico_Asignado) || {}).Nombre_Completo || 'Sin Asignar',
            advisorName: ((db.tecnicos || []).find(t => t.Tecnico_ID === budget.Asesor_Asignado) || {}).Nombre_Completo || 'Sin Asignar'
        }
    };
}

/**
 * "Ver": muestra el presupuesto tal como se ve en su plantilla HTML, dentro de un visor en la misma pagina
 * (sin ventanas emergentes, que fallan en Safari y en el APK). Desde el visor tambien se puede descargar el PDF.
 */
export function exportBudgetPDF(budgetId) {
    const rendered = getBudgetFullHtml(budgetId);
    if (!rendered || !rendered.html) {
        showToast("Error: Presupuesto no encontrado", "danger");
        return;
    }

    const existing = document.getElementById('budget-viewer-overlay');
    if (existing) existing.remove();

    const viewerCss = '<style>.no-print-toolbar{display:none!important;}</style>';
    const srcdoc = rendered.html.includes('</head>') ? rendered.html.replace('</head>', viewerCss + '</head>') : (viewerCss + rendered.html);

    const overlay = document.createElement('div');
    overlay.id = 'budget-viewer-overlay';
    overlay.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100dvh; z-index:10001; background:rgba(0,0,0,0.65); display:flex; flex-direction:column;';
    overlay.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; padding:0.6rem 1rem; background:#1e293b; color:#fff; flex-wrap:wrap;">
            <strong style="font-size:0.95rem;">Presupuesto ${escapeHtml(budgetId)}</strong>
            <div style="display:flex; gap:0.5rem;">
                <button type="button" id="budget-viewer-download" class="btn btn-primary" style="padding:0.4rem 0.9rem; font-size:0.85rem;"><i class="fa-solid fa-download"></i> Descargar PDF</button>
                <button type="button" id="budget-viewer-close" class="btn btn-secondary" style="padding:0.4rem 0.9rem; font-size:0.85rem;"><i class="fa-solid fa-xmark"></i> Cerrar</button>
            </div>
        </div>
        <iframe id="budget-viewer-frame" style="flex:1; width:100%; border:0; background:#fff;"></iframe>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#budget-viewer-frame').srcdoc = srcdoc;

    const close = () => { document.removeEventListener('keydown', onKey); overlay.remove(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    overlay.querySelector('#budget-viewer-close').addEventListener('click', close);
    overlay.querySelector('#budget-viewer-download').addEventListener('click', () => downloadBudgetPdf(budgetId));
}

/**
 * "Descargar": genera el PDF con jsPDF (igual que las cotizaciones de KODE) y lo descarga directo.
 * En el APK lo guarda en Descargas y abre Compartir.
 */
export async function downloadBudgetPdf(budgetId) {
    const rendered = getBudgetFullHtml(budgetId);
    if (!rendered || !rendered.pdfCtx) {
        showToast("Error: Presupuesto no encontrado", "danger");
        return;
    }
    try {
        showToast("Generando PDF...", "info");
        const db = getDatabase();
        const pdfName = buildBudgetPdfName(db, rendered.budget || { 'ID Presupuesto': budgetId }).replace(/\.pdf$/i, '');
        const core = await import('../pdf/pdfCore.js?v=2');
        const result = await core.downloadBudgetPdfFromCtx(rendered.pdfCtx, pdfName);
        if (result && result.logoFailed) {
            showToast("El PDF se generó sin el logo: no se pudo descargar la imagen del logo desde su ubicación.", "warning");
        }
    } catch (err) {
        console.error("Error generando PDF:", err);
        showToast("No se pudo generar el PDF: " + (err && err.message ? err.message : err), "danger");
    }
}

/**
 * Modal para enviar por correo VARIOS presupuestos (del mismo cliente) en un solo correo.
 * El usuario escribe destinatarios, asunto y mensaje; el texto se envía tal cual (texto plano)
 * y cada presupuesto va adjunto como PDF.
 */
// Nombre del PDF: [Nº equipo]-[correlativo]-[código del presupuesto].pdf (equipo y correlativo solo si existen)
function buildBudgetPdfName(db, budget) {
    const clean = (v) => String(v == null ? '' : v).trim().replace(/[^0-9A-Za-z_-]+/g, '_').replace(/^_+|_+$/g, '');
    const vehicle = (db.vehiculos || []).find(v => (budget.ID_Vehiculo && v.ID_Vehiculo === budget.ID_Vehiculo) || (budget.Placas && v.Placas === budget.Placas)) || {};
    const parts = [clean(vehicle.N_Equipo), clean(budget.Correlativo), clean(budget['ID Presupuesto'])].filter(Boolean);
    return parts.join('-') + '.pdf';
}

export function openBulkBudgetEmailModal(budgetIds, onDone) {
    try {
        const db = getDatabase();
        const MAX_ATTACHMENTS = 10;
        const budgets = (budgetIds || []).map(id => db.presupuestos.find(b => b['ID Presupuesto'] === id)).filter(Boolean);
        if (budgets.length === 0) {
            showToast("No se encontraron presupuestos para enviar.", "danger");
            return;
        }
        if (budgets.length > MAX_ATTACHMENTS) {
            showToast(`Puedes enviar un máximo de ${MAX_ATTACHMENTS} presupuestos por correo.`, "warning");
            return;
        }
        if (budgets.some(b => b.Estado != 1)) {
            showToast("Solo se pueden enviar presupuestos en estado Creado.", "warning");
            return;
        }
        const clientKey = (b) => String(b.Codigo_Cliente || b['Codigo Cliente'] || b.Nombre || '').trim();
        if (new Set(budgets.map(clientKey)).size > 1) {
            showToast("Solo se pueden enviar presupuestos del mismo cliente.", "warning");
            return;
        }

        const first = budgets[0];
        const client = db.clientes.find(c => c.Codigo_Cliente === first.Codigo_Cliente) || { Nombre: first.Nombre };
        const clientName = client.Nombre || first.Nombre || 'Cliente';
        const defaultEmail = client.Correo || client.Email || client.correo || first.Correo || first.Email || '';
        const wsCfgForMail = getWorkshopConfig(db);
        const workshopEmail = String((db.config_taller && db.config_taller.correo) || wsCfgForMail.correo || '').trim().toLowerCase();
        const workshopEmailValid = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(workshopEmail);
        const modalId = `modal-bulk-budget-email-${Date.now()}`;

        const attachmentsHtml = budgets.map(b => {
            const total = getBudgetGrandTotal(b, db);
            return `<div style="display:flex; justify-content:space-between; gap:0.75rem; font-size:0.8rem; padding:0.3rem 0;">
                        <span><i class="fa-regular fa-file-pdf" style="color:#f87171; margin-right:0.35rem;"></i>${escapeHtml(buildBudgetPdfName(db, b))}</span>
                        <strong>$ ${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                    </div>`;
        }).join('');

        const fieldStyle = "width:100%; padding:0.6rem 0.75rem; background:var(--bg-input, rgba(0,0,0,0.3)); border:1px solid var(--border-color, rgba(255,255,255,0.15)); border-radius:6px; color:var(--text-primary); font-size:0.9rem; box-sizing:border-box; font-family:inherit;";
        const labelStyle = "display:block; font-size:0.85rem; font-weight:600; margin-bottom:0.4rem; color:var(--text-primary);";

        document.body.insertAdjacentHTML('beforeend', `
            <div class="modal-backdrop" id="${modalId}" style="position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.75); backdrop-filter:blur(5px); z-index:99999; display:flex; align-items:center; justify-content:center;">
                <div class="glass-card" style="width:92%; max-width:560px; max-height:92vh; overflow-y:auto; padding:1.6rem; border-radius:14px; background:var(--bg-surface, #1e293b); border:1px solid rgba(255,255,255,0.15); box-shadow:0 20px 45px rgba(0,0,0,0.6); color:var(--text-primary, #f8fafc);">
                    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-color, rgba(255,255,255,0.1)); padding-bottom:0.8rem; margin-bottom:1.1rem;">
                        <h3 style="margin:0; font-size:1.1rem; display:flex; align-items:center; gap:0.5rem; font-weight:700;"><i class="fa-regular fa-paper-plane" style="color:#60a5fa;"></i> Enviar por correo (${budgets.length} presupuesto${budgets.length > 1 ? 's' : ''})</h3>
                        <button type="button" id="close-bulk-email-modal" style="background:none; border:none; color:var(--text-muted); font-size:1.4rem; cursor:pointer; line-height:1;">&times;</button>
                    </div>
                    <div style="font-size:0.85rem; color:var(--text-muted); margin-bottom:1rem;">Cliente: <strong style="color:var(--text-primary);">${escapeHtml(clientName)}</strong></div>
                    <form id="form-bulk-budget-email">
                        <div style="margin-bottom:1rem;">
                            <label style="${labelStyle}">Para:</label>
                            <input type="text" id="bulk-email-to" value="${escapeHtml(defaultEmail)}" placeholder="correo1@ejemplo.com, correo2@ejemplo.com" autocomplete="off" style="${fieldStyle}">
                            <small style="display:block; margin-top:0.3rem; color:var(--text-muted); font-size:0.75rem;">Puedes escribir varios correos separados por coma, punto y coma o espacio.</small>
                            <small style="display:block; margin-top:0.3rem; color:var(--text-muted); font-size:0.75rem;">${workshopEmailValid
                                ? `Se enviará copia a <strong>${escapeHtml(workshopEmail)}</strong> y las respuestas del cliente llegarán a ese correo.`
                                : 'El taller no tiene correo configurado en Ajustes: no se enviará copia y las respuestas llegarán a ventas@forbiddensoluciones.com.'}</small>
                        </div>
                        <div style="margin-bottom:1rem;">
                            <label style="${labelStyle}">Asunto:</label>
                            <input type="text" id="bulk-email-subject" maxlength="200" autocomplete="off" style="${fieldStyle}">
                        </div>
                        <div style="margin-bottom:1rem;">
                            <label style="${labelStyle}">Mensaje:</label>
                            <textarea id="bulk-email-body" rows="8" maxlength="20000" style="${fieldStyle} resize:vertical;"></textarea>
                            <small style="display:block; margin-top:0.3rem; color:var(--text-muted); font-size:0.75rem;">Se envía exactamente lo que escribas, como texto plano.</small>
                        </div>
                        <div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:0.6rem 0.9rem; margin-bottom:1.25rem;">
                            <div style="font-size:0.8rem; font-weight:600; margin-bottom:0.25rem; color:var(--text-muted);">Adjuntos (PDF):</div>
                            ${attachmentsHtml}
                        </div>
                        <div style="display:flex; justify-content:flex-end; gap:0.75rem; border-top:1px solid var(--border-color, rgba(255,255,255,0.1)); padding-top:1.1rem;">
                            <button type="button" class="btn btn-secondary" id="btn-cancel-bulk-email" style="padding:0.55rem 1.1rem; font-size:0.85rem;">Cancelar</button>
                            <button type="submit" class="btn btn-primary" id="btn-confirm-bulk-email" style="padding:0.55rem 1.4rem; font-size:0.85rem; background:#3b82f6; border:none; color:#ffffff; font-weight:700; display:inline-flex; align-items:center; gap:0.4rem;"><i class="fa-regular fa-paper-plane"></i> Enviar</button>
                        </div>
                    </form>
                </div>
            </div>
        `);

        const modalEl = document.getElementById(modalId);
        const closeModal = () => modalEl.remove();
        document.getElementById('close-bulk-email-modal').addEventListener('click', closeModal);
        document.getElementById('btn-cancel-bulk-email').addEventListener('click', closeModal);
        setTimeout(() => { const el = document.getElementById(defaultEmail ? 'bulk-email-subject' : 'bulk-email-to'); if (el) el.focus(); }, 100);

        const restoreBtn = (btn) => { btn.disabled = false; btn.innerHTML = '<i class="fa-regular fa-paper-plane"></i> Enviar'; };

        document.getElementById('form-bulk-budget-email').addEventListener('submit', async (e) => {
            e.preventDefault();

            const emailRegex = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
            const rawList = document.getElementById('bulk-email-to').value.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);
            const recipients = [...new Set(rawList.map(x => x.toLowerCase()))];
            const invalid = recipients.filter(x => !emailRegex.test(x));
            if (recipients.length === 0) { showToast("Escribe al menos un correo destinatario.", "warning"); return; }
            if (invalid.length > 0) { showToast(`Correo(s) no válido(s): ${invalid.join(', ')}`, "warning"); return; }
            if (recipients.length > 20) { showToast("Puedes enviar a un máximo de 20 destinatarios.", "warning"); return; }

            const subject = document.getElementById('bulk-email-subject').value.trim();
            const body = document.getElementById('bulk-email-body').value;
            if (!subject) { showToast("Escribe el asunto del correo.", "warning"); return; }
            if (!body.trim()) { showToast("Escribe el mensaje del correo.", "warning"); return; }

            const sendBtn = document.getElementById('btn-confirm-bulk-email');
            sendBtn.disabled = true;
            sendBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Enviando...';

            try {
                const dteCfg = (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.dte_config) || getSecureDteConfig();
                const baseUrl = sanitizeBackendUrl(dteCfg.backendUrl || getBackendUrl(db));
                if (!baseUrl) {
                    showToast("Error: URL del servidor backend no configurada.", "danger");
                    restoreBtn(sendBtn);
                    return;
                }

                const attachments = [];
                for (const b of budgets) {
                    const id = b['ID Presupuesto'];
                    const rendered = getBudgetFullHtml(id);
                    if (!rendered || !rendered.html) {
                        showToast(`No se pudo generar el PDF del presupuesto ${id}.`, "danger");
                        restoreBtn(sendBtn);
                        return;
                    }
                    attachments.push({ name: buildBudgetPdfName(db, b), html: rendered.html });
                }

                const wsConfig = getWorkshopConfig(db);
                const workshopName = (db.config_taller && (db.config_taller.nombre_comercial || db.config_taller.nombre || db.config_taller.alias)) ||
                                     wsConfig.nombre_comercial || wsConfig.nombre || wsConfig.alias || 'Taller';

                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 90000);
                let response;
                try {
                    response = await fetch(`${baseUrl}/api/dte/send-custom-email`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        signal: controller.signal,
                        body: JSON.stringify({
                            workshopId: (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.id) || 'desconocido',
                            workshopName,
                            workshopEmail: workshopEmailValid ? workshopEmail : '',
                            recipients,
                            subject,
                            body,
                            budgetIds: budgets.map(b => b['ID Presupuesto']),
                            attachments
                        })
                    });
                } finally {
                    clearTimeout(timeoutId);
                }

                const resData = await response.json().catch(() => ({}));
                if (response.ok && resData.success) {
                    closeModal();
                    showToast(`✅ Correo enviado a ${recipients.join(', ')} con ${attachments.length} presupuesto(s) adjunto(s)`, "success");
                    if (typeof onDone === 'function') onDone();
                } else {
                    showToast(`No se pudo enviar el correo: ${resData.message || ('Error del servidor (' + response.status + ')')}`, "danger");
                    restoreBtn(sendBtn);
                }
            } catch (err) {
                console.error(err);
                const isAbort = err.name === 'AbortError';
                showToast(isAbort ? "El servidor tardó demasiado en responder. Revisa si el correo llegó antes de reintentar." : ("Error al enviar el correo: " + err.message), "danger");
                restoreBtn(sendBtn);
            }
        });
    } catch (err) {
        console.error(err);
        showToast("Error al abrir el envío por correo: " + err.message, "danger");
    }
}

/**
 * Modal interactivo para enviar el Presupuesto / Cotización por correo al cliente.
 * Precarga el correo guardado en la ficha del cliente y permite editarlo.
 */
export function openSendBudgetEmailModal(budgetId) {
    try {
        const db = getDatabase();
        const budget = db.presupuestos.find(p => p['ID Presupuesto'] === budgetId);
        if (!budget) {
            showToast("Error: Presupuesto no encontrado.", "danger");
            return;
        }

        const client = db.clientes.find(c => c.Codigo_Cliente === (budget.Codigo_Cliente || budget.Cliente)) || {
            Nombre: budget.Nombre || 'Cliente',
            Correo: budget.Correo || budget.Email || ''
        };

        const vehicle = db.vehiculos.find(v => v.ID_Vehiculo === budget.ID_Vehiculo) || {
            Placas: budget.Placas || 'N/A',
            Marca: 'Vehículo',
            Modelo: ''
        };

        const defaultEmail = client.Correo || client.Email || client.correo || budget.Correo || budget.Email || '';
        const clientName = client.Nombre || budget.Nombre || 'Cliente';
        const vehiculoStr = `${vehicle.Marca || ''} ${vehicle.Modelo || ''} (${vehicle.Placas || 'N/A'})`.trim();
        
        const rendered = getBudgetFullHtml(budgetId);
        const grandTotalNum = rendered ? rendered.grandTotal : getBudgetGrandTotal(budget, db);
        const totalAmount = grandTotalNum > 0 ? grandTotalNum.toFixed(2) : (budget.Total ? parseFloat(budget.Total).toFixed(2) : '0.00');
        const modalId = `modal-send-budget-email-${Date.now()}`;

        const modalHtml = `
            <div class="modal-backdrop" id="${modalId}" style="position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.75); backdrop-filter:blur(5px); z-index:99999; display:flex; align-items:center; justify-content:center;">
                <div class="glass-card" style="width:90%; max-width:490px; padding:1.6rem; border-radius:14px; background:var(--bg-surface, #1e293b); border:1px solid rgba(255,255,255,0.15); box-shadow:0 20px 45px rgba(0,0,0,0.6); color:var(--text-primary, #f8fafc);">
                    
                    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-color, rgba(255,255,255,0.1)); padding-bottom:0.8rem; margin-bottom:1.1rem;">
                        <h3 style="margin:0; font-size:1.15rem; color:var(--text-primary); display:flex; align-items:center; gap:0.5rem; font-weight:700;">
                            <i class="fa-solid fa-paper-plane" style="color:#60a5fa;"></i> Enviar Presupuesto por Correo
                        </h3>
                        <button type="button" id="close-send-budget-modal" style="background:none; border:none; color:var(--text-muted); font-size:1.4rem; cursor:pointer; line-height:1;">&times;</button>
                    </div>

                    <div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:0.9rem 1.1rem; margin-bottom:1.25rem; font-size:0.85rem; line-height:1.5;">
                        <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;">
                            <span style="color:var(--text-muted);">Cliente:</span>
                            <strong style="color:var(--text-primary);">${escapeHtml(clientName)}</strong>
                        </div>
                        <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;">
                            <span style="color:var(--text-muted);">N° Presupuesto:</span>
                            <span style="font-weight:700; font-family:monospace; color:#60a5fa;">${escapeHtml(budgetId)}</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;">
                            <span style="color:var(--text-muted);">Vehículo / Placa:</span>
                            <span style="font-weight:600; color:var(--text-primary);">${escapeHtml(vehiculoStr)}</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; border-top:1px solid rgba(255,255,255,0.08); padding-top:0.4rem; margin-top:0.4rem;">
                            <span style="color:var(--text-muted);">Monto Total:</span>
                            <strong style="color:var(--success, #4ade80); font-size:1.05rem;">$${totalAmount}</strong>
                        </div>
                    </div>

                    <form id="form-send-budget-email">
                        <div class="form-group" style="margin-bottom:1.25rem;">
                            <label style="display:block; font-size:0.85rem; font-weight:600; margin-bottom:0.4rem; color:var(--text-primary);">
                                Correo Electrónico del Cliente:
                            </label>
                            <div style="position:relative;">
                                <i class="fa-solid fa-envelope" style="position:absolute; left:0.8rem; top:50%; transform:translateY(-50%); color:var(--text-muted); font-size:0.85rem;"></i>
                                <input type="email" id="budget-recipient-email" required value="${escapeHtml(defaultEmail)}" placeholder="ejemplo@cliente.com" autocomplete="off" style="width:100%; padding:0.6rem 0.75rem 0.6rem 2.3rem; background:var(--bg-input, rgba(0,0,0,0.3)); border:1px solid var(--border-color, rgba(255,255,255,0.15)); border-radius:6px; color:var(--text-primary); font-size:0.9rem; box-sizing:border-box;">
                            </div>
                            <small style="display:block; margin-top:0.35rem; color:var(--text-muted); font-size:0.75rem;">
                                Puedes escribir o corregir el correo si el cliente desea recibirlo en otra dirección.
                            </small>
                        </div>

                        <div style="display:flex; justify-content:flex-end; gap:0.75rem; border-top:1px solid var(--border-color, rgba(255,255,255,0.1)); padding-top:1.1rem;">
                            <button type="button" class="btn btn-secondary" id="btn-cancel-send-budget" style="padding:0.55rem 1.1rem; font-size:0.85rem;">Cancelar</button>
                            <button type="submit" class="btn btn-primary" id="btn-confirm-send-budget" style="padding:0.55rem 1.4rem; font-size:0.85rem; background:#3b82f6; border:none; color:#ffffff; font-weight:700; display:inline-flex; align-items:center; gap:0.4rem;">
                                <i class="fa-solid fa-paper-plane"></i> Enviar Presupuesto
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);

        const modalEl = document.getElementById(modalId);
        const closeModal = () => modalEl.remove();

        document.getElementById('close-send-budget-modal').addEventListener('click', closeModal);
        document.getElementById('btn-cancel-send-budget').addEventListener('click', closeModal);

        const emailInput = document.getElementById('budget-recipient-email');
        setTimeout(() => {
            emailInput.focus();
            if (emailInput.value) emailInput.select();
        }, 100);

        document.getElementById('form-send-budget-email').addEventListener('submit', async (e) => {
            e.preventDefault();
            const recipientEmail = emailInput.value.trim();
            if (!recipientEmail || !recipientEmail.includes('@')) {
                showToast("Por favor ingrese un correo electrónico válido.", "warning");
                return;
            }

            const sendBtn = document.getElementById('btn-confirm-send-budget');
            sendBtn.disabled = true;
            sendBtn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Enviando...`;

            try {
                const dteCfg = (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.dte_config) ||
                               getSecureDteConfig();
                const workshopUid = (db.saas_state && db.saas_state.workshopUid) || 'desconocido';
                const baseUrl = sanitizeBackendUrl(dteCfg.backendUrl || getBackendUrl(db));

                if (!baseUrl) {
                    showToast("Error: URL del servidor backend no configurada.", "danger");
                    sendBtn.disabled = false;
                    sendBtn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Enviar Presupuesto`;
                    return;
                }

                const wsConfig = getWorkshopConfig(db);
                const workshopName = (db.config_taller && (db.config_taller.nombre_comercial || db.config_taller.nombre || db.config_taller.alias)) ||
                                     wsConfig.nombre_comercial ||
                                     wsConfig.nombre ||
                                     wsConfig.alias ||
                                     wsConfig.nombreTaller ||
                                     (db.ajustes && (db.ajustes.Razon_Social || db.ajustes.Nombre_Taller || db.ajustes.Nombre_Comercial)) ||
                                     (db.saas_state && db.saas_state.workshopData && (db.saas_state.workshopData.Nombre_Comercial || db.saas_state.workshopData.Razon_Social || db.saas_state.workshopData.Nombre_Taller)) ||
                                     'MISTER CARS';
                const workshopPhone = wsConfig.telefono || (db.ajustes && db.ajustes.Telefono) || '';
                const workshopAddress = wsConfig.direccion || (db.ajustes && db.ajustes.Direccion) || '';

                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 45000);

                let response;
                try {
                    response = await fetch(`${baseUrl}/api/dte/send-budget-email`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        signal: controller.signal,
                        body: JSON.stringify({
                            workshopId: workshopUid,
                            workshopName: workshopName,
                            workshopPhone: workshopPhone,
                            workshopAddress: workshopAddress,
                            budgetId: budgetId,
                            recipientEmail: recipientEmail,
                            clienteNombre: clientName,
                            vehiculoInfo: vehiculoStr,
                            montoTotal: totalAmount,
                            subtotal: rendered ? rendered.subtotal : null,
                            iva: rendered ? rendered.iva : null,
                            pdfHtml: rendered ? rendered.html : null,
                            observaciones: budget.Observaciones || budget[' Observaciones'] || ''
                        })
                    });
                    clearTimeout(timeoutId);
                } catch (fetchErr) {
                    console.warn("Backend fetch failed, attempting direct Apps Script delivery:", fetchErr.message);
                }

                // Si el backend respondió correctamente
                if (response && response.ok) {
                    const resData = await response.json().catch(() => ({ success: true }));
                    closeModal();
                    if (resData.success) {
                        showToast(`✅ Presupuesto enviado exitosamente a ${recipientEmail}`, "success");
                        if (!client.Correo && !client.Email) {
                            client.Correo = recipientEmail;
                            saveDatabase(db);
                        }
                        return;
                    } else {
                        showToast(`Error al enviar correo: ${resData.message || 'Error del servidor'}`, "danger");
                        return;
                    }
                }

                // Fallback Directo de Emergencia vía Google Apps Script (Puerto 443 HTTPS desde el navegador)
                const appsScriptUrl = "https://script.google.com/macros/s/AKfycbxgj9nPnoG-N-CkxnNExYVz_x405uxBkoxTXY8hwsQVNz4sGsei9wcEGIpQkHVLcvwXXw/exec";
                const cleanPhone = (workshopPhone || '').replace(/[^0-9]/g, '');
                const waLink = cleanPhone ? `https://wa.me/${cleanPhone.startsWith('503') ? cleanPhone : '503' + cleanPhone}?text=${encodeURIComponent(`Hola, recibí el presupuesto ${budgetId} para mi vehículo. Me gustaría consultar detalles.`)}` : '';

                const directHtml = `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 12px; padding: 24px; border: 1px solid #334155;">
                        <h2 style="color: #60a5fa; margin-top: 0; text-transform: uppercase;">${escapeHtml(workshopName)}</h2>
                        <p style="font-size: 15px;">Estimado(a) <strong>${escapeHtml(clientName)}</strong>,</p>
                        <p style="color: #cbd5e1; font-size: 14px; line-height: 1.5;">
                            El taller <strong>${escapeHtml(workshopName)}</strong> le ha enviado la cotizaci&oacute;n de reparaci&oacute;n y mantenimiento para su veh&iacute;culo <strong>${escapeHtml(vehiculoStr)}</strong>.
                        </p>
                        <div style="background: rgba(255,255,255,0.05); padding: 16px; border-radius: 8px; margin: 20px 0; border: 1px solid #334155;">
                            <p style="margin: 4px 0;"><strong>N° Presupuesto:</strong> <span style="color:#60a5fa; font-family:monospace;">${escapeHtml(budgetId)}</span></p>
                            <p style="margin: 4px 0; color: #4ade80; font-size: 18px;"><strong>Monto Total:</strong> $${escapeHtml(totalAmount)}</p>
                        </div>
                        <div style="background: rgba(16, 185, 129, 0.08); border: 1px dashed rgba(16, 185, 129, 0.3); border-radius: 8px; padding: 12px; text-align: center; margin-bottom: 20px;">
                            <span style="color: #34d399; font-size: 13px;">[PDF Adjunto] El presupuesto detallado viene adjunto a este correo electr&oacute;nico.</span>
                        </div>
                        ${waLink ? `<p style="text-align:center;"><a href="${waLink}" style="background: #10b981; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block; font-weight: bold; font-size: 14px;">Aprobar o Consultar por WhatsApp &rarr;</a></p>` : ''}
                        <p style="font-size: 12px; color: #94a3b8; margin-top: 20px; text-align:center; border-top: 1px solid #334155; padding-top: 15px;">
                            <strong>${escapeHtml(workshopName)}</strong><br>
                            ${workshopAddress ? escapeHtml(workshopAddress) + '<br>' : ''}
                            ${workshopPhone ? 'Tel: ' + escapeHtml(workshopPhone) : ''}
                        </p>
                    </div>
                `;

                await fetch(appsScriptUrl, {
                    method: 'POST',
                    mode: 'no-cors',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({
                        action: 'sendBudgetEmail',
                        recipientEmail: recipientEmail,
                        senderName: `${workshopName} - Presupuestos`,
                        replyTo: 'ventas@forbiddensoluciones.com',
                        subject: `Presupuesto de Reparacion [${budgetId}] - ${workshopName}`,
                        htmlBody: directHtml,
                        pdfHtml: rendered ? rendered.html : null,
                        pdfName: `Presupuesto_${budgetId.replace(/[^0-9A-Za-z_-]/g, '_')}.pdf`
                    })
                });

                closeModal();
                showToast(`✅ Presupuesto enviado exitosamente a ${recipientEmail}`, "success");
                if (!client.Correo && !client.Email) {
                    client.Correo = recipientEmail;
                    saveDatabase(db);
                }
            } catch (err) {
                console.error(err);
                const isAbort = err.name === 'AbortError' || (err.message && err.message.includes('aborted'));
                const errMsg = isAbort ? "El servidor tardó en responder al despertar. Por favor intenta enviar de nuevo." : err.message;
                showToast("Error al enviar presupuesto por correo: " + errMsg, "danger");
                sendBtn.disabled = false;
                sendBtn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Enviar Presupuesto`;
            }
        });

    } catch (err) {
        console.error(err);
        showToast("Error al abrir modal de envío: " + err.message, "danger");
    }
}

function getCompactoOrdenHTML(ws, budget, client, vehicle, products, labor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount = 0, options = {}) {
    const opts = (typeof options === 'object' && options !== null) ? options : {};
    const taxRate = opts.taxRate !== undefined ? opts.taxRate : parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);
    const mostrarIva = opts.mostrarIva !== undefined ? opts.mostrarIva : (ws && ws.mostrar_iva_presupuesto !== 'no');
    const preciosConIva = opts.preciosConIva !== undefined ? opts.preciosConIva : (ws && ws.features && ws.features.precios_con_iva === true);
    const factorIva = opts.factorIva || ((mostrarIva && preciosConIva) ? (1 + taxRate) : 1);

    const db = typeof getDatabase === 'function' ? getDatabase() : { tecnicos: [], promociones: [] };
    const tech = (db.tecnicos || []).find(t => t.Tecnico_ID === budget.Tecnico_Asignado) || { Nombre_Completo: 'Sin Asignar' };
    const advisor = (db.tecnicos || []).find(t => t.Tecnico_ID === budget.Asesor_Asignado) || { Nombre_Completo: 'Sin Asignar' };

    const promo = (db.promociones || []).find(p => p.ID_Promocion === budget.ID_Promocion);

    let prodDiscountPercent = 0;
    let laborDiscountPercent = 0;
    let isProportional = true;

    if (promo) {
        if (promo.Tipo === 'desc_mano_obra') {
            laborDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        } else if (promo.Tipo === 'desc_productos') {
            prodDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        }
    }

    const rawTotal = (opts.rawSubtotal !== undefined && opts.rawSubtotal !== null) ? opts.rawSubtotal : (sumProd + sumLab);
    const originalDiscount = (typeof options === 'number') ? options : (opts.originalDiscount || 0);
    const activeDiscount = (mostrarIva && preciosConIva) ? discount : (originalDiscount > 0 ? originalDiscount : discount);

    if (isProportional) {
        const discountPercent = rawTotal > 0 ? (activeDiscount / rawTotal) : 0;
        prodDiscountPercent = discountPercent;
        laborDiscountPercent = discountPercent;
    }

    let totalNetLab = 0;
    const laborRows = labor.map(l => {
        const unitPrice = l.unitPrice !== undefined ? l.unitPrice : (parseFloat(l.PrecioUnitario || 0) / factorIva);
        const qty = parseInt(l.Cantidad || 1);
        let tot = 0;
        if (l.effectiveLineTotal !== undefined) {
            tot = l.effectiveLineTotal;
        } else {
            const rawUnitPrice = parseFloat(l.PrecioUnitario || 0);
            const itemDisc = parseFloat(l.Descuento || 0);
            const baseLineTotal = (rawUnitPrice * qty) - itemDisc;
            const linePromoDisc = baseLineTotal * laborDiscountPercent;
            const effectiveLineTotal = baseLineTotal - linePromoDisc;
            tot = effectiveLineTotal / factorIva;
        }
        totalNetLab += tot;

        return `
            <tr>
                <td>${l.Descripcion || l.description || ''}</td>
                <td style="text-align: center;">${qty}</td>
                <td style="text-align: right;">$ ${unitPrice.toFixed(2)}</td>
                <td style="text-align: right; font-weight: 600;">$ ${tot.toFixed(2)}</td>
            </tr>
        `;
    }).join('');

    let totalNetProd = 0;
    const productsRows = products.map(p => {
        const unitPrice = p.unitPrice !== undefined ? p.unitPrice : (parseFloat(p.PrecioUnitario || 0) / factorIva);
        const qty = parseInt(p.Cantidad || 1);
        let tot = 0;
        if (p.effectiveLineTotal !== undefined) {
            tot = p.effectiveLineTotal;
        } else {
            const rawUnitPrice = parseFloat(p.PrecioUnitario || 0);
            const itemDisc = parseFloat(p.Descuento || 0);
            const baseLineTotal = (rawUnitPrice * qty) - itemDisc;
            const linePromoDisc = baseLineTotal * prodDiscountPercent;
            const effectiveLineTotal = baseLineTotal - linePromoDisc;
            tot = effectiveLineTotal / factorIva;
        }
        totalNetProd += tot;

        return `
            <tr>
                <td>${p.Descripcion || p.description || ''}</td>
                <td style="text-align: center;">${qty}</td>
                <td style="text-align: right;">$ ${unitPrice.toFixed(2)}</td>
                <td style="text-align: right; font-weight: 600;">$ ${tot.toFixed(2)}</td>
            </tr>
        `;
    }).join('');

    const grossSubtotal = subtotal;
    const displayDiscount = discount;
    const netSubtotal = grossSubtotal - displayDiscount;

    let subtotalFinal = grossSubtotal;
    let ivaFinal = iva;
    let totalPagarFinal = grandTotal;

    if (!mostrarIva) {
        ivaFinal = 0;
    }

    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Orden de Trabajo / Cotización - ${budget['ID Presupuesto']}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        :root {
            --primary-color: #0f172a;
            --border-color: #cbd5e1;
            --text-color: #1e293b;
        }
        body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            padding: 0;
            color: var(--text-color);
            background-color: #fff;
            font-size: 11px;
            line-height: 1.35;
        }
        .no-print-toolbar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            background: #1e293b;
            color: #fff;
            padding: 10px 20px;
            font-family: sans-serif;
        }
        .no-print-toolbar h3 { margin: 0; font-size: 14px; }
        .no-print-toolbar .btn-action {
            background: #10b981;
            color: #fff;
            border: none;
            padding: 6px 12px;
            border-radius: 4px;
            cursor: pointer;
            font-weight: bold;
            display: inline-flex;
            align-items: center;
            gap: 5px;
        }
        .no-print-toolbar .btn-close {
            background: #64748b;
            color: #fff;
            border: none;
            padding: 6px 12px;
            border-radius: 4px;
            cursor: pointer;
            text-decoration: none;
        }
        
        .page-container {
            width: 800px;
            margin: 0 auto;
            padding: 25px;
            box-sizing: border-box;
        }
        
        /* Flex row for top info */
        .top-info-section {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 15px;
            margin-top: 10px;
            margin-bottom: 8px;
        }
        
        .top-col {
            flex: 1;
            font-size: 11px;
        }
        .top-col-left {
            max-width: 35%;
        }
        .top-col-center {
            max-width: 35%;
            text-align: center;
        }
        .top-col-right {
            max-width: 30%;
            text-align: right;
        }
        
        .title-block {
            margin-bottom: 12px;
        }
        .title-text {
            font-size: 16px;
            font-weight: 800;
            text-transform: uppercase;
            margin: 0;
            letter-spacing: -0.01em;
        }
        .subtitle-text {
            font-size: 12px;
            font-weight: 600;
            color: #475569;
            margin: 2px 0 0 0;
        }
        
        .divider-line {
            border-top: 1px solid #94a3b8;
            margin: 6px 0;
        }
        
        /* Items Table styling */
        .items-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
            font-size: 11px;
            line-height: 1.25;
        }
        .items-table th {
            border-bottom: 2.5px solid var(--primary-color);
            padding: 4px 8px;
            font-weight: 700;
            text-align: left;
            text-transform: uppercase;
            font-size: 10px;
        }
        .items-table td {
            padding: 3.5px 8px;
            border-bottom: 1px dashed #cbd5e1;
        }
        
        .category-header-row td {
            font-weight: 800;
            font-size: 11px;
            background-color: #f1f5f9;
            border-bottom: 1.5px solid var(--primary-color);
            padding: 4px 8px;
        }
        
        .category-total-row td {
            font-weight: 700;
            border-top: 1px solid var(--primary-color);
            border-bottom: 1.5px solid var(--primary-color);
            padding: 5px 8px;
            background-color: #f8fafc;
        }
        
        .totals-section {
            display: flex;
            justify-content: flex-end;
            margin-top: 15px;
        }
        .totals-table {
            width: 250px;
            border-collapse: collapse;
        }
        .totals-table td {
            padding: 4px 8px;
            font-size: 11px;
            border-bottom: 1px solid #e2e8f0;
        }
        .totals-table .total-label {
            font-weight: 600;
            text-align: left;
        }
        .totals-table .total-value {
            font-weight: 700;
            text-align: right;
        }
        .totals-table .grand-total-row td {
            font-size: 12px;
            font-weight: 800;
            border-top: 2px solid var(--primary-color);
            border-bottom: 2.5px solid var(--primary-color);
            background-color: #f8fafc;
        }
        
        /* Signature block */
        .signatures-container {
            display: flex;
            justify-content: space-between;
            margin-top: 50px;
            gap: 20px;
            page-break-inside: avoid;
        }
        .signature-box {
            flex: 1;
            text-align: center;
            border-top: 1px solid #475569;
            padding-top: 5px;
            font-size: 10px;
        }
        .signature-box .sig-title {
            font-weight: 700;
            color: #334155;
        }
        .signature-box .sig-name {
            margin-top: 2px;
            color: #64748b;
        }
        
        .footer-info {
            text-align: center;
            font-size: 9px;
            color: #64748b;
            margin-top: 40px;
            border-top: 1px solid #e2e8f0;
            padding-top: 10px;
        }
        
        @media print {
            .no-print-toolbar {
                display: none !important;
            }
            html, body {
                height: 100%;
                margin: 0;
                padding: 0;
            }
            body {
                background-color: #fff;
                padding: 1.2cm 1.4cm;
                box-sizing: border-box;
                display: flex;
                flex-direction: column;
                min-height: 100vh;
            }
            .page-container {
                padding: 0;
                width: 100%;
                flex: 1;
                display: flex;
                flex-direction: column;
                min-height: 0;
            }
            .signatures-container {
                margin-top: auto !important;
            }
            .footer-info {
                margin-top: 15px !important;
            }
            @page {
                size: portrait;
                margin: 0;
            }
        }
    </style>
</head>
<body>

    <div class="no-print-toolbar">
        <h3>Vista Previa - Formato Compacto</h3>
        <div style="display: flex; gap: 10px; align-items: center;">
            <button class="btn-action" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir o PDF</button>
            <button class="btn-close" onclick="window.close()">Cerrar</button>
        </div>
    </div>
    
    <div class="page-container">
        <!-- Title block -->
        <div class="title-block">
            <h1 class="title-text">Presupuesto / Orden de Trabajo</h1>
            <div class="subtitle-text"># ${budget['ID Presupuesto']} | ${budget.Fecha ? new Date(budget.Fecha).toLocaleDateString('es-SV', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'}</div>
        </div>
        
        <!-- Header Info Row -->
        <div class="top-info-section">
            <!-- Left: Client Info -->
            <div class="top-col top-col-left">
                <div style="font-weight: 700; font-size: 12px; margin-bottom: 4px;">${client.Nombre}</div>
                <div><strong>Documento:</strong> ${client['Num Doc'] || client.Num_Documento || client.NIT || client.DUI || 'N/A'}</div>
                <div><strong>Teléfono:</strong> ${client['Telefono 1 '] || client.Telefono || 'N/A'}</div>
                <div><strong>Dirección:</strong> ${client.Direccion || 'N/A'}</div>
                <div><strong>Número de Orden:</strong> ${budget.Orden_Compra || 'N/A'}</div>
            </div>
            
            <!-- Center: Workshop Info & Logo -->
            <div class="top-col top-col-center" style="display: flex; flex-direction: column; align-items: center; justify-content: flex-start; margin-top: -20px;">
                ${ws.logo ? `
                    <div style="display: flex; justify-content: center; align-items: center; margin-bottom: 6px; width: 100%; max-width: 240px;">
                        <img src="${ws.logo}" style="max-height: 85px; max-width: 100%; object-fit: contain; display: block;" />
                    </div>
                ` : `
                    <div style="font-weight: 700; color: var(--primary-color); font-size: 13px; margin-bottom: 4px; text-align: center;">${ws.nombre_comercial || ws.nombre || ws.alias || 'Centro de Servicio Automotriz'}</div>
                `}
                <div style="color: #475569; font-size: 10px; text-align: center; line-height: 1.4;">
                    ${ws.logo ? `<div style="font-weight: 700; color: var(--primary-color); font-size: 11px; margin-bottom: 2px;">${ws.nombre_comercial || ws.nombre || ws.alias || 'Centro de Servicio Automotriz'}</div>` : ''}
                    <div>${ws.direccion || ''}</div>
                    <div>Tel: ${ws.telefono || ''}</div>
                    ${ws.correo ? `<div>Email: ${ws.correo}</div>` : ''}
                </div>
            </div>
            
            <!-- Right: Vehicle Info -->
            <div class="top-col top-col-right">
                <div style="font-weight: 700; font-size: 12px; margin-bottom: 4px;">${vehicle.Marca || 'N/A'} ${vehicle.Modelo || ''} ${vehicle.Año ? '(' + vehicle.Año + ')' : ''}</div>
                <div><strong>Placas:</strong> ${vehicle.Placas || 'N/A'}</div>
                ${vehicle.Color ? `<div><strong>Color:</strong> ${vehicle.Color}</div>` : ''}
                ${vehicle.N_Equipo ? `<div><strong>N° Equipo:</strong> ${vehicle.N_Equipo}</div>` : ''}
                ${budget.Kilometraje ? `<div><strong>Kilometraje:</strong> ${budget.Kilometraje}</div>` : ''}
            </div>
        </div>
        
        <div class="divider-line"></div>
        
        <!-- Items Table -->
        <table class="items-table">
            <thead>
                <tr>
                    <th style="width: 55%;">Descripción</th>
                    <th style="text-align: center; width: 12%;">Cant.</th>
                    <th style="text-align: right; width: 15%;">Precio Unit.</th>
                    <th style="text-align: right; width: 18%;">Total</th>
                </tr>
            </thead>
            <tbody>
                <!-- Mano de obra / Servicios -->
                ${labor.length > 0 ? `
                    <tr class="category-header-row">
                        <td colspan="4">Mano de Obra y Servicios</td>
                    </tr>
                    ${laborRows}
                    <tr class="category-total-row">
                        <td colspan="3" style="text-align: right;">Total Mano de obra:</td>
                        <td style="text-align: right; font-weight: 700;">$ ${totalNetLab.toFixed(2)}</td>
                    </tr>
                ` : ''}
                
                <!-- Repuestos -->
                ${products.length > 0 ? `
                    <tr class="category-header-row">
                        <td colspan="4">Repuestos, Lubricantes y Refacciones</td>
                    </tr>
                    ${productsRows}
                    <tr class="category-total-row">
                        <td colspan="3" style="text-align: right;">Total Repuestos:</td>
                        <td style="text-align: right; font-weight: 700;">$ ${totalNetProd.toFixed(2)}</td>
                    </tr>
                ` : ''}

                <!-- Repuestos Traídos por el Cliente (Solicitud de Repuestos) -->
                ${(budget.Repuestos_Cliente && budget.Repuestos_Cliente.length > 0) ? `
                    <tr class="category-header-row">
                        <td colspan="4">Solicitud de Repuestos</td>
                    </tr>
                    ${budget.Repuestos_Cliente.map(rc => `
                        <tr>
                            <td>${rc.Descripcion}</td>
                            <td style="text-align: center;">${rc.Cantidad}</td>
                            <td style="text-align: right;">-</td>
                            <td style="text-align: right;">-</td>
                        </tr>
                    `).join('')}
                ` : ''}
            </tbody>
        </table>
        
        <!-- Totals & Notes Section -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-top: 15px; gap: 20px; page-break-inside: avoid;">
            <!-- Left: Notes -->
            <div style="flex: 1; font-size: 10px; color: #475569; border: 1px solid #cbd5e1; border-radius: 4px; padding: 10px; min-height: 60px;">
                <div style="font-weight: 700; color: var(--primary-color); margin-bottom: 4px;">Observaciones / Recomendaciones:</div>
                <div>${budget[' Observaciones'] || budget.Observaciones || 'Ninguna.'}</div>
                ${budget.Diagnostico ? `<div style="margin-top: 6px;"><strong>Diagnóstico:</strong> ${budget.Diagnostico}</div>` : ''}
            </div>
            
            <!-- Right: Totals table -->
            <div style="width: 280px;">
                <table class="totals-table">
                    ${mostrarIva ? `
                        <tr>
                            <td class="total-label">Subtotal</td>
                            <td class="total-value">$ ${grossSubtotal.toFixed(2)}</td>
                        </tr>
                        ${displayDiscount > 0 ? `
                        <tr>
                            <td class="total-label">(-) Descuento</td>
                            <td class="total-value" style="color: #b91c1c;">- $ ${displayDiscount.toFixed(2)}</td>
                        </tr>
                        <tr>
                            <td class="total-label">Subtotal Neto</td>
                            <td class="total-value" style="font-weight: 700;">$ ${netSubtotal.toFixed(2)}</td>
                        </tr>
                        ` : ''}
                        <tr>
                            <td class="total-label">(+) IVA (${(taxRate * 100).toFixed(0)}%)</td>
                            <td class="total-value">$ ${ivaFinal.toFixed(2)}</td>
                        </tr>
                    ` : `
                        <tr>
                            <td class="total-label">Subtotal</td>
                            <td class="total-value">$ ${grossSubtotal.toFixed(2)}</td>
                        </tr>
                        ${displayDiscount > 0 ? `
                        <tr>
                            <td class="total-label">(-) Descuento</td>
                            <td class="total-value" style="color: #b91c1c;">- $ ${displayDiscount.toFixed(2)}</td>
                        </tr>
                        <tr>
                            <td class="total-label">Subtotal Neto</td>
                            <td class="total-value" style="font-weight: 700;">$ ${netSubtotal.toFixed(2)}</td>
                        </tr>
                        ` : ''}
                    `}
                    ${percVal > 0 ? `
                        <tr>
                            <td class="total-label">IVA Percibido</td>
                            <td class="total-value">+ $ ${percVal.toFixed(2)}</td>
                        </tr>
                    ` : ''}
                    ${retVal > 0 ? `
                        <tr>
                            <td class="total-label">IVA Retenido</td>
                            <td class="total-value">- $ ${retVal.toFixed(2)}</td>
                        </tr>
                    ` : ''}
                    <tr class="grand-total-row">
                        <td class="total-label">Total a Pagar</td>
                        <td class="total-value">$ ${totalPagarFinal.toFixed(2)}</td>
                    </tr>
                </table>
            </div>
        </div>
        
        <!-- Signatures Block -->
        <div class="signatures-container">
            <div class="signature-box">
                <div class="sig-title">Firma Técnico</div>
                <div class="sig-name">${tech.Nombre_Completo}</div>
            </div>
            <div class="signature-box">
                <div class="sig-title">Firma Asesor</div>
                <div class="sig-name">${advisor.Nombre_Completo}</div>
            </div>
            <div class="signature-box">
                <div class="sig-title">Firma Cliente</div>
                <div class="sig-name">${client.Nombre}</div>
            </div>
        </div>
        
        <!-- Footer -->
        <div class="footer-info">
            ${ws.direccion || ''} ${ws.telefono ? '• Tel: ' + ws.telefono : ''} ${ws.correo ? '• Email: ' + ws.correo : ''}
        </div>
    </div>
    
</body>
</html>
    `;
}

// ----------------------------------------------------
// ACCOUNTS RECEIVABLE REPORTING PDF GENERATORS
// ----------------------------------------------------


