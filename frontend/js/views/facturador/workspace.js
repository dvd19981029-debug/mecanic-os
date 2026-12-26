/**
 * Mecanic OS - Facturador: Espacio de trabajo de emisión directa de DTE
 */

import {
    getDatabase,
    saveDatabase,
    getActiveUser,
    getWorkshopConfig,
    getClientPendingBalance,
    generateUUID,
    getSecureDteConfig,
    DEPARTAMENTOS_CODES,
    MUNICIPIOS_CODES
} from '../../../app.js?v=103';
import {
    showToast,
    escapeHtml,
    sanitizeBackendUrl,
    getBackendUrl,
    safe,
    saveDteLogToFirestore,
    showDteErrorModal
} from '../../utils.js?v=72';
import { calculateBudgetTotals } from '../presupuestos.js?v=179';
import { missingContributorFields } from './dte_documents.js?v=20';

export function renderInvoicingWorkspace(container, presId) {
    const db = getDatabase();
    const p = db.presupuestos.find(b => b['ID Presupuesto'] === presId);
    if (!p) {
        container.innerHTML = html`
            <div class="glass-card" style="text-align: center; padding: 3rem;">
                <h3 style="color: var(--danger);">Presupuesto no encontrado</h3>
                <a href="#facturador" class="btn btn-secondary" style="margin-top: 1rem;"><i class="fa-solid fa-arrow-left"></i> Volver al Listado</a>
            </div>
        `;
        return;
    }
    
    const pClientCode = (p.Codigo_Cliente || p['Codigo Cliente'] || p.Cliente || '').toString().trim();
    const client = db.clientes.find(c => (c.Codigo_Cliente || '').toString().trim() === pClientCode) || { Nombre: p.Nombre };

    if (p.Estado == 3) {
        container.innerHTML = html`
            <div style="margin-bottom: 1.5rem;">
                <a href="#facturador" class="btn btn-secondary" style="display: inline-flex; align-items: center; gap: 0.25rem;"><i class="fa-solid fa-arrow-left"></i> Volver al Listado</a>
            </div>
            
            <div class="glass-card" style="text-align: center; padding: 3rem 1.5rem; border-color: var(--warning);">
                <i class="fa-solid fa-circle-check" style="font-size: 4rem; color: var(--success); margin-bottom: 1rem;"></i>
                <h3 style="color: var(--success);">Presupuesto ya Facturado</h3>
                <p style="color: var(--text-secondary); margin-top: 0.5rem; max-width: 500px; margin-left: auto; margin-right: auto; font-size: 0.95rem;">
                    Este presupuesto (ID: <strong>${presId}</strong>) ya ha sido procesado y transmitido con éxito al Ministerio de Hacienda.
                </p>
                <div style="background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 1rem; max-width: 450px; margin: 1.5rem auto; text-align: left; font-size: 0.85rem;">
                    <p style="margin-bottom: 0.4rem;"><strong>Documento Emitido:</strong> ${p.Doc_a_Emitir || 'N/A'}</p>
                    <p style="margin-bottom: 0.4rem;"><strong>Código de Generación (UUID):</strong> <code style="color: var(--cyan); word-break: break-all;">${p.controlNumber || 'N/A'}</code></p>
                    <p style="margin-bottom: 0.4rem;"><strong>Número de Control:</strong> <strong style="color: var(--success); font-family: monospace;">${p.mhControlNumber || 'N/A'}</strong></p>
                    <p style="margin-bottom: 0;"><strong>Fecha de Facturación:</strong> ${p.Fecha_Facturacion ? new Date(p.Fecha_Facturacion).toLocaleString() : 'N/A'}</p>
                </div>
                <div style="margin-top: 1.5rem; display: flex; gap: 1rem; justify-content: center;">
                    <a href="#facturador" onclick="localStorage.setItem('mecanic_os_facturador_active_tab', 'issued')" class="btn btn-primary"><i class="fa-solid fa-list-check"></i> Ver Historial de DTEs</a>
                </div>
            </div>
        `;
        return;
    }
    
    container.innerHTML = html`
        <div style="margin-bottom: 1.5rem;">
            <a href="#facturador" class="btn btn-secondary" style="display: inline-flex; align-items: center; gap: 0.25rem;"><i class="fa-solid fa-arrow-left"></i> Volver al Listado</a>
        </div>
        
        <div class="glass-card" style="margin-bottom: 2rem;">
            <h3>Emitir Documento Tributario Electrónico (DTE MH)</h3>
            <p style="color: var(--text-secondary); font-size: 0.85rem; margin-bottom: 1.5rem;">Genera y firma comprobantes de facturación digital con validación directa del Ministerio de Hacienda de El Salvador.</p>
            
            <div class="form-row" style="grid-template-columns: 1.5fr 1fr; gap: 1.5rem;">
                <div>
                    <div id="invoice-details-box" style="background-color: rgba(255, 255, 255, 0.01); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 1.25rem;">
                        <!-- Injected -->
                    </div>
                </div>
                
                <div class="glass-card" id="invoice-billing-settings" style="height: fit-content; margin: 0; padding: 1.25rem; background-color: rgba(255, 255, 255, 0.02); border: 1px solid var(--border-color);">
                    <h3>Ajustes de Emisión</h3>
                    <div class="form-group" style="margin-top: 1rem;">
                        <label>Tipo de DTE a Emitir</label>
                        <select id="dte-doc-type" style="padding:0.6rem; width:100%;">
                            <option value="FE">Factura Electrónica (Consumidor Final)</option>
                            <option value="CCF">Comprobante de Crédito Fiscal (Empresas)</option>
                        </select>
                    </div>
                    
                    <div class="form-group">
                        <label>Condición de Pago</label>
                        <select id="dte-pay-condition" style="padding:0.6rem; width:100%;">
                            <option value="CONTADO">Contado (Efectivo/Tarjeta/Transferencia)</option>
                            <option value="CREDITO">Crédito (Abonos)</option>
                        </select>
                    </div>
                    
                    <div class="form-group" id="credit-days-group" style="display: none;">
                        <label>Días de Plazo</label>
                        <input type="number" id="dte-credit-days" value="30" min="1" style="padding:0.6rem; width:100%;">
                    </div>
                    
                    <div class="form-group">
                        <label>Forma de Pago Principal</label>
                        <select id="dte-pay-method" style="padding:0.6rem; width:100%;">
                            <option value="01">01 - Efectivo</option>
                            <option value="02">02 - Tarjeta de Crédito/Débito</option>
                            <option value="03">03 - Transferencia / Depósito</option>
                        </select>
                    </div>
                    <div id="dte-pay-extra"></div>
                    
                    <button class="btn btn-success" id="emit-dte-btn" style="width: 100%; margin-top: 1rem; padding: 0.75rem;"><i class="fa-solid fa-signature"></i> Firmar y Transmitir a MH</button>
                </div>
            </div>
        </div>
        
        <!-- Print/DTE Preview area -->
        <div id="dte-emission-result" class="glass-card" style="display: none; border-color: var(--success); margin-top: 2rem;">
            <!-- Render MH seal, generation code and print structure -->
        </div>
    `;
    
    const detailsBox = document.getElementById('invoice-details-box');
    const dteType = document.getElementById('dte-doc-type');
    const dtePayCond = document.getElementById('dte-pay-condition');
    const creditDaysGroup = document.getElementById('credit-days-group');
    const emitBtn = document.getElementById('emit-dte-btn');
    const resultBox = document.getElementById('dte-emission-result');
    
    // Load calculations via unified calculateBudgetTotals
    const wsConfig = getWorkshopConfig(db);
    const prodItems = (db.detalle_productos || db['21 Detalle Presupuesto Producto'] || []).filter(item => item['ID_Presupuesto DPP'] === presId);
    const laborItems = (db.detalle_mano_obra || db['11 Detalle Mano de Obra'] || []).filter(item => item['ID_Presupuesto MO'] === presId);

    const calc = calculateBudgetTotals({
        budget: p,
        products: prodItems,
        labor: laborItems,
        ws: wsConfig,
        client: client,
        db: db
    });

    const subtotal = calc.totals.subtotal;
    const discount = calc.totals.discount;
    const netSubtotal = calc.totals.netSubtotal;
    const iva = calc.totals.iva;
    const baseParaImpuestos = calc.totals.taxBase;
    const preciosConIva = calc.config.preciosConIva;
    
    let perception = calc.totals.percVal;
    let retention = calc.totals.retVal;
    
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
    
    let grandTotal = (preciosConIva ? netSubtotal : netSubtotal + iva) + perception - retention;

    // Auto select DTE document type based on client data
    if (client['Contribuyente?'] === 'SI') {
        dteType.value = 'CCF';
    } else {
        dteType.value = 'FE';
    }
    
    // Auto select payment condition if budget has it set or if client has credit enabled
    const hasCreditEnabled = client['Credito?'] === 'SI';
    const bCond = (p.Condicion || p['Condicion de Pago'] || '').toString().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (bCond === 'CREDITO' || bCond.includes('CREDIT') || hasCreditEnabled) {
        dtePayCond.value = 'CREDITO';
        creditDaysGroup.style.display = 'block';
        if (client['Plazo Credito Días']) {
            const creditDaysInput = document.getElementById('dte-credit-days');
            if (creditDaysInput) {
                creditDaysInput.value = parseInt(client['Plazo Credito Días']);
            }
        }
    } else {
        dtePayCond.value = 'CONTADO';
        creditDaysGroup.style.display = 'none';
    }
    
    detailsBox.innerHTML = html`
        <h4>Detalle del Presupuesto a Facturar</h4>
        <div style="margin: 1rem 0; font-size: 0.85rem; display: flex; flex-direction: column; gap: 0.4rem;">
            <p>Cliente: <strong>${client.Nombre}</strong></p>
            <p>NIT/DUI: ${client.NIT || client['Num Doc'] || 'N/A'}</p>
            <p>Vehículo Placas: <strong style="color: var(--primary);">${p.Placas || 'N/A'}</strong></p>
        </div>
        
        <div style="border-top: 1px dashed var(--border-color); padding-top: 1rem; margin-top: 1rem;">
            <h5 style="margin-bottom:0.75rem;">Ítems a Emitir</h5>
            <div style="display:flex; flex-direction:column; gap:0.4rem;">
                ${safe(calc.items.products.map(item => `<div style="display:flex; justify-content:space-between; font-size:0.8rem;"><span>${item.Cantidad}x ${escapeHtml(item.Descripcion)}</span><span>$ ${item.effectiveLineTotal.toFixed(2)}</span></div>`).join(''))}
                ${safe(calc.items.labor.map(item => `<div style="display:flex; justify-content:space-between; font-size:0.8rem;"><span>${item.Cantidad}x ${escapeHtml(item.Descripcion)}</span><span>$ ${item.effectiveLineTotal.toFixed(2)}</span></div>`).join(''))}
            </div>
        </div>

        <div style="border-top: 1px solid var(--border-color); padding-top: 1rem; margin-top: 1rem; font-size: 0.9rem; display: flex; flex-direction: column; gap: 0.3rem;">
            <div style="display:flex; justify-content:space-between;"><span>Subtotal:</span><span>$ ${subtotal.toFixed(2)}</span></div>
            ${safe(discount > 0 ? `<div style="display:flex; justify-content:space-between; color: var(--warning);"><span>(-) Descuento:</span><span>- $ ${discount.toFixed(2)}</span></div>` : '')}
            ${safe(discount > 0 ? `<div style="display:flex; justify-content:space-between; font-weight:600;"><span>Subtotal Neto:</span><span>$ ${netSubtotal.toFixed(2)}</span></div>` : '')}
            <div style="display:flex; justify-content:space-between;"><span>IVA (13%):</span><span>$ ${iva.toFixed(2)}</span></div>
            ${safe(perception > 0 ? `<div style="display:flex; justify-content:space-between;"><span>Percepción:</span><span>+ $ ${perception.toFixed(2)}</span></div>` : '')}
            ${safe(retention > 0 ? `<div style="display:flex; justify-content:space-between;"><span>Retención (1%):</span><span>- $ ${retention.toFixed(2)}</span></div>` : '')}
            <div style="display:flex; justify-content:space-between; font-weight:700; margin-top:0.5rem; font-size:1.1rem; color:var(--cyan);"><span>TOTAL DTE:</span><span>$ ${grandTotal.toFixed(2)}</span></div>
        </div>
    `;

    dtePayCond.addEventListener('change', (e) => {
        if (e.target.value === 'CREDITO') {
            creditDaysGroup.style.display = 'block';
        } else {
            creditDaysGroup.style.display = 'none';
        }
    });

    const payMethodSelect = document.getElementById('dte-pay-method');
    const payExtraBox = document.getElementById('dte-pay-extra');
    const renderPayExtra = () => {
        const m = payMethodSelect.value;
        if (!(dtePayCond.value === 'CONTADO')) { payExtraBox.innerHTML = ''; return; }
        if (m === '02') {
            payExtraBox.innerHTML = '<div class="form-group" style="margin-top:0.5rem;"><label>N° de Autorización (6 caracteres)</label><input type="text" id="dte-pay-auth" maxlength="6" autocomplete="off" style="padding:0.6rem; width:100%; text-transform:uppercase; font-family:inherit;" placeholder="Ej: A1B2C3"></div>';
        } else if (m === '01') {
            payExtraBox.innerHTML = '<div class="form-group" style="margin-top:0.5rem;"><label>Efectivo recibido ($)</label><input type="number" id="dte-pay-cash" step="0.01" min="0" style="padding:0.6rem; width:100%; font-family:inherit;"><div id="dte-pay-change" style="margin-top:0.4rem; font-weight:700; color:var(--success);"></div></div>';
            document.getElementById('dte-pay-cash').addEventListener('input', (e) => {
                const received = parseFloat(e.target.value);
                const total = grandTotal;
                const out = document.getElementById('dte-pay-change');
                if (isNaN(received)) { out.textContent = ''; return; }
                const change = received - total;
                out.style.color = change < -0.005 ? 'var(--danger)' : 'var(--success)';
                out.textContent = change < -0.005 ? 'Faltan: $ ' + Math.abs(change).toFixed(2) : 'Cambio a entregar: $ ' + Math.max(0, change).toFixed(2);
            });
        } else {
            payExtraBox.innerHTML = '<div class="form-group" style="margin-top:0.5rem;"><label>Banco donde depositó</label><select id="dte-pay-bank" style="padding:0.6rem; width:100%; font-family:inherit;"><option value="">Seleccione el banco...</option><option value="Banco Agrícola">Banco Agrícola</option><option value="Banco Cuscatlán">Banco Cuscatlán</option><option value="Banco Davivienda">Banco Davivienda</option><option value="BAC Credomatic">BAC Credomatic</option><option value="Banco Promerica">Banco Promerica</option><option value="Banco Hipotecario">Banco Hipotecario</option><option value="Banco Industrial">Banco Industrial</option><option value="Banco Azul">Banco Azul</option><option value="Banco Atlántida">Banco Atlántida</option><option value="Banco de Fomento Agropecuario">Banco de Fomento Agropecuario</option></select></div>';
        }
    };
    payMethodSelect.addEventListener('change', renderPayExtra);
    dtePayCond.addEventListener('change', renderPayExtra);
    renderPayExtra();

    emitBtn.addEventListener('click', () => {
        const type = dteType.value;
        const payCond = dtePayCond.value;
        const payMethod = document.getElementById('dte-pay-method').value;
        let payExtra = {};
        if (payCond === 'CONTADO') {
            if (payMethod === '02') {
                const auth = (document.getElementById('dte-pay-auth').value || '').trim().toUpperCase();
                if (!/^[A-Z0-9]{6}$/.test(auth)) {
                    showToast("La autorización de tarjeta debe tener exactamente 6 caracteres (letras o números).", "danger");
                    return;
                }
                payExtra = { Autorizacion: auth };
            } else if (payMethod === '01') {
                const received = parseFloat(document.getElementById('dte-pay-cash').value);
                const totalToPay = grandTotal;
                if (isNaN(received) || received < totalToPay - 0.005) {
                    showToast("Ingrese el efectivo recibido (debe cubrir el total a cobrar).", "danger");
                    return;
                }
                payExtra = { "Efectivo Recibido": Number(received.toFixed(2)), Cambio: Number((received - totalToPay).toFixed(2)) };
            } else {
                const bank = document.getElementById('dte-pay-bank').value;
                if (!bank) {
                    showToast("Seleccione el banco donde el cliente depositó.", "danger");
                    return;
                }
                payExtra = { Banco: bank };
            }
        }

        // Cash Session Validation
        const openSession = (db.cajas_sesiones || []).find(s => s.estado === 'ABIERTA');
        if (!openSession) {
            showToast("Error: Debe abrir una Caja Diaria en el módulo de Control de Caja antes de facturar.", "danger");
            window.location.hash = 'caja';
            return;
        }
        
        // Credit validation
        if (payCond === 'CREDITO') {
            if (client['Credito?'] !== 'SI') {
                showToast("Error: El cliente no tiene una línea de crédito autorizada.", "danger");
                return;
            }
            const creditLimit = parseFloat(client['Monto Credito'] || client.Monto_Credito || 0);
            const pendingBalance = getClientPendingBalance(client.Codigo_Cliente, db);
            if (pendingBalance + grandTotal > creditLimit) {
                showToast(`Límite de crédito excedido: Saldo actual $${pendingBalance.toFixed(2)} + Nueva Factura $${grandTotal.toFixed(2)} = $${(pendingBalance + grandTotal).toFixed(2)} (Límite: $${creditLimit.toFixed(2)}).`, "danger");
                return;
            }
        }
        
        // Fetch FacturaLlama config
        const dteCfg = (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.dte_config) ||
                       getSecureDteConfig();

        const isCCF = type === 'CCF';
        const rawDept = client.Departamento || client.Depto || '06';
        let deptCode = rawDept;
        if (isNaN(rawDept)) {
            deptCode = DEPARTAMENTOS_CODES[rawDept] || 
                       DEPARTAMENTOS_CODES[Object.keys(DEPARTAMENTOS_CODES).find(k => k.toLowerCase() === rawDept.trim().toLowerCase())] || 
                       '06';
        }
        
        const rawMuni = client.Municipio || '23';
        let muniCode = rawMuni;
        if (isNaN(rawMuni)) {
            const matchedMuniKey = Object.keys(MUNICIPIOS_CODES).find(k => k.toUpperCase() === rawMuni.trim().toUpperCase());
            muniCode = matchedMuniKey ? MUNICIPIOS_CODES[matchedMuniKey] : '23';
        } else if (rawMuni && rawMuni.length >= 4) {
            muniCode = rawMuni.substring(rawMuni.length - 2);
        }

        const phoneClean = (client['Telefono 1 '] || client.Telefono || '').replace(/\D/g, '').slice(0, 8);
        let docTypeVal = 'DUI';
        if (client['Tipo Cliente'] === 'JURIDICA' || client['Tipo Doc'] === 'NIT' || (client.NIT && !client['Num Doc'])) {
            docTypeVal = 'NIT';
        }
        const docNumClean = (docTypeVal === 'NIT' ? (client.NIT || client['Num Doc'] || '') : (client['Num Doc'] || client.NIT || '')).replace(/\D/g, '');

        let recipientPayload = {
            name: client.Nombre || 'Consumidor Final',
            email: client.Correo || 'facturacion@mecanicos.com',
            address: {
                department: deptCode,
                municipality: muniCode,
                complement: (client.Direccion || 'San Salvador').substring(0, 200)
            },
            identificationDocument: {
                type: docTypeVal,
                number: docNumClean
            }
        };

        if (phoneClean && phoneClean.length === 8) {
            recipientPayload.phone = phoneClean;
        }

        if (isCCF) {
            recipientPayload.contributorType = client['Tipo Cliente'] === 'JURIDICA' ? 'JURIDICA' : 'NATURAL';
            recipientPayload.contributorSize = client['Categoría Contribuyente'] || 'OTROS';
            let giroCode = '45201';
            if (client.Giro) {
                const match = client.Giro.match(/^\d{5}/);
                if (match) {
                    giroCode = match[0];
                } else {
                    giroCode = client.Giro.replace(/\D/g, '').slice(0, 5) || '45201';
                }
            }
            recipientPayload.economicActivity = giroCode;
            recipientPayload.nrc = (client.NRC || '').replace(/\D/g, '').slice(0, 8);
        }

        // FacturaLlama DTE Item Pricing:
        // FC (Factura Consumidor Final, DTE-01): Requiere precios unitarios CON IVA (Bruto).
        // CCF (Comprobante de Crédito Fiscal, DTE-03): Requiere precios unitarios SIN IVA (Neto). FacturaLlama aplica 13% de IVA sobre las ventas gravadas.
        const allBudgetItems = [
            ...calc.items.products.map(item => ({
                ...item,
                itemType: 'BIENES',
                code: String(item['ID_Producto DPP'] || item.id || '').trim(),
                desc: item.Descripcion || item.description || 'Producto'
            })),
            ...calc.items.labor.map(item => ({
                ...item,
                itemType: 'SERVICIOS',
                code: String(item['ID_ManoObra'] || item.id || '').trim(),
                desc: item.Descripcion || item.description || 'Mano de Obra'
            }))
        ];

        const enrichedBudgetItems = allBudgetItems.map(item => {
            const qty = parseInt(item.Cantidad || item.qty || 1);
            const effLine = (item.effLine !== undefined) ? item.effLine : (item.effectiveLineTotal || 0);

            let grossLine = 0;
            if (preciosConIva) {
                grossLine = effLine;
            } else {
                const exactGross = effLine * 1.13;
                grossLine = Math.round(exactGross * 100) / 100;
                for (const step of [1.0, 0.50, 0.25, 0.10, 0.05]) {
                    const target = Math.round(exactGross / step) * step;
                    if (Math.abs(exactGross - target) < 0.012 && Math.abs(target - grossLine) >= 0.004) {
                        grossLine = Math.round(target * 100) / 100;
                        break;
                    }
                }
            }
            return {
                ...item,
                qty,
                effLine,
                grossLine
            };
        });

        let formattedItems = [];

        if (!isCCF) {
            // FC (DTE-01): FacturaLlama espera precio unitario CON IVA (Bruto)
            formattedItems = enrichedBudgetItems.map(it => ({
                type: it.itemType,
                internalCode: String(it.code || '').trim().slice(0, 25),
                description: it.desc,
                quantity: it.qty,
                unitPrice: parseFloat(((it.grossLine / it.qty) / 1.13).toFixed(4)),
                saleType: 'GRAVADA'
            }));
        } else {
            // CCF (DTE-03): FacturaLlama espera precio unitario NETO (SIN IVA)
            // Se distribuye la base gravada neta con Largest Remainder para que la sumatoria + IVA (13%) cuadre exacto al centavo con el presupuesto
            const targetCommercialGross = calc.totals.commercialGross || (calc.totals.netSubtotal + calc.totals.iva);
            const targetNetBase = Math.round((targetCommercialGross / 1.13) * 100) / 100;
            const totalCents = Math.round(targetNetBase * 100);
            const sumGross = enrichedBudgetItems.reduce((s, it) => s + it.grossLine, 0) || 1;

            let sumBaseCents = 0;
            const alloc = enrichedBudgetItems.map((it, idx) => {
                const exact = (it.grossLine / sumGross) * totalCents;
                const base = Math.floor(exact);
                const rem = exact - base;
                sumBaseCents += base;
                return { idx, it, base, rem, allocated: base };
            });

            const diff = totalCents - sumBaseCents;
            const sorted = [...alloc].sort((a, b) => b.rem - a.rem);
            for (let i = 0; i < diff; i++) {
                sorted[i].allocated += 1;
            }

            formattedItems = alloc.map(a => {
                const lineNet = a.allocated / 100;
                return {
                    type: a.it.itemType,
                    internalCode: String(a.it.code || '').trim().slice(0, 25),
                    description: a.it.desc,
                    quantity: a.it.qty,
                    unitPrice: parseFloat((lineNet / a.it.qty).toFixed(4)),
                    saleType: 'GRAVADA'
                };
            });
        }

        const vehicle = db.vehiculos.find(v => v.ID_Vehiculo === p.ID_Vehiculo) || { Placas: p.Placas || 'N/A' };
        const vehicleInfo = `${vehicle.Placas || 'n/a'} ${vehicle.Marca || ''} ${vehicle.Modelo || ''} ${vehicle.Año || vehicle.Anio || ''}`;
        const ws = (db.saas_state && db.saas_state.workshopData) || {};
        let dteComments = `Presupuesto: ${p['ID Presupuesto']} | Vehículo: ${vehicleInfo.trim()}`;
        if (ws.features && ws.features.dte_obs_correlativo_equipo) {
            const obsParts = [];
            if (p.Correlativo) obsParts.push(`Correlativo: ${p.Correlativo}`);
            if (vehicle.N_Equipo) obsParts.push(`Equipo: ${vehicle.N_Equipo}`);
            if (obsParts.length > 0) dteComments = obsParts.join(' | ');
        }

        const dteRetention = (isCCF && retention > 0) ? parseFloat(retention.toFixed(4)) : 0;

        const dtePayload = {
            id: generateUUID(),
            recipient: recipientPayload,
            items: formattedItems,
            retentionIva: dteRetention,
            comments: dteComments
        };

        if (payCond === 'CREDITO') {
            dtePayload.paymentType = 'CREDITO';
        } else {
            dtePayload.paymentType = 'CONTADO';
        }

        if (p.Orden_Compra && p.Orden_Compra.trim() !== '') {
            dtePayload.appendices = [
                {
                    name: "Orden-Compra",
                    description: "N° OC",
                    value: p.Orden_Compra.trim().toUpperCase()
                }
            ];
        }

        if (isCCF) {
            const missingCcf = missingContributorFields(client);
            if (missingCcf.length > 0) {
                showToast(`Complete los datos del cliente antes de emitir el CCF. Falta: ${missingCcf.join(', ')}`, "danger");
                return;
            }
        }

        emitBtn.disabled = true;
        emitBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Transmitiendo...';

        const baseUrl = sanitizeBackendUrl(dteCfg.backendUrl || getBackendUrl(db));
        const isSimulated = !dteCfg.apiKey || dteCfg.apiKey.trim() === '' || dteCfg.apiKey.startsWith('simulado_');

        if (!baseUrl && !isSimulated) {
            showToast("Error: Debe configurar la 'URL del Servidor Backend' en Ajustes para transmitir con su API Key real.", "danger");
            emitBtn.disabled = false;
            emitBtn.innerHTML = '<i class="fa-solid fa-signature"></i> Firmar y Transmitir a MH';
            return;
        }

        // Helper to process DTE emission success
        function processSuccess(resData) {
            const genCode = resData.generationCode || resData.id || generateUUID();
            const ctrlNum = resData.controlNumber || ("DTE-" + (type === 'CCF' ? '03' : '01') + "-M001P001-0000" + Math.floor(Math.random()*9000 + 1000));
            const seal = resData.receptionSeal || (Math.floor(Math.random()*900000) + "-APPROVED");
            const mhUrl = resData.mhDteUrl || `https://admin.factura.gob.sv/consultaPublica?ambiente=01&codGen=${genCode}&fechaEmi=${new Date().toISOString().split('T')[0]}`;

            p.Estado = 3;
            const wsConfig = getWorkshopConfig(db);
            p.Tipo_Comision = wsConfig.tipo_comision || 'general';
            p.controlNumber = genCode;
            p.mhControlNumber = ctrlNum;
            p.receptionSeal = seal;
            p.Doc_a_Emitir = type === 'CCF' ? 'CREDITO FISCAL' : 'FACTURA';
            p.Fecha_Facturacion = Date.now();
            p.Condicion = payCond;
            p.Pagado = payCond === 'CONTADO' ? 'SI' : 'NO';
            p.Total = grandTotal;
            p.percepcion = perception;
            p.retencion = retention;

            p['Pagado?'] = payCond === 'CONTADO' ? 'SI' : 'NO';

            // Deduct inventory stock and record Kardex movements for invoiced products
            const prodItems = (db.detalle_productos || db['21 Detalle Presupuesto Producto'] || []).filter(item => item['ID_Presupuesto DPP'] === presId);
            prodItems.forEach(item => {
                const prodId = item['ID_Producto DPP'];
                const qty = parseInt(item.Cantidad || 1);
                
                const dbProd = db.productos.find(prod => prod['ID_ Producto'] === prodId);
                if (dbProd) {
                    dbProd.Minimos = Math.max(0, (dbProd.Minimos || 0) - qty);
                    
                    // Register Kardex movement
                    db['29 Movs de Inventario'] = db['29 Movs de Inventario'] || [];
                    db['29 Movs de Inventario'].unshift({
                        id_Mov: "MOVIN-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + Math.floor(Math.random()*100),
                        id_producto: prodId,
                        descripcion: dbProd.Descripcion,
                        Cant_Mov: qty,
                        "Fecha Mov": Date.now(),
                        Tipo: "SALIDA",
                        "Valor ($)": parseFloat(item.PrecioUnitario || dbProd['Precio Unit'] || 10),
                        Observacion: `Facturación Presupuesto ${presId}`,
                        DTE: ctrlNum
                    });
                }
            });
            
            if (payCond === 'CONTADO') {
                const payId = "PAGO-CS-" + Math.floor(Date.now() / 1000).toString().substring(3);
                db.pagos = db.pagos || [];
                db.pagos.unshift({
                    "ID Pago": payId,
                    ID_Presupuesto: presId,
                    "Fecha Pago": Date.now(),
                    "Monto Pago": grandTotal,
                    "Metodo Pago": payMethod === '01' ? 'EFECTIVO' : payMethod === '02' ? 'TARJETA' : 'TRANSFERENCIA',
                    "Estado Pago": "COMPLETADO",
                    User: getActiveUser().Email || getActiveUser().Nombre_Completo || "",
                    UserNombre: getActiveUser().Nombre_Completo || "",
                    Cliente: p.Codigo_Cliente,
                    id_sesion: openSession.id_sesion,
                    ...payExtra
                });
            } else {
                showToast("Registrado en Cuentas por Cobrar del cliente", "warning");
            }

            saveDatabase(db);
            showToast("DTE Generado y Aprobado por MH El Salvador!", "success");

            // Hide billing settings and make layout full-width to prevent re-emission
            const billingSettings = document.getElementById('invoice-billing-settings');
            if (billingSettings) {
                billingSettings.style.display = 'none';
            }
            const gridEl = container.querySelector('.form-row');
            if (gridEl) {
                gridEl.style.gridTemplateColumns = '1fr';
            }
            
            resultBox.style.display = 'block';
            resultBox.innerHTML = html`
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 2px solid var(--success); padding-bottom: 1rem; margin-bottom: 1.5rem; flex-wrap:wrap; gap:1rem;">
                    <div>
                        <h3 style="color:var(--success);"><i class="fa-solid fa-circle-check"></i> DOCUMENTO TRANSMITIDO CON ÉXITO</h3>
                        <p style="font-size:0.8rem; color:var(--text-secondary);">Validación de Sello y Código Generado</p>
                    </div>
                    <div style="display:flex; gap: 0.5rem;">
                        <button class="btn btn-secondary" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir</button>
                        <a href="#facturador" class="btn btn-primary" id="btn-done-goto-history" style="text-decoration:none;"><i class="fa-solid fa-list-check"></i> Ver Historial DTEs</a>
                    </div>
                </div>
                
                <div id="print-section" style="background-color: white; color: black; padding: 2rem; border-radius: 4px; font-family: 'Courier New', Courier, monospace; font-size: 0.85rem; border: 1px solid #ccc;">
                    <div style="text-align: center; margin-bottom: 1rem;">
                        <h3>${wsConfig.nombre}</h3>
                        <p>${wsConfig.giro}</p>
                        <p>${wsConfig.direccion}</p>
                        <p>TEL: ${wsConfig.telefono} • NIT: ${wsConfig.nit} • NRC: ${wsConfig.nrc}</p>
                        <p>--------------------------------------------------</p>
                        <h4>DOCUMENTO TRIBUTARIO ELECTRÓNICO</h4>
                        <p><strong>${type === 'CCF' ? 'COMPROBANTE DE CRÉDITO FISCAL' : 'FACTURA DE CONSUMIDOR FINAL'}</strong></p>
                    </div>
                    
                    <p><strong>Código Generación:</strong> ${genCode}</p>
                    <p><strong>Número Control:</strong> ${ctrlNum}</p>
                    <p><strong>Sello Recepción:</strong> ${seal}</p>
                    <p><strong>Fecha/Hora Emisión:</strong> ${new Date().toLocaleString()}</p>
                    <p>--------------------------------------------------</p>
                    <p><strong>CLIENTE:</strong> ${client.Nombre}</p>
                    <p><strong>NIT/DUI:</strong> ${client.NIT || client['Num Doc'] || 'N/A'}</p>
                    <p><strong>AUTO PLACA:</strong> ${p.Placas || 'N/A'}</p>
                    <p>--------------------------------------------------</p>
                    
                    <table style="width:100%; font-size:0.8rem; border:none; text-align:left; color:black;">
                        <thead>
                            <tr style="border-bottom:1px solid black;">
                                <th>DESCRIPCIÓN</th>
                                <th>CANT</th>
                                <th>P.UNIT</th>
                                <th style="text-align:right;">TOTAL</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${safe(formattedItems.map(item => {
                                const lineTotal = Math.round(item.quantity * item.unitPrice * 100) / 100;
                                return `
                                    <tr>
                                        <td>${escapeHtml((item.description || '').substring(0,25))}</td>
                                        <td>${item.quantity}</td>
                                        <td>$${item.unitPrice.toFixed(2)}</td>
                                        <td style="text-align:right;">$${lineTotal.toFixed(2)}</td>
                                    </tr>
                                `;
                            }).join(''))}
                        </tbody>
                    </table>
                    <p>--------------------------------------------------</p>
                    <div style="text-align:right;">
                        <p>Subtotal: $ ${subtotal.toFixed(2)}</p>
                        ${safe(discount > 0 ? `<p>(-) Descuento: - $ ${discount.toFixed(2)}</p>` : '')}
                        ${safe(discount > 0 ? `<p>Subtotal Neto: $ ${netSubtotal.toFixed(2)}</p>` : '')}
                        <p>IVA (13%): $ ${iva.toFixed(2)}</p>
                        ${safe(perception > 0 ? `<p>Percepción: $ ${perception.toFixed(2)}</p>` : '')}
                        ${safe(retention > 0 ? `<p>Retención (1%): $ ${retention.toFixed(2)}</p>` : '')}
                        <p><strong>TOTAL: $ ${grandTotal.toFixed(2)}</strong></p>
                    </div>
                    <p>--------------------------------------------------</p>
                    <div style="text-align:center; font-size:0.75rem; margin-top:1rem;">
                        <p>Enlace de Consulta Fiscal MH:</p>
                        <p style="word-break: break-all;"><a href="${mhUrl}" target="_blank" style="color:black;">${mhUrl}</a></p>
                        <p>¡Gracias por su preferencia!</p>
                    </div>
                </div>
            `;
            
            document.getElementById('btn-done-goto-history').addEventListener('click', (ev) => {
                localStorage.setItem('mecanic_os_facturador_active_tab', 'issued');
            });
            
            emitBtn.disabled = false;
            emitBtn.innerHTML = '<i class="fa-solid fa-signature"></i> Firmar y Transmitir a MH';
        }

        if (isSimulated && !baseUrl) {
            // Frontend Simulation Fallback
            setTimeout(() => {
                const simulatedRes = {
                    success: true,
                    simulated: true,
                    code: "00",
                    description: "DTE Simulado Exitosamente (Frontend Fallback)",
                    generationCode: "MOCK-DTE-" + Math.floor(Date.now() / 1000).toString() + "-" + Math.floor(Math.random()*10000),
                    controlNumber: "DTE-" + (type === 'CCF' ? '03' : '01') + "-M001P001-" + Math.floor(Math.random()*90000 + 10000),
                    receptionSeal: Math.floor(Math.random()*9000000).toString() + "-APPROVED-" + Math.floor(Math.random()*9000),
                    mhDteUrl: `https://admin.factura.gob.sv/consultaPublica?ambiente=01&codGen=MOCK&fechaEmi=${new Date().toISOString().split('T')[0]}`
                };
                saveDteLogToFirestore(
                    "Firma y Transmisión (Simulado)",
                    db.saas_state?.workshopData?.id || 'desconocido',
                    type.toLowerCase() === 'fe' ? 'fc' : type.toLowerCase(),
                    dtePayload,
                    200,
                    simulatedRes,
                    "MOCK / FRONTEND SIMULADO"
                );
                processSuccess(simulatedRes);
            }, 1200);
            return;
        }

        const endpoint = `${baseUrl}/api/dte`;

        console.log("=== ENVIANDO PETICIÓN DTE ===");
        console.log("URL:", endpoint);
        console.log("Datos de la petición:", {
            apiKey: dteCfg.apiKey,
            docType: type.toLowerCase() === 'fe' ? 'fc' : type.toLowerCase(),
            payload: dtePayload,
            workshopId: db.saas_state?.workshopData?.id || 'desconocido'
        });
        console.log("JSON de salida (Payload DTE) en texto plano:");
        console.log(JSON.stringify(dtePayload, null, 2));

        const extractErrorDetails = (errData) => {
            if (!errData) return '';
            if (typeof errData === 'string') return errData;
            
            let parts = [];
            
            const extractDeep = (obj) => {
                if (!obj) return;
                if (typeof obj === 'string') {
                    parts.push(obj);
                    return;
                }
                if (Array.isArray(obj)) {
                    obj.forEach(item => extractDeep(item));
                    return;
                }
                if (typeof obj === 'object') {
                    const keysToExtract = ['descripcion', 'mensaje', 'message', 'error', 'details', 'detalles', 'observaciones', 'detail', 'codigo', 'code', 'errors'];
                    let foundSomething = false;
                    for (const key of keysToExtract) {
                        if (obj[key] !== undefined && obj[key] !== null) {
                            extractDeep(obj[key]);
                            foundSomething = true;
                        }
                    }
                    if (!foundSomething) {
                        Object.keys(obj).forEach(k => {
                            if (typeof obj[k] === 'object' || typeof obj[k] === 'string') {
                                extractDeep(obj[k]);
                            }
                        });
                    }
                }
            };
            
            extractDeep(errData);
            
            const cleanParts = parts
                .map(p => typeof p === 'string' ? p.trim() : JSON.stringify(p))
                .filter(p => p && p !== 'null' && p !== 'undefined');
                
            const uniqueParts = [...new Set(cleanParts)];
            return uniqueParts.join(' | ');
        };

        fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                apiKey: dteCfg.apiKey,
                docType: type.toLowerCase() === 'fe' ? 'fc' : type.toLowerCase(),
                payload: dtePayload,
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
                    return Promise.reject(errData);
                }, () => {
                    return Promise.reject({ message: `Error del proxy backend (Código ${response.status}). Verifique la URL de su servidor.` });
                });
            }
            return response.json();
        })
        .then(resData => {
            saveDteLogToFirestore(
                "Firma y Transmisión",
                db.saas_state?.workshopData?.id || 'desconocido',
                type.toLowerCase() === 'fe' ? 'fc' : type.toLowerCase(),
                dtePayload,
                200,
                resData,
                endpoint
            );
            processSuccess(resData);
        })
        .catch(err => {
            console.error("DTE Transmission Error:", err);
            saveDteLogToFirestore(
                "Firma y Transmisión (Fallo)",
                db.saas_state?.workshopData?.id || 'desconocido',
                type.toLowerCase() === 'fe' ? 'fc' : type.toLowerCase(),
                dtePayload,
                500,
                { error: typeof err === 'string' ? err : JSON.stringify(err) },
                endpoint
            );
            showDteErrorModal(err);
        })
        .finally(() => {
            emitBtn.disabled = false;
            emitBtn.innerHTML = '<i class="fa-solid fa-signature"></i> Firmar y Transmitir a MH';
        });
    });
}
