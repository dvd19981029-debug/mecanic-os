import {
    getWorkshopConfig
} from '../../../app.js?v=100';
import {
    showToast,
    escapeHtml,
    downloadExcelReport
} from '../../utils.js?v=72';

export function renderReporteriaTab(parent, ctx) {
    const { db } = ctx;
    parent.innerHTML = html`
        <div class="glass-card" style="max-width: 600px; margin: 2rem auto; padding: 2rem; border: 1px solid var(--border-color); border-radius: 12px; background: rgba(255,255,255,0.01);">
            <h3 style="margin-bottom: 1.5rem; color: var(--text-primary); border-bottom: 1px solid var(--border-color); padding-bottom: 0.75rem;">
                <i class="fa-solid fa-chart-line" style="color: var(--primary);"></i> Generación de Reportes de Gastos y Compras
            </h3>
            
            <div class="form-group" style="margin-bottom: 1.5rem;">
                <label style="font-weight: 600; display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Seleccionar Tipo de Reporte</label>
                <select id="rep-gastos-tipo" class="form-control" style="width: 100%; padding: 0.5rem; background: var(--bg-input); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; height: 38px;">
                    <option value="gastos_mensuales">1. Reporte de Gastos Operativos (Egresos)</option>
                    <option value="compras_proveedor">2. Estado de Cuenta de Proveedor (Compras y Abonos)</option>
                    <option value="cuentas_por_pagar">3. Resumen de Cuentas por Pagar</option>
                </select>
            </div>
            
            <!-- Provider Selector (hidden by default) -->
            <div class="form-group" id="rep-prov-selector-group" style="margin-bottom: 1.5rem; display: none;">
                <label style="font-weight: 600; display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Seleccionar Proveedor</label>
                <select id="rep-prov-id" class="form-control" style="width: 100%; padding: 0.5rem; background: var(--bg-input); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; height: 38px;">
                    <option value="">-- Seleccione un Proveedor --</option>
                    ${safe(db.proveedores.map(p => `<option value="${p.ID_Proveedor}">${escapeHtml(p.Nombre)}</option>`).join(''))}
                </select>
            </div>

            <!-- Date Range (shown for 1 and 2) -->
            <div id="rep-date-range-group" style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.5rem;">
                <div class="form-group">
                    <label style="font-weight: 600; display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Fecha Desde</label>
                    <input type="date" id="rep-date-from" style="padding: 0.5rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%; box-sizing: border-box; height: 38px;">
                </div>
                <div class="form-group">
                    <label style="font-weight: 600; display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Fecha Hasta</label>
                    <input type="date" id="rep-date-to" style="padding: 0.5rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; width: 100%; box-sizing: border-box; height: 38px;">
                </div>
            </div>
            
            <div style="display:flex; gap:1rem; margin-top:1.5rem;">
                <button class="btn btn-primary" id="btn-generate-gastos-pdf" style="flex:1; padding: 0.75rem; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 0.5rem;">
                    <i class="fa-solid fa-file-pdf"></i> Generar PDF
                </button>
                <button class="btn btn-secondary" id="btn-generate-gastos-excel" style="flex:1; padding: 0.75rem; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 0.5rem; border-color:#2ecc71; color:#2ecc71;">
                    <i class="fa-solid fa-file-excel"></i> Exportar Excel
                </button>
            </div>
        </div>
    `;

    const repTipo = document.getElementById('rep-gastos-tipo');
    const provGroup = document.getElementById('rep-prov-selector-group');
    const dateGroup = document.getElementById('rep-date-range-group');
    const pdfBtn = document.getElementById('btn-generate-gastos-pdf');
    const excelBtn = document.getElementById('btn-generate-gastos-excel');

    // Initialize date inputs to current month
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const firstDay = new Date(y, m, 1).toISOString().split('T')[0];
    const lastDay = new Date(y, m + 1, 0).toISOString().split('T')[0];
    document.getElementById('rep-date-from').value = firstDay;
    document.getElementById('rep-date-to').value = lastDay;

    repTipo.addEventListener('change', () => {
        const val = repTipo.value;
        if (val === 'gastos_mensuales') {
            provGroup.style.display = 'none';
            dateGroup.style.display = 'grid';
        } else if (val === 'compras_proveedor') {
            provGroup.style.display = 'block';
            dateGroup.style.display = 'grid';
        } else if (val === 'cuentas_por_pagar') {
            provGroup.style.display = 'none';
            dateGroup.style.display = 'none';
        }
    });

    pdfBtn.addEventListener('click', () => {
        const val = repTipo.value;
        const ws = getWorkshopConfig(db);
        const fromDate = document.getElementById('rep-date-from').value;
        const toDate = document.getElementById('rep-date-to').value;

        if (val === 'gastos_mensuales') {
            printGastosPDF(db, ws, fromDate, toDate);
        } else if (val === 'compras_proveedor') {
            const provId = document.getElementById('rep-prov-id').value;
            if (!provId) {
                showToast("Por favor seleccione un proveedor específico para generar su estado de cuenta.", "danger");
                return;
            }
            printProveedorStatementPDF(db, ws, provId, fromDate, toDate);
        } else if (val === 'cuentas_por_pagar') {
            printCxpPDF(db, ws);
        }
    });

    excelBtn.addEventListener('click', () => {
        const val = repTipo.value;
        const fromDate = document.getElementById('rep-date-from').value;
        const toDate = document.getElementById('rep-date-to').value;

        if (val === 'gastos_mensuales') {
            const filtered = db.gastos.filter(g => {
                const gDate = g['Fecha Gasto'] || '';
                return gDate >= fromDate && gDate <= toDate;
            });
            const excelData = filtered.map(g => ({
                "Fecha": g['Fecha Gasto'],
                "Categoría": g['ID Categoría Gasto'] || 'General',
                "Concepto": g.Concepto,
                "Forma de Pago": g['Forma de Pago'] || 'EFECTIVO',
                "Monto Total ($)": parseFloat(g['Monto Total'] || 0)
            }));
            downloadExcelReport(`Reporte_Gastos_${fromDate}_a_${toDate}.xlsx`, excelData);
        } else if (val === 'compras_proveedor') {
            const provId = document.getElementById('rep-prov-id').value;
            if (!provId) {
                showToast("Por favor seleccione un proveedor específico para exportar su estado de cuenta.", "danger");
                return;
            }
            const prov = db.proveedores.find(p => p.ID_Proveedor === provId);
            if (!prov) return;

            const creditPurchases = db.compras.filter(c => 
                c.ID_Proveedor === provId && 
                c.Condicion === 'CREDITO' &&
                c.Estado_Pago !== 'ANULADA'
            );

            const charges = creditPurchases.map(c => ({
                timestamp: c.Fecha_Compra ? new Date(c.Fecha_Compra + 'T00:00:00').getTime() : Date.now(),
                fecha: c.Fecha_Compra || 'N/A',
                ref: c.Num_Factura || 'Factura Crédito',
                tipo: 'Compra a Crédito',
                cargo: parseFloat(c.Monto_Total || 0),
                abono: 0,
                dte: c.mhControlNumber || c.controlNumber || ''
            }));

            const purchaseIds = creditPurchases.map(c => c.ID_Compra);
            const abonosList = (db.abonos_proveedores || []).filter(a => purchaseIds.includes(a.ID_Compra));

            const payments = abonosList.map(a => {
                const comp = creditPurchases.find(c => c.ID_Compra === a.ID_Compra) || { Num_Factura: '' };
                return {
                    timestamp: a.Fecha_Abono ? new Date(a.Fecha_Abono + 'T00:00:00').getTime() : Date.now(),
                    fecha: a.Fecha_Abono || 'N/A',
                    ref: `Abono a Fact. ${comp.Num_Factura || ''}`,
                    tipo: `Abono (${a.Forma_Pago || 'EFECTIVO'})`,
                    cargo: 0,
                    abono: parseFloat(a.Monto_Abono || 0),
                    dte: ''
                };
            });

            const ledger = [...charges, ...payments].sort((a, b) => a.timestamp - b.timestamp);

            let runningBalance = 0;
            const excelData = [];
            ledger.forEach(t => {
                runningBalance = Math.round((runningBalance + t.cargo - t.abono) * 100) / 100;
                if (t.fecha >= fromDate && t.fecha <= toDate) {
                    excelData.push({
                        "Fecha": t.fecha,
                        "Referencia / Factura": t.ref,
                        "Tipo Transacción": t.tipo,
                        "N° DTE / Control": t.dte || "-",
                        "Compras (+) ($)": parseFloat((t.cargo || 0).toFixed(2)),
                        "Abonos (-) ($)": parseFloat((t.abono || 0).toFixed(2)),
                        "Saldo Deuda ($)": parseFloat(runningBalance.toFixed(2))
                    });
                }
            });

            const cleanName = prov.Nombre.replace(/[^a-zA-Z0-9]/g, '_');
            downloadExcelReport(`Estado_Cuenta_Proveedor_${cleanName}_${Date.now()}.xls`, excelData);
        } else if (val === 'cuentas_por_pagar') {
            const debtors = {};
            db.compras.forEach(c => {
                const balance = parseFloat(c.Saldo_Pendiente || 0);
                if (balance > 0) {
                    const provId = c.ID_Proveedor;
                    if (!debtors[provId]) {
                        const prov = db.proveedores.find(p => p.ID_Proveedor === provId) || { Nombre: 'Proveedor Desconocido', NIT_DUI: '' };
                        debtors[provId] = {
                            "Proveedor": prov.Nombre,
                            "NIT / Documento": prov.NIT_DUI || 'N/A',
                            "Compras a Crédito ($)": 0,
                            "Total Abonado ($)": 0,
                            "Saldo Pendiente ($)": 0
                        };
                    }
                    const total = parseFloat(c.Monto_Total || 0);
                    debtors[provId]["Compras a Crédito ($)"] += total;
                    debtors[provId]["Saldo Pendiente ($)"] += balance;
                    debtors[provId]["Total Abonado ($)"] += (total - balance);
                }
            });
            const excelData = Object.values(debtors).map(d => ({
                "Proveedor": d["Proveedor"],
                "NIT / Documento": d["NIT / Documento"],
                "Compras a Crédito ($)": parseFloat(d["Compras a Crédito ($)"].toFixed(2)),
                "Total Abonado ($)": parseFloat(d["Total Abonado ($)"].toFixed(2)),
                "Saldo Pendiente ($)": parseFloat(d["Saldo Pendiente ($)"].toFixed(2))
            }));
            downloadExcelReport(`Reporte_Cuentas_por_Pagar_${Date.now()}.xls`, excelData);
        }
    });
}

export function printGastosPDF(db, ws, fromDate, toDate) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const filtered = db.gastos.filter(g => {
        const gDate = g['Fecha Gasto'] || '';
        return gDate >= fromDate && gDate <= toDate;
    });

    filtered.sort((a, b) => (a['Fecha Gasto'] || '').localeCompare(b['Fecha Gasto'] || ''));

    const totalSpent = filtered.reduce((sum, g) => sum + parseFloat(g['Monto Total'] || 0), 0);
    const count = filtered.length;
    const avg = count > 0 ? totalSpent / count : 0;

    const brandColor = ws.color_presupuesto || '#4361ee';

    let logoHTML = '';
    if (ws.logo) {
        logoHTML = `<img src="${ws.logo}" style="max-height: 85px; max-width: 200px; object-fit: contain; border-radius: 4px;" />`;
    } else {
        logoHTML = `
            <div style="border:1.2px solid #cbd5e1; padding: 6px; border-radius:6px; background:#f8fafc; font-family:'Outfit',sans-serif; text-align:center; font-weight:800; color:${brandColor}; width:100%;">
                <div style="font-size:1.15rem;">${escapeHtml(ws.logoText || 'TALLER')}</div>
                <div style="font-size:0.6rem; color:#64748b; font-weight:600; text-transform:uppercase;">${escapeHtml((ws.logoTagline || '').substring(0,35))}</div>
            </div>
        `;
    }

    const rowsHtml = filtered.map(g => `
        <tr>
            <td style="padding:8px; border-bottom:1px solid #ddd; white-space:nowrap; text-align:center;">${g['Fecha Gasto'] ? new Date(g['Fecha Gasto'] + 'T00:00:00').toLocaleDateString('es-SV') : 'N/A'}</td>
            <td style="padding:8px; border-bottom:1px solid #ddd; font-weight:bold;">${escapeHtml(g['ID Categoría Gasto'] || 'General')}</td>
            <td style="padding:8px; border-bottom:1px solid #ddd;">${escapeHtml(g.Concepto)}</td>
            <td style="padding:8px; border-bottom:1px solid #ddd; text-align:center;">${escapeHtml(g['Forma de Pago'] || 'EFECTIVO')}</td>
            <td style="padding:8px; border-bottom:1px solid #ddd; text-align:right; font-weight:bold;">$ ${parseFloat(g['Monto Total'] || 0).toFixed(2)}</td>
        </tr>
    `).join('');

    printWindow.document.write(`
        <html>
        <head>
            <title>Reporte de Gastos Operativos - ${escapeHtml(ws.name || 'Mecanic-OS')}</title>
            <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet">
            <style>
                body {
                    font-family: 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif;
                    color:#333;
                    padding:30px;
                    font-size:12px;
                    line-height:1.4;
                    background-color:#fff;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                .text-center { text-align: center; }
                .text-right { text-align: right; }
                .kpis { display: flex; gap: 15px; margin-bottom: 25px; }
                .kpi-card { flex: 1; border: 1px solid #ddd; border-radius: 6px; padding: 12px; background: #fafafa; }
                .kpi-label { font-size: 9px; color: #666; text-transform: uppercase; font-weight: bold; }
                .kpi-val { font-size: 16px; font-weight: bold; margin-top: 5px; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
                th { background: ${brandColor} !important; color: white !important; padding: 10px 8px; text-align: left; font-weight: bold; border: 1px solid ${brandColor} !important; }
                .sign-box { margin-top: 60px; display: flex; justify-content: space-between; }
                .sign-line { border-top: 1px solid #000; width: 150px; text-align: center; padding-top: 5px; font-size: 10px; }
                .btn-print { background: ${brandColor}; color:white; border:none; padding:10px 20px; font-weight:bold; border-radius:4px; cursor:pointer; margin-bottom:20px; }
                
                @media print {
                    .btn-print { display:none !important; }
                    body {
                        padding: 1.5cm !important;
                        margin: 0 !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    @page {
                        size: portrait;
                        margin: 0;
                    }
                }
            </style>
        </head>
        <body>
            <button class="btn-print" onclick="window.print()">Imprimir o Guardar PDF</button>
            
            <!-- Styled DTE Header -->
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:25px; font-size:11px; line-height:1.4;">
                <div style="flex:1.3;">
                    <div style="font-size:22px; font-weight:bold; color:${brandColor}; font-family:'Outfit',sans-serif; margin-bottom:10px;">${escapeHtml(ws.nombre_comercial || ws.nombre || 'Mi Taller')}</div>
                    <div><strong>Nombre o Razón Social:</strong> ${escapeHtml(ws.nombre || ws.nombre_comercial || 'Mi Taller')}</div>
                    <div><strong>Actividad Económica:</strong> ${escapeHtml(ws.actividad_economica || ws.giro || 'Servicios Automotrices')}</div>
                    <div><strong>NIT:</strong> ${escapeHtml(ws.num_documento || ws.nit || '')} &nbsp;&nbsp; <strong>NRC:</strong> ${escapeHtml(ws.nrc || '')}</div>
                    <div><strong>Correo Electrónico:</strong> ${escapeHtml(ws.correo || 'N/A')}</div>
                    <div><strong>Teléfono:</strong> ${escapeHtml(ws.telefono || 'N/A')}</div>
                </div>
                <div style="width:250px; padding-left:15px; margin-left:15px; border-left:1px solid #ddd;">
                    <div><strong>Dirección:</strong> ${escapeHtml(ws.direccion || '')}</div>
                    <div>MUNICIPIO DE ${escapeHtml((ws.municipio || '').toUpperCase())}</div>
                    <div>DEPARTAMENTO DE ${escapeHtml((ws.departamento || '').toUpperCase())}</div>
                    <div style="margin-top: 5px;"><strong>Casa Matriz/Sucursal:</strong> M001</div>
                    <div><strong>Punto de Venta:</strong> P001</div>
                </div>
                <div style="width:180px; text-align:right; margin-left:15px; border-right:3px solid #ddd; padding-right:15px;">
                    ${safe(logoHTML)}
                </div>
            </div>

            <!-- Title Banner -->
            <div style="background:${brandColor} !important; color:#fff !important; text-align:center; padding:6px; font-weight:bold; font-size:12px; letter-spacing:1px; margin-bottom:15px; border-radius:3px; text-transform:uppercase; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;">
                REPORTE DE GASTOS OPERATIVOS (EGRESOS)
            </div>

            <div style="border: 1px solid ${brandColor} !important; border-radius: 6px; padding: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; font-size: 11px; line-height: 1.6;">
                <div>
                    <strong>Tipo de Consulta:</strong> Gastos Detallados por Período<br>
                    <strong>Rango de Fechas:</strong> ${new Date(fromDate + 'T00:00:00').toLocaleDateString('es-SV')} al ${new Date(toDate + 'T00:00:00').toLocaleDateString('es-SV')}
                </div>
                <div style="text-align:right;">
                    <strong>Generado el:</strong> ${new Date().toLocaleDateString('es-SV')} ${new Date().toLocaleTimeString('es-SV')}<br>
                    <strong>Estado de Consulta:</strong> PROCESADO
                </div>
            </div>

            <div class="kpis">
                <div class="kpi-card">
                    <div class="kpi-label">Total Egresado</div>
                    <div class="kpi-val" style="color:#ef4444;">$ ${totalSpent.toFixed(2)}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Número de Transacciones</div>
                    <div class="kpi-val">${count}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Gasto Promedio</div>
                    <div class="kpi-val">$ ${avg.toFixed(2)}</div>
                </div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th style="width:12%; text-align:center;">Fecha</th>
                        <th style="width:20%;">Categoría</th>
                        <th>Concepto / Detalle</th>
                        <th style="width:15%; text-align:center;">Pago</th>
                        <th style="width:15%; text-align:right;">Monto Total</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml || '<tr><td colspan="5" style="text-align:center; padding:15px; color:#999;">Sin registros en este período</td></tr>'}
                </tbody>
                <tfoot>
                    <tr style="background:#f9f9f9; font-weight:bold;">
                        <td colspan="4" style="padding:10px; border-top:2px solid #333; text-align:right;">TOTAL ACUMULADO:</td>
                        <td style="padding:10px; border-top:2px solid #333; text-align:right; color:#ef4444; font-size:14px;">$ ${totalSpent.toFixed(2)}</td>
                    </tr>
                </tfoot>
            </table>

            <div class="sign-box">
                <div class="sign-line">Generado por Administración</div>
                <div class="sign-line">Firma Autorizada</div>
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
}

export function printProveedorStatementPDF(db, ws, provId, fromDate, toDate) {
    if (provId === 'ALL' || !provId) {
        showToast("Por favor seleccione un proveedor específico para generar su estado de cuenta.", "danger");
        return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const prov = db.proveedores.find(p => p.ID_Proveedor === provId);
    if (!prov) return;

    // 1. Gather all credit purchases for this supplier (excluding annulled)
    const creditPurchases = db.compras.filter(c => 
        c.ID_Proveedor === provId && 
        c.Condicion === 'CREDITO' &&
        c.Estado_Pago !== 'ANULADA'
    );

    // Map purchases to charges
    const charges = creditPurchases.map(c => ({
        timestamp: c.Fecha_Compra ? new Date(c.Fecha_Compra + 'T00:00:00').getTime() : Date.now(),
        fecha: c.Fecha_Compra || 'N/A',
        ref: c.Num_Factura || 'Factura Crédito',
        tipo: 'Compra a Crédito',
        cargo: parseFloat(c.Monto_Total || 0),
        abono: 0,
        dte: c.mhControlNumber || c.controlNumber || ''
    }));

    // 2. Gather all abonos for these purchases
    const purchaseIds = creditPurchases.map(c => c.ID_Compra);
    const abonosList = (db.abonos_proveedores || []).filter(a => purchaseIds.includes(a.ID_Compra));

    // Map abonos to payments
    const payments = abonosList.map(a => {
        const comp = creditPurchases.find(c => c.ID_Compra === a.ID_Compra) || { Num_Factura: '' };
        return {
            timestamp: a.Fecha_Abono ? new Date(a.Fecha_Abono + 'T00:00:00').getTime() : Date.now(),
            fecha: a.Fecha_Abono || 'N/A',
            ref: `Abono a Fact. ${comp.Num_Factura || ''}`,
            tipo: `Abono (${a.Forma_Pago || 'EFECTIVO'})`,
            cargo: 0,
            abono: parseFloat(a.Monto_Abono || 0),
            dte: ''
        };
    });

    // 3. Merge and sort
    const ledger = [...charges, ...payments].sort((a, b) => a.timestamp - b.timestamp);

    // 4. Calculate running balance and filter by date range
    let runningBalance = 0;
    const processedLedger = [];

    ledger.forEach(t => {
        runningBalance += t.cargo - t.abono;
        if (Math.abs(runningBalance) < 0.009) {
            runningBalance = 0;
        }
        // Only include in print list if within range
        if (t.fecha >= fromDate && t.fecha <= toDate) {
            processedLedger.push({
                ...t,
                balance: runningBalance
            });
        }
    });

    const brandColor = ws.color_presupuesto || '#4361ee';

    let logoHTML = '';
    if (ws.logo) {
        logoHTML = `<img src="${ws.logo}" style="max-height: 85px; max-width: 200px; object-fit: contain; border-radius: 4px;" />`;
    } else {
        logoHTML = `
            <div style="border:1.2px solid #cbd5e1; padding: 6px; border-radius:6px; background:#f8fafc; font-family:'Outfit',sans-serif; text-align:center; font-weight:800; color:${brandColor}; width:100%;">
                <div style="font-size:1.15rem;">${escapeHtml(ws.logoText || 'TALLER')}</div>
                <div style="font-size:0.6rem; color:#64748b; font-weight:600; text-transform:uppercase;">${escapeHtml((ws.logoTagline || '').substring(0,35))}</div>
            </div>
        `;
    }

    const rowsHtml = processedLedger.map(t => {
        const formattedDate = t.fecha ? new Date(t.fecha + 'T00:00:00').toLocaleDateString('es-SV') : 'N/A';
        const displayCargo = Math.abs(t.cargo) < 0.009 ? 0 : t.cargo;
        const displayAbono = Math.abs(t.abono) < 0.009 ? 0 : t.abono;
        const displayBalance = Math.abs(t.balance) < 0.009 ? 0 : t.balance;

        return `
            <tr>
                <td style="padding:6px 8px; border:1px solid #ddd; text-align:center; white-space:nowrap; font-size:11px;">${formattedDate}</td>
                <td style="padding:6px 8px; border:1px solid #ddd; text-align:center; font-size:11px;">${escapeHtml(t.tipo)}</td>
                <td style="padding:6px 8px; border:1px solid #ddd; font-family:monospace; text-align:center; font-weight:bold; font-size:11px;">${escapeHtml(t.dte || t.ref || '-')}</td>
                <td style="padding:6px 8px; border:1px solid #ddd; text-align:center; color:${displayCargo > 0 ? '#ef4444' : '#333'}; white-space:nowrap; font-size:11px;">$ ${displayCargo.toFixed(2)}</td>
                <td style="padding:6px 8px; border:1px solid #ddd; text-align:center; color:${displayAbono > 0 ? '#10b981' : '#333'}; white-space:nowrap; font-size:11px;">$ ${displayAbono.toFixed(2)}</td>
                <td style="padding:6px 8px; border:1px solid #ddd; text-align:center; font-weight:bold; white-space:nowrap; font-size:11px;">$ ${displayBalance.toFixed(2)}</td>
            </tr>
        `;
    }).join('');

    let finalBalanceDisplay = runningBalance;
    if (Math.abs(finalBalanceDisplay) < 0.009) {
        finalBalanceDisplay = 0;
    }

    printWindow.document.write(`
        <html>
        <head>
            <title>Estado de Cuenta - ${escapeHtml(prov.Nombre)}</title>
            <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet">
            <style>
                body {
                    font-family: 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif;
                    color:#333;
                    padding:30px;
                    font-size:12px;
                    line-height:1.4;
                    background-color:#fff;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                .text-center { text-align: center; }
                .text-right { text-align: right; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
                th { background: ${brandColor} !important; color: white !important; padding: 8px; text-align: center; font-weight: bold; border: 1px solid ${brandColor} !important; font-size: 11px; }
                .sign-box { margin-top: 60px; display: flex; justify-content: space-between; }
                .sign-line { border-top: 1px solid #000; width: 150px; text-align: center; padding-top: 5px; font-size: 10px; }
                .btn-print { background: ${brandColor}; color:white; border:none; padding:10px 20px; font-weight:bold; border-radius:4px; cursor:pointer; margin-bottom:20px; }
                
                @media print {
                    .btn-print { display:none !important; }
                    body {
                        padding: 1.5cm !important;
                        margin: 0 !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    @page {
                        size: portrait;
                        margin: 0;
                    }
                }
            </style>
        </head>
        <body>
            <button class="btn-print" onclick="window.print()">Imprimir o Guardar PDF</button>
            
            <!-- Styled DTE Header -->
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:25px; font-size:11px; line-height:1.4;">
                <div style="flex:1.3;">
                    <div style="font-size:22px; font-weight:bold; color:${brandColor}; font-family:'Outfit',sans-serif; margin-bottom:10px;">${escapeHtml(ws.nombre_comercial || ws.nombre || 'Mi Taller')}</div>
                    <div><strong>Nombre o Razón Social:</strong> ${escapeHtml(ws.nombre || ws.nombre_comercial || 'Mi Taller')}</div>
                    <div><strong>Actividad Económica:</strong> ${escapeHtml(ws.actividad_economica || ws.giro || 'Servicios Automotrices')}</div>
                    <div><strong>NIT:</strong> ${escapeHtml(ws.num_documento || ws.nit || '')} &nbsp;&nbsp; <strong>NRC:</strong> ${escapeHtml(ws.nrc || '')}</div>
                    <div><strong>Correo Electrónico:</strong> ${escapeHtml(ws.correo || 'N/A')}</div>
                    <div><strong>Teléfono:</strong> ${escapeHtml(ws.telefono || 'N/A')}</div>
                </div>
                <div style="width:250px; padding-left:15px; margin-left:15px; border-left:1px solid #ddd;">
                    <div><strong>Dirección:</strong> ${escapeHtml(ws.direccion || '')}</div>
                    <div>MUNICIPIO DE ${escapeHtml((ws.municipio || '').toUpperCase())}</div>
                    <div>DEPARTAMENTO DE ${escapeHtml((ws.departamento || '').toUpperCase())}</div>
                    <div style="margin-top: 5px;"><strong>Casa Matriz/Sucursal:</strong> M001</div>
                    <div><strong>Punto de Venta:</strong> P001</div>
                </div>
                <div style="width:180px; text-align:right; margin-left:15px; border-right:3px solid #ddd; padding-right:15px;">
                    ${safe(logoHTML)}
                </div>
            </div>

            <!-- Title Banner -->
            <div style="background:${brandColor} !important; color:#fff !important; text-align:center; padding:6px; font-weight:bold; font-size:12px; letter-spacing:1px; margin-bottom:15px; border-radius:3px; text-transform:uppercase; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;">
                ESTADO DE CUENTA DE PROVEEDOR (CUENTAS POR PAGAR)
            </div>

            <div style="border: 1px solid ${brandColor} !important; border-radius: 6px; padding: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; font-size: 11px; line-height: 1.6;">
                <div>
                    <strong>Proveedor:</strong> ${escapeHtml(prov.Nombre)}<br>
                    <strong>NIT / DUI:</strong> ${escapeHtml(prov.NIT_DUI || 'N/A')}
                </div>
                <div style="text-align:right;">
                    <strong>Período de Reporte:</strong> ${new Date(fromDate + 'T00:00:00').toLocaleDateString('es-SV')} al ${new Date(toDate + 'T00:00:00').toLocaleDateString('es-SV')}<br>
                    <strong>Saldo Final al corte:</strong> $ ${finalBalanceDisplay.toFixed(2)}
                </div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th style="width:12%; text-align:center; padding:8px;">Fecha</th>
                        <th style="padding:8px; text-align:center;">Concepto / Detalle</th>
                        <th style="width:20%; text-align:center; padding:8px;">N° DTE / Control</th>
                        <th style="width:15%; text-align:center; padding:8px;">Compras (+)</th>
                        <th style="width:15%; text-align:center; padding:8px;">Abonos (-)</th>
                        <th style="width:15%; text-align:center; padding:8px;">Saldo Deuda</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml || '<tr><td colspan="6" style="text-align:center; padding:15px; color:#999;">Sin registros en este período</td></tr>'}
                </tbody>
                <tfoot>
                    <tr style="background:#f9f9f9; font-weight:bold;">
                        <td colspan="5" style="padding:10px; border-top:2px solid #333; text-align:center; font-size:11px;">SALDO PENDIENTE ACTUAL:</td>
                        <td style="padding:10px; border-top:2px solid #333; text-align:center; color:#ef4444; font-size:12px; white-space:nowrap;">$ ${finalBalanceDisplay.toFixed(2)}</td>
                    </tr>
                </tfoot>
            </table>

            <div class="sign-box">
                <div class="sign-line">Revisado por Finanzas</div>
                <div class="sign-line">V°B° Proveedor</div>
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
}

export function printCxpPDF(db, ws) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const debtors = {};
    db.compras.forEach(c => {
        const balance = parseFloat(c.Saldo_Pendiente || 0);
        if (balance > 0) {
            const provId = c.ID_Proveedor;
            if (!debtors[provId]) {
                const prov = db.proveedores.find(p => p.ID_Proveedor === provId) || { Nombre: 'Proveedor Desconocido', NIT_DUI: '' };
                debtors[provId] = {
                    nombre: prov.Nombre,
                    nit: prov.NIT_DUI || 'N/A',
                    totalCredito: 0,
                    saldoPendiente: 0
                };
            }
            const total = parseFloat(c.Monto_Total || 0);
            debtors[provId].totalCredito += total;
            debtors[provId].saldoPendiente += balance;
        }
    });

    const list = Object.values(debtors);
    list.sort((a, b) => b.saldoPendiente - a.saldoPendiente); // highest debt first

    const totalOwed = list.reduce((sum, d) => sum + d.saldoPendiente, 0);
    const count = list.length;
    const avg = count > 0 ? totalOwed / count : 0;

    const brandColor = ws.color_presupuesto || '#4361ee';

    let logoHTML = '';
    if (ws.logo) {
        logoHTML = `<img src="${ws.logo}" style="max-height: 85px; max-width: 200px; object-fit: contain; border-radius: 4px;" />`;
    } else {
        logoHTML = `
            <div style="border:1.2px solid #cbd5e1; padding: 6px; border-radius:6px; background:#f8fafc; font-family:'Outfit',sans-serif; text-align:center; font-weight:800; color:${brandColor}; width:100%;">
                <div style="font-size:1.15rem;">${escapeHtml(ws.logoText || 'TALLER')}</div>
                <div style="font-size:0.6rem; color:#64748b; font-weight:600; text-transform:uppercase;">${escapeHtml((ws.logoTagline || '').substring(0,35))}</div>
            </div>
        `;
    }

    const rowsHtml = list.map(d => `
        <tr>
            <td style="padding:8px; border-bottom:1px solid #ddd; font-weight:bold;">${escapeHtml(d.nombre)}</td>
            <td style="padding:8px; border-bottom:1px solid #ddd; text-align:center; font-family:monospace;">${escapeHtml(d.nit)}</td>
            <td style="padding:8px; border-bottom:1px solid #ddd; text-align:right;">$ ${d.totalCredito.toFixed(2)}</td>
            <td style="padding:8px; border-bottom:1px solid #ddd; text-align:right;">$ ${(d.totalCredito - d.saldoPendiente).toFixed(2)}</td>
            <td style="padding:8px; border-bottom:1px solid #ddd; text-align:right; font-weight:bold; color:#ef4444;">$ ${d.saldoPendiente.toFixed(2)}</td>
        </tr>
    `).join('');

    printWindow.document.write(`
        <html>
        <head>
            <title>Reporte de Cuentas por Pagar - ${escapeHtml(ws.name || 'Mecanic-OS')}</title>
            <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet">
            <style>
                body {
                    font-family: 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif;
                    color:#333;
                    padding:30px;
                    font-size:12px;
                    line-height:1.4;
                    background-color:#fff;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                .text-center { text-align: center; }
                .text-right { text-align: right; }
                .kpis { display: flex; gap: 15px; margin-bottom: 25px; }
                .kpi-card { flex: 1; border: 1px solid #ddd; border-radius: 6px; padding: 12px; background: #fafafa; }
                .kpi-label { font-size: 9px; color: #666; text-transform: uppercase; font-weight: bold; }
                .kpi-val { font-size: 16px; font-weight: bold; margin-top: 5px; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
                th { background: ${brandColor} !important; color: white !important; padding: 10px 8px; text-align: left; font-weight: bold; border: 1px solid ${brandColor} !important; }
                .sign-box { margin-top: 60px; display: flex; justify-content: space-between; }
                .sign-line { border-top: 1px solid #000; width: 150px; text-align: center; padding-top: 5px; font-size: 10px; }
                .btn-print { background: ${brandColor}; color:white; border:none; padding:10px 20px; font-weight:bold; border-radius:4px; cursor:pointer; margin-bottom:20px; }
                
                @media print {
                    .btn-print { display:none !important; }
                    body {
                        padding: 1.5cm !important;
                        margin: 0 !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    @page {
                        size: portrait;
                        margin: 0;
                    }
                }
            </style>
        </head>
        <body>
            <button class="btn-print" onclick="window.print()">Imprimir o Guardar PDF</button>
            
            <!-- Styled DTE Header -->
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:25px; font-size:11px; line-height:1.4;">
                <div style="flex:1.3;">
                    <div style="font-size:22px; font-weight:bold; color:${brandColor}; font-family:'Outfit',sans-serif; margin-bottom:10px;">${escapeHtml(ws.nombre_comercial || ws.nombre || 'Mi Taller')}</div>
                    <div><strong>Nombre o Razón Social:</strong> ${escapeHtml(ws.nombre || ws.nombre_comercial || 'Mi Taller')}</div>
                    <div><strong>Actividad Económica:</strong> ${escapeHtml(ws.actividad_economica || ws.giro || 'Servicios Automotrices')}</div>
                    <div><strong>NIT:</strong> ${escapeHtml(ws.num_documento || ws.nit || '')} &nbsp;&nbsp; <strong>NRC:</strong> ${escapeHtml(ws.nrc || '')}</div>
                    <div><strong>Correo Electrónico:</strong> ${escapeHtml(ws.correo || 'N/A')}</div>
                    <div><strong>Teléfono:</strong> ${escapeHtml(ws.telefono || 'N/A')}</div>
                </div>
                <div style="width:250px; padding-left:15px; margin-left:15px; border-left:1px solid #ddd;">
                    <div><strong>Dirección:</strong> ${escapeHtml(ws.direccion || '')}</div>
                    <div>MUNICIPIO DE ${escapeHtml((ws.municipio || '').toUpperCase())}</div>
                    <div>DEPARTAMENTO DE ${escapeHtml((ws.departamento || '').toUpperCase())}</div>
                    <div style="margin-top: 5px;"><strong>Casa Matriz/Sucursal:</strong> M001</div>
                    <div><strong>Punto de Venta:</strong> P001</div>
                </div>
                <div style="width:180px; text-align:right; margin-left:15px; border-right:3px solid #ddd; padding-right:15px;">
                    ${safe(logoHTML)}
                </div>
            </div>

            <!-- Title Banner -->
            <div style="background:${brandColor} !important; color:#fff !important; text-align:center; padding:6px; font-weight:bold; font-size:12px; letter-spacing:1px; margin-bottom:15px; border-radius:3px; text-transform:uppercase; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;">
                RESUMEN DE CUENTAS POR PAGAR
            </div>

            <div style="border: 1px solid ${brandColor} !important; border-radius: 6px; padding: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; font-size: 11px; line-height: 1.6;">
                <div>
                    <strong>Tipo de Consulta:</strong> Consolidated Outstanding Debts<br>
                    <strong>Estado de Cuentas:</strong> CON SALDO PENDIENTE
                </div>
                <div style="text-align:right;">
                    <strong>Generado el:</strong> ${new Date().toLocaleDateString('es-SV')} ${new Date().toLocaleTimeString('es-SV')}<br>
                    <strong>Estado de Consulta:</strong> PROCESADO
                </div>
            </div>

            <div class="kpis">
                <div class="kpi-card">
                    <div class="kpi-label">Deuda Total Pendiente</div>
                    <div class="kpi-val" style="color:#ef4444;">$ ${totalOwed.toFixed(2)}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Proveedores Acreedores</div>
                    <div class="kpi-val">${count}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Deuda Promedio por Acreedor</div>
                    <div class="kpi-val">$ ${avg.toFixed(2)}</div>
                </div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th>Proveedor</th>
                        <th style="width:20%; text-align:center;">NIT / Documento</th>
                        <th style="width:18%; text-align:right;">Compras a Crédito</th>
                        <th style="width:18%; text-align:right;">Total Abonado</th>
                        <th style="width:18%; text-align:right;">Saldo Pendiente</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml || '<tr><td colspan="5" style="text-align:center; padding:15px; color:#999;">Al día. Sin deudas a proveedores</td></tr>'}
                </tbody>
                <tfoot>
                    <tr style="background:#f9f9f9; font-weight:bold;">
                        <td colspan="4" style="padding:10px; border-top:2px solid #333; text-align:right;">DEUDA TOTAL ACUMULADA:</td>
                        <td style="padding:10px; border-top:2px solid #333; text-align:right; color:#ef4444; font-size:13px;">$ ${totalOwed.toFixed(2)}</td>
                    </tr>
                </tfoot>
            </table>

            <div class="sign-box">
                <div class="sign-line">Generado por Finanzas</div>
                <div class="sign-line">V°B° Gerencia General</div>
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
}
