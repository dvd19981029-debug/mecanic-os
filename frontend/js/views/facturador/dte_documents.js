/**
 * Mecanic OS - Facturador: Validación de contribuyente, PDF, Correo y Ticket DTE
 */

import {
    getDatabase,
    getWorkshopConfig,
    getBudgetGrandTotal,
    getSecureDteConfig
} from '../../../app.js?v=103';
import {
    showToast,
    escapeHtml,
    sanitizeBackendUrl,
    getBackendUrl,
    safe
} from '../../utils.js?v=72';
import { calculateBudgetTotals } from '../presupuestos.js?v=179';

export function missingContributorFields(c) {
    c = c || {};
    const miss = [];
    if (!String(c.NRC || '').replace(/\D/g, '')) miss.push('NRC');
    if (!String(c.NIT || c.DUI || c['Num Doc'] || c.Num_Documento || '').replace(/\D/g, '')) miss.push('NIT/DUI');
    if (String(c.Codigo_Actividad || c.Giro || '').replace(/\D/g, '').length < 5) miss.push('Actividad económica (giro)');
    if (!String(c.Direccion || '').trim()) miss.push('Dirección');
    if (!(c.Departamento || c.Depto)) miss.push('Departamento');
    if (!c.Municipio) miss.push('Municipio');
    return miss;
}

export async function viewDtePdf(dteId) {
    try {
        const db = getDatabase();
        const dteCfg = (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.dte_config) ||
                       getSecureDteConfig();
        
        const apiKey = dteCfg.apiKey || '';
        const baseUrl = sanitizeBackendUrl(dteCfg.backendUrl || getBackendUrl(db));
        const isSimulated = !apiKey || apiKey.trim() === '' || apiKey.startsWith('simulado_');

        if (isSimulated) {
            showToast("Simulación: Abriendo representación gráfica del DTE...", "info");
            alert("En modo de simulación, no hay un PDF real en los servidores de FacturaLlama. Cuando use su API Key real en producción, este botón abrirá la representación gráfica oficial del DTE.");
            return;
        }

        if (!baseUrl) {
            showToast("Error: Configure la URL de su servidor backend proxy en Ajustes para descargar el PDF.", "danger");
            return;
        }

        showToast("Generando representación gráfica del DTE...", "info");

        const response = await fetch(`${baseUrl}/api/dte/pdf`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ apiKey, dteId })
        });

        if (!response.ok) {
            throw new Error(`Error al recuperar PDF (Código ${response.status})`);
        }

        const blob = await response.blob();
        if ((window.AndroidPrint && typeof window.AndroidPrint.shareBase64Pdf === 'function') ||
            (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AndroidPrint && typeof window.Capacitor.Plugins.AndroidPrint.shareBase64Pdf === 'function')) {
            const reader = new FileReader();
            reader.onloadend = () => {
                const res = String(reader.result || '');
                const base64Data = res.includes(',') ? res.split(',')[1] : res;
                const dteFileName = `DTE-${String(dteId || 'Documento').replace(/[^0-9A-Za-z_-]/g, '_')}.pdf`;
                if (window.AndroidPrint && typeof window.AndroidPrint.shareBase64Pdf === 'function') {
                    window.AndroidPrint.shareBase64Pdf(base64Data, dteFileName);
                } else {
                    window.Capacitor.Plugins.AndroidPrint.shareBase64Pdf({ base64: base64Data, fileName: dteFileName });
                }
            };
            reader.readAsDataURL(blob);
            return;
        }
        const blobUrl = URL.createObjectURL(blob);
        const pdfWin = window.open(blobUrl, '_blank');
        if (pdfWin) {
            pdfWin.opener = null;
        } else {
            showToast("Error: El navegador bloqueó la ventana emergente del PDF. Por favor permita las ventanas emergentes.", "danger");
        }
    } catch (err) {
        console.error(err);
        showToast("Error al obtener el PDF del DTE: " + err.message, "danger");
    }
}

export async function sendDteEmailToClient(genCode, budgetId) {
    try {
        const db = getDatabase();
        let p = (db.presupuestos || []).find(pres => String(pres['ID Presupuesto']) === String(budgetId) || String(pres.id) === String(budgetId));
        if (!p) {
            p = (db['43 Venta Rapida'] || []).find(vr => String(vr.ID_Venta_Rapida) === String(budgetId) || String(vr.id) === String(budgetId));
            if (!p) {
                p = (db.ventas || []).find(v => (v.codigoGeneracion === genCode || v.controlNumber === genCode || String(v['ID Presupuesto']) === String(budgetId)));
            }
        }

        const client = (db.clientes || []).find(c => String(c.Codigo_Cliente) === String(p?.Codigo_Cliente || p?.Cliente)) || {};
        const defaultEmail = client.Correo || p?.Correo || p?.email || '';

        const modalId = 'modal-resend-dte-email';
        const oldModal = document.getElementById(modalId);
        if (oldModal) oldModal.remove();

        const clientName = client.Nombre || p?.Nombre || 'Cliente';
        const controlNum = p?.mhControlNumber || p?.Num_Control || p?.controlNumber || genCode;
        const totalNum = p ? getBudgetGrandTotal(p, db) : 0;
        const totalAmount = totalNum > 0 ? totalNum.toFixed(2) : ((p?.Total || p?.Monto_Total) ? parseFloat(p?.Total || p?.Monto_Total).toFixed(2) : '0.00');
        const docType = (p?.Doc_a_Emitir === 'CREDITO FISCAL' || p?.Tipo_DTE === 'CREDITO FISCAL') ? 'Crédito Fiscal (CCF)' : 'Factura Electrónica (FE)';

        const modalHtml = `
            <div class="modal-backdrop" id="${modalId}" style="position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.7); backdrop-filter:blur(5px); z-index:99999; display:flex; align-items:center; justify-content:center;">
                <div class="glass-card" style="width:90%; max-width:480px; padding:1.5rem; border-radius:12px; background:var(--bg-surface, #1e293b); border:1px solid rgba(255,255,255,0.15); box-shadow:0 20px 40px rgba(0,0,0,0.6); color:var(--text-primary, #f8fafc);">
                    
                    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-color, rgba(255,255,255,0.1)); padding-bottom:0.75rem; margin-bottom:1rem;">
                        <h3 style="margin:0; font-size:1.1rem; color:var(--text-primary); display:flex; align-items:center; gap:0.5rem;">
                            <i class="fa-solid fa-paper-plane" style="color:#60a5fa;"></i> Reenviar DTE por Correo
                        </h3>
                        <button type="button" id="close-resend-dte-modal" style="background:none; border:none; color:var(--text-muted); font-size:1.2rem; cursor:pointer;">&times;</button>
                    </div>

                    <div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:0.85rem; margin-bottom:1.25rem; font-size:0.85rem;">
                        <div style="display:flex; justify-content:space-between; margin-bottom:0.35rem;">
                            <span style="color:var(--text-muted);">Cliente:</span>
                            <strong style="color:var(--text-primary);">${escapeHtml(clientName)}</strong>
                        </div>
                        <div style="display:flex; justify-content:space-between; margin-bottom:0.35rem;">
                            <span style="color:var(--text-muted);">Documento:</span>
                            <span style="font-weight:600; color:#a78bfa;">${escapeHtml(docType)}</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; margin-bottom:0.35rem;">
                            <span style="color:var(--text-muted);">N° Control:</span>
                            <span style="font-family:monospace; font-size:0.8rem; color:var(--text-primary);">${escapeHtml(controlNum)}</span>
                        </div>
                        <div style="display:flex; justify-content:space-between;">
                            <span style="color:var(--text-muted);">Monto Total:</span>
                            <strong style="color:var(--success, #4ade80);">$${totalAmount}</strong>
                        </div>
                    </div>

                    <form id="form-resend-dte-email">
                        <div class="form-group" style="margin-bottom:1.25rem;">
                            <label style="display:block; font-size:0.85rem; font-weight:600; margin-bottom:0.4rem; color:var(--text-primary);">
                                Correo del Destinatario:
                            </label>
                            <div style="position:relative;">
                                <i class="fa-solid fa-envelope" style="position:absolute; left:0.75rem; top:50%; transform:translateY(-50%); color:var(--text-muted); font-size:0.85rem;"></i>
                                <input type="email" id="resend-target-email" required value="${escapeHtml(defaultEmail)}" placeholder="ejemplo@cliente.com" autocomplete="off" style="width:100%; padding:0.55rem 0.75rem 0.55rem 2.2rem; background:var(--bg-input, rgba(0,0,0,0.3)); border:1px solid var(--border-color, rgba(255,255,255,0.15)); border-radius:6px; color:var(--text-primary); font-size:0.9rem;">
                            </div>
                            <small style="display:block; margin-top:0.35rem; color:var(--text-muted); font-size:0.75rem;">
                                Puedes modificar este correo si el cliente solicita recibirlo en una dirección diferente.
                            </small>
                        </div>

                        <div style="display:flex; justify-content:flex-end; gap:0.75rem; border-top:1px solid var(--border-color, rgba(255,255,255,0.1)); padding-top:1rem;">
                            <button type="button" class="btn btn-secondary" id="btn-cancel-resend-dte" style="padding:0.55rem 1.1rem; font-size:0.85rem;">Cancelar</button>
                            <button type="submit" class="btn btn-primary" id="btn-confirm-resend-dte" style="padding:0.55rem 1.3rem; font-size:0.85rem; background:#60a5fa; border:none; color:#0f172a; font-weight:700;">
                                <i class="fa-solid fa-paper-plane"></i> Enviar Correo
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);

        const modalEl = document.getElementById(modalId);
        const closeModal = () => modalEl.remove();

        document.getElementById('close-resend-dte-modal').addEventListener('click', closeModal);
        document.getElementById('btn-cancel-resend-dte').addEventListener('click', closeModal);

        const emailInput = document.getElementById('resend-target-email');
        setTimeout(() => {
            emailInput.focus();
            if (emailInput.value) emailInput.select();
        }, 100);

        document.getElementById('form-resend-dte-email').addEventListener('submit', async (e) => {
            e.preventDefault();
            const recipientEmail = emailInput.value.trim();
            if (!recipientEmail || !recipientEmail.includes('@')) {
                showToast("Por favor ingrese un correo electrónico válido.", "warning");
                return;
            }

            const sendBtn = document.getElementById('btn-confirm-resend-dte');
            sendBtn.disabled = true;
            sendBtn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Enviando...`;

            try {
                const dteCfg = (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.dte_config) ||
                               getSecureDteConfig();
                const apiKey = dteCfg.apiKey || '';
                const workshopUid = (db.saas_state && db.saas_state.workshopUid) || 'desconocido';
                const baseUrl = sanitizeBackendUrl(dteCfg.backendUrl || getBackendUrl(db));

                if (!baseUrl) {
                    showToast("Error: URL del servidor backend no configurada.", "danger");
                    sendBtn.disabled = false;
                    sendBtn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Enviar Correo`;
                    return;
                }

                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 45000);

                const wsConfig = getWorkshopConfig(db);
                const workshopName = (db.config_taller && (db.config_taller.nombre_comercial || db.config_taller.nombre || db.config_taller.alias)) ||
                                     wsConfig.nombre_comercial ||
                                     wsConfig.nombre ||
                                     wsConfig.alias ||
                                     (db.ajustes && (db.ajustes.Razon_Social || db.ajustes.Nombre_Taller || db.ajustes.Nombre_Comercial)) ||
                                     (db.saas_state && db.saas_state.workshopData && (db.saas_state.workshopData.Nombre_Comercial || db.saas_state.workshopData.Razon_Social || db.saas_state.workshopData.Nombre_Taller)) ||
                                     'MISTER CARS, S.A.S de C.V.';

                const response = await fetch(`${baseUrl}/api/dte/resend-email`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    signal: controller.signal,
                    body: JSON.stringify({
                        apiKey: apiKey,
                        workshopId: workshopUid,
                        workshopName: workshopName,
                        dteId: genCode,
                        codigoGeneracion: genCode,
                        recipientEmail: recipientEmail,
                        clienteNombre: clientName,
                        numeroControl: controlNum,
                        mhDteUrl: p?.mhDteUrl || '',
                        tipoDocumento: docType,
                        montoTotal: totalAmount
                    })
                });
                clearTimeout(timeoutId);

                const resData = await response.json();
                closeModal();

                if (response.ok && resData.success) {
                    showToast(`✅ DTE enviado exitosamente a ${recipientEmail}`, "success");
                } else {
                    showToast(`Error al enviar correo: ${resData.message || 'Error del servidor'}`, "danger");
                }
            } catch (err) {
                console.error(err);
                const isAbort = err.name === 'AbortError' || (err.message && err.message.includes('aborted'));
                const errMsg = isAbort ? "El servidor tardó en responder al despertar. Por favor intenta enviar de nuevo." : err.message;
                showToast("Error al reenviar el correo: " + errMsg, "danger");
                sendBtn.disabled = false;
                sendBtn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Enviar Correo`;
            }
        });

    } catch (err) {
        console.error(err);
        showToast("Error al abrir modal de reenvío: " + err.message, "danger");
    }
}

export function printDteTicket(presId) {
    try {
        const db = getDatabase();
        let p = db.presupuestos.find(pres => pres['ID Presupuesto'] === presId || pres.controlNumber === presId || pres.mhControlNumber === presId);
        let isQuickSale = false;
        if (!p) {
            p = (db['43 Venta Rapida'] || []).find(vr => vr.ID_Venta_Rapida === presId || vr.controlNumber === presId || vr.mhControlNumber === presId);
            if (!p) {
                showToast("Error: Venta o Presupuesto no encontrado.", "danger");
                return;
            }
            isQuickSale = true;
        }

        const client = db.clientes.find(c => c.Codigo_Cliente === (p.Codigo_Cliente || p.Cliente)) || {
            Nombre: p.Nombre,
            NIT: p.NIT || p.DUI || p['Num Doc'],
            NRC: p.NRC,
            Giro: p.Giro,
            Direccion: p.Direccion
        };
        const wsConfig = getWorkshopConfig(db);

        let prodItems = isQuickSale ? (p.productos || []) : (db.detalle_productos || db['21 Detalle Presupuesto Producto'] || []).filter(item => item['ID_Presupuesto DPP'] === presId);
        let laborItems = isQuickSale ? (p.mano_obra || []) : (db.detalle_mano_obra || db['11 Detalle Mano de Obra'] || []).filter(item => item['ID_Presupuesto MO'] === presId);

        if (prodItems.length === 0 && Array.isArray(p.productos) && p.productos.length > 0) {
            prodItems = p.productos;
        }
        if (laborItems.length === 0 && Array.isArray(p.mano_obra) && p.mano_obra.length > 0) {
            laborItems = p.mano_obra;
        }

        let subtotal = 0;
        let discount = 0;
        let netSubtotal = 0;
        let subtotalConDescuento = 0;
        let iva = 0;
        let grandTotal = 0;
        let baseParaImpuestos = 0;
        let retention = 0;
        let perception = 0;
        let preciosConIva = wsConfig.features && wsConfig.features.precios_con_iva === true;
        const isCCF = p.Doc_a_Emitir === 'CREDITO FISCAL' || p['Tipo Doc'] === 'CREDITO FISCAL';
        const taxRate = parseFloat(p['% Impuesto'] !== undefined ? p['% Impuesto'] : 0.13);

        if (!isQuickSale) {
            const calc = calculateBudgetTotals({
                budget: p,
                products: prodItems,
                labor: laborItems,
                ws: wsConfig,
                client: client,
                db: db
            });
            subtotal = calc.totals.subtotal;
            discount = calc.totals.discount;
            netSubtotal = calc.totals.netSubtotal;
            subtotalConDescuento = calc.totals.netSubtotal;
            iva = calc.totals.iva;
            retention = calc.totals.retVal;
            perception = calc.totals.percVal;
            grandTotal = calc.totals.grandTotal;
            baseParaImpuestos = calc.totals.taxBase;
            preciosConIva = calc.config.preciosConIva;
            
            const isTallerGrande = wsConfig.clasificacion_tributaria === 'Gran contribuyente';
            if (isTallerGrande && baseParaImpuestos >= 100.00) {
                perception = baseParaImpuestos * 0.01;
            } else if (client.AplicaPercepcion > 0) {
                perception = baseParaImpuestos * parseFloat(client.AplicaPercepcion);
            }
            
            const isGranContribCliente = client['Categoría Contribuyente'] === 'GRANDE' || client.AplicaRetencion > 0;
            if (isGranContribCliente && baseParaImpuestos >= 100.00) {
                retention = baseParaImpuestos * 0.01;
            }
            
            grandTotal = (preciosConIva ? netSubtotal : netSubtotal + iva) + perception - retention;
        } else {
            prodItems.forEach(item => subtotal += parseFloat(item.PrecioUnitario || item.price || 0) * parseInt(item.Cantidad || item.qty || 1));
            laborItems.forEach(item => subtotal += parseFloat(item.PrecioUnitario || item.price || 0) * parseInt(item.Cantidad || item.qty || 1));
            discount = parseFloat(p.Descuento || p.descuento || 0);
            subtotalConDescuento = Math.max(0, subtotal - discount);
            netSubtotal = subtotalConDescuento;
            if (preciosConIva) {
                grandTotal = subtotalConDescuento;
                baseParaImpuestos = subtotalConDescuento / 1.13;
                iva = subtotalConDescuento - baseParaImpuestos;
            } else {
                iva = subtotalConDescuento * taxRate;
                grandTotal = subtotalConDescuento + iva;
                baseParaImpuestos = subtotalConDescuento;
            }
            
            const isTallerGrande = wsConfig.clasificacion_tributaria === 'Gran contribuyente';
            if (isTallerGrande && baseParaImpuestos >= 100.00) {
                perception = baseParaImpuestos * 0.01;
            } else if (client.AplicaPercepcion > 0) {
                perception = baseParaImpuestos * parseFloat(client.AplicaPercepcion);
            }
            
            const isGranContrib = client['Categoría Contribuyente'] === 'GRANDE' || client.AplicaRetencion > 0;
            if (isGranContrib && baseParaImpuestos >= 100.00) {
                retention = baseParaImpuestos * 0.01;
            }
            grandTotal = grandTotal + perception - retention;
            if (p.total !== undefined || p.Total !== undefined) {
                const storedTotal = parseFloat(p.total !== undefined ? p.total : p.Total);
                if (storedTotal > 0 && Math.abs(grandTotal - storedTotal) < 0.05) {
                    grandTotal = storedTotal;
                }
            }
        }

        const genCode = p.codigoGeneracion || p.generationCode || p.controlNumber || 'N/A';
        const ctrlNum = p.mhControlNumber || p.Num_Control || p.controlNumber || 'N/A';
        const seal = p.receptionSeal || p.selloRecepcion || '';
        const dteDateFormatted = p.Fecha_Facturacion ? new Date(p.Fecha_Facturacion).toLocaleString('es-SV') : new Date().toLocaleString('es-SV');
        const dteDateIso = p.Fecha_Facturacion ? new Date(p.Fecha_Facturacion).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];
        const mhQrUrl = p.mhDteUrl || `https://admin.factura.gob.sv/consultaPublica?ambiente=01&codGen=${genCode}&fechaEmi=${dteDateIso}`;
        
        const ticketWindow = window.open('', '_blank', 'width=400,height=600');
        if (!ticketWindow) {
            showToast("Error: El navegador bloqueó la ventana emergente de impresión.", "danger");
            return;
        }

        ticketWindow.document.write(`
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Ticket DTE - ${presId}</title>
    <style>
        @page {
            size: 70mm auto;
            margin: 0;
        }
        html, body {
            margin: 0;
            padding: 0;
            background-color: #eaeaea;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            font-size: 12px;
            color: #111;
            -webkit-print-color-adjust: exact;
        }
        .control-bar {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            height: 50px;
            background: rgba(30, 30, 30, 0.9);
            backdrop-filter: blur(8px);
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0 20px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
            z-index: 1000;
        }
        .control-bar span {
            color: #fff;
            font-weight: 500;
            font-size: 14px;
        }
        .btn-action {
            padding: 6px 14px;
            font-size: 13px;
            border-radius: 4px;
            border: none;
            cursor: pointer;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            text-decoration: none;
        }
        .btn-print {
            background-color: #2ecc71;
            color: white;
        }
        .btn-print:hover {
            background-color: #27ae60;
        }
        .btn-close {
            background-color: #e74c3c;
            color: white;
        }
        .btn-close:hover {
            background-color: #c0392b;
        }
        .receipt-container {
            width: 70mm;
            min-height: 100vh;
            margin: 70px auto 30px auto;
            background: white;
            box-shadow: 0 4px 15px rgba(0,0,0,0.15);
            box-sizing: border-box;
            padding: 6mm 4mm;
            position: relative;
        }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .bold { font-weight: bold; }
        .divider {
            border-top: 1px dashed #444;
            margin: 8px 0;
            height: 0;
        }
        .double-divider {
            border-top: 3px double #444;
            margin: 8px 0;
            height: 0;
        }
        .info-table {
            width: 100%;
            font-size: 11px;
            margin: 6px 0;
        }
        .info-table td {
            padding: 2px 0;
            vertical-align: top;
        }
        .info-table td.label {
            font-weight: bold;
            width: 35%;
            color: #333;
        }
        .items-table {
            width: 100%;
            border-collapse: collapse;
            margin: 10px 0;
            font-size: 11px;
        }
        .items-table th {
            border-bottom: 1px solid #000;
            padding: 4px 0;
            font-weight: bold;
            font-size: 10px;
            text-transform: uppercase;
        }
        .items-table td {
            padding: 5px 0;
            vertical-align: top;
        }
        .totals-table {
            width: 100%;
            font-size: 11px;
            margin-top: 5px;
        }
        .totals-table td {
            padding: 3px 0;
        }
        .totals-table tr.total-row td {
            font-size: 13px;
            font-weight: bold;
            border-top: 1px solid #000;
            padding-top: 6px;
        }
        .code-box {
            font-family: monospace;
            font-size: 9px;
            background: #f8f9fa;
            border: 1px solid #e9ecef;
            padding: 4px;
            border-radius: 3px;
            word-break: break-all;
            display: block;
            margin-top: 2px;
            color: #333;
        }
        .qr-section {
            margin: 15px 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 6px;
        }
        .qr-image {
            width: 90px;
            height: 90px;
            border: 1px solid #ddd;
            padding: 4px;
            background: #fff;
        }
        .qr-label {
            font-size: 8px;
            color: #666;
            text-align: center;
            max-width: 150px;
        }
        @media print {
            html, body {
                background-color: white !important;
                margin: 0 auto !important;
                padding: 0 !important;
                width: 70mm !important;
                max-width: 70mm !important;
                display: flex !important;
                justify-content: center !important;
                align-items: flex-start !important;
            }
            .control-bar {
                display: none !important;
            }
            .receipt-container {
                width: 70mm !important;
                max-width: 70mm !important;
                margin: 0 auto !important;
                padding: 4mm 2mm !important;
                box-shadow: none !important;
                min-height: auto !important;
                box-sizing: border-box !important;
            }
            .divider {
                border-top: 1px dashed black;
            }
            .double-divider {
                border-top: 3px double black;
            }
            .code-box {
                background: none;
                border: none;
                padding: 0;
            }
        }
    </style>
</head>
<body>
    <div class="control-bar no-print">
        <span>Vista Previa del Ticket DTE</span>
        <div style="display: flex; gap: 10px;">
            <button onclick="window.print()" class="btn-action btn-print">
                <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" style="vertical-align: middle; margin-right: 4px;"><path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6z"></path></svg>Imprimir
            </button>
            <button onclick="window.close()" class="btn-action btn-close">Cerrar Ventana</button>
        </div>
    </div>
    <div class="receipt-container">
        <div class="text-center">
            <h3 style="margin: 0 0 4px 0; font-size: 15px; font-weight: 800; text-transform: uppercase;">${wsConfig.nombre || 'TALLER MECÁNICO'}</h3>
            <p style="margin: 2px 0; font-size: 11px;">${wsConfig.giro || 'Servicios Mecánicos'}</p>
            <p style="margin: 2px 0; font-size: 10px; color: #555;">${wsConfig.direccion || ''}</p>
            <p style="margin: 2px 0; font-size: 10px;">TEL: ${wsConfig.telefono || ''}</p>
            <p style="margin: 2px 0; font-size: 10px;">NIT: ${wsConfig.nit || ''} • NRC: ${wsConfig.nrc || ''}</p>
            <div class="divider"></div>
            <h4 style="margin: 4px 0; font-size: 11px; letter-spacing: 0.5px; font-weight: 700;">DOCUMENTO TRIBUTARIO ELECTRÓNICO</h4>
            <h4 style="margin: 2px 0; font-size: 12px; font-weight: 800; color: #000;">${isCCF ? 'COMPROBANTE DE CRÉDITO FISCAL' : 'FACTURA DE CONSUMIDOR FINAL'}</h4>
        </div>
        <div class="divider"></div>
        <table class="info-table">
            <tr>
                <td class="label">Código Gen:</td>
                <td><span class="code-box">${genCode}</span></td>
            </tr>
            <tr>
                <td class="label">Num Control:</td>
                <td><strong>${ctrlNum}</strong></td>
            </tr>
            <tr>
                <td class="label">Sello Rec:</td>
                <td><span class="code-box">${seal}</span></td>
            </tr>
            <tr>
                <td class="label">Fecha Emisión:</td>
                <td>${dteDateFormatted}</td>
            </tr>
        </table>
        <div class="divider"></div>
        <table class="info-table">
            <tr>
                <td class="label">Cliente:</td>
                <td>${client.Nombre}</td>
            </tr>
            <tr>
                <td class="label">NIT/DUI:</td>
                <td>${client.NIT || client['Num Doc'] || 'N/A'}</td>
            </tr>
            ${safe(isCCF ? `
            <tr>
                <td class="label">NRC:</td>
                <td>${client.NRC || 'N/A'}</td>
            </tr>
            <tr>
                <td class="label">Giro:</td>
                <td>${client.Giro || 'N/A'}</td>
            </tr>
            <tr>
                <td class="label">Dirección:</td>
                <td>${client.Direccion || 'N/A'}</td>
            </tr>
            ` : '')}
            <tr>
                <td class="label">Placa Auto:</td>
                <td>${p.Placas || p.Placa || 'N/A'}</td>
            </tr>
            ${safe(p.Vehiculo ? `
            <tr>
                <td class="label">Vehículo:</td>
                <td>${escapeHtml(p.Vehiculo)}</td>
            </tr>` : '')}
            ${safe(((p.Observaciones && p.Observaciones !== 'Venta directa de mostrador') || (p[' Observaciones'] && p[' Observaciones'] !== 'Venta directa de mostrador')) ? `
            <tr>
                <td class="label">Observaciones:</td>
                <td>${escapeHtml(p.Observaciones || p[' Observaciones'])}</td>
            </tr>` : '')}
        </table>
        <div class="divider"></div>
        <table class="items-table">
            <thead>
                <tr>
                    <th style="text-align: center; vertical-align: middle; white-space: nowrap; width: 45%;">DESCRIPCIÓN</th>
                    <th style="text-align: center; vertical-align: middle; white-space: nowrap; width: 10%;">CANT</th>
                    <th style="text-align: center; vertical-align: middle; white-space: nowrap; width: 20%;">P.UNIT</th>
                    <th style="text-align: center; vertical-align: middle; white-space: nowrap; width: 25%;">TOTAL</th>
                </tr>
            </thead>
            <tbody>
                ${safe(prodItems.map(item => {
                    const price = parseFloat(item.PrecioUnitario || item.price || 0);
                    const unitPriceDisplay = isCCF ? (preciosConIva ? price / 1.13 : price) : (preciosConIva ? price : price * 1.13);
                    const qty = parseInt(item.Cantidad || item.qty || 1);
                    return `
                    <tr>
                        <td style="word-break: break-word;">${escapeHtml(item.Descripcion || item.desc || '')}</td>
                        <td style="text-align: center;">${qty}</td>
                        <td style="text-align: right;">$${unitPriceDisplay.toFixed(2)}</td>
                        <td style="text-align: right;">$${(unitPriceDisplay * qty).toFixed(2)}</td>
                    </tr>
                    `;
                }).join(''))}
                ${safe(laborItems.map(item => {
                    const price = parseFloat(item.PrecioUnitario || item.price || 0);
                    const unitPriceDisplay = isCCF ? (preciosConIva ? price / 1.13 : price) : (preciosConIva ? price : price * 1.13);
                    const qty = parseInt(item.Cantidad || item.qty || 1);
                    return `
                    <tr>
                        <td style="word-break: break-word;">${escapeHtml(item.Descripcion || item.desc || '')}</td>
                        <td style="text-align: center;">${qty}</td>
                        <td style="text-align: right;">$${unitPriceDisplay.toFixed(2)}</td>
                        <td style="text-align: right;">$${(unitPriceDisplay * qty).toFixed(2)}</td>
                    </tr>
                    `;
                }).join(''))}
            </tbody>
        </table>
        <div class="double-divider"></div>
        <table class="totals-table">
            ${isCCF ? `
            <tr>
                <td>Subtotal Neto:</td>
                <td class="text-right">$ ${baseParaImpuestos.toFixed(2)}</td>
            </tr>
            ${safe(discount > 0 ? `
            <tr>
                <td style="color: #c0392b;">Descuento:</td>
                <td class="text-right" style="color: #c0392b;">- $ ${discount.toFixed(2)}</td>
            </tr>` : '')}
            <tr>
                <td>IVA (13%):</td>
                <td class="text-right">$ ${iva.toFixed(2)}</td>
            </tr>
            ` : `
            <tr>
                <td>Subtotal:</td>
                <td class="text-right">$ ${(discount > 0 ? subtotal : subtotalConDescuento).toFixed(2)}</td>
            </tr>
            ${safe(discount > 0 ? `
            <tr>
                <td style="color: #c0392b;">Descuento:</td>
                <td class="text-right" style="color: #c0392b;">- $ ${discount.toFixed(2)}</td>
            </tr>` : '')}
            `}
            ${safe(perception > 0 ? `
            <tr>
                <td>Percepción:</td>
                <td class="text-right">+ $ ${perception.toFixed(2)}</td>
            </tr>` : '')}
            ${safe(retention > 0 ? `
            <tr>
                <td>Retención (1%):</td>
                <td class="text-right">- $ ${retention.toFixed(2)}</td>
            </tr>` : '')}
            <tr class="total-row">
                <td>TOTAL A PAGAR:</td>
                <td class="text-right">$ ${grandTotal.toFixed(2)}</td>
            </tr>
        </table>
        <div class="divider"></div>
        
        <div class="qr-section">
            <img class="qr-image" src="https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${encodeURIComponent(mhQrUrl)}" alt="QR DTE Verification" onerror="this.style.display='none'">
            <div class="qr-label">Escanee para verificar el documento electrónico DTE ante el Ministerio de Hacienda</div>
        </div>
        
        <div class="divider"></div>
        <div class="text-center" style="font-size: 9px; margin-top: 10px; color: #555;">
            <p style="margin: 2px 0; font-weight: bold;">¡Gracias por su preferencia!</p>
            <p style="margin: 2px 0;">Software de Facturación MecanicOS</p>
        </div>
    </div>
    <script>
        window.onload = function() {
            setTimeout(function() {
                window.print();
            }, 500);
        }
    </script>
</body>
</html>
        `);
        ticketWindow.document.close();
        ticketWindow.opener = null;
    } catch (err) {
        console.error("Error al imprimir ticket DTE:", err);
        showToast("Error al generar ticket DTE: " + err.message, "danger");
    }
}
