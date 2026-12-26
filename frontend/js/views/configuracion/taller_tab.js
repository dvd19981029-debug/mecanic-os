/**
 * Mecanic OS - Configuración: Pestaña Taller y Roles
 */

import {
    saveDatabase,
    setupMunicipiosSelect,
    getGirosOptionsHtml,
    getActiveUser
} from '../../../app.js?v=102';

import { showToast } from '../../utils.js?v=72';
import { compressImage, uploadImageToStorage } from '../../imageService.js';

export function getTallerHtml(ctx) {
    const { ws } = ctx;
    return `
        <div class="view-split" style="display:grid; grid-template-columns: 1.2fr 0.8fr; gap:1.5rem;">
            <div style="display:flex; flex-direction:column; gap:1.5rem;">
                <div class="glass-card" style="padding:2rem;">
                    <h3 style="font-size:1.2rem; color:var(--primary); border-left:3px solid var(--primary); padding-left:0.5rem; margin-bottom:1.25rem; font-weight:700;">Datos de la Empresa / Taller</h3>
                    <form id="config-taller-form" style="display:flex; flex-direction:column; gap:1.25rem;">
                        <!-- General -->
                        <div class="form-group">
                            <label>Nombre o Razón Social</label>
                            <input type="text" id="cfg-taller-nombre" value="${ws.nombre || ''}" required style="padding:0.6rem;">
                        </div>
                        <div class="form-group">
                            <label>Nombre Comercial</label>
                            <input type="text" id="cfg-taller-nombre-comercial" value="${ws.nombre_comercial || ''}" required style="padding:0.6rem;">
                        </div>
                        <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                            <div class="form-group">
                                <label>Correo Electrónico</label>
                                <input type="email" id="cfg-taller-correo" value="${ws.correo || ''}" required style="padding:0.6rem;">
                            </div>
                            <div class="form-group">
                                <label>Teléfono de Contacto</label>
                                <input type="text" id="cfg-taller-telefono" value="${ws.telefono || ''}" required style="padding:0.6rem;">
                            </div>
                        </div>
                        <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem;">
                            <div class="form-group">
                                <label>Tipo Persona</label>
                                <select id="cfg-taller-tipo-persona" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                    <option value="Natural" ${ws.tipo_persona === 'Natural' ? 'selected' : ''}>Natural</option>
                                    <option value="Jurídica" ${ws.tipo_persona === 'Jurídica' ? 'selected' : ''}>Jurídica</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Clasificación Tributaria</label>
                                <select id="cfg-taller-clasificacion" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                    <option value="Otros" ${ws.clasificacion_tributaria === 'Otros' ? 'selected' : ''}>Otros</option>
                                    <option value="Pequeño contribuyente" ${ws.clasificacion_tributaria === 'Pequeño contribuyente' ? 'selected' : ''}>Pequeño contribuyente</option>
                                    <option value="Mediano contribuyente" ${ws.clasificacion_tributaria === 'Mediano contribuyente' ? 'selected' : ''}>Mediano contribuyente</option>
                                    <option value="Gran contribuyente" ${ws.clasificacion_tributaria === 'Gran contribuyente' ? 'selected' : ''}>Gran contribuyente</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>¿Es sujeto excluido?</label>
                                <select id="cfg-taller-sujeto-excluido" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                    <option value="No" ${ws.sujeto_excluido === 'No' ? 'selected' : ''}>No</option>
                                    <option value="Sí" ${ws.sujeto_excluido === 'Sí' ? 'selected' : ''}>Sí</option>
                                </select>
                            </div>
                        </div>

                        <!-- Fiscal -->
                        <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                            <div class="form-group">
                                <label>Tipo Documento</label>
                                <select id="cfg-taller-tipo-doc" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                    <option value="NIT" ${ws.tipo_documento === 'NIT' ? 'selected' : ''}>NIT</option>
                                    <option value="DUI" ${ws.tipo_documento === 'DUI' ? 'selected' : ''}>DUI</option>
                                    <option value="Pasaporte" ${ws.tipo_documento === 'Pasaporte' ? 'selected' : ''}>Pasaporte</option>
                                    <option value="Carnet de Extranjería" ${ws.tipo_documento === 'Carnet de Extranjería' ? 'selected' : ''}>Carnet de Extranjería</option>
                                    <option value="Otro" ${ws.tipo_documento === 'Otro' ? 'selected' : ''}>Otro</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Número Documento</label>
                                <input type="text" id="cfg-taller-num-doc" value="${ws.num_documento || ''}" required style="padding:0.6rem;">
                            </div>
                        </div>
                        <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                            <div class="form-group">
                                <label>NRC</label>
                                <input type="text" id="cfg-taller-nrc" value="${ws.nrc || ''}" required style="padding:0.6rem;">
                            </div>
                            <div class="form-group">
                                <label>Giro / Actividad</label>
                                <select id="cfg-taller-giro" required style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px; width: 100%;">
                                    ${getGirosOptionsHtml(ws.actividad_economica || ws.giro)}
                                </select>
                            </div>
                        </div>

                        <!-- Dirección -->
                        <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem;">
                            <div class="form-group">
                                <label>País</label>
                                <select id="cfg-taller-pais" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                    <option value="El Salvador" selected>El Salvador</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Departamento</label>
                                <select id="cfg-taller-departamento" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                    <option value="Ahuachapán" ${ws.departamento === 'Ahuachapán' ? 'selected' : ''}>Ahuachapán</option>
                                    <option value="Cabañas" ${ws.departamento === 'Cabañas' ? 'selected' : ''}>Cabañas</option>
                                    <option value="Chalatenango" ${ws.departamento === 'Chalatenango' ? 'selected' : ''}>Chalatenango</option>
                                    <option value="Cuscatlán" ${ws.departamento === 'Cuscatlán' ? 'selected' : ''}>Cuscatlán</option>
                                    <option value="La Libertad" ${ws.departamento === 'La Libertad' ? 'selected' : ''}>La Libertad</option>
                                    <option value="La Paz" ${ws.departamento === 'La Paz' ? 'selected' : ''}>La Paz</option>
                                    <option value="La Unión" ${ws.departamento === 'La Unión' ? 'selected' : ''}>La Unión</option>
                                    <option value="Morazán" ${ws.departamento === 'Morazán' ? 'selected' : ''}>Morazán</option>
                                    <option value="San Miguel" ${ws.departamento === 'San Miguel' ? 'selected' : ''}>San Miguel</option>
                                    <option value="San Salvador" ${ws.departamento === 'San Salvador' ? 'selected' : ''}>San Salvador</option>
                                    <option value="San Vicente" ${ws.departamento === 'San Vicente' ? 'selected' : ''}>San Vicente</option>
                                    <option value="Santa Ana" ${ws.departamento === 'Santa Ana' ? 'selected' : ''}>Santa Ana</option>
                                    <option value="Sonsonate" ${ws.departamento === 'Sonsonate' ? 'selected' : ''}>Sonsonate</option>
                                    <option value="Usulután" ${ws.departamento === 'Usulután' ? 'selected' : ''}>Usulután</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Municipio</label>
                                <select id="cfg-taller-municipio" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                </select>
                            </div>
                        </div>
                        <div class="form-group">
                            <label>Dirección Comercial Detallada</label>
                            <input type="text" id="cfg-taller-direccion" value="${ws.direccion || ''}" required style="padding:0.6rem;">
                        </div>

                        <!-- Logotipo -->
                        <div class="form-group">
                            <label>Cargar Nuevo Logotipo</label>
                            <input type="file" id="cfg-taller-logo" accept="image/*" style="padding:0.4rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div id="cfg-logo-preview-container" style="display:${ws.logo ? 'block' : 'none'}; text-align:center; margin-top:0.5rem;">
                            <span style="display:block; font-size:0.75rem; color:var(--text-secondary); margin-bottom:0.4rem;">Vista Previa del Logotipo:</span>
                            <img id="cfg-logo-preview" src="${ws.logo || ''}" style="max-height:85px; max-width:200px; object-fit:contain; border:1px solid var(--border-color); border-radius:6px; padding:6px; background:#f8fafc;" />
                            <div style="margin-top:0.4rem;">
                                <button type="button" id="cfg-logo-remove-btn" class="btn btn-secondary" style="padding:0.25rem 0.6rem; font-size:0.75rem; background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; cursor:pointer;">
                                    <i class="fa-solid fa-trash"></i> Eliminar Logotipo
                                </button>
                            </div>
                        </div>

                        <!-- Branding de Documentos -->
                        <h3 style="font-size:1.1rem; color:var(--primary); border-left:3px solid var(--primary); padding-left:0.5rem; margin-top:1.5rem; margin-bottom:1rem; font-weight:700;">Diseño y Branding (PDFs)</h3>
                        <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem; margin-bottom:1rem;">
                            <div class="form-group">
                                <label>Texto Corto para Logo (PDFs)</label>
                                <input type="text" id="cfg-taller-logotext" value="${ws.logoText || ''}" placeholder="Ej: MI TALLER" required style="padding:0.6rem;">
                            </div>
                            <div class="form-group">
                                <label>Eslogan / Tagline Logo</label>
                                <input type="text" id="cfg-taller-tagline" value="${ws.logoTagline || ''}" placeholder="Ej: Mantenimiento de Flotas" required style="padding:0.6rem;">
                            </div>
                        </div>
                        <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem; margin-bottom:1.25rem;">
                            <div class="form-group">
                                <label>Formato de Impresión (Presupuestos)</label>
                                <select id="cfg-taller-formato-presupuesto" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                    <option value="moderno_facturallama" ${ws.formato_presupuesto === 'moderno_facturallama' || !ws.formato_presupuesto ? 'selected' : ''}>Moderno (FacturaLlama DTE - Con Logo)</option>
                                    <option value="clasico_mecanicos" ${ws.formato_presupuesto === 'clasico_mecanicos' ? 'selected' : ''}>Clásico Mecanic OS (Tablas Separadas - Con Logo)</option>
                                    <option value="elegante_ejecutivo" ${ws.formato_presupuesto === 'elegante_ejecutivo' ? 'selected' : ''}>Elegante / Ejecutivo (Cabecera Centrada - Con Logo)</option>
                                    <option value="compacto_orden" ${ws.formato_presupuesto === 'compacto_orden' ? 'selected' : ''}>Compacto / Hoja de Taller (Orden de Trabajo)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Desglosar IVA en Presupuesto</label>
                                <select id="cfg-taller-mostrar-iva" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                    <option value="si" ${ws.mostrar_iva_presupuesto !== 'no' ? 'selected' : ''}>Sí (Mostrar IVA desglosado)</option>
                                    <option value="no" ${ws.mostrar_iva_presupuesto === 'no' ? 'selected' : ''}>No (Solo Total Neto/Pactado)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Color de Encabezados (PDFs)</label>
                                <div style="display:flex; gap:0.5rem; align-items:center;">
                                    <input type="color" id="cfg-taller-color-presupuesto" value="${ws.color_presupuesto || '#1e293b'}" style="width:45px; height:38px; padding:0; border:1px solid var(--border-color); border-radius:4px; background:none; cursor:pointer;">
                                    <input type="text" id="cfg-taller-color-presupuesto-text" value="${ws.color_presupuesto || '#1e293b'}" style="padding:0.6rem; flex:1; text-transform:uppercase;" placeholder="#1E293B" required>
                                </div>
                            </div>
                        </div>
                        <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem; margin-bottom:1.25rem;">
                            <div class="form-group">
                                <label>Modelo de Comisiones del Taller</label>
                                <select id="cfg-taller-tipo-comision" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                    <option value="general" ${ws.tipo_comision === 'general' || !ws.tipo_comision ? 'selected' : ''}>Comisión General (Por Presupuesto)</option>
                                    <option value="detallada" ${ws.tipo_comision === 'detallada' ? 'selected' : ''}>Comisión Detallada (Por Ítem/Fila de Trabajo)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Teléfono para QR de WhatsApp (Cotizaciones)</label>
                                <input type="text" id="cfg-taller-qr-whatsapp" value="${ws.qr_whatsapp || ''}" placeholder="Ej: 78121302" style="padding:0.6rem;">
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary" style="width:fit-content; align-self:flex-end; padding:0.65rem 1.25rem;"><i class="fa-solid fa-circle-check"></i> Guardar Datos del Taller</button>
                    </form>
                </div>
            </div>

            <div style="display:flex; flex-direction:column; gap:1.5rem;">
                <div class="glass-card" id="card-roles-permisos">
                    <h3 style="margin-bottom:0.75rem;"><i class="fa-solid fa-user-shield"></i> Gestión de Roles y Permisos</h3>
                    <p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:1.25rem;">
                        Personaliza los accesos a las diferentes vistas de la plataforma para cada rol. Los cambios se aplicarán de inmediato.
                    </p>
                    
                    <div class="form-group" style="margin-bottom:1.25rem;">
                        <label style="font-weight:600; margin-bottom:0.4rem; display:block;">Seleccionar Rol</label>
                        <select id="permiso-rol-selector" style="padding:0.6rem; width:100%; border-radius:6px; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary);">
                            <!-- Options populated dynamically -->
                        </select>
                    </div>

                    <label style="font-weight:600; margin-bottom:0.6rem; display:block;">Vistas y Módulos Autorizados</label>
                    <div id="permisos-checkboxes-container" style="display:flex; flex-direction:column; gap:0.6rem; max-height:280px; overflow-y:auto; padding-right:0.4rem; margin-bottom:1.25rem; border:1px solid rgba(255,255,255,0.05); padding:0.6rem; border-radius:6px; background:rgba(0,0,0,0.1);">
                        <!-- Checkboxes populated dynamically -->
                    </div>

                    <button type="button" class="btn btn-primary" id="btn-save-role-permissions" style="width:100%; justify-content:center; margin-bottom:1.5rem;">
                        <i class="fa-solid fa-circle-check"></i> Guardar Permisos del Rol
                    </button>

                    <div style="margin-top:1.5rem; border-top:1px solid var(--border-color); padding-top:1.25rem;">
                        <h4 style="margin:0 0 0.5rem 0; font-family:'Outfit', sans-serif; font-size:1rem; color:var(--text-primary);"><i class="fa-solid fa-user-gear"></i> Crear Rol Personalizado</h4>
                        <div style="display:flex; gap:0.5rem; margin-bottom:0.75rem;">
                            <input type="text" id="new-custom-role-name" placeholder="Ej: Cajero" style="padding:0.5rem 0.6rem; flex:1; font-size:0.8rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px;">
                            <button type="button" class="btn btn-primary" id="btn-add-custom-role" style="padding:0.25rem 0.75rem; font-size:0.8rem; height:34px; justify-content:center; width:fit-content; min-width:80px;"><i class="fa-solid fa-plus"></i> Añadir</button>
                        </div>
                        <div id="custom-roles-list-tags" style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-top:0.5rem;">
                            <!-- Tags creados se inyectan dinámicamente aquí -->
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

export function bindTallerTab(container, ctx) {
    const { db, ws, refresh } = ctx;
    container.innerHTML = getTallerHtml(ctx);
    setupMunicipiosSelect('cfg-taller-departamento', 'cfg-taller-municipio', ws.municipio);
    
    // Bind Taller Form
    const configTallerForm = document.getElementById('config-taller-form');
    // Bind file change for logo upload with canvas compression and protection
    const logoInput = document.getElementById('cfg-taller-logo');
    const removeLogoBtn = document.getElementById('cfg-logo-remove-btn');
    let currentLogoBase64 = ws.logo || '';
    let isLogoRemoved = false;
    window.saasSelectedLogoBase64 = ws.logo || '';
    
    // Bind color picker sync
    const colorPicker = document.getElementById('cfg-taller-color-presupuesto');
    const colorText = document.getElementById('cfg-taller-color-presupuesto-text');
    if (colorPicker && colorText) {
        colorPicker.addEventListener('input', (e) => {
            colorText.value = e.target.value.toUpperCase();
        });
        colorText.addEventListener('input', (e) => {
            const val = e.target.value;
            if (/^#[0-9A-F]{6}$/i.test(val)) {
                colorPicker.value = val;
            }
        });
    }

    // Prevent accidental format selection change when scrolling through the form
    const formatSelect = document.getElementById('cfg-taller-formato-presupuesto');
    if (formatSelect) {
        formatSelect.addEventListener('wheel', (e) => {
            if (document.activeElement === formatSelect) {
                formatSelect.blur();
            }
        }, { passive: true });
    }

    if (logoInput) {
        logoInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const previewImg = document.getElementById('cfg-logo-preview');
            const previewContainer = document.getElementById('cfg-logo-preview-container');
            const submitBtn = configTallerForm ? configTallerForm.querySelector('button[type="submit"]') : null;

            if (previewImg && previewContainer) {
                try {
                    previewImg.src = URL.createObjectURL(file);
                    previewContainer.style.display = 'block';
                } catch (e) {}
            }

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subiendo imagen a la nube...';
            }

            showToast("Optimizando y subiendo logotipo a Firebase Storage...", "info");

            try {
                const isPng = file.type === 'image/png';
                const compressed = await compressImage(file, {
                    maxWidth: 800,
                    maxHeight: 800,
                    quality: isPng ? 0.9 : 0.85,
                    mimeType: isPng ? 'image/png' : 'image/jpeg'
                });

                const uploadResult = await uploadImageToStorage(compressed.blob, {
                    folder: 'branding',
                    name: file.name
                });

                currentLogoBase64 = uploadResult.url;
                window.saasSelectedLogoBase64 = uploadResult.url;
                isLogoRemoved = false;

                if (previewImg) {
                    previewImg.src = uploadResult.url;
                }
                showToast("¡Logotipo subido exitosamente como imagen en la nube! Guarda los cambios para aplicar.", "success");
            } catch (err) {
                console.error("Error al procesar/subir logotipo:", err);
                showToast("Error al subir logotipo: " + (err.message || err), "error");
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Guardar Datos del Taller';
                }
            }
        });
    }

    if (removeLogoBtn) {
        removeLogoBtn.addEventListener('click', () => {
            if (confirm("¿Estás seguro de que deseas eliminar el logotipo de la empresa?")) {
                isLogoRemoved = true;
                currentLogoBase64 = '';
                window.saasSelectedLogoBase64 = '';
                if (logoInput) logoInput.value = '';
                const previewContainer = document.getElementById('cfg-logo-preview-container');
                const previewImg = document.getElementById('cfg-logo-preview');
                if (previewImg) previewImg.src = '';
                if (previewContainer) previewContainer.style.display = 'none';
                showToast("Logotipo marcado para eliminar. Guarda los cambios para confirmar.", "info");
            }
        });
    }

    if (configTallerForm) {
        configTallerForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const finalLogo = isLogoRemoved ? '' : (currentLogoBase64 || window.saasSelectedLogoBase64 || ws.logo || '');
            const existingCfg = Object.assign({}, ws || {}, db.config_taller || {});
            db.config_taller = Object.assign({}, existingCfg, {
                nombre: document.getElementById('cfg-taller-nombre').value,
                alias: document.getElementById('cfg-taller-nombre-comercial').value,
                nombre_comercial: document.getElementById('cfg-taller-nombre-comercial').value,
                giro: (() => { const el = document.getElementById('cfg-taller-giro'); return el.options[el.selectedIndex].getAttribute('data-desc') || el.value; })(),
                direccion: document.getElementById('cfg-taller-direccion').value,
                telefono: document.getElementById('cfg-taller-telefono').value,
                correo: document.getElementById('cfg-taller-correo').value,
                nit: document.getElementById('cfg-taller-tipo-doc').value === 'NIT' ? document.getElementById('cfg-taller-num-doc').value : '',
                nrc: document.getElementById('cfg-taller-nrc').value,
                logoText: document.getElementById('cfg-taller-logotext').value,
                logoTagline: document.getElementById('cfg-taller-tagline').value,
                tipo_persona: document.getElementById('cfg-taller-tipo-persona').value,
                clasificacion_tributaria: document.getElementById('cfg-taller-clasificacion').value,
                sujeto_excluido: document.getElementById('cfg-taller-sujeto-excluido').value,
                tipo_documento: document.getElementById('cfg-taller-tipo-doc').value,
                num_documento: document.getElementById('cfg-taller-num-doc').value,
                actividad_economica: document.getElementById('cfg-taller-giro').value,
                pais: document.getElementById('cfg-taller-pais').value,
                departamento: document.getElementById('cfg-taller-departamento').value,
                municipio: document.getElementById('cfg-taller-municipio').value,
                logo: finalLogo,
                formato_presupuesto: document.getElementById('cfg-taller-formato-presupuesto').value,
                mostrar_iva_presupuesto: document.getElementById('cfg-taller-mostrar-iva') ? document.getElementById('cfg-taller-mostrar-iva').value : 'si',
                color_presupuesto: document.getElementById('cfg-taller-color-presupuesto').value,
                tipo_comision: document.getElementById('cfg-taller-tipo-comision').value,
                qr_whatsapp: document.getElementById('cfg-taller-qr-whatsapp').value.trim()
            });

            // Sync with saas_state if matching active session
            if (db.saas_state && db.saas_state.workshopData) {
                const wsId = db.saas_state.workshopData.id;
                const wsReg = (db.solicitudes_registro || []).find(s => s.id === wsId);
                if (wsReg) {
                    Object.assign(wsReg, db.config_taller);
                    db.saas_state.workshopData = wsReg;
                }
            }

            // Build granular audit trail
            const oldCfg = Object.assign({}, ws || {});
            const changes = {};
            const allKeys = new Set([...Object.keys(oldCfg), ...Object.keys(db.config_taller)]);
            for (const key of allKeys) {
                if (key === 'logo') continue;
                if (JSON.stringify(oldCfg[key]) !== JSON.stringify(db.config_taller[key])) {
                    changes[key] = {
                        antes: oldCfg[key] !== undefined ? oldCfg[key] : null,
                        despues: db.config_taller[key] !== undefined ? db.config_taller[key] : null
                    };
                }
            }

            const summaryParts = [];
            if (changes.formato_presupuesto) summaryParts.push(`Formato presupuesto: "${changes.formato_presupuesto.antes || 'predeterminado'}" ➔ "${changes.formato_presupuesto.despues}"`);
            if (changes.mostrar_iva_presupuesto) summaryParts.push(`Desglose IVA: "${changes.mostrar_iva_presupuesto.antes || 'si'}" ➔ "${changes.mostrar_iva_presupuesto.despues}"`);
            if (changes.tipo_comision) summaryParts.push(`Modelo comisión: "${changes.tipo_comision.despues}"`);
            if (changes.color_presupuesto) summaryParts.push(`Color encabezados: "${changes.color_presupuesto.despues}"`);
            const otherKeys = Object.keys(changes).filter(k => !['formato_presupuesto', 'mostrar_iva_presupuesto', 'tipo_comision', 'color_presupuesto'].includes(k));
            if (otherKeys.length > 0) summaryParts.push(`Campos: ${otherKeys.join(', ')}`);

            const resumen = summaryParts.length > 0 
                ? `Actualizó configuración: ${summaryParts.join(' | ')}`
                : `Guardó y confirmó la configuración del taller`;

            if (typeof dataService !== 'undefined' && typeof dataService.logAuditEvent === 'function') {
                const wsUid = localStorage.getItem('mecanic_os_workshop_uid') || (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.id);
                dataService.logAuditEvent({
                    accion: 'MODIFICAR_CONFIGURACION',
                    modulo: 'Configuración del Taller',
                    resumen: resumen,
                    cambios: changes,
                    workshopId: wsUid,
                    workshopName: db.config_taller.nombre_comercial || db.config_taller.nombre
                }).catch(() => {});
            }

            saveDatabase(db);
            showToast("Datos de la empresa y branding de documentos actualizados", "success");
            if (typeof window.updateSidebarBrand === 'function') {
                window.updateSidebarBrand();
            }
            refresh();
        });
    }
    // Roles & Permisos Logic
    const rolSelector = document.getElementById('permiso-rol-selector');
    const checkboxesContainer = document.getElementById('permisos-checkboxes-container');
    const btnSavePermissions = document.getElementById('btn-save-role-permissions');

    const appViewsConfig = [
        { route: 'taller-dashboard', label: 'Panel Taller', icon: 'fa-solid fa-gauge-high' },
        { route: 'citas', label: 'Agenda / Citas', icon: 'fa-solid fa-calendar-check' },
        { route: 'clientes-vehiculos', label: 'Clientes y Autos', icon: 'fa-solid fa-users-gear' },
        { route: 'vehiculos', label: 'Gestión de Vehículos', icon: 'fa-solid fa-car' },
        { route: 'ingresos', label: 'Recepción / Ingresos', icon: 'fa-solid fa-file-signature' },
        { route: 'revision-21', label: 'Hoja 21 Puntos', icon: 'fa-solid fa-clipboard-check' },
        { route: 'presupuestos', label: 'Presupuestos', icon: 'fa-solid fa-file-invoice-dollar' },
        { route: 'trabajos-taller', label: 'Trabajos en Progreso', icon: 'fa-solid fa-screwdriver-wrench' },
        { route: 'kanban', label: 'Control Taller', icon: 'fa-solid fa-cubes-stacked' },
        { route: 'facturador', label: 'Facturar DTE', icon: 'fa-solid fa-wallet' },
        { route: 'venta-rapida', label: 'Venta Rápida', icon: 'fa-solid fa-cart-shopping' },
        { route: 'caja', label: 'Control de Caja', icon: 'fa-solid fa-cash-register' },
        { route: 'cuentas-cobrar', label: 'Cuentas por Cobrar', icon: 'fa-solid fa-hand-holding-dollar' },
        { route: 'inventario', label: 'Inventario / Kárdex', icon: 'fa-solid fa-boxes-stacked' },
        { route: 'gastos', label: 'Gastos y Compras', icon: 'fa-solid fa-receipt' },
        { route: 'planilla', label: 'Planillas y Salarios', icon: 'fa-solid fa-calculator' },
        { route: 'comisiones', label: 'Comisiones de Técnicos', icon: 'fa-solid fa-percent' },
        { route: 'dashboard-bi', label: 'Dashboard BI', icon: 'fa-solid fa-chart-line' },
        { route: 'libros-iva', label: 'Libros de IVA', icon: 'fa-solid fa-book-journal-whills' },
        { route: 'configuracion', label: 'Ajustes / Catálogos', icon: 'fa-solid fa-sliders' }
    ];

    if (rolSelector && checkboxesContainer && btnSavePermissions) {
        const uniqueRoles = Array.from(new Set([
            'Administrador',
            'Técnico',
            'Recepcionista',
            ...(db.custom_roles || []),
            ...(db.tecnicos || []).map(t => t.Nivel_Acceso).filter(Boolean)
        ]));

        rolSelector.innerHTML = uniqueRoles.map(r => `<option value="${r}">${r}</option>`).join('');

        // Render custom roles tags (pills)
        const renderCustomRolesTags = () => {
            const tagsContainer = document.getElementById('custom-roles-list-tags');
            if (!tagsContainer) return;
            const customRoles = db.custom_roles || [];
            if (customRoles.length === 0) {
                tagsContainer.innerHTML = '<span style="font-size:0.75rem; color:var(--text-muted);">No hay roles personalizados creados todavía.</span>';
                return;
            }
            tagsContainer.innerHTML = customRoles.map(role => `
                <span class="badge" style="display:inline-flex; align-items:center; gap:0.35rem; padding:0.3rem 0.55rem; font-size:0.75rem; background:rgba(99,102,241,0.12); border:1px solid rgba(99,102,241,0.25); color:var(--primary); border-radius:4px; font-weight:500;">
                    ${role}
                    <button type="button" class="btn-role-delete-tag" data-role="${role}" style="background:none; border:none; padding:0; cursor:pointer; color:var(--text-muted); font-size:0.85rem; line-height:1; display:flex; align-items:center; justify-content:center; margin-left:0.15rem; width:12px; height:12px; font-weight:bold;">
                        &times;
                    </button>
                </span>
            `).join('');

            // Bind delete event listeners
            tagsContainer.querySelectorAll('.btn-role-delete-tag').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const roleToDelete = btn.getAttribute('data-role');
                    if (confirm(`¿Estás seguro de que deseas eliminar el rol "${roleToDelete}"? Cualquier empleado asignado a este rol pasará a tener el rol "Técnico".`)) {
                        const currentDb = window.getDatabase();
                        currentDb.custom_roles = (currentDb.custom_roles || []).filter(r => r !== roleToDelete);
                        
                        // Remove permissions config if any
                        if (currentDb.role_permissions && currentDb.role_permissions[roleToDelete]) {
                            delete currentDb.role_permissions[roleToDelete];
                        }
                        
                        // Fallback employees to Técnico
                        let affectedEmployees = 0;
                        (currentDb.tecnicos || []).forEach(t => {
                            if (t.Nivel_Acceso === roleToDelete) {
                                t.Nivel_Acceso = 'Técnico';
                                affectedEmployees++;
                            }
                        });
                        
                        saveDatabase(currentDb).then(() => {
                            showToast(`Rol "${roleToDelete}" eliminado.${affectedEmployees > 0 ? ` Se reasignaron ${affectedEmployees} empleado(s) al rol "Técnico".` : ''}`, "success");
                            refresh();
                        });
                    }
                });
            });
        };

        renderCustomRolesTags();

        // Bind Add Custom Role button click
        const addCustomRoleBtn = document.getElementById('btn-add-custom-role');
        if (addCustomRoleBtn) {
            addCustomRoleBtn.addEventListener('click', () => {
                const inputField = document.getElementById('new-custom-role-name');
                const newRole = inputField ? inputField.value.trim() : '';
                if (!newRole) {
                    showToast("Por favor, escribe el nombre del nuevo rol.", "danger");
                    return;
                }
                
                const systemRoles = ['Administrador', 'Técnico', 'Recepcionista'];
                if (systemRoles.some(r => r.toLowerCase() === newRole.toLowerCase())) {
                    showToast("Este es un rol del sistema predeterminado.", "danger");
                    return;
                }

                const currentDb = window.getDatabase();
                currentDb.custom_roles = currentDb.custom_roles || [];
                
                if (currentDb.custom_roles.some(r => r.toLowerCase() === newRole.toLowerCase())) {
                    showToast("Este rol ya existe.", "danger");
                    return;
                }

                currentDb.custom_roles.push(newRole);
                saveDatabase(currentDb).then(() => {
                    showToast(`Rol "${newRole}" creado con éxito.`, "success");
                    refresh();
                });
            });
        }

        const renderCheckboxes = (role) => {
            let allowed = [];
            if (db.role_permissions && db.role_permissions[role]) {
                allowed = db.role_permissions[role];
            } else {
                if (role === "Administrador") {
                    allowed = appViewsConfig.map(v => v.route);
                } else if (role === "Recepcionista") {
                    allowed = ["taller-dashboard", "citas", "clientes-vehiculos", "ingresos", "revision-21", "presupuestos", "kanban", "facturador", "venta-rapida", "caja", "cuentas-cobrar", "comisiones"];
                } else {
                    allowed = ["taller-dashboard", "clientes-vehiculos", "ingresos", "revision-21", "kanban"];
                }
            }

            checkboxesContainer.innerHTML = appViewsConfig.map(view => {
                const isChecked = allowed.includes(view.route) ? 'checked' : '';
                const isForcedAdminSetting = (role === 'Administrador' && view.route === 'configuracion') ? 'disabled checked' : '';
                return `
                    <div class="permission-item" style="display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 0.75rem; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 6px;">
                        <div style="display: flex; align-items: center; gap: 0.75rem;">
                            <i class="${view.icon}" style="color: var(--primary); width: 20px; text-align: center;"></i>
                            <div>
                                <span style="font-weight: 500; font-size: 0.85rem; color:var(--text-primary);">${view.label}</span>
                                <small style="display: block; color: var(--text-muted); font-size: 0.7rem;">${view.route}</small>
                            </div>
                        </div>
                        <input type="checkbox" class="permission-checkbox" data-route="${view.route}" ${isChecked} ${isForcedAdminSetting} style="width: 20px; height: 20px; cursor: pointer;">
                    </div>
                `;
            }).join('');
        };

        const initialRole = rolSelector.value;
        if (initialRole) renderCheckboxes(initialRole);

        rolSelector.addEventListener('change', (e) => {
            renderCheckboxes(e.target.value);
        });

        btnSavePermissions.addEventListener('click', () => {
            const currentDb = window.getDatabase();
            const selectedRole = rolSelector.value;
            const checkboxes = checkboxesContainer.querySelectorAll('.permission-checkbox');
            const selectedRoutes = [];
            
            checkboxes.forEach(cb => {
                if (cb.checked) {
                    selectedRoutes.push(cb.getAttribute('data-route'));
                }
            });

            if (selectedRole === 'Administrador') {
                if (!selectedRoutes.includes('configuracion')) selectedRoutes.push('configuracion');
                if (!selectedRoutes.includes('taller-dashboard')) selectedRoutes.push('taller-dashboard');
            }

            currentDb.role_permissions = currentDb.role_permissions || {};
            const prevRoutes = currentDb.role_permissions[selectedRole] || [];
            currentDb.role_permissions[selectedRole] = selectedRoutes;

            if (typeof dataService !== 'undefined' && typeof dataService.logAuditEvent === 'function') {
                const wsUid = localStorage.getItem('mecanic_os_workshop_uid') || (currentDb.saas_state && currentDb.saas_state.workshopData && currentDb.saas_state.workshopData.id);
                dataService.logAuditEvent({
                    accion: 'MODIFICAR_ROLES',
                    modulo: 'Roles y Permisos',
                    resumen: `Modificó permisos para el rol "${selectedRole}" (${selectedRoutes.length} vistas autorizadas)`,
                    cambios: { rol: selectedRole, vistas_anteriores: prevRoutes, vistas_nuevas: selectedRoutes },
                    workshopId: wsUid,
                    workshopName: currentDb.config_taller?.nombre_comercial || currentDb.config_taller?.nombre
                }).catch(() => {});
            }

            saveDatabase(currentDb);
            showToast(`Permisos para el rol "${selectedRole}" guardados y sincronizados.`, "success");
            
            if (typeof window.updateUserUI === 'function') {
                window.updateUserUI();
            }

            const activeUser = getActiveUser();
            if (activeUser && (activeUser.Nivel_Acceso || "Mecánico") === selectedRole) {
                const hash = window.location.hash.substring(1);
                let currentRoute = hash.split('?')[0] || 'taller-dashboard';
                if (!selectedRoutes.includes(currentRoute)) {
                    const fallback = selectedRoutes.includes('taller-dashboard') ? 'taller-dashboard' : (selectedRoutes[0] || 'taller-dashboard');
                    window.location.hash = fallback;
                }
            }
        });
    }
}
