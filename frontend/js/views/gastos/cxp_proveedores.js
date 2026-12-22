import {
    saveDatabase
} from '../../../app.js?v=100';
import {
    showToast,
    escapeHtml
} from '../../utils.js?v=72';
import {
    showPurchaseDetailModal,
    showEditPurchaseModal,
    annulPurchase
} from './compras.js?v=11';

export function renderCxpTab(parent, ctx) {
    const { db, refresh } = ctx;
    let activeAbonoPurchaseId = null;
    // Sanitize purchase balances to exact 2 decimals to fix float rounding discrepancies
    (db.compras || []).forEach(c => {
        if (c.Saldo_Pendiente !== undefined) {
            c.Saldo_Pendiente = parseFloat(parseFloat(c.Saldo_Pendiente || 0).toFixed(2));
            if (c.Saldo_Pendiente <= 0 && c.Estado_Pago === 'PENDIENTE') {
                c.Estado_Pago = 'PAGADO';
                c.Saldo_Pendiente = 0;
            }
        }
        if (c.Monto_Total !== undefined) {
            c.Monto_Total = parseFloat(parseFloat(c.Monto_Total || 0).toFixed(2));
        }
    });

    const pendingPurchases = db.compras.filter(c => c.Estado_Pago === 'PENDIENTE');
    const totalDebt = pendingPurchases.reduce((sum, c) => sum + parseFloat(c.Saldo_Pendiente || 0), 0);
    const countUnpaid = pendingPurchases.length;

    parent.innerHTML = html`
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1.25rem; margin-bottom:1.5rem;">
            <div class="glass-card" style="display:flex; align-items:center; gap:1rem; padding:1.25rem;">
                <div style="width:50px; height:50px; border-radius:50%; background:rgba(239,68,68,0.15); display:flex; justify-content:center; align-items:center; color:#ef4444; font-size:1.5rem;">
                    <i class="fa-solid fa-file-invoice-dollar"></i>
                </div>
                <div>
                    <span style="font-size:0.75rem; color:var(--text-secondary); text-transform:uppercase; font-weight:700;">Total Deuda a Proveedores</span>
                    <h2 style="font-size:1.6rem; font-weight:800; color:var(--text-primary); margin-top:0.2rem;" id="cxp-stat-debt">$ ${totalDebt.toFixed(2)}</h2>
                </div>
            </div>
            <div class="glass-card" style="display:flex; align-items:center; gap:1rem; padding:1.25rem;">
                <div style="width:50px; height:50px; border-radius:50%; background:rgba(245,158,11,0.15); display:flex; justify-content:center; align-items:center; color:#f59e0b; font-size:1.5rem;">
                    <i class="fa-solid fa-clock"></i>
                </div>
                <div>
                    <span style="font-size:0.75rem; color:var(--text-secondary); text-transform:uppercase; font-weight:700;">Facturas Pendientes</span>
                    <h2 style="font-size:1.6rem; font-weight:800; color:var(--text-primary); margin-top:0.2rem;" id="cxp-stat-count">${countUnpaid} Facturas</h2>
                </div>
            </div>
        </div>

        <div class="glass-card">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem; margin-bottom:1rem;">
                <h3 style="margin:0;">Compras</h3>
            </div>

            <!-- Control Bar de Filtros -->
            <div style="display:flex; flex-wrap:wrap; gap:0.75rem; margin-bottom:1.25rem; align-items:flex-end; background:rgba(255,255,255,0.02); padding:0.85rem 1rem; border-radius:8px; border:1px solid var(--border-color);">
                <div style="flex:1; min-width:200px;">
                    <label style="display:block; font-size:0.75rem; color:var(--text-secondary); margin-bottom:0.25rem; font-weight:600;">Buscar N° Factura / Control / Repuesto</label>
                    <div style="position:relative;">
                        <i class="fa-solid fa-magnifying-glass" style="position:absolute; left:0.6rem; top:50%; transform:translateY(-50%); color:var(--text-muted); font-size:0.8rem;"></i>
                        <input type="text" id="cxp-search-input" placeholder="Ej: 031-111467, Filtro, etc." style="width:100%; padding:0.45rem 0.6rem 0.45rem 2rem; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem;">
                    </div>
                </div>

                <div style="min-width:220px;">
                    <label style="display:block; font-size:0.75rem; color:var(--text-secondary); margin-bottom:0.25rem; font-weight:600;">Filtrar por Proveedor</label>
                    <select id="cxp-filter-prov" style="width:100%; height:34px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem;">
                        <option value="">-- Todos los Proveedores --</option>
                        ${safe(db.proveedores.map(p => `<option value="${p.ID_Proveedor}">${escapeHtml(p.Nombre)}</option>`).join(''))}
                    </select>
                </div>

                <div style="min-width:160px;">
                    <label style="display:block; font-size:0.75rem; color:var(--text-secondary); margin-bottom:0.25rem; font-weight:600;">Estado de Deuda</label>
                    <select id="cxp-filter-status" style="width:100%; height:34px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem;">
                        <option value="PENDIENTE" selected>🔴 Solo Pendientes (Deuda)</option>
                        <option value="TODOS">📋 Ver Todos</option>
                        <option value="PAGADO">🟢 Solo Pagadas (Histórico)</option>
                        <option value="VENCIDO">⚠️ Solo Vencidas</option>
                        <option value="ANULADA">🚫 Solo Anuladas</option>
                    </select>
                </div>

                <div style="min-width:140px;">
                    <label style="display:block; font-size:0.75rem; color:var(--text-secondary); margin-bottom:0.25rem; font-weight:600;">Fecha Compra</label>
                    <input type="date" id="cxp-filter-date" style="width:100%; height:34px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; padding:0.2rem 0.5rem;">
                </div>
            </div>

            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Fecha Compra / Vence</th>
                            <th>Proveedor</th>
                            <th>N° Factura</th>
                            <th>Monto Total</th>
                            <th>Saldo Pendiente</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody id="cxp-table-body">
                        <!-- Dynamic Rows -->
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Abono Modal -->
        <div class="modal" id="cxp-abono-modal" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6); z-index:9999; justify-content:center; align-items:center;">
            <div class="modal-content glass-card" style="max-width:400px; padding:1.5rem; width:90%;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem; margin-bottom:1rem;">
                    <h3 style="margin:0;"><i class="fa-solid fa-hand-holding-dollar" style="color:var(--primary);"></i> Registrar Abono a Cuenta</h3>
                    <button id="btn-close-abono-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                </div>
                <form id="cxp-abono-form" style="display:flex; flex-direction:column; gap:1rem;">
                    <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:6px; font-size:0.8rem; line-height:1.4;">
                        <div>Proveedor: <strong id="abono-modal-prov">-</strong></div>
                        <div>Factura N°: <strong id="abono-modal-fact">-</strong></div>
                        <div>Deuda Pendiente: <strong id="abono-modal-deuda" style="color:#ef4444;">$ 0.00</strong></div>
                    </div>
                    <div class="form-group">
                        <label>Fecha de Pago</label>
                        <input type="date" id="abono-date" required value="${new Date().toISOString().split('T')[0]}" style="padding:0.5rem;">
                    </div>
                    <div class="form-group">
                        <label>Monto del Abono ($)</label>
                        <input type="number" id="abono-amount" required step="0.01" min="0.01" style="padding:0.5rem;" placeholder="0.00">
                    </div>
                    <div class="form-group">
                        <label>Forma de Pago</label>
                        <select id="abono-method" style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:34px; padding:0.25rem 0.5rem; width:100%;">
                            <option value="EFECTIVO">Efectivo (Caja Chica)</option>
                            <option value="TRANSFERENCIA">Transferencia Bancaria</option>
                            <option value="TARJETA">Tarjeta Débito/Crédito</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Notas / Comprobante</label>
                        <input type="text" id="abono-notes" placeholder="Ej: Transf. Agrícola #8822" style="padding:0.5rem;">
                    </div>
                    <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-top:0.5rem;">
                        <button type="button" class="btn btn-secondary" id="btn-cancel-abono">Cancelar</button>
                        <button type="submit" class="btn btn-primary">Aplicar Pago</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    // Render filtered table rows
    function renderCxpFilteredRows() {
        const tableBody = document.getElementById('cxp-table-body');
        if (!tableBody) return;

        const searchText = (document.getElementById('cxp-search-input')?.value || '').trim().toLowerCase();
        const filterProv = document.getElementById('cxp-filter-prov')?.value || '';
        const filterStatus = document.getElementById('cxp-filter-status')?.value || 'PENDIENTE';
        const filterDate = document.getElementById('cxp-filter-date')?.value || '';

        const todayObj = new Date();
        const todayTime = new Date(todayObj.getFullYear(), todayObj.getMonth(), todayObj.getDate()).getTime();

        const filtered = (db.compras || []).filter(c => {
            // Status filter
            if (filterStatus === 'PENDIENTE' && c.Estado_Pago !== 'PENDIENTE') return false;
            if (filterStatus === 'PAGADO' && c.Estado_Pago !== 'PAGADO') return false;
            if (filterStatus === 'ANULADA' && c.Estado_Pago !== 'ANULADA') return false;
            if (filterStatus === 'VENCIDO') {
                if (c.Estado_Pago !== 'PENDIENTE' || !c.Fecha_Vencimiento) return false;
                const dueTime = new Date(c.Fecha_Vencimiento + 'T00:00:00').getTime();
                if (dueTime >= todayTime) return false;
            }

            // Supplier filter
            if (filterProv && c.ID_Proveedor !== filterProv) return false;

            // Date filter
            if (filterDate && c.Fecha_Compra !== filterDate) return false;

            // Search text
            if (searchText) {
                const prov = db.proveedores.find(p => p.ID_Proveedor === c.ID_Proveedor) || { Nombre: '' };
                const provName = (prov.Nombre || '').toLowerCase();
                const numFact = (c.Num_Factura || '').toLowerCase();
                const numCtrl = (c.Num_Control || '').toLowerCase();
                const itemsText = (c.Items || []).map(item => {
                    const prod = db.productos.find(p => p['ID_ Producto'] === item.ID_Producto);
                    return prod ? prod.Descripcion : item.ID_Producto;
                }).join(' ').toLowerCase();

                const matches = provName.includes(searchText) ||
                                numFact.includes(searchText) ||
                                numCtrl.includes(searchText) ||
                                itemsText.includes(searchText);

                if (!matches) return false;
            }

            return true;
        });

        if (filtered.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:2.5rem;">No se encontraron facturas o compras que coincidan con los filtros aplicados.</td></tr>';
            return;
        }

        tableBody.innerHTML = safe(filtered.map(c => {
            const prov = db.proveedores.find(p => p.ID_Proveedor === c.ID_Proveedor) || { Nombre: 'Proveedor S.A.' };
            let dateStr = 'N/A';
            let venceStr = '';
            try {
                dateStr = new Date(c.Fecha_Compra + 'T00:00:00').toLocaleDateString('es-SV');
                if (c.Fecha_Vencimiento && c.Estado_Pago !== 'ANULADA') {
                    const dueTime = new Date(c.Fecha_Vencimiento + 'T00:00:00').getTime();
                    const formattedVence = new Date(c.Fecha_Vencimiento + 'T00:00:00').toLocaleDateString('es-SV');
                    
                    if (dueTime < todayTime) {
                        const diffDays = Math.ceil((todayTime - dueTime) / (1000 * 60 * 60 * 24));
                        venceStr = `<span style="font-size:0.75rem; color:#ef4444; font-weight:600;"><br>Vence: ${formattedVence} (Vencido hace ${diffDays}d)</span>`;
                    } else {
                        const diffDays = Math.ceil((dueTime - todayTime) / (1000 * 60 * 60 * 24));
                        if (diffDays === 0) {
                            venceStr = `<span style="font-size:0.75rem; color:#f59e0b; font-weight:600;"><br>Vence: ${formattedVence} (Vence hoy)</span>`;
                        } else {
                            venceStr = `<span style="font-size:0.75rem; color:#10b981; font-weight:600;"><br>Vence: ${formattedVence} (Quedan ${diffDays}d)</span>`;
                        }
                    }
                } else if (c.Estado_Pago === 'ANULADA') {
                    venceStr = `<span style="font-size:0.75rem; color:#f87171;"><br>Anulada</span>`;
                } else {
                    venceStr = `<span style="font-size:0.75rem; color:var(--text-secondary);"><br>Vence: N/A</span>`;
                }
            } catch(e) {}
            const itemsDetail = (c.Items || []).map(item => {
                const prod = db.productos.find(p => p['ID_ Producto'] === item.ID_Producto);
                const prodDesc = prod ? prod.Descripcion : item.ID_Producto;
                return `• ${escapeHtml(prodDesc)} (${item.Cantidad})`;
            }).join('<br>');
            const isPaid = c.Estado_Pago === 'PAGADO';
            const isAnnulled = c.Estado_Pago === 'ANULADA';

            let badgeClass = 'badge-warning';
            let balanceColor = '#ef4444';
            if (isPaid) {
                badgeClass = 'badge-success';
                balanceColor = 'var(--success)';
            }
            if (isAnnulled) {
                badgeClass = 'badge-danger';
                balanceColor = 'var(--text-muted)';
            }

            const hasAbonos = (db.abonos_proveedores || []).some(a => a.ID_Compra === c.ID_Compra);
            const canEdit = c.Estado_Pago === 'PENDIENTE' && !hasAbonos;

            return `
                <tr style="${isAnnulled ? 'opacity:0.6;' : ''}">
                    <td>${dateStr}${venceStr}</td>
                    <td><strong>${escapeHtml(prov.Nombre)}</strong></td>
                    <td>
                        <strong>${escapeHtml(c.Num_Factura)}</strong>
                        ${c.Num_Control ? `<div style="font-size:0.75rem; color:var(--cyan); margin-top:2px;" title="Número de Control">Ctrl: ${escapeHtml(c.Num_Control)}</div>` : ''}
                        ${itemsDetail ? `<div style="font-size:0.75rem; color:var(--text-secondary); margin-top:0.4rem; border-top:1px dashed var(--border-color); padding-top:0.3rem; line-height:1.4; font-weight:normal; max-width:280px; word-break:break-word;">${itemsDetail}</div>` : ''}
                    </td>
                    <td style="font-weight:600;">$ ${parseFloat(c.Monto_Total || 0).toFixed(2)}</td>
                    <td style="font-weight:700; color:${balanceColor};">$ ${parseFloat(c.Saldo_Pendiente || 0).toFixed(2)}</td>
                    <td><span class="badge-tag ${badgeClass}">${escapeHtml(c.Estado_Pago || 'PENDIENTE')}</span></td>
                    <td>
                        <div style="display:flex; gap:0.4rem; justify-content:center; align-items:center; flex-wrap:wrap;">
                            <button class="btn btn-secondary btn-view-purchase-detail" data-id="${c.ID_Compra}" style="padding:0.35rem 0.65rem; font-size:0.75rem; background:rgba(255,255,255,0.06); border:1px solid var(--border-color); color:var(--text-primary); border-radius:6px; cursor:pointer;" title="Ver desglose completo de repuestos, precios y abonos"><i class="fa-solid fa-eye" style="color:var(--cyan);"></i> Ver Detalle</button>

                            ${canEdit ? `<button class="btn btn-secondary btn-edit-purchase" data-id="${c.ID_Compra}" style="padding:0.35rem 0.65rem; font-size:0.75rem; background:rgba(67,97,238,0.15); border:1px solid rgba(67,97,238,0.4); color:#93c5fd; border-radius:6px; cursor:pointer;" title="Editar productos, cantidades o precios de esta compra"><i class="fa-solid fa-pen-to-square" style="color:#60a5fa;"></i> Editar</button>` : ''}

                            ${!isPaid && !isAnnulled ? `<button class="btn btn-primary btn-abono-cxp" data-id="${c.ID_Compra}" style="padding:0.35rem 0.65rem; font-size:0.75rem;"><i class="fa-solid fa-hand-holding-dollar"></i> Registrar Abono</button>` : ''}

                            ${!isAnnulled ? `<button class="btn btn-secondary btn-annul-purchase" data-id="${c.ID_Compra}" style="padding:0.35rem 0.65rem; font-size:0.75rem; background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.4); color:#fca5a5; border-radius:6px; cursor:pointer;" title="Anular esta compra y revertir stock en Kárdex"><i class="fa-solid fa-ban" style="color:#ef4444;"></i> Anular</button>` : `<span style="font-size:0.75rem; color:#f87171; font-weight:600;"><i class="fa-solid fa-ban"></i> Anulada</span>`}
                        </div>
                    </td>
                </tr>
            `;
        }).join(''));

        // Re-bind view detail buttons
        parent.querySelectorAll('.btn-view-purchase-detail').forEach(btn => {
            btn.addEventListener('click', () => {
                const compId = btn.getAttribute('data-id');
                const comp = db.compras.find(c => c.ID_Compra === compId);
                if (comp) showPurchaseDetailModal(comp, ctx);
            });
        });

        // Re-bind edit purchase buttons
        parent.querySelectorAll('.btn-edit-purchase').forEach(btn => {
            btn.addEventListener('click', () => {
                const compId = btn.getAttribute('data-id');
                const comp = db.compras.find(c => c.ID_Compra === compId);
                if (comp) showEditPurchaseModal(comp, ctx);
            });
        });

        // Re-bind annul purchase buttons
        parent.querySelectorAll('.btn-annul-purchase').forEach(btn => {
            btn.addEventListener('click', () => {
                const compId = btn.getAttribute('data-id');
                annulPurchase(compId, ctx);
            });
        });

        // Re-bind abono buttons
        parent.querySelectorAll('.btn-abono-cxp').forEach(btn => {
            btn.addEventListener('click', () => {
                const compId = btn.getAttribute('data-id');
                const comp = db.compras.find(c => c.ID_Compra === compId);
                if (comp) {
                    activeAbonoPurchaseId = compId;
                    const prov = db.proveedores.find(p => p.ID_Proveedor === comp.ID_Proveedor) || { Nombre: 'Proveedor S.A.' };
                    
                    document.getElementById('abono-modal-prov').textContent = prov.Nombre;
                    document.getElementById('abono-modal-fact').textContent = comp.Num_Factura;
                    document.getElementById('abono-modal-deuda').textContent = `$ ${parseFloat(comp.Saldo_Pendiente).toFixed(2)}`;
                    
                    const amountInput = document.getElementById('abono-amount');
                    const roundedDeuda = parseFloat(parseFloat(comp.Saldo_Pendiente).toFixed(2));
                    amountInput.max = roundedDeuda;
                    amountInput.value = roundedDeuda.toFixed(2);
                    
                    const modal = document.getElementById('cxp-abono-modal');
                    modal.style.display = 'flex';
                }
            });
        });
    }

    // Attach filter listeners
    document.getElementById('cxp-search-input').oninput = renderCxpFilteredRows;
    document.getElementById('cxp-filter-prov').onchange = renderCxpFilteredRows;
    document.getElementById('cxp-filter-status').onchange = renderCxpFilteredRows;
    document.getElementById('cxp-filter-date').onchange = renderCxpFilteredRows;

    // Initial table load
    renderCxpFilteredRows();

    const closeModal = () => {
        document.getElementById('cxp-abono-modal').style.display = 'none';
        activeAbonoPurchaseId = null;
    };

    document.getElementById('btn-close-abono-modal').addEventListener('click', closeModal);
    document.getElementById('btn-cancel-abono').addEventListener('click', closeModal);

    // Submit abono form
    document.getElementById('cxp-abono-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const comp = db.compras.find(c => c.ID_Compra === activeAbonoPurchaseId);
        if (!comp) return;

        const date = document.getElementById('abono-date').value;
        const amount = parseFloat(document.getElementById('abono-amount').value);
        const method = document.getElementById('abono-method').value;
        const notes = document.getElementById('abono-notes').value;

        // Normalize balances to integer cents to guarantee accurate float comparisons
        const currentDebt = parseFloat(parseFloat(comp.Saldo_Pendiente || 0).toFixed(2));
        const amountCents = Math.round((amount || 0) * 100);
        const debtCents = Math.round(currentDebt * 100);

        if (isNaN(amount) || amount <= 0 || amountCents > debtCents) {
            showToast("Monto inválido. No puede ser mayor a la deuda pendiente.", "danger");
            return;
        }

        const prov = db.proveedores.find(p => p.ID_Proveedor === comp.ID_Proveedor) || { Nombre: 'Proveedor' };
        const abonoId = "ABOP-CS-" + Math.floor(Date.now() / 1000).toString().substring(3);

        // 1. Register Abono record
        db.abonos_proveedores.unshift({
            ID_Abono_Prov: abonoId,
            ID_Compra: comp.ID_Compra,
            Fecha_Abono: date,
            Monto_Abono: amount,
            Forma_Pago: method,
            Notas: notes
        });

        // 2. Update purchase balance safely using cents
        const newBalanceCents = debtCents - amountCents;
        if (newBalanceCents <= 0) {
            comp.Estado_Pago = 'PAGADO';
            comp.Saldo_Pendiente = 0;
        } else {
            comp.Saldo_Pendiente = parseFloat((newBalanceCents / 100).toFixed(2));
        }

        // 3. Register cash outflow in Egresos (flujo de caja real)
        db.gastos.unshift({
            "ID Gasto": "GASTO-CS-" + Math.floor(Date.now() / 1000).toString().substring(3),
            "Fecha Gasto": date,
            Concepto: `Abono a Factura ${comp.Num_Factura} (${prov.Nombre})`,
            "Monto Total": amount,
            "Forma de Pago": method,
            "ID Categoría Gasto": "Insumos Directos",
            "Estado Pago": "PAGADO",
            ID_Proveedor: comp.ID_Proveedor
        });

        saveDatabase(db);
        showToast("Abono registrado con éxito en la cuenta del proveedor.", "success");
        closeModal();
        refresh();
    });
}

// --- TAB 4: SUPPLIERS DIRECTORY ---
export function renderProveedoresTab(parent, ctx) {
    const { db, refresh } = ctx;
    let editingProveedorId = null;
    parent.innerHTML = html`
        <div class="view-split">
            <div class="glass-card">
                <h3>Directorio de Proveedores</h3>
                <div class="table-container" style="margin-top:1rem;">
                    <table>
                        <thead>
                            <tr>
                                <th>Código</th>
                                <th>Nombre / Razón Social</th>
                                <th>Teléfono</th>
                                <th>Contacto</th>
                                <th>Plazo Crédito</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${safe(db.proveedores.length === 0
                                ? '<tr><td colspan="6" style="text-align:center; color:var(--text-muted)">Sin proveedores registrados</td></tr>'
                                : db.proveedores.map(p => `
                                    <tr>
                                        <td><code>${p.ID_Proveedor}</code></td>
                                        <td><strong>${escapeHtml(p.Nombre)}</strong><br><span style="font-size:0.75rem; color:var(--text-secondary);">${escapeHtml(p.NIT_DUI || 'Sin NIT')}</span></td>
                                        <td>${escapeHtml(p.Telefono || 'N/A')}</td>
                                        <td>${escapeHtml(p.Contacto || 'N/A')}</td>
                                        <td><span class="badge-tag badge-primary" style="background:rgba(99, 102, 241, 0.15); color:#818cf8; font-weight:bold;">${p.Dias_Credito || 0} días</span></td>
                                        <td>
                                            <div style="display:flex; gap:0.4rem;">
                                                <button class="btn btn-secondary btn-edit-prov" data-id="${p.ID_Proveedor}" style="padding:0.35rem 0.6rem; font-size:0.75rem;"><i class="fa-solid fa-edit"></i></button>
                                                <button class="btn btn-danger btn-delete-prov" data-id="${p.ID_Proveedor}" style="padding:0.35rem 0.6rem; font-size:0.75rem; background:var(--danger); border:none; color:white; cursor:pointer; border-radius:4px;"><i class="fa-solid fa-trash"></i></button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join(''))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div class="glass-card">
                <h3 id="prov-form-title">Registrar Nuevo Proveedor</h3>
                <form id="prov-form" style="margin-top:1rem; display:flex; flex-direction:column; gap:1rem;">
                    <div class="form-group">
                        <label>Nombre o Razón Social</label>
                        <input type="text" id="prov-nombre" required placeholder="Ej: Super Repuestos S.A. de C.V." style="padding:0.55rem;">
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>NIT o DUI</label>
                            <input type="text" id="prov-nit" placeholder="0614-222222-101-1" style="padding:0.55rem;">
                        </div>
                        <div class="form-group">
                            <label>Persona de Contacto</label>
                            <input type="text" id="prov-contacto" placeholder="Nombre de ejecutivo de ventas" style="padding:0.55rem;">
                        </div>
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Teléfono</label>
                            <input type="text" id="prov-telefono" placeholder="2222-2222" style="padding:0.55rem;">
                        </div>
                        <div class="form-group">
                            <label>Correo Electrónico</label>
                            <input type="email" id="prov-correo" placeholder="ventas@proveedor.com" style="padding:0.55rem;">
                        </div>
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 2fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Dirección</label>
                            <input type="text" id="prov-direccion" placeholder="Calle Poniente #20, San Salvador" style="padding:0.55rem;">
                        </div>
                        <div class="form-group">
                            <label>Días de Crédito (Plazo)</label>
                            <input type="number" id="prov-dias-credito" min="0" value="0" placeholder="Ej: 30" style="padding:0.55rem;">
                        </div>
                    </div>
                    <div style="display:flex; gap:0.5rem; margin-top:0.5rem;">
                        <button type="button" class="btn btn-secondary" id="btn-clear-prov" style="display:none; flex:1; justify-content:center;">Cancelar Edición</button>
                        <button type="submit" class="btn btn-primary" style="flex:2; justify-content:center;"><i class="fa-solid fa-save"></i> Guardar Proveedor</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    const form = document.getElementById('prov-form');
    const clearBtn = document.getElementById('btn-clear-prov');

    // Bind Edit buttons
    parent.querySelectorAll('.btn-edit-prov').forEach(btn => {
        btn.addEventListener('click', () => {
            const provId = btn.getAttribute('data-id');
            const prov = db.proveedores.find(p => p.ID_Proveedor === provId);
            if (prov) {
                editingProveedorId = provId;
                document.getElementById('prov-form-title').textContent = "Editar Proveedor " + provId;
                document.getElementById('prov-nombre').value = prov.Nombre;
                document.getElementById('prov-nit').value = prov.NIT_DUI || '';
                document.getElementById('prov-contacto').value = prov.Contacto || '';
                document.getElementById('prov-telefono').value = prov.Telefono || '';
                document.getElementById('prov-correo').value = prov.Correo || '';
                document.getElementById('prov-direccion').value = prov.Direccion || '';
                document.getElementById('prov-dias-credito').value = prov.Dias_Credito || 0;
                clearBtn.style.display = 'inline-flex';
            }
        });
    });

    // Bind Delete buttons
    parent.querySelectorAll('.btn-delete-prov').forEach(btn => {
        btn.addEventListener('click', () => {
            const provId = btn.getAttribute('data-id');
            if (confirm(`¿Está seguro de eliminar este proveedor? Sus registros de compras se mantendrán pero el proveedor se borrará del directorio.`)) {
                db.proveedores = db.proveedores.filter(p => p.ID_Proveedor !== provId);
                saveDatabase(db);
                showToast("Proveedor eliminado correctamente", "success");
                refresh();
            }
        });
    });

    clearBtn.addEventListener('click', () => {
        editingProveedorId = null;
        document.getElementById('prov-form-title').textContent = "Registrar Nuevo Proveedor";
        form.reset();
        clearBtn.style.display = 'none';
    });

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('prov-nombre').value;
        const nit = document.getElementById('prov-nit').value;
        const contact = document.getElementById('prov-contacto').value;
        const phone = document.getElementById('prov-telefono').value;
        const email = document.getElementById('prov-correo').value;
        const address = document.getElementById('prov-direccion').value;
        const creditDays = parseInt(document.getElementById('prov-dias-credito').value) || 0;

        if (editingProveedorId) {
            const prov = db.proveedores.find(p => p.ID_Proveedor === editingProveedorId);
            if (prov) {
                prov.Nombre = name;
                prov.NIT_DUI = nit;
                prov.Contacto = contact;
                prov.Telefono = phone;
                prov.Correo = email;
                prov.Direccion = address;
                prov.Dias_Credito = creditDays;
                showToast("Proveedor actualizado con éxito", "success");
            }
        } else {
            const newProv = {
                ID_Proveedor: "PROV-" + Math.floor(Date.now() / 1000).toString().substring(4) + "-" + Math.floor(Math.random()*100),
                Nombre: name,
                NIT_DUI: nit,
                Contacto: contact,
                Telefono: phone,
                Correo: email,
                Direccion: address,
                Dias_Credito: creditDays
            };
            db.proveedores.unshift(newProv);
            showToast("Proveedor registrado con éxito", "success");
        }

        saveDatabase(db);
        editingProveedorId = null;
        refresh();
    });
}
