/**
 * Mecanic OS - Configuración: Pestaña Repuestos / Productos
 */

import {
    saveDatabase,
    getWorkshopConfig,
    getActiveUser
} from '../../../app.js?v=100';

import { showToast, html, safe, escapeHtml, getNombreProducto } from '../../utils.js?v=72';

let productSortColumn = 'descripcion';
let productSortDirection = 'asc';

function renderSortIcon(column) {
    const isCurrent = productSortColumn === column;
    const iconClass = isCurrent ? (productSortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort';
    const color = isCurrent ? 'var(--cyan)' : 'rgba(255,255,255,0.3)';
    return `<i class="fa-solid ${iconClass} sort-icon" data-column="${column}" style="margin-left: 5px; font-size: 0.85rem; cursor: pointer; color: ${color}; transition: color 0.2s;"></i>`;
}

export function getProductosHtml(ctx) {
    const { isAdmin } = ctx;
    return `
        <div class="glass-card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem; flex-wrap:wrap; gap:1rem;">
                <div>
                    <h3>Catálogo de Repuestos y Productos</h3>
                    <p style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem;">
                        Administra el catálogo maestro de repuestos para presupuestos y POS. <span id="productos-counter-label" style="color:var(--cyan); font-weight:600; margin-left:0.5rem;"></span>
                    </p>
                </div>
                <div style="display:flex; gap:0.75rem; align-items:center; flex-wrap:wrap;">
                    <input type="text" id="search-productos-input" placeholder="Buscar por descripción o código..." style="padding:0.6rem 1rem; width:280px; border-radius:6px; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary);">
                    ${isAdmin ? `
                    <button class="btn btn-secondary" id="btn-template-productos" title="Descargar Plantilla Excel de Carga" style="padding: 0.6rem 0.8rem; background:transparent; border:1px solid var(--border-color); color:var(--text-primary);"><i class="fa-solid fa-file-excel" style="color:var(--success);"></i> Plantilla</button>
                    <button class="btn btn-secondary" id="btn-import-productos" title="Importar desde Excel" style="padding: 0.6rem 0.8rem; background:transparent; border:1px solid var(--border-color); color:var(--text-primary);"><i class="fa-solid fa-file-import" style="color:var(--cyan);"></i> Importar Excel</button>
                    <input type="file" id="import-productos-file" accept=".xlsx, .xls" style="display:none;">
                    ` : ''}
                    <button class="btn btn-primary" id="btn-add-producto"><i class="fa-solid fa-plus"></i> Nuevo Producto</button>
                </div>
            </div>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th style="text-align:center; width:45px;">N°</th>
                            <th style="cursor:pointer;" class="sort-header" data-column="codigo">Código ${renderSortIcon('codigo')}</th>
                            <th style="cursor:pointer;" class="sort-header" data-column="descripcion">Descripción ${renderSortIcon('descripcion')}</th>
                            <th style="cursor:pointer;" class="sort-header" data-column="presentacion">Presentación ${renderSortIcon('presentacion')}</th>
                            <th style="text-align:right; cursor:pointer;" class="sort-header" data-column="compra">P. Compra ${renderSortIcon('compra')}</th>
                            <th style="text-align:right; cursor:pointer;" class="sort-header" data-column="venta">Precio Neto ${renderSortIcon('venta')}</th>
                            <th style="text-align:right; cursor:pointer;" class="sort-header" data-column="iva">Precio c/IVA ${renderSortIcon('iva')}</th>
                            <th style="text-align:center; cursor:pointer;" class="sort-header" data-column="ganancia">% Ganancia ${renderSortIcon('ganancia')}</th>
                            <th style="text-align:center; cursor:pointer;" class="sort-header" data-column="stock">Stock Mín. ${renderSortIcon('stock')}</th>
                            <th style="text-align:center;">Tipo</th>
                            <th style="text-align:center;">Acciones</th>
                        </tr>
                    </thead>
                    <tbody id="productos-table-body">
                        <!-- Populated dynamically -->
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

export function bindProductosTab(container, ctx) {
    const { db, activeUser, isAdmin, preciosConIva, refresh } = ctx;
    container.innerHTML = getProductosHtml(ctx);
    const tableBody = document.getElementById('productos-table-body');
    const searchInput = document.getElementById('search-productos-input');

    function populateProductos(filterText = '') {
        tableBody.innerHTML = '';
        let filtered = db.productos.filter(p => 
            (p.Descripcion || '').toLowerCase().includes(filterText.toLowerCase()) ||
            (p['ID_ Producto'] || '').toLowerCase().includes(filterText.toLowerCase()) ||
            (p['Barra'] || '').toLowerCase().includes(filterText.toLowerCase()) ||
            (p['Aplicación'] || '').toLowerCase().includes(filterText.toLowerCase()) ||
            (p['Notas Producto'] || '').toLowerCase().includes(filterText.toLowerCase())
        );

        // Apply sorting
        filtered.sort((a, b) => {
            let valA, valB;
            if (productSortColumn === 'codigo') {
                valA = String(a['ID_ Producto'] || '').toLowerCase();
                valB = String(b['ID_ Producto'] || '').toLowerCase();
            } else if (productSortColumn === 'descripcion') {
                valA = String(a.Descripcion || '').toLowerCase();
                valB = String(b.Descripcion || '').toLowerCase();
            } else if (productSortColumn === 'presentacion') {
                valA = String(a.Presentacion || '').toLowerCase();
                valB = String(b.Presentacion || '').toLowerCase();
            } else if (productSortColumn === 'compra') {
                valA = parseFloat(a['Precio Compra'] || 0);
                valB = parseFloat(b['Precio Compra'] || 0);
            } else if (productSortColumn === 'venta') {
                valA = parseFloat(a['Precio Venta'] || 0);
                valB = parseFloat(b['Precio Venta'] || 0);
            } else if (productSortColumn === 'iva') {
                valA = parseFloat(a['Precio Venta Unit Iva Inc'] || (parseFloat(a['Precio Venta'] || 0) * 1.13));
                valB = parseFloat(b['Precio Venta Unit Iva Inc'] || (parseFloat(b['Precio Venta'] || 0) * 1.13));
            } else if (productSortColumn === 'ganancia') {
                const cA = parseFloat(a['Precio Compra'] || 0);
                const vA = parseFloat(a['Precio Venta'] || 0);
                const cB = parseFloat(b['Precio Compra'] || 0);
                const vB = parseFloat(b['Precio Venta'] || 0);
                valA = cA > 0 ? (vA - cA) / cA : -1;
                valB = cB > 0 ? (vB - cB) / cB : -1;
            } else if (productSortColumn === 'stock') {
                valA = parseInt(a.Minimos || 0);
                valB = parseInt(b.Minimos || 0);
            } else {
                valA = String(a.Descripcion || '').toLowerCase();
                valB = String(b.Descripcion || '').toLowerCase();
            }

            if (valA < valB) return productSortDirection === 'asc' ? -1 : 1;
            if (valA > valB) return productSortDirection === 'asc' ? 1 : -1;
            return 0;
        });

        const counterLabel = document.getElementById('productos-counter-label');
        if (counterLabel) {
            const totalReg = db.productos.length;
            if (filterText.trim() === '') {
                counterLabel.textContent = `(${totalReg} registrados)`;
            } else {
                counterLabel.textContent = `(Encontrados: ${filtered.length} de ${totalReg} registrados)`;
            }
        }

        if (filtered.length === 0) {
            tableBody.innerHTML = html`<tr><td colspan="11" style="text-align:center; color:var(--text-muted); padding:1.5rem;">No se encontraron productos o repuestos</td></tr>`;
            return;
        }

        const maxDisplay = filterText.trim() ? 250 : 100;
        const toShow = filtered.slice(0, maxDisplay);

        toShow.forEach((p, idx) => {
            const pCompra = parseFloat(p['Precio Compra'] || 0);
            const pVenta = parseFloat(p['Precio Venta'] || 0);
            let pctText = 'N/A';
            let pctColor = 'var(--text-muted)';
            
            if (pCompra > 0) {
                const diff = pVenta - pCompra;
                const pct = (diff / pCompra) * 100;
                pctText = pct.toFixed(0) + '%';
                if (pct < 15) pctColor = 'var(--danger)';
                else if (pct < 30) pctColor = 'var(--warning)';
                else pctColor = 'var(--success)';
            }

            const tr = document.createElement('tr');
            tr.innerHTML = html`
                <td style="text-align:center; color:var(--text-secondary); font-size:0.85rem;">${idx + 1}</td>
                <td><small style="color:var(--text-muted); font-family:monospace;">${escapeHtml(p['ID_ Producto'])}</small></td>
                <td>
                    <strong>${escapeHtml(p.Descripcion)}</strong>
                    ${safe(p['Aplicación'] ? `<div style="font-size:0.75rem; color:var(--cyan); margin-top:2px;"><i class="fa-solid fa-car-side"></i> ${escapeHtml(p['Aplicación'])}</div>` : '')}
                    ${safe(p['Barra'] ? `<div style="font-size:0.72rem; color:var(--text-muted); font-family:monospace;"><i class="fa-solid fa-barcode"></i> ${escapeHtml(p['Barra'])}</div>` : '')}
                    ${safe(p['Notas Producto'] ? `<div style="font-size:0.7rem; color:var(--text-muted); font-style:italic;">${escapeHtml(p['Notas Producto'])}</div>` : '')}
                </td>
                <td>${escapeHtml(p.Presentacion || 'Unidad')}</td>
                <td style="text-align:right; color:var(--text-muted);">$ ${pCompra.toFixed(2)}</td>
                <td style="text-align:right;">$ ${pVenta.toFixed(2)}</td>
                <td style="text-align:right; color:var(--cyan);">$ ${parseFloat(p['Precio Venta Unit Iva Inc'] || (pVenta * 1.13) || 0).toFixed(2)}</td>
                <td style="text-align:center; font-weight:bold; color:${pctColor};">${pctText}</td>
                <td style="text-align:center;">${p.Minimos || 1}</td>
                <td style="text-align:center;">
                    ${safe(p.Consumible
                        ? `<span style="display:inline-flex; align-items:center; gap:0.3rem; padding:0.2rem 0.55rem; background:rgba(245,158,11,0.15); color:#f59e0b; border:1px solid rgba(245,158,11,0.35); border-radius:99px; font-size:0.72rem; font-weight:700;">🧴 Consumible</span>`
                        : `<span style="display:inline-flex; align-items:center; gap:0.3rem; padding:0.2rem 0.55rem; background:rgba(16,185,129,0.12); color:#10b981; border:1px solid rgba(16,185,129,0.3); border-radius:99px; font-size:0.72rem; font-weight:700;">🔩 Repuesto</span>`
                    )}
                </td>
                <td style="text-align:center;">
                    <div style="display:flex; gap:0.35rem; justify-content:center;">
                        <button class="btn btn-secondary btn-edit-producto" data-id="${p['ID_ Producto']}" style="padding:0.25rem 0.5rem; font-size:0.75rem;"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-secondary btn-delete-producto" data-id="${p['ID_ Producto']}" style="padding:0.25rem 0.5rem; font-size:0.75rem; color:var(--danger);"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            `;
            tableBody.appendChild(tr);
        });

        if (filtered.length > maxDisplay) {
            const infoTr = document.createElement('tr');
            infoTr.innerHTML = `<td colspan="11" style="text-align:center; color:var(--text-secondary); padding:0.85rem; font-size:0.8rem; background:rgba(255,255,255,0.02);">Mostrando los primeros ${maxDisplay} de ${filtered.length} productos. Usa el buscador para filtrar más resultados.</td>`;
            tableBody.appendChild(infoTr);
        }

        // Bind edits
        tableBody.querySelectorAll('.btn-edit-producto').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const p = db.productos.find(x => x['ID_ Producto'] === id);
                if (p) {
                    document.getElementById('producto-modal-title').textContent = 'Editar Producto / Repuesto';
                    document.getElementById('producto-original-id').value = p['ID_ Producto'];
                    document.getElementById('producto-id').value = p['ID_ Producto'];
                    document.getElementById('producto-barra').value = p['Barra'] || '';
                    document.getElementById('producto-descripcion').value = p.Descripcion || '';
                    document.getElementById('producto-aplicacion').value = p['Aplicación'] || '';
                    document.getElementById('producto-notas').value = p['Notas Producto'] || '';
                    document.getElementById('producto-descuento').value = (p['Descuento'] === 'NO') ? 'NO' : 'SI';
                    document.getElementById('producto-precio-compra').value = p['Precio Compra'] || 0;
                    const pVentaVal = preciosConIva 
                        ? (p['Precio Unit Iva Inc'] || p['Precio Venta Unit Iva Inc'] || parseFloat((p['Precio Venta'] * 1.13).toFixed(2)))
                        : (p['Precio Venta'] || 0);
                    document.getElementById('producto-precio-venta').value = pVentaVal;
                    document.getElementById('producto-minimos').value = p.Minimos || 1;
                    document.getElementById('producto-presentacion').value = p.Presentacion || 'Unidad';
                    document.getElementById('producto-consumible').checked = p.Consumible === true;
                    
                    // Update calculations inside modal
                    window.__prodPctMode = false;
                    if (typeof window.updateProductCalculations === 'function') {
                        window.updateProductCalculations();
                    }
                    
                    document.getElementById('producto-modal').classList.add('active');
                }
            });
        });

        // Bind deletes
        tableBody.querySelectorAll('.btn-delete-producto').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                if (confirm(`¿Está seguro de que desea eliminar el producto "${id}" del catálogo?`)) {
                    const currentDb = window.getDatabase();
                    currentDb.productos = currentDb.productos.filter(x => x['ID_ Producto'] !== id);
                    saveDatabase(currentDb);
                    showToast("Producto eliminado del catálogo", "success");
                    refresh();
                }
            });
        });
    }

    // Init table
    populateProductos();

    // Search listener
    searchInput.addEventListener('input', (e) => {
        populateProductos(e.target.value);
    });

    // Update sorting headers dynamically
    function updateSortIcons() {
        container.querySelectorAll('.sort-header').forEach(header => {
            const column = header.getAttribute('data-column');
            const isCurrent = productSortColumn === column;
            const icon = header.querySelector('i');
            if (icon) {
                icon.className = `fa-solid ${isCurrent ? (productSortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'} sort-icon`;
                icon.style.color = isCurrent ? 'var(--cyan)' : 'rgba(255,255,255,0.3)';
            }
        });
    }

    // Bind Sort header click listeners
    container.querySelectorAll('.sort-header').forEach(header => {
        header.style.userSelect = 'none';
        header.addEventListener('click', () => {
            const column = header.getAttribute('data-column');
            if (productSortColumn === column) {
                productSortDirection = productSortDirection === 'asc' ? 'desc' : 'asc';
            } else {
                productSortColumn = column;
                productSortDirection = 'asc';
            }
            updateSortIcons();
            populateProductos(searchInput.value);
        });
    });

    if (isAdmin) {
        // Template download
        document.getElementById('btn-template-productos').addEventListener('click', () => {
            try {
                if (typeof XLSX === 'undefined') {
                    showToast("Error: La librería de Excel no está cargada.", "danger");
                    return;
                }
                
                const headers = [
                    'Código Producto (Opcional)',
                    'Descripción',
                    'Unidad de Medida (Pza/Ltro/Gal/etc.)',
                    'Precio Costo ($)',
                    'Precio Venta ($) (Excluye IVA)',
                    'Existencia Inicial (Stock)',
                    'Código de Barra (Opcional)',
                    'Aplicación / Modelos (Opcional)',
                    'Notas Producto (Opcional)',
                    'Admite Descuento (SI/NO)'
                ];
                
                const samples = [
                    ['PROD-001', 'FILTRO DE ACEITE TOYOTA 90915-YZZN1', 'Pza', 5.50, 10.00, 15, '750123456789', 'Toyota Hilux 2.8 / Fortuner', 'Original', 'SI'],
                    ['PROD-002', 'ACEITE CASTROL EDGE 5W30 1GL', 'Gal', 25.00, 45.00, 8, '074969002517', 'Universal Gasolina', 'Sintético', 'SI'],
                    ['', 'BUJIA DENSO IRIDIUM POWER', 'Pza', 4.50, 8.50, 24, '', 'Toyota Yaris / Corolla', 'Denso IK20', 'NO']
                ];
                
                const ws = XLSX.utils.aoa_to_sheet([headers, ...samples]);
                ws['!cols'] = [
                    { wch: 25 },
                    { wch: 45 },
                    { wch: 30 },
                    { wch: 18 },
                    { wch: 18 },
                    { wch: 22 },
                    { wch: 20 },
                    { wch: 35 },
                    { wch: 30 },
                    { wch: 24 }
                ];
                
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, "Productos");
                
                XLSX.writeFile(wb, "Plantilla_Carga_Productos.xlsx");
                showToast("Plantilla de carga de productos descargada", "success");
            } catch (err) {
                console.error(err);
                showToast("Error al generar la plantilla: " + err.message, "danger");
            }
        });

        // File Import
        const fileInput = document.getElementById('import-productos-file');
        document.getElementById('btn-import-productos').addEventListener('click', () => {
            fileInput.click();
        });
        
        fileInput.addEventListener('change', (event) => {
            const file = event.target.files[0];
            if (!file) return;
            
            if (typeof XLSX === 'undefined') {
                showToast("Error: La librería de Excel no está cargada. Intente de nuevo.", "danger");
                fileInput.value = '';
                return;
            }
            
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const arrayBuffer = e.target.result;
                    const data = new Uint8Array(arrayBuffer);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const firstSheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheetName];
                    const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
                    
                    if (rows.length <= 1) {
                        showToast("El archivo está vacío o no contiene filas de datos.", "warning");
                        fileInput.value = '';
                        return;
                    }
                    
                    // Header row detection
                    const headerRow = (rows[0] || []).map(h => String(h || '').trim().toLowerCase());
                    
                    const findIndexWithFilter = (testFn, fallbackIdx) => {
                        const idx = headerRow.findIndex(testFn);
                        return idx !== -1 ? idx : fallbackIdx;
                    };

                    const codeIdx = findIndexWithFilter(h => (/c[oó]digo.*prod/i.test(h) || /^id/i.test(h) || /^c[oó]digo$/i.test(h)) && !/barra/i.test(h), 0);
                    const descIdx = findIndexWithFilter(h => /descrip/i.test(h) || /^nombre.*prod/i.test(h) || /^producto$/i.test(h), 1);
                    const unitIdx = findIndexWithFilter(h => /unidad/i.test(h) || /presentaci[oó]n/i.test(h) || /medida/i.test(h), 2);
                    const costIdx = findIndexWithFilter(h => /costo/i.test(h) || /compra/i.test(h), 3);
                    const priceIdx = findIndexWithFilter(h => (/venta/i.test(h) || /precio.*unit/i.test(h) || /^precio$/i.test(h)) && !/compra|costo/i.test(h), 4);
                    const stockIdx = findIndexWithFilter(h => /stock/i.test(h) || /existencia/i.test(h) || /m[ií]nimo/i.test(h) || /^cant/i.test(h), 5);
                    const barraIdx = findIndexWithFilter(h => /barra/i.test(h) || /barcode/i.test(h), 6);
                    const aplicacionIdx = findIndexWithFilter(h => /aplica/i.test(h) || /modelo/i.test(h), 7);
                    const notasIdx = findIndexWithFilter(h => /nota/i.test(h) || /observa/i.test(h), 8);
                    const descuentoIdx = findIndexWithFilter(h => /descuento/i.test(h), 9);
                    
                    const importedList = [];
                    let errors = [];
                    
                    for (let i = 1; i < rows.length; i++) {
                        const row = rows[i];
                        if (!row || row.length === 0) continue;
                        if (row.every(cell => cell === null || cell === undefined || cell === '')) continue;
                        
                        const code = (codeIdx !== -1 && row[codeIdx] !== undefined && row[codeIdx] !== null) ? String(row[codeIdx]).trim() : '';
                        const desc = (descIdx !== -1 && row[descIdx] !== undefined && row[descIdx] !== null) ? String(row[descIdx]).trim() : '';
                        const unit = (unitIdx !== -1 && row[unitIdx] !== undefined && row[unitIdx] !== null) ? String(row[unitIdx]).trim() : 'Pza';
                        const costBase = (costIdx !== -1 && row[costIdx] !== undefined && row[costIdx] !== null && String(row[costIdx]).trim() !== '') ? row[costIdx] : 0;
                        const priceBase = (priceIdx !== -1 && row[priceIdx] !== undefined && row[priceIdx] !== null) ? row[priceIdx] : '';
                        const stockQty = (stockIdx !== -1 && row[stockIdx] !== undefined && row[stockIdx] !== null && String(row[stockIdx]).trim() !== '') ? row[stockIdx] : 0;
                        
                        if (!desc) {
                            errors.push(`Fila ${i + 1}: La descripción está vacía.`);
                            continue;
                        }
                        
                        const parsedCost = parseFloat(costBase);
                        if (isNaN(parsedCost) || parsedCost < 0) {
                            errors.push(`Fila ${i + 1} ("${desc.substring(0, 15)}..."): Precio costo inválido.`);
                            continue;
                        }
                        
                        const parsedPrice = parseFloat(priceBase);
                        if (isNaN(parsedPrice) || parsedPrice < 0) {
                            errors.push(`Fila ${i + 1} ("${desc.substring(0, 15)}..."): Precio venta inválido.`);
                            continue;
                        }
                        
                        const parsedStock = parseInt(stockQty);
                        if (isNaN(parsedStock) || parsedStock < 0) {
                            errors.push(`Fila ${i + 1} ("${desc.substring(0, 15)}..."): Stock inicial inválido.`);
                            continue;
                        }
                        
                        const barra = (barraIdx !== -1 && row[barraIdx] !== undefined && row[barraIdx] !== null) ? String(row[barraIdx]).trim() : '';
                        const aplicacion = (aplicacionIdx !== -1 && row[aplicacionIdx] !== undefined && row[aplicacionIdx] !== null) ? String(row[aplicacionIdx]).trim() : '';
                        const notas = (notasIdx !== -1 && row[notasIdx] !== undefined && row[notasIdx] !== null) ? String(row[notasIdx]).trim() : '';

                        let descuento = 'SI';
                        if (descuentoIdx !== -1 && row[descuentoIdx] !== undefined && row[descuentoIdx] !== null) {
                            const rawDesc = String(row[descuentoIdx]).trim().toUpperCase();
                            if (rawDesc === 'NO' || rawDesc === '0' || rawDesc === 'FALSE') {
                                descuento = 'NO';
                            } else {
                                descuento = 'SI';
                            }
                        }

                        importedList.push({
                            code: code,
                            descripcion: desc,
                            unit: unit || 'Pza',
                            costo: parsedCost,
                            precio: parsedPrice,
                            stock: parsedStock,
                            barra: barra,
                            aplicacion: aplicacion,
                            notas: notas,
                            descuento: descuento
                        });
                    }
                    
                    if (errors.length > 0) {
                        const errorMsg = errors.slice(0, 3).join(' | ');
                        showToast(`Errores en archivo: ${errorMsg}. Se abortó la importación.`, "danger");
                        fileInput.value = '';
                        return;
                    }
                    
                    if (importedList.length === 0) {
                        showToast("No se encontraron registros válidos para importar.", "warning");
                        fileInput.value = '';
                        return;
                    }
                    
                    // Deduplicate list by code and description + price to avoid duplicate entries in file
                    const uniqueImported = [];
                    const seenCodes = new Set();
                    const seenDescs = new Set();
                    let duplicatesInFile = 0;
                    
                    importedList.forEach(item => {
                        const codeKey = item.code ? item.code.trim().toLowerCase() : null;
                        const descKey = item.descripcion.trim().toLowerCase();
                        const priceKey = `${item.costo}-${item.precio}`;
                        
                        let isDup = false;
                        if (codeKey) {
                            if (seenCodes.has(codeKey)) {
                                isDup = true;
                            } else {
                                seenCodes.add(codeKey);
                            }
                        } else {
                            const compositeKey = `${descKey}-${priceKey}`;
                            if (seenDescs.has(compositeKey)) {
                                isDup = true;
                            } else {
                                seenDescs.add(compositeKey);
                            }
                        }
                        
                        if (isDup) {
                            duplicatesInFile++;
                        } else {
                            uniqueImported.push(item);
                        }
                    });

                    const currentDb = window.getDatabase();
                    let newCount = 0;
                    let updateCount = 0;
                    
                    uniqueImported.forEach(item => {
                        const existing = currentDb.productos.find(p => {
                            if (item.code && String(p['ID_ Producto'] || '').trim().toLowerCase() === item.code.toLowerCase()) return true;
                            const matchDesc = String(p.Descripcion || '').trim().toLowerCase() === item.descripcion.toLowerCase();
                            const matchPrice = parseFloat(p['Precio Compra'] || 0) === item.costo && parseFloat(p['Precio Venta'] || 0) === item.precio;
                            return matchDesc && matchPrice;
                        });
                        if (existing) {
                            updateCount++;
                        } else {
                            newCount++;
                        }
                    });
                    
                    const confirmMsg = `¿Deseas proceder con la importación?\n\n` + 
                                       `- Repuestos Nuevos a registrar: ${newCount}\n` +
                                       `- Repuestos Existentes a actualizar (precios/stock): ${updateCount}\n` +
                                       (duplicatesInFile > 0 ? `- Filas duplicadas omitidas en el archivo: ${duplicatesInFile}\n` : '') + `\n` +
                                       `Esta action modificará la base de datos y se sincronizará con la nube.`;
                                       
                    if (confirm(confirmMsg)) {
                        let indexCounter = 0;
                        
                        uniqueImported.forEach(item => {
                            const existing = currentDb.productos.find(p => {
                                if (item.code && String(p['ID_ Producto'] || '').trim().toLowerCase() === item.code.toLowerCase()) return true;
                                const matchDesc = String(p.Descripcion || '').trim().toLowerCase() === item.descripcion.toLowerCase();
                                const matchPrice = parseFloat(p['Precio Compra'] || 0) === item.costo && parseFloat(p['Precio Venta'] || 0) === item.precio;
                                return matchDesc && matchPrice;
                            });
                            
                            if (existing) {
                                existing.Descripcion = item.descripcion;
                                existing.Presentacion = item.unit;
                                existing['Unidad de Medida'] = item.unit;
                                existing['Precio Compra'] = item.costo;
                                existing['Precio Venta'] = item.precio;
                                existing['Precio Unit'] = item.precio;
                                existing['Precio Venta Unit Iva Inc'] = parseFloat((item.precio * 1.13).toFixed(2));
                                existing['Precio Unit Iva Inc'] = parseFloat((item.precio * 1.13).toFixed(2));
                                if (item.barra) existing.Barra = item.barra;
                                if (item.aplicacion) existing['Aplicación'] = item.aplicacion;
                                if (item.notas) existing['Notas Producto'] = item.notas;
                                if (item.descuento) existing.Descuento = item.descuento;
                                existing['Nombre Producto'] = getNombreProducto(existing);
                                
                                const diff = item.stock - (existing.Minimos || 0);
                                if (diff !== 0) {
                                    const type = diff > 0 ? 'ENTRADA' : 'SALIDA';
                                    const absDiff = Math.abs(diff);
                                    
                                    existing.Minimos = item.stock;
                                    
                                    currentDb['29 Movs de Inventario'] = currentDb['29 Movs de Inventario'] || [];
                                    currentDb['29 Movs de Inventario'].unshift({
                                        id_Mov: "MOVIN-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + indexCounter++,
                                        id_producto: existing['ID_ Producto'],
                                        descripcion: existing.Descripcion,
                                        Cant_Mov: absDiff,
                                        "Fecha Mov": Date.now(),
                                        Tipo: type,
                                        "Valor ($)": item.costo,
                                        Observacion: "Ajuste por importación masiva Excel"
                                    });
                                }
                            } else {
                                let assignedId = item.code;
                                if (!assignedId) {
                                    const yymmdd = new Date().toISOString().slice(2, 10).replace(/-/g, '');
                                    const hhmmss = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
                                    assignedId = `PROD-CS-${yymmdd}-${hhmmss}-${indexCounter++}`;
                                }
                                
                                const newProdImported = {
                                    "ID_ Producto": assignedId,
                                    "Descripcion": item.descripcion,
                                    "Barra": item.barra || '',
                                    "Aplicación": item.aplicacion || '',
                                    "Notas Producto": item.notas || '',
                                    "Precio Compra": item.costo,
                                    "Precio Venta": item.precio,
                                    "Precio Unit": item.precio,
                                    "Precio Venta Unit Iva Inc": parseFloat((item.precio * 1.13).toFixed(2)),
                                    "Precio Unit Iva Inc": parseFloat((item.precio * 1.13).toFixed(2)),
                                    "Minimos": item.stock,
                                    "Presentacion": item.unit,
                                    "Unidad de Medida": item.unit,
                                    "Categoría": "100101",
                                    "Division": "1001",
                                    "Margen": 0,
                                    "Descuento": item.descuento || "SI",
                                    "Fecha Creacion": Math.floor(Date.now() / 1000),
                                    "Usuario": activeUser ? activeUser.Tecnico_ID : ''
                                };
                                newProdImported['Nombre Producto'] = getNombreProducto(newProdImported);
                                currentDb.productos.push(newProdImported);
                                
                                if (item.stock > 0) {
                                    currentDb['29 Movs de Inventario'] = currentDb['29 Movs de Inventario'] || [];
                                    currentDb['29 Movs de Inventario'].unshift({
                                        id_Mov: "MOVIN-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + indexCounter++,
                                        id_producto: assignedId,
                                        descripcion: item.descripcion,
                                        Cant_Mov: item.stock,
                                        "Fecha Mov": Date.now(),
                                        Tipo: "ENTRADA",
                                        "Valor ($)": item.costo,
                                        Observacion: "Inventario inicial por importación masiva Excel"
                                    });
                                }
                            }
                        });
                        
                        saveDatabase(currentDb);
                        showToast("Catálogo de productos importado correctamente.", "success");
                        fileInput.value = '';
                        refresh();
                    } else {
                        fileInput.value = '';
                    }
                } catch (err) {
                    console.error(err);
                    showToast("Error al importar el archivo: " + err.message, "danger");
                    fileInput.value = '';
                }
            };
            reader.readAsArrayBuffer(file);
        });
    }

    // Define global calculation function for the product modal
    const updateProductCalculations = function() {
        const pCompraInput = document.getElementById('producto-precio-compra');
        const pVentaInput = document.getElementById('producto-precio-venta');
        const pIvaInput = document.getElementById('producto-precio-iva');
        const pGananciaInput = document.getElementById('producto-ganancia-pct');

        if (!pCompraInput || !pVentaInput || !pIvaInput || !pGananciaInput) return;

        const pCompra = parseFloat(pCompraInput.value || 0);
        let pVenta = parseFloat(pVentaInput.value || 0);
        
        const wsConfig = getWorkshopConfig(db);
        const preciosConIva = wsConfig.features && wsConfig.features.precios_con_iva === true;

        // Pct mode: user typed % ganancia -> calculate sale price from purchase price
        const pctTyped = parseFloat(pGananciaInput.value);
        if (window.__prodPctMode && !isNaN(pctTyped) && pCompra > 0) {
            const netoCalc = pCompra * (1 + pctTyped / 100);
            pVenta = preciosConIva ? netoCalc * 1.13 : netoCalc;
            pVentaInput.value = pVenta.toFixed(2);
        }

        let pVentaNeto = pVenta;
        if (preciosConIva) {
            // pVenta is already the price WITH IVA
            pVentaNeto = pVenta / 1.13;
            pIvaInput.value = '$ ' + parseFloat(pVentaNeto).toFixed(2);
        } else {
            pVentaNeto = pVenta;
            pIvaInput.value = '$ ' + parseFloat(pVenta * 1.13).toFixed(2);
        }
        
        // 2. Calculate profit percentage (keep the typed % untouched in pct mode)
        if (pCompra > 0) {
            const diff = pVentaNeto - pCompra;
            const pct = (diff / pCompra) * 100;
            if (!window.__prodPctMode) {
                pGananciaInput.value = pct.toFixed(1);
            }
            
            if (pct < 15) {
                pGananciaInput.style.color = 'var(--danger)';
            } else if (pct < 30) {
                pGananciaInput.style.color = 'var(--warning)';
            } else {
                pGananciaInput.style.color = 'var(--success)';
            }
        } else {
            pGananciaInput.value = '';
            pGananciaInput.style.color = 'var(--text-muted)';
        }
    };
    window.updateProductCalculations = updateProductCalculations;

    // Add Product Trigger
    document.getElementById('btn-add-producto').addEventListener('click', () => {
        document.getElementById('producto-modal-title').textContent = 'Registrar Producto / Repuesto';
        document.getElementById('producto-original-id').value = '';
        
        document.getElementById('producto-id').value = '';
        document.getElementById('producto-barra').value = '';
        document.getElementById('producto-descripcion').value = '';
        document.getElementById('producto-aplicacion').value = '';
        document.getElementById('producto-precio-compra').value = '0.00';
        document.getElementById('producto-precio-venta').value = '0.00';
        document.getElementById('producto-minimos').value = '1';
        document.getElementById('producto-presentacion').value = 'Unidad';
        document.getElementById('producto-descuento').value = 'SI';
        document.getElementById('producto-notas').value = '';
        document.getElementById('producto-consumible').checked = false;
        
        // Reset calculations inside modal
        window.__prodPctMode = false;
        document.getElementById('producto-ganancia-pct').value = '';
        updateProductCalculations();
        
        document.getElementById('producto-modal').classList.add('active');
    });

    // Auto-calculate values on input
    document.getElementById('producto-precio-compra').addEventListener('input', updateProductCalculations);
    document.getElementById('producto-precio-venta').addEventListener('input', () => { window.__prodPctMode = false; updateProductCalculations(); });
    document.getElementById('producto-ganancia-pct').addEventListener('input', () => {
        const pctVal = document.getElementById('producto-ganancia-pct').value;
        window.__prodPctMode = pctVal !== '';
        updateProductCalculations();
    });

    // Bind Submit
    const prodForm = document.getElementById('producto-form');
    prodForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const originalId = document.getElementById('producto-original-id').value;
        const newCode = document.getElementById('producto-id').value.trim();
        const barra = (document.getElementById('producto-barra').value || '').trim();
        const desc = document.getElementById('producto-descripcion').value.trim();
        const aplicacion = (document.getElementById('producto-aplicacion').value || '').trim();
        const notas = (document.getElementById('producto-notas').value || '').trim();
        const descuento = document.getElementById('producto-descuento').value || 'SI';
        const compraInput = document.getElementById('producto-precio-compra');
        const precioInput = document.getElementById('producto-precio-venta');
        const minimosInput = document.getElementById('producto-minimos');
        const presInput = document.getElementById('producto-presentacion');

        if (!newCode) {
            showToast("Por favor, ingrese el código de producto", "danger");
            document.getElementById('producto-id').focus();
            return;
        }
        if (!desc) {
            showToast("Por favor, ingrese la descripción o nombre del repuesto", "danger");
            document.getElementById('producto-descripcion').focus();
            return;
        }
        if (compraInput.value === "" || parseFloat(compraInput.value) < 0) {
            showToast("Por favor, ingrese un precio de compra válido (mayor o igual a 0)", "danger");
            compraInput.focus();
            return;
        }
        if (precioInput.value === "" || parseFloat(precioInput.value) < 0) {
            showToast("Por favor, ingrese un precio de venta válido (mayor o igual a 0)", "danger");
            precioInput.focus();
            return;
        }
        if (minimosInput.value === "" || parseInt(minimosInput.value) < 0) {
            showToast("Por favor, ingrese un stock mínimo válido (mayor o igual a 0)", "danger");
            minimosInput.focus();
            return;
        }
        if (!presInput.value.trim()) {
            showToast("Por favor, ingrese la presentación o tipo de unidad", "danger");
            presInput.focus();
            return;
        }

        const compra = parseFloat(compraInput.value || 0);
        const precio = parseFloat(precioInput.value || 0);
        const minimos = parseInt(minimosInput.value || 1);
        const pres = presInput.value.trim() || 'Unidad';

        const currentDb = window.getDatabase();

        // Validate duplicate code
        const codeExists = currentDb.productos.some(x => {
            if (originalId) {
                return x['ID_ Producto'] === newCode && x['ID_ Producto'] !== originalId;
            } else {
                return x['ID_ Producto'] === newCode;
            }
        });

        if (codeExists) {
            showToast(`Ya existe otro producto con el código "${newCode}"`, "danger");
            document.getElementById('producto-id').focus();
            return;
        }

        const finalPrecioBase = preciosConIva ? parseFloat((precio / 1.13).toFixed(4)) : precio;
        const finalPrecioIvaInc = preciosConIva ? precio : parseFloat((precio * 1.13).toFixed(2));

        const isConsumible = document.getElementById('producto-consumible').checked;

        if (originalId) {
            // Edit
            const p = currentDb.productos.find(x => x['ID_ Producto'] === originalId);
            if (p) {
                p['ID_ Producto'] = newCode;
                p.Descripcion = desc;
                p.Barra = barra;
                p['Aplicación'] = aplicacion;
                p['Notas Producto'] = notas;
                p.Descuento = descuento;
                p['Precio Compra'] = compra;
                p['Ganancia Pct'] = compra > 0 ? parseFloat((((finalPrecioBase - compra) / compra) * 100).toFixed(2)) : null;
                p['Precio Venta'] = finalPrecioBase;
                p['Precio Unit'] = finalPrecioBase;
                p['Precio Venta Unit Iva Inc'] = finalPrecioIvaInc;
                p['Precio Unit Iva Inc'] = finalPrecioIvaInc;
                p.Minimos = minimos;
                p.Presentacion = pres;
                p.Consumible = isConsumible;
                p['Nombre Producto'] = getNombreProducto(p);
            }
            showToast("Producto actualizado en catálogo", "success");
        } else {
            // Add
            const newProdObj = {
                "ID_ Producto": newCode,
                "Descripcion": desc,
                "Barra": barra,
                "Aplicación": aplicacion,
                "Notas Producto": notas,
                "Descuento": descuento,
                "Precio Compra": compra,
                "Ganancia Pct": compra > 0 ? parseFloat((((finalPrecioBase - compra) / compra) * 100).toFixed(2)) : null,
                "Precio Venta": finalPrecioBase,
                "Precio Unit": finalPrecioBase,
                "Precio Venta Unit Iva Inc": finalPrecioIvaInc,
                "Precio Unit Iva Inc": finalPrecioIvaInc,
                "Minimos": minimos,
                "Presentacion": pres,
                "Consumible": isConsumible,
                "Categoría": "100101",
                "Division": "1001",
                "Margen": 0,
                "Fecha Creacion": Math.floor(Date.now() / 1000),
                "Usuario": getActiveUser() ? getActiveUser().Tecnico_ID : ''
            };
            newProdObj['Nombre Producto'] = getNombreProducto(newProdObj);
            currentDb.productos.push(newProdObj);
            showToast("Nuevo producto registrado con éxito", "success");
        }
        saveDatabase(currentDb);
        document.getElementById('producto-modal').classList.remove('active');
        populateProductos(searchInput ? searchInput.value : '');
    });

    // Close triggers
    const closeProdModal = () => {
        document.getElementById('producto-modal').classList.remove('active');
    };
    document.getElementById('close-producto-modal').addEventListener('click', closeProdModal);
    document.getElementById('btn-cancel-producto').addEventListener('click', closeProdModal);

}
