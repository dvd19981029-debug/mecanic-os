/**
 * Mecanic OS - Configuración: Pestañas Servicios y Promociones
 */

import {
    saveDatabase,
    getActiveUser
} from '../../../app.js?v=102';

import { showToast, html } from '../../utils.js?v=72';

export function getServiciosHtml(ctx) {
    const activeUser = typeof getActiveUser === 'function' ? getActiveUser() : null;
    const roleName = activeUser ? activeUser.Nivel_Acceso || "Mecánico" : "Mecánico";
    const searchRole = roleName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const isAdmin = searchRole === "administrador";

    return `
        <div class="glass-card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem; flex-wrap:wrap; gap:1rem;">
                <div>
                    <h3>Catálogo de Servicios y Mano de Obra</h3>
                    <p style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem;">Define los servicios técnicos base y sus tarifas por defecto.</p>
                </div>
                <div style="display:flex; gap:0.75rem; align-items:center; flex-wrap:wrap;">
                    <input type="text" id="search-servicios-input" placeholder="Buscar por descripción o código..." style="padding:0.6rem 1rem; width:220px; border-radius:6px; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary);">
                    ${isAdmin ? `
                    <button class="btn btn-secondary" id="btn-template-servicios" style="padding:0.6rem 1rem; display:flex; align-items:center; gap:0.5rem; background:transparent; border:1px solid var(--border-color); color:var(--text-primary);"><i class="fa-solid fa-file-excel" style="color:var(--success);"></i> Plantilla</button>
                    <button class="btn btn-secondary" id="btn-import-servicios" style="padding:0.6rem 1rem; display:flex; align-items:center; gap:0.5rem; background:transparent; border:1px solid var(--border-color); color:var(--text-primary);"><i class="fa-solid fa-file-import" style="color:var(--cyan);"></i> Importar Excel</button>
                    <input type="file" id="import-servicios-file" accept=".xlsx, .xls" style="display:none;">
                    ` : ''}
                    <button class="btn btn-primary" id="btn-add-servicio"><i class="fa-solid fa-plus"></i> Nuevo Servicio</button>
                </div>
            </div>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>ID Servicio</th>
                            <th>Descripción</th>
                            <th>Categoría</th>
                            <th>U. Medida</th>
                            <th style="text-align:right;">Precio Base</th>
                            <th style="text-align:center;">Precio Editable</th>
                            <th style="text-align:center;">Aplica IVA</th>
                            <th style="text-align:center;">Estado</th>
                            <th style="text-align:center;">Acciones</th>
                        </tr>
                    </thead>
                    <tbody id="servicios-table-body">
                        <!-- Populated dynamically -->
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

export function getPromocionesHtml(ctx) {
    return `
        <div class="glass-card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem; flex-wrap:wrap; gap:1rem;">
                <div>
                    <h3>Catálogo de Promociones y Descuentos</h3>
                    <p style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem;">Configura descuentos fijos o porcentuales para aplicar en presupuestos.</p>
                </div>
                <div style="display:flex; gap:0.75rem; align-items:center; flex-wrap:wrap;">
                    <input type="text" id="search-promociones-input" placeholder="Buscar promoción por nombre..." style="padding:0.6rem 1rem; width:280px; border-radius:6px; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary);">
                    <button class="btn btn-primary" id="btn-add-promocion"><i class="fa-solid fa-plus"></i> Nueva Promoción</button>
                </div>
            </div>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Nombre</th>
                            <th>Tipo</th>
                            <th style="text-align:right;">Valor</th>
                            <th style="text-align:center;">Vigencia</th>
                            <th style="text-align:center;">Estado</th>
                            <th style="text-align:center;">Acciones</th>
                        </tr>
                    </thead>
                    <tbody id="promociones-table-body">
                        <!-- Populated dynamically -->
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

export function bindServiciosTab(container, ctx) {
    const { db, preciosConIva, refresh } = ctx;
    container.innerHTML = getServiciosHtml(ctx);
    const tableBody = document.getElementById('servicios-table-body');
    const searchInput = document.getElementById('search-servicios-input');

    function populateServicios(filterText = '') {
        tableBody.innerHTML = '';
        const filtered = db.mano_obra.filter(mo => 
            (mo.Descripcion || '').toLowerCase().includes(filterText.toLowerCase()) ||
            (mo.ID_ManoObra || '').toString().includes(filterText)
        );

        if (filtered.length === 0) {
            tableBody.innerHTML = html`<tr><td colspan="9" style="text-align:center; color:var(--text-muted); padding:1.5rem;">No se encontraron servicios de mano de obra</td></tr>`;
            return;
        }

        filtered.forEach(mo => {
            const tr = document.createElement('tr');
            tr.innerHTML = html`
                <td><small style="color:var(--text-muted); font-family:monospace;">${mo.ID_ManoObra}</small></td>
                <td><strong>${mo.Descripcion}</strong></td>
                <td>${mo.Categoria || 'MO001'}</td>
                <td>${mo.UnidadMedida || 'Servicio'}</td>
                <td style="text-align:right;">$ ${parseFloat(mo.PrecioUnitario || 0).toFixed(2)}</td>
                <td style="text-align:center;"><span class="badge ${mo.PrecioEditable === 'NO' ? 'badge-danger' : 'badge-success'}">${mo.PrecioEditable || 'SI'}</span></td>
                <td style="text-align:center;"><span class="badge ${mo.AplicaIVA === 'NO' ? 'badge-danger' : 'badge-success'}">${mo.AplicaIVA || 'SI'}</span></td>
                <td style="text-align:center;"><span class="badge ${mo.Estado === 'Inactivo' ? 'badge-danger' : 'badge-success'}">${mo.Estado || 'Activo'}</span></td>
                <td style="text-align:center;">
                    <div style="display:flex; gap:0.35rem; justify-content:center;">
                        <button class="btn btn-secondary btn-edit-servicio" data-id="${mo.ID_ManoObra}" style="padding:0.25rem 0.5rem; font-size:0.75rem;"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-secondary btn-delete-servicio" data-id="${mo.ID_ManoObra}" style="padding:0.25rem 0.5rem; font-size:0.75rem; color:var(--danger);"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            `;
            tableBody.appendChild(tr);
        });

        // Bind edits
        tableBody.querySelectorAll('.btn-edit-servicio').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const mo = db.mano_obra.find(x => x.ID_ManoObra.toString() === id.toString());
                if (mo) {
                    document.getElementById('servicio-modal-title').textContent = 'Editar Servicio / Mano de Obra';
                    document.getElementById('servicio-id').value = mo.ID_ManoObra;
                    document.getElementById('servicio-descripcion').value = mo.Descripcion || '';
                    const moPriceVal = preciosConIva 
                        ? (mo.PrecioUnitarioIvaInc || parseFloat((mo.PrecioUnitario * 1.13).toFixed(2)))
                        : (mo.PrecioUnitario || 0);
                    document.getElementById('servicio-precio').value = moPriceVal;
                    document.getElementById('servicio-unidad').value = mo.UnidadMedida || 'Servicio';
                    document.getElementById('servicio-categoria').value = mo.Categoria || 'MO001';
                    document.getElementById('servicio-editable').value = mo.PrecioEditable || 'SI';
                    document.getElementById('servicio-iva').value = mo.AplicaIVA || 'SI';
                    document.getElementById('servicio-estado').value = mo.Estado || 'Activo';
                    
                    document.getElementById('servicio-modal').classList.add('active');
                }
            });
        });

        // Bind deletes
        tableBody.querySelectorAll('.btn-delete-servicio').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                if (confirm(`¿Está seguro de que desea eliminar el servicio "${id}" del catálogo?`)) {
                    const currentDb = window.getDatabase();
                    currentDb.mano_obra = currentDb.mano_obra.filter(x => x.ID_ManoObra.toString() !== id.toString());
                    saveDatabase(currentDb);
                    showToast("Servicio de mano de obra eliminado", "success");
                    refresh();
                }
            });
        });
    }

    // Init table
    populateServicios();

    // Search listener
    searchInput.addEventListener('input', (e) => {
        populateServicios(e.target.value);
    });


    const activeUser = typeof getActiveUser === 'function' ? getActiveUser() : null;
    const roleName = activeUser ? activeUser.Nivel_Acceso || "Mecánico" : "Mecánico";
    const searchRole = roleName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const isAdmin = searchRole === "administrador";

    if (isAdmin) {

    // Template button listener
    document.getElementById('btn-template-servicios').addEventListener('click', () => {
        if (typeof XLSX === 'undefined') {
            showToast("Error: La librería de Excel no está cargada. Intente de nuevo.", "danger");
            return;
        }
        try {
            // Header rows
            const headers = ['Descripción', 'Precio Base', 'Unidad de Medida', 'Categoría', 'Precio Editable (SI/NO)', 'Aplica IVA (SI/NO)', 'Estado (Activo/Inactivo)'];
            
            // Sample rows to guide the user
            const samples = [
                ['CAMBIO DE ACEITE Y FILTRO', 15.00, 'Servicio', 'MO001', 'SI', 'SI', 'Activo'],
                ['REPARACION DE ALTERNADOR', 45.50, 'Servicio', 'MO001', 'SI', 'SI', 'Activo'],
                ['DIAGNOSTICO COMPUTARIZADO', 20.00, 'Servicio', 'MO002', 'NO', 'SI', 'Activo']
            ];
            
            const data = [headers, ...samples];
            const ws = XLSX.utils.aoa_to_sheet(data);
            
            // Adjust column widths for professional display
            ws['!cols'] = [
                { wch: 35 }, // Descripción
                { wch: 12 }, // Precio Base
                { wch: 18 }, // Unidad de Medida
                { wch: 12 }, // Categoría
                { wch: 22 }, // Precio Editable
                { wch: 18 }, // Aplica IVA
                { wch: 22 }  // Estado
            ];
            
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Servicios");
            XLSX.writeFile(wb, "Plantilla_Mano_de_Obra.xlsx");
            showToast("Plantilla descargada correctamente", "success");
        } catch (err) {
            console.error(err);
            showToast("Error al generar la plantilla: " + err.message, "danger");
        }
    });

    // Trigger file input click when Import button is clicked
    const fileInput = document.getElementById('import-servicios-file');
    document.getElementById('btn-import-servicios').addEventListener('click', () => {
        fileInput.click();
    });

    // Parse file input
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
                
                const importedList = [];
                let errors = [];
                
                // Loop starting from row 1 (skipping headers at row 0)
                for (let i = 1; i < rows.length; i++) {
                    const row = rows[i];
                    if (!row || row.length === 0) continue;
                    
                    // If the whole row is empty, skip it
                    if (row.every(cell => cell === null || cell === undefined || cell === '')) continue;
                    
                    const desc = row[0] ? String(row[0]).trim() : '';
                    const priceBase = row[1];
                    const unit = row[2] ? String(row[2]).trim() : 'Servicio';
                    const cat = row[3] ? String(row[3]).trim() : 'MO001';
                    const editable = row[4] ? String(row[4]).trim().toUpperCase() : 'SI';
                    const iva = row[5] ? String(row[5]).trim().toUpperCase() : 'SI';
                    const estado = row[6] ? String(row[6]).trim() : 'Activo';
                    
                    // Validate required values
                    if (!desc) {
                        errors.push(`Fila ${i + 1}: La descripción está vacía.`);
                        continue;
                    }
                    
                    const parsedPrice = parseFloat(priceBase);
                    if (isNaN(parsedPrice) || parsedPrice < 0) {
                        errors.push(`Fila ${i + 1} ("${desc.substring(0, 15)}..."): Precio base inválido o menor a 0.`);
                        continue;
                    }
                    
                    importedList.push({
                        descripcion: desc,
                        precioUnitario: parsedPrice,
                        unidadMedida: unit,
                        categoria: cat,
                        precioEditable: editable === 'NO' ? 'NO' : 'SI',
                        aplicaIva: iva === 'NO' ? 'NO' : 'SI',
                        estado: (estado === 'Inactivo' || estado === 'INACTIVO') ? 'Inactivo' : 'Activo'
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
                
                const currentDb = window.getDatabase();
                let newCount = 0;
                let updateCount = 0;
                
                importedList.forEach(item => {
                    const existing = currentDb.mano_obra.find(mo => 
                        String(mo.Descripcion || '').trim().toLowerCase() === item.descripcion.toLowerCase()
                    );
                    if (existing) {
                        updateCount++;
                    } else {
                        newCount++;
                    }
                });
                
                const confirmMsg = `¿Deseas proceder con la importación?\n\n` + 
                                   `- Servicios Nuevos a registrar: ${newCount}\n` +
                                   `- Servicios Existentes a actualizar (precios/datos): ${updateCount}\n\n` +
                                   `Esta acción modificará la base de datos y se sincronizará con la nube.`;
                                   
                if (confirm(confirmMsg)) {
                    let nextId = currentDb.mano_obra.length > 0 ? Math.max(...currentDb.mano_obra.map(x => parseInt(x.ID_ManoObra) || 0)) + 1 : 320001;
                    
                    importedList.forEach(item => {
                        const existing = currentDb.mano_obra.find(mo => 
                            String(mo.Descripcion || '').trim().toLowerCase() === item.descripcion.toLowerCase()
                        );
                        if (existing) {
                            existing.PrecioUnitario = item.precioUnitario;
                            existing.UnidadMedida = item.unidadMedida;
                            existing.Categoria = item.categoria;
                            existing.PrecioEditable = item.precioEditable;
                            existing.AplicaIVA = item.aplicaIva;
                            existing.Estado = item.estado;
                        } else {
                            currentDb.mano_obra.push({
                                "ID_ManoObra": nextId++,
                                "Descripcion": item.descripcion,
                                "PrecioUnitario": item.precioUnitario,
                                "UnidadMedida": item.unidadMedida,
                                "Categoria": item.categoria,
                                "PrecioEditable": item.precioEditable,
                                "AplicaIVA": item.aplicaIva,
                                "Estado": item.estado,
                                "FechaCreacion": Date.now() / (1000 * 60 * 60 * 24) + 25569
                            });
                        }
                    });
                    
                    saveDatabase(currentDb);
                    showToast(`Importación completada con éxito: ${newCount} agregados, ${updateCount} actualizados`, "success");
                    refresh();
                }
            } catch (err) {
                console.error(err);
                showToast("Error al procesar el archivo Excel: " + err.message, "danger");
            } finally {
                fileInput.value = '';
            }
        };
        
        reader.readAsArrayBuffer(file);
    });


    }
    // Add Servicio Trigger
    document.getElementById('btn-add-servicio').addEventListener('click', () => {
        document.getElementById('servicio-modal-title').textContent = 'Registrar Servicio / Mano de Obra';
        document.getElementById('servicio-id').value = '';
        document.getElementById('servicio-descripcion').value = '';
        document.getElementById('servicio-precio').value = '0.00';
        document.getElementById('servicio-unidad').value = 'Servicio';
        document.getElementById('servicio-categoria').value = 'MO001';
        document.getElementById('servicio-editable').value = 'SI';
        document.getElementById('servicio-iva').value = 'SI';
        document.getElementById('servicio-estado').value = 'Activo';
        document.getElementById('servicio-modal').classList.add('active');
    });

    // Bind Submit
    const servForm = document.getElementById('servicio-form');
    servForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('servicio-id').value;
        const desc = document.getElementById('servicio-descripcion').value.trim();
        const precioInput = document.getElementById('servicio-precio');
        const unidad = document.getElementById('servicio-unidad').value;
        const cat = document.getElementById('servicio-categoria').value;
        const editable = document.getElementById('servicio-editable').value;
        const iva = document.getElementById('servicio-iva').value;
        const estado = document.getElementById('servicio-estado').value;

        if (!desc) {
            showToast("Por favor, ingrese la descripción del servicio", "danger");
            document.getElementById('servicio-descripcion').focus();
            return;
        }
        if (precioInput.value === "" || parseFloat(precioInput.value) < 0) {
            showToast("Por favor, ingrese un precio unitario válido (mayor o igual a 0)", "danger");
            precioInput.focus();
            return;
        }

        const precio = parseFloat(precioInput.value || 0);

        const currentDb = window.getDatabase();
        const finalPrecioBase = preciosConIva ? parseFloat((precio / 1.13).toFixed(4)) : precio;
        const finalPrecioIvaInc = preciosConIva ? precio : parseFloat((precio * 1.13).toFixed(2));

        if (id) {
            // Edit
            const mo = currentDb.mano_obra.find(x => x.ID_ManoObra.toString() === id.toString());
            if (mo) {
                mo.Descripcion = desc;
                mo.PrecioUnitario = finalPrecioBase;
                mo.PrecioUnitarioIvaInc = finalPrecioIvaInc;
                mo.UnidadMedida = unidad;
                mo.Categoria = cat;
                mo.PrecioEditable = editable;
                mo.AplicaIVA = iva;
                mo.Estado = estado;
            }
            showToast("Servicio de mano de obra actualizado", "success");
        } else {
            // Add
            const nextId = currentDb.mano_obra.length > 0 ? Math.max(...currentDb.mano_obra.map(x => parseInt(x.ID_ManoObra) || 0)) + 1 : 320001;
            currentDb.mano_obra.push({
                "ID_ManoObra": nextId,
                "Descripcion": desc,
                "PrecioUnitario": finalPrecioBase,
                "PrecioUnitarioIvaInc": finalPrecioIvaInc,
                "UnidadMedida": unidad,
                "Categoria": cat,
                "PrecioEditable": editable,
                "AplicaIVA": iva,
                "Estado": estado,
                "FechaCreacion": Date.now() / (1000 * 60 * 60 * 24) + 25569
            });
            showToast("Nuevo servicio de mano de obra registrado", "success");
        }
        saveDatabase(currentDb);
        document.getElementById('servicio-modal').classList.remove('active');
        refresh();
    });

    // Close triggers
    const closeServModal = () => {
        document.getElementById('servicio-modal').classList.remove('active');
    };
    document.getElementById('close-servicio-modal').addEventListener('click', closeServModal);
    document.getElementById('btn-cancel-servicio').addEventListener('click', closeServModal);
}

export function bindPromocionesTab(container, ctx) {
    const { db, refresh } = ctx;
    container.innerHTML = getPromocionesHtml(ctx);
    const tableBody = document.getElementById('promociones-table-body');
    const searchInput = document.getElementById('search-promociones-input');

    function populatePromociones(filterText = '') {
        tableBody.innerHTML = '';
        const filtered = (db.promociones || []).filter(p => 
            (p.Nombre || '').toLowerCase().includes(filterText.toLowerCase()) ||
            (p.ID_Promocion || '').toLowerCase().includes(filterText.toLowerCase())
        );

        if (filtered.length === 0) {
            tableBody.innerHTML = html`<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:1.5rem;">No se encontraron promociones</td></tr>`;
            return;
        }

        filtered.forEach(p => {
            const tr = document.createElement('tr');
            let tipoLabel = '';
            if (p.Tipo === 'desc_mano_obra') tipoLabel = '% en Mano de Obra';
            else if (p.Tipo === 'desc_productos') tipoLabel = '% en Productos';
            else if (p.Tipo === 'monto_fijo') tipoLabel = 'Monto Fijo';
            
            const valorFormat = p.Tipo === 'monto_fijo' ? `$ ${parseFloat(p.Valor || 0).toFixed(2)}` : `${parseFloat(p.Valor || 0)} %`;
            const vigencia = (p.Fecha_Inicio || p.Fecha_Fin) ? `${p.Fecha_Inicio || 'Inmediato'} al ${p.Fecha_Fin || 'Indefinido'}` : 'Indefinido';

            tr.innerHTML = html`
                <td><small style="color:var(--text-muted); font-family:monospace;">${p.ID_Promocion}</small></td>
                <td><strong>${p.Nombre}</strong></td>
                <td>${tipoLabel}</td>
                <td style="text-align:right;">${valorFormat}</td>
                <td style="text-align:center;">${vigencia}</td>
                <td style="text-align:center;"><span class="badge ${p.Estado === 'Inactivo' ? 'badge-danger' : 'badge-success'}">${p.Estado || 'Activo'}</span></td>
                <td style="text-align:center;">
                    <div style="display:flex; gap:0.35rem; justify-content:center;">
                        <button class="btn btn-secondary btn-edit-promocion" data-id="${p.ID_Promocion}" style="padding:0.25rem 0.5rem; font-size:0.75rem;"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-secondary btn-delete-promocion" data-id="${p.ID_Promocion}" style="padding:0.25rem 0.5rem; font-size:0.75rem; color:var(--danger);"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            `;
            tableBody.appendChild(tr);
        });

        // Bind edits
        tableBody.querySelectorAll('.btn-edit-promocion').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const p = db.promociones.find(x => x.ID_Promocion.toString() === id.toString());
                if (p) {
                    document.getElementById('promocion-modal-title').textContent = 'Editar Promoción';
                    document.getElementById('promocion-id').value = p.ID_Promocion;
                    document.getElementById('promocion-nombre').value = p.Nombre || '';
                    document.getElementById('promocion-tipo').value = p.Tipo || 'desc_mano_obra';
                    document.getElementById('promocion-valor').value = p.Valor || 0;
                    document.getElementById('promocion-fecha-inicio').value = p.Fecha_Inicio || '';
                    document.getElementById('promocion-fecha-fin').value = p.Fecha_Fin || '';
                    document.getElementById('promocion-estado').value = p.Estado || 'Activo';
                    
                    document.getElementById('promocion-modal').classList.add('active');
                }
            });
        });

        // Bind deletes
        tableBody.querySelectorAll('.btn-delete-promocion').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                if (confirm(`¿Está seguro de que desea eliminar la promoción "${id}"?`)) {
                    const currentDb = window.getDatabase();
                    currentDb.promociones = currentDb.promociones.filter(x => x.ID_Promocion.toString() !== id.toString());
                    saveDatabase(currentDb);
                    showToast("Promoción eliminada con éxito", "success");
                    refresh();
                }
            });
        });
    }

    // Init table
    populatePromociones();

    // Search listener
    searchInput.addEventListener('input', (e) => {
        populatePromociones(e.target.value);
    });

    // Add Promocion Trigger
    document.getElementById('btn-add-promocion').addEventListener('click', () => {
        document.getElementById('promocion-modal-title').textContent = 'Registrar Promoción';
        document.getElementById('promocion-id').value = '';
        document.getElementById('promocion-nombre').value = '';
        document.getElementById('promocion-tipo').value = 'desc_mano_obra';
        document.getElementById('promocion-valor').value = '0.00';
        document.getElementById('promocion-fecha-inicio').value = '';
        document.getElementById('promocion-fecha-fin').value = '';
        document.getElementById('promocion-estado').value = 'Activo';
        document.getElementById('promocion-modal').classList.add('active');
    });

    // Bind Submit
    const promoForm = document.getElementById('promocion-form');
    promoForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('promocion-id').value;
        const nombre = document.getElementById('promocion-nombre').value.trim();
        const tipo = document.getElementById('promocion-tipo').value;
        const valorInput = document.getElementById('promocion-valor');
        const fechaInicio = document.getElementById('promocion-fecha-inicio').value;
        const fechaFin = document.getElementById('promocion-fecha-fin').value;
        const estado = document.getElementById('promocion-estado').value;

        if (!nombre) {
            showToast("Por favor, ingrese el nombre de la promoción", "danger");
            document.getElementById('promocion-nombre').focus();
            return;
        }
        if (valorInput.value === "" || parseFloat(valorInput.value) <= 0) {
            showToast("Por favor, ingrese un valor válido para la promoción (mayor a 0)", "danger");
            valorInput.focus();
            return;
        }

        const valor = parseFloat(valorInput.value || 0);
        const currentDb = window.getDatabase();
        if (!Array.isArray(currentDb.promociones)) currentDb.promociones = [];

        if (id) {
            // Edit
            const p = currentDb.promociones.find(x => x.ID_Promocion.toString() === id.toString());
            if (p) {
                p.Nombre = nombre;
                p.Tipo = tipo;
                p.Valor = valor;
                p.Fecha_Inicio = fechaInicio;
                p.Fecha_Fin = fechaFin;
                p.Estado = estado;
            }
            showToast("Promoción actualizada", "success");
        } else {
            // Add
            const nextId = 'PROMO-' + Math.floor(Date.now() / 1000).toString().substring(4) + '-' + Math.floor(Math.random() * 90 + 10);
            currentDb.promociones.push({
                "ID_Promocion": nextId,
                "Nombre": nombre,
                "Tipo": tipo,
                "Valor": valor,
                "Fecha_Inicio": fechaInicio,
                "Fecha_Fin": fechaFin,
                "Estado": estado,
                "FechaCreacion": Date.now()
            });
            showToast("Nueva promoción registrada con éxito", "success");
        }
        saveDatabase(currentDb);
        document.getElementById('promocion-modal').classList.remove('active');
        refresh();
    });

    const closePromoModal = () => {
        document.getElementById('promocion-modal').classList.remove('active');
    };
    document.getElementById('close-promocion-modal').addEventListener('click', closePromoModal);
    document.getElementById('btn-cancel-promocion').addEventListener('click', closePromoModal);
}
