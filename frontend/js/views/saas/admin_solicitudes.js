import {
    getDatabase,
    saveDatabase,
    setupMunicipiosSelect,
    getGirosOptionsHtml,
    safe
} from '../../../app.js?v=103';
import {
    showToast,
    sanitizeBackendUrl,
    getBackendUrl,
    saveDteLogToFirestore
} from '../../utils.js?v=95';
import { renderSaaSAdminLogin } from '../auth.js?v=98';
import {
    renderRequestsTab,
    renderSubscriptionsTab,
    renderPaymentsTab,
    renderMetricsTab,
    renderLandingAnalyticsTab,
    renderPlansCouponsTab,
    renderDteLogsTab,
    renderAuditLogsTab
} from './admin_tabs.js?v=13';

export async function renderAdminSolicitudes(container) {
    if (sessionStorage.getItem('mecanic_os_saas_admin_auth') !== 'true') {
        renderSaaSAdminLogin(container);
        return;
    }
    const db = getDatabase();
    const currentUser = (typeof firebase !== 'undefined' && firebase.apps.length > 0) ? firebase.auth().currentUser : null;
    const isFirebaseAdmin = currentUser && ['dvd19981029@gmail.com', 'amejia2998@gmail.com'].includes((currentUser.email || '').toLowerCase());
    const hasCustomFirebaseConfig = localStorage.getItem('mecanic_os_firebase_config') !== null;
    
    // Wire up central requests listener
    if (typeof dbFirestore !== 'undefined' && dbFirestore && !window.saasRequestsListenerWired) {
        window.saasRequestsListenerWired = true;
        try {
            dataService.saas.listenRequests((requests) => {
                if (window.location.hash !== '#admin-solicitudes') return;
                const isEditing = window.saasEditWorkshopId || window.saasPayWorkshopId || window.saasConfigWorkshopId || window.saasViewWorkshopDetailsId || window.saasAddWorkshopForm || window.saasViewReceiptPaymentId || window.saasAddPlanForm || window.saasAddCouponForm || window.saasEditPlanId;
                if (!isEditing) {
                    renderAdminSolicitudes(container);
                }
            });
        } catch (lErr) {
            console.warn("Could not wire saasRequestsListener:", lErr);
        }
    }
    
    // Load and sync central SaaS config from /saas_metrics/config
    if (typeof dbFirestore !== 'undefined' && dbFirestore) {
        try {
            const configDoc = await dbFirestore.collection("saas_metrics").doc("config").get();
            if (configDoc.exists) {
                const saasConfigGlobal = configDoc.data();
                db.saas_config = saasConfigGlobal;
                localStorage.setItem('mecanic_os_db', JSON.stringify(db));
            } else if (db.saas_config && db.saas_config.wompi && db.saas_config.wompi.clientId) {
                // Migrate local config of logged-in user to central cloud doc
                await dbFirestore.collection("saas_metrics").doc("config").set(db.saas_config);
                console.log("Migrated local SaaS config to central cloud config.");
            }
        } catch (e) {
            console.error("Error syncing central SaaS config:", e);
        }
    }

    const plans = await dataService.saas.getPlans();
    const coupons = await dataService.saas.getCoupons();
    const solicitudes = db.solicitudes_registro || [];
    const payments = db.saas_payments || [];
    
    // Set default tab if not set
    if (!window.activeSaaSTab) {
        window.activeSaaSTab = 'sub'; // Default to Suscripciones
    }
    const activeTab = window.activeSaaSTab;
    const tabCtx = { db, solicitudes, payments, plans, coupons, onRefresh: () => renderAdminSolicitudes(container) };
    
    // Helper to switch tab
    window.switchSaaSTab = function(tabName) {
        window.activeSaaSTab = tabName;
        window.saasEditWorkshopId = null;
        window.saasPayWorkshopId = null;
        window.saasViewWorkshopDetailsId = null;
        renderAdminSolicitudes(container);
    };

    // Helper to switch sub-tabs in details view
    window.switchSaasDetailsTab = function(tabName) {
        window.saasActiveDetailsTab = tabName;
        renderAdminSolicitudes(container);
    };
    
    // Close forms
    window.saasCloseForm = function() {
        window.saasEditWorkshopId = null;
        window.saasPayWorkshopId = null;
        window.saasConfigWorkshopId = null;
        window.saasViewWorkshopDetailsId = null;
        window.saasAddWorkshopForm = false;
        window.saasViewReceiptPaymentId = null;
        window.saasAddPlanForm = false;
        window.saasAddCouponForm = false;
        window.saasEditPlanId = null;
        renderAdminSolicitudes(container);
    };

    // Form handlers
    window.handleSaasEditSubmit = function(e) {
        e.preventDefault();
        const id = window.saasEditWorkshopId;
        const plan = document.getElementById('edit-saas-plan').value;
        const price = parseFloat(document.getElementById('edit-saas-price').value);
        const status = document.getElementById('edit-saas-status').value;
        
        const workshop = solicitudes.find(s => s.id === id);
        if (workshop) {
            workshop.plan = plan;
            workshop.precio_mensual = price;
            workshop.suscripcion_status = status;
            
            // Collect new fields
            workshop.nombre = document.getElementById('edit-saas-nombre').value;
            workshop.alias = document.getElementById('edit-saas-alias').value;
            workshop.nombre_comercial = document.getElementById('edit-saas-nombre-comercial').value;
            workshop.giro = (() => { const el = document.getElementById('edit-saas-giro'); return el.options[el.selectedIndex].getAttribute('data-desc') || el.value; })();
            workshop.direccion = document.getElementById('edit-saas-direccion').value;
            workshop.telefono = document.getElementById('edit-saas-telefono').value;
            workshop.correo = document.getElementById('edit-saas-correo').value;
            workshop.nrc = document.getElementById('edit-saas-nrc').value;
            workshop.tipo_persona = document.getElementById('edit-saas-tipo-persona').value;
            workshop.clasificacion_tributaria = document.getElementById('edit-saas-clasificacion').value;
            workshop.sujeto_excluido = document.getElementById('edit-saas-sujeto-excluido').value;
            workshop.tipo_documento = document.getElementById('edit-saas-tipo-doc').value;
            workshop.num_documento = document.getElementById('edit-saas-num-doc').value;
            workshop.actividad_economica = document.getElementById('edit-saas-giro').value;
            workshop.pais = document.getElementById('edit-saas-pais').value;
            workshop.departamento = document.getElementById('edit-saas-departamento').value;
            workshop.municipio = document.getElementById('edit-saas-municipio').value;
            if (window.saasSelectedLogoBase64) {
                workshop.logo = window.saasSelectedLogoBase64;
                workshop.logoText = document.getElementById('edit-saas-alias').value.substring(0, 15).toUpperCase();
            }
            
            dataService.saas.createRequest(workshop)
                .then(() => {
                    // If this is the active workshop being used in the app, sync the active saas_state
                    const saasState = db.saas_state;
                    if (saasState.workshopData && saasState.workshopData.id === id) {
                        saasState.workshopData = workshop;
                        
                        // Reactivate or suspend the active user state
                        if (status === 'suspendido') {
                            saasState.status = 'suspended';
                        } else if (saasState.status === 'suspended' && (status === 'activo' || status === 'demo')) {
                            saasState.status = 'active';
                        }
                        
                        // Copy to config_taller while preserving all custom formatting, colors, and existing logo
                        const existingCfg = db.config_taller || {};
                        db.config_taller = {
                            ...existingCfg,
                            nombre: workshop.nombre,
                            alias: workshop.alias,
                            nombre_comercial: workshop.nombre_comercial,
                            giro: workshop.giro,
                            direccion: workshop.direccion,
                            telefono: workshop.telefono,
                            correo: workshop.correo,
                            nit: workshop.tipo_documento === 'NIT' ? workshop.num_documento : (workshop.nit || existingCfg.nit || ''),
                            nrc: workshop.nrc,
                            logoText: workshop.alias ? workshop.alias.substring(0, 15).toUpperCase() : (existingCfg.logoText || 'MecanicOS'),
                            logoTagline: existingCfg.logoTagline || 'Servicio Automotriz Especializado',
                            tipo_persona: workshop.tipo_persona,
                            clasificacion_tributaria: workshop.clasificacion_tributaria,
                            sujeto_excluido: workshop.sujeto_excluido,
                            tipo_documento: workshop.tipo_documento,
                            num_documento: workshop.num_documento,
                            actividad_economica: workshop.giro,
                            pais: workshop.pais,
                            departamento: workshop.departamento,
                            municipio: workshop.municipio,
                            logo: workshop.logo || existingCfg.logo || '',
                            formato_presupuesto: existingCfg.formato_presupuesto || workshop.formato_presupuesto || 'moderno_facturallama',
                            mostrar_iva_presupuesto: existingCfg.mostrar_iva_presupuesto || 'si',
                            color_presupuesto: existingCfg.color_presupuesto || '#1e293b',
                            tipo_comision: existingCfg.tipo_comision || 'general',
                            qr_whatsapp: existingCfg.qr_whatsapp || ''
                        };
                    }
                    saveDatabase(db);
                    showToast("Suscripción y datos comerciales actualizados.", "success");
                    window.saasCloseForm();
                })
                .catch(err => {
                    console.error("Error updating workshop request:", err);
                    showToast("Error al actualizar taller: " + err.message, "error");
                });
        }
    };
    
    window.handleSaasPaySubmit = function(e) {
        e.preventDefault();
        const id = window.saasPayWorkshopId;
        const workshop = solicitudes.find(s => s.id === id);
        if (workshop) {
            const monto = parseFloat(document.getElementById('pay-saas-monto').value);
            const metodo = document.getElementById('pay-saas-metodo').value;
            const factura = document.getElementById('pay-saas-factura').value;
            const fecha = Date.parse(document.getElementById('pay-saas-fecha').value) || Date.now();
            
            const newPayment = {
                id: 'PAY-' + Date.now().toString().slice(-4),
                workshopId: id,
                workshopName: workshop.nombre,
                plan: workshop.plan,
                monto: monto,
                fecha: fecha,
                factura: factura,
                metodo: metodo,
                estado: 'completado'
            };
            
            db.saas_payments.push(newPayment);
            
            // Push next billing date 30 days
            workshop.proximo_pago = Date.now() + 30 * 24 * 60 * 60 * 1000;
            
            dataService.saas.createRequest(workshop)
                .then(() => {
                    if (db.saas_state.workshopData && db.saas_state.workshopData.id === id) {
                        db.saas_state.workshopData.proximo_pago = workshop.proximo_pago;
                    }
                    saveDatabase(db);
                    
                    // Emit DTE asynchronously
                    if (typeof window !== 'undefined' && typeof window.emitSubscriptionDTE === 'function') {
                        window.emitSubscriptionDTE(newPayment, workshop);
                    }
                    
                    showToast("Pago registrado con éxito y vigencia extendida.", "success");
                    window.saasCloseForm();
                })
                .catch(err => {
                    console.error("Error updating payment in request:", err);
                    showToast("Error al registrar el pago: " + err.message, "error");
                });
        }
    };

    if (window.saasViewWorkshopDetailsId) {
        const id = window.saasViewWorkshopDetailsId;
        const workshop = solicitudes.find(s => s.id === id);
        if (!workshop) {
            window.saasCloseForm();
            return;
        }

        const wsPayments = payments.filter(p => p.workshopId === id);
        const detailsTab = window.saasActiveDetailsTab || 'plan';
        const plansList = db.saas_plans || [];
        const saasConfig = db.saas_config || { wompi: {} };
        const status = workshop.suscripcion_status || 'activo';
        
        let tabBodyHtml = '';

        if (detailsTab === 'plan') {
            let badgeColor = 'badge-success';
            if (status === 'suspendido') badgeColor = 'badge-danger';
            if (status === 'demo') badgeColor = 'badge-warning';

            const nextPay = workshop.proximo_pago ? new Date(workshop.proximo_pago).toLocaleDateString() : 'N/A';
            const nextPayRaw = workshop.proximo_pago ? new Date(workshop.proximo_pago).toISOString().split('T')[0] : '';

            tabBodyHtml = `
                <div style="display:grid; grid-template-columns: 1fr 2fr; gap:1.5rem; align-items: start;">
                    <!-- Columna Izquierda: Resumen y Membresía -->
                    <div style="display:flex; flex-direction:column; gap:1rem;">
                        <div class="glass-card" style="padding:1.25rem; border:1px solid var(--border-color); background:rgba(255,255,255,0.02);">
                            <h4 style="font-family:'Outfit', sans-serif; font-size:0.95rem; color:var(--primary); margin-bottom:1rem; border-bottom:1px solid var(--border-color); padding-bottom:0.4rem; font-weight:700;"><i class="fa-solid fa-credit-card"></i> Estado de Membresía</h4>
                            <div style="display:flex; flex-direction:column; gap:0.75rem;">
                                <div style="display:flex; justify-content:space-between; align-items:center;">
                                    <span style="font-size:0.8rem; color:var(--text-secondary);">Plan Contratado:</span>
                                    <strong style="color:var(--primary);">${workshop.plan ? workshop.plan.toUpperCase() : 'BASIC'}</strong>
                                </div>
                                <div style="display:flex; justify-content:space-between; align-items:center;">
                                    <span style="font-size:0.8rem; color:var(--text-secondary);">Cuota Pactada:</span>
                                    <strong style="color:var(--text-primary);">$${(workshop.precio_mensual || 75.00).toFixed(2)}/mes</strong>
                                </div>
                                <div style="display:flex; justify-content:space-between; align-items:center;">
                                    <span style="font-size:0.8rem; color:var(--text-secondary);">Estado Actual:</span>
                                    <span class="badge-tag ${badgeColor}">${status.toUpperCase()}</span>
                                </div>
                                <div style="display:flex; justify-content:space-between; align-items:center;">
                                    <span style="font-size:0.8rem; color:var(--text-secondary);">Renovación:</span>
                                    <span style="${workshop.proximo_pago && workshop.proximo_pago < Date.now() ? 'color:var(--danger); font-weight:bold;' : 'color:var(--text-primary);'}">
                                        ${nextPay}
                                    </span>
                                </div>
                            </div>
                            
                            <hr style="border-color:var(--border-color); margin:1rem 0;">
                            
                            <!-- Acciones rápidas de membresía -->
                            <div style="display:flex; flex-direction:column; gap:0.5rem;">
                                <button class="btn btn-secondary" onclick="window.toggleWorkshopStatus('${workshop.id}')" style="padding:0.4rem; font-size:0.75rem; color:${status === 'suspendido' ? 'var(--success)' : 'var(--danger)'}; border-color:${status === 'suspendido' ? 'var(--success)' : 'var(--danger)'};">
                                    <i class="fa-solid ${status === 'suspendido' ? 'fa-play' : 'fa-pause'}"></i> ${status === 'suspendido' ? 'Activar Acceso' : 'Suspender Acceso'}
                                </button>
                                <button class="btn btn-secondary btn-copy-pay-link-detail" data-id="${workshop.id}" style="padding:0.4rem; font-size:0.75rem; color:var(--success); border-color:var(--success);">
                                    <i class="fa-solid fa-link"></i> Copiar Enlace de Pago
                                </button>
                            </div>
                        </div>

                        <!-- Card de Ajuste de Membresía -->
                        <div class="glass-card" style="padding:1.25rem; border:1px solid var(--border-color); background:rgba(255,255,255,0.02);">
                            <h4 style="font-family:'Outfit', sans-serif; font-size:0.95rem; color:var(--primary); margin-bottom:1rem; border-bottom:1px solid var(--border-color); padding-bottom:0.4rem; font-weight:700;"><i class="fa-solid fa-edit"></i> Ajustar Plan</h4>
                            <form id="saas-detail-plan-form" style="display:flex; flex-direction:column; gap:0.8rem;">
                                <div class="form-group">
                                    <label style="font-size:0.75rem; margin-bottom:0.25rem;">Cambiar Plan</label>
                                    <select id="detail-saas-plan" style="padding:0.4rem; font-size:0.8rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:32px; width:100%;">
                                        <option value="Licencia Mensual" ${workshop.plan === 'Licencia Mensual' ? 'selected' : ''}>Licencia Mensual ($50.00/mes)</option>
                                        <option value="Licencia Vitalicia" ${workshop.plan === 'Licencia Vitalicia' ? 'selected' : ''}>Licencia Vitalicia ($19.99/mes)</option>
                                        <option value="Personalizado" ${workshop.plan !== 'Licencia Mensual' && workshop.plan !== 'Licencia Vitalicia' ? 'selected' : ''}>Personalizado</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label style="font-size:0.75rem; margin-bottom:0.25rem;">Ajustar Cuota Mensual ($)</label>
                                    <input type="number" step="0.01" id="detail-saas-price" value="${workshop.precio_mensual || 50.00}" style="padding:0.4rem; font-size:0.8rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:32px; width:100%;">
                                </div>
                                <div class="form-group">
                                    <label style="font-size:0.75rem; margin-bottom:0.25rem;">Próxima Renovación</label>
                                    <input type="date" id="detail-saas-next-pay" value="${nextPayRaw}" style="padding:0.4rem; font-size:0.8rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:32px; width:100%;">
                                </div>
                                <div class="form-group" style="margin-top:0.5rem; display:flex; align-items:center; gap:0.5rem;">
                                    <input type="checkbox" id="detail-saas-features-repuestos" ${workshop.features?.habilitar_repuestos_cliente ? 'checked' : ''} style="cursor:pointer; width:16px; height:16px;">
                                    <label for="detail-saas-features-repuestos" style="font-size:0.75rem; color:var(--text-primary); cursor:pointer; font-weight:500;">Activar Solicitud de Repuestos</label>
                                </div>
                                <div class="form-group" style="margin-top:0.25rem; display:flex; align-items:center; gap:0.5rem;">
                                    <input type="checkbox" id="detail-saas-features-precios-iva" ${workshop.features?.precios_con_iva ? 'checked' : ''} style="cursor:pointer; width:16px; height:16px;">
                                    <label for="detail-saas-features-precios-iva" style="font-size:0.75rem; color:var(--text-primary); cursor:pointer; font-weight:500;">Digitar Precios con IVA Incluido</label>
                                </div>
                                <div class="form-group" style="margin-top:0.25rem; display:flex; align-items:center; gap:0.5rem;">
                                    <input type="checkbox" id="detail-saas-features-dte-obs" ${workshop.features?.dte_obs_correlativo_equipo ? 'checked' : ''} style="cursor:pointer; width:16px; height:16px;">
                                    <label for="detail-saas-features-dte-obs" style="font-size:0.75rem; color:var(--text-primary); cursor:pointer; font-weight:500;">Observaciones DTE: solo Correlativo y N° Equipo</label>
                                </div>
                                <button type="submit" class="btn btn-primary" style="padding:0.45rem; font-size:0.75rem; margin-top:0.25rem; font-weight:700;"><i class="fa-solid fa-floppy-disk"></i> Actualizar Plan</button>
                            </form>
                        </div>
                    </div>

                    <!-- Columna Derecha: Datos Generales / Fiscales -->
                    <div class="glass-card" style="padding:1.5rem; border:1px solid var(--border-color); background:rgba(255,255,255,0.01);">
                        <h4 style="font-family:'Outfit', sans-serif; font-size:1.05rem; color:var(--primary); margin-bottom:1.25rem; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem; font-weight:700;"><i class="fa-solid fa-file-invoice"></i> Datos Fiscales y de Registro</h4>
                        <form id="saas-detail-general-form" style="display:flex; flex-direction:column; gap:1.25rem;">
                            <!-- Grid de Datos -->
                            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                                <div class="form-group">
                                    <label>Nombre o Razón Social</label>
                                    <input type="text" id="edit-saas-nombre" required value="${workshop.nombre || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                                </div>
                                <div class="form-group">
                                    <label>Alias (Nombre Corto)</label>
                                    <input type="text" id="edit-saas-alias" required value="${workshop.alias || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                                </div>
                            </div>
                            
                            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                                <div class="form-group">
                                    <label>Nombre Comercial</label>
                                    <input type="text" id="edit-saas-nombre-comercial" required value="${workshop.nombre_comercial || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                                </div>
                                <div class="form-group">
                                    <label>Propietario / Administrador</label>
                                    <input type="text" id="edit-saas-propietario" required value="${workshop.propietario || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                                </div>
                            </div>
                            
                            <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem;">
                                 <div class="form-group">
                                     <label>Correo Registro Taller</label>
                                     <input type="email" id="edit-saas-correo" required value="${workshop.correo || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                                 </div>
                                 <div class="form-group">
                                     <label>Correo Notificaciones / Máscara DTE</label>
                                     <input type="email" id="edit-saas-correo-notificaciones" placeholder="ej. mistercarssv@gmail.com" value="${workshop.correo_notificaciones || workshop.correo || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;" title="Correo al que los clientes responderán cuando reciban DTEs">
                                 </div>
                                 <div class="form-group">
                                     <label>Teléfono</label>
                                     <input type="text" id="edit-saas-telefono" required value="${workshop.telefono || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                                 </div>
                             </div>

                            <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem;">
                                <div class="form-group">
                                    <label>Tipo Persona</label>
                                    <select id="edit-saas-tipo-persona" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px;">
                                        <option value="Natural" ${workshop.tipo_persona === 'Natural' ? 'selected' : ''}>Natural</option>
                                        <option value="Jurídica" ${workshop.tipo_persona === 'Jurídica' ? 'selected' : ''}>Jurídica</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label>Clasificación</label>
                                    <select id="edit-saas-clasificacion" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px;">
                                        <option value="Otros" ${workshop.clasificacion_tributaria === 'Otros' ? 'selected' : ''}>Otros</option>
                                        <option value="Pequeño contribuyente" ${workshop.clasificacion_tributaria === 'Pequeño contribuyente' ? 'selected' : ''}>Pequeño contribuyente</option>
                                        <option value="Mediano contribuyente" ${workshop.clasificacion_tributaria === 'Mediano contribuyente' ? 'selected' : ''}>Mediano contribuyente</option>
                                        <option value="Gran contribuyente" ${workshop.clasificacion_tributaria === 'Gran contribuyente' ? 'selected' : ''}>Gran contribuyente</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label>¿Sujeto Excluido?</label>
                                    <select id="edit-saas-sujeto-excluido" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px;">
                                        <option value="No" ${workshop.sujeto_excluido === 'No' ? 'selected' : ''}>No</option>
                                        <option value="Sí" ${workshop.sujeto_excluido === 'Sí' ? 'selected' : ''}>Sí</option>
                                    </select>
                                </div>
                            </div>

                            <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem;">
                                <div class="form-group">
                                    <label>Tipo Documento</label>
                                    <select id="edit-saas-tipo-doc" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px;">
                                        <option value="NIT" ${workshop.tipo_documento === 'NIT' ? 'selected' : ''}>NIT</option>
                                        <option value="DUI" ${workshop.tipo_documento === 'DUI' ? 'selected' : ''}>DUI</option>
                                        <option value="Pasaporte" ${workshop.tipo_documento === 'Pasaporte' ? 'selected' : ''}>Pasaporte</option>
                                        <option value="Carnet de Extranjería" ${workshop.tipo_documento === 'Carnet de Extranjería' ? 'selected' : ''}>Carnet</option>
                                        <option value="Otro" ${workshop.tipo_documento === 'Otro' ? 'selected' : ''}>Otro</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label>N° Documento</label>
                                    <input type="text" id="edit-saas-num-doc" required value="${workshop.num_documento || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                                </div>
                                <div class="form-group">
                                    <label>Registro NRC</label>
                                    <input type="text" id="edit-saas-nrc" required value="${workshop.nrc || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                                </div>
                            </div>

                            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                                <div class="form-group">
                                    <label>Giro / Actividad Económica</label>
                                    <select id="edit-saas-giro" required style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px; width:100%;">
                                        ${safe(getGirosOptionsHtml(workshop.actividad_economica || workshop.giro))}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label>País</label>
                                    <select id="edit-saas-pais" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px;">
                                        <option value="El Salvador" selected>El Salvador</option>
                                    </select>
                                </div>
                            </div>

                            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                                <div class="form-group">
                                    <label>Departamento</label>
                                    <select id="edit-saas-departamento" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px;">
                                        <option value="Ahuachapán" ${workshop.departamento === 'Ahuachapán' ? 'selected' : ''}>Ahuachapán</option>
                                        <option value="Cabañas" ${workshop.departamento === 'Cabañas' ? 'selected' : ''}>Cabañas</option>
                                        <option value="Chalatenango" ${workshop.departamento === 'Chalatenango' ? 'selected' : ''}>Chalatenango</option>
                                        <option value="Cuscatlán" ${workshop.departamento === 'Cuscatlán' ? 'selected' : ''}>Cuscatlán</option>
                                        <option value="La Libertad" ${workshop.departamento === 'La Libertad' ? 'selected' : ''}>La Libertad</option>
                                        <option value="La Paz" ${workshop.departamento === 'La Paz' ? 'selected' : ''}>La Paz</option>
                                        <option value="La Unión" ${workshop.departamento === 'La Unión' ? 'selected' : ''}>La Unión</option>
                                        <option value="Morazán" ${workshop.departamento === 'Morazán' ? 'selected' : ''}>Morazán</option>
                                        <option value="San Miguel" ${workshop.departamento === 'San Miguel' ? 'selected' : ''}>San Miguel</option>
                                        <option value="San Salvador" ${workshop.departamento === 'San Salvador' ? 'selected' : ''}>San Salvador</option>
                                        <option value="San Vicente" ${workshop.departamento === 'San Vicente' ? 'selected' : ''}>San Vicente</option>
                                        <option value="Santa Ana" ${workshop.departamento === 'Santa Ana' ? 'selected' : ''}>Santa Ana</option>
                                        <option value="Sonsonate" ${workshop.departamento === 'Sonsonate' ? 'selected' : ''}>Sonsonate</option>
                                        <option value="Usulután" ${workshop.departamento === 'Usulután' ? 'selected' : ''}>Usulután</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label>Municipio</label>
                                    <select id="edit-saas-municipio" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px;">
                                        <!-- Cargado dinámicamente -->
                                    </select>
                                </div>
                            </div>

                            <div class="form-group">
                                <label>Dirección del Taller</label>
                                <input type="text" id="edit-saas-direccion" required value="${workshop.direccion || ''}" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                            </div>
                            
                            <div class="form-group">
                                <label>Logotipo del Taller (Opcional)</label>
                                <input type="file" id="edit-saas-logo" accept="image/*" style="padding:0.4rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; font-size:0.8rem; width:100%;">
                                <div id="detail-logo-preview-container" style="${workshop.logo ? 'display:block;' : 'display:none;'} margin-top:0.75rem;">
                                    <span style="font-size:0.7rem; color:var(--text-secondary); display:block; margin-bottom:0.25rem;">Vista Previa del Logotipo:</span>
                                    <img id="detail-logo-preview" src="${workshop.logo || ''}" style="max-height:60px; max-width:150px; object-fit:contain; border:1px solid var(--border-color); border-radius:4px; padding:4px; background:white;" />
                                </div>
                            </div>

                            <button type="submit" class="btn btn-primary" style="padding:0.6rem; font-size:0.85rem; font-weight:700; margin-top:0.5rem;"><i class="fa-solid fa-save"></i> Guardar Cambios del Taller</button>
                        </form>
                    </div>
                </div>
            `;
        } else if (detailsTab === 'payments') {
            // Historial de Cuotas Tab
            let paymentsTableHtml = '';
            if (wsPayments.length === 0) {
                paymentsTableHtml = `
                    <div style="text-align:center; padding:3rem; color:var(--text-secondary);">
                        <div style="font-size:2.5rem; margin-bottom:1rem; opacity:0.4;"><i class="fa-solid fa-receipt"></i></div>
                        <p style="font-size:0.9rem;">No hay pagos registrados para este taller.</p>
                    </div>
                `;
            } else {
                paymentsTableHtml = `
                    <div class="table-container">
                        <table style="font-size:0.85rem;">
                            <thead>
                                <tr>
                                    <th>Fecha</th>
                                    <th>Recibo ID</th>
                                    <th>Factura</th>
                                    <th>Método</th>
                                    <th>Monto</th>
                                    <th>Acción</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${safe(wsPayments.map(p => {
                                    const pDate = new Date(p.fecha).toLocaleDateString();
                                    return `
                                        <tr>
                                            <td>${pDate}</td>
                                            <td><code style="color:var(--primary); font-weight:bold;">${p.id}</code></td>
                                            <td>${p.factura || 'N/A'}</td>
                                            <td>${p.metodo || 'Efectivo'}</td>
                                            <td><strong>$${Number(p.monto).toFixed(2)}</strong></td>
                                            <td>
                                                <button class="btn btn-secondary btn-view-receipt-detail" data-id="${p.id}" style="padding:2px 8px; font-size:0.7rem;"><i class="fa-solid fa-file-invoice"></i> Recibo</button>
                                            </td>
                                        </tr>
                                    `;
                                }).join(''))}
                            </tbody>
                        </table>
                    </div>
                `;
            }

            tabBodyHtml = `
                <div style="display:grid; grid-template-columns: 2fr 1fr; gap:1.5rem; align-items: start;">
                    <!-- Columna Izquierda: Tabla de Historial -->
                    <div class="glass-card" style="padding:1.5rem; border:1px solid var(--border-color); background:rgba(255,255,255,0.01);">
                        <h4 style="font-family:'Outfit', sans-serif; font-size:1.05rem; color:var(--primary); margin-bottom:1.25rem; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem; font-weight:700;"><i class="fa-solid fa-list-check"></i> Registro de Pagos Recibidos</h4>
                        ${safe(paymentsTableHtml)}
                    </div>

                    <!-- Columna Derecha: Registrar Pago Manual -->
                    <div class="glass-card" style="padding:1.25rem; border:1px solid var(--border-color); background:rgba(255,255,255,0.02);">
                        <h4 style="font-family:'Outfit', sans-serif; font-size:0.95rem; color:var(--primary); margin-bottom:1rem; border-bottom:1px solid var(--border-color); padding-bottom:0.4rem; font-weight:700;"><i class="fa-solid fa-dollar-sign"></i> Cobrar Cuota Manual</h4>
                        <form id="saas-detail-pay-form" style="display:flex; flex-direction:column; gap:0.8rem;">
                            <div class="form-group">
                                <label style="font-size:0.75rem; margin-bottom:0.25rem;">Monto Recibido ($)</label>
                                <input type="number" step="0.01" id="pay-form-monto" required value="${workshop.precio_mensual || 75.00}" style="padding:0.4rem; font-size:0.8rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:32px; width:100%;">
                            </div>
                            <div class="form-group">
                                <label style="font-size:0.75rem; margin-bottom:0.25rem;">Fecha del Cobro</label>
                                <input type="date" id="pay-form-fecha" required value="${new Date().toISOString().split('T')[0]}" style="padding:0.4rem; font-size:0.8rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:32px; width:100%;">
                            </div>
                            <div class="form-group">
                                <label style="font-size:0.75rem; margin-bottom:0.25rem;">Método de Pago</label>
                                <select id="pay-form-metodo" style="padding:0.4rem; font-size:0.8rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:32px; width:100%;">
                                    <option value="Efectivo" selected>Efectivo</option>
                                    <option value="Tarjeta de Crédito">Tarjeta de Crédito</option>
                                    <option value="Transferencia Bancaria">Transferencia Bancaria</option>
                                    <option value="Cheque">Cheque</option>
                                    <option value="Bitcoin (Chivo/Otros)">Bitcoin</option>
                                    <option value="Wompi Pago Automático">Wompi Recurrente</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label style="font-size:0.75rem; margin-bottom:0.25rem;">N° Documento / Factura (Opcional)</label>
                                <input type="text" id="pay-form-factura" placeholder="Ej: DTE-12345" style="padding:0.4rem; font-size:0.8rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:32px; width:100%;">
                            </div>
                            <button type="submit" class="btn btn-primary" style="padding:0.5rem; font-size:0.8rem; margin-top:0.25rem; font-weight:700;"><i class="fa-solid fa-circle-check"></i> Registrar Pago y Habilitar</button>
                        </form>
                    </div>
                </div>
            `;
        } else if (detailsTab === 'billing') {
            // Facturación & Wompi Tab
            const dte = workshop.dte_config || {
                apiKey: '',
                ambiente: '00',
                mhCode: '0001',
                posNumber: '1',
                backendUrl: ''
            };

            tabBodyHtml = `
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1.5rem; align-items: start;">
                    <!-- Columna Izquierda: Configuración DTE -->
                    <div class="glass-card" style="padding:1.5rem; border:1px solid var(--border-color); background:rgba(255,255,255,0.01);">
                        <h4 style="font-family:'Outfit', sans-serif; font-size:1.05rem; color:var(--primary); margin-bottom:1.25rem; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem; font-weight:700;"><i class="fa-solid fa-file-invoice"></i> Configuración Factura Llama (DTE)</h4>
                        <form id="saas-detail-dte-form" style="display:flex; flex-direction:column; gap:1rem;">
                            <div class="form-group">
                                <label>Factura Llama API Key (Private Key)</label>
                                <input type="text" id="detail-dte-apikey" value="${dte.apiKey || ''}" placeholder="sk_live_... o sk_test_..." style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px; width:100%;">
                            </div>
                            <div class="form-group">
                                <label>URL de Servidor Backend / Proxy (Opcional - Usar Global si vacío)</label>
                                <input type="text" id="detail-dte-backendurl" value="${dte.backendUrl || ''}" placeholder="https://mecanic-os-backend.onrender.com" style="padding:0.5rem; font-size:0.85rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:34px; width:100%;">
                            </div>
                            <div style="display:flex; gap:0.75rem; margin-top:0.5rem;">
                                <button type="submit" class="btn btn-primary" style="flex:1; padding:0.5rem; font-size:0.8rem; font-weight:700;"><i class="fa-solid fa-save"></i> Guardar DTE</button>
                                <button type="button" id="btn-test-dte-conn" class="btn btn-secondary" style="flex:1; padding:0.5rem; font-size:0.8rem; color:var(--cyan); border-color:var(--cyan);"><i class="fa-solid fa-plug"></i> Probar Conexión</button>
                            </div>
                        </form>
                    </div>

                    <!-- Columna Derecha: Integración Wompi -->
                    <div class="glass-card" style="padding:1.5rem; border:1px solid var(--border-color); background:rgba(255,255,255,0.01);">
                        <h4 style="font-family:'Outfit', sans-serif; font-size:1.05rem; color:var(--primary); margin-bottom:1.25rem; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem; font-weight:700;"><i class="fa-solid fa-money-bill-transfer"></i> Enlace de Suscripción Wompi SV</h4>
                        <div style="display:flex; flex-direction:column; gap:1.25rem;">
                            ${safe(workshop.idEnlace ? `
                                <div style="background:rgba(46, 204, 113, 0.08); border:1px solid rgba(46, 204, 113, 0.2); padding:1rem; border-radius:8px;">
                                    <div style="display:flex; align-items:center; gap:0.5rem; margin-bottom:0.5rem; color:#2ecc71;">
                                        <i class="fa-solid fa-circle-check"></i>
                                        <strong style="font-size:0.9rem;">Enlace Vinculado Activo</strong>
                                    </div>
                                    <span style="font-size:0.75rem; color:var(--text-secondary); display:block; word-break:break-all; margin-bottom:0.5rem;">
                                        ID Enlace: <code>${workshop.idEnlace}</code>
                                    </span>
                                    <a href="${workshop.urlEnlace}" target="_blank" class="btn btn-secondary" style="padding:0.4rem; font-size:0.75rem; text-align:center; display:block; text-decoration:none; color:var(--text-primary);"><i class="fa-solid fa-external-link"></i> Abrir Enlace de Pago Wompi</a>
                                </div>
                                <div style="display:flex; gap:0.75rem;">
                                    <button id="btn-wompi-check-detail" class="btn btn-secondary" style="flex:1; padding:0.45rem; font-size:0.75rem; color:var(--info); border-color:var(--info);"><i class="fa-solid fa-sync"></i> Verificar Estado</button>
                                    <button id="btn-wompi-cancel-detail" class="btn btn-secondary" style="flex:1; padding:0.45rem; font-size:0.75rem; color:var(--danger); border-color:var(--danger);"><i class="fa-solid fa-ban"></i> Desactivar Enlace</button>
                                </div>
                            ` : `
                                <div style="background:rgba(255,255,255,0.02); border:1px solid var(--border-color); padding:1rem; border-radius:8px; text-align:center; color:var(--text-secondary);">
                                    <i class="fa-solid fa-unlink" style="font-size:1.5rem; margin-bottom:0.5rem; opacity:0.5;"></i>
                                    <p style="font-size:0.8rem; margin:0;">Este taller no tiene un enlace de cobro Wompi vinculado.</p>
                                </div>
                                <form id="saas-detail-wompi-form" style="display:flex; flex-direction:column; gap:0.85rem; border-top:1px solid var(--border-color); padding-top:1rem;">
                                    <div class="form-group">
                                        <label style="font-size:0.75rem; margin-bottom:0.25rem;">Vincular ID de Enlace Manualmente (ID de Enlace Wompi)</label>
                                        <input type="text" id="wompi-manual-id" placeholder="Ej: 108AADAS-C9C7-..." style="padding:0.4rem; font-size:0.8rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:32px; width:100%;">
                                    </div>
                                    <button type="submit" class="btn btn-secondary" style="padding:0.45rem; font-size:0.75rem; font-weight:700;"><i class="fa-solid fa-link"></i> Vincular Enlace</button>
                                </form>
                            `)}
                        </div>
                    </div>
                </div>
            `;
        }

        container.innerHTML = html`
            <div style="width: 100%; max-width: 1400px; margin: 1rem auto; padding: 2rem; background: var(--bg-sidebar); border: 1px solid var(--border-color); border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,0.3); box-sizing: border-box;">
                <!-- Header del Expediente -->
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; border-bottom:1px solid var(--border-color); padding-bottom:1.25rem;">
                    <div>
                        <div style="display:flex; align-items:center; gap:0.75rem;">
                            ${safe(workshop.logo ? `<img src="${workshop.logo}" style="max-height:45px; max-width:100px; object-fit:contain; border-radius:4px; padding:2px; background:white;" />` : `<div style="font-size: 1.8rem; color: var(--primary);"><i class="fa-solid fa-gears"></i></div>`)}
                            <div>
                                <h2 style="font-family:'Outfit', sans-serif; font-size:1.6rem; font-weight:800; color:var(--text-primary); margin:0;">${workshop.nombre}</h2>
                                <p style="color:var(--text-secondary); font-size:0.85rem; margin:0; margin-top:0.15rem;">Expediente del Taller: <code style="color:var(--primary);">${workshop.id}</code></p>
                            </div>
                        </div>
                    </div>
                    <button onclick="window.saasCloseForm()" style="background:none; border:none; color:var(--text-secondary); font-size:1.75rem; cursor:pointer;">&times;</button>
                </div>
                
                <!-- Barra de Pestañas Internas -->
                <div class="saas-tabs-container" style="margin-bottom:1.5rem; display:flex; gap:0.5rem; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem;">
                    <button class="saas-tab-btn ${detailsTab === 'plan' ? 'active' : ''}" onclick="window.switchSaasDetailsTab('plan')"><i class="fa-solid fa-id-card"></i> Plan & Datos del Taller</button>
                    <button class="saas-tab-btn ${detailsTab === 'payments' ? 'active' : ''}" onclick="window.switchSaasDetailsTab('payments')"><i class="fa-solid fa-receipt"></i> Historial de Cuotas (${wsPayments.length})</button>
                    <button class="saas-tab-btn ${detailsTab === 'billing' ? 'active' : ''}" onclick="window.switchSaasDetailsTab('billing')"><i class="fa-solid fa-file-invoice-dollar"></i> Facturación & Wompi</button>
                </div>
                
                <!-- Cuerpo de la Pestaña Activa -->
                <div style="min-height:350px;">
                    ${safe(tabBodyHtml)}
                </div>
            </div>
        `;

        // Event Bindings for Workshop Details View
        if (detailsTab === 'plan') {
            setTimeout(() => {
                setupMunicipiosSelect('edit-saas-departamento', 'edit-saas-municipio', workshop.municipio);

                // Logo file upload handler
                const logoInput = document.getElementById('edit-saas-logo');
                if (logoInput) {
                    logoInput.addEventListener('change', (e) => {
                        const file = e.target.files[0];
                        if (file) {
                            const reader = new FileReader();
                            reader.onload = (readerEvent) => {
                                const base64 = readerEvent.target.result;
                                window.saasSelectedLogoBase64 = base64;
                                const previewImg = document.getElementById('detail-logo-preview');
                                const previewContainer = document.getElementById('detail-logo-preview-container');
                                if (previewImg && previewContainer) {
                                    previewImg.src = base64;
                                    previewContainer.style.display = 'block';
                                }
                            };
                            reader.readAsDataURL(file);
                        }
                    });
                }

                // Copy Pay Link
                const copyPayBtn = document.querySelector('.btn-copy-pay-link-detail');
                if (copyPayBtn) {
                    copyPayBtn.addEventListener('click', () => {
                        const payUrl = window.location.origin + window.location.pathname + '#pago-suscripcion?id=' + id;
                        navigator.clipboard.writeText(payUrl).then(() => {
                            showToast("¡Enlace de pago copiado al portapapeles!", "success");
                        }).catch(() => {
                            showToast("Error al copiar enlace", "error");
                        });
                    });
                }

                // Auto update price on plan dropdown change
                const detailPlanSelect = document.getElementById('detail-saas-plan');
                const detailPriceInput = document.getElementById('detail-saas-price');
                if (detailPlanSelect && detailPriceInput) {
                    detailPlanSelect.addEventListener('change', () => {
                        if (detailPlanSelect.value === 'Licencia Mensual') {
                            detailPriceInput.value = '50.00';
                        } else if (detailPlanSelect.value === 'Licencia Vitalicia') {
                            detailPriceInput.value = '19.99';
                        }
                    });
                }

                // Membership adjust form submit
                const planForm = document.getElementById('saas-detail-plan-form');
                if (planForm) {
                    planForm.addEventListener('submit', (e) => {
                        e.preventDefault();
                        const planVal = document.getElementById('detail-saas-plan').value;
                        const priceVal = parseFloat(document.getElementById('detail-saas-price').value);
                        const statusVal = document.getElementById('detail-saas-status')?.value || workshop.suscripcion_status || 'activo';
                        const nextPayVal = document.getElementById('detail-saas-next-pay').value;
                        const hasRepuestos = document.getElementById('detail-saas-features-repuestos').checked;
                        const hasPreciosIva = document.getElementById('detail-saas-features-precios-iva').checked;
                        const hasDteObs = document.getElementById('detail-saas-features-dte-obs').checked;

                        workshop.plan = planVal;
                        workshop.precio_mensual = priceVal;
                        workshop.suscripcion_status = statusVal;
                        workshop.proximo_pago = nextPayVal ? new Date(nextPayVal + 'T12:00:00').getTime() : null;
                        
                        workshop.features = workshop.features || {};
                        workshop.features.habilitar_repuestos_cliente = hasRepuestos;
                        workshop.features.precios_con_iva = hasPreciosIva;
                        workshop.features.dte_obs_correlativo_equipo = hasDteObs;

                        if (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.id === id) {
                            db.saas_state.workshopData = workshop;
                            db.saas_state.status = statusVal === 'suspendido' ? 'suspended' : 'active';
                        }

                        dataService.saas.updateRequestStatus(id, workshop.status, workshop)
                            .then(() => {
                                saveDatabase(db);
                                showToast("Membresía del taller actualizada con éxito.", "success");
                                renderAdminSolicitudes(container);
                            })
                            .catch(err => {
                                console.error(err);
                                showToast("Error al guardar membresía: " + err.message, "error");
                            });
                    });
                }

                // General details form submit
                const genForm = document.getElementById('saas-detail-general-form');
                if (genForm) {
                    genForm.addEventListener('submit', (e) => {
                        e.preventDefault();
                        workshop.nombre = document.getElementById('edit-saas-nombre').value;
                        workshop.alias = document.getElementById('edit-saas-alias').value;
                        workshop.nombre_comercial = document.getElementById('edit-saas-nombre-comercial').value;
                        workshop.propietario = document.getElementById('edit-saas-propietario').value;
                        workshop.correo = document.getElementById('edit-saas-correo').value;
                        workshop.correo_notificaciones = document.getElementById('edit-saas-correo-notificaciones')?.value || workshop.correo;
                        workshop.telefono = document.getElementById('edit-saas-telefono').value;
                        workshop.tipo_persona = document.getElementById('edit-saas-tipo-persona').value;
                        workshop.clasificacion_tributaria = document.getElementById('edit-saas-clasificacion').value;
                        workshop.sujeto_excluido = document.getElementById('edit-saas-sujeto-excluido').value;
                        workshop.tipo_documento = document.getElementById('edit-saas-tipo-doc').value;
                        workshop.num_documento = document.getElementById('edit-saas-num-doc').value;
                        workshop.nrc = document.getElementById('edit-saas-nrc').value;
                        
                        const giroEl = document.getElementById('edit-saas-giro');
                        workshop.actividad_economica = giroEl.value;
                        workshop.giro = giroEl.options[giroEl.selectedIndex].getAttribute('data-desc') || giroEl.value;
                        
                        workshop.pais = document.getElementById('edit-saas-pais').value;
                        workshop.departamento = document.getElementById('edit-saas-departamento').value;
                        workshop.municipio = document.getElementById('edit-saas-municipio').value;
                        workshop.direccion = document.getElementById('edit-saas-direccion').value;

                        if (window.saasSelectedLogoBase64) {
                            workshop.logo = window.saasSelectedLogoBase64;
                        }

                        if (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.id === id) {
                            db.saas_state.workshopData = workshop;
                        }

                        dataService.saas.updateRequestStatus(id, workshop.status, workshop)
                            .then(() => {
                                saveDatabase(db);
                                showToast("Datos generales y fiscales actualizados con éxito.", "success");
                                renderAdminSolicitudes(container);
                            })
                            .catch(err => {
                                console.error(err);
                                showToast("Error al guardar datos generales: " + err.message, "error");
                            });
                    });
                }
            }, 50);
        }

        if (detailsTab === 'payments') {
            setTimeout(() => {
                // Receipt detail button clicks
                document.querySelectorAll('.btn-view-receipt-detail').forEach(btn => {
                    btn.addEventListener('click', () => {
                        window.saasViewReceiptPaymentId = btn.getAttribute('data-id');
                        renderAdminSolicitudes(container);
                    });
                });

                // Pay manual submit
                const payForm = document.getElementById('saas-detail-pay-form');
                if (payForm) {
                    payForm.addEventListener('submit', (e) => {
                        e.preventDefault();
                        const monto = parseFloat(document.getElementById('pay-form-monto').value);
                        const fechaInput = document.getElementById('pay-form-fecha').value;
                        const fecha = new Date(fechaInput + 'T12:00:00').getTime();
                        const metodo = document.getElementById('pay-form-metodo').value;
                        const factura = document.getElementById('pay-form-factura').value.trim() || 'N/A';

                        const newPayment = {
                            id: 'PAY-' + Date.now().toString().slice(-4),
                            workshopId: id,
                            workshopName: workshop.nombre,
                            plan: workshop.plan,
                            monto: monto,
                            fecha: fecha,
                            factura: factura,
                            metodo: metodo,
                            estado: 'completado'
                        };

                        db.saas_payments.push(newPayment);

                        // Extend subscription for 30 days
                        workshop.proximo_pago = Date.now() + 30 * 24 * 60 * 60 * 1000;
                        workshop.suscripcion_status = 'activo';

                        if (db.saas_state.workshopData && db.saas_state.workshopData.id === id) {
                            db.saas_state.workshopData.proximo_pago = workshop.proximo_pago;
                            db.saas_state.workshopData.suscripcion_status = 'activo';
                            db.saas_state.status = 'active';
                        }

                        dataService.saas.updateRequestStatus(id, workshop.status, workshop)
                            .then(() => {
                                saveDatabase(db);
                                if (typeof window !== 'undefined' && typeof window.emitSubscriptionDTE === 'function') {
                                    window.emitSubscriptionDTE(newPayment, workshop);
                                }
                                showToast("Pago registrado con éxito y vigencia extendida.", "success");
                                renderAdminSolicitudes(container);
                            })
                            .catch(err => {
                                console.error(err);
                                showToast("Error al registrar pago manual: " + err.message, "error");
                            });
                    });
                }
            }, 50);
        }

        if (detailsTab === 'billing') {
            setTimeout(() => {
                // API Key / DTE form submit
                const dteForm = document.getElementById('saas-detail-dte-form');
                if (dteForm) {
                    dteForm.addEventListener('submit', (e) => {
                        e.preventDefault();
                        const apiKey = document.getElementById('detail-dte-apikey').value.trim();
                        const backendUrl = document.getElementById('detail-dte-backendurl').value.trim();

                        workshop.dte_config = {
                            apiKey,
                            ambiente: apiKey.startsWith('live_') ? '01' : '00',
                            mhCode: '0001',
                            posNumber: '1',
                            backendUrl
                        };

                        if (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.id === id) {
                            db.saas_state.workshopData = workshop;
                        }

                        dataService.saas.updateRequestStatus(id, workshop.status, workshop)
                            .then(() => {
                                saveDatabase(db);
                                showToast("Configuración DTE guardada.", "success");
                                renderAdminSolicitudes(container);
                            })
                            .catch(err => {
                                console.error(err);
                                showToast("Error al guardar DTE: " + err.message, "error");
                            });
                    });
                }

                // Test API connection
                const testDteBtn = document.getElementById('btn-test-dte-conn');
                if (testDteBtn) {
                    testDteBtn.addEventListener('click', () => {
                        const apiKey = document.getElementById('detail-dte-apikey').value.trim();
                        const customBackendUrl = document.getElementById('detail-dte-backendurl').value.trim();
                        if (!apiKey) {
                            showToast("Ingrese la API Key para realizar la prueba.", "warning");
                            return;
                        }

                        testDteBtn.disabled = true;
                        const origText = testDteBtn.innerHTML;
                        testDteBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Conectando...';

                        const backendUrl = customBackendUrl || getBackendUrl(db);
                        fetch(`${backendUrl}/api/dte/test-connection`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ apiKey, workshopId: id })
                        })
                        .then(res => res.json())
                        .then(data => {
                            testDteBtn.disabled = false;
                            testDteBtn.innerHTML = origText;
                            saveDteLogToFirestore(
                                "Prueba Conexión",
                                id || 'desconocido',
                                "prueba",
                                { apiKey },
                                data.success ? 200 : 400,
                                data,
                                `${backendUrl}/api/dte/test-connection`
                            );
                            if (data.success) {
                                showToast(data.message, "success");
                            } else {
                                showToast("Falla: " + data.message, "error");
                            }
                        })
                        .catch(err => {
                            testDteBtn.disabled = false;
                            testDteBtn.innerHTML = origText;
                            console.error(err);
                            saveDteLogToFirestore(
                                "Prueba Conexión (Fallo)",
                                id || 'desconocido',
                                "prueba",
                                { apiKey },
                                500,
                                { error: err.message },
                                `${backendUrl}/api/dte/test-connection`
                            );
                            showToast("Error de conexión al probar API.", "error");
                        });
                    });
                }

                // Verification Wompi SV
                const wompiCheckBtn = document.getElementById('btn-wompi-check-detail');
                if (wompiCheckBtn) {
                    wompiCheckBtn.addEventListener('click', () => {
                        const idEnlace = workshop.idEnlace;
                        if (idEnlace) {
                            wompiCheckBtn.disabled = true;
                            const origText = wompiCheckBtn.innerHTML;
                            wompiCheckBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando...';

                            const backendUrl = (workshop.dte_config && workshop.dte_config.backendUrl) || getBackendUrl(db);
                            fetch(`${backendUrl}/api/wompi/check-subscription`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ idEnlace, wompiConfig: saasConfig.wompi })
                            })
                            .then(res => res.json())
                            .then(data => {
                                wompiCheckBtn.disabled = false;
                                wompiCheckBtn.innerHTML = origText;
                                if (data.success) {
                                    if (data.subscribed) {
                                        showToast("Suscripción confirmada en Wompi (Afiliación activa)", "success");
                                        if (workshop.suscripcion_status !== 'activo') {
                                            workshop.suscripcion_status = 'activo';
                                            dataService.saas.updateRequestStatus(id, workshop.status, { suscripcion_status: 'activo' }).then(() => {
                                                saveDatabase(db);
                                                renderAdminSolicitudes(container);
                                            });
                                        }
                                    } else {
                                        showToast("No se encontraron afiliaciones en Wompi para este enlace.", "warning");
                                    }
                                } else {
                                    showToast(`Error al consultar Wompi: ${data.message || 'Error'}`, "error");
                                }
                            })
                            .catch(err => {
                                wompiCheckBtn.disabled = false;
                                wompiCheckBtn.innerHTML = origText;
                                console.error(err);
                                showToast("Error de conexión al verificar enlace.", "error");
                            });
                        }
                    });
                }

                // Deactivate Wompi SV Link
                const wompiCancelBtn = document.getElementById('btn-wompi-cancel-detail');
                if (wompiCancelBtn) {
                    wompiCancelBtn.addEventListener('click', () => {
                        const idEnlace = workshop.idEnlace;
                        if (idEnlace) {
                            if (confirm(`¿Está seguro de que desea DESACTIVAR la suscripción recurrente en Wompi para ${workshop.nombre}?\nEsto detendrá los cobros automáticos.`)) {
                                wompiCancelBtn.disabled = true;
                                const origText = wompiCancelBtn.innerHTML;
                                wompiCancelBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Desactivando...';

                                const backendUrl = (workshop.dte_config && workshop.dte_config.backendUrl) || getBackendUrl(db);
                                fetch(`${backendUrl}/api/wompi/deactivate-link`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ idEnlace, wompiConfig: saasConfig.wompi })
                                })
                                .then(res => res.json())
                                .then(data => {
                                    wompiCancelBtn.disabled = false;
                                    wompiCancelBtn.innerHTML = origText;
                                    if (data.success) {
                                        showToast("Enlace de cobro recurrente desactivado en Wompi.", "success");
                                        workshop.suscripcion_status = 'suspendido';
                                        delete workshop.idEnlace;
                                        delete workshop.urlEnlace;
                                        dataService.saas.updateRequestStatus(id, 'suspendido', { 
                                            suscripcion_status: 'suspendido',
                                            idEnlace: null,
                                            urlEnlace: null
                                        }).then(() => {
                                            saveDatabase(db);
                                            renderAdminSolicitudes(container);
                                        });
                                    } else {
                                        showToast(`Error al desactivar Wompi: ${data.message || 'Error'}`, "error");
                                    }
                                })
                                .catch(err => {
                                    wompiCancelBtn.disabled = false;
                                    wompiCancelBtn.innerHTML = origText;
                                    console.error(err);
                                    showToast("Error de conexión al cancelar Wompi.", "error");
                                });
                            }
                        }
                    });
                }

                // Link Wompi manual
                const wompiForm = document.getElementById('saas-detail-wompi-form');
                if (wompiForm) {
                    wompiForm.addEventListener('submit', (e) => {
                        e.preventDefault();
                        const idLinkVal = document.getElementById('wompi-manual-id').value.trim();
                        if (!idLinkVal) {
                            showToast("Por favor ingrese un ID de enlace válido.", "warning");
                            return;
                        }

                        workshop.idEnlace = idLinkVal;
                        workshop.urlEnlace = `https://cargosautomaticos.wompi.sv/EnlaceSuscripcion?IdSupplierService=${idLinkVal}&IdSupplier=${saasConfig.wompi ? saasConfig.wompi.clientId : ''}`;

                        dataService.saas.updateRequestStatus(id, workshop.status, {
                            idEnlace: workshop.idEnlace,
                            urlEnlace: workshop.urlEnlace
                        }).then(() => {
                            saveDatabase(db);
                            showToast("Enlace Wompi vinculado manualmente con éxito.", "success");
                            renderAdminSolicitudes(container);
                        }).catch(err => {
                            console.error(err);
                            showToast("Error al guardar enlace: " + err.message, "error");
                        });
                    });
                }
            }, 50);
        }

        return;
    }

    if (window.saasAddWorkshopForm) {
        const plans = db.saas_plans || [];
        window.saasSelectedLogoBase64 = ''; // Reset
        
        container.innerHTML = html`
            <div style="max-width:700px; margin:3rem auto; padding:2.5rem; background: var(--bg-sidebar); border: 1px solid var(--border-color); border-radius: 8px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; border-bottom:1px solid var(--border-color); padding-bottom:1rem;">
                    <div>
                        <h2 style="font-family:'Outfit', sans-serif; font-size:1.5rem; font-weight:700; color:var(--text-primary);"><i class="fa-solid fa-square-plus" style="color:var(--primary);"></i> Registrar Taller Manualmente</h2>
                        <p style="color:var(--text-secondary); font-size:0.85rem; margin-top:0.25rem;">Añade una nueva cuenta de taller con campos tributarios de FacturaLlama</p>
                    </div>
                    <button onclick="window.saasCloseForm()" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                </div>
                
                <form id="saas-manual-register-form" style="display:flex; flex-direction:column; gap:1.25rem;">
                    <!-- Datos Generales -->
                    <h3 style="font-size:1rem; color:var(--primary); margin:0; font-weight:600; border-left:3px solid var(--primary); padding-left:0.5rem;">Datos Generales</h3>
                    <div class="form-group">
                        <label>Nombre o Razón Social</label>
                        <input type="text" id="man-taller-nombre" required placeholder="Ej: Taller Automotriz San José S.A. de C.V." style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Alias del Taller</label>
                            <input type="text" id="man-taller-alias" required placeholder="Ej: Automotriz San José" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>Nombre Comercial</label>
                            <input type="text" id="man-taller-nombre-comercial" required placeholder="Ej: Taller San José" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Correo Electrónico</label>
                            <input type="email" id="man-taller-correo" required placeholder="contacto@taller.com" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>Teléfono</label>
                            <input type="text" id="man-taller-telefono" required placeholder="2222-2222" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Tipo Persona</label>
                            <select id="man-taller-tipo-persona" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                <option value="Natural">Natural</option>
                                <option value="Jurídica" selected>Jurídica</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Clasificación Tributaria</label>
                            <select id="man-taller-clasificacion" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                <option value="Otros" selected>Otros</option>
                                <option value="Pequeño contribuyente">Pequeño contribuyente</option>
                                <option value="Mediano contribuyente">Mediano contribuyente</option>
                                <option value="Gran contribuyente">Gran contribuyente</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>¿Es sujeto excluido?</label>
                            <select id="man-taller-sujeto-excluido" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                <option value="No" selected>No</option>
                                <option value="Sí">Sí</option>
                            </select>
                        </div>
                    </div>

                    <!-- Datos Fiscales -->
                    <h3 style="font-size:1rem; color:var(--primary); margin:0; font-weight:600; border-left:3px solid var(--primary); padding-left:0.5rem; margin-top:0.5rem;">Datos Fiscales</h3>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Tipo Documento</label>
                            <select id="man-taller-tipo-doc" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                <option value="NIT" selected>NIT</option>
                                <option value="DUI">DUI</option>
                                <option value="Pasaporte">Pasaporte</option>
                                <option value="Carnet de Extranjería">Carnet de Extranjería</option>
                                <option value="Otro">Otro</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Número Documento</label>
                            <input type="text" id="man-taller-num-doc" required placeholder="0614-111111-101-1" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>NRC</label>
                            <input type="text" id="man-taller-nrc" required placeholder="123456-7" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>Giro / Actividad Económica</label>
                            <select id="man-taller-giro" required style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px; width: 100%;">
                                ${safe(getGirosOptionsHtml())}
                            </select>
                        </div>
                    </div>

                    <!-- Dirección -->
                    <h3 style="font-size:1rem; color:var(--primary); margin:0; font-weight:600; border-left:3px solid var(--primary); padding-left:0.5rem; margin-top:0.5rem;">Dirección</h3>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>País</label>
                            <select id="man-taller-pais" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                <option value="El Salvador" selected>El Salvador</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Departamento</label>
                            <select id="man-taller-departamento" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                <option value="Ahuachapán">Ahuachapán</option>
                                <option value="Cabañas">Cabañas</option>
                                <option value="Chalatenango">Chalatenango</option>
                                <option value="Cuscatlán">Cuscatlán</option>
                                <option value="La Libertad" selected>La Libertad</option>
                                <option value="La Paz">La Paz</option>
                                <option value="La Unión">La Unión</option>
                                <option value="Morazán">Morazán</option>
                                <option value="San Miguel">San Miguel</option>
                                <option value="San Salvador">San Salvador</option>
                                <option value="San Vicente">San Vicente</option>
                                <option value="Santa Ana">Santa Ana</option>
                                <option value="Sonsonate">Sonsonate</option>
                                <option value="Usulután">Usulután</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Municipio</label>
                            <select id="man-taller-municipio" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Dirección Comercial Detallada</label>
                        <input type="text" id="man-taller-direccion" required placeholder="Carr. Sonsonate, col. Cuyagualo #16" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                    </div>

                    <!-- Logotipo -->
                    <h3 style="font-size:1rem; color:var(--primary); margin:0; font-weight:600; border-left:3px solid var(--primary); padding-left:0.5rem; margin-top:0.5rem;">Logotipo</h3>
                    <div class="form-group">
                        <label>Seleccionar Logotipo</label>
                        <input type="file" id="man-taller-logo" accept="image/*" style="padding:0.4rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                    </div>
                    <div id="man-logo-preview-container" style="display:none; text-align:center; margin-top:0.5rem;">
                        <span style="display:block; font-size:0.75rem; color:var(--text-secondary); margin-bottom:0.4rem;">Vista Previa del Logotipo:</span>
                        <img id="man-logo-preview" style="max-height:85px; max-width:200px; object-fit:contain; border:1px solid var(--border-color); border-radius:6px; padding:6px; background:#f8fafc;" />
                    </div>

                    <!-- Cuenta y Membresía -->
                    <h3 style="font-size:1rem; color:var(--primary); margin:0; font-weight:600; border-left:3px solid var(--primary); padding-left:0.5rem; margin-top:0.5rem;">Membresía y Acceso</h3>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Plan de Suscripción</label>
                            <select id="man-taller-plan" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px;">
                                ${safe(plans.map(p => `<option value="${p.nombre}" data-price="${p.precio}">Plan ${p.nombre} ($${p.precio}/mes)</option>`).join(''))}
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Cuota Pactada ($ USD)</label>
                            <input type="number" step="0.01" id="man-taller-precio" required value="75.00" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                    </div>
                    
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Propietario / Administrador</label>
                            <input type="text" id="man-taller-prop" required placeholder="Nombre Completo" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>Contraseña de Acceso</label>
                            <input type="password" id="man-taller-pass" required value="1234" placeholder="Mínimo 4 caracteres" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                    </div>

                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Estado de Suscripción</label>
                            <select id="man-taller-status" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                <option value="activo">Activo (Acceso Completo)</option>
                                <option value="demo">Demo (Prueba Gratuita)</option>
                                <option value="suspendido">Suspendido (Bloqueado)</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Vigencia Inicial (días)</label>
                            <input type="number" id="man-taller-days" required value="7" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                    </div>
                    
                    <div style="display:flex; gap:1rem; margin-top:1.5rem;">
                        <button type="submit" class="btn btn-primary" style="flex:1; padding:0.75rem;"><i class="fa-solid fa-user-plus"></i> Registrar y Activar</button>
                        <button type="button" onclick="window.saasCloseForm()" class="btn btn-secondary" style="flex:1; padding:0.75rem;">Cancelar</button>
                    </div>
                </form>
            </div>
        `;

        // Update default price when plan changes
        setTimeout(() => {
            const planSel = document.getElementById('man-taller-plan');
            const priceInput = document.getElementById('man-taller-precio');
            const logoInput = document.getElementById('man-taller-logo');
            
            if (planSel && priceInput) {
                planSel.addEventListener('change', () => {
                    const opt = planSel.options[planSel.selectedIndex];
                    priceInput.value = opt.getAttribute('data-price');
                });
                const opt = planSel.options[planSel.selectedIndex];
                if (opt) priceInput.value = opt.getAttribute('data-price');
            }

            if (logoInput) {
                logoInput.addEventListener('change', (e) => {
                    const file = e.target.files[0];
                    if (file) {
                        const reader = new FileReader();
                        reader.onload = (readerEvent) => {
                            const base64 = readerEvent.target.result;
                            window.saasSelectedLogoBase64 = base64;
                            const previewImg = document.getElementById('man-logo-preview');
                            const previewContainer = document.getElementById('man-logo-preview-container');
                            if (previewImg && previewContainer) {
                                previewImg.src = base64;
                                previewContainer.style.display = 'block';
                            }
                        };
                        reader.readAsDataURL(file);
                    }
                });
            }
            setupMunicipiosSelect('man-taller-departamento', 'man-taller-municipio', 'La Libertad Centro');

            document.getElementById('man-taller-prop').addEventListener('input', (e) => {
                const passField = document.getElementById('man-taller-pass');
                if (passField && !passField.value) {
                    passField.value = '1234';
                }
            });

            document.getElementById('saas-manual-register-form').addEventListener('submit', (manEvent) => {
                manEvent.preventDefault();
                const currentDb = getDatabase();
                const manId = 'REQ-' + Date.now();
                const manPrice = parseFloat(document.getElementById('man-taller-precio').value);
                const manDays = parseInt(document.getElementById('man-taller-days').value) || 30;
                const manStatus = document.getElementById('man-taller-status').value;
                const manPlanName = planSel.value;
                
                const manNewWs = {
                    id: manId,
                    nombre: document.getElementById('man-taller-nombre').value,
                    alias: document.getElementById('man-taller-alias').value,
                    nombre_comercial: document.getElementById('man-taller-nombre-comercial').value,
                    giro: (() => { const el = document.getElementById('man-taller-giro'); return el.options[el.selectedIndex].getAttribute('data-desc') || el.value; })(),
                    direccion: document.getElementById('man-taller-direccion').value,
                    telefono: document.getElementById('man-taller-telefono').value,
                    correo: document.getElementById('man-taller-correo').value,
                    nit: document.getElementById('man-taller-tipo-doc').value === 'NIT' ? document.getElementById('man-taller-num-doc').value : '',
                    nrc: document.getElementById('man-taller-nrc').value,
                    logoText: document.getElementById('man-taller-alias').value.substring(0, 15).toUpperCase(),
                    logoTagline: 'Servicio Automotriz Especializado',
                    tipo_persona: document.getElementById('man-taller-tipo-persona').value,
                    clasificacion_tributaria: document.getElementById('man-taller-clasificacion').value,
                    sujeto_excluido: document.getElementById('man-taller-sujeto-excluido').value,
                    tipo_documento: document.getElementById('man-taller-tipo-doc').value,
                    num_documento: document.getElementById('man-taller-num-doc').value,
                    actividad_economica: document.getElementById('man-taller-giro').value,
                    pais: document.getElementById('man-taller-pais').value,
                    departamento: document.getElementById('man-taller-departamento').value,
                    municipio: document.getElementById('man-taller-municipio').value,
                    logo: window.saasSelectedLogoBase64 || '',
                    
                    propietario: document.getElementById('man-taller-prop').value,
                    pass: document.getElementById('man-taller-pass').value,
                    status: 'aprobado',
                    createdAt: Date.now(),
                    plan: manPlanName,
                    precio_mensual: manPrice,
                    suscripcion_status: manStatus,
                    proximo_pago: Date.now() + manDays * 24 * 60 * 60 * 1000,
                    dte_config: {
                        apiKey: 'test_sk_mecanicos_default_sandbox_key_998877',
                        ambiente: '00',
                        mhCode: '0001',
                        posNumber: '1',
                        backendUrl: ''
                    }
                };
                
                dataService.saas.createRequest(manNewWs)
                    .then(() => {
                        showToast("Taller registrado manualmente y habilitado.", "success");
                        window.saasCloseForm();
                    })
                    .catch(err => {
                        console.error("Error manual register workshop:", err);
                        showToast("Error al registrar taller manualmente: " + err.message, "error");
                    });
            });
        }, 50);
        return;
    }
if (window.saasViewReceiptPaymentId) {
        const payId = window.saasViewReceiptPaymentId;
        const payment = payments.find(p => p.id === payId);
        if (!payment) {
            window.saasCloseForm();
            return;
        }
        
        const wsData = (db.solicitudes_registro || []).find(s => s.id === payment.workshopId) || {};
        
        container.innerHTML = html`
            <div style="max-width:650px; margin:3rem auto; padding:2.5rem; background: var(--bg-sidebar); border: 1px solid var(--border-color); border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem; border-bottom:1px solid var(--border-color); padding-bottom:1rem;">
                    <div>
                        <h2 style="font-family:'Outfit', sans-serif; font-size:1.5rem; font-weight:700; color:var(--text-primary);"><i class="fa-solid fa-file-invoice" style="color:var(--primary);"></i> Recibo de Pago</h2>
                        <p style="color:var(--text-secondary); font-size:0.85rem; margin-top:0.25rem;">Comprobante de transacción de membresía SaaS</p>
                    </div>
                    <button onclick="window.saasCloseForm()" style="background:none; border:none; color:var(--text-secondary); font-size:1.5rem; cursor:pointer;">&times;</button>
                </div>
                
                <div id="print-saas-receipt" style="background: var(--bg-base); border: 1px solid var(--border-color); border-radius: 8px; padding: 2rem; color: var(--text-primary); font-family: 'Inter', sans-serif;">
                    <!-- Invoice Header -->
                    <div style="display:flex; justify-content:space-between; border-bottom:2px dashed var(--border-color); padding-bottom:1.5rem; margin-bottom:1.5rem;">
                        <div>
                            <h3 style="font-family:'Outfit', sans-serif; font-weight:800; color:var(--primary); margin:0; font-size:1.3rem;">MECANIC OS</h3>
                            <span style="font-size:0.75rem; color:var(--text-secondary);">Forbidden Soluciones S.A. de C.V.</span><br>
                            <span style="font-size:0.75rem; color:var(--text-secondary);">San Salvador, El Salvador</span>
                        </div>
                        <div style="text-align:right;">
                            <span style="font-size:0.85rem; font-weight:700; color:var(--text-muted);">N° COMPROBANTE</span><br>
                            <strong style="font-family:monospace; font-size:1.1rem; color:var(--text-primary);">${payment.factura}</strong><br>
                            <span style="font-size:0.75rem; color:var(--text-secondary);">${new Date(payment.fecha).toLocaleString()}</span>
                        </div>
                    </div>
                    
                    <!-- Billing Info -->
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; margin-bottom:1.5rem; font-size:0.85rem; border-bottom:1px solid var(--border-color); padding-bottom:1.5rem;">
                        <div>
                            <span style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase; font-weight:600; display:block; margin-bottom:0.25rem;">Facturado a:</span>
                            <strong style="color:var(--text-primary);">${payment.workshopName}</strong><br>
                            <span style="color:var(--text-secondary);">${wsData.direccion || 'Dirección no disponible'}</span><br>
                            <span style="color:var(--text-secondary);">Correo: ${wsData.correo || 'N/A'}</span>
                        </div>
                        <div>
                            <span style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase; font-weight:600; display:block; margin-bottom:0.25rem;">Detalles Fiscales:</span>
                            <span>NIT: ${wsData.nit || 'N/A'}</span><br>
                            <span>NRC: ${wsData.nrc || 'N/A'}</span><br>
                            <span>Método: <strong>${payment.metodo}</strong></span>
                        </div>
                    </div>
                    
                    <!-- Table breakdown -->
                    <table style="width:100%; border-collapse:collapse; font-size:0.85rem; margin-bottom:1.5rem;">
                        <thead>
                            <tr style="border-bottom:1px solid var(--border-color); text-align:left;">
                                <th style="padding:0.5rem 0; color:var(--text-muted);">Descripción / Concepto</th>
                                <th style="padding:0.5rem 0; text-align:right; color:var(--text-muted);">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td style="padding:0.75rem 0;">
                                    <strong>Membresía Mensual SaaS</strong><br>
                                    <span style="color:var(--text-secondary); font-size:0.75rem;">Acceso al sistema - Plan ${payment.plan} (30 días de vigencia)</span>
                                </td>
                                <td style="padding:0.75rem 0; text-align:right; font-weight:600;">$${(payment.subtotal || payment.monto).toFixed(2)}</td>
                            </tr>
                            ${safe(payment.descuento_aplicado && payment.descuento_aplicado > 0 ? `
                            <tr style="color:var(--success);">
                                <td style="padding:0.5rem 0; font-size:0.8rem;">
                                    Descuento Promocional ${payment.cupon_usado ? `(${payment.cupon_usado})` : ''}
                                </td>
                                <td style="padding:0.5rem 0; text-align:right; font-weight:600;">-$${payment.descuento_aplicado.toFixed(2)}</td>
                            </tr>
                            ` : '')}
                        </tbody>
                    </table>
                    
                    <!-- Total -->
                    <div style="display:flex; justify-content:flex-end; border-top:2px solid var(--border-color); padding-top:1rem; font-size:1.05rem;">
                        <div style="text-align:right; width:250px;">
                            <div style="display:flex; justify-content:space-between; margin-bottom:0.25rem; font-size:0.9rem;">
                                <span style="color:var(--text-secondary);">Subtotal:</span>
                                <span style="color:var(--text-primary); font-weight:600;">$${(payment.subtotal || payment.monto).toFixed(2)}</span>
                            </div>
                            <div style="display:flex; justify-content:space-between; margin-bottom:0.5rem; font-size:0.9rem; color:var(--success);">
                                <span>Descuento:</span>
                                <span>-$${(payment.descuento_aplicado || 0).toFixed(2)}</span>
                            </div>
                            <div style="display:flex; justify-content:space-between; font-weight:700; border-top:1px dashed var(--border-color); padding-top:0.5rem;">
                                <span style="color:var(--text-primary);">Total Pagado:</span>
                                <span style="color:var(--primary); font-size:1.2rem;">$${payment.monto.toFixed(2)} USD</span>
                            </div>
                        </div>
                    </div>
                    
                    ${safe(payment.dte ? `
                    <div style="margin-top:1.5rem; padding:1rem; background:rgba(46,204,113,0.08); border:1px solid rgba(46,204,113,0.2); border-radius:6px; font-size:0.8rem; line-height:1.4;">
                        <div style="font-weight:700; color:#2ecc71; margin-bottom:0.4rem; display:flex; align-items:center; gap:0.4rem;">
                            <i class="fa-solid fa-circle-check"></i> Factura Electrónica Certificada (MH El Salvador)
                        </div>
                        <div style="display:grid; grid-template-columns:1fr; gap:0.2rem; font-family:monospace; color:var(--text-secondary);">
                            <div><strong>Cód. Generación:</strong> ${payment.dte.generationCode}</div>
                            <div><strong>Num. Control:</strong> ${payment.dte.controlNumber}</div>
                            <div><strong>Sello Recepción:</strong> ${payment.dte.receptionSeal}</div>
                        </div>
                    </div>
                    ` : '')}
                    
                    <div style="margin-top:2rem; text-align:center; border-top:1px solid var(--border-color); padding-top:1rem; font-size:0.75rem; color:var(--text-secondary); font-style:italic;">
                        ¡Gracias por utilizar Mecanic OS! Si tienes dudas técnicas, contáctanos a soporte@mecanicos.com
                    </div>
                </div>
                
                <div style="display:flex; gap:1rem; margin-top:1.5rem;">
                    <button id="btn-print-receipt-modal" class="btn btn-primary" style="flex:1; padding:0.75rem;"><i class="fa-solid fa-print"></i> Imprimir Comprobante</button>
                    ${safe(payment.dte ? `
                    <a href="${payment.dte.mhDteUrl}" target="_blank" class="btn btn-secondary" style="flex:1; padding:0.75rem; display:flex; align-items:center; justify-content:center; gap:0.4rem; border-color:#2ecc71; color:#2ecc71; text-decoration:none;"><i class="fa-solid fa-cloud-arrow-down"></i> Descargar PDF MH</a>
                    ` : '')}
                    <button type="button" onclick="window.saasCloseForm()" class="btn btn-secondary" style="flex:1; padding:0.75rem;">Cerrar</button>
                </div>
            </div>
        `;
        
        setTimeout(() => {
            document.getElementById('btn-print-receipt-modal').addEventListener('click', () => {
                const printContent = document.getElementById('print-saas-receipt').innerHTML;
                const printWindow = window.open('', '_blank');
                printWindow.document.write(`
                    <html>
                    <head>
                        <title>Recibo Mecanic OS - ${payment.factura}</title>
                        <style>
                            body {
                                font-family: 'Inter', sans-serif;
                                padding: 40px;
                                color: #000;
                                background: #fff;
                                -webkit-print-color-adjust: exact !important;
                                print-color-adjust: exact !important;
                            }
                            th, td { border-bottom: 1px solid #ddd; padding: 8px 0; }
                            table { width: 100%; border-collapse: collapse; }
                            h3 { color: #4f46e5 !important; }
                            
                            @media print {
                                body {
                                    padding: 1.5cm !important;
                                    margin: 0 !important;
                                    -webkit-print-color-adjust: exact !important;
                                    print-color-adjust: exact !important;
                                }
                                @page {
                                    margin: 0;
                                }
                            }
                        </style>
                    </head>
                    <body>
                        ${printContent}
                        <script>
                            window.onload = function() { window.print(); window.close(); }
                        </script>
                    </body>
                    </html>
                `);
                printWindow.document.close();
                printWindow.opener = null;
            });
        }, 50);
        return;
    }


    
    // Toggle Status Helper
    window.toggleWorkshopStatus = function(id) {
        const workshop = solicitudes.find(s => s.id === id);
        if (workshop) {
            const oldStatus = workshop.suscripcion_status || 'activo';
            const newStatus = oldStatus === 'activo' || oldStatus === 'demo' ? 'suspendido' : 'activo';
            
            workshop.suscripcion_status = newStatus;
            
            // Sync with active state
            if (db.saas_state.workshopData && db.saas_state.workshopData.id === id) {
                db.saas_state.workshopData.suscripcion_status = newStatus;
                db.saas_state.status = newStatus === 'suspendido' ? 'suspended' : 'active';
            }
            
            saveDatabase(db);
            showToast(`Suscripción ${newStatus === 'activo' ? 'activada' : 'suspendida'} con éxito.`, "info");
            renderAdminSolicitudes(container);
        }
    };
    
    // Main UI
    container.innerHTML = html`
        <div style="width: 100%; max-width: 100%; padding: 0.5rem 1rem 2.5rem 1rem; box-sizing: border-box;">
            <!-- Header -->
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem; border-bottom:1px solid var(--border-color); padding-bottom:1rem;">
                <div>
                    <h2 style="font-family:'Outfit', sans-serif; font-size:2rem; font-weight:800; color:var(--text-primary);"><i class="fa-solid fa-user-shield" style="color:var(--primary);"></i> Consola del Administrador SaaS</h2>
                    <p style="color:var(--text-secondary); font-size:0.85rem; margin-top:0.25rem;">Panel central de control para suscripciones, cobros y clientes de Mecanic OS</p>
                </div>
                <div style="display:flex; gap:0.75rem;">
                    <button id="btn-logout-saas-admin" class="btn btn-secondary" style="color:var(--warning); border-color:var(--warning);"><i class="fa-solid fa-right-from-bracket"></i> Cerrar Sesión Admin</button>
                    <button id="btn-reset-demo-saas" class="btn btn-secondary" style="color:var(--danger); border-color:var(--danger);"><i class="fa-solid fa-trash-can"></i> Reiniciar Onboarding</button>
                    <a href="#taller-dashboard" class="btn btn-secondary"><i class="fa-solid fa-arrow-left"></i> Volver a App</a>
                </div>
            </div>
            
            ${safe(hasCustomFirebaseConfig ? `
                <div style="background:rgba(243, 156, 18, 0.08); border:1px solid rgba(243, 156, 18, 0.3); color:#f39c12; padding:1.25rem; border-radius:8px; margin-bottom:1.5rem; display:flex; align-items:flex-start; gap:0.75rem; font-size:0.9rem; line-height:1.5; text-align:left;">
                    <i class="fa-solid fa-database" style="font-size:1.4rem; color:#f39c12; margin-top:0.1rem;"></i>
                    <div style="flex:1;">
                        <strong style="color:#fff; font-family:'Outfit', sans-serif; font-size:1rem; display:block; margin-bottom:0.4rem;">⚠️ Conectado a Base de Datos Personalizada</strong>
                        Tu navegador está configurado para conectarse a un proyecto de Firebase personalizado en tu almacenamiento local. Por lo tanto, estás viendo únicamente los logs y métricas de ese proyecto.
                        <br><br>
                        <strong>Para ver las métricas globales del servidor de producción central (GCP):</strong>
                        Limpia tu configuración de base de datos personalizada en la sección de Ajustes del taller (limpiar configuración de Firebase).
                    </div>
                </div>
            ` : '')}
            
            ${safe(!isFirebaseAdmin ? `
                <div style="background:rgba(231, 76, 60, 0.08); border:1px solid rgba(231, 76, 60, 0.3); color:#ff7675; padding:1.25rem; border-radius:8px; margin-bottom:1.5rem; display:flex; align-items:flex-start; gap:0.75rem; font-size:0.9rem; line-height:1.5; text-align:left;">
                    <i class="fa-solid fa-triangle-exclamation" style="font-size:1.4rem; color:#e74c3c; margin-top:0.1rem;"></i>
                    <div style="flex:1;">
                        <strong style="color:#fff; font-family:'Outfit', sans-serif; font-size:1rem; display:block; margin-bottom:0.4rem;">⚠️ Advertencia: Sesión de Google Cloud Firebase no iniciada como Administrador</strong>
                        Has ingresado usando la contraseña maestra local. Firebase no tiene una sesión de red activa con privilegios de lectura para tu cuenta.
                        <br><br>
                        <strong>Para ver la base de datos de la nube y corregir este estado:</strong>
                        <ol style="margin: 0.5rem 0 0 1.25rem; padding: 0;">
                            <li>Haz clic en el botón <strong>"Cerrar Sesión Admin"</strong> arriba a la derecha.</li>
                            <li>Ingresa nuevamente tu correo (<code>${currentUser ? currentUser.email : 'tu-correo-admin@gmail.com'}</code>).</li>
                            <li>Digita tu <strong>contraseña real de Firebase Auth</strong> (no escribas <code>SuperAdminOS</code>, ya que ese código solo funciona a nivel local en tu navegador).</li>
                        </ol>
                    </div>
                </div>
            ` : '')}
            
            <!-- Tabs Bar -->
            <div class="saas-tabs-container">
                <button class="saas-tab-btn ${activeTab === 'sub' ? 'active' : ''}" onclick="window.switchSaaSTab('sub')"><i class="fa-solid fa-users-gear"></i> Suscripciones & Clientes</button>
                <button class="saas-tab-btn ${activeTab === 'req' ? 'active' : ''}" onclick="window.switchSaaSTab('req')"><i class="fa-solid fa-clock-rotate-left"></i> Solicitudes (${solicitudes.filter(s => s.status === 'pendiente').length})</button>
                <button class="saas-tab-btn ${activeTab === 'pay' ? 'active' : ''}" onclick="window.switchSaaSTab('pay')"><i class="fa-solid fa-receipt"></i> Historial de Cobros</button>
                <button class="saas-tab-btn ${activeTab === 'plans-coupons' ? 'active' : ''}" onclick="window.switchSaaSTab('plans-coupons')"><i class="fa-solid fa-gears"></i> Configuración, Planes & Cupones</button>
                <button class="saas-tab-btn ${activeTab === 'metrics' ? 'active' : ''}" onclick="window.switchSaaSTab('metrics')"><i class="fa-solid fa-chart-line"></i> Métricas SaaS</button>
                <button class="saas-tab-btn ${activeTab === 'landing-analytics' ? 'active' : ''}" onclick="window.switchSaaSTab('landing-analytics')"><i class="fa-solid fa-chart-pie"></i> Analíticas Landing</button>
                <button class="saas-tab-btn ${activeTab === 'dte-logs' ? 'active' : ''}" onclick="window.switchSaaSTab('dte-logs')"><i class="fa-solid fa-server"></i> Logs Servidor (DTE)</button>
                <button class="saas-tab-btn ${activeTab === 'audit-logs' ? 'active' : ''}" onclick="window.switchSaaSTab('audit-logs')"><i class="fa-solid fa-shield-halved"></i> Auditoría Talleres</button>
            </div>
            
            <!-- Tab Body -->
            <div class="saas-tab-body">
                ${safe(activeTab === 'req' ? renderRequestsTab(tabCtx) : '')}
                ${safe(activeTab === 'sub' ? renderSubscriptionsTab(tabCtx) : '')}
                ${safe(activeTab === 'pay' ? renderPaymentsTab(tabCtx) : '')}
                ${safe(activeTab === 'plans-coupons' ? renderPlansCouponsTab(tabCtx) : '')}
                ${safe(activeTab === 'metrics' ? renderMetricsTab(tabCtx) : '')}
                ${safe(activeTab === 'landing-analytics' ? renderLandingAnalyticsTab(tabCtx) : '')}
                ${safe(activeTab === 'dte-logs' ? renderDteLogsTab(tabCtx) : '')}
                ${safe(activeTab === 'audit-logs' ? renderAuditLogsTab(tabCtx) : '')}
            </div>
        </div>
    `;
    
    // Bind logout button
    const logoutAdminBtn = document.getElementById('btn-logout-saas-admin');
    if (logoutAdminBtn) {
        logoutAdminBtn.addEventListener('click', () => {
            sessionStorage.removeItem('mecanic_os_saas_admin_auth');
            if (typeof firebase !== 'undefined' && firebase.apps.length > 0) {
                firebase.auth().signOut().then(() => {
                    window.location.reload();
                });
            } else {
                window.location.reload();
            }
        });
    }
    
    // Bind global reset button
    const resetBtn = document.getElementById('btn-reset-demo-saas');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (confirm("ADVERTENCIA: Esto reiniciará el estado de onboarding del Taller al modo Invitado y vaciará los clientes cargados.\n¿Proceder?")) {
                db.saas_state = {
                    status: 'guest',
                    workshopData: null,
                    termsSigned: false,
                    signatureName: '',
                    signedAt: null
                };
                db.config_taller = null;
                db.solicitudes_registro = [];
                db.saas_payments = [];
                saveDatabase(db);
                showToast("Plataforma reiniciada a modo Invitado", "info");
                window.location.hash = 'landing';
                handleRouting();
            }
        });
    }
    
    // Bind approve/reject buttons
    if (activeTab === 'req') {
        document.querySelectorAll('.btn-approve-saas').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                if (confirm("¿Está seguro de que desea APROBAR esta solicitud comercial? El cliente deberá firmar los términos del servicio.")) {
                    const req = solicitudes.find(s => s.id === id);
                    if (req) {
                        const updatedData = {
                            status: 'approved_terms_pending',
                            plan: req.plan || 'Pro',
                            precio_mensual: req.precio_mensual || 75.00,
                            suscripcion_status: req.suscripcion_status || 'activo',
                            proximo_pago: req.proximo_pago || (Date.now() + 7 * 24 * 60 * 60 * 1000)
                        };
                        dataService.saas.updateRequestStatus(id, 'approved_terms_pending', updatedData)
                            .then(() => {
                                showToast("Solicitud aprobada con éxito. Listo para la firma del cliente.", "success");
                            })
                            .catch(err => {
                                console.error("Error approving request:", err);
                                showToast("Error al aprobar solicitud: " + err.message, "error");
                            });
                    }
                }
            });
        });
        
        document.querySelectorAll('.btn-reject-saas').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                if (confirm("¿Está seguro de que desea RECHAZAR esta solicitud?")) {
                    dataService.saas.updateRequestStatus(id, 'rechazado')
                        .then(() => {
                            showToast("Solicitud rechazada", "warning");
                        })
                        .catch(err => {
                            console.error("Error rejecting request:", err);
                            showToast("Error al rechazar la solicitud: " + err.message, "error");
                        });
                }
            });
        });

        document.querySelectorAll('.btn-delete-saas').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                if (confirm("¿Está seguro de que desea ELIMINAR permanentemente esta solicitud? Esta acción no se puede deshacer y se borrará de la base de datos.")) {
                    dataService.saas.deleteRequest(id)
                        .then(() => {
                            showToast("Solicitud eliminada exitosamente", "success");
                            // Forzar que la fila desaparezca visualmente de inmediato
                            const row = btn.closest('tr');
                            if (row) row.remove();
                            
                            // Forzar re-render si no hay dbFirestore
                            if (typeof dbFirestore === 'undefined' || !dbFirestore) {
                                renderAdminSolicitudes(container);
                            }
                        })
                        .catch(err => {
                            console.error("Error deleting request:", err);
                            showToast("Error al eliminar la solicitud: " + err.message, "error");
                        });
                }
            });
        });
    }
    
    // Switch state actions
    if (activeTab === 'sub') {
        const manRegBtn = document.getElementById('btn-man-register-saas');
        if (manRegBtn) {
            manRegBtn.addEventListener('click', () => {
                window.saasAddWorkshopForm = true;
                renderAdminSolicitudes(container);
            });
        }
        document.querySelectorAll('.btn-copy-pay-link').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const payUrl = window.location.origin + window.location.pathname + '#pago-suscripcion?id=' + id;
                navigator.clipboard.writeText(payUrl).then(() => {
                    showToast("¡Enlace de pago copiado al portapapeles!", "success");
                }).catch(() => {
                    showToast("Error al copiar enlace", "error");
                });
            });
        });
        document.querySelectorAll('.btn-view-saas-details').forEach(btn => {
            btn.addEventListener('click', () => {
                window.saasViewWorkshopDetailsId = btn.getAttribute('data-id');
                window.saasActiveDetailsTab = 'plan';
                renderAdminSolicitudes(container);
            });
        });

        // Wompi Actions
        document.querySelectorAll('.btn-wompi-check').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const idEnlace = btn.getAttribute('data-link');
                const workshop = solicitudes.find(s => s.id === id);
                if (workshop && idEnlace) {
                    btn.disabled = true;
                    const origText = btn.innerHTML;
                    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando...';
                    
                    const backendUrl = getBackendUrl(db);
                    const saasConfig = (db && db.saas_config) || {};
                    fetch(`${backendUrl}/api/wompi/check-subscription`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ idEnlace, wompiConfig: saasConfig.wompi })
                    })
                    .then(res => res.json())
                    .then(data => {
                        btn.disabled = false;
                        btn.innerHTML = origText;
                        
                        if (data.success) {
                            if (data.subscribed) {
                                showToast(`¡Suscripción confirmada en Wompi! El taller tiene una afiliación activa.`, "success");
                                if (workshop.suscripcion_status !== 'activo') {
                                    workshop.suscripcion_status = 'activo';
                                    dataService.saas.updateRequestStatus(id, 'activo', { suscripcion_status: 'activo' }).then(() => {
                                        saveDatabase(db);
                                        renderAdminSolicitudes(container);
                                    });
                                }
                            } else {
                                showToast(`No se encontraron afiliaciones de pago activas en este enlace.`, "warning");
                            }
                        } else {
                            showToast(`Error al consultar Wompi: ${data.message || 'Error desconocido'}`, "error");
                        }
                    })
                    .catch(err => {
                        btn.disabled = false;
                        btn.innerHTML = origText;
                        console.error("Wompi Check Error:", err);
                        showToast(`Error de conexión con el servidor.`, "error");
                    });
                }
            });
        });

        document.querySelectorAll('.btn-wompi-cancel').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const idEnlace = btn.getAttribute('data-link');
                const workshop = solicitudes.find(s => s.id === id);
                if (workshop && idEnlace) {
                    if (confirm(`¿Está seguro de que desea DESACTIVAR la suscripción recurrente en Wompi para ${workshop.nombre}?\nEsto detendrá los cobros mensuales automáticos.`)) {
                        btn.disabled = true;
                        const origText = btn.innerHTML;
                        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Desactivando...';
                        
                        const backendUrl = getBackendUrl(db);
                        const saasConfig = (db && db.saas_config) || {};
                        fetch(`${backendUrl}/api/wompi/deactivate-link`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ idEnlace, wompiConfig: saasConfig.wompi })
                        })
                        .then(res => res.json())
                        .then(data => {
                            btn.disabled = false;
                            btn.innerHTML = origText;
                            
                            if (data.success) {
                                showToast(`Enlace de cobro recurrente desactivado exitosamente en Wompi.`, "success");
                                workshop.suscripcion_status = 'suspendido';
                                delete workshop.idEnlace;
                                delete workshop.urlEnlace;
                                dataService.saas.updateRequestStatus(id, 'suspendido', { 
                                    suscripcion_status: 'suspendido',
                                    idEnlace: null,
                                    urlEnlace: null
                                }).then(() => {
                                    saveDatabase(db);
                                    renderAdminSolicitudes(container);
                                });
                            } else {
                                showToast(`Error al desactivar Wompi: ${data.message || 'Error desconocido'}`, "error");
                            }
                        })
                        .catch(err => {
                            btn.disabled = false;
                            btn.innerHTML = origText;
                            console.error("Wompi Cancel Error:", err);
                            showToast(`Error de conexión con el servidor.`, "error");
                        });
                    }
                }
            });
        });
    }
    
    if (activeTab === 'pay') {
        document.querySelectorAll('.btn-view-saas-receipt').forEach(btn => {
            btn.addEventListener('click', () => {
                window.saasViewReceiptPaymentId = btn.getAttribute('data-id');
                renderAdminSolicitudes(container);
            });
        });
    }
    
    if (activeTab === 'plans-coupons') {
        // Global Config Save Handler
        const saveGlobalConfigBtn = document.getElementById('btn-save-saas-global-config');
        if (saveGlobalConfigBtn) {
            saveGlobalConfigBtn.addEventListener('click', () => {
                const currentDb = getDatabase();
                currentDb.saas_config = {
                    backendUrl: document.getElementById('global-backend-url').value.trim(),
                    wompi: {
                        clientId: document.getElementById('global-wompi-client-id').value.trim(),
                        clientSecret: document.getElementById('global-wompi-client-secret').value.trim(),
                        appId: document.getElementById('global-wompi-app-id').value.trim()
                    },
                    dte: {
                        apiKey: document.getElementById('global-dte-api-key').value.trim()
                    }
                };
                saveDatabase(currentDb).then(async () => {
                    // Save to central cloud document /saas_metrics/config
                    if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                        try {
                            await dbFirestore.collection("saas_metrics").doc("config").set(currentDb.saas_config);
                            console.log("Central SaaS config successfully saved to cloud.");
                        } catch (err) {
                            console.error("Error saving global SaaS config to Firestore:", err);
                        }
                    }
                    showToast("Configuración global del SaaS guardada y sincronizada.", "success");
                    renderAdminSolicitudes(container);
                }).catch(err => {
                    console.error("Error saving global SaaS config:", err);
                    showToast("Error al guardar la configuración: " + err.message, "error");
                });
            });
        }

        const testWompiBtn = document.getElementById('btn-test-wompi-connection');
        if (testWompiBtn) {
            testWompiBtn.addEventListener('click', () => {
                const clientId = document.getElementById('global-wompi-client-id').value.trim();
                const clientSecret = document.getElementById('global-wompi-client-secret').value.trim();
                
                testWompiBtn.disabled = true;
                const originalText = testWompiBtn.innerHTML;
                testWompiBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Probando Conexión...';
                
                const currentDb = getDatabase();
                const backendUrlInput = document.getElementById('global-backend-url');
                const backendUrl = backendUrlInput ? sanitizeBackendUrl(backendUrlInput.value.trim()) : getBackendUrl(currentDb);
                
                if (!backendUrl) {
                    showToast("Por favor, ingresa o guarda la URL de producción del servidor backend antes de realizar la prueba.", "warning");
                    testWompiBtn.disabled = false;
                    testWompiBtn.innerHTML = originalText;
                    return;
                }
                
                fetch(`${backendUrl}/api/wompi/test-connection`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        wompiConfig: {
                            clientId: clientId,
                            clientSecret: clientSecret
                        }
                    })
                })
                .then(async res => {
                    const contentType = res.headers.get("content-type");
                    if (!res.ok) {
                        const text = await res.text();
                        throw new Error(`Servidor respondió con estado HTTP ${res.status}. Detalle: ${text.substring(0, 100)}`);
                    }
                    if (!contentType || !contentType.includes("application/json")) {
                        const text = await res.text();
                        if (text.includes("<!DOCTYPE html>") || text.includes("<html")) {
                            throw new Error("El servidor retornó una página HTML en lugar de JSON. Es probable que el servidor backend de Render esté iniciando (cold start). Espera un minuto y vuelve a intentar.");
                        }
                        throw new Error(`Respuesta no es JSON. Detalle: ${text.substring(0, 100)}`);
                    }
                    return res.json();
                })
                .then(data => {
                    testWompiBtn.disabled = false;
                    testWompiBtn.innerHTML = originalText;
                    if (data.success) {
                        showToast(data.message, "success");
                    } else {
                        showToast(`Error de Conexión: ${data.message || 'No se pudo conectar con Wompi SV.'}`, "danger");
                        if (data.details) {
                            console.error("Wompi Test Details:", data.details);
                        }
                    }
                })
                .catch(err => {
                    testWompiBtn.disabled = false;
                    testWompiBtn.innerHTML = originalText;
                    console.error("Error testing Wompi connection:", err);
                    showToast("Error de comunicación con el servidor: " + err.message, "danger");
                });
            });
        }

        const testDteBtn = document.getElementById('btn-test-dte-connection');
        if (testDteBtn) {
            testDteBtn.addEventListener('click', () => {
                const apiKey = document.getElementById('global-dte-api-key').value.trim();
                
                testDteBtn.disabled = true;
                const originalText = testDteBtn.innerHTML;
                testDteBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Probando Conexión...';
                
                const currentDb = getDatabase();
                const backendUrlInput = document.getElementById('global-backend-url');
                const backendUrl = backendUrlInput ? sanitizeBackendUrl(backendUrlInput.value.trim()) : getBackendUrl(currentDb);
                
                if (!backendUrl) {
                    showToast("Por favor, ingresa o guarda la URL de producción del servidor backend antes de realizar la prueba.", "warning");
                    testDteBtn.disabled = false;
                    testDteBtn.innerHTML = originalText;
                    return;
                }
                
                fetch(`${backendUrl}/api/dte/test-connection`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ apiKey: apiKey, workshopId: 'admin_test' })
                })
                .then(async res => {
                    const contentType = res.headers.get("content-type");
                    if (!res.ok) {
                        const text = await res.text();
                        throw new Error(`Servidor respondió con estado HTTP ${res.status}. Detalle: ${text.substring(0, 100)}`);
                    }
                    if (!contentType || !contentType.includes("application/json")) {
                        const text = await res.text();
                        if (text.includes("<!DOCTYPE html>") || text.includes("<html")) {
                            throw new Error("El servidor retornó una página HTML en lugar de JSON. Es probable que el servidor backend de Render esté iniciando (cold start). Espera un minuto y vuelve a intentar.");
                        }
                        throw new Error(`Respuesta no es JSON. Detalle: ${text.substring(0, 100)}`);
                    }
                    return res.json();
                })
                .then(data => {
                    testDteBtn.disabled = false;
                    testDteBtn.innerHTML = originalText;
                    saveDteLogToFirestore(
                        "Prueba Conexión Global",
                        "admin_test",
                        "prueba",
                        { apiKey: apiKey },
                        data.success ? 200 : 400,
                        data,
                        `${backendUrl}/api/dte/test-connection`
                    );
                    if (data.success) {
                        showToast(data.message, "success");
                    } else {
                        showToast(`Error de Conexión: ${data.message || 'No se pudo conectar con FacturaLlama.'}`, "danger");
                        if (data.details) {
                            console.error("FacturaLlama Test Details:", data.details);
                        }
                    }
                })
                .catch(err => {
                    testDteBtn.disabled = false;
                    testDteBtn.innerHTML = originalText;
                    console.error("Error testing FacturaLlama connection:", err);
                    saveDteLogToFirestore(
                        "Prueba Conexión Global (Fallo)",
                        "admin_test",
                        "prueba",
                        { apiKey: apiKey },
                        500,
                        { error: err.message },
                        `${backendUrl}/api/dte/test-connection`
                    );
                    showToast("Error de comunicación con el servidor: " + err.message, "danger");
                });
            });
        }

        const addPlanBtn = document.getElementById('btn-add-saas-plan');
        if (addPlanBtn) {
            addPlanBtn.addEventListener('click', () => {
                window.saasAddPlanForm = true;
                renderAdminSolicitudes(container);
            });
        }

        const addCouponBtn = document.getElementById('btn-add-saas-coupon');
        if (addCouponBtn) {
            addCouponBtn.addEventListener('click', () => {
                window.saasAddCouponForm = true;
                renderAdminSolicitudes(container);
            });
        }

        document.querySelectorAll('.btn-edit-saas-plan').forEach(btn => {
            btn.addEventListener('click', () => {
                window.saasEditPlanId = btn.getAttribute('data-id');
                renderAdminSolicitudes(container);
            });
        });

        document.querySelectorAll('.btn-delete-saas-plan').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                if (confirm("¿Está seguro de que desea eliminar este plan de suscripción comercial?")) {
                    dataService.saas.deletePlan(id)
                        .then(() => {
                            showToast("Plan eliminado del catálogo.", "info");
                            renderAdminSolicitudes(container);
                        });
                }
            });
        });

        document.querySelectorAll('.btn-toggle-saas-coupon').forEach(btn => {
            btn.addEventListener('click', () => {
                const code = btn.getAttribute('data-id');
                const coupon = (coupons || []).find(c => c.codigo === code);
                if (coupon) {
                    coupon.activo = !coupon.activo;
                    dataService.saas.saveCoupon(coupon)
                        .then(() => {
                            showToast(`Cupón ${coupon.codigo} ${coupon.activo ? 'activado' : 'desactivado'}.`, "info");
                            renderAdminSolicitudes(container);
                        });
                }
            });
        });

        document.querySelectorAll('.btn-delete-saas-coupon').forEach(btn => {
            btn.addEventListener('click', () => {
                const code = btn.getAttribute('data-id');
                if (confirm("¿Está seguro de que desea eliminar este cupón comercial?")) {
                    dataService.saas.deleteCoupon(code)
                        .then(() => {
                            showToast("Cupón eliminado del catálogo.", "info");
                            renderAdminSolicitudes(container);
                        });
                }
            });
        });

        // Form submits
        const planForm = document.getElementById('saas-plan-form');
        if (planForm) {
            planForm.addEventListener('submit', (planEvent) => {
                planEvent.preventDefault();
                const nombre = document.getElementById('plan-form-nombre').value;
                const precio = parseFloat(document.getElementById('plan-form-precio').value);
                const max_usuarios = parseInt(document.getElementById('plan-form-users').value) || 5;
                const descripcion = document.getElementById('plan-form-desc').value;
                const featuresText = document.getElementById('plan-form-features').value;
                const features = featuresText.split('\n').map(f => f.trim()).filter(f => f.length > 0);

                let targetPlan;
                if (window.saasEditPlanId) {
                    targetPlan = (plans || []).find(p => p.id === window.saasEditPlanId);
                    if (targetPlan) {
                        targetPlan.nombre = nombre;
                        targetPlan.precio = precio;
                        targetPlan.max_usuarios = max_usuarios;
                        targetPlan.descripcion = descripcion;
                        targetPlan.features = features;
                    }
                } else {
                    targetPlan = {
                        id: 'plan-' + Date.now(),
                        nombre: nombre,
                        precio: precio,
                        descripcion: descripcion,
                        max_usuarios: max_usuarios,
                        features: features
                    };
                }

                if (targetPlan) {
                    dataService.saas.savePlan(targetPlan)
                        .then(() => {
                            showToast("Plan de suscripción guardado.", "success");
                            window.saasCloseForm();
                        });
                }
            });
        }

        const couponForm = document.getElementById('saas-coupon-form');
        if (couponForm) {
            couponForm.addEventListener('submit', (couponEvent) => {
                couponEvent.preventDefault();
                const codigo = document.getElementById('coupon-form-codigo').value.trim().toUpperCase();
                const tipo = document.getElementById('coupon-form-tipo').value;
                const valor = parseFloat(document.getElementById('coupon-form-valor').value);
                const expiracion = document.getElementById('coupon-form-expiry').value;
                const descripcion = document.getElementById('coupon-form-desc').value;
                const activo = document.getElementById('coupon-form-active').checked;

                const newCoupon = {
                    codigo: codigo,
                    tipo: tipo,
                    valor: valor,
                    expiracion: expiracion,
                    descripcion: descripcion,
                    activo: activo
                };

                dataService.saas.saveCoupon(newCoupon)
                    .then(() => {
                        showToast("Cupón promocional guardado.", "success");
                        window.saasCloseForm();
                    });
            });
        }
    }

    // Active quota listener cleanup
    if (window.saasQuotaUnsubscribe) {
        window.saasQuotaUnsubscribe();
        window.saasQuotaUnsubscribe = null;
    }

    if (activeTab === 'metrics') {
        setTimeout(() => {
            const statusEl = document.getElementById('saas-perf-db-status');
            const progressContainer = document.getElementById('saas-quota-progress-container');
            
            // 1. Update connectivity indicator
            if (statusEl) {
                if (typeof isFirebaseConnected !== 'undefined' && isFirebaseConnected) {
                    statusEl.style.background = 'rgba(46, 204, 113, 0.15)';
                    statusEl.style.color = '#2ecc71';
                    statusEl.innerHTML = '<span class="dot" style="background:#2ecc71; width:8px; height:8px; border-radius:50%; display:inline-block; margin-right:4px;"></span> CONECTADO';
                } else {
                    statusEl.style.background = 'rgba(231, 76, 60, 0.15)';
                    statusEl.style.color = '#e74c3c';
                    statusEl.innerHTML = '<span class="dot" style="background:#e74c3c; width:8px; height:8px; border-radius:50%; display:inline-block; margin-right:4px;"></span> DESCONECTADO';
                }
            }

            // 2. Real-time quota listener
            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                const dateStr = new Date().toISOString().split('T')[0];
                window.saasQuotaUnsubscribe = dbFirestore.collection("saas_metrics").doc("quotas").collection("days").doc(dateStr).onSnapshot((doc) => {
                    if (!progressContainer) return;
                    
                    const data = doc.exists ? doc.data() : { reads: 0, writes: 0, deletes: 0 };
                    const reads = data.reads || 0;
                    const writes = data.writes || 0;
                    const deletes = data.deletes || 0;
                    
                    const maxReads = 50000;
                    const maxWrites = 20000;
                    const maxDeletes = 20000;
                    
                    const readsPct = Math.min(100, (reads / maxReads) * 100);
                    const writesPct = Math.min(100, (writes / maxWrites) * 100);
                    const deletesPct = Math.min(100, (deletes / maxDeletes) * 100);
                    
                    const getBarColor = (pct) => {
                        if (pct > 85) return '#e74c3c'; // Red
                        if (pct > 60) return '#f39c12'; // Yellow/Orange
                        return '#2ecc71'; // Green
                    };
                    
                    progressContainer.innerHTML = html`
                        <!-- Lecturas -->
                        <div style="margin-bottom:0.75rem;">
                            <div style="display:flex; justify-content:space-between; font-size:0.75rem; margin-bottom:0.25rem; color:var(--text-primary);">
                                <span><i class="fa-solid fa-eye" style="margin-right:4px; color:${getBarColor(readsPct)};"></i> Lecturas (Reads)</span>
                                <strong>${reads.toLocaleString()} / ${maxReads.toLocaleString()} (${readsPct.toFixed(1)}%)</strong>
                            </div>
                            <div style="height:6px; background:var(--border-color); border-radius:3px; overflow:hidden; display:flex;">
                                <div style="width:${readsPct}%; height:100%; background:${getBarColor(readsPct)}; border-radius:3px; transition: width 0.5s ease;"></div>
                            </div>
                        </div>

                        <!-- Escrituras -->
                        <div style="margin-bottom:0.75rem;">
                            <div style="display:flex; justify-content:space-between; font-size:0.75rem; margin-bottom:0.25rem; color:var(--text-primary);">
                                <span><i class="fa-solid fa-pen" style="margin-right:4px; color:${getBarColor(writesPct)};"></i> Escrituras (Writes)</span>
                                <strong style="color:${writesPct > 85 ? '#e74c3c' : 'var(--text-primary)'};">${writes.toLocaleString()} / ${maxWrites.toLocaleString()} (${writesPct.toFixed(1)}%)</strong>
                            </div>
                            <div style="height:6px; background:var(--border-color); border-radius:3px; overflow:hidden; display:flex;">
                                <div style="width:${writesPct}%; height:100%; background:${getBarColor(writesPct)}; border-radius:3px; transition: width 0.5s ease;"></div>
                            </div>
                            ${safe(writes > 15000 ? `<div style="color:#e74c3c; font-size:0.7rem; font-weight:bold; margin-top:3px;"><i class="fa-solid fa-triangle-exclamation"></i> ¡Advertencia: Acercándose al límite diario de 20k escrituras!</div>` : '')}
                        </div>

                        <!-- Eliminaciones -->
                        <div>
                            <div style="display:flex; justify-content:space-between; font-size:0.75rem; margin-bottom:0.25rem; color:var(--text-primary);">
                                <span><i class="fa-solid fa-trash" style="margin-right:4px; color:${getBarColor(deletesPct)};"></i> Eliminaciones (Deletes)</span>
                                <strong>${deletes.toLocaleString()} / ${maxDeletes.toLocaleString()} (${deletesPct.toFixed(1)}%)</strong>
                            </div>
                            <div style="height:6px; background:var(--border-color); border-radius:3px; overflow:hidden; display:flex;">
                                <div style="width:${deletesPct}%; height:100%; background:${getBarColor(deletesPct)}; border-radius:3px; transition: width 0.5s ease;"></div>
                            </div>
                        </div>
                    `;
                }, (err) => {
                    console.error("Error listening to real-time quota stats:", err);
                    if (progressContainer) {
                        progressContainer.innerHTML = html`<span style="color:var(--danger); font-size:0.8rem;"><i class="fa-solid fa-circle-exclamation"></i> Error al cargar cuotas: ${err.message}</span>`;
                    }
                });
            } else {
                if (progressContainer) {
                    progressContainer.innerHTML = '<span style="color:var(--text-muted); font-size:0.8rem;">Conexión a Firebase inactiva (modo sin conexión). No se pueden leer cuotas de la nube.</span>';
                }
            }
        }, 50);
    }
}
