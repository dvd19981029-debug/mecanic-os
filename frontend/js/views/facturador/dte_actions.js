/**
 * Mecanic OS - Facturador: Acciones DTE (Anulados, Re-emisión, Consulta MH, Invalidación y Nota de Crédito)
 */

import {
    getDatabase,
    saveDatabase,
    getActiveUser,
    getWorkshopConfig,
    getBudgetGrandTotal,
    generateUUID,
    getSecureDteConfig,
    DEPARTAMENTOS_CODES,
    MUNICIPIOS_CODES
} from '../../../app.js?v=100';
import {
    showToast,
    escapeHtml,
    sanitizeBackendUrl,
    getBackendUrl,
    safe,
    saveDteLogToFirestore
} from '../../utils.js?v=72';
import { assignBudgetCorrelativo } from '../../correlativo.js?v=2';
import { missingContributorFields } from './dte_documents.js?v=17';

export function openInvalidatedBudgetsModal() {
    const activeUser = getActiveUser();
    const isAdmin = activeUser && (activeUser.Nivel_Acceso === 'Administrador');
    if (!isAdmin) {
        showToast("Acceso denegado: Solo administradores pueden gestionar presupuestos anulados.", "danger");
        return;
    }

    const db = getDatabase();
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.display = 'flex';
    
    function renderModalContent() {
        const dbCurrent = getDatabase();
        const anulados = dbCurrent.presupuestos.filter(p => p.Estado == 4);
        
        let rowsHtml = '';
        if (anulados.length === 0) {
            rowsHtml = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2rem;">No hay presupuestos anulados registrados</td></tr>`;
        } else {
            anulados.forEach(p => {
                const grandTotal = getBudgetGrandTotal(p, dbCurrent);
                const formattedDate = p.Fecha_Anulacion ? new Date(p.Fecha_Anulacion).toLocaleString() : 'N/A';
                rowsHtml += `
                    <tr>
                        <td><a href="#presupuestos?id=${p['ID Presupuesto']}" style="color: var(--primary); font-weight: bold; text-decoration: underline;" id="link-rec-${p['ID Presupuesto']}">${p['ID Presupuesto']}</a></td>
                        <td>${formattedDate}</td>
                        <td>${p.Nombre || 'N/A'}</td>
                        <td><span class="badge-tag badge-secondary">${p.Placas || 'N/A'}</span></td>
                        <td>$${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td>
                            <div style="display: flex; gap: 0.35rem;">
                                <button class="btn btn-warning btn-recover-direct" data-id="${p['ID Presupuesto']}" style="padding: 0.35rem 0.5rem; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 0.25rem;" title="Recuperar Presupuesto"><i class="fa-solid fa-rotate-left"></i> Recuperar</button>
                                <button class="btn btn-danger btn-delete-direct" data-id="${p['ID Presupuesto']}" style="padding: 0.35rem 0.5rem; font-size: 0.8rem; background: var(--danger); border: none; display: inline-flex; align-items: center; gap: 0.25rem;" title="Eliminar definitivamente"><i class="fa-solid fa-trash"></i> Eliminar</button>
                            </div>
                        </td>
                    </tr>
                `;
            });
        }
        
        modal.innerHTML = html`
            <div class="modal-content glass-card" style="max-width: 850px; width: 90%; padding: 1.5rem;">
                <div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                    <h2><i class="fa-solid fa-ban" style="color: var(--warning);"></i> Presupuestos Anulados / Invalidados</h2>
                    <button class="close-modal-btn" id="close-anulados-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                </div>
                
                <div class="table-container" style="max-height: 400px; overflow-y: auto; margin-bottom: 1.5rem;">
                    <table>
                        <thead>
                            <tr>
                                <th>Código</th>
                                <th>Fecha Anulación</th>
                                <th>Cliente</th>
                                <th>Placas</th>
                                <th>Total (Con IVA)</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody id="anulados-table-rows">
                            ${safe(rowsHtml)}
                        </tbody>
                    </table>
                </div>
                
                <div style="display:flex; justify-content:flex-end;">
                    <button type="button" class="btn btn-secondary" id="close-anulados-btn">Cerrar</button>
                </div>
            </div>
        `;
        
        // Re-bind click listeners for links
        modal.querySelectorAll('a[id^="link-rec-"]').forEach(link => {
            link.addEventListener('click', (e) => {
                modal.remove();
            });
        });
        
        // Re-bind action buttons
        modal.querySelectorAll('.btn-recover-direct').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const p = dbCurrent.presupuestos.find(x => x['ID Presupuesto'] === id);
                if (p) {
                    if (confirm(`¿Estás seguro de que deseas recuperar el presupuesto ${id}? Se borrarán sus datos de emisión anteriores y volverá al estado inicial (Borrador) para que pueda editarlo.`)) {
                        p.Estado = 1; // Revert to Borrador
                        delete p.Anulado;
                        delete p.Fecha_Anulacion;
                        delete p.controlNumber;
                        delete p.mhControlNumber;
                        delete p.receptionSeal;
                        delete p.Doc_a_Emitir;
                        delete p.Fecha_Facturacion;
                        delete p.Condicion;
                        saveDatabase(dbCurrent);
                        showToast(`Presupuesto ${id} recuperado correctamente al estado inicial (Borrador).`, "success");
                        modal.remove();
                        handleRouting();
                    }
                }
            });
        });
        
        modal.querySelectorAll('.btn-delete-direct').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                if (confirm(`¿Estás seguro de que deseas eliminar permanentemente el presupuesto ${id}?`)) {
                    const dbNew = getDatabase();
                    let target = dbNew.presupuestos.find(x => x['ID Presupuesto'] === id);
                    if (target) {
                        target.Estado = 'anulado';
                        target.Anulado = true;
                    }
                    dbNew.audit_logs = dbNew.audit_logs || [];
                    const activeUser = typeof getActiveUser === 'function' ? (getActiveUser() || {}) : {};
                    dbNew.audit_logs.push({
                        fecha: new Date().toISOString(),
                        usuario: activeUser.Nombre || activeUser.id || 'Desconocido',
                        documento_id: id,
                        tipo: 'venta',
                        razon: 'Eliminación manual desde Anulados'
                    });
                    saveDatabase(dbNew);
                    showToast(`Presupuesto ${id} marcado como anulado (soft-delete).`, "success");
                    renderModalContent();
                }
            });
        });
        
        const closeModal = () => { modal.remove(); };
        const closeIcon = modal.querySelector('#close-anulados-modal');
        if (closeIcon) closeIcon.addEventListener('click', closeModal);
        const closeBtn = modal.querySelector('#close-anulados-btn');
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
    }
    
    renderModalContent();
    document.body.appendChild(modal);
}

export function reemitBudget(presId) {
    const db = getDatabase();
    const orig = db.presupuestos.find(b => b['ID Presupuesto'] === presId);
    if (!orig) return;

    if (!confirm(`¿Está seguro de que desea re-emitir el presupuesto ${presId}? Se creará una copia en estado 'Aprobado' para poder facturarlo de nuevo.`)) {
        return;
    }

    const newId = "PRES-CS-" + Math.floor(Date.now() / 1000).toString().substring(3);
    const newBudget = {
        ...orig,
        "ID Presupuesto": newId,
        Fecha: Date.now(),
        Estado: 2,
        "Pagado?": "NO"
    };
    
    delete newBudget.controlNumber;
    delete newBudget.mhControlNumber;
    delete newBudget.receptionSeal;
    delete newBudget.Fecha_Facturacion;
    delete newBudget.Anulado;
    delete newBudget.Fecha_Anulacion;
    delete newBudget.Correlativo;
    assignBudgetCorrelativo(db, newBudget);

    db.presupuestos.unshift(newBudget);

    const origProds = (db.detalle_productos || db['21 Detalle Presupuesto Producto'] || []).filter(item => item['ID_Presupuesto DPP'] === presId);
    origProds.forEach(item => {
        const newDppId = "DPP-" + Math.floor(Math.random()*900000);
        db.detalle_productos.push({
            ...item,
            "ID Detalle Presupuesto Producto": newDppId,
            "ID_Presupuesto DPP": newId
        });
    });

    const origLabor = (db.detalle_mano_obra || db['11 Detalle Mano de Obra'] || []).filter(item => item['ID_Presupuesto MO'] === presId);
    origLabor.forEach(item => {
        const newMoId = "DMO-" + Math.floor(Math.random()*900000);
        db.detalle_mano_obra.push({
            ...item,
            "ID Detalle Presupuesto Mano de Obra": newMoId,
            "ID_Presupuesto MO": newId
        });
    });

    saveDatabase(db);
    showToast(`Presupuesto clonado con éxito como ${newId} en Pendientes de Facturar.`, "success");
    handleRouting();
}

export function queryDteStatusMH(dteId) {
    const db = getDatabase();
    const dteCfg = (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.dte_config) ||
                   getSecureDteConfig();
                   
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.display = 'flex';
    modal.innerHTML = html`
        <div class="modal-content glass-card" style="max-width: 500px; text-align: center; padding: 2rem;">
            <h3><i class="fa-solid fa-spinner fa-spin" style="color: var(--primary);"></i> Consultando Ministerio de Hacienda...</h3>
            <p style="margin-top: 1rem; color: var(--text-secondary); font-size:0.85rem;">Consultando estado para el DTE:<br><strong style="word-break:break-all;">${dteId}</strong></p>
        </div>
    `;
    document.body.appendChild(modal);
    
    const baseUrl = sanitizeBackendUrl(dteCfg.backendUrl || getBackendUrl(db));
    const isSimulated = !dteCfg.apiKey || dteCfg.apiKey.trim() === '' || dteCfg.apiKey.startsWith('simulado_');

    function renderQueryResult(data) {
        modal.innerHTML = html`
            <div class="modal-content glass-card" style="max-width: 500px; padding: 1.5rem;">
                <div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                    <h2>Resultado de Consulta MH</h2>
                    <button class="close-modal-btn" id="close-query-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                </div>
                <div style="font-size:0.9rem; display:flex; flex-direction:column; gap:0.75rem;">
                    <p>DTE ID: <strong style="word-break:break-all;">${escapeHtml(data.id || dteId)}</strong></p>
                    <p>Estado en MH: <span class="badge-tag badge-success" style="font-size:0.85rem; font-weight:700;">${escapeHtml(data.status || 'APPROVED')}</span></p>
                    <p>Ambiente: <strong>${data.environment === '00' ? 'PRODUCCIÓN' : 'PRUEBAS'}</strong></p>
                    <p>Código Control: <strong>${escapeHtml(data.controlNumber || 'N/A')}</strong></p>
                    <p>Mensaje API: <span style="color:var(--success); font-weight:600;">${escapeHtml(data.message || 'Consulta exitosa')}</span></p>
                </div>
                <div style="margin-top: 1.5rem; text-align: right;">
                    <button class="btn btn-secondary" id="close-query-modal-btn">Cerrar</button>
                </div>
            </div>
        `;
        const close = () => { modal.remove(); };
        document.getElementById('close-query-modal').addEventListener('click', close);
        document.getElementById('close-query-modal-btn').addEventListener('click', close);
    }

    if (isSimulated && !baseUrl) {
        setTimeout(() => {
            const simulatedData = {
                id: dteId,
                status: "APPROVED",
                environment: "01",
                controlNumber: "DTE-01-M001P001-99887",
                message: "Consulta de DTE simulada con éxito (Modo Demo)"
            };
            saveDteLogToFirestore(
                "Consulta DTE (Simulado)",
                db.saas_state?.workshopData?.id || 'desconocido',
                "consulta",
                { dteId },
                200,
                simulatedData,
                "MOCK / FRONTEND SIMULADO"
            );
            renderQueryResult(simulatedData);
        }, 1000);
        return;
    }

    if (!baseUrl) {
        modal.innerHTML = html`
            <div class="modal-content glass-card" style="max-width: 500px; padding: 1.5rem;">
                <div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                    <h2 style="color:var(--danger);">Error de Configuración</h2>
                    <button class="close-modal-btn" id="close-query-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                </div>
                <p>Debe configurar la 'URL del Servidor Backend' en Ajustes para consultar DTEs reales.</p>
                <div style="margin-top: 1.5rem; text-align: right;">
                    <button class="btn btn-secondary" id="close-query-modal-btn">Cerrar</button>
                </div>
            </div>
        `;
        const close = () => { modal.remove(); };
        document.getElementById('close-query-modal').addEventListener('click', close);
        document.getElementById('close-query-modal-btn').addEventListener('click', close);
        return;
    }

    const endpoint = `${baseUrl}/api/dte/retrieve`;
    
    fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            apiKey: dteCfg.apiKey,
            dteId: dteId,
            workshopId: db.saas_state?.workshopData?.id || 'desconocido'
        })
    })
    .then(response => {
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.includes("html")) {
            throw new Error("El servidor backend retornó HTML en lugar de JSON. Verifique su URL en Ajustes.");
        }
        if (!response.ok) {
            return response.json().then(errData => {
                let errMsg = '';
                if (Array.isArray(errData.message)) {
                    errMsg = errData.message.join(', ');
                } else {
                    errMsg = errData.message || errData.error || 'Error al consultar DTE';
                }
                return Promise.reject(new Error(errMsg));
            }, () => {
                return Promise.reject(new Error(`Error de conexión (Código ${response.status}).`));
            });
        }
        return response.json();
    })
    .then(data => {
        saveDteLogToFirestore(
            "Consulta DTE",
            db.saas_state?.workshopData?.id || 'desconocido',
            "consulta",
            { dteId },
            200,
            data,
            endpoint
        );
        renderQueryResult(data);
    })
    .catch(err => {
        saveDteLogToFirestore(
            "Consulta DTE (Fallo)",
            db.saas_state?.workshopData?.id || 'desconocido',
            "consulta",
            { dteId },
            500,
            { error: err.message },
            endpoint
        );
        modal.innerHTML = html`
            <div class="modal-content glass-card" style="max-width: 500px; padding: 1.5rem;">
                <div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                    <h2 style="color:var(--danger);">Error de Consulta</h2>
                    <button class="close-modal-btn" id="close-query-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                </div>
                <p style="color:var(--danger);">${err.message}</p>
                <div style="margin-top: 1.5rem; text-align: right;">
                    <button class="btn btn-secondary" id="close-query-modal-btn">Cerrar</button>
                </div>
            </div>
        `;
        const close = () => { modal.remove(); };
        document.getElementById('close-query-modal').addEventListener('click', close);
        document.getElementById('close-query-modal-btn').addEventListener('click', close);
    });
}

export function openInvalidateDteModal(dteId, presId) {
    const db = getDatabase();
    const dteCfg = (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.dte_config) ||
                   getSecureDteConfig();
                   
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.display = 'flex';
    modal.innerHTML = html`
        <div class="modal-content glass-card" style="max-width: 500px; padding: 1.5rem;">
            <div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                <h2>Anulación de Documento DTE</h2>
                <button class="close-modal-btn" id="close-invalidate-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
            </div>
            
            <form id="invalidate-dte-form" style="display:flex; flex-direction:column; gap:1rem;">
                <p style="font-size:0.85rem; color:var(--text-secondary);">Esta acción transmitirá una anulación oficial al Ministerio de Hacienda para el DTE: <br><strong style="word-break:break-all;">${dteId}</strong>.<br><br>Una vez invalidado, el presupuesto volverá a estado "Aprobado" para que puedas corregirlo, facturarlo nuevamente o eliminarlo.</p>
                
                <div class="form-group">
                    <label>Motivo de Anulación</label>
                    <select id="inv-reason" required style="width:100%; padding:0.6rem; background: var(--bg-input); color: var(--text-primary); border: 1px solid var(--border-color);">
                        <option value="ERROR_ESCRITURA">Error de digitación o escritura en datos</option>
                        <option value="OPERACION_SUSPENDIDA">La operación comercial se suspendió / canceló</option>
                        <option value="TIPO_DOC_INCORRECTO">Cambio de tipo de documento</option>
                        <option value="OTRO">Otro motivo justificable</option>
                    </select>
                </div>
                
                <div class="form-group">
                    <label>Comentario / Justificación</label>
                    <input type="text" id="inv-comment" placeholder="Ej. El cliente canceló el pedido de repuestos" required style="width:100%; padding:0.6rem; background: var(--bg-input); color: var(--text-primary); border: 1px solid var(--border-color);">
                </div>
                
                <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-top:1rem;">
                    <button type="button" class="btn btn-secondary" id="close-invalidate-btn">Cancelar</button>
                    <button type="submit" class="btn btn-danger" style="background:#e74c3c; border:none;"><i class="fa-solid fa-ban"></i> Confirmar Anulación</button>
                </div>
            </form>
        </div>
    `;
    document.body.appendChild(modal);
    
    const closeModal = () => { modal.remove(); };
    document.getElementById('close-invalidate-modal').addEventListener('click', closeModal);
    document.getElementById('close-invalidate-btn').addEventListener('click', closeModal);
    
    document.getElementById('invalidate-dte-form').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const reason = document.getElementById('inv-reason').value;
        const comment = document.getElementById('inv-comment').value;
        
        const submitBtn = modal.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Anulando...';
        
        const baseUrl = sanitizeBackendUrl(dteCfg.backendUrl || getBackendUrl(db));
        const isSimulated = !dteCfg.apiKey || dteCfg.apiKey.trim() === '' || dteCfg.apiKey.startsWith('simulado_');

        function processLocalInvalidation() {
            let p = db.presupuestos.find(b => b.controlNumber === dteId || b['ID Presupuesto'] === presId);
            let isQuickSale = false;
            if (!p) {
                p = (db['43 Venta Rapida'] || []).find(vr => vr.controlNumber === dteId || vr.ID_Venta_Rapida === presId);
                isQuickSale = true;
            }
            
            if (p) {
                if (isQuickSale) {
                    p.Estado = "ANULADO";
                    p.Anulado = true;
                    p.Fecha_Anulacion = Date.now();
                    
                    db.audit_logs = db.audit_logs || [];
                    const aUserQS = typeof getActiveUser === 'function' ? (getActiveUser() || {}) : {};
                    db.audit_logs.push({
                        fecha: new Date().toISOString(),
                        usuario: aUserQS.Nombre || aUserQS.id || 'Desconocido',
                        documento_id: p.ID_Venta_Rapida || dteId,
                        tipo: 'venta',
                        razon: reason + (comment ? ' - ' + comment : '')
                    });
                } else {
                    p.Estado = 4; // Anulado
                    p.Anulado = true;
                    p.Fecha_Anulacion = Date.now();
                    
                    db.audit_logs = db.audit_logs || [];
                    const aUser = typeof getActiveUser === 'function' ? (getActiveUser() || {}) : {};
                    db.audit_logs.push({
                        fecha: new Date().toISOString(),
                        usuario: aUser.Nombre || aUser.id || 'Desconocido',
                        documento_id: p['ID Presupuesto'] || p.ID_Venta_Rapida || dteId,
                        tipo: 'venta',
                        razon: reason + (comment ? ' - ' + comment : '')
                    });
                }
                
                // Restore stock and record devolution movement in Kardex
                const prodItems = isQuickSale ? (p.productos || []) : (db.detalle_productos || db['21 Detalle Presupuesto Producto'] || []).filter(item => item['ID_Presupuesto DPP'] === p['ID Presupuesto']);
                prodItems.forEach(item => {
                    const prodId = isQuickSale ? item.id : item['ID_Producto DPP'];
                    const qty = parseInt(isQuickSale ? (item.qty || 1) : (item.Cantidad || 1));
                    
                    const dbProd = db.productos.find(prod => prod['ID_ Producto'] === prodId);
                    if (dbProd) {
                        dbProd.Minimos = (dbProd.Minimos || 0) + qty;
                        
                        db['29 Movs de Inventario'] = db['29 Movs de Inventario'] || [];
                        db['29 Movs de Inventario'].unshift({
                            id_Mov: "MOVIN-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100),
                            id_producto: prodId,
                            descripcion: dbProd.Descripcion,
                            Cant_Mov: qty,
                            "Fecha Mov": Date.now(),
                            Tipo: "ENTRADA",
                            "Valor ($)": parseFloat(isQuickSale ? (item.price || dbProd['Precio Unit'] || 10) : (item.PrecioUnitario || dbProd['Precio Unit'] || 10)),
                            Observacion: `Devolución por Anulación DTE ${p.ID_Venta_Rapida || p['ID Presupuesto']}`,
                            DTE: p.mhControlNumber || p.controlNumber || ''
                        });
                    }
                });
                
                // Traceability: instead of deleting payments, record negative payments for returns
                db.pagos = db.pagos || [];
                const activePayments = db.pagos.filter(pay => pay.ID_Presupuesto === (p.ID_Venta_Rapida || p['ID Presupuesto']) && pay['Estado Pago'] === 'COMPLETADO');
                activePayments.forEach(pay => {
                    const devPayId = "PAGO-DEV-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100);
                    db.pagos.unshift({
                        "ID Pago": devPayId,
                        ID_Presupuesto: pay.ID_Presupuesto,
                        "Fecha Pago": Date.now(),
                        "Monto Pago": -Math.abs(parseFloat(pay['Monto Pago'] || 0)),
                        "Metodo Pago": pay['Metodo Pago'],
                        "Estado Pago": "DEVOLUCION",
                        User: getActiveUser().Email || getActiveUser().Nombre_Completo || "",
                    UserNombre: getActiveUser().Nombre_Completo || "",
                        Cliente: pay.Cliente || p.Cliente || p.Nombre
                    });
                });
                saveDatabase(db);
            }
            closeModal();
            showToast("DTE Anulado con éxito. Productos devueltos a inventario y contra-movimiento de caja registrado.", "success");
            handleRouting();
        }

        if (isSimulated && !baseUrl) {
            saveDteLogToFirestore(
                "Anulación DTE (Simulado)",
                db.saas_state?.workshopData?.id || 'desconocido',
                "anulacion",
                { dteId, reason: `${reason}: ${comment}` },
                200,
                { success: true, message: "DTE Anulado localmente (Modo Simulación)" },
                "MOCK / FRONTEND SIMULADO"
            );
            setTimeout(processLocalInvalidation, 1000);
            return;
        }

        if (!baseUrl) {
            showToast("Error: Debe configurar la URL del servidor backend en Ajustes para anular DTEs reales.", "danger");
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fa-solid fa-ban"></i> Confirmar Anulación';
            return;
        }

        const endpoint = `${baseUrl}/api/dte/invalidate`;
        
        console.log("=== ENVIANDO ANULACIÓN DTE ===");
        console.log("URL:", endpoint);
        console.log("Datos de la anulación:", {
            apiKey: dteCfg.apiKey,
            payload: {
                dteId: dteId,
                reason: `${reason}: ${comment}`.substring(0, 250)
            },
            workshopId: db.saas_state?.workshopData?.id || 'desconocido'
        });

        fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                apiKey: dteCfg.apiKey,
                payload: {
                    dteId: dteId,
                    reason: `${reason}: ${comment}`.substring(0, 250)
                },
                workshopId: db.saas_state?.workshopData?.id || 'desconocido'
            })
        })
        .then(response => {
            const contentType = response.headers.get("content-type");
            if (contentType && contentType.includes("html")) {
                throw new Error("El servidor backend retornó HTML en lugar de JSON. Verifique su URL del backend en Ajustes.");
            }
            if (!response.ok) {
                return response.json().then(errData => {
                    let errMsg = '';
                    if (Array.isArray(errData.message)) {
                        errMsg = errData.message.join(', ');
                    } else {
                        errMsg = errData.message || errData.error || 'Error al invalidar DTE';
                    }
                    return Promise.reject(new Error(errMsg));
                }, () => {
                    return Promise.reject(new Error(`Error de conexión (Código ${response.status}).`));
                });
            }
            return response.json();
        })
        .then(data => {
            saveDteLogToFirestore(
                "Anulación DTE",
                db.saas_state?.workshopData?.id || 'desconocido',
                "anulacion",
                { dteId, reason: `${reason}: ${comment}` },
                200,
                data,
                endpoint
            );
            processLocalInvalidation();
        })
        .catch(err => {
            saveDteLogToFirestore(
                "Anulación DTE (Fallo)",
                db.saas_state?.workshopData?.id || 'desconocido',
                "anulacion",
                { dteId, reason: `${reason}: ${comment}` },
                500,
                { error: err.message },
                endpoint
            );
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fa-solid fa-ban"></i> Confirmar Anulación';
            showToast(err.message, "danger");
        });
    });
}

export function openEmitNcDteModal(dteId, presId) {
    const db = getDatabase();
    const dteCfg = (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.dte_config) ||
                   getSecureDteConfig();
    
    let p = db.presupuestos.find(b => b.controlNumber === dteId || b['ID Presupuesto'] === presId);
    let isQuickSale = false;
    if (!p) {
        p = (db['43 Venta Rapida'] || []).find(vr => vr.controlNumber === dteId || vr.ID_Venta_Rapida === presId);
        isQuickSale = true;
    }

    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6); display:flex; align-items:center; justify-content:center; z-index:9999; backdrop-filter:blur(4px);';
    modal.innerHTML = html`
        <div class="glass-card" style="max-width:500px; width:90%; padding:1.5rem; border-radius:12px; background:var(--bg-card, #1e1e2d); border:1px solid var(--border-color);">
            <div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem;">
                <h3 style="margin:0; font-size:1.1rem; color:var(--text-primary);"><i class="fa-solid fa-rotate-left" style="color:var(--warning); margin-right:0.5rem;"></i> Emisión de Nota de Crédito (DTE)</h3>
                <button class="close-modal-btn" id="close-nc-modal" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
            </div>
            
            <form id="emit-nc-dte-form" style="display:flex; flex-direction:column; gap:1rem;">
                <p style="font-size:0.85rem; color:var(--text-secondary);">Esta acción generará y transmitirá una <strong>Nota de Crédito oficial (DTE-05)</strong> al Ministerio de Hacienda relacionada al documento:<br><strong style="word-break:break-all; color:var(--warning);">${dteId}</strong>.<br><br>Revertirá el ingreso contable y devolverá los repuestos al inventario.</p>
                
                <div class="form-group">
                    <label style="display:block; margin-bottom:0.35rem; font-size:0.85rem; color:var(--text-secondary);">Motivo de Nota de Crédito</label>
                    <select id="nc-reason" required style="width:100%; padding:0.6rem; background: var(--bg-input); color: var(--text-primary); border: 1px solid var(--border-color); border-radius:6px;">
                        <option value="DEVOLUCION_PRODUCTO">Devolución parcial o total de repuestos/mercadería</option>
                        <option value="DESCUENTO_BONIFICACION">Descuento o bonificación otorgada a posteriori</option>
                        <option value="RESCISION_SERVICIO">Rescisión de contrato o servicio de taller</option>
                        <option value="CORRECCION_MONTO">Ajuste o corrección de valor cobrado</option>
                        <option value="OTRO">Otro motivo comercial justificable</option>
                    </select>
                </div>
                
                <div class="form-group">
                    <label style="display:block; margin-bottom:0.35rem; font-size:0.85rem; color:var(--text-secondary);">Comentario / Justificación</label>
                    <input type="text" id="nc-comment" placeholder="Ej. Devolución de filtro por modelo equivocado" required style="width:100%; padding:0.6rem; background: var(--bg-input); color: var(--text-primary); border: 1px solid var(--border-color); border-radius:6px;">
                </div>
                
                <div style="display:flex; justify-content:flex-end; gap:0.75rem; margin-top:0.5rem; border-top:1px solid var(--border-color); padding-top:1rem;">
                    <button type="button" class="btn btn-secondary" id="close-nc-btn">Cancelar</button>
                    <button type="submit" class="btn btn-warning" style="background:#f59e0b; color:#fff; border:none; font-weight:600;"><i class="fa-solid fa-rotate-left"></i> Transmitir Nota de Crédito</button>
                </div>
            </form>
        </div>
    `;
    document.body.appendChild(modal);
    
    const closeModal = () => { modal.remove(); };
    document.getElementById('close-nc-modal').addEventListener('click', closeModal);
    document.getElementById('close-nc-btn').addEventListener('click', closeModal);
    
    document.getElementById('emit-nc-dte-form').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const reason = document.getElementById('nc-reason').value;
        const comment = document.getElementById('nc-comment').value;
        
        const submitBtn = modal.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Transmitiendo Nota de Crédito...';
        
        const configuredUrl = dteCfg.backendUrl || getBackendUrl(db);
        const baseUrl = sanitizeBackendUrl(configuredUrl || 'https://mecanic-os.onrender.com');

        // Target original document UUID
        const origDteUuid = p ? (p.codigoGeneracion || p.mhGenerationCode || p.generationCode || p.controlNumber || dteId || generateUUID()) : (dteId || generateUUID());

        // Build NC Payload for FacturaLlama
        const clientObj = isQuickSale 
            ? null 
            : (db.clientes || []).find(c => (p?.ID_Cliente && c.ID_Cliente === p.ID_Cliente) || (p?.Codigo_Cliente && c.Codigo_Cliente === p.Codigo_Cliente) || (p?.Nombre && c.Nombre === p.Nombre));

        if (clientObj) {
            const missingNc = missingContributorFields(clientObj);
            if (missingNc.length > 0) {
                showToast(`Complete los datos del cliente antes de emitir la Nota de Crédito. Falta: ${missingNc.join(', ')}`, "danger");
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Transmitir Nota de Crédito';
                return;
            }
        }

        const rawName = String(clientObj?.Nombre || p?.Nombre || p?.Cliente || "Cliente General").trim();
        const rawEmail = String(clientObj?.Correo || clientObj?.Email || p?.Correo || p?.Email || "cliente@taller.com").trim();
        const rawAddress = String(clientObj?.Direccion || p?.Direccion || "San Salvador, El Salvador").trim();
        
        let docType = "DUI";
        if (clientObj?.['Tipo Doc'] === 'NIT' || clientObj?.Tipo_Documento === 'NIT' || (clientObj?.NIT && !clientObj?.DUI && !clientObj?.['Num Doc'])) {
            docType = "NIT";
        }
        const docNumRaw = String(clientObj?.NIT || clientObj?.DUI || clientObj?.['Num Doc'] || clientObj?.Num_Documento || "000000000").replace(/\D/g, "");

        const rawDept = String(clientObj?.Departamento || clientObj?.Depto || "06");
        let deptCode = rawDept;
        if (isNaN(rawDept)) {
            deptCode = DEPARTAMENTOS_CODES[rawDept] || 
                       DEPARTAMENTOS_CODES[Object.keys(DEPARTAMENTOS_CODES).find(k => k.toLowerCase() === rawDept.trim().toLowerCase())] || 
                       '06';
        }

        const rawMuni = String(clientObj?.Municipio || "14");
        let muniCode = rawMuni;
        if (isNaN(rawMuni)) {
            const matchedMuniKey = Object.keys(MUNICIPIOS_CODES).find(k => k.toUpperCase() === rawMuni.trim().toUpperCase());
            muniCode = matchedMuniKey ? MUNICIPIOS_CODES[matchedMuniKey] : '14';
        } else if (rawMuni.length >= 4) {
            muniCode = rawMuni.substring(rawMuni.length - 2);
        }

        const wsConfig = getWorkshopConfig(db);
        const preciosConIva = wsConfig.features && wsConfig.features.precios_con_iva === true;

        const prodList = isQuickSale 
            ? (p?.productos || []) 
            : (db.detalle_productos || db['21 Detalle Presupuesto Producto'] || []).filter(item => item['ID_Presupuesto DPP'] === p?.['ID Presupuesto']);
            
        const laborList = isQuickSale 
            ? [] 
            : (db.detalle_mano_obra || db['11 Detalle Mano de Obra'] || []).filter(item => item['ID_Presupuesto MO'] === p?.['ID Presupuesto']);

        const promo = (db.promociones || []).find(pr => pr.ID_Promocion === p?.ID_Promocion);
        function ncProdAllowsDiscount(item) {
            const pid = item.id || item['ID_Producto DPP'];
            const inv = (db.productos || []).find(x => x['ID_ Producto'] === pid);
            return inv ? String(inv.Descuento || '').trim().toUpperCase() !== 'NO' : true;
        }
        const totalNetBeforeDiscount = 
            prodList.reduce((acc, item) => ncProdAllowsDiscount(item) ? acc + parseFloat(item.PrecioUnitario || item.price || 0) * parseInt(item.Cantidad || item.qty || 1) : acc, 0) +
            laborList.reduce((acc, item) => acc + parseFloat(item.PrecioUnitario || 0) * parseInt(item.Cantidad || 1), 0);
            
        const flatDiscountFactor = (promo && promo.Tipo === 'monto_fijo' && totalNetBeforeDiscount > 0) 
            ? Math.max(0, 1 - parseFloat(promo.Valor || 0) / totalNetBeforeDiscount)
            : 1;

        function getNcItemDiscountedPrice(item, isLabor) {
            const rawPrice = parseFloat(item.PrecioUnitario || item.price || 0);
            if (!promo) return rawPrice;
            if (!isLabor && !ncProdAllowsDiscount(item)) return rawPrice;
            if (promo.Tipo === 'monto_fijo') {
                return parseFloat((rawPrice * flatDiscountFactor).toFixed(4));
            }
            if (isLabor && promo.Tipo === 'desc_mano_obra') {
                return parseFloat((rawPrice * (1 - parseFloat(promo.Valor || 0) / 100)).toFixed(4));
            }
            if (!isLabor && promo.Tipo === 'desc_productos') {
                return parseFloat((rawPrice * (1 - parseFloat(promo.Valor || 0) / 100)).toFixed(4));
            }
            return rawPrice;
        }

        const ncItems = [
            ...prodList.map(item => {
                const prodId = isQuickSale ? item.id : item['ID_Producto DPP'];
                const dbProd = (db.productos || []).find(prod => prod['ID_ Producto'] === prodId);
                const desc = isQuickSale ? (item.description || item.name || 'Repuesto') : (dbProd ? dbProd.Descripcion : (item.Descripcion || 'Repuesto'));
                const qty = parseInt(isQuickSale ? (item.qty || 1) : (item.Cantidad || 1)) || 1;
                const rawPrice = getNcItemDiscountedPrice(item, false);
                const unitPrice = preciosConIva ? parseFloat((rawPrice / 1.13).toFixed(4)) : rawPrice;
                return {
                    type: "BIENES",
                    internalCode: String(prodId || '').trim().slice(0, 25),
                    description: `Ajuste/Devolución NC: ${desc}`.substring(0, 1000),
                    quantity: qty,
                    unitPrice: unitPrice,
                    saleType: "GRAVADA",
                    documentNumber: origDteUuid
                };
            }),
            ...laborList.map(item => {
                const desc = item.Descripcion || item.desc || 'Mano de Obra / Servicio';
                const qty = parseInt(item.Cantidad || 1) || 1;
                const rawPrice = getNcItemDiscountedPrice(item, true);
                const unitPrice = preciosConIva ? parseFloat((rawPrice / 1.13).toFixed(4)) : rawPrice;
                return {
                    type: "SERVICIOS",
                    internalCode: String(item['ID_ManoObra'] || item.id || '').trim().slice(0, 25),
                    description: `Ajuste/Devolución NC: ${desc}`.substring(0, 1000),
                    quantity: qty,
                    unitPrice: unitPrice,
                    saleType: "GRAVADA",
                    documentNumber: origDteUuid
                };
            })
        ];

        // Calculate net tax base for retention check
        let ncBaseTaxable = 0;
        ncItems.forEach(it => {
            ncBaseTaxable += (parseFloat(it.unitPrice || 0) * parseInt(it.quantity || 1));
        });

        const isGranContrib = clientObj && (clientObj['Categoría Contribuyente'] === 'GRANDE' || clientObj.AplicaRetencion > 0 || (p && parseFloat(p.Retencion || 0) > 0));
        let ncRetentionIva = 0;
        if (isGranContrib && ncBaseTaxable >= 100.00) {
            ncRetentionIva = parseFloat((ncBaseTaxable * 0.01).toFixed(4));
        }

        const ncPayload = {
            id: generateUUID(),
            relatedTaxDocuments: [
                { id: origDteUuid }
            ],
            recipient: {
                name: rawName.substring(0, 150),
                email: rawEmail.substring(0, 100),
                economicActivity: String(clientObj?.Codigo_Actividad || clientObj?.Giro || "45201").replace(/\D/g, "").slice(0, 5) || "45201",
                nrc: String(clientObj?.NRC || "12345678").replace(/\D/g, "").slice(0, 8),
                identificationDocument: {
                    type: docType,
                    number: docNumRaw || "000000000"
                },
                address: {
                    department: deptCode,
                    municipality: muniCode,
                    complement: rawAddress.substring(0, 200)
                }
            },
            items: ncItems,
            retentionIva: ncRetentionIva
        };

        function processLocalNcSuccess(resData = {}) {
            if (p) {
                if (isQuickSale) {
                    p.Estado = "REVERTIDO_NC";
                    p.Nota_Credito = true;
                    p.Fecha_NC = Date.now();
                    p.numNc = resData.controlNumber || ("NC-DTE-05-" + Math.floor(Date.now() / 1000));
                } else {
                    p.Estado = 5; // Revertido con Nota de Crédito
                    p.Estado_DTE = "REVERTIDO_NC";
                    p.Nota_Credito = true;
                    p.Fecha_NC = Date.now();
                    p.numNc = resData.controlNumber || ("NC-DTE-05-" + Math.floor(Date.now() / 1000));
                }
                
                // Restore stock and record devolution movement in Kardex
                const prodItems = isQuickSale ? (p.productos || []) : (db.detalle_productos || db['21 Detalle Presupuesto Producto'] || []).filter(item => item['ID_Presupuesto DPP'] === p['ID Presupuesto']);
                prodItems.forEach(item => {
                    const prodId = isQuickSale ? item.id : item['ID_Producto DPP'];
                    const qty = parseInt(isQuickSale ? (item.qty || 1) : (item.Cantidad || 1));
                    
                    const dbProd = db.productos.find(prod => prod['ID_ Producto'] === prodId);
                    if (dbProd && !dbProd.Consumible) {
                        dbProd.Minimos = (dbProd.Minimos || 0) + qty;
                        
                        db['29 Movs de Inventario'] = db['29 Movs de Inventario'] || [];
                        db['29 Movs de Inventario'].unshift({
                            id_Mov: "MOVIN-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100),
                            id_producto: prodId,
                            descripcion: dbProd.Descripcion,
                            Cant_Mov: qty,
                            "Fecha Mov": Date.now(),
                            Tipo: "ENTRADA",
                            "Valor ($)": parseFloat(isQuickSale ? (item.price || dbProd['Precio Unit'] || 10) : (item.PrecioUnitario || dbProd['Precio Unit'] || 10)),
                            Observacion: `Reversión por Nota de Crédito DTE ${resData.controlNumber || p.ID_Venta_Rapida || p['ID Presupuesto']}`,
                            DTE: resData.controlNumber || p.mhControlNumber || p.controlNumber || ''
                        });
                    }
                });
                
                // Traceability: record negative payments for returns
                db.pagos = db.pagos || [];
                const activePayments = db.pagos.filter(pay => pay.ID_Presupuesto === (p.ID_Venta_Rapida || p['ID Presupuesto']) && pay['Estado Pago'] === 'COMPLETADO');
                activePayments.forEach(pay => {
                    const devPayId = "NC-PAGO-DEV-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100);
                    db.pagos.unshift({
                        "ID Pago": devPayId,
                        ID_Presupuesto: pay.ID_Presupuesto,
                        "Fecha Pago": Date.now(),
                        "Monto Pago": -Math.abs(parseFloat(pay['Monto Pago'] || 0)),
                        "Metodo Pago": pay['Metodo Pago'],
                        "Estado Pago": "REVERTIDO_NC",
                        User: getActiveUser().Email || getActiveUser().Nombre_Completo || "",
                    UserNombre: getActiveUser().Nombre_Completo || "",
                        Cliente: pay.Cliente || p.Cliente || p.Nombre
                    });
                });
                saveDatabase(db);
            }
            closeModal();
            showToast("Nota de Crédito DTE emitida con éxito en FacturaLlama y Ministerio de Hacienda.", "success");
            handleRouting();
        }

        const endpoint = `${baseUrl}/api/dte`;
        
        fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                apiKey: dteCfg.apiKey,
                docType: 'nc',
                payload: ncPayload,
                workshopId: db.saas_state?.workshopData?.id || 'desconocido'
            })
        })
        .then(response => {
            const contentType = response.headers.get("content-type");
            if (contentType && contentType.includes("html")) {
                throw new Error("El servidor backend retornó HTML en lugar de JSON. Verifique su URL del backend en Ajustes.");
            }
            if (!response.ok) {
                return response.json().then(errData => {
                    const errMsg = errData.message || errData.error || 'Error al emitir Nota de Crédito';
                    return Promise.reject(new Error(errMsg));
                }, () => {
                    return Promise.reject(new Error(`Error de conexión (Código ${response.status}).`));
                });
            }
            return response.json();
        })
        .then(data => {
            saveDteLogToFirestore(
                "Nota de Crédito DTE",
                db.saas_state?.workshopData?.id || 'desconocido',
                "nc",
                ncPayload,
                200,
                data,
                endpoint
            );
            processLocalNcSuccess(data);
        })
        .catch(err => {
            saveDteLogToFirestore(
                "Nota de Crédito DTE (Fallo)",
                db.saas_state?.workshopData?.id || 'desconocido',
                "nc",
                ncPayload,
                500,
                { error: err.message },
                endpoint
            );
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Transmitir Nota de Crédito';
            showToast(err.message, "danger");
        });
    });
}
