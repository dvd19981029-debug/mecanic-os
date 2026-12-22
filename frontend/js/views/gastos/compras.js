import {
    saveDatabase,
    getActiveUser,
    getWorkshopConfig
} from '../../../app.js?v=100';
import {
    showToast,
    escapeHtml,
    makeSelectSearchable
} from '../../utils.js?v=72';

export function renderComprasTab(parent, ctx) {
    const { db, switchTab } = ctx;
    let purchaseItems = [{ id_producto: '', cant: 1, precio_costo: 0 }];

    parent.innerHTML = html`
        <div class="glass-card" style="max-width:960px; margin:0 auto;">
            <h3 id="pur-form-title">Registrar Entrada de Factura de Compra</h3>
            <p id="pur-form-subtitle" style="font-size:0.8rem; color:var(--text-secondary); margin-bottom:1.5rem;">Carga las compras de repuestos del taller para registrar automáticamente el ingreso de stock al inventario.</p>
            
            <form id="purchase-invoice-form" style="display:flex; flex-direction:column; gap:1.25rem;">
                <!-- Linea 1: Tipo DTE, Proveedor, Fecha DTE, Condicion Pago -->
                <div class="form-row" style="display:grid; grid-template-columns:1fr 1.5fr 1fr 1fr; gap:1rem;">
                    <div class="form-group">
                        <label>Tipo de DTE</label>
                        <select id="pur-tipo-dte" required style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:38px; width:100%; font-weight:600;">
                            <option value="CCF">Crédito Fiscal (CCF)</option>
                            <option value="FAC">Factura Consumidor</option>
                            <option value="FSE">Sujeto Excluido (FSE)</option>
                            <option value="NC" style="color:#f87171;">Nota de Crédito (NC)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Proveedor</label>
                        <select id="pur-proveedor" required style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:38px; width:100%;">
                            <option value="">-- Seleccionar Proveedor --</option>
                            ${safe(db.proveedores.map(p => `<option value="${p.ID_Proveedor}">${escapeHtml(p.Nombre)}</option>`).join(''))}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Fecha del DTE</label>
                        <input type="date" id="pur-date" required value="${new Date().toISOString().split('T')[0]}" style="padding:0.6rem;">
                    </div>
                    <div class="form-group" id="pur-condicion-group">
                        <label>Condición de Pago</label>
                        <select id="pur-condicion" style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:38px; width:100%;">
                            <option value="CONTADO">Contado (Pagado ya)</option>
                            <option value="CREDITO">Crédito (Cuenta x Pagar)</option>
                        </select>
                    </div>
                </div>

                <!-- Linea 2: Codigo de Generacion, Numero de Control, Forma de Pago (Contado) -->
                <div class="form-row" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:1rem;">
                    <div class="form-group">
                        <label>Código de Generación</label>
                        <input type="text" id="pur-num-doc" required placeholder="Ej: 4B17731D-B09B-89A8-5BFD-A3646BD9D9CE" style="padding:0.6rem;">
                    </div>
                    <div class="form-group">
                        <label>Número de Control</label>
                        <input type="text" id="pur-num-control" placeholder="Ej: DTE-01-M001P001-000000000001509" style="padding:0.6rem;">
                    </div>
                    <div class="form-group" id="pur-forma-pago-group">
                        <label>Forma de Pago (Contado)</label>
                        <select id="pur-forma-pago" style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:38px; width:100%; font-weight:600;">
                            <option value="EFECTIVO">💵 Efectivo (Caja Chica)</option>
                            <option value="TRANSFERENCIA">🏦 Transferencia Bancaria</option>
                            <option value="TARJETA">💳 Tarjeta Débito/Crédito</option>
                            <option value="CHEQUE">📝 Cheque</option>
                        </select>
                    </div>
                </div>
                
                <div style="border-top:1px solid var(--border-color); padding-top:1.25rem;">
                    <h4 style="margin-bottom:0.75rem; color:var(--primary); font-weight:700;">Detalle de Repuestos / Insumos</h4>
                    <div class="table-container" style="overflow:visible; position:relative; min-height: 180px;">
                        <table style="min-width:100%;">
                            <thead>
                                <tr>
                                    <th style="width:50%;">Producto / Repuesto</th>
                                    <th style="width:15%;">Cantidad</th>
                                    <th style="width:15%;">Costo Unitario ($)</th>
                                    <th style="width:15%;">Subtotal ($)</th>
                                    <th style="width:5%;"></th>
                                </tr>
                            </thead>
                            <tbody id="purchase-rows-container">
                                <!-- Dynamic rows loaded here -->
                            </tbody>
                        </table>
                    </div>
                    <button type="button" class="btn btn-secondary" id="btn-add-purchase-row" style="margin-top:0.75rem; width:fit-content;"><i class="fa-solid fa-plus"></i> Agregar Fila</button>
                </div>

                <div style="border-top:1px solid var(--border-color); padding-top:1rem; display:flex; justify-content:flex-end;">
                    <div style="width:320px; font-size:0.85rem; display:flex; flex-direction:column; gap:0.5rem; background:rgba(255,255,255,0.02); padding:1rem; border-radius:6px; border:1px solid var(--border-color);">
                        <div style="display:flex; justify-content:space-between;">
                            <span>Subtotal Neto:</span>
                            <strong id="pur-summary-subtotal">$ 0.00</strong>
                        </div>
                        <div style="display:flex; justify-content:space-between;" id="pur-iva-row">
                            <span id="pur-iva-label">IVA Crédito Fiscal (13%):</span>
                            <strong id="pur-summary-iva">$ 0.00</strong>
                        </div>
                        <div style="display:flex; justify-content:space-between; border-top:1px solid rgba(255,255,255,0.1); padding-top:0.5rem; font-size:1.05rem; color:var(--primary); font-weight:700;">
                            <span id="pur-total-label">Total Factura:</span>
                            <strong id="pur-summary-total">$ 0.00</strong>
                        </div>
                    </div>
                </div>

                <div style="display:flex; justify-content:flex-end; gap:0.75rem;">
                    <button type="button" class="btn btn-secondary" id="btn-cancel-purchase">Cancelar</button>
                    <button type="submit" class="btn btn-primary" id="btn-submit-purchase"><i class="fa-solid fa-circle-check"></i> Registrar DTE</button>
                </div>
            </form>
        </div>
    `;

    const rowsContainer = document.getElementById('purchase-rows-container');
    const addRowBtn = document.getElementById('btn-add-purchase-row');
    const cancelBtn = document.getElementById('btn-cancel-purchase');
    const formEl = document.getElementById('purchase-invoice-form');
    const tipoDteSelect = document.getElementById('pur-tipo-dte');
    const condicionGroup = document.getElementById('pur-condicion-group');
    const condicionSelect = document.getElementById('pur-condicion');

    makeSelectSearchable('pur-proveedor', 'Buscar y seleccionar proveedor...');

    const formaPagoGroup = document.getElementById('pur-forma-pago-group');

    function onCondicionChange() {
        const isContado = condicionSelect.value === 'CONTADO';
        if (formaPagoGroup) {
            formaPagoGroup.style.display = isContado ? 'block' : 'none';
        }
    }
    condicionSelect.addEventListener('change', onCondicionChange);
    onCondicionChange();

    // React to DTE type changes
    function onTipoDteChange() {
        const tipo = tipoDteSelect.value;
        const isNC = tipo === 'NC';
        const formTitle = document.getElementById('pur-form-title');
        const formSubtitle = document.getElementById('pur-form-subtitle');
        const submitBtn = document.getElementById('btn-submit-purchase');
        const ivaRow = document.getElementById('pur-iva-row');
        const ivaLabel = document.getElementById('pur-iva-label');
        const totalLabel = document.getElementById('pur-total-label');

        if (isNC) {
            formTitle.innerHTML = '<span style="color:var(--danger);"><i class="fa-solid fa-rotate-left"></i> Registrar Nota de Crédito</span>';
            formSubtitle.innerHTML = '<span style="color:#f87171;"><i class="fa-solid fa-triangle-exclamation"></i> <strong>Nota de Crédito:</strong> Reduce el inventario y revierte el gasto correspondiente.</span>';
            submitBtn.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Registrar Nota de Crédito';
            submitBtn.style.background = 'var(--danger)';
            // NC is always settled immediately (no CxP)
            condicionSelect.value = 'CONTADO';
            condicionGroup.style.opacity = '0.5';
            condicionGroup.style.pointerEvents = 'none';
            ivaLabel.textContent = 'IVA a Revertir (13%):';
            totalLabel.textContent = 'Total Revertido:';
            ivaRow.style.color = 'var(--danger)';
            document.getElementById('pur-summary-total').style.color = 'var(--danger)';
        } else {
            const labels = { CCF: 'Crédito Fiscal (CCF)', FAC: 'Factura Consumidor', FSE: 'Sujeto Excluido (FSE)' };
            formTitle.textContent = `Registrar Entrada — ${labels[tipo] || 'Factura de Compra'}`;
            formSubtitle.textContent = 'Carga las compras de repuestos del taller para registrar automáticamente el ingreso de stock al inventario.';
            submitBtn.innerHTML = `<i class="fa-solid fa-circle-check"></i> Registrar ${labels[tipo] || 'DTE'}`;
            submitBtn.style.background = '';
            condicionGroup.style.opacity = '1';
            condicionGroup.style.pointerEvents = 'auto';
            // FSE has no IVA
            if (tipo === 'FSE') {
                ivaLabel.textContent = 'IVA (FSE - No Aplica):';
            } else {
                ivaLabel.textContent = 'IVA Crédito Fiscal (13%):';
            }
            ivaRow.style.color = '';
            document.getElementById('pur-summary-total').style.color = 'var(--primary)';
        }
        onCondicionChange();
        updateTotals();
    }

    tipoDteSelect.addEventListener('change', onTipoDteChange);

    function renderRows() {
        rowsContainer.innerHTML = purchaseItems.map((item, idx) => {
            const prod = item.id_producto ? db.productos.find(p => p['ID_ Producto'] === item.id_producto) : null;
            const displayName = prod ? prod.Descripcion : (item.nombre_display || '');
            return `
            <tr data-idx="${idx}">
                <td style="position:relative;">
                    <div class="pur-prod-search-wrap" style="position:relative;">
                        <div style="display:flex; align-items:center; gap:0.4rem; padding:0.4rem 0.6rem; background:var(--bg-input); border:1px solid ${item.id_producto ? 'var(--primary)' : 'var(--border-color)'}; border-radius:6px; cursor:pointer;" data-trigger-idx="${idx}">
                            <i class="fa-solid fa-magnifying-glass" style="color:var(--text-muted); font-size:0.8rem; flex-shrink:0;"></i>
                            <span class="pur-prod-label" style="flex:1; font-size:0.85rem; color:${item.id_producto ? 'var(--text-primary)' : 'var(--text-muted)'}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                                ${item.id_producto ? escapeHtml(displayName) : '🔍 Buscar repuesto...'}
                            </span>
                            ${item.id_producto ? `<i class="fa-solid fa-circle-check" style="color:var(--success); font-size:0.75rem;"></i>` : ''}
                        </div>
                        <div class="pur-prod-dropdown" data-for-idx="${idx}" style="display:none; position:fixed; z-index:200000; background:#faf9f6; border:1.5px solid rgba(40,85,214,0.35); border-radius:18px; box-shadow:0 20px 44px -10px rgba(24,33,50,0.28), inset 0 3px 6px rgba(255,255,255,0.95); max-height:300px; overflow:hidden;">
                            <div style="padding:0.55rem; border-bottom:1px solid rgba(154,165,188,0.22);">
                                <input type="text" class="pur-prod-input" data-idx="${idx}" placeholder="Escribe descripción o código..." autocomplete="off" style="width:100%; padding:0.5rem 0.7rem; background:#eef1f7; border:1px solid rgba(154,165,188,0.3); color:#182132; border-radius:12px; font-size:0.86rem; box-sizing:border-box;">
                            </div>
                            <div class="pur-prod-results" data-idx="${idx}" style="overflow-y:auto; max-height:230px; padding:0.25rem;"></div>
                        </div>
                    </div>
                    <input type="hidden" class="pur-row-prod" value="${item.id_producto || ''}">
                </td>
                <td>
                    <input type="number" class="pur-row-cant" required min="1" value="${item.cant}" style="width:100%; padding:0.4rem; text-align:center;">
                </td>
                <td>
                    <input type="number" class="pur-row-cost" required min="0" step="0.0001" value="${item.precio_costo}" style="width:100%; padding:0.4rem; text-align:right;">
                </td>
                <td style="text-align:right; font-weight:600; padding:0.4rem;" class="pur-row-subtotal">
                    $ ${(item.cant * item.precio_costo).toFixed(2)}
                </td>
                <td style="text-align:center;">
                    ${purchaseItems.length > 1 ? `<button type="button" class="pur-row-delete-btn" style="background:none; border:none; color:var(--danger); cursor:pointer; font-size:1.1rem;">&times;</button>` : ''}
                </td>
            </tr>`;
        }).join('');

        // Attach listeners to every row
        rowsContainer.querySelectorAll('tr').forEach(row => {
            const idx = parseInt(row.getAttribute('data-idx'));
            const hiddenProdInput = row.querySelector('.pur-row-prod');
            const cantInput = row.querySelector('.pur-row-cant');
            const costInput = row.querySelector('.pur-row-cost');
            const deleteBtn = row.querySelector('.pur-row-delete-btn');
            const triggerDiv = row.querySelector('[data-trigger-idx]');
            const dropdown = row.querySelector('.pur-prod-dropdown');
            const searchInput = row.querySelector('.pur-prod-input');
            const resultsDiv = row.querySelector('.pur-prod-results');

            // Stop propagation on dropdown clicks so typing or selecting doesn't close it
            dropdown.addEventListener('click', (e) => e.stopPropagation());

            function positionDropdown() {
                const rect = triggerDiv.getBoundingClientRect();
                const margin = 12;
                const gap = 6;
                const width = Math.min(Math.max(rect.width, 280), window.innerWidth - margin * 2);
                let left = rect.left;
                if (left + width > window.innerWidth - margin) {
                    left = Math.max(margin, window.innerWidth - margin - width);
                }
                const spaceBelow = window.innerHeight - rect.bottom - margin;
                const spaceAbove = rect.top - margin;
                const openUp = spaceBelow < 210 && spaceAbove > spaceBelow;
                const maxH = Math.max(150, Math.min(300, (openUp ? spaceAbove : spaceBelow) - gap));

                dropdown.style.width = `${width}px`;
                dropdown.style.left = `${left}px`;
                dropdown.style.maxHeight = `${maxH}px`;
                resultsDiv.style.maxHeight = `${Math.max(95, maxH - 60)}px`;

                if (openUp) {
                    const dh = Math.min(dropdown.offsetHeight || maxH, maxH);
                    dropdown.style.top = `${Math.max(margin, rect.top - gap - dh)}px`;
                } else {
                    dropdown.style.top = `${Math.min(window.innerHeight - margin - 80, rect.bottom + gap)}px`;
                }
            }

            // Open dropdown on trigger click (mounted in document.body so table overflow:hidden never clips it)
            triggerDiv.addEventListener('click', (e) => {
                e.stopPropagation();
                // Close all other dropdowns first
                document.querySelectorAll('.pur-prod-dropdown').forEach(d => {
                    if (d !== dropdown) d.style.display = 'none';
                });
                const isOpen = dropdown.style.display === 'block';
                if (isOpen) {
                    dropdown.style.display = 'none';
                    return;
                }
                if (dropdown.parentNode !== document.body) {
                    document.body.appendChild(dropdown);
                }
                dropdown.style.display = 'block';
                searchInput.value = '';
                populateProdResults(resultsDiv, '', idx, hiddenProdInput, row, dropdown);
                positionDropdown();
                setTimeout(() => { positionDropdown(); searchInput.focus(); }, 30);
            });

            searchInput.addEventListener('input', (e) => {
                e.stopPropagation();
                populateProdResults(resultsDiv, searchInput.value, idx, hiddenProdInput, row, dropdown);
            });

            cantInput.addEventListener('input', (e) => {
                purchaseItems[idx].cant = parseInt(e.target.value) || 0;
                row.querySelector('.pur-row-subtotal').textContent = `$ ${(purchaseItems[idx].cant * purchaseItems[idx].precio_costo).toFixed(2)}`;
                updateTotals();
            });

            costInput.addEventListener('input', (e) => {
                purchaseItems[idx].precio_costo = parseFloat(e.target.value) || 0;
                row.querySelector('.pur-row-subtotal').textContent = `$ ${(purchaseItems[idx].cant * purchaseItems[idx].precio_costo).toFixed(2)}`;
                updateTotals();
            });

            if (deleteBtn) {
                deleteBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    purchaseItems.splice(idx, 1);
                    renderRows();
                    updateTotals();
                });
            }
        });

        // Clean any orphaned body-mounted dropdowns from previous renderRows()
        document.querySelectorAll('body > .pur-prod-dropdown').forEach(d => d.remove());

        // Single global document click handler to close dropdowns when clicking outside
        if (!window._purCloseDropdownListener) {
            window._purCloseDropdownListener = (e) => {
                document.querySelectorAll('.pur-prod-dropdown').forEach(d => {
                    if (d.style.display === 'block' && !d.contains(e.target)) {
                        const idxAttr = d.getAttribute('data-for-idx');
                        const trig = document.querySelector(`[data-trigger-idx="${idxAttr}"]`);
                        if (!trig || !trig.contains(e.target)) {
                            d.style.display = 'none';
                        }
                    }
                });
            };
            document.addEventListener('click', window._purCloseDropdownListener);
        }

        updateTotals();
    }

    function populateProdResults(resultsDiv, filter, idx, hiddenInput, row, dropdown) {
        resultsDiv.innerHTML = '';
        const term = filter.toLowerCase().trim();
        const filtered = db.productos.filter(p =>
            !term ||
            (p.Descripcion || '').toLowerCase().includes(term) ||
            (p['ID_ Producto'] || '').toLowerCase().includes(term)
        ).slice(0, 50);

        if (filtered.length === 0) {
            resultsDiv.innerHTML = `<div style="padding:1rem; text-align:center; color:var(--text-muted); font-size:0.82rem;"><i class="fa-solid fa-circle-info"></i> No se encontraron productos</div>`;
            return;
        }

        filtered.forEach(p => {
            const div = document.createElement('div');
            const isSelected = purchaseItems[idx].id_producto === p['ID_ Producto'];
            div.style.cssText = `
                display:flex; justify-content:space-between; align-items:center;
                padding:0.6rem 0.85rem; cursor:pointer; gap:0.5rem;
                border-bottom:1px solid rgba(255,255,255,0.05);
                background:${isSelected ? 'rgba(110,68,255,0.15)' : 'transparent'};
                transition:background 0.15s;
            `;
            div.addEventListener('mouseover', () => div.style.background = 'rgba(255,255,255,0.06)');
            div.addEventListener('mouseout', () => div.style.background = isSelected ? 'rgba(110,68,255,0.15)' : 'transparent');

            const costo = parseFloat(
                (p['Precio Compra'] !== undefined && p['Precio Compra'] !== null && p['Precio Compra'] !== '')
                    ? p['Precio Compra']
                    : (p['Precio Costo'] || p.Costo || 0)
            );
            div.innerHTML = `
                <div style="flex:1; min-width:0;">
                    <div style="font-size:0.85rem; font-weight:600; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(p.Descripcion)}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted); margin-top:1px;">
                        <span style="color:var(--primary); font-weight:500;">${escapeHtml(p['ID_ Producto'] || '')}</span>
                        ${p['Unidad de Medida'] ? ` · ${escapeHtml(p['Unidad de Medida'])}` : ''}
                    </div>
                </div>
                <div style="text-align:right; flex-shrink:0;">
                    <div style="font-size:0.85rem; font-weight:700; color:var(--success);">$${costo.toFixed(2)}</div>
                    <div style="font-size:0.7rem; color:var(--text-muted);">precio compra</div>
                </div>
            `;

            div.addEventListener('click', () => {
                purchaseItems[idx].id_producto = p['ID_ Producto'];
                purchaseItems[idx].nombre_display = p.Descripcion;
                purchaseItems[idx].precio_costo = costo;
                dropdown.style.display = 'none';
                renderRows();
                updateTotals();
            });

            resultsDiv.appendChild(div);
        });
    }

    function updateTotals() {
        const tipo = tipoDteSelect ? tipoDteSelect.value : 'CCF';
        let sumNet = 0;
        purchaseItems.forEach(item => {
            sumNet += item.cant * item.precio_costo;
        });
        // FSE has no IVA; NC shows negative amounts
        const hasIva = tipo !== 'FSE';
        const iva = hasIva ? sumNet * 0.13 : 0;
        const total = sumNet + iva;
        const sign = tipo === 'NC' ? '-' : '';

        document.getElementById('pur-summary-subtotal').textContent = `${sign}$ ${sumNet.toFixed(2)}`;
        document.getElementById('pur-summary-iva').textContent = hasIva ? `${sign}$ ${iva.toFixed(2)}` : `$ 0.00 (N/A)`;
        document.getElementById('pur-summary-total').textContent = `${sign}$ ${total.toFixed(2)}`;
    }

    addRowBtn.addEventListener('click', () => {
        purchaseItems.push({ id_producto: '', cant: 1, precio_costo: 0 });
        renderRows();
    });

    cancelBtn.addEventListener('click', () => {
        switchTab('egresos');
    });

    formEl.addEventListener('submit', (e) => {
        e.preventDefault();

        // Validate that we have selected products
        const invalid = purchaseItems.some(item => !item.id_producto || item.cant <= 0 || item.precio_costo <= 0);
        if (invalid) {
            showToast("Por favor complete todas las filas con productos y valores válidos", "danger");
            return;
        }

        const tipoDte = tipoDteSelect.value; // CCF | FAC | FSE | NC
        const isNC = tipoDte === 'NC';
        const hasIva = tipoDte !== 'FSE';

        const provId = document.getElementById('pur-proveedor').value;
        const date = document.getElementById('pur-date').value;
        const numDoc = document.getElementById('pur-num-doc').value.trim();
        const numControl = (document.getElementById('pur-num-control')?.value || '').trim();
        const condicion = isNC ? 'CONTADO' : document.getElementById('pur-condicion').value;
        const formaPago = condicion === 'CONTADO' ? (document.getElementById('pur-forma-pago')?.value || 'EFECTIVO') : 'CREDITO';

        // Calculations
        let sumNet = 0;
        purchaseItems.forEach(item => sumNet += item.cant * item.precio_costo);
        const roundedSumNet = parseFloat(sumNet.toFixed(2));
        const roundedIva = hasIva ? parseFloat((sumNet * 0.13).toFixed(2)) : 0;
        const roundedTotal = parseFloat((roundedSumNet + roundedIva).toFixed(2));

        const prov = db.proveedores.find(p => p.ID_Proveedor === provId) || { Nombre: 'Proveedor S.A.', Dias_Credito: 0 };
        const purchaseId = (isNC ? 'NC' : 'COMPRA') + '-CS-' + Math.floor(Date.now() / 1000).toString().substring(3);

        // Calculate due date for credit
        const creditDays = parseInt(prov.Dias_Credito || 0);
        let dueDate = date;
        if (condicion === 'CREDITO' && creditDays > 0) {
            const compDateObj = new Date(date + 'T00:00:00');
            compDateObj.setDate(compDateObj.getDate() + creditDays);
            const year = compDateObj.getFullYear();
            const month = String(compDateObj.getMonth() + 1).padStart(2, '0');
            const day = String(compDateObj.getDate()).padStart(2, '0');
            dueDate = `${year}-${month}-${day}`;
        }

        // 1. Create Purchase/NC record
        const newPurchase = {
            ID_Compra: purchaseId,
            Tipo_DTE: tipoDte,
            ID_Proveedor: provId,
            Fecha_Compra: date,
            Fecha_Vencimiento: dueDate,
            Dias_Credito: creditDays,
            Num_Factura: numDoc,
            Num_Control: numControl,
            Monto_Neto: isNC ? -roundedSumNet : roundedSumNet,
            Monto_IVA: isNC ? -roundedIva : roundedIva,
            Monto_Total: isNC ? -roundedTotal : roundedTotal,
            Condicion: condicion,
            Forma_Pago: formaPago,
            Estado_Pago: condicion === 'CONTADO' ? 'PAGADO' : 'PENDIENTE',
            Saldo_Pendiente: condicion === 'CONTADO' ? 0 : (isNC ? -roundedTotal : roundedTotal),
            Items: purchaseItems.map(item => ({
                ID_Producto: item.id_producto,
                Cantidad: isNC ? -item.cant : item.cant,
                Precio_Costo: item.precio_costo
            }))
        };
        db.compras.unshift(newPurchase);

        // 2. Affect Stock / Kardex (skip consumibles; NC subtracts)
        const dteLabelMap = { CCF: 'CCF', FAC: 'Factura', FSE: 'FSE', NC: 'Nota de Crédito' };
        const costChanges = [];
        purchaseItems.forEach(item => {
            const prod = db.productos.find(p => p['ID_ Producto'] === item.id_producto);
            if (prod && !prod.Consumible) {
                if (isNC) {
                    // Subtract stock (but never below 0)
                    prod.Minimos = Math.max(0, (prod.Minimos || 0) - item.cant);
                } else {
                    prod.Minimos = (prod.Minimos || 0) + item.cant;
                }

                db['29 Movs de Inventario'] = db['29 Movs de Inventario'] || [];
                db['29 Movs de Inventario'].unshift({
                    id_Mov: 'MOVIN-CS-' + Math.floor(Date.now() / 1000).toString().substring(3),
                    id_producto: item.id_producto,
                    descripcion: prod.Descripcion,
                    Cant_Mov: item.cant,
                    'Fecha Mov': Date.now(),
                    Tipo: isNC ? 'SALIDA' : 'ENTRADA',
                    'Valor ($)': item.precio_costo,
                    Observacion: `${dteLabelMap[tipoDte]} ${numDoc} (${prov.Nombre})`
                });

                // Update cost price for normal purchases (Kardex: Costo Promedio Ponderado)
                if (!isNC) {
                    const oldStock = Math.max(0, (prod.Minimos || 0) - item.cant);
                    const oldCost = parseFloat(prod.costo_promedio || prod['Precio Compra'] || prod.Costo || 0);
                    const newCant = parseFloat(item.cant);
                    const newCost = parseFloat(item.precio_costo);
                    
                    let nuevoCostoProm = newCost;
                    if (oldStock + newCant > 0) {
                        nuevoCostoProm = ((oldStock * oldCost) + (newCant * newCost)) / (oldStock + newCant);
                    }
                    
                    costChanges.push({ prod, oldCost: oldCost, newCost: nuevoCostoProm });
                    prod.costo_promedio = parseFloat(nuevoCostoProm.toFixed(4));
                    prod['Precio Compra'] = prod.costo_promedio;
                }
            }
        });

        // 3. Register cash movement in Egresos
        if (condicion === 'CONTADO') {
            const tipeName = dteLabelMap[tipoDte] || tipoDte;
            if (isNC) {
                // NC: register as negative gasto (credit/reversal)
                db.gastos.unshift({
                    'ID Gasto': 'NC-GASTO-CS-' + Math.floor(Date.now() / 1000).toString().substring(3),
                    'Fecha Gasto': date,
                    Concepto: `Nota de Crédito ${numDoc} - Reversión (${prov.Nombre})`,
                    'Monto Total': -roundedTotal,
                    'Forma de Pago': formaPago,
                    'ID Categoría Gasto': 'Nota de Crédito',
                    'Estado Pago': 'PAGADO',
                    ID_Proveedor: provId
                });
            } else {
                db.gastos.unshift({
                    'ID Gasto': 'GASTO-CS-' + Math.floor(Date.now() / 1000).toString().substring(3),
                    'Fecha Gasto': date,
                    Concepto: `Compra ${tipeName} - ${numDoc} (${prov.Nombre})`,
                    'Monto Total': roundedTotal,
                    'Forma de Pago': formaPago,
                    'ID Categoría Gasto': 'Insumos Directos',
                    'Estado Pago': 'PAGADO',
                    ID_Proveedor: provId
                });
            }
        }

        saveDatabase(db);
        if (isNC) {
            showToast(`Nota de Crédito ${numDoc} registrada. Inventario y gastos revertidos.`, 'success');
        } else {
            showToast(`${dteLabelMap[tipoDte]} ${numDoc} registrada con éxito. Stock e inventario actualizados.`, 'success');
        }

        purchaseItems = []; // Reset
        switchTab(condicion === 'CONTADO' ? 'egresos' : 'cxp');
        suggestPriceUpdates(costChanges, ctx);
    });


    renderRows();
}

// After a purchase changes product costs, suggest new sale prices (keeping each product's % ganancia). Requires user confirmation.
export function suggestPriceUpdates(changes, ctx) {
    const { db } = ctx;
    const ws = getWorkshopConfig(db);
    const conIva = !!(ws.features && ws.features.precios_con_iva === true);
    const r2 = v => parseFloat(v.toFixed(2));
    const byProd = new Map();
    (changes || []).forEach(ch => {
        const key = ch.prod['ID_ Producto'];
        if (byProd.has(key)) byProd.get(key).newCost = ch.newCost;
        else byProd.set(key, { prod: ch.prod, oldCost: ch.oldCost, newCost: ch.newCost });
    });
    const rows = [];
    let pctPersisted = false;
    byProd.forEach(ch => {
        const prod = ch.prod;
        if (Math.abs(ch.newCost - ch.oldCost) < 0.0001) return;
        const curNet = parseFloat(prod['Precio Venta'] || prod['Precio Unit'] || 0);
        let pct = parseFloat(prod['Ganancia Pct']);
        if (isNaN(pct)) {
            if (!(ch.oldCost > 0) || !(curNet > 0)) return;
            pct = ((curNet - ch.oldCost) / ch.oldCost) * 100;
            // Persist the reference % so later suggestions keep the same target margin
            prod['Ganancia Pct'] = parseFloat(pct.toFixed(2));
            pctPersisted = true;
        }
        let sugNet = ch.newCost * (1 + pct / 100);
        let sugIvaInc;
        if (conIva) {
            sugIvaInc = r2(sugNet * 1.13);
            sugNet = parseFloat((sugIvaInc / 1.13).toFixed(4));
        } else {
            sugNet = r2(sugNet);
            sugIvaInc = r2(sugNet * 1.13);
        }
        const curIvaInc = parseFloat(prod['Precio Unit Iva Inc'] || prod['Precio Venta Unit Iva Inc'] || r2(curNet * 1.13));
        const curShown = conIva ? curIvaInc : curNet;
        const sugShown = conIva ? sugIvaInc : sugNet;
        if (Math.abs(sugShown - curShown) < 0.005) return;
        rows.push({ prod, oldCost: ch.oldCost, newCost: ch.newCost, pct, curShown, sugShown, sugNet, sugIvaInc });
    });
    if (pctPersisted) saveDatabase(db);
    if (rows.length === 0) return;

    const modalId = 'price-suggestion-modal';
    const existing = document.getElementById(modalId);
    if (existing) existing.remove();
    const modal = document.createElement('div');
    modal.id = modalId;
    modal.style.cssText = 'display:flex; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.75); z-index:100000; justify-content:center; align-items:center;';
    modal.innerHTML = `
        <div class="glass-card" style="max-width:820px; width:94%; max-height:90vh; overflow-y:auto; padding:1.5rem; border:1px solid var(--border-color); border-radius:12px; background:var(--bg-card, #111827);">
            <h3 style="margin:0 0 0.4rem 0; color:var(--text-primary);">Actualizar precios de venta</h3>
            <p style="margin:0 0 1rem 0; color:var(--text-secondary); font-size:0.85rem;">El costo de estos productos cambió. Se sugiere el precio de venta que mantiene su % de ganancia${conIva ? ' (precios con IVA)' : ' (precios sin IVA)'}.</p>
            <table style="width:100%; border-collapse:collapse; font-size:0.85rem;">
                <thead>
                    <tr style="border-bottom:1px solid var(--border-color); color:var(--text-secondary); text-align:right;">
                        <th style="padding:0.5rem; width:30px;"></th>
                        <th style="padding:0.5rem; text-align:left;">Producto</th>
                        <th style="padding:0.5rem;">Costo antes</th>
                        <th style="padding:0.5rem;">Costo nuevo</th>
                        <th style="padding:0.5rem;">% Gan.</th>
                        <th style="padding:0.5rem;">Venta actual</th>
                        <th style="padding:0.5rem;">Venta sugerida</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map((r, i) => `
                        <tr style="border-bottom:1px solid var(--border-color); text-align:right;">
                            <td style="padding:0.5rem;"><input type="checkbox" class="price-sug-chk" data-idx="${i}" checked></td>
                            <td style="padding:0.5rem; text-align:left;">${escapeHtml(r.prod.Descripcion || r.prod['ID_ Producto'])}</td>
                            <td style="padding:0.5rem;">$ ${r.oldCost.toFixed(2)}</td>
                            <td style="padding:0.5rem;">$ ${r.newCost.toFixed(2)}</td>
                            <td style="padding:0.5rem;">${r.pct.toFixed(1)}%</td>
                            <td style="padding:0.5rem;">$ ${r.curShown.toFixed(2)}</td>
                            <td style="padding:0.5rem; font-weight:700; color:var(--success);">$ ${r.sugShown.toFixed(2)}</td>
                        </tr>`).join('')}
                </tbody>
            </table>
            <div style="display:flex; justify-content:flex-end; gap:0.75rem; margin-top:1.25rem;">
                <button type="button" class="btn btn-secondary" id="price-sug-skip">Dejar precios como están</button>
                <button type="button" class="btn btn-primary" id="price-sug-apply">Actualizar precios</button>
            </div>
        </div>`;
    document.body.appendChild(modal);

    document.getElementById('price-sug-skip').onclick = () => modal.remove();
    document.getElementById('price-sug-apply').onclick = () => {
        let count = 0;
        modal.querySelectorAll('.price-sug-chk').forEach(chk => {
            if (!chk.checked) return;
            const r = rows[parseInt(chk.dataset.idx)];
            r.prod['Precio Venta'] = r.sugNet;
            r.prod['Precio Unit'] = r.sugNet;
            r.prod['Precio Venta Unit Iva Inc'] = r.sugIvaInc;
            r.prod['Precio Unit Iva Inc'] = r.sugIvaInc;
            r.prod['Ganancia Pct'] = r.pct;
            count++;
        });
        if (count > 0) {
            saveDatabase(db);
            showToast(`${count} precio(s) de venta actualizado(s)`, 'success');
        }
        modal.remove();
    };
}

// Modal to view complete purchase details, items, unit prices, costs, and payment history
export function showPurchaseDetailModal(comp, ctx) {
    const { db } = ctx;
    const prov = db.proveedores.find(p => p.ID_Proveedor === comp.ID_Proveedor) || { Nombre: 'Proveedor S.A.', NIT_DUI: '', Giro: '' };
    const items = comp.Items || [];
    
    // Find abonos for this purchase
    const abonos = (db.abonos_proveedores || []).filter(a => a.ID_Compra === comp.ID_Compra);
    const totalAbonado = abonos.reduce((sum, a) => sum + parseFloat(a.Monto_Abono || 0), 0);

    const dteTypeNames = {
        CCF: 'Crédito Fiscal (CCF)',
        FAC: 'Factura Consumidor (FAC)',
        FSE: 'Factura Sujeto Excluido (FSE)',
        NC: 'Nota de Crédito (NC)'
    };

    const modalId = 'purchase-detail-modal';
    const existingModal = document.getElementById(modalId);
    if (existingModal) existingModal.remove();

    let itemsTableRows = items.length > 0 ? items.map((item, idx) => {
        const prod = db.productos.find(p => p['ID_ Producto'] === item.ID_Producto);
        const desc = prod ? prod.Descripcion : (item.ID_Producto || 'Repuesto / Insumo');
        const code = prod ? (prod['ID_ Producto'] || prod.Codigo || '') : '';
        const qty = parseFloat(item.Cantidad || 0);
        const cost = parseFloat(item.Precio_Costo || 0);
        const subtotal = qty * cost;
        return `
            <tr style="border-bottom:1px solid var(--border-color);">
                <td style="padding:0.65rem; text-align:center; color:var(--text-muted); font-size:0.8rem;">${idx + 1}</td>
                <td style="padding:0.65rem;">
                    <strong style="color:var(--text-primary); font-size:0.9rem;">${escapeHtml(desc)}</strong>
                    ${code ? `<div style="font-size:0.75rem; color:var(--text-muted);">Cód: ${escapeHtml(code)}</div>` : ''}
                </td>
                <td style="padding:0.65rem; text-align:center; font-weight:700;">${qty}</td>
                <td style="padding:0.65rem; text-align:right; font-weight:600;">$ ${cost.toFixed(2)}</td>
                <td style="padding:0.65rem; text-align:right; font-weight:700; color:var(--cyan);">$ ${subtotal.toFixed(2)}</td>
            </tr>
        `;
    }).join('') : `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:1rem;">No se encontraron repuestos desglosados en esta compra.</td></tr>`;

    let abonosTableRows = abonos.length > 0 ? abonos.map(a => `
        <tr style="border-bottom:1px solid var(--border-color); font-size:0.82rem;">
            <td style="padding:0.5rem;">${a.Fecha_Abono || 'N/A'}</td>
            <td style="padding:0.5rem;"><span class="badge-tag badge-info">${escapeHtml(a.Forma_Pago || 'EFECTIVO')}</span></td>
            <td style="padding:0.5rem; color:var(--text-secondary);">${escapeHtml(a.Notas || 'Abono registrado')}</td>
            <td style="padding:0.5rem; text-align:right; font-weight:700; color:var(--success);">$ ${parseFloat(a.Monto_Abono || 0).toFixed(2)}</td>
        </tr>
    `).join('') : `<tr><td colspan="4" style="text-align:center; color:var(--text-muted); padding:1rem; font-size:0.8rem;">No se han registrado abonos a esta compra.</td></tr>`;

    const totalAmount = parseFloat(comp.Monto_Total || 0);
    const netAmount = comp.Monto_Neto !== undefined ? parseFloat(comp.Monto_Neto) : (totalAmount / 1.13);
    const ivaAmount = comp.Monto_IVA !== undefined ? parseFloat(comp.Monto_IVA) : (totalAmount - netAmount);
    const pendingBalance = parseFloat(comp.Saldo_Pendiente || 0);

    const modalHtml = `
        <div class="modal" id="${modalId}" style="display:flex; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.75); z-index:99999; justify-content:center; align-items:center; backdrop-filter:blur(4px);">
            <div class="modal-content glass-card" style="max-width:780px; width:94%; max-height:90vh; overflow-y:auto; padding:1.75rem; border:1px solid var(--border-color); border-radius:12px; background:var(--bg-card); color:var(--text-primary); box-shadow:0 20px 60px rgba(0,0,0,0.5);">
                <!-- Header -->
                <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:1px solid var(--border-color); padding-bottom:1rem; margin-bottom:1.25rem;">
                    <div>
                        <div style="display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap;">
                            <span class="badge-tag badge-primary" style="font-weight:700; font-size:0.75rem;">${dteTypeNames[comp.Tipo_DTE] || comp.Tipo_DTE || 'COMPRA'}</span>
                            <h3 style="margin:0; font-size:1.25rem; font-weight:800; color:var(--text-primary);">Factura N° ${escapeHtml(comp.Num_Factura || 'S/N')}</h3>
                            <span class="badge-tag ${comp.Estado_Pago === 'PAGADO' ? 'badge-success' : 'badge-warning'}">${escapeHtml(comp.Estado_Pago || 'PENDIENTE')}</span>
                        </div>
                        <div style="font-size:0.8rem; color:var(--text-secondary); margin-top:0.3rem;">
                            ID Compra: <code>${escapeHtml(comp.ID_Compra)}</code>
                            ${comp.Num_Control ? ` | Ctrl: <code style="color:var(--cyan);">${escapeHtml(comp.Num_Control)}</code>` : ''}
                        </div>
                    </div>
                    <button id="btn-close-comp-modal-x" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer; padding:0; line-height:1;">&times;</button>
                </div>

                <!-- Info Grid -->
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem; margin-bottom:1.25rem; background:rgba(255,255,255,0.02); padding:1rem; border-radius:8px; border:1px solid var(--border-color); font-size:0.85rem;">
                    <div>
                        <div style="color:var(--primary); font-weight:700; text-transform:uppercase; font-size:0.75rem; margin-bottom:0.4rem;"><i class="fa-solid fa-truck-field"></i> Proveedor</div>
                        <div><strong>${escapeHtml(prov.Nombre)}</strong></div>
                        ${prov.NIT_DUI ? `<div style="color:var(--text-secondary); font-size:0.8rem;">NIT/DUI: ${escapeHtml(prov.NIT_DUI)}</div>` : ''}
                        ${prov.Giro ? `<div style="color:var(--text-secondary); font-size:0.8rem;">Giro: ${escapeHtml(prov.Giro)}</div>` : ''}
                    </div>
                    <div>
                        <div style="color:var(--primary); font-weight:700; text-transform:uppercase; font-size:0.75rem; margin-bottom:0.4rem;"><i class="fa-solid fa-calendar-days"></i> Fechas y Forma de Pago</div>
                        <div>Fecha Compra: <strong>${comp.Fecha_Compra || 'N/A'}</strong></div>
                        ${comp.Fecha_Vencimiento ? `<div>Fecha Vencimiento: <strong style="color:${comp.Estado_Pago === 'PENDIENTE' ? '#f59e0b' : 'inherit'};">${comp.Fecha_Vencimiento}</strong> (${comp.Dias_Credito || 0} días crédito)</div>` : ''}
                        <div>Condición: <strong>${escapeHtml(comp.Condicion || 'CONTADO')}</strong> | Forma de Pago: <strong>${escapeHtml(comp.Forma_Pago || 'EFECTIVO')}</strong></div>
                    </div>
                </div>

                <!-- Items Table -->
                <div style="margin-bottom:1.25rem;">
                    <h4 style="margin:0 0 0.6rem 0; font-size:0.95rem; color:var(--text-primary); display:flex; align-items:center; gap:0.4rem;">
                        <i class="fa-solid fa-boxes-stacked" style="color:var(--primary);"></i> Desglose de Repuestos e Insumos (${items.length})
                    </h4>
                    <div style="overflow-x:auto; border:1px solid var(--border-color); border-radius:8px;">
                        <table style="width:100%; border-collapse:collapse; font-size:0.85rem;">
                            <thead>
                                <tr style="background:rgba(255,255,255,0.03); border-bottom:1px solid var(--border-color); color:var(--text-secondary); text-align:left;">
                                    <th style="padding:0.6rem; text-align:center; width:40px;">#</th>
                                    <th style="padding:0.6rem;">Descripción Repuesto</th>
                                    <th style="padding:0.6rem; text-align:center;">Cant.</th>
                                    <th style="padding:0.6rem; text-align:right;">Precio Costo ($)</th>
                                    <th style="padding:0.6rem; text-align:right;">Subtotal ($)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${itemsTableRows}
                            </tbody>
                        </table>
                    </div>
                </div>

                <!-- Financial Totals Box -->
                <div style="display:flex; justify-content:flex-end; margin-bottom:1.5rem;">
                    <div style="width:320px; background:rgba(255,255,255,0.02); border:1px solid var(--border-color); border-radius:8px; padding:0.85rem 1rem; font-size:0.85rem; display:flex; flex-direction:column; gap:0.4rem;">
                        <div style="display:flex; justify-content:space-between;">
                            <span style="color:var(--text-secondary);">Subtotal Neto:</span>
                            <strong>$ ${netAmount.toFixed(2)}</strong>
                        </div>
                        <div style="display:flex; justify-content:space-between;">
                            <span style="color:var(--text-secondary);">IVA Crédito Fiscal (13%):</span>
                            <strong>$ ${ivaAmount.toFixed(2)}</strong>
                        </div>
                        <div style="display:flex; justify-content:space-between; border-top:1px solid var(--border-color); padding-top:0.4rem; font-size:1.05rem; color:var(--primary); font-weight:800;">
                            <span>Total Factura:</span>
                            <strong>$ ${totalAmount.toFixed(2)}</strong>
                        </div>
                        ${comp.Condicion === 'CREDITO' ? `
                            <div style="display:flex; justify-content:space-between; color:var(--success); margin-top:0.2rem;">
                                <span>Total Abonado:</span>
                                <strong>$ ${totalAbonado.toFixed(2)}</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between; color:${pendingBalance > 0 ? '#ef4444' : 'var(--success)'}; font-weight:800; border-top:1px dashed var(--border-color); padding-top:0.3rem;">
                                <span>Saldo Pendiente:</span>
                                <strong>$ ${pendingBalance.toFixed(2)}</strong>
                            </div>
                        ` : ''}
                    </div>
                </div>

                <!-- Abonos History (If Credit) -->
                ${comp.Condicion === 'CREDITO' ? `
                <div style="margin-bottom:1rem;">
                    <h4 style="margin:0 0 0.6rem 0; font-size:0.9rem; color:var(--text-secondary); display:flex; align-items:center; gap:0.4rem;">
                        <i class="fa-solid fa-clock-rotate-left"></i> Histórico de Abonos Realizados
                    </h4>
                    <div style="overflow-x:auto; border:1px solid var(--border-color); border-radius:8px;">
                        <table style="width:100%; border-collapse:collapse;">
                            <thead>
                                <tr style="background:rgba(255,255,255,0.02); border-bottom:1px solid var(--border-color); color:var(--text-secondary); text-align:left; font-size:0.8rem;">
                                    <th style="padding:0.5rem;">Fecha</th>
                                    <th style="padding:0.5rem;">Forma Pago</th>
                                    <th style="padding:0.5rem;">Notas</th>
                                    <th style="padding:0.5rem; text-align:right;">Monto Abonado ($)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${abonosTableRows}
                            </tbody>
                        </table>
                    </div>
                </div>
                ` : ''}

                <!-- Footer -->
                <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border-color); padding-top:1rem;">
                    <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
                        ${comp.Estado_Pago === 'PENDIENTE' && abonos.length === 0 ? `
                            <button id="btn-edit-from-modal" class="btn btn-secondary" style="background:rgba(67,97,238,0.2); border:1px solid #4361ee; color:#93c5fd; padding:0.5rem 1.25rem; font-weight:700; font-size:0.85rem; cursor:pointer;">
                                <i class="fa-solid fa-pen-to-square" style="color:#60a5fa;"></i> Editar Compra
                            </button>
                        ` : ''}
                        ${comp.Estado_Pago !== 'ANULADA' ? `
                            <button id="btn-annul-from-modal" class="btn btn-secondary" style="background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.4); color:#fca5a5; padding:0.5rem 1.25rem; font-weight:700; font-size:0.85rem; cursor:pointer;">
                                <i class="fa-solid fa-ban" style="color:#ef4444;"></i> Anular Compra
                            </button>
                        ` : `<span style="color:#f87171; font-weight:700; font-size:0.85rem;"><i class="fa-solid fa-ban"></i> ESTA COMPRA SE ENCUENTRA ANULADA</span>`}
                    </div>
                    <button id="btn-close-comp-modal-btn" class="btn btn-secondary" style="padding:0.5rem 1.25rem;">Cerrar</button>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const closeModal = () => {
        const m = document.getElementById(modalId);
        if (m) m.remove();
    };

    document.getElementById('btn-close-comp-modal-x')?.addEventListener('click', closeModal);
    document.getElementById('btn-close-comp-modal-btn')?.addEventListener('click', closeModal);
    document.getElementById('btn-annul-from-modal')?.addEventListener('click', () => annulPurchase(comp.ID_Compra, ctx));
    document.getElementById('btn-edit-from-modal')?.addEventListener('click', () => showEditPurchaseModal(comp, ctx));
}

// Modal to edit an existing pending purchase (products, quantities, unit costs, invoice number, dates)
export function showEditPurchaseModal(comp, ctx) {
    const { db, refresh } = ctx;
    if (!comp) return;

    const hasAbonos = (db.abonos_proveedores || []).some(a => a.ID_Compra === comp.ID_Compra);
    if (comp.Estado_Pago !== 'PENDIENTE' || hasAbonos) {
        showToast("Solo se pueden editar compras en estado PENDIENTE que no tengan abonos ni pagos registrados.", "warning");
        return;
    }

    const modalId = 'edit-purchase-modal';
    const existingModal = document.getElementById(modalId);
    if (existingModal) existingModal.remove();

    // Local clone of items to edit
    let editItems = (comp.Items || []).map(i => ({
        id_producto: i.ID_Producto,
        cant: parseFloat(i.Cantidad || 0),
        precio_costo: parseFloat(i.Precio_Costo || 0)
    }));

    const renderEditItemsRows = () => {
        const tbody = document.getElementById('edit-purchase-items-body');
        if (!tbody) return;

        if (editItems.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1rem; color:var(--text-muted);">Sin repuestos agregados a esta compra.</td></tr>';
            return;
        }

        tbody.innerHTML = safe(editItems.map((item, idx) => {
            const prod = db.productos.find(p => p['ID_ Producto'] === item.id_producto);
            const desc = prod ? prod.Descripcion : item.id_producto;
            const subtotal = item.cant * item.precio_costo;
            return `
                <tr style="border-bottom:1px solid var(--border-color);">
                    <td style="padding:0.5rem;">
                        <strong>${escapeHtml(desc)}</strong>
                    </td>
                    <td style="padding:0.5rem; text-align:center;">
                        <input type="number" class="edit-item-qty" data-idx="${idx}" min="0.01" step="0.01" value="${item.cant}" style="width:75px; padding:0.25rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; text-align:center;">
                    </td>
                    <td style="padding:0.5rem; text-align:right;">
                        <input type="number" class="edit-item-cost" data-idx="${idx}" min="0.01" step="0.01" value="${item.precio_costo.toFixed(2)}" style="width:95px; padding:0.25rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; text-align:right;">
                    </td>
                    <td style="padding:0.5rem; text-align:right; font-weight:700; color:var(--cyan);">
                        $ ${subtotal.toFixed(2)}
                    </td>
                    <td style="padding:0.5rem; text-align:center;">
                        <button type="button" class="btn-delete-edit-item" data-idx="${idx}" style="background:none; border:none; color:#ef4444; cursor:pointer; font-size:1.1rem; line-height:1;" title="Eliminar ítem">&times;</button>
                    </td>
                </tr>
            `;
        }).join(''));

        // Recalculate totals
        let netSum = editItems.reduce((sum, i) => sum + (i.cant * i.precio_costo), 0);
        const netAmount = parseFloat(netSum.toFixed(2));
        const hasIva = comp.Tipo_DTE === 'CCF' || comp.Tipo_DTE === 'FAC';
        const ivaAmount = hasIva ? parseFloat((netSum * 0.13).toFixed(2)) : 0;
        const totalAmount = parseFloat((netAmount + ivaAmount).toFixed(2));

        const netElem = document.getElementById('edit-pur-net');
        const ivaElem = document.getElementById('edit-pur-iva');
        const totalElem = document.getElementById('edit-pur-total');
        if (netElem) netElem.textContent = `$ ${netAmount.toFixed(2)}`;
        if (ivaElem) ivaElem.textContent = `$ ${ivaAmount.toFixed(2)}`;
        if (totalElem) totalElem.textContent = `$ ${totalAmount.toFixed(2)}`;

        // Attach inline edit events
        tbody.querySelectorAll('.edit-item-qty').forEach(inp => {
            inp.oninput = (e) => {
                const idx = parseInt(e.target.getAttribute('data-idx'));
                const val = parseFloat(e.target.value) || 0;
                if (editItems[idx]) editItems[idx].cant = val;
                renderEditItemsRows();
            };
        });
        tbody.querySelectorAll('.edit-item-cost').forEach(inp => {
            inp.oninput = (e) => {
                const idx = parseInt(e.target.getAttribute('data-idx'));
                const val = parseFloat(e.target.value) || 0;
                if (editItems[idx]) editItems[idx].precio_costo = val;
                renderEditItemsRows();
            };
        });
        tbody.querySelectorAll('.btn-delete-edit-item').forEach(btn => {
            btn.onclick = () => {
                const idx = parseInt(btn.getAttribute('data-idx'));
                editItems.splice(idx, 1);
                renderEditItemsRows();
            };
        });
    };

    const modalHtml = `
        <div class="modal" id="${modalId}" style="display:flex; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.75); z-index:99999; justify-content:center; align-items:center; backdrop-filter:blur(4px);">
            <div class="modal-content glass-card" style="max-width:780px; width:94%; max-height:90vh; overflow-y:auto; padding:1.75rem; border:1px solid var(--border-color); border-radius:12px; background:var(--bg-card); color:var(--text-primary); box-shadow:0 20px 60px rgba(0,0,0,0.5);">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem; margin-bottom:1.25rem;">
                    <h3 style="margin:0;"><i class="fa-solid fa-pen-to-square" style="color:var(--primary);"></i> Editar Compra Pendiente</h3>
                    <button id="btn-close-edit-modal-x" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                </div>

                <form id="form-edit-purchase" style="display:flex; flex-direction:column; gap:1.25rem;">
                    <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem; background:rgba(255,255,255,0.02); padding:1rem; border-radius:8px; border:1px solid var(--border-color);">
                        <div>
                            <label style="display:block; font-size:0.75rem; color:var(--text-secondary); font-weight:600; margin-bottom:0.25rem;">Proveedor</label>
                            <select id="edit-pur-prov" required style="width:100%; height:36px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem;">
                                ${safe(db.proveedores.map(p => `<option value="${p.ID_Proveedor}" ${p.ID_Proveedor === comp.ID_Proveedor ? 'selected' : ''}>${escapeHtml(p.Nombre)}</option>`).join(''))}
                            </select>
                        </div>
                        <div>
                            <label style="display:block; font-size:0.75rem; color:var(--text-secondary); font-weight:600; margin-bottom:0.25rem;">N° Factura / Documento</label>
                            <input type="text" id="edit-pur-num-doc" required value="${escapeHtml(comp.Num_Factura || '')}" style="width:100%; height:36px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; padding:0.4rem 0.6rem;">
                        </div>
                        <div>
                            <label style="display:block; font-size:0.75rem; color:var(--text-secondary); font-weight:600; margin-bottom:0.25rem;">N° Control / DTE</label>
                            <input type="text" id="edit-pur-num-control" value="${escapeHtml(comp.Num_Control || '')}" placeholder="Opcional" style="width:100%; height:36px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; padding:0.4rem 0.6rem;">
                        </div>
                        <div>
                            <label style="display:block; font-size:0.75rem; color:var(--text-secondary); font-weight:600; margin-bottom:0.25rem;">Fecha Compra</label>
                            <input type="date" id="edit-pur-date" required value="${comp.Fecha_Compra || new Date().toISOString().split('T')[0]}" style="width:100%; height:36px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; padding:0.4rem 0.6rem;">
                        </div>
                        <div>
                            <label style="display:block; font-size:0.75rem; color:var(--text-secondary); font-weight:600; margin-bottom:0.25rem;">Condición de Pago</label>
                            <select id="edit-pur-condicion" style="width:100%; height:36px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem;">
                                <option value="CREDITO" ${comp.Condicion === 'CREDITO' ? 'selected' : ''}>Crédito</option>
                                <option value="CONTADO" ${comp.Condicion === 'CONTADO' ? 'selected' : ''}>Contado</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block; font-size:0.75rem; color:var(--text-secondary); font-weight:600; margin-bottom:0.25rem;">Tipo DTE</label>
                            <select id="edit-pur-tipo-dte" style="width:100%; height:36px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem;">
                                <option value="CCF" ${comp.Tipo_DTE === 'CCF' ? 'selected' : ''}>Crédito Fiscal (CCF)</option>
                                <option value="FAC" ${comp.Tipo_DTE === 'FAC' ? 'selected' : ''}>Factura Consumidor (FAC)</option>
                                <option value="FSE" ${comp.Tipo_DTE === 'FSE' ? 'selected' : ''}>Factura Sujeto Excluido (FSE)</option>
                            </select>
                        </div>
                    </div>

                    <!-- Add Product Row -->
                    <div style="display:flex; gap:0.5rem; align-items:flex-end; background:rgba(255,255,255,0.02); padding:0.75rem 1rem; border-radius:8px; border:1px solid var(--border-color);">
                        <div style="flex:1;">
                            <label style="display:block; font-size:0.75rem; color:var(--text-secondary); font-weight:600; margin-bottom:0.25rem;">Agregar Producto del Catálogo</label>
                            <select id="edit-add-prod-select" style="width:100%; height:34px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem;">
                                <option value="">-- Seleccionar Repuesto / Insumo --</option>
                                ${safe(db.productos.map(p => {
                                    const cost = parseFloat((p['Precio Compra'] !== undefined && p['Precio Compra'] !== null && p['Precio Compra'] !== '') ? p['Precio Compra'] : (p['Precio Costo'] || p.Costo || 0));
                                    return `<option value="${p['ID_ Producto']}" data-cost="${cost}">${escapeHtml(p.Descripcion)} (Costo: $ ${cost.toFixed(2)})</option>`;
                                }).join(''))}
                            </select>
                        </div>
                        <div style="width:80px;">
                            <label style="display:block; font-size:0.75rem; color:var(--text-secondary); font-weight:600; margin-bottom:0.25rem;">Cant.</label>
                            <input type="number" id="edit-add-prod-qty" value="1" min="1" step="1" style="width:100%; height:34px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; padding:0.2rem 0.4rem; text-align:center;">
                        </div>
                        <div style="width:110px;">
                            <label style="display:block; font-size:0.75rem; color:var(--text-secondary); font-weight:600; margin-bottom:0.25rem;">P. Costo ($)</label>
                            <input type="number" id="edit-add-prod-cost" step="0.01" min="0" placeholder="0.00" style="width:100%; height:34px; background:var(--bg-input); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; padding:0.2rem 0.4rem; text-align:right;">
                        </div>
                        <button type="button" id="btn-edit-add-prod" class="btn btn-secondary" style="height:34px; padding:0 0.8rem; font-size:0.8rem; border-color:var(--primary); color:var(--primary);"><i class="fa-solid fa-plus"></i> Agregar</button>
                    </div>

                    <!-- Editable Table -->
                    <div style="overflow-x:auto; border:1px solid var(--border-color); border-radius:8px;">
                        <table style="width:100%; border-collapse:collapse; font-size:0.85rem;">
                            <thead>
                                <tr style="background:rgba(255,255,255,0.03); border-bottom:1px solid var(--border-color); color:var(--text-secondary); text-align:left;">
                                    <th style="padding:0.6rem;">Descripción Repuesto</th>
                                    <th style="padding:0.6rem; text-align:center; width:95px;">Cant.</th>
                                    <th style="padding:0.6rem; text-align:right; width:115px;">P. Costo ($)</th>
                                    <th style="padding:0.6rem; text-align:right; width:115px;">Subtotal ($)</th>
                                    <th style="padding:0.6rem; text-align:center; width:50px;">Acción</th>
                                </tr>
                            </thead>
                            <tbody id="edit-purchase-items-body">
                            </tbody>
                        </table>
                    </div>

                    <!-- Totals Summary -->
                    <div style="display:flex; justify-content:flex-end;">
                        <div style="width:300px; background:rgba(255,255,255,0.02); border:1px solid var(--border-color); border-radius:8px; padding:0.85rem 1rem; font-size:0.85rem; display:flex; flex-direction:column; gap:0.4rem;">
                            <div style="display:flex; justify-content:space-between;">
                                <span style="color:var(--text-secondary);">Subtotal Neto:</span>
                                <strong id="edit-pur-net">$ 0.00</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between;">
                                <span style="color:var(--text-secondary);">IVA (13%):</span>
                                <strong id="edit-pur-iva">$ 0.00</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between; border-top:1px solid var(--border-color); padding-top:0.4rem; font-size:1.05rem; color:var(--primary); font-weight:800;">
                                <span>Total Factura / Deuda:</span>
                                <strong id="edit-pur-total">$ 0.00</strong>
                            </div>
                        </div>
                    </div>

                    <div style="display:flex; justify-content:flex-end; gap:0.75rem; border-top:1px solid var(--border-color); padding-top:1rem; margin-top:0.5rem;">
                        <button type="button" class="btn btn-secondary" id="btn-cancel-edit-purchase">Cancelar</button>
                        <button type="submit" class="btn btn-primary" style="padding:0.5rem 1.5rem; font-weight:700;"><i class="fa-solid fa-floppy-disk"></i> Guardar Cambios</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const closeEditModal = () => {
        const m = document.getElementById(modalId);
        if (m) m.remove();
    };

    document.getElementById('btn-close-edit-modal-x')?.addEventListener('click', closeEditModal);
    document.getElementById('btn-cancel-edit-purchase')?.addEventListener('click', closeEditModal);

    // Select product change updates cost input
    const prodSelect = document.getElementById('edit-add-prod-select');
    const prodCostInput = document.getElementById('edit-add-prod-cost');
    if (prodSelect && prodCostInput) {
        prodSelect.onchange = () => {
            const opt = prodSelect.options[prodSelect.selectedIndex];
            const cost = opt ? parseFloat(opt.getAttribute('data-cost') || 0) : 0;
            prodCostInput.value = cost > 0 ? cost.toFixed(2) : '';
        };
    }

    // Add product to edit list
    document.getElementById('btn-edit-add-prod')?.addEventListener('click', () => {
        const pId = prodSelect.value;
        if (!pId) {
            showToast("Seleccione un repuesto del catálogo", "warning");
            return;
        }
        const qty = parseFloat(document.getElementById('edit-add-prod-qty').value) || 1;
        const cost = parseFloat(prodCostInput.value) || 0;

        const existingIdx = editItems.findIndex(i => i.id_producto === pId);
        if (existingIdx >= 0) {
            editItems[existingIdx].cant += qty;
            if (cost > 0) editItems[existingIdx].precio_costo = cost;
        } else {
            editItems.push({
                id_producto: pId,
                cant: qty,
                precio_costo: cost
            });
        }
        renderEditItemsRows();
        prodSelect.value = '';
        prodCostInput.value = '';
    });

    // Initial items render
    renderEditItemsRows();

    // Submit form handler
    document.getElementById('form-edit-purchase').onsubmit = (e) => {
        e.preventDefault();

        if (editItems.length === 0) {
            showToast("La compra debe incluir al menos un repuesto o producto.", "warning");
            return;
        }

        const newProvId = document.getElementById('edit-pur-prov').value;
        const newNumFact = document.getElementById('edit-pur-num-doc').value.trim();
        const newNumControl = document.getElementById('edit-pur-num-control').value.trim();
        const newDate = document.getElementById('edit-pur-date').value;
        const newCondicion = document.getElementById('edit-pur-condicion').value;
        const newTipoDte = document.getElementById('edit-pur-tipo-dte').value;

        const prov = db.proveedores.find(p => p.ID_Proveedor === newProvId) || { Nombre: 'Proveedor S.A.', Dias_Credito: 0 };

        // 1. Revert Old Stock for items in comp.Items
        (comp.Items || []).forEach(oldItem => {
            const prod = db.productos.find(p => p['ID_ Producto'] === oldItem.ID_Producto);
            if (prod && !prod.Consumible) {
                const oldQty = parseFloat(oldItem.Cantidad || 0);
                prod.Minimos = Math.max(0, (prod.Minimos || 0) - oldQty);
            }
        });

        // 2. Apply New Stock & Cost for new items
        let netSum = 0;
        const costChanges = [];
        const newMappedItems = editItems.map(item => {
            const qty = parseFloat(item.cant || 0);
            const cost = parseFloat(item.precio_costo || 0);
            netSum += qty * cost;

            const prod = db.productos.find(p => p['ID_ Producto'] === item.id_producto);
            if (prod && !prod.Consumible) {
                prod.Minimos = (prod.Minimos || 0) + qty;
                costChanges.push({ prod, oldCost: parseFloat(prod['Precio Compra'] || 0), newCost: cost });
                prod['Precio Compra'] = cost;

                // Kardex adjustment entry
                db['29 Movs de Inventario'] = db['29 Movs de Inventario'] || [];
                db['29 Movs de Inventario'].unshift({
                    id_Mov: 'MOVIN-CS-' + Math.floor(Date.now() / 1000).toString().substring(3),
                    id_producto: item.id_producto,
                    descripcion: prod.Descripcion,
                    Cant_Mov: qty,
                    'Fecha Mov': Date.now(),
                    Tipo: 'ENTRADA',
                    'Valor ($)': cost,
                    Observacion: `Edición Factura Compra ${newNumFact} (${prov.Nombre})`
                });
            }

            return {
                ID_Producto: item.id_producto,
                Cantidad: qty,
                Precio_Costo: cost
            };
        });

        const roundedNet = parseFloat(netSum.toFixed(2));
        const hasIva = newTipoDte === 'CCF' || newTipoDte === 'FAC';
        const roundedIva = hasIva ? parseFloat((netSum * 0.13).toFixed(2)) : 0;
        const roundedTotal = parseFloat((roundedNet + roundedIva).toFixed(2));

        // Calculate due date for credit
        const creditDays = parseInt(prov.Dias_Credito || 0);
        let dueDate = newDate;
        if (newCondicion === 'CREDITO' && creditDays > 0) {
            const compDateObj = new Date(newDate + 'T00:00:00');
            compDateObj.setDate(compDateObj.getDate() + creditDays);
            const y = compDateObj.getFullYear();
            const m = String(compDateObj.getMonth() + 1).padStart(2, '0');
            const d = String(compDateObj.getDate()).padStart(2, '0');
            dueDate = `${y}-${m}-${d}`;
        }

        // Update comp object
        comp.ID_Proveedor = newProvId;
        comp.Num_Factura = newNumFact;
        comp.Num_Control = newNumControl;
        comp.Fecha_Compra = newDate;
        comp.Fecha_Vencimiento = dueDate;
        comp.Dias_Credito = creditDays;
        comp.Condicion = newCondicion;
        comp.Tipo_DTE = newTipoDte;
        comp.Monto_Neto = roundedNet;
        comp.Monto_IVA = roundedIva;
        comp.Monto_Total = roundedTotal;
        comp.Saldo_Pendiente = roundedTotal;
        comp.Items = newMappedItems;

        saveDatabase(db);
        showToast(`Compra N° ${newNumFact} actualizada con éxito. Stock e inventario ajustados en Kárdex.`, "success");

        closeEditModal();
        const detailModal = document.getElementById('purchase-detail-modal');
        if (detailModal) detailModal.remove();

        refresh();
        suggestPriceUpdates(costChanges, ctx);
    };
}

// Function to annul a purchase, set status ANULADA, clear debt balance, and revert Kardex stock
export function annulPurchase(purchaseId, ctx) {
    const { db, refresh } = ctx;
    const comp = db.compras.find(c => c.ID_Compra === purchaseId);
    if (!comp) return;

    if (comp.Estado_Pago === 'ANULADA') {
        showToast("Esta compra ya se encuentra anulada.", "warning");
        return;
    }

    const prov = db.proveedores.find(p => p.ID_Proveedor === comp.ID_Proveedor) || { Nombre: 'Proveedor S.A.' };
    const numDoc = comp.Num_Factura || comp.ID_Compra;

    if (!confirm(`¿Está seguro de ANULAR la factura de compra N° ${numDoc} (${prov.Nombre})?\n\nEsta acción:\n1. Revertirá la cantidad ingresada de los repuestos en el Kárdex de Inventario.\n2. Pondrá el estado de la compra como ANULADA y su saldo pendiente en $0.00.`)) {
        return;
    }

    // 1. Update purchase state and clear balance
    comp.Estado_Pago = 'ANULADA';
    comp.Saldo_Pendiente = 0;
    
    db.audit_logs = db.audit_logs || [];
    const activeUser = typeof getActiveUser === 'function' ? (getActiveUser() || {}) : {};
    db.audit_logs.push({
        fecha: new Date().toISOString(),
        usuario: activeUser.Nombre || activeUser.id || 'Desconocido',
        documento_id: purchaseId,
        tipo: 'compra',
        razon: 'Anulación manual de compra'
    });

    // 2. Revert Stock in Inventory & Add Output movement to Kardex
    const dteLabelMap = { CCF: 'CCF', FAC: 'Factura', FSE: 'FSE', NC: 'Nota de Crédito' };
    const dteLabel = dteLabelMap[comp.Tipo_DTE] || comp.Tipo_DTE || 'Factura';

    (comp.Items || []).forEach(item => {
        const prod = db.productos.find(p => p['ID_ Producto'] === item.ID_Producto);
        if (prod && !prod.Consumible) {
            const qty = parseFloat(item.Cantidad || 0);
            if (qty > 0) {
                // Revert stock (subtract quantity that was added by this purchase, max min 0)
                prod.Minimos = Math.max(0, (prod.Minimos || 0) - qty);

                // Register Kardex SALIDA (reversal movement)
                db['29 Movs de Inventario'] = db['29 Movs de Inventario'] || [];
                db['29 Movs de Inventario'].unshift({
                    id_Mov: 'MOVIN-CS-' + Math.floor(Date.now() / 1000).toString().substring(3),
                    id_producto: item.ID_Producto,
                    descripcion: prod.Descripcion,
                    Cant_Mov: qty,
                    'Fecha Mov': Date.now(),
                    Tipo: 'SALIDA',
                    'Valor ($)': item.Precio_Costo || 0,
                    Observacion: `Anulación Compra ${dteLabel} ${numDoc} (${prov.Nombre})`
                });
            }
        }
    });

    // 3. Mark associated gastos if any as [ANULADO]
    if (db.gastos) {
        db.gastos.forEach(g => {
            if (g.Concepto && g.Concepto.includes(numDoc) && g.ID_Proveedor === comp.ID_Proveedor) {
                g.Concepto = `[ANULADO] ${g.Concepto}`;
                g['Monto Total'] = 0;
            }
        });
    }

    saveDatabase(db);
    showToast(`Compra N° ${numDoc} anulada con éxito. Stock e inventario revertidos en Kárdex.`, "success");

    // Close detail modal if open
    const detailModal = document.getElementById('purchase-detail-modal');
    if (detailModal) detailModal.remove();

    refresh();
}
