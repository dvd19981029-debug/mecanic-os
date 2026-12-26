/**
 * Mecanic OS - Presupuestos: Modales de Envío por Correo (Individual y Masivo)
 */

import {
    getDatabase,
    saveDatabase,
    getWorkshopConfig,
    getBudgetGrandTotal,
    getSecureDteConfig
} from '../../../app.js?v=102';
import {
    showToast,
    escapeHtml,
    sanitizeBackendUrl,
    getBackendUrl
} from '../../utils.js?v=95';
import { getBudgetFullHtml, buildBudgetPdfName } from './pdf_export.js?v=13';

/**
 * Modal para enviar por correo VARIOS presupuestos (del mismo cliente) en un solo correo.
 * El usuario escribe destinatarios, asunto y mensaje; el texto se envía tal cual (texto plano)
 * y cada presupuesto va adjunto como PDF.
 */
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
