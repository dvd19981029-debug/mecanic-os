/**
 * Mecanic OS - Presupuestos: Generación de HTML, Visor y Descarga de PDF
 */

import { getDatabase, getWorkshopConfig } from '../../../app.js?v=100';
import { showToast, escapeHtml } from '../../utils.js?v=95';
import { stripProductApplication, numeroALetras, calculateBudgetTotals } from './totals.js?v=1';
import {
    getClasicoMecanicOSHTML,
    getModernoFacturaLlamaHTML,
    getEleganteEjecutivoHTML,
    getCompactoOrdenHTML
} from './print_templates.js?v=5';

export function getBudgetFullHtml(budgetId) {
    const db = getDatabase();
    const ws = getWorkshopConfig(db);
    const budget = db.presupuestos.find(p => p['ID Presupuesto'] === budgetId);
    if (!budget) return null;

    const client = db.clientes.find(c => c.Codigo_Cliente === budget.Codigo_Cliente) || { 
        Nombre: budget.Nombre, 
        'Telefono 1 ': budget['Telefono 1 '] || '', 
        Direccion: budget.Direccion || '',
        Correo: budget.Correo || budget.Email || ''
    };
    
    const vehicle = db.vehiculos.find(v => v.ID_Vehiculo === budget.ID_Vehiculo) || { 
        Placas: budget.Placas || 'N/A', 
        Marca: 'N/A', 
        Modelo: 'N/A', 
        Año: 'N/A' 
    };

    if (!db.detalle_productos) db.detalle_productos = db['21 Detalle Presupuesto Producto'] || [];
    if (!db.detalle_mano_obra) db.detalle_mano_obra = db['11 Detalle Mano de Obra'] || [];

    const products = db.detalle_productos.filter(dp => dp['ID_Presupuesto DPP'] === budgetId).map(dp => {
        const prod = db.productos && db.productos.find(x => x['ID_ Producto'] === dp['ID_Producto DPP']);
        return {
            ...dp,
            Descripcion: stripProductApplication(dp.Descripcion, prod)
        };
    });
    const labor = db.detalle_mano_obra.filter(dm => dm['ID_Presupuesto MO'] === budgetId);

    // Motor central estandarizado de totales e IVA
    const calc = calculateBudgetTotals({
        budget,
        products,
        labor,
        ws,
        client,
        db
    });

    const displayProducts = calc.items.products;
    const displayLabor = calc.items.labor;
    const sumProd = calc.totals.sumProducts;
    const sumLab = calc.totals.sumLabor;
    const subtotal = calc.totals.subtotal;
    const discount = calc.totals.discount;
    const iva = calc.totals.iva;
    const retVal = calc.totals.retVal;
    const percVal = calc.totals.percVal;
    const grandTotal = calc.totals.grandTotal;

    const templateOptions = {
        mostrarIva: calc.config.mostrarIva,
        preciosConIva: calc.config.preciosConIva,
        taxRate: calc.config.taxRate,
        factorIva: calc.config.displayFactor !== 1 ? (1 / calc.config.displayFactor) : 1,
        rawSubtotal: subtotal,
        originalDiscount: discount,
        calc
    };

    const format = ws.formato_presupuesto || 'moderno_facturallama';
    let pdfHTML = '';

    if (format === 'clasico_mecanicos') {
        pdfHTML = getClasicoMecanicOSHTML(ws, budget, client, vehicle, displayProducts, displayLabor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount, templateOptions);
    } else if (format === 'elegante_ejecutivo') {
        pdfHTML = getEleganteEjecutivoHTML(ws, budget, client, vehicle, displayProducts, displayLabor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount, templateOptions);
    } else if (format === 'compacto_orden') {
        pdfHTML = getCompactoOrdenHTML(ws, budget, client, vehicle, displayProducts, displayLabor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount, templateOptions);
    } else {
        pdfHTML = getModernoFacturaLlamaHTML(ws, budget, client, vehicle, displayProducts, displayLabor, subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount, templateOptions);
    }

    return {
        html: pdfHTML,
        budget,
        client,
        vehicle,
        subtotal: calc.totals.netSubtotal,
        iva,
        grandTotal,
        discount,
        calc,
        pdfCtx: {
            ws, budget, client, vehicle,
            products: displayProducts,
            labor: displayLabor,
            subtotal, iva, retVal, percVal, grandTotal, sumProd, sumLab, discount,
            options: templateOptions,
            numeroALetras,
            techName: ((db.tecnicos || []).find(t => t.Tecnico_ID === budget.Tecnico_Asignado) || {}).Nombre_Completo || 'Sin Asignar',
            advisorName: ((db.tecnicos || []).find(t => t.Tecnico_ID === budget.Asesor_Asignado) || {}).Nombre_Completo || 'Sin Asignar'
        }
    };
}

/**
 * "Ver": muestra el presupuesto tal como se ve en su plantilla HTML, dentro de un visor en la misma pagina
 * (sin ventanas emergentes, que fallan en Safari y en el APK). Desde el visor tambien se puede descargar el PDF.
 */
export function exportBudgetPDF(budgetId) {
    const rendered = getBudgetFullHtml(budgetId);
    if (!rendered || !rendered.html) {
        showToast("Error: Presupuesto no encontrado", "danger");
        return;
    }

    const existing = document.getElementById('budget-viewer-overlay');
    if (existing) existing.remove();

    const viewerCss = '<style>.no-print-toolbar{display:none!important;}</style>';
    const srcdoc = rendered.html.includes('</head>') ? rendered.html.replace('</head>', viewerCss + '</head>') : (viewerCss + rendered.html);

    const overlay = document.createElement('div');
    overlay.id = 'budget-viewer-overlay';
    overlay.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100dvh; z-index:10001; background:rgba(0,0,0,0.65); display:flex; flex-direction:column;';
    overlay.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; padding:0.6rem 1rem; background:#1e293b; color:#fff; flex-wrap:wrap;">
            <strong style="font-size:0.95rem;">Presupuesto ${escapeHtml(budgetId)}</strong>
            <div style="display:flex; gap:0.5rem;">
                <button type="button" id="budget-viewer-download" class="btn btn-primary" style="padding:0.4rem 0.9rem; font-size:0.85rem;"><i class="fa-solid fa-download"></i> Descargar PDF</button>
                <button type="button" id="budget-viewer-close" class="btn btn-secondary" style="padding:0.4rem 0.9rem; font-size:0.85rem;"><i class="fa-solid fa-xmark"></i> Cerrar</button>
            </div>
        </div>
        <iframe id="budget-viewer-frame" style="flex:1; width:100%; border:0; background:#fff;"></iframe>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#budget-viewer-frame').srcdoc = srcdoc;

    const close = () => { document.removeEventListener('keydown', onKey); overlay.remove(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    overlay.querySelector('#budget-viewer-close').addEventListener('click', close);
    overlay.querySelector('#budget-viewer-download').addEventListener('click', () => downloadBudgetPdf(budgetId));
}

/**
 * "Descargar": genera el PDF con jsPDF (igual que las cotizaciones de KODE) y lo descarga directo.
 * En el APK lo guarda en Descargas y abre Compartir.
 */
export async function downloadBudgetPdf(budgetId) {
    const rendered = getBudgetFullHtml(budgetId);
    if (!rendered || !rendered.pdfCtx) {
        showToast("Error: Presupuesto no encontrado", "danger");
        return;
    }
    try {
        showToast("Generando PDF...", "info");
        const db = getDatabase();
        const pdfName = buildBudgetPdfName(db, rendered.budget || { 'ID Presupuesto': budgetId }).replace(/\.pdf$/i, '');
        const core = await import('../../pdf/pdfCore.js?v=2');
        const result = await core.downloadBudgetPdfFromCtx(rendered.pdfCtx, pdfName);
        if (result && result.logoFailed) {
            showToast("El PDF se generó sin el logo: no se pudo descargar la imagen del logo desde su ubicación.", "warning");
        }
    } catch (err) {
        console.error("Error generando PDF:", err);
        showToast("No se pudo generar el PDF: " + (err && err.message ? err.message : err), "danger");
    }
}

// Nombre del PDF: [Nº equipo]-[correlativo]-[código del presupuesto].pdf (equipo y correlativo solo si existen)
export function buildBudgetPdfName(db, budget) {
    const clean = (v) => String(v == null ? '' : v).trim().replace(/[^0-9A-Za-z_-]+/g, '_').replace(/^_+|_+$/g, '');
    const vehicle = (db.vehiculos || []).find(v => (budget.ID_Vehiculo && v.ID_Vehiculo === budget.ID_Vehiculo) || (budget.Placas && v.Placas === budget.Placas)) || {};
    const parts = [clean(vehicle.N_Equipo), clean(budget.Correlativo), clean(budget['ID Presupuesto'])].filter(Boolean);
    return parts.join('-') + '.pdf';
}

