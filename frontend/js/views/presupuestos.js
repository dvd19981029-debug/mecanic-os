import {
    getDatabase,
    saveDatabase,
    getActiveUser,
    getWorkshopConfig,
    getBudgetGrandTotal,
    getSecureDteConfig
} from '../../app.js?v=91';
import {
    showToast,
    escapeHtml,
    sanitizeBackendUrl,
    getBackendUrl,
    makeSelectSearchable,
    matchesMultiFieldSearch,
    getNombreProducto
} from '../utils.js?v=92';
import { peekNextBudgetCorrelativo, assignBudgetCorrelativo } from '../correlativo.js?v=2';
import { stripProductApplication, numeroALetras, calculateBudgetTotals } from './presupuestos/totals.js?v=1';
import {
    getClasicoMecanicOSHTML,
    getModernoFacturaLlamaHTML,
    getEleganteEjecutivoHTML,
    getCompactoOrdenHTML
} from './presupuestos/print_templates.js?v=1';

export { calculateBudgetTotals } from './presupuestos/totals.js?v=1';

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

// ----------------------------------------------------
// ACCOUNTS RECEIVABLE REPORTING PDF GENERATORS
// ----------------------------------------------------


