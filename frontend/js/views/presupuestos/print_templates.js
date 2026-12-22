/**
 * Mecanic OS - Presupuestos: Plantillas HTML de Impresión / PDF
 */

import { escapeHtml, safe } from '../../utils.js?v=95';
import { numeroALetras } from './totals.js?v=1';

// Format 1: Clásico Mecanic OS


export function getClasicoMecanicOSHTML(ws, budget, client, vehicle, products, labor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount = 0, options = {}) {
    const mostrarIva = options.mostrarIva !== undefined ? options.mostrarIva : (ws && ws.mostrar_iva_presupuesto !== 'no');
    const taxRate = options.taxRate !== undefined ? options.taxRate : parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);

    const productsHTML = products.length === 0
        ? '<tr><td colspan="4" style="text-align: center; color: #64748b; padding: 12px;">No se cotizan repuestos y lubricantes</td></tr>'
        : products.map(p => {
            const unitPrice = p.unitPrice !== undefined ? p.unitPrice : parseFloat(p.PrecioUnitario || 0);
            const lineTotal = p.rawLineTotal !== undefined ? p.rawLineTotal : (unitPrice * parseInt(p.Cantidad || 1));
            const discNote = (p.discountAmount > 0 && p.effectiveLineTotal !== undefined)
                ? `<br><small style="color: #16a34a; font-size: 0.75rem;">(Desc: -$${p.discountAmount.toFixed(2)} &rarr; Neto: $${p.effectiveLineTotal.toFixed(2)})</small>`
                : '';
            return `
            <tr>
                <td style="text-align: center; width: 8%;">${p.Cantidad}</td>
                <td style="width: 62%;">${p.Descripcion || p.description || ''}${discNote}</td>
                <td style="text-align: right; width: 15%;">$ ${unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="text-align: right; width: 15%;">$ ${lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
            `;
        }).join('');

    const laborHTML = labor.length === 0
        ? '<tr><td colspan="4" style="text-align: center; color: #64748b; padding: 12px;">No se cotiza mano de obra</td></tr>'
        : labor.map(l => {
            const unitPrice = l.unitPrice !== undefined ? l.unitPrice : parseFloat(l.PrecioUnitario || 0);
            const lineTotal = l.rawLineTotal !== undefined ? l.rawLineTotal : (unitPrice * parseInt(l.Cantidad || 1));
            const discNote = (l.discountAmount > 0 && l.effectiveLineTotal !== undefined)
                ? `<br><small style="color: #16a34a; font-size: 0.75rem;">(Desc: -$${l.discountAmount.toFixed(2)} &rarr; Neto: $${l.effectiveLineTotal.toFixed(2)})</small>`
                : '';
            return `
            <tr>
                <td style="text-align: center; width: 8%;">${l.Cantidad}</td>
                <td style="width: 62%;">${l.Descripcion || l.description || ''}${discNote}</td>
                <td style="text-align: right; width: 15%;">$ ${unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="text-align: right; width: 15%;">$ ${lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
            `;
        }).join('');

    let percRow = '';
    if (percVal > 0) {
        percRow = `
            <tr>
                <td class="totals-label">(+) IVA PERCIBIDO</td>
                <td class="totals-val">$ ${percVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let retRow = '';
    if (retVal > 0) {
        retRow = `
            <tr>
                <td class="totals-label">(-) IVA RETENIDO</td>
                <td class="totals-val">$ ${retVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Orden de Trabajo - ${budget['ID Presupuesto']}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        :root {
            --primary-color: ${ws.color_presupuesto || '#1e293b'};
            --secondary-color: #475569;
            --bg-label: #dce2e6;
            --border-color: #b0b8c0;
            --text-color: #000;
        }

        body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            padding: 0;
            color: var(--text-color);
            background-color: #f8fafc;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }

        .no-print-toolbar {
            background-color: #1e293b;
            padding: 12px 24px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            color: #fff;
            box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);
        }
        .no-print-toolbar h3 {
            margin: 0;
            font-family: 'Outfit', sans-serif;
            font-size: 1.15rem;
            font-weight: 600;
        }
        .toolbar-buttons {
            display: flex;
            gap: 12px;
        }
        .btn-action {
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: 600;
            font-size: 0.9rem;
            cursor: pointer;
            border: none;
            display: flex;
            align-items: center;
            gap: 8px;
            transition: all 0.2s;
        }
        .btn-print {
            background-color: #10b981;
            color: #fff;
        }
        .btn-print:hover {
            background-color: #059669;
        }
        .btn-close {
            background-color: #64748b;
            color: #fff;
        }
        .btn-close:hover {
            background-color: #475569;
        }

        .page-container {
            width: 820px;
            margin: 30px auto;
            background-color: #fff;
            padding: 40px;
            box-sizing: border-box;
            box-shadow: 0 10px 25px rgba(0,0,0,0.05);
            border-radius: 8px;
        }

        .pdf-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 25px;
        }
        .company-details {
            max-width: 500px;
        }
        .company-title {
            font-family: 'Outfit', sans-serif;
            font-weight: 800;
            font-size: 1.5rem;
            margin: 0 0 6px 0;
            color: var(--primary-color);
            letter-spacing: -0.02em;
        }
        .company-info {
            font-size: 0.85rem;
            line-height: 1.5;
            color: #334155;
        }
        .company-email {
            color: #0b5ed7;
            text-decoration: none;
            font-weight: 600;
        }
        .company-email:hover {
            text-decoration: underline;
        }
        .logo-container {
            width: 220px;
            text-align: center;
        }

        .document-title {
            text-align: right;
            font-family: 'Outfit', sans-serif;
            font-size: 1.25rem;
            font-weight: 500;
            color: #64748b;
            letter-spacing: 0.08em;
            margin: 10px 0 15px 0;
            text-transform: uppercase;
        }

        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 0.85rem;
            margin-bottom: 20px;
        }
        table, th, td {
            border: 1px solid var(--border-color);
        }

        .meta-table td {
            padding: 6px 10px;
            vertical-align: middle;
        }
        .meta-label {
            background-color: var(--bg-label);
            font-weight: bold;
            text-transform: uppercase;
            font-size: 0.72rem;
            width: 18%;
            text-align: center;
            color: #1e293b;
        }
        .meta-val {
            background-color: #fff;
            width: 32%;
            font-size: 0.8rem;
            color: #0f172a;
        }

        .section-title-bar {
            background-color: var(--primary-color);
            color: #fff;
            text-align: center;
            font-family: 'Outfit', sans-serif;
            font-size: 0.8rem;
            font-weight: 700;
            padding: 6px;
            letter-spacing: 0.06em;
            text-transform: uppercase;
        }
        .section-desc-box {
            border: 1px solid var(--border-color);
            border-top: none;
            padding: 10px 15px;
            min-height: 40px;
            font-size: 0.85rem;
            margin-bottom: 25px;
            background-color: #fff;
            color: #1e293b;
            border-radius: 0 0 4px 4px;
        }

        .data-table th {
            background-color: var(--primary-color);
            color: #ffffff;
            font-weight: 700;
            text-align: center;
            padding: 8px;
            font-size: 0.78rem;
            text-transform: uppercase;
            letter-spacing: 0.02em;
        }
        .data-table td {
            padding: 8px 10px;
            font-size: 0.82rem;
            color: #1e293b;
        }
        .table-footer-row {
            background-color: var(--primary-color);
            font-weight: bold;
            font-size: 0.8rem;
        }
        .table-footer-row td {
            color: #ffffff !important;
            padding: 8px 10px;
        }

        .bottom-section {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-top: 25px;
            page-break-inside: avoid;
        }
        .auth-box {
            width: 55%;
            border: 1.5px solid var(--border-color);
            padding: 15px;
            box-sizing: border-box;
            border-radius: 6px;
            min-height: 120px;
            font-size: 0.8rem;
            background-color: #fff;
        }
        .auth-title {
            font-weight: bold;
            text-transform: uppercase;
            margin-bottom: 30px;
            color: #0f172a;
            font-size: 0.75rem;
            letter-spacing: 0.04em;
        }
        .auth-line {
            border-bottom: 1.5px dashed var(--border-color);
            margin-top: 20px;
            width: 80%;
        }

        .totals-table {
            width: 40%;
            margin-bottom: 0;
        }
        .totals-table td {
            padding: 6px 10px;
        }
        .totals-label {
            background-color: var(--bg-label);
            font-weight: bold;
            text-transform: uppercase;
            font-size: 0.72rem;
            width: 50%;
            text-align: center;
            color: #0f172a;
        }
        .totals-val {
            text-align: right;
            font-size: 0.85rem;
            width: 50%;
            color: #1e293b;
        }
        .grand-total-row {
            font-weight: bold;
            font-size: 1rem;
        }

        @media print {
            body {
                background-color: #fff;
                color: #000;
            }
            .no-print-toolbar {
                display: none !important;
            }
            .page-container {
                width: 100%;
                margin: 0;
                padding: 0;
                box-shadow: none;
                border-radius: 0;
            }
            @page {
                size: portrait;
                margin: 1.2cm;
            }
        }
    </style>
</head>
<body>

    <div class="no-print-toolbar">
        <h3>Vista Previa de Impresión - Mecanic OS</h3>
        <div class="toolbar-buttons">
            <button class="btn-action btn-print" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir o Guardar PDF</button>
            <button class="btn-action btn-close" onclick="window.close()"><i class="fa-solid fa-xmark"></i> Cerrar Vista Previa</button>
        </div>
    </div>

    <div class="page-container">
        <!-- Header -->
        <div class="pdf-header">
            <div class="company-details">
                <h1 class="company-title">${ws.nombre_comercial || ws.nombre}</h1>
                <div class="company-info">
                    ${ws.nombre_comercial && ws.nombre_comercial !== ws.nombre ? `Razón Social: ${ws.nombre}<br>` : ''}
                    Dirección: ${ws.direccion || ''}${ws.municipio || ws.departamento || ws.pais ? `, ${[ws.municipio, ws.departamento, ws.pais].filter(Boolean).join(', ')}` : ''}<br>
                    Tel: ${ws.telefono || ''} | Correo: <a href="mailto:${ws.correo || ''}" class="company-email">${ws.correo || ''}</a><br>
                    ${ws.tipo_documento || 'NIT'}: ${ws.num_documento || ws.nit || ''} ${ws.nrc ? ` | NRC: ${ws.nrc}` : ''}<br>
                    Giro: ${ws.actividad_economica || ws.giro || 'Servicios Automotrices'}
                </div>
            </div>
            <div class="logo-container" style="display: flex; justify-content: center; align-items: center; min-height: 90px;">
                ${safe(ws.logo ? `
                    <img src="${ws.logo}" style="max-width: 220px; max-height: 90px; object-fit: contain; border-radius: 4px;" />
                ` : `
                    <svg width="220" height="90" viewBox="0 0 220 90" xmlns="http://www.w3.org/2000/svg">
                        <rect x="1" y="1" width="218" height="88" rx="8" fill="#f8fafc" stroke="#b0b8c0" stroke-width="1.2"/>
                        <path d="M10,75 L210,75 M10,79 L210,79" stroke="#64748b" stroke-width="0.8" stroke-dasharray="2,2"/>
                        <g transform="translate(14, 16) scale(0.052)" fill="#1e293b">
                            <path d="M190 280 L160 210 Q150 190 130 190 L60 190 Q40 190 30 210 L5 280 L5 360 L190 360 Z M190 360 M120 220 L70 220 L70 260 L120 260 Z" fill="#64748b"/>
                            <circle cx="50" cy="370" r="22"/>
                            <circle cx="150" cy="370" r="22"/>
                            <path d="M420 250 L380 160 Q360 130 330 130 L230 130 Q200 130 180 160 L140 250 L140 370 L420 370 Z M280 170 L210 170 L210 220 L280 220 Z M370 170 L300 170 L300 220 L370 220 Z" fill="#1e293b"/>
                            <circle cx="210" cy="385" r="28"/>
                            <circle cx="350" cy="385" r="28"/>
                        </g>
                        <text x="76" y="24" font-family="'Outfit', sans-serif" font-size="11.5" font-weight="800" fill="#1e293b">${ws.logoText || 'TALLER'}</text>
                        <text x="76" y="37" font-family="'Outfit', sans-serif" font-size="9" font-weight="700" fill="#64748b">${ws.nombre.includes('C.V.') || ws.nombre.includes('c.v.') ? 'S.A. DE C.V.' : ''}</text>
                        <text x="76" y="55" font-family="'Inter', sans-serif" font-size="6" font-weight="600" fill="#1e293b">${(ws.logoTagline || '').toUpperCase()}</text>
                        <text x="76" y="65" font-family="'Inter', sans-serif" font-size="5.5" font-weight="600" fill="#64748b">${(ws.giro || '').substring(0, 50).toUpperCase()}</text>
                    </svg>
                `)}
            </div>
        </div>

        <div class="document-title">Orden de Trabajo</div>

        <!-- Meta Grid -->
        <table class="meta-table">
            <tr>
                <td class="meta-label">Cliente</td>
                <td class="meta-val">${budget.Nombre}</td>
                <td class="meta-label">Placa</td>
                <td class="meta-val">${vehicle.Placas || 'N/A'}</td>
            </tr>
            <tr>
                <td class="meta-label">Teléfono</td>
                <td class="meta-val">${budget['Telefono 1 '] || client['Telefono 1 '] || 'N/A'}</td>
                <td class="meta-label">Condición</td>
                <td class="meta-val">${budget.Condicion || (client['Credito?'] === 'SI' ? 'CREDITO' : 'CONTADO')}</td>
            </tr>
            <tr>
                <td class="meta-label">Fecha Ingreso</td>
                <td class="meta-val">${new Date(budget.Fecha).toLocaleDateString('es-SV')}</td>
                <td class="meta-label">Fecha Prometida</td>
                <td class="meta-val">${budget['Fecha Prometida'] ? new Date(budget['Fecha Prometida']).toLocaleDateString('es-SV') : new Date(budget.Fecha + 5 * 24 * 60 * 60 * 1000).toLocaleDateString('es-SV')}</td>
            </tr>
            <tr>
                <td class="meta-label">V I N</td>
                <td class="meta-val">${vehicle.Nª_VIN || 'N/A'}</td>
                <td class="meta-label">Marca</td>
                <td class="meta-val">${vehicle.Marca || 'N/A'}</td>
            </tr>
            <tr>
                <td class="meta-label">Odómetro</td>
                <td class="meta-val">${budget.Kilometraje || vehicle.Odometro || '0'}</td>
                <td class="meta-label">Modelo</td>
                <td class="meta-val">${vehicle.Modelo || 'N/A'}</td>
            </tr>
            <tr>
                <td class="meta-label">Motor</td>
                <td class="meta-val">${vehicle.Nª_Motor || 'N/A'}</td>
                <td class="meta-label">Año</td>
                <td class="meta-val">${vehicle.Año || 'N/A'}</td>
            </tr>
            <tr>
                <td class="meta-label">Nº Equipo</td>
                <td class="meta-val">${vehicle.N_Equipo || 'N/A'}</td>
                <td class="meta-label"></td>
                <td class="meta-val"></td>
            </tr>
        </table>

        <!-- Fallas Detectadas Box -->
        <div class="section-title-bar">Fallas Detectadas</div>
        <div class="section-desc-box">${budget.Fallas_Detectadas || budget['Fallas Detectadas'] || 'Diagnóstico general de taller'}</div>

        ${budget.Observaciones ? `
        <div class="section-title-bar" style="margin-top: 10px;">Observaciones / Recomendaciones</div>
        <div class="section-desc-box">${budget.Observaciones}</div>
        ` : ''}

        <!-- Products Table -->
        <table class="data-table">
            <thead>
                <tr>
                    <th class="col-cant">Cant</th>
                    <th class="col-desc">Descripción Repuestos y Lubricantes</th>
                    <th class="col-price">P. Unitario</th>
                    <th class="col-total">Total ($)</th>
                </tr>
            </thead>
            <tbody>
                ${safe(productsHTML)}
                <tr class="table-footer-row">
                    <td colspan="3">Total Repuestos y Lubricantes</td>
                    <td style="text-align: right;">$ ${sumProd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            </tbody>
        </table>

        <!-- Labor Table -->
        <table class="data-table">
            <thead>
                <tr>
                    <th class="col-cant">Cant</th>
                    <th class="col-desc">Descripción Mano de Obra</th>
                    <th class="col-price">P. Unitario</th>
                    <th class="col-total">Total ($)</th>
                </tr>
            </thead>
            <tbody>
                ${safe(laborHTML)}
                <tr class="table-footer-row">
                    <td colspan="3">Total Mano de obra</td>
                    <td style="text-align: right;">$ ${sumLab.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            </tbody>
        </table>

        <!-- Repuestos Traídos por Cliente (Solicitud de Repuestos) -->
        ${(budget.Repuestos_Cliente && budget.Repuestos_Cliente.length > 0) ? `
        <table class="data-table" style="margin-top: 15px;">
            <thead>
                <tr>
                    <th class="col-cant">Cant</th>
                    <th class="col-desc">Solicitud de Repuestos</th>
                    <th class="col-price">P. Unitario</th>
                    <th class="col-total">Total ($)</th>
                </tr>
            </thead>
            <tbody>
                ${budget.Repuestos_Cliente.map(rc => `
                    <tr>
                        <td style="text-align: center; width: 8%;">${rc.Cantidad}</td>
                        <td style="width: 62%;">${rc.Descripcion}</td>
                        <td style="text-align: right; width: 15%;">-</td>
                        <td style="text-align: right; width: 15%;">-</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
        ` : ''}

        <!-- Bottom Layout -->
        <div class="bottom-section">
            <div class="auth-box">
                <div class="auth-title">Trabajos Autorizados Por:</div>
                ${safe(budget.ClienteFirmaImg ? `
                <div style="margin-top: 8px;">
                    <img src="${budget.ClienteFirmaImg}" alt="Firma digital del cliente" style="max-height: 62px; max-width: 210px; display: block; object-fit: contain;">
                </div>
                <div style="font-weight: 600; font-size: 0.82rem; color: #1e293b; margin-top: 4px;">
                    ${escapeHtml(budget.ClienteFirmaNombre || budget.Nombre || '')}
                </div>
                <div style="font-size: 0.7rem; color: #64748b; margin-top: 2px;">
                    Aprobado digitalmente${budget.ClienteFirmaFecha ? ' · ' + new Date(budget.ClienteFirmaFecha).toLocaleString('es-SV') : ''}
                </div>
                ` : `
                <div style="font-weight: 500; font-size: 0.85rem; color: #334155; margin-top: 15px;">
                    ${escapeHtml(budget.Nombre || '')}
                </div>
                `)}
                <div class="auth-line"></div>
            </div>
            
            <table class="totals-table">
                <tr>
                    <td class="totals-label">Sumas</td>
                    <td class="totals-val">$ ${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ${safe(discount > 0 ? `
                <tr>
                    <td class="totals-label">(-) Descuento</td>
                    <td class="totals-val" style="color: #b91c1c;">- $ ${discount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                <tr>
                    <td class="totals-label">Subtotal Neto</td>
                    <td class="totals-val" style="font-weight: 700;">$ ${(subtotal - discount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ` : '')}
                ${mostrarIva ? `
                <tr>
                    <td class="totals-label">IVA (${(taxRate * 100).toFixed(0)}%)</td>
                    <td class="totals-val">$ ${iva.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ` : ''}
                ${percRow}
                ${retRow}

                <tr class="grand-total-row">
                    <td class="totals-label" style="background-color: var(--primary-color); color: #fff;">Total a Pagar</td>
                    <td class="totals-val" style="font-weight: bold; font-size: 1.05rem;">$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            </table>
        </div>
    </div>
</body>
</html>
    `;
}

// Format 2: Moderno FacturaLlama DTE


export function getModernoFacturaLlamaHTML(ws, budget, client, vehicle, products, labor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount = 0, options = {}) {
    const mostrarIva = options.mostrarIva !== undefined ? options.mostrarIva : (ws && ws.mostrar_iva_presupuesto !== 'no');
    const taxRate = options.taxRate !== undefined ? options.taxRate : parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);

    const db = typeof getDatabase === 'function' ? getDatabase() : { promociones: [] };
    const tech = (db.tecnicos || []).find(t => t.Tecnico_ID === budget.Tecnico_Asignado) || { Nombre_Completo: 'Sin Asignar' };
    const advisor = (db.tecnicos || []).find(t => t.Tecnico_ID === budget.Asesor_Asignado) || { Nombre_Completo: 'Sin Asignar' };
    
    // Extract formatted time of generation from budget.Hora or budget.Fecha timestamp
    let horaStr = '12:00:00';
    if (budget.Hora) {
        horaStr = budget.Hora;
    } else if (budget.Fecha) {
        const dateObj = new Date(budget.Fecha);
        if (!isNaN(dateObj.getTime())) {
            const h = dateObj.getHours().toString().padStart(2, '0');
            const m = dateObj.getMinutes().toString().padStart(2, '0');
            const s = dateObj.getSeconds().toString().padStart(2, '0');
            if (!(dateObj.getHours() === 0 && dateObj.getMinutes() === 0 && dateObj.getSeconds() === 0)) {
                horaStr = `${h}:${m}:${s}`;
            }
        }
    }

    // Generate WhatsApp QR Code dynamically
    const phoneInput = ws.qr_whatsapp || ws.telefono || '';
    const cleanNumber = phoneInput.replace(/\D/g, '');
    let waNumber = cleanNumber;
    if (waNumber && waNumber.length === 8) {
        waNumber = '503' + waNumber;
    }
    const plate = vehicle.Placas || 'N/A';
    const quoteId = budget['ID Presupuesto'];
    const waText = `Hola, me gustaría consultar/aceptar la cotización ${quoteId} del vehículo con placas ${plate}.`;
    const waUrl = waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}` : '';
    const qrImgUrl = waUrl ? `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(waUrl)}` : '';

    const promo = (db.promociones || []).find(p => p.ID_Promocion === budget.ID_Promocion);

    let prodDiscountPercent = 0;
    let laborDiscountPercent = 0;
    let isProportional = true;

    if (promo) {
        if (promo.Tipo === 'desc_mano_obra') {
            laborDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        } else if (promo.Tipo === 'desc_productos') {
            prodDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        }
    }

    if (isProportional) {
        const discountPercent = subtotal > 0 ? (discount / subtotal) : 0;
        prodDiscountPercent = discountPercent;
        laborDiscountPercent = discountPercent;
    }

    let items = [];
    products.forEach(p => {
        const itemPrice = p.unitPrice !== undefined ? p.unitPrice : parseFloat(p.PrecioUnitario || 0);
        const itemQty = parseFloat(p.Cantidad || 1);
        const itemSubtotal = p.rawLineTotal !== undefined ? p.rawLineTotal : (itemPrice * itemQty);
        const itemDiscount = p.discountAmount !== undefined ? p.discountAmount : (itemSubtotal * prodDiscountPercent);
        const itemTotal = p.effectiveLineTotal !== undefined ? p.effectiveLineTotal : (itemSubtotal - itemDiscount);
        items.push({
            cant: itemQty.toFixed(2),
            unidad: p.UnidadMedida || 'Pieza',
            desc: `${p.Descripcion || p.description || ''}`,
            precio: itemPrice,
            descItem: itemDiscount,
            total: itemTotal
        });
    });
    labor.forEach(l => {
        const itemPrice = l.unitPrice !== undefined ? l.unitPrice : parseFloat(l.PrecioUnitario || 0);
        const itemQty = parseFloat(l.Cantidad || 1);
        const itemSubtotal = l.rawLineTotal !== undefined ? l.rawLineTotal : (itemPrice * itemQty);
        const itemDiscount = l.discountAmount !== undefined ? l.discountAmount : (itemSubtotal * laborDiscountPercent);
        const itemTotal = l.effectiveLineTotal !== undefined ? l.effectiveLineTotal : (itemSubtotal - itemDiscount);
        items.push({
            cant: itemQty.toFixed(2),
            unidad: l.UnidadMedida || 'Servicio',
            desc: `${l.Descripcion || l.description || ''}`,
            precio: itemPrice,
            descItem: itemDiscount,
            total: itemTotal
        });
    });

    let custPartsHTML = '';
    if (budget.Repuestos_Cliente && budget.Repuestos_Cliente.length > 0) {
        custPartsHTML = `
            <tr style="background-color: #f8fafc; font-weight: bold;">
                <td colspan="7" style="padding: 6px 12px; border-bottom: 2px solid #cbd5e1; font-size: 0.75rem; text-align: left;">SOLICITUD DE REPUESTOS</td>
            </tr>
        ` + budget.Repuestos_Cliente.map((rc, idx) => `
            <tr>
                <td style="text-align: center; width: 4%;">${items.length + idx + 1}</td>
                <td style="text-align: center; width: 6%;">${rc.Cantidad}</td>
                <td style="text-align: center; width: 8%;">Pieza (C)</td>
                <td style="width: 52%;">${rc.Descripcion}</td>
                <td style="text-align: center; width: 10%;">-</td>
                <td style="text-align: center; width: 10%;">-</td>
                <td style="text-align: center; width: 10%;">-</td>
            </tr>
        `).join('');
    }

    const itemsHTML = (items.length === 0 && custPartsHTML === '')
        ? '<tr><td colspan="7" style="text-align: center; color: #64748b; padding: 12px;">No se registran items cotizados</td></tr>'
        : (items.map((item, idx) => `
            <tr>
                <td style="text-align: center; width: 4%;">${idx + 1}</td>
                <td style="text-align: center; width: 6%;">${item.cant}</td>
                <td style="text-align: center; width: 8%;">${item.unidad}</td>
                <td style="width: 52%;">${item.desc}</td>
                <td style="text-align: center; width: 10%;">$ ${item.precio.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="text-align: center; width: 10%;">$ ${item.descItem.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="text-align: center; width: 10%;">$ ${item.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `).join('') + custPartsHTML);

    const totalLetras = numeroALetras(grandTotal).toUpperCase();
    const conditionStr = budget.Condicion || (client['Credito?'] === 'SI' ? 'CRÉDITO' : 'CONTADO');

    let percRow = '';
    if (percVal > 0) {
        percRow = `
            <tr>
                <td class="totals-label">(+) IVA Percibido</td>
                <td class="totals-val">$ ${percVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let retRow = '';
    if (retVal > 0) {
        retRow = `
            <tr>
                <td class="totals-label">(-) IVA Retenido</td>
                <td class="totals-val">$ ${retVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let logoHTML = '';
    if (ws.logo) {
        logoHTML = `<img src="${ws.logo}" style="max-height: 85px; max-width: 200px; object-fit: contain; border-radius: 4px;" />`;
    } else {
        logoHTML = `
            <div style="border:1.2px solid var(--border-color); padding: 6px; border-radius:6px; background:#f8fafc; font-family:'Outfit',sans-serif; text-align:center; font-weight:800; color:var(--primary-color); width:100%;">
                <div style="font-size:1.15rem;">${ws.logoText || 'TALLER'}</div>
                <div style="font-size:0.6rem; color:#64748b; font-weight:600; text-transform:uppercase;">${(ws.logoTagline || '').substring(0,35)}</div>
            </div>
        `;
    }

    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Presupuesto DTE - ${budget['ID Presupuesto']}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        :root {
            --primary-color: ${ws.color_presupuesto || '#5a626a'};
            --border-color: #cbd5e1;
            --text-color: #0f172a;
            --bg-label: #f1f5f9;
        }

        body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            padding: 0;
            color: var(--text-color);
            background-color: #f8fafc;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            font-size: 0.72rem;
        }

        .no-print-toolbar {
            background-color: #1e293b;
            padding: 12px 24px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            color: #fff;
            box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);
        }
        .no-print-toolbar h3 {
            margin: 0;
            font-family: 'Outfit', sans-serif;
            font-size: 1.15rem;
            font-weight: 600;
        }
        .toolbar-buttons {
            display: flex;
            gap: 12px;
        }
        .btn-action {
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: 600;
            font-size: 0.9rem;
            cursor: pointer;
            border: none;
            display: flex;
            align-items: center;
            gap: 8px;
            transition: all 0.2s;
        }
        .btn-print {
            background-color: #10b981;
            color: #fff;
        }
        .btn-print:hover {
            background-color: #059669;
        }
        .btn-close {
            background-color: #64748b;
            color: #fff;
        }
        .btn-close:hover {
            background-color: #475569;
        }

        .page-container {
            width: 820px;
            margin: 30px auto;
            background-color: #fff;
            padding: 25px;
            box-sizing: border-box;
            box-shadow: 0 10px 25px rgba(0,0,0,0.05);
            border-radius: 8px;
        }

        .pdf-header {
            display: grid;
            grid-template-columns: 1.3fr 1fr 0.8fr;
            gap: 10px;
            margin-bottom: 15px;
            align-items: start;
        }
        .company-details {
            font-size: 0.72rem;
            line-height: 1.4;
        }
        .company-title {
            font-family: 'Outfit', sans-serif;
            font-weight: 800;
            font-size: 1.25rem;
            margin: 0 0 4px 0;
            color: var(--primary-color);
        }
        .logo-container {
            text-align: center;
            display: flex;
            justify-content: center;
            align-items: center;
        }

        .section-header-bar {
            background-color: var(--primary-color);
            color: #fff;
            font-family: 'Outfit', sans-serif;
            font-size: 0.75rem;
            font-weight: 700;
            padding: 4px 10px;
            letter-spacing: 0.05em;
            text-transform: uppercase;
            text-align: center;
            border-radius: 4px 4px 0 0;
        }

        .box-container {
            border: 1px solid var(--border-color);
            border-top: none;
            padding: 10px;
            background-color: #fff;
            border-radius: 0 0 4px 4px;
            margin-bottom: 12px;
        }

        .dte-grid {
            display: grid;
            grid-template-columns: 85px 1fr;
            gap: 12px;
            align-items: center;
        }
        .dte-details {
            display: grid;
            grid-template-columns: 1.2fr 1fr;
            gap: 5px;
            font-size: 0.7rem;
            line-height: 1.3;
        }

        .receptor-grid {
            display: grid;
            grid-template-columns: 1.2fr 1fr;
            gap: 15px;
            font-size: 0.7rem;
            line-height: 1.3;
        }

        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 0.68rem;
            margin-bottom: 12px;
        }
        table, th, td {
            border: 1px solid var(--border-color);
        }
        th {
            background-color: var(--primary-color);
            color: #ffffff;
            font-weight: 700;
            text-align: center;
            padding: 4px 5px;
            font-size: 0.7rem;
        }
        td {
            padding: 2.5px 6px;
            line-height: 1.15;
        }

        .bottom-grid {
            display: grid;
            grid-template-columns: 1.3fr 1fr;
            gap: 15px;
            margin-top: 10px;
            page-break-inside: avoid;
        }
        .left-notes {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .notes-box {
            border: 1px solid var(--border-color);
            padding: 8px;
            background-color: #fafbfc;
            border-radius: 4px;
            min-height: 40px;
            font-size: 0.68rem;
            line-height: 1.3;
        }
        .extension-box {
            border: 1px solid var(--border-color);
            border-radius: 4px;
            overflow: hidden;
        }
        .extension-header {
            background-color: var(--primary-color);
            color: #fff;
            text-align: center;
            font-weight: 700;
            padding: 3px;
            font-size: 0.7rem;
        }
        .extension-body {
            padding: 8px;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            font-size: 0.65rem;
        }
        .sig-line {
            border-bottom: 1px dashed #b0b8c0;
            margin-top: 15px;
            height: 10px;
        }

        .totals-table {
            width: 100%;
            margin-bottom: 0;
        }
        .totals-table td {
            padding: 4px 8px;
        }
        .totals-label {
            font-weight: 600;
            font-size: 0.65rem;
            color: #334155;
            background-color: var(--bg-label);
        }
        .totals-val {
            text-align: center;
            font-weight: 600;
        }
        .grand-total-row td {
            background-color: var(--primary-color);
            color: #fff;
            font-size: 0.8rem;
        }

        @media print {
            body {
                background-color: #fff;
                color: #000;
            }
            .no-print-toolbar {
                display: none !important;
            }
            .page-container {
                width: 100%;
                margin: 0;
                padding: 0;
                box-shadow: none;
                border-radius: 0;
            }
            @page {
                size: portrait;
                margin: 1.2cm;
            }
        }
    </style>
</head>
<body>

    <div class="no-print-toolbar">
        <h3>Vista Previa de Impresión (Formato DTE) - Mecanic OS</h3>
        <div class="toolbar-buttons">
            <button class="btn-action btn-print" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir o Guardar PDF</button>
            <button class="btn-action btn-close" onclick="window.close()"><i class="fa-solid fa-xmark"></i> Cerrar Vista Previa</button>
        </div>
    </div>

    <div class="page-container">
        <!-- Header -->
        <div class="pdf-header">
            <div class="company-details">
                <h1 class="company-title">${ws.nombre_comercial || ws.nombre}</h1>
                <div><strong>Nombre o Razón Social:</strong> ${ws.nombre}</div>
                <div><strong>NIT:</strong> ${ws.num_documento || ws.nit || ''} &nbsp;&nbsp; <strong>NRC:</strong> ${ws.nrc || ''}</div>
                <div><strong>Correo Electrónico:</strong> ${ws.correo}</div>
            </div>
            <div class="company-details">
                <div><strong>Dirección:</strong> ${ws.direccion || ''}</div>
                <div>MUNICIPIO DE ${ws.municipio ? ws.municipio.toUpperCase() : ''}</div>
                <div>DEPARTAMENTO DE ${ws.departamento ? ws.departamento.toUpperCase() : ''}</div>
                <div><strong>Teléfono:</strong> ${ws.telefono}</div>
            </div>
            <div class="logo-container">
                ${safe(logoHTML)}
            </div>
        </div>

        <!-- DTE Box -->
        <div class="section-header-bar">Detalles del Presupuesto / Cotización</div>
        <div class="box-container dte-grid">
            <div style="display:flex; justify-content:center; align-items:center;">
                ${qrImgUrl ? `
                    <div style="display:flex; flex-direction:column; align-items:center; gap:4px; text-align:center;">
                        <img src="${qrImgUrl}" width="80" height="80" style="border: 1px solid var(--border-color); border-radius: 4px; padding: 2px;" alt="QR WhatsApp" />
                        <span style="font-size:0.5rem; font-weight:700; color:var(--primary-color); text-transform:uppercase; letter-spacing:0.02em;">Escanear WA</span>
                    </div>
                ` : `
                    <!-- Mock QR Code -->
                    <svg width="80" height="80" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                        <rect width="100" height="100" fill="#f8fafc" rx="4" stroke="#b0b8c0" stroke-width="1"/>
                        <rect x="10" y="10" width="25" height="25" fill="none" stroke="#5a626a" stroke-width="6"/>
                        <rect x="15" y="15" width="15" height="15" fill="#f8fafc"/>
                        <rect x="17" y="17" width="11" height="11" fill="#5a626a"/>
                        
                        <rect x="65" y="10" width="25" height="25" fill="none" stroke="#5a626a" stroke-width="6"/>
                        <rect x="70" y="15" width="15" height="15" fill="#f8fafc"/>
                        <rect x="72" y="17" width="11" height="11" fill="#5a626a"/>
                        
                        <rect x="10" y="65" width="25" height="25" fill="none" stroke="#5a626a" stroke-width="6"/>
                        <rect x="15" y="70" width="15" height="15" fill="#f8fafc"/>
                        <rect x="17" y="72" width="11" height="11" fill="#5a626a"/>
                        
                        <rect x="65" y="65" width="10" height="10" fill="#5a626a"/>
                        <rect x="42" y="12" width="6" height="6" fill="#5a626a"/>
                        <rect x="48" y="18" width="6" height="12" fill="#5a626a"/>
                        <rect x="12" y="42" width="12" height="6" fill="#5a626a"/>
                        <rect x="24" y="48" width="6" height="6" fill="#5a626a"/>
                        <rect x="42" y="42" width="18" height="18" fill="#5a626a"/>
                        <rect x="72" y="42" width="12" height="12" fill="#5a626a"/>
                        <rect x="42" y="72" width="12" height="6" fill="#5a626a"/>
                        <rect x="78" y="78" width="10" height="10" fill="#5a626a"/>
                        <rect x="54" y="60" width="6" height="18" fill="#5a626a"/>
                    </svg>
                `}
            </div>
            <div class="dte-details">
                <div><strong>N° de Cotización:</strong><br><span style="font-family:monospace; font-weight:700; font-size:0.75rem; color:var(--primary-color);">${budget['ID Presupuesto'].toUpperCase()}</span></div>
                <div><strong>Vigencia / Validez:</strong><br>15 días calendario</div>
                
                <div><strong>Fecha de Generación:</strong><br>${new Date(budget.Fecha).toLocaleDateString('es-SV')}</div>
                <div><strong>Hora de Generación:</strong><br>${horaStr}</div>
                
                <div><strong>Técnico Asignado:</strong><br>${tech.Nombre_Completo}</div>
                <div><strong>Asesor:</strong><br>${advisor.Nombre_Completo}</div>
                ${budget.Orden_Compra ? safe(`<div><strong>Orden de Compra:</strong><br>${escapeHtml(budget.Orden_Compra)}</div>`) : ''}
            </div>
        </div>

        <!-- Receptor Box -->
        <div class="section-header-bar">Receptor / Cliente y Vehículo</div>
        <div class="box-container receptor-grid">
            <div>
                <div><strong>Nombre o Razón Social:</strong> ${client.Nombre}</div>
                <div><strong>Tipo de Documento:</strong> ${client['Tipo Doc'] || client.Tipo_Documento || 'DUI'}</div>
                <div><strong>N° Documento:</strong> ${client['Num Doc'] || client.Num_Documento || client.NIT || client.DUI || 'N/A'}</div>
                <div><strong>Dirección:</strong> ${client.Direccion || 'Dirección de cliente registrada'}</div>
                <div><strong>Correo Electrónico:</strong> ${client.Correo || 'N/A'}</div>
                <div><strong>Teléfono:</strong> ${budget['Telefono 1 '] || client['Telefono 1 '] || 'N/A'}</div>
            </div>
            <div>
                <div><strong>Placa:</strong> ${vehicle.Placas || 'N/A'} &nbsp;&nbsp;&nbsp; <strong>Año:</strong> ${vehicle.Año || 'N/A'}</div>
                <div><strong>Marca / Modelo:</strong> ${vehicle.Marca || 'N/A'} ${vehicle.Modelo || 'N/A'}</div>
                <div><strong>VIN / Motor:</strong> ${vehicle.Nª_VIN || 'N/A'} / ${vehicle.Nª_Motor || 'N/A'}</div>
                <div><strong>Nº Equipo:</strong> ${vehicle.N_Equipo || 'N/A'}</div>
                <div><strong>Odómetro / Recorrido:</strong> ${budget.Kilometraje || vehicle.Odometro || '0'} km</div>
            </div>
        </div>

        <!-- Cuerpo de Documento -->
        <div class="section-header-bar">Cuerpo del Documento</div>
        <table>
            <thead>
                <tr>
                    <th>N°</th>
                    <th>Cant.</th>
                    <th>Unidad</th>
                    <th>Descripción</th>
                    <th>Precio Unitario</th>
                    <th>Descuento</th>
                    <th>${mostrarIva ? 'Ventas Gravadas' : 'Total ($)'}</th>
                </tr>
            </thead>
            <tbody>
                ${safe(itemsHTML)}
            </tbody>
        </table>

        <!-- Bottom -->
        <div class="bottom-grid">
            <div class="left-notes">
                <div><strong>Total en Letras:</strong> <span style="font-weight: 700;">${totalLetras}</span></div>
                <div><strong>Condición de la Operación:</strong> ${conditionStr.toUpperCase()}</div>
                <div><strong>Observaciones / Diagnóstico:</strong></div>
                <div class="notes-box">
                    <div><strong>Fallas Detectadas / Diagnóstico Final:</strong></div>
                    <div style="color: #475569; margin-bottom: 8px; font-style: italic; font-size: 0.75rem;">
                        ${budget.Fallas_Detectadas || budget['Fallas Detectadas'] || 'Servicio y mantenimiento técnico automotriz.'}
                    </div>
                    
                    ${budget.Observaciones ? `
                        <div style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #cbd5e1;">
                            <strong>Observaciones / Recomendaciones adicionales:</strong>
                        </div>
                        <div style="color: #475569; font-style: italic; font-size: 0.75rem; margin-top: 2px;">
                            ${budget.Observaciones}
                        </div>
                    ` : ''}
                </div>
                
                <!-- Extensión Firmas -->
                <div class="extension-box">
                    <div class="extension-header">Extensión</div>
                    <div class="extension-body">
                        <div>
                            <strong>Nombre Entrega:</strong>
                            <div class="sig-line"></div>
                            <div style="margin-top:5px;">N° Documento:</div>
                        </div>
                        <div>
                            <strong>Nombre Recibe / Autoriza:</strong>
                            ${safe(budget.ClienteFirmaImg ? `
                            <div style="margin-top: 4px;">
                                <img src="${budget.ClienteFirmaImg}" alt="Firma digital del cliente" style="max-height: 44px; max-width: 170px; display: block; object-fit: contain;">
                                <div style="font-size: 9px; font-weight: 700; color: #1e293b;">${escapeHtml(budget.ClienteFirmaNombre || budget.Nombre || '')}</div>
                                <div style="font-size: 8px; color: #64748b;">Firma digital${budget.ClienteFirmaFecha ? ' · ' + new Date(budget.ClienteFirmaFecha).toLocaleDateString('es-SV') : ''}</div>
                            </div>
                            ` : `<div class="sig-line"></div>`)}
                            <div style="margin-top:5px;">N° Documento:</div>
                        </div>
                    </div>
                </div>
            </div>
            <div>
                <table class="totals-table">
                    <tr>
                        <td class="totals-label">Sumatoria de Ventas</td>
                        <td class="totals-val">$ ${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    ${discount > 0 ? `
                    <tr>
                        <td class="totals-label">Monto Global de Descuento</td>
                        <td class="totals-val">$ ${discount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    ` : ''}
                    <tr>
                        <td class="totals-label">Sub Total</td>
                        <td class="totals-val">$ ${(subtotal - discount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    ${mostrarIva ? `
                    <tr>
                        <td class="totals-label">(+) IVA (${(taxRate * 100).toFixed(0)}%)</td>
                        <td class="totals-val">$ ${iva.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    ` : ''}
                    ${percRow}
                    ${retRow}

                    <tr class="grand-total-row">
                        <td class="totals-label">Total a Pagar</td>
                        <td class="totals-val">$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                </table>
            </div>
        </div>
    </div>
</body>
</html>
    `;
}

// Format 3: Elegante / Ejecutivo


export function getEleganteEjecutivoHTML(ws, budget, client, vehicle, products, labor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount = 0, options = {}) {
    const mostrarIva = options.mostrarIva !== undefined ? options.mostrarIva : (ws && ws.mostrar_iva_presupuesto !== 'no');
    const taxRate = options.taxRate !== undefined ? options.taxRate : parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);

    const db = typeof getDatabase === 'function' ? getDatabase() : { promociones: [] };
    const promo = (db.promociones || []).find(p => p.ID_Promocion === budget.ID_Promocion);

    let prodDiscountPercent = 0;
    let laborDiscountPercent = 0;
    let isProportional = true;

    if (promo) {
        if (promo.Tipo === 'desc_mano_obra') {
            laborDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        } else if (promo.Tipo === 'desc_productos') {
            prodDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        }
    }

    if (isProportional) {
        const rawTotal = (sumProd + sumLab);
        const discountPercent = rawTotal > 0 ? (discount / rawTotal) : 0;
        prodDiscountPercent = discountPercent;
        laborDiscountPercent = discountPercent;
    }

    const productsHTML = products.length === 0
        ? '<tr><td colspan="4" style="text-align: center; color: #94a3b8; padding: 12px; font-style:italic;">Sin repuestos ni lubricantes cotizados</td></tr>'
        : products.map(p => {
            const unitPrice = p.unitPrice !== undefined ? p.unitPrice : parseFloat(p.PrecioUnitario || 0);
            const qty = parseInt(p.Cantidad || 1);
            const lineTotal = p.effectiveLineTotal !== undefined ? p.effectiveLineTotal : (p.rawLineTotal !== undefined ? p.rawLineTotal : (unitPrice * qty));
            return `
                <tr>
                    <td style="text-align: center; font-weight: 500;">${qty}</td>
                    <td>${p.Descripcion || p.description || ''}</td>
                    <td style="text-align: right;">$ ${unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td style="text-align: right; font-weight: 600;">$ ${lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            `;
        }).join('');

    const laborHTML = labor.length === 0
        ? '<tr><td colspan="4" style="text-align: center; color: #94a3b8; padding: 12px; font-style:italic;">Sin mano de obra cotizada</td></tr>'
        : labor.map(l => {
            const unitPrice = l.unitPrice !== undefined ? l.unitPrice : parseFloat(l.PrecioUnitario || 0);
            const qty = parseInt(l.Cantidad || 1);
            const lineTotal = l.effectiveLineTotal !== undefined ? l.effectiveLineTotal : (l.rawLineTotal !== undefined ? l.rawLineTotal : (unitPrice * qty));
            return `
                <tr>
                    <td style="text-align: center; font-weight: 500;">${qty}</td>
                    <td>${l.Descripcion || l.description || ''}</td>
                    <td style="text-align: right;">$ ${unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td style="text-align: right; font-weight: 600;">$ ${lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            `;
        }).join('');

    let percRow = '';
    if (percVal > 0) {
        percRow = `
            <tr>
                <td class="total-label">(+) IVA Percibido</td>
                <td class="total-val">$ ${percVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let retRow = '';
    if (retVal > 0) {
        retRow = `
            <tr>
                <td class="total-label">(-) IVA Retenido</td>
                <td class="total-val">$ ${retVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
        `;
    }

    let logoHTML = '';
    if (ws.logo) {
        logoHTML = `<img src="${ws.logo}" style="max-height: 90px; max-width: 250px; object-fit: contain; border-radius: 4px;" />`;
    } else {
        logoHTML = `<div style="font-family:'Outfit', sans-serif; font-size: 2.2rem; font-weight:800; color:var(--primary-color); margin: 0; letter-spacing: -0.03em;">${ws.logoText || 'MECANIC OS'}</div>`;
    }

    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Presupuesto Comercial - ${budget['ID Presupuesto']}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        :root {
            --primary-color: ${ws.color_presupuesto || '#0f172a'};
            --accent-color: ${ws.color_presupuesto || '#b45309'};
            --border-color: #e2e8f0;
            --text-color: #334155;
            --bg-light: #f8fafc;
        }

        body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            padding: 0;
            color: var(--text-color);
            background-color: #f8fafc;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            font-size: 0.8rem;
        }

        .no-print-toolbar {
            background-color: var(--primary-color);
            padding: 12px 24px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            color: #fff;
        }
        .no-print-toolbar h3 {
            margin: 0;
            font-family: 'Outfit', sans-serif;
            font-size: 1.1rem;
            font-weight: 600;
        }
        .toolbar-buttons {
            display: flex;
            gap: 12px;
        }
        .btn-action {
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: 600;
            font-size: 0.85rem;
            cursor: pointer;
            border: none;
            display: flex;
            align-items: center;
            gap: 8px;
            transition: all 0.2s;
        }
        .btn-print {
            background-color: var(--accent-color);
            color: #fff;
        }
        .btn-print:hover {
            opacity: 0.9;
        }
        .btn-close {
            background-color: #64748b;
            color: #fff;
        }

        .page-container {
            width: 820px;
            margin: 30px auto;
            background-color: #fff;
            padding: 40px;
            box-sizing: border-box;
            box-shadow: 0 10px 25px rgba(0,0,0,0.05);
            border-radius: 8px;
        }

        .pdf-header {
            display: grid;
            grid-template-columns: 1.3fr 1.1fr 0.8fr;
            gap: 15px;
            margin-bottom: 20px;
            align-items: start;
            border-bottom: 1px solid var(--border-color);
            padding-bottom: 15px;
        }
        .company-details {
            font-size: 0.72rem;
            line-height: 1.4;
        }
        .company-title {
            font-family: 'Outfit', sans-serif;
            font-weight: 800;
            font-size: 1.25rem;
            margin: 0 0 4px 0;
            color: var(--primary-color);
        }
        .logo-container {
            text-align: center;
            display: flex;
            justify-content: flex-end;
            align-items: center;
        }

        .doc-meta-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 25px;
            background-color: var(--bg-light);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 15px 25px;
        }
        .meta-col h4 {
            margin: 0 0 4px 0;
            font-size: 0.7rem;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            color: #94a3b8;
        }
        .meta-col div {
            font-size: 0.95rem;
            font-weight: 700;
            color: var(--primary-color);
        }

        .grid-cards {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
            margin-bottom: 30px;
        }
        .info-card {
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 15px;
        }
        .card-title {
            font-family: 'Outfit', sans-serif;
            font-size: 0.85rem;
            font-weight: 700;
            color: var(--primary-color);
            border-bottom: 1.5px solid var(--accent-color);
            padding-bottom: 5px;
            margin: 0 0 10px 0;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        .card-body div {
            margin-bottom: 4px;
            font-size: 0.72rem;
            line-height: 1.25;
        }

        .section-title {
            font-family: 'Outfit', sans-serif;
            font-size: 1rem;
            font-weight: 700;
            color: var(--primary-color);
            margin: 20px 0 10px 0;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }

        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 0.72rem;
            margin-bottom: 20px;
        }
        th {
            border-bottom: 2px solid var(--primary-color);
            color: var(--primary-color);
            font-weight: 700;
            text-align: left;
            padding: 6px 8px;
            font-size: 0.68rem;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        td {
            border-bottom: 1px solid var(--border-color);
            padding: 6px 8px;
        }
        
        .totals-block {
            display: flex;
            justify-content: flex-end;
            margin-top: 15px;
            page-break-inside: avoid;
        }
        .totals-subtable {
            width: 320px;
        }
        .totals-subtable td {
            border-bottom: 1px solid var(--border-color);
            padding: 5px 8px;
            font-size: 0.72rem;
        }
        .total-label {
            font-weight: 600;
            color: var(--primary-color);
        }
        .total-val {
            text-align: right;
        }
        .grand-total-row td {
            border-top: 2px solid var(--accent-color);
            border-bottom: 2px solid var(--accent-color);
            background-color: var(--bg-light);
            font-size: 0.95rem;
            font-weight: 800;
            color: var(--primary-color);
        }

        .notes-section {
            margin-top: 25px;
            font-size: 0.75rem;
            color: #64748b;
            line-height: 1.4;
            border-top: 1px solid var(--border-color);
            padding-top: 15px;
            page-break-inside: avoid;
        }

        @media print {
            .no-print-toolbar {
                display: none !important;
            }
            @page {
                size: portrait;
                margin: 1.2cm;
            }
            body {
                background-color: #fff;
            }
        }
    </style>
</head>
<body>

    <div class="no-print-toolbar">
        <h3>Vista Previa - Presupuesto Ejecutivo</h3>
        <div class="toolbar-buttons">
            <button class="btn-action btn-print" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir Presupuesto</button>
            <button class="btn-action btn-close" onclick="window.close()"><i class="fa-solid fa-xmark"></i> Cerrar</button>
        </div>
    </div>

    <div class="page-container">
        <!-- Header -->
        <div class="pdf-header">
            <div class="company-details">
                <h1 class="company-title">${ws.nombre_comercial || ws.nombre}</h1>
                ${ws.nombre_comercial && ws.nombre_comercial !== ws.nombre ? `<div><strong>Razón Social:</strong> ${ws.nombre}</div>` : ''}
                <div><strong>NIT:</strong> ${ws.num_documento || ws.nit || ''} ${ws.nrc ? `&nbsp;&nbsp; <strong>NRC:</strong> ${ws.nrc}` : ''}</div>
                <div><strong>Giro:</strong> ${ws.actividad_economica || ws.giro || 'Servicios Automotrices'}</div>
            </div>
            <div class="company-details">
                <div><strong>Dirección:</strong> ${ws.direccion || ''}${ws.municipio || ws.departamento || ws.pais ? `, ${[ws.municipio, ws.departamento, ws.pais].filter(Boolean).join(', ')}` : ''}</div>
                <div><strong>Teléfono:</strong> ${ws.telefono}</div>
                <div><strong>Correo:</strong> ${ws.correo}</div>
            </div>
            <div class="logo-container">
                ${safe(logoHTML)}
            </div>
        </div>

        <!-- Document Metadata -->
        <div class="doc-meta-row">
            <div class="meta-col">
                <h4>Presupuesto ID</h4>
                <div>${budget['ID Presupuesto']}</div>
            </div>
            <div class="meta-col">
                <h4>Fecha Emisión</h4>
                <div>${new Date(budget.Fecha).toLocaleDateString('es-SV')}</div>
            </div>
            <div class="meta-col">
                <h4>Condición</h4>
                <div>${(budget.Condicion || (client['Credito?'] === 'SI' ? 'CRÉDITO' : 'CONTADO')).toUpperCase()}</div>
            </div>
            <div class="meta-col">
                <h4>Total Cotizado</h4>
                <div style="color:var(--accent-color); font-weight: 800;">$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            </div>
        </div>

        <!-- Receptor Details -->
        <div class="grid-cards">
            <div class="info-card">
                <div class="card-title" style="text-align: center;">Cliente</div>
                <div class="card-body">
                    <div><strong>Nombre:</strong> ${client.Nombre}</div>
                    <div><strong>Documento:</strong> ${client['Tipo Doc'] || client.Tipo_Documento || 'DUI'}: ${client['Num Doc'] || client.Num_Documento || client.NIT || client.DUI || 'N/A'}</div>
                    <div><strong>Dirección:</strong> ${client.Direccion || 'Dirección de cliente registrada'}</div>
                    <div><strong>Teléfono:</strong> ${budget['Telefono 1 '] || client['Telefono 1 '] || 'N/A'}</div>
                    <div><strong>Email:</strong> ${client.Correo || 'N/A'}</div>
                </div>
            </div>
            <div class="info-card">
                <div class="card-title" style="text-align: center;">Vehículo</div>
                <div class="card-body">
                    <div><strong>Placa:</strong> ${vehicle.Placas || 'N/A'} &nbsp;&nbsp;&nbsp; <strong>Año:</strong> ${vehicle.Año || 'N/A'}</div>
                    <div><strong>Marca / Modelo:</strong> ${vehicle.Marca || 'N/A'} ${vehicle.Modelo || 'N/A'}</div>
                    <div><strong>VIN / Motor:</strong> ${vehicle.Nª_VIN || 'N/A'} / ${vehicle.Nª_Motor || 'N/A'}</div>
                    <div><strong>Nº Equipo:</strong> ${vehicle.N_Equipo || 'N/A'}</div>
                    <div><strong>Kilometraje / Odómetro:</strong> ${budget.Kilometraje || vehicle.Odometro || '0'} km</div>
                    <div><strong>Fallas Reportadas:</strong> ${budget.Fallas_Detectadas || 'Diagnóstico de taller'}</div>
                    ${budget.Observaciones ? `<div><strong>Observaciones:</strong> ${budget.Observaciones}</div>` : ''}
                </div>
            </div>
        </div>

        <!-- Tables -->
        <div class="section-title">Repuestos y Lubricantes</div>
        <table>
            <thead>
                <tr>
                    <th style="width: 8%; text-align: center;">Cant</th>
                    <th style="width: 62%;">Descripción del Item</th>
                    <th style="width: 15%; text-align: right;">P. Unitario</th>
                    <th style="width: 15%; text-align: right;">Total</th>
                </tr>
            </thead>
            <tbody>
                ${safe(productsHTML)}
            </tbody>
        </table>

        <div class="section-title">Mano de Obra y Servicios</div>
        <table>
            <thead>
                <tr>
                    <th style="width: 8%; text-align: center;">Cant</th>
                    <th style="width: 62%;">Descripción del Servicio</th>
                    <th style="width: 15%; text-align: right;">P. Unitario</th>
                    <th style="width: 15%; text-align: right;">Total</th>
                </tr>
            </thead>
            <tbody>
                ${safe(laborHTML)}
            </tbody>
        </table>

        <!-- Repuestos Traídos por Cliente (Solicitud de Repuestos) -->
        ${(budget.Repuestos_Cliente && budget.Repuestos_Cliente.length > 0) ? `
        <div class="section-title">Solicitud de Repuestos</div>
        <table>
            <thead>
                <tr>
                    <th style="width: 8%; text-align: center;">Cant</th>
                    <th style="width: 62%;">Descripción del Item</th>
                    <th style="width: 15%; text-align: right;">P. Unitario</th>
                    <th style="width: 15%; text-align: right;">Total</th>
                </tr>
            </thead>
            <tbody>
                ${budget.Repuestos_Cliente.map(rc => `
                    <tr>
                        <td style="text-align: center; font-weight: 500;">${rc.Cantidad}</td>
                        <td>${rc.Descripcion}</td>
                        <td style="text-align: right;">-</td>
                        <td style="text-align: right;">-</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
        ` : ''}

        <!-- Totals Block -->
        <div class="totals-block">
            <table class="totals-subtable">
                <tr>
                    <td class="total-label">Subtotal</td>
                    <td class="total-val">$ ${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ${discount > 0 ? `
                <tr>
                    <td class="total-label">(-) Descuento</td>
                    <td class="total-val" style="color: #b91c1c;">- $ ${discount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                <tr>
                    <td class="total-label">Subtotal Neto</td>
                    <td class="total-val" style="font-weight: 700;">$ ${(subtotal - discount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ` : ''}
                ${mostrarIva ? `
                <tr>
                    <td class="total-label">(+) IVA (${(taxRate * 100).toFixed(0)}%)</td>
                    <td class="total-val">$ ${iva.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ` : ''}
                ${percRow}
                ${retRow}
                <tr class="grand-total-row">
                    <td class="total-label">Total a Pagar</td>
                    <td class="total-val">$ ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
            </table>
        </div>

        <!-- Notes and terms -->
        <div class="notes-section">
            <strong>Observaciones Generales:</strong><br>
            Este presupuesto es válido por un período de 15 días a partir de su emisión. Los trabajos adicionales no contemplados en este documento serán consultados previamente con el cliente.
        </div>
    </div>
</body>
</html>
    `;
}

export function getCompactoOrdenHTML(ws, budget, client, vehicle, products, labor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount = 0, options = {}) {
    const opts = (typeof options === 'object' && options !== null) ? options : {};
    const taxRate = opts.taxRate !== undefined ? opts.taxRate : parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);
    const mostrarIva = opts.mostrarIva !== undefined ? opts.mostrarIva : (ws && ws.mostrar_iva_presupuesto !== 'no');
    const preciosConIva = opts.preciosConIva !== undefined ? opts.preciosConIva : (ws && ws.features && ws.features.precios_con_iva === true);
    const factorIva = opts.factorIva || ((mostrarIva && preciosConIva) ? (1 + taxRate) : 1);

    const db = typeof getDatabase === 'function' ? getDatabase() : { tecnicos: [], promociones: [] };
    const tech = (db.tecnicos || []).find(t => t.Tecnico_ID === budget.Tecnico_Asignado) || { Nombre_Completo: 'Sin Asignar' };
    const advisor = (db.tecnicos || []).find(t => t.Tecnico_ID === budget.Asesor_Asignado) || { Nombre_Completo: 'Sin Asignar' };

    const promo = (db.promociones || []).find(p => p.ID_Promocion === budget.ID_Promocion);

    let prodDiscountPercent = 0;
    let laborDiscountPercent = 0;
    let isProportional = true;

    if (promo) {
        if (promo.Tipo === 'desc_mano_obra') {
            laborDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        } else if (promo.Tipo === 'desc_productos') {
            prodDiscountPercent = parseFloat(promo.Valor || 0) / 100;
            isProportional = false;
        }
    }

    const rawTotal = (opts.rawSubtotal !== undefined && opts.rawSubtotal !== null) ? opts.rawSubtotal : (sumProd + sumLab);
    const originalDiscount = (typeof options === 'number') ? options : (opts.originalDiscount || 0);
    const activeDiscount = (mostrarIva && preciosConIva) ? discount : (originalDiscount > 0 ? originalDiscount : discount);

    if (isProportional) {
        const discountPercent = rawTotal > 0 ? (activeDiscount / rawTotal) : 0;
        prodDiscountPercent = discountPercent;
        laborDiscountPercent = discountPercent;
    }

    let totalNetLab = 0;
    const laborRows = labor.map(l => {
        const unitPrice = l.unitPrice !== undefined ? l.unitPrice : (parseFloat(l.PrecioUnitario || 0) / factorIva);
        const qty = parseInt(l.Cantidad || 1);
        let tot = 0;
        if (l.effectiveLineTotal !== undefined) {
            tot = l.effectiveLineTotal;
        } else {
            const rawUnitPrice = parseFloat(l.PrecioUnitario || 0);
            const itemDisc = parseFloat(l.Descuento || 0);
            const baseLineTotal = (rawUnitPrice * qty) - itemDisc;
            const linePromoDisc = baseLineTotal * laborDiscountPercent;
            const effectiveLineTotal = baseLineTotal - linePromoDisc;
            tot = effectiveLineTotal / factorIva;
        }
        totalNetLab += tot;

        return `
            <tr>
                <td>${l.Descripcion || l.description || ''}</td>
                <td style="text-align: center;">${qty}</td>
                <td style="text-align: right;">$ ${unitPrice.toFixed(2)}</td>
                <td style="text-align: right; font-weight: 600;">$ ${tot.toFixed(2)}</td>
            </tr>
        `;
    }).join('');

    let totalNetProd = 0;
    const productsRows = products.map(p => {
        const unitPrice = p.unitPrice !== undefined ? p.unitPrice : (parseFloat(p.PrecioUnitario || 0) / factorIva);
        const qty = parseInt(p.Cantidad || 1);
        let tot = 0;
        if (p.effectiveLineTotal !== undefined) {
            tot = p.effectiveLineTotal;
        } else {
            const rawUnitPrice = parseFloat(p.PrecioUnitario || 0);
            const itemDisc = parseFloat(p.Descuento || 0);
            const baseLineTotal = (rawUnitPrice * qty) - itemDisc;
            const linePromoDisc = baseLineTotal * prodDiscountPercent;
            const effectiveLineTotal = baseLineTotal - linePromoDisc;
            tot = effectiveLineTotal / factorIva;
        }
        totalNetProd += tot;

        return `
            <tr>
                <td>${p.Descripcion || p.description || ''}</td>
                <td style="text-align: center;">${qty}</td>
                <td style="text-align: right;">$ ${unitPrice.toFixed(2)}</td>
                <td style="text-align: right; font-weight: 600;">$ ${tot.toFixed(2)}</td>
            </tr>
        `;
    }).join('');

    const grossSubtotal = subtotal;
    const displayDiscount = discount;
    const netSubtotal = grossSubtotal - displayDiscount;

    let subtotalFinal = grossSubtotal;
    let ivaFinal = iva;
    let totalPagarFinal = grandTotal;

    if (!mostrarIva) {
        ivaFinal = 0;
    }

    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Orden de Trabajo / Cotización - ${budget['ID Presupuesto']}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        :root {
            --primary-color: #0f172a;
            --border-color: #cbd5e1;
            --text-color: #1e293b;
        }
        body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            padding: 0;
            color: var(--text-color);
            background-color: #fff;
            font-size: 11px;
            line-height: 1.35;
        }
        .no-print-toolbar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            background: #1e293b;
            color: #fff;
            padding: 10px 20px;
            font-family: sans-serif;
        }
        .no-print-toolbar h3 { margin: 0; font-size: 14px; }
        .no-print-toolbar .btn-action {
            background: #10b981;
            color: #fff;
            border: none;
            padding: 6px 12px;
            border-radius: 4px;
            cursor: pointer;
            font-weight: bold;
            display: inline-flex;
            align-items: center;
            gap: 5px;
        }
        .no-print-toolbar .btn-close {
            background: #64748b;
            color: #fff;
            border: none;
            padding: 6px 12px;
            border-radius: 4px;
            cursor: pointer;
            text-decoration: none;
        }
        
        .page-container {
            width: 800px;
            margin: 0 auto;
            padding: 25px;
            box-sizing: border-box;
        }
        
        /* Flex row for top info */
        .top-info-section {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 15px;
            margin-top: 10px;
            margin-bottom: 8px;
        }
        
        .top-col {
            flex: 1;
            font-size: 11px;
        }
        .top-col-left {
            max-width: 35%;
        }
        .top-col-center {
            max-width: 35%;
            text-align: center;
        }
        .top-col-right {
            max-width: 30%;
            text-align: right;
        }
        
        .title-block {
            margin-bottom: 12px;
        }
        .title-text {
            font-size: 16px;
            font-weight: 800;
            text-transform: uppercase;
            margin: 0;
            letter-spacing: -0.01em;
        }
        .subtitle-text {
            font-size: 12px;
            font-weight: 600;
            color: #475569;
            margin: 2px 0 0 0;
        }
        
        .divider-line {
            border-top: 1px solid #94a3b8;
            margin: 6px 0;
        }
        
        /* Items Table styling */
        .items-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
            font-size: 11px;
            line-height: 1.25;
        }
        .items-table th {
            border-bottom: 2.5px solid var(--primary-color);
            padding: 4px 8px;
            font-weight: 700;
            text-align: left;
            text-transform: uppercase;
            font-size: 10px;
        }
        .items-table td {
            padding: 3.5px 8px;
            border-bottom: 1px dashed #cbd5e1;
        }
        
        .category-header-row td {
            font-weight: 800;
            font-size: 11px;
            background-color: #f1f5f9;
            border-bottom: 1.5px solid var(--primary-color);
            padding: 4px 8px;
        }
        
        .category-total-row td {
            font-weight: 700;
            border-top: 1px solid var(--primary-color);
            border-bottom: 1.5px solid var(--primary-color);
            padding: 5px 8px;
            background-color: #f8fafc;
        }
        
        .totals-section {
            display: flex;
            justify-content: flex-end;
            margin-top: 15px;
        }
        .totals-table {
            width: 250px;
            border-collapse: collapse;
        }
        .totals-table td {
            padding: 4px 8px;
            font-size: 11px;
            border-bottom: 1px solid #e2e8f0;
        }
        .totals-table .total-label {
            font-weight: 600;
            text-align: left;
        }
        .totals-table .total-value {
            font-weight: 700;
            text-align: right;
        }
        .totals-table .grand-total-row td {
            font-size: 12px;
            font-weight: 800;
            border-top: 2px solid var(--primary-color);
            border-bottom: 2.5px solid var(--primary-color);
            background-color: #f8fafc;
        }
        
        /* Signature block */
        .signatures-container {
            display: flex;
            justify-content: space-between;
            margin-top: 50px;
            gap: 20px;
            page-break-inside: avoid;
        }
        .signature-box {
            flex: 1;
            text-align: center;
            border-top: 1px solid #475569;
            padding-top: 5px;
            font-size: 10px;
        }
        .signature-box .sig-title {
            font-weight: 700;
            color: #334155;
        }
        .signature-box .sig-name {
            margin-top: 2px;
            color: #64748b;
        }
        
        .footer-info {
            text-align: center;
            font-size: 9px;
            color: #64748b;
            margin-top: 40px;
            border-top: 1px solid #e2e8f0;
            padding-top: 10px;
        }
        
        @media print {
            .no-print-toolbar {
                display: none !important;
            }
            html, body {
                height: 100%;
                margin: 0;
                padding: 0;
            }
            body {
                background-color: #fff;
                padding: 1.2cm 1.4cm;
                box-sizing: border-box;
                display: flex;
                flex-direction: column;
                min-height: 100vh;
            }
            .page-container {
                padding: 0;
                width: 100%;
                flex: 1;
                display: flex;
                flex-direction: column;
                min-height: 0;
            }
            .signatures-container {
                margin-top: auto !important;
            }
            .footer-info {
                margin-top: 15px !important;
            }
            @page {
                size: portrait;
                margin: 0;
            }
        }
    </style>
</head>
<body>

    <div class="no-print-toolbar">
        <h3>Vista Previa - Formato Compacto</h3>
        <div style="display: flex; gap: 10px; align-items: center;">
            <button class="btn-action" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir o PDF</button>
            <button class="btn-close" onclick="window.close()">Cerrar</button>
        </div>
    </div>
    
    <div class="page-container">
        <!-- Title block -->
        <div class="title-block">
            <h1 class="title-text">Presupuesto / Orden de Trabajo</h1>
            <div class="subtitle-text"># ${budget['ID Presupuesto']} | ${budget.Fecha ? new Date(budget.Fecha).toLocaleDateString('es-SV', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'}</div>
        </div>
        
        <!-- Header Info Row -->
        <div class="top-info-section">
            <!-- Left: Client Info -->
            <div class="top-col top-col-left">
                <div style="font-weight: 700; font-size: 12px; margin-bottom: 4px;">${client.Nombre}</div>
                <div><strong>Documento:</strong> ${client['Num Doc'] || client.Num_Documento || client.NIT || client.DUI || 'N/A'}</div>
                <div><strong>Teléfono:</strong> ${client['Telefono 1 '] || client.Telefono || 'N/A'}</div>
                <div><strong>Dirección:</strong> ${client.Direccion || 'N/A'}</div>
                <div><strong>Número de Orden:</strong> ${budget.Orden_Compra || 'N/A'}</div>
            </div>
            
            <!-- Center: Workshop Info & Logo -->
            <div class="top-col top-col-center" style="display: flex; flex-direction: column; align-items: center; justify-content: flex-start; margin-top: -20px;">
                ${ws.logo ? `
                    <div style="display: flex; justify-content: center; align-items: center; margin-bottom: 6px; width: 100%; max-width: 240px;">
                        <img src="${ws.logo}" style="max-height: 85px; max-width: 100%; object-fit: contain; display: block;" />
                    </div>
                ` : `
                    <div style="font-weight: 700; color: var(--primary-color); font-size: 13px; margin-bottom: 4px; text-align: center;">${ws.nombre_comercial || ws.nombre || ws.alias || 'Centro de Servicio Automotriz'}</div>
                `}
                <div style="color: #475569; font-size: 10px; text-align: center; line-height: 1.4;">
                    ${ws.logo ? `<div style="font-weight: 700; color: var(--primary-color); font-size: 11px; margin-bottom: 2px;">${ws.nombre_comercial || ws.nombre || ws.alias || 'Centro de Servicio Automotriz'}</div>` : ''}
                    <div>${ws.direccion || ''}</div>
                    <div>Tel: ${ws.telefono || ''}</div>
                    ${ws.correo ? `<div>Email: ${ws.correo}</div>` : ''}
                </div>
            </div>
            
            <!-- Right: Vehicle Info -->
            <div class="top-col top-col-right">
                <div style="font-weight: 700; font-size: 12px; margin-bottom: 4px;">${vehicle.Marca || 'N/A'} ${vehicle.Modelo || ''} ${vehicle.Año ? '(' + vehicle.Año + ')' : ''}</div>
                <div><strong>Placas:</strong> ${vehicle.Placas || 'N/A'}</div>
                ${vehicle.Color ? `<div><strong>Color:</strong> ${vehicle.Color}</div>` : ''}
                ${vehicle.N_Equipo ? `<div><strong>N° Equipo:</strong> ${vehicle.N_Equipo}</div>` : ''}
                ${budget.Kilometraje ? `<div><strong>Kilometraje:</strong> ${budget.Kilometraje}</div>` : ''}
            </div>
        </div>
        
        <div class="divider-line"></div>
        
        <!-- Items Table -->
        <table class="items-table">
            <thead>
                <tr>
                    <th style="width: 55%;">Descripción</th>
                    <th style="text-align: center; width: 12%;">Cant.</th>
                    <th style="text-align: right; width: 15%;">Precio Unit.</th>
                    <th style="text-align: right; width: 18%;">Total</th>
                </tr>
            </thead>
            <tbody>
                <!-- Mano de obra / Servicios -->
                ${labor.length > 0 ? `
                    <tr class="category-header-row">
                        <td colspan="4">Mano de Obra y Servicios</td>
                    </tr>
                    ${laborRows}
                    <tr class="category-total-row">
                        <td colspan="3" style="text-align: right;">Total Mano de obra:</td>
                        <td style="text-align: right; font-weight: 700;">$ ${totalNetLab.toFixed(2)}</td>
                    </tr>
                ` : ''}
                
                <!-- Repuestos -->
                ${products.length > 0 ? `
                    <tr class="category-header-row">
                        <td colspan="4">Repuestos, Lubricantes y Refacciones</td>
                    </tr>
                    ${productsRows}
                    <tr class="category-total-row">
                        <td colspan="3" style="text-align: right;">Total Repuestos:</td>
                        <td style="text-align: right; font-weight: 700;">$ ${totalNetProd.toFixed(2)}</td>
                    </tr>
                ` : ''}

                <!-- Repuestos Traídos por el Cliente (Solicitud de Repuestos) -->
                ${(budget.Repuestos_Cliente && budget.Repuestos_Cliente.length > 0) ? `
                    <tr class="category-header-row">
                        <td colspan="4">Solicitud de Repuestos</td>
                    </tr>
                    ${budget.Repuestos_Cliente.map(rc => `
                        <tr>
                            <td>${rc.Descripcion}</td>
                            <td style="text-align: center;">${rc.Cantidad}</td>
                            <td style="text-align: right;">-</td>
                            <td style="text-align: right;">-</td>
                        </tr>
                    `).join('')}
                ` : ''}
            </tbody>
        </table>
        
        <!-- Totals & Notes Section -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-top: 15px; gap: 20px; page-break-inside: avoid;">
            <!-- Left: Notes -->
            <div style="flex: 1; font-size: 10px; color: #475569; border: 1px solid #cbd5e1; border-radius: 4px; padding: 10px; min-height: 60px;">
                <div style="font-weight: 700; color: var(--primary-color); margin-bottom: 4px;">Observaciones / Recomendaciones:</div>
                <div>${budget[' Observaciones'] || budget.Observaciones || 'Ninguna.'}</div>
                ${budget.Diagnostico ? `<div style="margin-top: 6px;"><strong>Diagnóstico:</strong> ${budget.Diagnostico}</div>` : ''}
            </div>
            
            <!-- Right: Totals table -->
            <div style="width: 280px;">
                <table class="totals-table">
                    ${mostrarIva ? `
                        <tr>
                            <td class="total-label">Subtotal</td>
                            <td class="total-value">$ ${grossSubtotal.toFixed(2)}</td>
                        </tr>
                        ${displayDiscount > 0 ? `
                        <tr>
                            <td class="total-label">(-) Descuento</td>
                            <td class="total-value" style="color: #b91c1c;">- $ ${displayDiscount.toFixed(2)}</td>
                        </tr>
                        <tr>
                            <td class="total-label">Subtotal Neto</td>
                            <td class="total-value" style="font-weight: 700;">$ ${netSubtotal.toFixed(2)}</td>
                        </tr>
                        ` : ''}
                        <tr>
                            <td class="total-label">(+) IVA (${(taxRate * 100).toFixed(0)}%)</td>
                            <td class="total-value">$ ${ivaFinal.toFixed(2)}</td>
                        </tr>
                    ` : `
                        <tr>
                            <td class="total-label">Subtotal</td>
                            <td class="total-value">$ ${grossSubtotal.toFixed(2)}</td>
                        </tr>
                        ${displayDiscount > 0 ? `
                        <tr>
                            <td class="total-label">(-) Descuento</td>
                            <td class="total-value" style="color: #b91c1c;">- $ ${displayDiscount.toFixed(2)}</td>
                        </tr>
                        <tr>
                            <td class="total-label">Subtotal Neto</td>
                            <td class="total-value" style="font-weight: 700;">$ ${netSubtotal.toFixed(2)}</td>
                        </tr>
                        ` : ''}
                    `}
                    ${percVal > 0 ? `
                        <tr>
                            <td class="total-label">IVA Percibido</td>
                            <td class="total-value">+ $ ${percVal.toFixed(2)}</td>
                        </tr>
                    ` : ''}
                    ${retVal > 0 ? `
                        <tr>
                            <td class="total-label">IVA Retenido</td>
                            <td class="total-value">- $ ${retVal.toFixed(2)}</td>
                        </tr>
                    ` : ''}
                    <tr class="grand-total-row">
                        <td class="total-label">Total a Pagar</td>
                        <td class="total-value">$ ${totalPagarFinal.toFixed(2)}</td>
                    </tr>
                </table>
            </div>
        </div>
        
        <!-- Signatures Block -->
        <div class="signatures-container">
            <div class="signature-box">
                <div class="sig-title">Firma Técnico</div>
                <div class="sig-name">${tech.Nombre_Completo}</div>
            </div>
            <div class="signature-box">
                <div class="sig-title">Firma Asesor</div>
                <div class="sig-name">${advisor.Nombre_Completo}</div>
            </div>
            <div class="signature-box">
                ${safe(budget.ClienteFirmaImg ? `<img src="${budget.ClienteFirmaImg}" alt="Firma digital del cliente" style="max-height: 54px; max-width: 180px; display: block; margin: 0 auto 4px; object-fit: contain;">` : '')}
                <div class="sig-title">Firma Cliente</div>
                <div class="sig-name">${escapeHtml(budget.ClienteFirmaNombre || client.Nombre || '')}</div>
                ${safe(budget.ClienteFirmaImg && budget.ClienteFirmaFecha ? `<div style="font-size: 0.68rem; color: #64748b; margin-top: 2px;">Firma digital · ${new Date(budget.ClienteFirmaFecha).toLocaleDateString('es-SV')}</div>` : '')}
            </div>
        </div>
        
        <!-- Footer -->
        <div class="footer-info">
            ${ws.direccion || ''} ${ws.telefono ? '• Tel: ' + ws.telefono : ''} ${ws.correo ? '• Email: ' + ws.correo : ''}
        </div>
    </div>
    
</body>
</html>
    `;
}
