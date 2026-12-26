/**
 * Mecanic OS - Presupuestos: Editor de Presupuesto
 */

import {
    getDatabase,
    saveDatabase,
    getActiveUser,
    getWorkshopConfig
} from '../../../app.js?v=102';
import {
    showToast,
    escapeHtml,
    makeSelectSearchable,
    matchesMultiFieldSearch,
    getNombreProducto
} from '../../utils.js?v=95';
import { peekNextBudgetCorrelativo, assignBudgetCorrelativo } from '../../correlativo.js?v=2';
import { stripProductApplication, calculateBudgetTotals } from './totals.js?v=1';
import { exportBudgetPDF, downloadBudgetPdf } from './pdf_export.js?v=13';
import { openSendBudgetEmailModal } from './email_modals.js?v=13';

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

        if (immediate === true) {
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
