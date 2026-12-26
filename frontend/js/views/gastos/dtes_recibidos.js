import {
    getDatabase,
    saveDatabase,
    getActiveUser
} from '../../../app.js?v=101';
import {
    showToast,
    escapeHtml
} from '../../utils.js?v=72';

export function renderDtesRecibidosTab(parent, ctx = {}) {
    const workshopUid = localStorage.getItem('mecanic_os_workshop_uid');
    if (!workshopUid) {
        parent.innerHTML = `<div style="text-align:center; padding:3rem; color:var(--text-muted);">Debe iniciar sesión para ver los DTEs recibidos.</div>`;
        return;
    }

    parent.innerHTML = html`
        <div class="glass-card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                <div>
                    <h3 style="margin:0;"><i class="fa-solid fa-envelope-open-text" style="color:var(--primary); margin-right:0.5rem;"></i>Bandeja de DTEs Recibidos (Gmail)</h3>
                    <p style="color:var(--text-secondary); font-size:0.85rem; margin-top:0.25rem;">Facturas de proveedores procesadas automáticamente desde tu correo.</p>
                </div>
                <button id="btn-refresh-dtes" class="btn btn-secondary" style="padding:0.5rem 1rem; font-size:0.85rem;"><i class="fa-solid fa-rotate"></i> Actualizar</button>
            </div>
            
            <div class="table-container">
                <table id="dtes-recibidos-table">
                    <thead>
                        <tr>
                            <th>Fecha</th>
                            <th>Proveedor / Emisor</th>
                            <th>N° Documento (DTE)</th>
                            <th>Monto Total</th>
                            <th>Estado</th>
                            <th style="text-align:right;">Acción</th>
                        </tr>
                    </thead>
                    <tbody id="dtes-recibidos-tbody">
                        <tr><td colspan="6" style="text-align:center; color:var(--text-muted)"><i class="fa-solid fa-circle-notch fa-spin"></i> Cargando facturas...</td></tr>
                    </tbody>
                </table>
            </div>
        </div>
    `;

    const tbody = document.getElementById('dtes-recibidos-tbody');
    const refreshBtn = document.getElementById('btn-refresh-dtes');

    const dbFirestore = firebase.firestore();

    const loadDtes = () => {
        if (!tbody) return;
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted)"><i class="fa-solid fa-circle-notch fa-spin"></i> Cargando facturas...</td></tr>`;
        dbFirestore.collection("workshops").doc(workshopUid).collection("dte_recibidos")
            .orderBy("createdAt", "desc")
            .get()
            .then(snapshot => {
                if (snapshot.empty) {
                    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted)">No se han recibido facturas electrónicas en tu correo aún.</td></tr>`;
                    return;
                }
                
                let htmlContent = '';
                snapshot.forEach(doc => {
                    const dte = doc.data();
                    const statusText = dte.estado === 'pendiente_aplicar' ? 
                        '<span class="badge" style="background:#eab308; color:#fff; padding:0.25rem 0.5rem; border-radius:4px; font-size:0.75rem; font-weight:600;">Pendiente de aplicar</span>' : 
                        '<span class="badge" style="background:#22c55e; color:#fff; padding:0.25rem 0.5rem; border-radius:4px; font-size:0.75rem; font-weight:600;">Aplicado</span>';
                    
                    const actionBtn = dte.estado === 'pendiente_aplicar' ?
                        `<button class="btn btn-primary btn-sm btn-apply-dte" data-id="${doc.id}" style="padding:0.35rem 0.75rem; font-size:0.8rem; font-weight:600;"><i class="fa-solid fa-gear"></i> Procesar</button>` :
                        `<button class="btn btn-secondary btn-sm" disabled style="padding:0.35rem 0.75rem; font-size:0.8rem;"><i class="fa-solid fa-check"></i> Importado</button>`;

                    const deleteBtn = `<button class="btn btn-danger btn-sm btn-delete-dte" data-id="${doc.id}" title="Eliminar DTE" style="padding:0.35rem 0.6rem; font-size:0.8rem; margin-left:0.35rem; background:#ef4444; color:#fff; border:none; border-radius:4px; cursor:pointer;"><i class="fa-solid fa-trash"></i></button>`;

                    htmlContent += `
                        <tr>
                            <td>${escapeHtml(dte.fecha)}</td>
                            <td><strong>${escapeHtml(dte.emisor)}</strong><br><small style="color:var(--text-muted);">${escapeHtml(dte.nitEmisor || '')}</small></td>
                            <td>
                                <code style="background:rgba(255,255,255,0.05); padding:0.2rem 0.4rem; border-radius:4px; font-size:0.85rem;">${escapeHtml(dte.numeroDte)}</code>
                                ${dte.tipoDocumento ? `<br><small style="color:var(--cyan); font-weight:500; font-size:0.75rem;">${escapeHtml(dte.tipoDocumento)}</small>` : ''}
                            </td>
                            <td><strong>$${parseFloat(dte.monto || 0).toFixed(2)}</strong></td>
                            <td>${statusText}</td>
                            <td style="text-align:right;">${actionBtn}${deleteBtn}</td>
                        </tr>
                    `;
                });
                tbody.innerHTML = htmlContent;

                // Bind click to apply
                tbody.querySelectorAll('.btn-apply-dte').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const dteId = btn.getAttribute('data-id');
                        const matchedDoc = snapshot.docs.find(d => d.id === dteId);
                        if (matchedDoc) {
                            openApplyDteModal(matchedDoc.data(), ctx);
                        }
                    });
                });

                // Bind click to delete
                tbody.querySelectorAll('.btn-delete-dte').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const dteId = btn.getAttribute('data-id');
                        const matchedDoc = snapshot.docs.find(d => d.id === dteId);
                        if (!matchedDoc) return;
                        const dteData = matchedDoc.data();
                        const dteNum = dteData.numeroDte || dteId;
                        const emisor = dteData.emisor || 'Proveedor';

                        if (confirm(`¿Está seguro de anular este DTE recibido (${dteNum} - ${emisor}) de la bandeja?`)) {
                            dbFirestore.collection("workshops").doc(workshopUid).collection("dte_recibidos").doc(dteId).update({ estado: 'anulado' })
                                .then(() => {
                                    const db = typeof getDatabase === 'function' ? getDatabase() : null;
                                    if (db) {
                                        db.audit_logs = db.audit_logs || [];
                                        const activeUser = typeof getActiveUser === 'function' ? (getActiveUser() || {}) : {};
                                        db.audit_logs.push({
                                            fecha: new Date().toISOString(),
                                            usuario: activeUser.Nombre || activeUser.id || 'Desconocido',
                                            documento_id: dteId,
                                            tipo: 'compra',
                                            razon: 'Anulación manual DTE recibido'
                                        });
                                        if (typeof saveDatabase === 'function') saveDatabase(db);
                                    }
                                    loadDtes();
                                })
                                .catch(err => {
                                    console.error("Error al anular DTE:", err);
                                    alert("Error al anular el DTE: " + err.message);
                                });
                        }
                    });
                });
            })
            .catch(error => {
                console.error("Error loading DTEs:", error);
                tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--danger)">Error al cargar facturas: ${escapeHtml(error.message)}</td></tr>`;
            });
    };

    if (refreshBtn) {
        refreshBtn.addEventListener('click', loadDtes);
    }

    loadDtes();
}

export function openApplyDteModal(dte, ctx = {}) {
    const db = getDatabase();
    const modalId = 'apply-dte-modal';
    
    // Remove existing modal if any
    const existing = document.getElementById(modalId);
    if (existing) existing.remove();
    
    // Find matching supplier by name or NIT if possible
    let matchedProvId = '';
    if (dte.nitEmisor) {
        const cleanNit = dte.nitEmisor.replace(/[^0-9]/g, '');
        const found = db.proveedores.find(p => p.NIT_DUI && p.NIT_DUI.replace(/[^0-9]/g, '') === cleanNit);
        if (found) matchedProvId = found.ID_Proveedor;
    }
    if (!matchedProvId && dte.emisor) {
        const found = db.proveedores.find(p => p.Nombre.toLowerCase().includes(dte.emisor.toLowerCase()));
        if (found) matchedProvId = found.ID_Proveedor;
    }

    const modalHtml = html`
        <div id="${modalId}" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6); display:flex; align-items:center; justify-content:center; z-index:9999; backdrop-filter:blur(4px);">
            <div class="glass-card" style="width:750px; max-height:85vh; overflow-y:auto; padding:2rem; border:1px solid var(--border-color); box-shadow:0 20px 40px rgba(0,0,0,0.5);">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem;">
                    <h3 style="margin:0; color:var(--primary);"><i class="fa-solid fa-file-import"></i> Aplicar Factura de Compra DTE</h3>
                    <button id="close-apply-dte-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;"><i class="fa-solid fa-xmark"></i></button>
                </div>
                
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:1rem; margin-bottom:1.5rem; background:rgba(255,255,255,0.02); padding:1rem; border-radius:6px; border:1px solid var(--border-color); font-size:0.9rem;">
                    <div>
                        <span style="color:var(--text-secondary);">Proveedor DTE:</span> <strong>${escapeHtml(dte.emisor)}</strong><br>
                        <span style="color:var(--text-secondary);">NIT Proveedor:</span> <span>${escapeHtml(dte.nitEmisor || 'N/A')}</span>
                    </div>
                    <div>
                        <span style="color:var(--text-secondary);">N° DTE (Sello):</span> <code style="font-size:0.85rem;">${escapeHtml(dte.numeroDte)}</code><br>
                        <span style="color:var(--text-secondary);">Tipo Documento:</span> <span style="font-size:0.85rem; font-weight:600; color:var(--cyan);">${escapeHtml(dte.tipoDocumento || 'DTE')}</span><br>
                        <span style="color:var(--text-secondary);">Monto Total:</span> <strong>$${parseFloat(dte.monto || 0).toFixed(2)}</strong>
                    </div>
                </div>

                <div style="display:flex; flex-direction:column; gap:1.25rem;">
                    <div class="form-row" style="display:grid; grid-template-columns:1fr 1.5fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label style="font-size:0.85rem; font-weight:600; color:var(--text-secondary); margin-bottom:0.35rem; display:block;">Tipo de DTE</label>
                            <select id="apply-dte-tipo" style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:38px; width:100%;">
                                <option value="CCF" ${dte.tipoDte === '03' || (dte.tipoDocumento && dte.tipoDocumento.toLowerCase().includes('crédito')) ? 'selected' : ''}>Crédito Fiscal (CCF)</option>
                                <option value="FAC" ${dte.tipoDte === '01' || (dte.tipoDocumento && dte.tipoDocumento.toLowerCase().includes('factura')) ? 'selected' : ''}>Factura Consumidor (FAC)</option>
                                <option value="FSE" ${dte.tipoDte === '14' || (dte.tipoDocumento && dte.tipoDocumento.toLowerCase().includes('excluido')) ? 'selected' : ''}>Sujeto Excluido (FSE)</option>
                                <option value="NC" ${dte.tipoDte === '05' || (dte.tipoDocumento && dte.tipoDocumento.toLowerCase().includes('nota')) ? 'selected' : ''}>Nota de Crédito (NC)</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label style="font-size:0.85rem; font-weight:600; color:var(--text-secondary); margin-bottom:0.35rem; display:block;">Asociar a Proveedor Local</label>
                            <select id="apply-dte-prov" required style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:38px; width:100%;">
                                <option value="">-- Seleccionar o Crear Nuevo --</option>
                                ${safe(db.proveedores.map(p => `<option value="${p.ID_Proveedor}" ${p.ID_Proveedor === matchedProvId ? 'selected' : ''}>${escapeHtml(p.Nombre)}</option>`).join(''))}
                            </select>
                        </div>
                        <div class="form-group">
                            <label style="font-size:0.85rem; font-weight:600; color:var(--text-secondary); margin-bottom:0.35rem; display:block;">Fecha del DTE</label>
                            <input type="date" id="apply-dte-fecha" value="${dte.fecha || new Date().toISOString().split('T')[0]}" style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:38px; width:100%; padding:0 0.5rem;">
                        </div>
                    </div>

                    <div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label style="font-size:0.85rem; font-weight:600; color:var(--text-secondary); margin-bottom:0.35rem; display:block;">Condición de Pago</label>
                            <select id="apply-dte-condicion" style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:38px; width:100%;">
                                <option value="CONTADO" selected>Contado (Pagado ya)</option>
                                <option value="CREDITO">Crédito (Cuenta x Pagar)</option>
                            </select>
                        </div>
                        <div class="form-group" id="apply-dte-forma-pago-wrapper">
                            <label style="font-size:0.85rem; font-weight:600; color:var(--text-secondary); margin-bottom:0.35rem; display:block;">Forma de Pago (Contado)</label>
                            <select id="apply-dte-forma-pago" style="background:var(--bg-input); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; height:38px; width:100%;">
                                <option value="EFECTIVO" selected>💵 Efectivo (Caja Chica)</option>
                                <option value="TRANSFERENCIA">🏦 Transferencia Bancaria</option>
                                <option value="CHEQUE">📜 Cheque</option>
                                <option value="TARJETA">💳 Tarjeta de Débito/Crédito</option>
                            </select>
                        </div>
                    </div>

                    <div style="border-top:1px solid var(--border-color); padding-top:1rem;">
                        <h4 style="margin-bottom:0.75rem; color:var(--text-primary); font-size:0.95rem;">Mapeo de Productos al Inventario</h4>
                        <div class="table-container" style="max-height:280px; overflow-y:visible;">
                            <table style="width:100%; font-size:0.85rem;">
                                <thead>
                                    <tr>
                                        <th>Item de la Factura</th>
                                        <th style="width:60px;">Cant.</th>
                                        <th style="width:90px;">Costo Unit.</th>
                                        <th style="width:340px;">Asociar con Producto del Taller</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${safe(dte.items.map((item, idx) => {
                                        // Try to find matching product in database by description match
                                        const matchedProd = db.productos.find(p => p.Descripcion && p.Descripcion.toLowerCase().includes(item.descripcion.toLowerCase()));
                                        
                                        const defaultActionVal = matchedProd ? matchedProd['ID_ Producto'] : '';
                                        const initialDisplayText = matchedProd ? 
                                            `${matchedProd.Descripcion} (Stock: ${matchedProd.Minimos || 0})` : 
                                            '-- Seleccionar o Buscar Repuesto --';

                                        return `
                                            <tr class="dte-map-row" data-idx="${idx}" data-desc="${escapeHtml(item.descripcion)}" data-cant="${item.cantidad}" data-cost="${item.precioUnitario}">
                                                <td style="font-weight:500;">${escapeHtml(item.descripcion)}</td>
                                                <td>${item.cantidad}</td>
                                                <td>$${parseFloat(item.precioUnitario).toFixed(2)}</td>
                                                <td>
                                                    <div class="dte-prod-wrap" style="position:relative; width:100%;">
                                                        <input type="hidden" class="dte-product-action-input" value="${defaultActionVal}">
                                                        <div style="position:relative;">
                                                            <input type="text" class="dte-prod-input" value="${escapeHtml(initialDisplayText)}" placeholder="🔍 Buscar o seleccionar repuesto..." autocomplete="off" style="width:100%; padding:0.4rem 2rem 0.4rem 0.65rem; background:var(--bg-input); border:1px solid ${defaultActionVal ? 'var(--border-color)' : 'var(--warning, #eab308)'}; border-radius:4px; color:${defaultActionVal ? 'var(--text-primary)' : 'var(--warning, #eab308)'}; font-size:0.82rem; height:34px; font-weight:500;">
                                                            <i class="fa-solid fa-chevron-down" style="position:absolute; right:0.65rem; top:50%; transform:translateY(-50%); font-size:0.75rem; color:var(--text-muted); pointer-events:none;"></i>
                                                        </div>

                                                        <div class="dte-prod-dropdown" style="display:none; position:fixed; background:#faf9f6; border:1.5px solid rgba(40,85,214,0.35); border-radius:18px; box-shadow:0 20px 44px -10px rgba(24,33,50,0.28), inset 0 3px 6px rgba(255,255,255,0.95); z-index:999999; padding:0.45rem; max-height:240px; overflow-y:auto;">
                                                            <div class="dte-prod-results" style="display:flex; flex-direction:column; gap:2px;"></div>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        `;
                                    }).join(''))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div style="display:flex; justify-content:flex-end; gap:1rem; border-top:1px solid var(--border-color); padding-top:1.25rem; margin-top:0.5rem;">
                        <button type="button" class="btn btn-secondary" id="btn-cancel-apply-dte" style="padding:0.6rem 1.25rem;">Cancelar</button>
                        <button type="button" class="btn btn-primary" id="btn-confirm-apply-dte" style="padding:0.6rem 1.5rem;"><i class="fa-solid fa-check"></i> Confirmar e Importar</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const modalEl = document.getElementById(modalId);
    const modalCard = modalEl.querySelector('.glass-card');

    // Close dropdowns when scrolling inside modal card
    if (modalCard) {
        modalCard.addEventListener('scroll', () => {
            document.querySelectorAll('.dte-prod-dropdown').forEach(d => d.style.display = 'none');
        });
    }

    // Bind product search input for each dte-map-row
    document.querySelectorAll('#apply-dte-modal .dte-map-row').forEach(row => {
        const wrap = row.querySelector('.dte-prod-wrap');
        if (!wrap) return;
        
        const hiddenInput = wrap.querySelector('.dte-product-action-input');
        const searchInput = wrap.querySelector('.dte-prod-input');
        const dropdown = wrap.querySelector('.dte-prod-dropdown');
        const resultsDiv = wrap.querySelector('.dte-prod-results');

        const renderDteProdResults = (filter = '') => {
            resultsDiv.innerHTML = '';
            const term = filter.toLowerCase().trim();

            // 1. Special Option: Create New
            const createDiv = document.createElement('div');
            createDiv.style.cssText = `padding:0.55rem 0.7rem; cursor:pointer; font-size:0.82rem; font-weight:700; color:#2855d6; border-bottom:1px solid rgba(154,165,188,0.22); display:flex; align-items:center; gap:0.4rem; border-radius:11px; transition:background 0.15s;`;
            createDiv.innerHTML = `<i class="fa-solid fa-plus-circle"></i> + Crear como nuevo producto`;
            createDiv.addEventListener('mouseover', () => createDiv.style.background = '#edf2ff');
            createDiv.addEventListener('mouseout', () => createDiv.style.background = 'transparent');
            createDiv.addEventListener('click', (e) => {
                e.stopPropagation();
                hiddenInput.value = 'create_new';
                searchInput.value = '+ Crear como nuevo producto';
                searchInput.style.color = 'var(--text-primary)';
                searchInput.style.borderColor = 'var(--border-color)';
                dropdown.style.display = 'none';
            });
            resultsDiv.appendChild(createDiv);

            // 2. Special Option: Ignore
            const ignoreDiv = document.createElement('div');
            ignoreDiv.style.cssText = `padding:0.55rem 0.7rem; cursor:pointer; font-size:0.82rem; font-weight:600; color:#5a667a; border-bottom:1px solid rgba(154,165,188,0.22); display:flex; align-items:center; gap:0.4rem; border-radius:11px; transition:background 0.15s;`;
            ignoreDiv.innerHTML = `<i class="fa-solid fa-ban"></i> Ignorar / No inventariar`;
            ignoreDiv.addEventListener('mouseover', () => ignoreDiv.style.background = '#eef1f7');
            ignoreDiv.addEventListener('mouseout', () => ignoreDiv.style.background = 'transparent');
            ignoreDiv.addEventListener('click', (e) => {
                e.stopPropagation();
                hiddenInput.value = 'ignore';
                searchInput.value = 'Ignorar / No inventariar';
                searchInput.style.color = 'var(--text-primary)';
                searchInput.style.borderColor = 'var(--border-color)';
                dropdown.style.display = 'none';
            });
            resultsDiv.appendChild(ignoreDiv);

            // 3. Filter database products
            const filteredProds = db.productos.filter(p => 
                !term ||
                (p.Descripcion || '').toLowerCase().includes(term) ||
                (p['ID_ Producto'] || '').toLowerCase().includes(term)
            ).slice(0, 25);

            if (filteredProds.length === 0 && term) {
                const noRes = document.createElement('div');
                noRes.style.cssText = `padding:0.6rem; text-align:center; font-size:0.75rem; color:var(--text-muted);`;
                noRes.innerHTML = `No hay repuestos que coincidan con "${escapeHtml(term)}"`;
                resultsDiv.appendChild(noRes);
                return;
            }

            filteredProds.forEach(p => {
                const isSelected = hiddenInput.value === p['ID_ Producto'];
                const div = document.createElement('div');
                div.style.cssText = `padding:0.5rem 0.7rem; cursor:pointer; font-size:0.82rem; border-radius:11px; color:#182132; display:flex; justify-content:space-between; align-items:center; background:${isSelected ? '#e3ebff' : 'transparent'}; transition:background 0.15s; margin-top:2px;`;
                div.addEventListener('mouseover', () => div.style.background = isSelected ? '#dbe5ff' : '#edf2ff');
                div.addEventListener('mouseout', () => div.style.background = isSelected ? '#e3ebff' : 'transparent');

                const pCost = parseFloat((p['Precio Compra'] !== undefined && p['Precio Compra'] !== null && p['Precio Compra'] !== '') ? p['Precio Compra'] : (p['Precio Costo'] || p.Costo || 0));
                div.innerHTML = `
                    <div style="flex:1; min-width:0; margin-right:0.5rem;">
                        <div style="font-weight:600; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(p.Descripcion)}</div>
                        <div style="font-size:0.7rem; color:var(--text-muted);">Stock: <strong style="color:var(--text-primary);">${p.Minimos || 0}</strong> · ID: ${escapeHtml(p['ID_ Producto'])}</div>
                    </div>
                    <div style="text-align:right; font-size:0.75rem; font-weight:700; color:var(--success); flex-shrink:0;">
                        $${pCost.toFixed(2)}
                        <div style="font-size:0.65rem; color:var(--text-muted);">P. Compra</div>
                    </div>
                `;

                div.addEventListener('click', (e) => {
                    e.stopPropagation();
                    hiddenInput.value = p['ID_ Producto'];
                    searchInput.value = `${p.Descripcion} (Stock: ${p.Minimos || 0})`;
                    searchInput.style.color = 'var(--text-primary)';
                    searchInput.style.borderColor = 'var(--border-color)';
                    dropdown.style.display = 'none';
                });

                resultsDiv.appendChild(div);
            });
        };

        const openDropdown = () => {
            document.querySelectorAll('.dte-prod-dropdown').forEach(d => {
                if (d !== dropdown) d.style.display = 'none';
            });

            if (dropdown.parentNode !== document.body) {
                document.body.appendChild(dropdown);
            }

            const rect = searchInput.getBoundingClientRect();
            const margin = 12;
            const gap = 6;
            const width = Math.min(Math.max(rect.width, 320), window.innerWidth - margin * 2);
            let left = rect.left;
            if (left + width > window.innerWidth - margin) {
                left = Math.max(margin, window.innerWidth - margin - width);
            }
            const spaceBelow = window.innerHeight - rect.bottom - margin;
            const spaceAbove = rect.top - margin;
            const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
            const maxH = Math.max(120, Math.min(240, (openUp ? spaceAbove : spaceBelow) - gap));

            dropdown.style.position = 'fixed';
            dropdown.style.width = `${width}px`;
            dropdown.style.left = `${left}px`;
            dropdown.style.maxHeight = `${maxH}px`;
            dropdown.style.display = 'block';

            const curVal = searchInput.value;
            const isPlaceholder = curVal.includes('-- Seleccionar') || curVal.startsWith('+') || curVal.startsWith('Ignorar');
            renderDteProdResults(isPlaceholder ? '' : curVal);

            const actualH = Math.min(dropdown.offsetHeight || maxH, maxH);
            dropdown.style.top = openUp
                ? `${Math.max(margin, rect.top - gap - actualH)}px`
                : `${Math.min(window.innerHeight - margin - 40, rect.bottom + gap)}px`;
        };

        searchInput.addEventListener('click', (e) => {
            e.stopPropagation();
            openDropdown();
            searchInput.select();
        });

        searchInput.addEventListener('focus', () => {
            openDropdown();
            searchInput.select();
        });

        searchInput.addEventListener('input', (e) => {
            e.stopPropagation();
            openDropdown();
            renderDteProdResults(searchInput.value);
        });
    });

    // Document click to close dte dropdowns
    if (!window._dteCloseDropdownListener) {
        window._dteCloseDropdownListener = (e) => {
            document.querySelectorAll('.dte-prod-wrap').forEach(wrap => {
                if (!wrap.contains(e.target)) {
                    const d = wrap.querySelector('.dte-prod-dropdown');
                    if (d) d.style.display = 'none';
                }
            });
        };
        document.addEventListener('click', window._dteCloseDropdownListener);
    }

    // Toggle forma de pago wrapper based on condicion
    const condicionSelect = document.getElementById('apply-dte-condicion');
    const formaPagoWrapper = document.getElementById('apply-dte-forma-pago-wrapper');
    condicionSelect.addEventListener('change', () => {
        if (condicionSelect.value === 'CONTADO') {
            formaPagoWrapper.style.display = 'block';
        } else {
            formaPagoWrapper.style.display = 'none';
        }
    });

    // Close buttons
    const closeModal = () => document.getElementById(modalId).remove();
    document.getElementById('close-apply-dte-modal').addEventListener('click', closeModal);
    document.getElementById('btn-cancel-apply-dte').addEventListener('click', closeModal);

    // Confirm button
    document.getElementById('btn-confirm-apply-dte').addEventListener('click', async () => {
        const confirmBtn = document.getElementById('btn-confirm-apply-dte');
        if (confirmBtn.disabled) return;

        // Validate unselected items
        const dteRows = document.querySelectorAll('.dte-map-row');
        let unselectedCount = 0;
        dteRows.forEach(row => {
            const act = row.querySelector('.dte-product-action-input')?.value;
            if (!act) unselectedCount++;
        });

        if (unselectedCount > 0) {
            showToast(`Por favor asocie todos los repuestos de la factura (${unselectedCount} pendiente(s)). Seleccione un producto existente, "+ Crear como nuevo" o "Ignorar".`, "warning");
            return;
        }

        confirmBtn.disabled = true;
        confirmBtn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Procesando...`;

        let provId = document.getElementById('apply-dte-prov').value;
        const tipoDte = document.getElementById('apply-dte-tipo').value;
        const fechaCompra = document.getElementById('apply-dte-fecha').value || dte.fecha;
        const condicion = document.getElementById('apply-dte-condicion').value;
        const formaPago = condicion === 'CONTADO' ? (document.getElementById('apply-dte-forma-pago')?.value || 'EFECTIVO') : 'CREDITO';

        // 1. Create supplier if it doesn't exist
        let provName = dte.emisor;
        if (!provId) {
            provId = "PROV-" + Math.floor(Date.now() / 1000).toString().substring(4) + "-" + Math.floor(Math.random()*100);
            const newProv = {
                ID_Proveedor: provId,
                Nombre: dte.emisor,
                NIT_DUI: dte.nitEmisor || "",
                Contacto: "Contacto General",
                Telefono: "N/A",
                Correo: "N/A",
                Direccion: "N/A",
                Dias_Credito: 0
            };
            db.proveedores.unshift(newProv);
            provName = newProv.Nombre;
            showToast(`Se creó el nuevo proveedor "${dte.emisor}" automáticamente`, "success");
        } else {
            provName = db.proveedores.find(p => p.ID_Proveedor === provId)?.Nombre || dte.emisor;
        }

        const provObj = db.proveedores.find(p => p.ID_Proveedor === provId) || { Dias_Credito: 0 };
        const creditDays = parseInt(provObj.Dias_Credito || 0);
        let dueDate = fechaCompra;
        if (condicion === 'CREDITO' && creditDays > 0) {
            const compDateObj = new Date(fechaCompra + 'T00:00:00');
            compDateObj.setDate(compDateObj.getDate() + creditDays);
            const year = compDateObj.getFullYear();
            const month = String(compDateObj.getMonth() + 1).padStart(2, '0');
            const day = String(compDateObj.getDate()).padStart(2, '0');
            dueDate = `${year}-${month}-${day}`;
        }

        // 2. Map items and update stock
        const mappedItems = [];
        const rows = document.querySelectorAll('.dte-map-row');
        
        rows.forEach(row => {
            const desc = row.getAttribute('data-desc');
            const cant = parseFloat(row.getAttribute('data-cant'));
            const cost = parseFloat(row.getAttribute('data-cost'));
            const action = row.querySelector('.dte-product-action-input').value;

            if (action === 'ignore') {
                return; // skip
            }

            let productId = action;

            if (action === 'create_new') {
                // Create new product in catalog
                productId = "PROD-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100);
                const newProduct = {
                    "ID_ Producto": productId,
                    Descripcion: desc,
                    Marca: "Genérico (DTE)",
                    Cod_Barra: "",
                    "Precio Compra": cost,
                    "Precio Venta": parseFloat((cost * 1.35).toFixed(2)),
                    "Precio Unit": parseFloat((cost * 1.35).toFixed(2)),
                    "Precio Venta Unit Iva Inc": parseFloat((cost * 1.35 * 1.13).toFixed(2)),
                    "Precio Unit Iva Inc": parseFloat((cost * 1.35 * 1.13).toFixed(2)),
                    Minimos: cant       // stock
                };
                db.productos.unshift(newProduct);
                showToast(`Creado producto: "${desc}"`, "success");
            } else {
                // Update existing product
                const prod = db.productos.find(p => p['ID_ Producto'] === productId);
                if (prod) {
                    prod.Minimos = (prod.Minimos || 0) + cant;
                    prod['Precio Compra'] = cost; // update purchase cost
                }
            }

            mappedItems.push({
                ID_Producto: productId,
                Cantidad: cant,
                Precio_Costo: cost
            });

            // Write Kardex movement
            db['29 Movs de Inventario'] = db['29 Movs de Inventario'] || [];
            db['29 Movs de Inventario'].unshift({
                id_Mov: "MOVIN-CS-" + Math.floor(Date.now() / 1000).toString().substring(3),
                id_producto: productId,
                descripcion: desc,
                Cant_Mov: cant,
                "Fecha Mov": Date.now(),
                Tipo: 'ENTRADA',
                "Valor ($)": cost,
                Observacion: `Entrada DTE ${dte.numeroDte} (${provName})`
            });
        });

        // 3. Create purchase record
        const purchaseId = "COMPRA-CS-" + Math.floor(Date.now() / 1000).toString().substring(3);
        const newPurchase = {
            ID_Compra: purchaseId,
            Tipo_DTE: tipoDte,
            ID_Proveedor: provId,
            Fecha_Compra: fechaCompra,
            Fecha_Vencimiento: dueDate,
            Dias_Credito: creditDays,
            Num_Factura: dte.numeroDte,
            Num_Control: dte.numeroControl || dte.numeroDte,
            Cod_Generacion: dte.selloRecepcion || dte.numeroDte,
            Monto_Neto: dte.monto / 1.13,
            Monto_IVA: dte.monto - (dte.monto / 1.13),
            Monto_Total: dte.monto,
            Condicion: condicion,
            Forma_Pago: formaPago,
            Estado_Pago: condicion === 'CONTADO' ? 'PAGADO' : 'PENDIENTE',
            Saldo_Pendiente: condicion === 'CONTADO' ? 0 : dte.monto,
            Items: mappedItems
        };
        db.compras.unshift(newPurchase);

        // 4. Create cash expense if CONTADO
        if (condicion === 'CONTADO') {
            db.gastos.unshift({
                "ID Gasto": "GASTO-CS-" + Math.floor(Date.now() / 1000).toString().substring(3),
                "Fecha Gasto": fechaCompra,
                Concepto: `Compra de Repuestos - DTE ${dte.numeroDte} (${provName})`,
                "Monto Total": dte.monto,
                "Forma de Pago": formaPago,
                "ID Categoría Gasto": "Insumos Directos",
                "Estado Pago": "PAGADO",
                ID_Proveedor: provId
            });
        }

        // 5. Update status of DTE in Firestore
        const workshopUid = localStorage.getItem('mecanic_os_workshop_uid');
        const dbFirestore = (typeof firebase !== 'undefined' && firebase.firestore) ? firebase.firestore() : null;
        if (workshopUid && typeof dbFirestore !== 'undefined' && dbFirestore) {
            dbFirestore.collection("workshops")
                .doc(workshopUid)
                .collection("dte_recibidos")
                .doc(dte.id_dte)
                .update({ estado: 'aplicado' })
                .then(() => {
                    // 6. Save database state and update UI
                    saveDatabase(db);
                    closeModal();
                    showToast("Factura DTE aplicada con éxito. Kardex y existencias actualizados.", "success");
                    
                    // Reload tab
                    const contentArea = document.getElementById('gastos-tab-content');
                    if (contentArea) renderDtesRecibidosTab(contentArea, ctx);
                })
                .catch(err => {
                    console.error("Error updating DTE state:", err);
                    showToast("Error al actualizar estado del DTE en la nube.", "error");
                });
        } else {
            showToast("No se pudo conectar con la nube para actualizar el estado del DTE.", "error");
        }
    });
}
