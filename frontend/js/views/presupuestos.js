import {
    getDatabase,
    saveDatabase,
    getBudgetGrandTotal
} from '../../app.js?v=101';
import {
    showToast,
    escapeHtml
} from '../utils.js?v=95';
import { renderBudgetEditor } from './presupuestos/editor.js?v=13';
import { exportBudgetPDF, downloadBudgetPdf } from './presupuestos/pdf_export.js?v=12';
import { openBulkBudgetEmailModal, openSendBudgetEmailModal } from './presupuestos/email_modals.js?v=12';
import { publishPublicOrderSnapshot, fetchPublicOrderStatus } from './seguimiento_publico.js?v=10';

export { calculateBudgetTotals } from './presupuestos/totals.js?v=1';
export { renderBudgetEditor } from './presupuestos/editor.js?v=13';
export { getBudgetFullHtml, exportBudgetPDF, downloadBudgetPdf } from './presupuestos/pdf_export.js?v=12';
export { openBulkBudgetEmailModal, openSendBudgetEmailModal } from './presupuestos/email_modals.js?v=12';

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
                            <th>Aprob. Cliente</th>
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
            rowsContainer.innerHTML = '<tr><td colspan="11" style="text-align: center; color: var(--text-muted);">Sin resultados</td></tr>';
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
            
            const vehicle = db.vehiculos.find(v => v.Placas === p.Placas || v.ID_Vehiculo === p.ID_Vehiculo) || {};
            const numEquipo = vehicle.N_Equipo || 'N/A';
            const grandTotal = getBudgetGrandTotal(p, db);

            const initialClientApprovalHtml = p.AprobadoPorCliente
                ? `<button type="button" class="btn-client-approval-pill" data-id="${escapeHtml(p['ID Presupuesto'])}" style="border:none; cursor:pointer; display:inline-flex; align-items:center; gap:0.28rem; padding:0.22rem 0.6rem; border-radius:999px; font-size:0.72rem; font-weight:700; background:#e6f7ef; color:#0f7a53; white-space:nowrap;" title="Ver firma del cliente"><i class="fa-solid fa-circle-check"></i> Aprobado</button>`
                : (p.PublicToken
                    ? `<button type="button" class="btn-client-approval-pill" data-id="${escapeHtml(p['ID Presupuesto'])}" style="border:none; cursor:pointer; display:inline-flex; align-items:center; gap:0.28rem; padding:0.22rem 0.6rem; border-radius:999px; font-size:0.72rem; font-weight:700; background:#eef1f7; color:#6b778d; white-space:nowrap;" title="Ver estado del enlace enviado"><i class="fa-regular fa-clock"></i> Pendiente</button>`
                    : `<span style="color:var(--text-muted); font-size:0.8rem;">—</span>`);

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
                <td class="client-approval-cell" data-token="${escapeHtml(p.PublicToken || '')}" data-id="${escapeHtml(p['ID Presupuesto'])}">${safe(initialClientApprovalHtml)}</td>
                <td>
                    <div style="display: flex; align-items: center; gap: 0.35rem; flex-wrap: nowrap;">
                        <a href="#presupuestos?id=${escapeHtml(p['ID Presupuesto'])}" class="btn btn-secondary" style="padding: 0.26rem 0.6rem; font-size: 0.74rem; display: inline-flex; align-items: center; gap: 0.28rem; white-space: nowrap; text-decoration: none;">${safe(actionText)}</a>
                        <button type="button" class="btn btn-approve-budget-shortcut" data-id="${escapeHtml(p['ID Presupuesto'])}" style="padding: 0.26rem 0.6rem; font-size: 0.74rem; display: inline-flex; align-items: center; gap: 0.28rem; white-space: nowrap; background: #10b981; color: white; border: none; cursor: pointer;" title="Aprobar presupuesto"><i class="fa-regular fa-circle-check"></i> Aprobar</button>
                        <button type="button" class="btn btn-secondary btn-budget-more-actions" data-id="${escapeHtml(p['ID Presupuesto'])}" data-readonly="${isReadonly ? '1' : '0'}" aria-haspopup="menu" aria-expanded="false" style="padding: 0.26rem 0.55rem; font-size: 0.85rem; min-width: 32px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;" title="Más acciones (PDF, Correo, Link Cliente, Eliminar)"><i class="fa-solid fa-ellipsis"></i></button>
                    </div>
                </td>
            `;
            rowsContainer.appendChild(tr);
        });
        refreshSelectionUI();

        // Bind public client link & digital approval modal
        async function triggerClientLinkModal(id, triggerBtn) {
            const budgetObj = db.presupuestos.find(b => b['ID Presupuesto'] === id);
            if (!budgetObj) return;

            const prevHtml = triggerBtn ? triggerBtn.innerHTML : '';
            if (triggerBtn) {
                triggerBtn.disabled = true;
                triggerBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ...';
            }
            try {
                const hadToken = !!budgetObj.PublicToken;
                const res = await publishPublicOrderSnapshot(budgetObj, db);
                if (!hadToken) {
                    saveDatabase(db);
                    populateBudgetsList(searchInput.value || '');
                }
                openClientPortalModal(budgetObj, res);
            } catch (err) {
                console.error('Error publicando enlace de cliente:', err);
                showToast(err.message || 'No se pudo generar el enlace público.', 'error');
            } finally {
                if (triggerBtn && document.body.contains(triggerBtn)) {
                    triggerBtn.disabled = false;
                    triggerBtn.innerHTML = prevHtml;
                }
            }
        }

        // Floating claymorphism actions menu ("⋯") for each budget row
        let activeRowMenuClose = null;
        function openBudgetActionsMenu(triggerBtn, id, isReadonly) {
            if (activeRowMenuClose) {
                const prevClose = activeRowMenuClose;
                activeRowMenuClose = null;
                prevClose();
            }

            const menu = document.createElement('div');
            menu.className = 'clay-select-menu';
            menu.setAttribute('role', 'menu');
            menu.style.minWidth = '210px';

            const actions = [
                { icon: 'fa-brands fa-whatsapp', color: '#0f7a53', label: 'Link Cliente (WhatsApp)', onClick: () => triggerClientLinkModal(id, triggerBtn) },
                { icon: 'fa-regular fa-eye', color: '#1f2a3d', label: 'Ver PDF', onClick: () => exportBudgetPDF(id) },
                { icon: 'fa-solid fa-download', color: '#1f2a3d', label: 'Descargar PDF', onClick: () => downloadBudgetPdf(id) },
                { icon: 'fa-regular fa-paper-plane', color: '#2855d6', label: 'Enviar por correo', onClick: () => openSendBudgetEmailModal(id) },
                { divider: true },
                {
                    icon: 'fa-regular fa-trash-can',
                    color: '#dc2626',
                    label: 'Eliminar',
                    disabled: isReadonly,
                    title: isReadonly ? 'No se puede eliminar un presupuesto facturado o anulado' : 'Eliminar presupuesto',
                    onClick: () => {
                        if (confirm(`¿Estás seguro de que deseas eliminar permanentemente el presupuesto ${id}? Esta acción no se puede deshacer.`)) {
                            db.presupuestos = db.presupuestos.filter(b => b['ID Presupuesto'] !== id);
                            saveDatabase(db);
                            showToast('Presupuesto eliminado correctamente', 'success');
                            populateBudgetsList(searchInput.value || '');
                        }
                    }
                }
            ];

            const closeMenu = () => {
                if (menu.parentNode) menu.parentNode.removeChild(menu);
                triggerBtn.setAttribute('aria-expanded', 'false');
                document.removeEventListener('pointerdown', onOutside, true);
                document.removeEventListener('keydown', onEsc, true);
                window.removeEventListener('scroll', closeMenu, true);
                window.removeEventListener('resize', closeMenu);
                if (activeRowMenuClose === closeMenu) activeRowMenuClose = null;
            };

            const onOutside = (ev) => {
                if (!menu.contains(ev.target) && !triggerBtn.contains(ev.target)) closeMenu();
            };
            const onEsc = (ev) => {
                if (ev.key === 'Escape') {
                    closeMenu();
                    triggerBtn.focus();
                }
            };

            actions.forEach(act => {
                if (act.divider) {
                    const hr = document.createElement('div');
                    hr.style.cssText = 'height:1px; margin:3px 6px; background:rgba(154,165,188,0.28);';
                    menu.appendChild(hr);
                    return;
                }
                const itemBtn = document.createElement('button');
                itemBtn.type = 'button';
                itemBtn.className = 'clay-select-option';
                itemBtn.setAttribute('role', 'menuitem');
                itemBtn.disabled = !!act.disabled;
                if (act.title) itemBtn.title = act.title;
                itemBtn.style.justifyContent = 'flex-start';
                itemBtn.style.gap = '0.55rem';
                itemBtn.style.color = act.disabled ? '#9aa5bc' : act.color;
                itemBtn.innerHTML = `<i class="${act.icon}" style="width:16px; text-align:center;"></i><span>${act.label}</span>`;
                itemBtn.addEventListener('click', (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    closeMenu();
                    if (!act.disabled) act.onClick();
                });
                menu.appendChild(itemBtn);
            });

            document.body.appendChild(menu);
            triggerBtn.setAttribute('aria-expanded', 'true');

            // Viewport-aware placement aligned to right edge of trigger, flipping up if near bottom
            const rect = triggerBtn.getBoundingClientRect();
            const mRect = menu.getBoundingClientRect();
            const gap = 6;
            const margin = 12;
            const spaceBelow = window.innerHeight - rect.bottom - margin;
            const openUp = spaceBelow < mRect.height && rect.top > mRect.height;

            let left = rect.right - mRect.width;
            if (left < margin) left = margin;
            if (left + mRect.width > window.innerWidth - margin) {
                left = window.innerWidth - margin - mRect.width;
            }
            menu.style.left = `${left}px`;
            menu.style.top = openUp
                ? `${Math.max(margin, rect.top - gap - mRect.height)}px`
                : `${Math.min(window.innerHeight - margin - mRect.height, rect.bottom + gap)}px`;
            menu.classList.toggle('is-above', openUp);

            activeRowMenuClose = closeMenu;
            document.addEventListener('pointerdown', onOutside, true);
            document.addEventListener('keydown', onEsc, true);
            window.addEventListener('scroll', closeMenu, true);
            window.addEventListener('resize', closeMenu);
        }

        rowsContainer.querySelectorAll('.btn-budget-more-actions').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const id = btn.getAttribute('data-id');
                const isReadonly = btn.getAttribute('data-readonly') === '1';
                if (btn.getAttribute('aria-expanded') === 'true' && activeRowMenuClose) {
                    activeRowMenuClose();
                    return;
                }
                openBudgetActionsMenu(btn, id, isReadonly);
            });
        });

        rowsContainer.querySelectorAll('.btn-client-approval-pill').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                triggerClientLinkModal(btn.getAttribute('data-id'), btn);
            });
        });

        // Live-hydrate client approval column for rows that have a PublicToken
        const tokenCells = Array.from(rowsContainer.querySelectorAll('.client-approval-cell[data-token]'))
            .filter(cell => cell.getAttribute('data-token'));
        tokenCells.forEach(async (cell) => {
            const token = cell.getAttribute('data-token');
            const budgetId = cell.getAttribute('data-id');
            const live = await fetchPublicOrderStatus(token);
            if (!live || !document.body.contains(cell)) return;
            const bRef = db.presupuestos.find(b => b['ID Presupuesto'] === budgetId);
            if (bRef && live.clientSignature && live.clientDecision && live.clientDecision !== 'pending' && live.clientDecision !== 'declined') {
                bRef.ClienteFirmaImg = live.clientSignature;
                bRef.ClienteFirmaNombre = live.clientSignatureName || bRef.ClienteFirmaNombre || '';
                bRef.ClienteFirmaFecha = live.clientDecidedAt || bRef.ClienteFirmaFecha || '';
            }
            const dec = live.clientDecision || 'pending';
            let pillHtml = '';
            if (dec === 'approved') {
                pillHtml = `<button type="button" class="btn-client-approval-pill" data-id="${escapeHtml(budgetId)}" style="border:none; cursor:pointer; display:inline-flex; align-items:center; gap:0.28rem; padding:0.22rem 0.6rem; border-radius:999px; font-size:0.72rem; font-weight:700; background:#e6f7ef; color:#0f7a53; white-space:nowrap;" title="Firmado por ${escapeHtml(live.clientSignatureName || 'cliente')} — clic para ver firma"><i class="fa-solid fa-circle-check"></i> Aprobado</button>`;
            } else if (dec === 'partial') {
                pillHtml = `<button type="button" class="btn-client-approval-pill" data-id="${escapeHtml(budgetId)}" style="border:none; cursor:pointer; display:inline-flex; align-items:center; gap:0.28rem; padding:0.22rem 0.6rem; border-radius:999px; font-size:0.72rem; font-weight:700; background:#fef3c7; color:#b45309; white-space:nowrap;" title="Aprobación parcial por ${escapeHtml(live.clientSignatureName || 'cliente')} — clic para ver detalle"><i class="fa-solid fa-circle-check"></i> Parcial</button>`;
            } else if (dec === 'declined') {
                pillHtml = `<button type="button" class="btn-client-approval-pill" data-id="${escapeHtml(budgetId)}" style="border:none; cursor:pointer; display:inline-flex; align-items:center; gap:0.28rem; padding:0.22rem 0.6rem; border-radius:999px; font-size:0.72rem; font-weight:700; background:#fee2e2; color:#b91c1c; white-space:nowrap;" title="Pospuesto por el cliente — clic para ver detalle"><i class="fa-solid fa-circle-xmark"></i> Pospuesto</button>`;
            } else {
                return;
            }
            cell.innerHTML = pillHtml;
            const newBtn = cell.querySelector('.btn-client-approval-pill');
            if (newBtn) {
                newBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    triggerClientLinkModal(budgetId, newBtn);
                });
            }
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

    function openClientPortalModal(budgetObj, { url, whatsappUrl, payload }) {
        const existingModal = document.getElementById('client-portal-link-modal');
        if (existingModal) existingModal.remove();

        const decision = payload?.clientDecision || 'pending';
        const isSigned = decision !== 'pending';
        if (isSigned && decision !== 'declined' && payload?.clientSignature) {
            budgetObj.ClienteFirmaImg = payload.clientSignature;
            budgetObj.ClienteFirmaNombre = payload.clientSignatureName || budgetObj.ClienteFirmaNombre || '';
            budgetObj.ClienteFirmaFecha = payload.clientDecidedAt || budgetObj.ClienteFirmaFecha || '';
        }
        const decisionLabel = decision === 'approved'
            ? 'Aprobado y firmado por el cliente'
            : (decision === 'partial' ? 'Aprobado parcialmente por el cliente' : (decision === 'declined' ? 'Pospuesto por el cliente' : 'Pendiente de respuesta del cliente'));

        const declinedKeys = Array.isArray(payload?.declinedItemKeys) ? payload.declinedItemKeys : [];
        const approvedKeys = Array.isArray(payload?.approvedItemKeys) ? payload.approvedItemKeys : [];
        const declinedCount = declinedKeys.length;
        const approvedCount = approvedKeys.length;
        const declinedSet = new Set(declinedKeys);
        const declinedItemNames = (Array.isArray(payload?.items) ? payload.items : [])
            .filter(it => declinedSet.has(it.key))
            .map(it => it.descripcion);
        const declinedListHtml = declinedItemNames.length > 0
            ? `<div style="margin-top:0.45rem; padding:0.5rem 0.65rem; border-radius:10px; background:rgba(255,255,255,0.65); font-size:0.8rem; color:#92400e;"><strong>Ítems pospuestos por el cliente:</strong><ul style="margin:0.25rem 0 0 1.1rem; padding:0;">${declinedItemNames.map(n => `<li>${escapeHtml(n)}</li>`).join('')}</ul></div>`
            : '';

        const statusBlock = isSigned
            ? `
                <div style="padding:0.9rem 1rem; border-radius:16px; margin-bottom:1rem; background:${decision === 'declined' ? '#fee2e2' : '#e6f7ef'}; color:${decision === 'declined' ? '#b91c1c' : '#0f7a53'};">
                    <strong style="display:block; margin-bottom:0.35rem;"><i class="fa-solid ${decision === 'declined' ? 'fa-clock' : 'fa-circle-check'}"></i> ${escapeHtml(decisionLabel)}</strong>
                    ${payload.clientSignatureName ? `<div style="font-size:0.84rem;">Firmado por: <strong>${escapeHtml(payload.clientSignatureName)}</strong></div>` : ''}
                    ${payload.clientDecidedAt ? `<div style="font-size:0.78rem; opacity:0.85;">Fecha: ${new Date(payload.clientDecidedAt).toLocaleString('es-SV')}</div>` : ''}
                    ${decision !== 'declined' ? `<div style="font-size:0.84rem; margin-top:0.25rem;">Ítems aprobados: <strong>${approvedCount}</strong>${declinedCount > 0 ? ` · Pospuestos: <strong>${declinedCount}</strong>` : ''} · Total aprobado: <strong>$${Number(payload.approvedTotal || 0).toFixed(2)}</strong></div>` : ''}
                    ${declinedListHtml}
                    ${payload.clientComments ? `<div style="font-size:0.84rem; margin-top:0.25rem;">Nota del cliente: "${escapeHtml(payload.clientComments)}"</div>` : ''}
                    ${payload.clientSignature ? `<img src="${payload.clientSignature}" alt="Firma del cliente" style="margin-top:0.6rem; max-height:90px; background:#fff; border-radius:10px; padding:0.35rem; border:1px solid rgba(0,0,0,0.08);">` : ''}
                    ${decision !== 'declined' && parseInt(budgetObj.Estado || 1, 10) === 1
                        ? `<div style="margin-top:0.75rem;"><button type="button" id="btn-apply-client-approval" class="btn btn-primary" style="background:#10b981; border:none;"><i class="fa-solid fa-check-double"></i> Aplicar aprobación y pasar a En Reparación</button></div>`
                        : ''
                    }
                </div>
            `
            : `<div style="padding:0.75rem 0.95rem; border-radius:14px; margin-bottom:1rem; background:#eef1f7; color:#4b5563; font-size:0.85rem;"><i class="fa-solid fa-hourglass-half" style="color:#2855d6;"></i> <strong>Pendiente de respuesta:</strong> envía este enlace al cliente para que vea su diagnóstico, apruebe ítems con firma digital y siga su vehículo en vivo.</div>`;

        const modal = document.createElement('div');
        modal.id = 'client-portal-link-modal';
        modal.className = 'modal active';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal-content glass-card" style="max-width:560px; width:94%;">
                <div class="modal-header">
                    <h2 style="margin:0; font-size:1.15rem;"><i class="fa-solid fa-link" style="color:#2855d6;"></i> Enlace Público para el Cliente</h2>
                    <button type="button" class="close-modal-btn" id="close-client-portal-modal">&times;</button>
                </div>
                <div style="margin-top:0.75rem;">
                    ${statusBlock}
                    <label style="display:block; font-size:0.75rem; font-weight:700; color:var(--text-secondary); margin-bottom:0.35rem; text-transform:uppercase;">Enlace único de seguimiento y firma</label>
                    <div style="display:flex; gap:0.5rem; margin-bottom:0.65rem;">
                        <input type="text" id="client-portal-url-input" readonly value="${escapeHtml(url)}" style="flex:1; font-size:0.82rem; font-family:monospace;">
                        <button type="button" id="btn-copy-client-portal-url" class="btn btn-secondary" style="white-space:nowrap;"><i class="fa-regular fa-copy"></i> Copiar</button>
                    </div>
                    <p style="margin:0 0 1rem; font-size:0.78rem; color:var(--text-secondary);">
                        <i class="fa-solid fa-shield-halved" style="color:#2855d6;"></i>
                        Vigencia: <strong>7 días</strong> · ${payload?.requirePin
                            ? `Protegido con los últimos 4 dígitos del teléfono (<strong>••••${escapeHtml(payload.pinLast4 || '')}</strong>).`
                            : 'Sin PIN de teléfono (el cliente no tiene teléfono registrado).'
                        }
                    </p>
                    <div style="display:flex; gap:0.6rem; flex-wrap:wrap; justify-content:flex-end;">
                        <a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="btn btn-secondary"><i class="fa-regular fa-eye"></i> Vista previa</a>
                        <a href="${escapeHtml(whatsappUrl)}" target="_blank" rel="noopener" class="btn btn-primary" style="background:#16a34a; border:none;"><i class="fa-brands fa-whatsapp"></i> Enviar por WhatsApp</a>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const closeModal = () => modal.remove();
        modal.querySelector('#close-client-portal-modal').addEventListener('click', closeModal);
        modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });

        modal.querySelector('#btn-copy-client-portal-url').addEventListener('click', async () => {
            const inp = modal.querySelector('#client-portal-url-input');
            try {
                await navigator.clipboard.writeText(url);
                showToast('Enlace copiado al portapapeles', 'success');
            } catch (_) {
                inp.select();
                document.execCommand('copy');
                showToast('Enlace copiado', 'success');
            }
        });

        const applyBtn = modal.querySelector('#btn-apply-client-approval');
        if (applyBtn) {
            applyBtn.addEventListener('click', () => {
                budgetObj.Estado = 2;
                budgetObj.AprobadoPorCliente = true;
                budgetObj.ClienteFirmaNombre = payload.clientSignatureName || '';
                budgetObj.ClienteFirmaFecha = payload.clientDecidedAt || new Date().toISOString();
                if (payload.clientSignature) {
                    budgetObj.ClienteFirmaImg = payload.clientSignature;
                }
                saveDatabase(db);
                showToast(`Presupuesto ${budgetObj['ID Presupuesto']} aprobado y enviado a taller.`, 'success');
                closeModal();
                populateBudgetsList(searchInput.value || '');
            });
        }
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
