import {
    getDatabase,
    saveDatabase,
    setupMunicipiosSelect,
    getGirosOptionsHtml,
    safe
} from '../../../app.js?v=91';
import {
    showToast,
    getBackendUrl
} from '../../utils.js?v=92';

export async function renderRegistroSaaS(container) {
    const db = getDatabase();
    const plans = await dataService.saas.getPlans();
    const coupons = await dataService.saas.getCoupons();
    window.saasSelectedLogoBase64 = ''; // Reset selected logo

    container.innerHTML = html`
        <div style="max-width:750px; margin:3rem auto; padding:2.5rem; background: var(--bg-sidebar); border: 1px solid var(--border-color); border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.3);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem; border-bottom:1px solid var(--border-color); padding-bottom:1.25rem;">
                <div>
                    <h2 style="font-family:'Outfit', sans-serif; font-size:1.85rem; font-weight:800; color:var(--text-primary);"><i class="fa-solid fa-gears" style="color:var(--primary); margin-right:0.5rem;"></i>Registrar Nuevo Taller</h2>
                    <p style="color:var(--text-secondary); font-size:0.85rem; margin-top:0.25rem;">Completa los datos comerciales y de facturación (FacturaLlama) para tu cuenta</p>
                </div>
                <a href="#landing" style="color:var(--text-secondary); text-decoration:none; font-size:0.85rem; font-weight:600;"><i class="fa-solid fa-arrow-left"></i> Volver</a>
            </div>
            
            <form id="saas-register-form" style="display:flex; flex-direction:column; gap:1.5rem;">
                <!-- 1. DATOS GENERALES -->
                <div>
                    <h3 style="font-size:1.1rem; color:var(--primary); border-left:3px solid var(--primary); padding-left:0.5rem; margin-bottom:1rem; font-weight:700;">Datos Generales</h3>
                    <div class="form-group" style="margin-bottom:1rem;">
                        <label>Nombre o Razón Social</label>
                        <input type="text" id="reg-taller-nombre" required placeholder="Ej: Taller Automotriz San José S.A. de C.V." style="padding:0.6rem;">
                    </div>
                    <div class="form-group" style="margin-bottom:1rem;">
                        <label>Nombre Comercial</label>
                        <input type="text" id="reg-taller-nombre-comercial" required placeholder="Ej: Taller San José" style="padding:0.6rem;">
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem; margin-bottom:1rem;">
                        <div class="form-group">
                            <label>Correo Electrónico</label>
                            <input type="email" id="reg-taller-correo" required placeholder="contacto@taller.com" style="padding:0.6rem;">
                        </div>
                        <div class="form-group">
                            <label>Teléfono de Contacto</label>
                            <input type="text" id="reg-taller-telefono" required placeholder="2222-2222" style="padding:0.6rem;">
                        </div>
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Tipo de Persona</label>
                            <select id="reg-taller-tipo-persona" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px;">
                                <option value="Natural">Natural</option>
                                <option value="Jurídica" selected>Jurídica</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Clasificación Tributaria</label>
                            <select id="reg-taller-clasificacion" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px;">
                                <option value="Otros" selected>Otros</option>
                                <option value="Pequeño contribuyente">Pequeño contribuyente</option>
                                <option value="Mediano contribuyente">Mediano contribuyente</option>
                                <option value="Gran contribuyente">Gran contribuyente</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>¿Es sujeto excluido?</label>
                            <select id="reg-taller-sujeto-excluido" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px;">
                                <option value="No" selected>No</option>
                                <option value="Sí">Sí</option>
                            </select>
                        </div>
                    </div>
                </div>

                <!-- 2. DATOS FISCALES -->
                <div style="border-top:1px solid var(--border-color); padding-top:1.25rem;">
                    <h3 style="font-size:1.1rem; color:var(--primary); border-left:3px solid var(--primary); padding-left:0.5rem; margin-bottom:1rem; font-weight:700;">Datos Fiscales</h3>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem; margin-bottom:1rem;">
                        <div class="form-group">
                            <label>Tipo de Documento</label>
                            <select id="reg-taller-tipo-doc" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px;">
                                <option value="NIT" selected>NIT (Empresa/Persona)</option>
                                <option value="DUI">DUI (Persona Natural)</option>
                                <option value="Pasaporte">Pasaporte</option>
                                <option value="Carnet de Extranjería">Carnet de Extranjería</option>
                                <option value="Otro">Otro</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Número de Documento</label>
                            <input type="text" id="reg-taller-num-doc" required placeholder="0614-111111-101-1" style="padding:0.6rem;">
                        </div>
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>NRC (Registro Contribuyente)</label>
                            <input type="text" id="reg-taller-nrc" required placeholder="123456-7" style="padding:0.6rem;">
                        </div>
                        <div class="form-group">
                            <label>Giro / Actividad Económica</label>
                            <select id="reg-taller-giro" required style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px; width: 100%;">
                                ${safe(getGirosOptionsHtml())}
                            </select>
                        </div>
                    </div>
                </div>

                <!-- 3. DIRECCIÓN -->
                <div style="border-top:1px solid var(--border-color); padding-top:1.25rem;">
                    <h3 style="font-size:1.1rem; color:var(--primary); border-left:3px solid var(--primary); padding-left:0.5rem; margin-bottom:1rem; font-weight:700;">Dirección</h3>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1rem; margin-bottom:1rem;">
                        <div class="form-group">
                            <label>País</label>
                            <select id="reg-taller-pais" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px;">
                                <option value="El Salvador" selected>El Salvador</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Departamento</label>
                            <select id="reg-taller-departamento" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px;">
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
                            <select id="reg-taller-municipio" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px;">
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Dirección Comercial Detallada</label>
                        <input type="text" id="reg-taller-direccion" required placeholder="Carr. Sonsonate, col. Cuyagualo #16" style="padding:0.6rem;">
                    </div>
                </div>

                <!-- 4. LOGOTIPO -->
                <div style="border-top:1px solid var(--border-color); padding-top:1.25rem;">
                    <h3 style="font-size:1.1rem; color:var(--primary); border-left:3px solid var(--primary); padding-left:0.5rem; margin-bottom:1rem; font-weight:700;">Logotipo del Taller (Para Documentos)</h3>
                    <div class="form-group">
                        <label>Subir Logotipo (Formatos recomendados: PNG, JPG)</label>
                        <input type="file" id="reg-taller-logo" accept="image/*" style="padding:0.4rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; width:100%;">
                    </div>
                    <div id="reg-logo-preview-container" style="display:none; margin-top:1rem; text-align:center;">
                        <span style="display:block; font-size:0.75rem; color:var(--text-secondary); margin-bottom:0.4rem;">Vista Previa del Logotipo:</span>
                        <img id="reg-logo-preview" style="max-height:85px; max-width:200px; object-fit:contain; border:1px solid var(--border-color); border-radius:6px; padding:6px; background:#f8fafc;" />
                    </div>
                </div>

                <!-- 5. CUENTA DE ACCESO -->
                <div style="border-top:1px solid var(--border-color); padding-top:1.25rem;">
                    <h3 style="font-size:1.1rem; color:var(--primary); border-left:3px solid var(--primary); padding-left:0.5rem; margin-bottom:1rem; font-weight:700;">Cuenta del Administrador</h3>
                    <div class="form-row" style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                        <div class="form-group">
                            <label>Nombre Completo del Administrador</label>
                            <input type="text" id="reg-prop-nombre" required placeholder="Tu Nombre y Apellido" style="padding:0.6rem;">
                        </div>
                        <div class="form-group">
                            <label>Contraseña de Acceso</label>
                            <input type="password" id="reg-prop-pass" required minlength="4" placeholder="Mínimo 4 caracteres" style="padding:0.6rem;">
                        </div>
                    </div>
                </div>
                
                <button type="submit" class="btn btn-primary" style="margin-top:1rem; padding:0.9rem; font-size:1.05rem; font-weight:700;"><i class="fa-solid fa-circle-check"></i> Registrar Taller y Activar</button>
            </form>
        </div>
    `;

    // Bind file upload to base64 preview with automatic canvas compression (<50KB)
    setTimeout(() => {
        const logoInput = document.getElementById('reg-taller-logo');
        if (logoInput) {
            logoInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (readerEvent) => {
                        const img = new Image();
                        img.onload = () => {
                            const canvas = document.createElement('canvas');
                            const maxDim = 250;
                            let width = img.width;
                            let height = img.height;
                            if (width > height) {
                                if (width > maxDim) {
                                    height = Math.round((height * maxDim) / width);
                                    width = maxDim;
                                }
                            } else {
                                if (height > maxDim) {
                                    width = Math.round((width * maxDim) / height);
                                    height = maxDim;
                                }
                            }
                            canvas.width = width;
                            canvas.height = height;
                            const ctx = canvas.getContext('2d');
                            ctx.drawImage(img, 0, 0, width, height);
                            
                            const compressedBase64 = canvas.toDataURL('image/jpeg', 0.82);
                            window.saasSelectedLogoBase64 = compressedBase64;
                            
                            const previewImg = document.getElementById('reg-logo-preview');
                            const previewContainer = document.getElementById('reg-logo-preview-container');
                            if (previewImg && previewContainer) {
                                previewImg.src = compressedBase64;
                                previewContainer.style.display = 'block';
                            }
                        };
                        img.src = readerEvent.target.result;
                    };
                    reader.readAsDataURL(file);
                }
            });
        }
        setupMunicipiosSelect('reg-taller-departamento', 'reg-taller-municipio', 'La Libertad Oeste');
    }, 50);
    
    const form = document.getElementById('saas-register-form');
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const currentDb = getDatabase();
        const email = document.getElementById('reg-taller-correo').value;
        const pass = document.getElementById('reg-prop-pass').value;
        
        const submitBtn = form.querySelector('button[type="submit"]');
        const origHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Registrando taller...';

        const registerRequest = async (uid, isRecovery = false) => {
            const requestData = {
                id: uid,
                nombre: document.getElementById('reg-taller-nombre').value,
                alias: document.getElementById('reg-taller-nombre-comercial').value,
                nombre_comercial: document.getElementById('reg-taller-nombre-comercial').value,
                giro: (() => { const el = document.getElementById('reg-taller-giro'); return el.options[el.selectedIndex].getAttribute('data-desc') || el.value; })(),
                direccion: document.getElementById('reg-taller-direccion').value,
                telefono: document.getElementById('reg-taller-telefono').value,
                correo: email,
                nit: document.getElementById('reg-taller-tipo-doc').value === 'NIT' ? document.getElementById('reg-taller-num-doc').value : '',
                nrc: document.getElementById('reg-taller-nrc').value,
                logoText: document.getElementById('reg-taller-nombre-comercial').value.substring(0, 15).toUpperCase(),
                logoTagline: 'Servicio Automotriz Especializado',
                tipo_persona: document.getElementById('reg-taller-tipo-persona').value,
                clasificacion_tributaria: document.getElementById('reg-taller-clasificacion').value,
                sujeto_excluido: document.getElementById('reg-taller-sujeto-excluido').value,
                tipo_documento: document.getElementById('reg-taller-tipo-doc').value,
                num_documento: document.getElementById('reg-taller-num-doc').value,
                actividad_economica: document.getElementById('reg-taller-giro').value,
                pais: document.getElementById('reg-taller-pais').value,
                departamento: document.getElementById('reg-taller-departamento').value,
                municipio: document.getElementById('reg-taller-municipio').value,
                logo: window.saasSelectedLogoBase64 || '',
                
                propietario: document.getElementById('reg-prop-nombre').value,
                status: 'pendiente',
                createdAt: Date.now(),
                plan: 'Por Asignar (SuperAdmin)',
                precio_mensual: 0,
                cupon_usado: null,
                suscripcion_status: 'demo',
                proximo_pago: Date.now() + 7 * 24 * 60 * 60 * 1000,
                dte_config: {
                    apiKey: 'test_sk_mecanicos_default_sandbox_key_998877',
                    ambiente: '00',
                    mhCode: '0001',
                    posNumber: '1',
                    backendUrl: ''
                }
            };
            
            try {
                await dataService.saas.createRequest(requestData);
                // Cerrar sesión inmediatamente para que no queden autenticados
                if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
                    await firebase.auth().signOut();
                }
                
                currentDb.saas_state = {
                    status: 'pending',
                    workshopData: requestData,
                    termsSigned: false,
                    signatureName: '',
                    signedAt: null
                };
                saveDatabase(currentDb);
                showToast(isRecovery ? "¡Solicitud recuperada y enviada con éxito! Está pendiente de aprobación por el Administrador." : "¡Taller registrado con éxito! Tu solicitud está pendiente de aprobación por el Administrador.", "success");
                window.location.hash = 'landing';
                handleRouting();
            } catch (err) {
                console.error("Error al registrar el taller:", err);
                // Si la creación de la solicitud falló y tenemos el usuario recién creado, intentamos rollback
                if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser && !isRecovery) {
                    try {
                        await firebase.auth().currentUser.delete();
                        console.log("Rollback exitoso: usuario de Firebase Auth eliminado tras fallo en Firestore.");
                    } catch (delErr) {
                        console.warn("No se pudo hacer rollback en Firebase Auth:", delErr);
                    }
                }
                showToast("Error al guardar la solicitud: " + err.message, "error");
                submitBtn.disabled = false;
                submitBtn.innerHTML = origHtml;
            }
        };

        if (typeof firebase !== 'undefined' && firebase.apps.length > 0) {
            firebase.auth().createUserWithEmailAndPassword(email, pass)
                .then((userCredential) => {
                    registerRequest(userCredential.user.uid, false);
                })
                .catch(async (error) => {
                    console.error("Error al crear usuario en Firebase Auth:", error);
                    
                    // AUTO-RECUPERACIÓN: Si el usuario ya existe en Firebase Auth (registro previo incompleto)
                    if (error.code === 'auth/email-already-in-use') {
                        try {
                            submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando solicitud existente...';
                            const cred = await firebase.auth().signInWithEmailAndPassword(email, pass);
                            const uid = cred.user.uid;
                            
                            // Verificar si ya existe solicitud en Firestore
                            let existingReq = null;
                            if (typeof dbFirestore !== 'undefined' && dbFirestore) {
                                const docSnap = await dbFirestore.collection("saas_requests").doc(uid).get();
                                if (docSnap.exists) {
                                    existingReq = docSnap.data();
                                }
                            }
                            
                            if (existingReq) {
                                await firebase.auth().signOut();
                                if (existingReq.status === 'pendiente') {
                                    showToast("Tu solicitud ya fue recibida anteriormente y está pendiente de aprobación por el Administrador.", "info");
                                } else if (existingReq.status === 'approved_terms_pending') {
                                    showToast("Tu solicitud ya fue aprobada. Inicia sesión para firmar los términos.", "success");
                                } else {
                                    showToast("Tu taller ya está registrado. Por favor inicia sesión.", "info");
                                }
                                submitBtn.disabled = false;
                                submitBtn.innerHTML = origHtml;
                                window.location.hash = 'landing';
                                handleRouting();
                                return;
                            } else {
                                // Es un registro incompleto/huérfano: creamos su solicitud en Firestore
                                console.log("Cuenta huérfana detectada. Creando solicitud en Firestore...");
                                await registerRequest(uid, true);
                                return;
                            }
                        } catch (recovErr) {
                            console.error("Fallo en auto-recuperación de cuenta existente:", recovErr);
                            showToast("Este correo ya está registrado con otra contraseña. Si es tu cuenta, inicia sesión o usa la contraseña con la que te registraste.", "warning");
                            submitBtn.disabled = false;
                            submitBtn.innerHTML = origHtml;
                            return;
                        }
                    }
                    
                    showToast(`Error al crear la cuenta: ${error.message}`, "error");
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = origHtml;
                });
        } else {
            const mockUid = 'REQ-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
            registerRequest(mockUid, false);
        }
    });
}


export function renderSuspendedSaaS(container) {
    const db = getDatabase();
    const saas = db.saas_state || { status: 'guest' };
    const workshop = saas.workshopData || {};
    const workshopName = workshop.nombre || 'tu taller';
    
    container.innerHTML = html`
        <div style="max-width: 650px; margin: 6rem auto; padding: 3rem; background: var(--bg-sidebar); border: 1px solid var(--danger); border-radius: 12px; text-align: center; box-shadow: 0 10px 30px rgba(239, 68, 68, 0.15);">
            <div style="font-size: 5rem; color: var(--danger); margin-bottom: 1.5rem;">
                <i class="fa-solid fa-triangle-exclamation"></i>
            </div>
            <h2 style="font-family:'Outfit', sans-serif; font-size: 2rem; font-weight: 800; color: var(--text-primary); margin-bottom: 1rem;">
                Acceso Suspendido
            </h2>
            <p style="color: var(--text-secondary); font-size: 1.05rem; line-height: 1.6; margin-bottom: 2rem;">
                La suscripción para el taller <strong>${workshopName}</strong> se encuentra temporalmente inhabilitada.<br>
                Esto puede deberse a un saldo pendiente de pago o a la finalización del período de prueba.
            </p>
            
            <div style="background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 8px; padding: 1.5rem; margin-bottom: 2rem; display: flex; justify-content: space-around; align-items: center;">
                <div style="text-align: left;">
                    <span style="font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em;">Concepto</span>
                    <strong style="display: block; font-size: 1rem; color: var(--text-primary); margin-top: 0.25rem;">Mensualidad Mecanic OS</strong>
                </div>
                <div style="text-align: right;">
                    <span style="font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em;">Total Pendiente</span>
                    <strong style="display: block; font-size: 1.5rem; color: var(--danger); margin-top: 0.25rem;">$${Number(workshop.precio_mensual || 0).toFixed(2)}</strong>
                </div>
            </div>
            
            <p style="font-size: 0.9rem; color: var(--text-muted); margin-bottom: 1.5rem;">
                Para restablecer tu acceso, puedes realizar tu pago de manera inmediata en línea o contactar con administración en 
                <a href="mailto:ventas@forbiddensoluciones.com" style="color: var(--primary); text-decoration: none; font-weight: 600;">ventas@forbiddensoluciones.com</a>.
            </p>
            
            <div style="display:flex; flex-direction:column; gap:0.75rem; max-width:300px; margin:0 auto;">
                <a href="#pago-suscripcion?id=${workshop.id}" class="btn btn-primary" style="padding:0.75rem;"><i class="fa-solid fa-credit-card"></i> Pagar Mensualidad en Línea</a>
                <a href="#landing" class="btn btn-secondary" style="padding:0.75rem;"><i class="fa-solid fa-house"></i> Volver a Landing</a>
            </div>
        </div>
    `;
}



export function renderPagoSuscripcionSaaS(container, queryParams) {
    const db = getDatabase();
    const targetId = queryParams.id || (db.saas_state && db.saas_state.workshopData && db.saas_state.workshopData.id);
    const ws = (db.solicitudes_registro || []).find(s => s.id === targetId);
    
    if (!ws) {
        container.innerHTML = html`
            <div style="max-width: 500px; margin: 8rem auto; padding: 3rem; background: var(--bg-sidebar); border: 1px solid var(--border-color); border-radius: 12px; text-align: center;">
                <div style="font-size: 4rem; color: var(--danger); margin-bottom: 1rem;">
                    <i class="fa-solid fa-circle-exclamation"></i>
                </div>
                <h2 style="font-family:'Outfit', sans-serif; color: var(--text-primary);">Taller no encontrado</h2>
                <p style="color: var(--text-secondary); margin-bottom: 2rem;">El enlace de pago no corresponde a ningún taller registrado o está incompleto.</p>
                <a href="#landing" class="btn btn-primary">Volver al Inicio</a>
            </div>
        `;
        return;
    }
    
    const originalPlan = (db.saas_plans || []).find(p => p.nombre === ws.plan) || { precio: 75.00 };
    let finalPrice = ws.precio_mensual || originalPlan.precio;
    let selectedCoupon = null;
    
    if (ws.cupon_usado) {
        selectedCoupon = (db.saas_coupons || []).find(c => c.codigo === ws.cupon_usado);
    }
    
    container.innerHTML = html`
        <div style="max-width: 900px; margin: 4rem auto; padding: 1.5rem;" class="saas-container">
            <!-- Loading Overlay (hidden initially) -->
            <div id="payment-loading-overlay" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(15, 23, 42, 0.95); z-index:9999; justify-content:center; align-items:center; flex-direction:column; gap:1.5rem;">
                <div class="spinner-large" style="border: 4px solid rgba(99, 102, 241, 0.1); border-left-color: var(--primary); border-radius: 50%; width: 70px; height: 70px; animation: spin 1s linear infinite;"></div>
                <h3 id="loading-step-text" style="font-family:'Outfit', sans-serif; color:#fff; font-size:1.35rem; font-weight:600; text-align:center; transition: all 0.3s;">Procesando pago seguro...</h3>
                <p style="color:var(--text-muted); font-size:0.9rem;">No cierres esta pestaña ni recargues la página.</p>
            </div>

            <!-- Page Header -->
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem; border-bottom:1px solid var(--border-color); padding-bottom:1rem;">
                <div>
                    <h2 style="font-family:'Outfit', sans-serif; font-size:2rem; font-weight:800; color:var(--text-primary);"><i class="fa-solid fa-shield-halved" style="color:var(--primary);"></i> Pasarela de Pago Seguro</h2>
                    <p style="color:var(--text-secondary); font-size:0.85rem; margin-top:0.25rem;">Servicio de suscripción y facturación integrada para Mecanic OS</p>
                </div>
                <a href="#landing" style="color:var(--text-secondary); text-decoration:none; font-size:0.85rem;"><i class="fa-solid fa-arrow-left"></i> Cancelar y Volver</a>
            </div>

            <div style="display:grid; grid-template-columns: 1.1fr 0.9fr; gap:2rem;" id="checkout-grid">
                <!-- Info Column (Left) -->
                <div style="display:flex; flex-direction:column; gap:1.5rem;">
                    <div class="glass-card" style="padding:2rem; flex:1; display:flex; flex-direction:column; justify-content:space-between;">
                        <div>
                            <span style="font-size:0.75rem; background:rgba(99, 102, 241, 0.1); color:var(--primary); padding:4px 8px; border-radius:4px; font-weight:bold; text-transform:uppercase; letter-spacing:0.05em;">Tu Plan Seleccionado</span>
                            <h3 style="font-family:'Outfit', sans-serif; font-size:1.8rem; font-weight:800; color:#fff; margin:0.75rem 0 0.5rem 0;">Plan ${ws.plan}</h3>
                            <p style="color:var(--text-secondary); font-size:0.85rem; line-height:1.5; margin-bottom:1.5rem;">${originalPlan.descripcion || 'Acceso completo a las herramientas y automatizaciones del sistema.'}</p>
                            
                            <div style="display:flex; flex-direction:column; gap:0.65rem; margin-bottom:1.5rem;">
                                ${safe((originalPlan.features || ['Gestión de taller integrada', 'Facturación electrónica DTE', 'Soporte prioritario']).map(f => `
                                    <div style="display:flex; align-items:center; gap:0.5rem; font-size:0.85rem; color:var(--text-secondary);">
                                        <i class="fa-solid fa-circle-check" style="color:var(--success); font-size:0.95rem;"></i>
                                        <span>${f}</span>
                                    </div>
                                `).join(''))}
                            </div>
                        </div>
                        
                        <div style="border-top:1px solid var(--border-color); padding-top:1.25rem; font-size:0.8rem; color:var(--text-muted); display:flex; flex-direction:column; gap:0.5rem;">
                            <div style="display:flex; align-items:center; gap:0.5rem;">
                                <i class="fa-solid fa-lock" style="color:var(--success);"></i>
                                <span>Conexión cifrada SSL de 256 bits</span>
                            </div>
                            <div style="display:flex; align-items:center; gap:0.5rem;">
                                <i class="fa-solid fa-credit-card" style="color:var(--primary);"></i>
                                <span>Cobros recurrentes autorizados por Wompi SV</span>
                            </div>
                            <div style="display:flex; align-items:center; gap:0.5rem;">
                                <i class="fa-solid fa-file-invoice-dollar" style="color:var(--info);"></i>
                                <span>Factura electrónica oficial emitida de inmediato</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Checkout Column (Right) -->
                <div style="display:flex; flex-direction:column; gap:1.5rem;">
                    <!-- Taller Card -->
                    <div class="glass-card" style="padding:1.5rem;">
                        <h4 style="font-family:'Outfit', sans-serif; font-size:0.95rem; color:var(--primary); margin:0 0 0.75rem 0;">Taller Contribuyente</h4>
                        <div style="display:flex; flex-direction:column; gap:0.5rem; font-size:0.8rem; color:var(--text-secondary);">
                            <div>Taller: <strong style="color:var(--text-primary);">${ws.nombre}</strong></div>
                            <div>Representante: <span style="color:var(--text-primary);">${ws.propietario}</span></div>
                            <div>NIT/DUI: <span style="color:var(--text-primary);">${ws.num_documento || ws.nit || 'N/A'}</span></div>
                        </div>
                    </div>

                    <!-- Pago Card -->
                    <div class="glass-card" style="padding:1.75rem; display:flex; flex-direction:column; gap:1.25rem;">
                        <h4 style="font-family:'Outfit', sans-serif; font-size:1.1rem; color:var(--text-primary); margin:0;">Resumen del Pedido</h4>
                        
                        <div style="display:flex; flex-direction:column; gap:0.75rem; font-size:0.85rem; border-bottom:1px solid var(--border-color); padding-bottom:1rem;">
                            <div style="display:flex; justify-content:space-between;">
                                <span style="color:var(--text-secondary);">Suscripción Mensual:</span>
                                <span style="color:var(--text-primary);">$${originalPlan.precio.toFixed(2)}</span>
                            </div>
                            
                            <!-- Coupon Form -->
                            <div class="form-group" style="margin:0.25rem 0 0.5rem 0;">
                                <label style="font-size:0.75rem; color:var(--text-muted);">¿Tienes un cupón de descuento?</label>
                                <div style="display:flex; gap:0.4rem; margin-top:0.25rem;">
                                    <input type="text" id="checkout-coupon" value="${ws.cupon_usado || ''}" placeholder="CUPÓN" style="padding:0.4rem 0.6rem; text-transform:uppercase; font-size:0.8rem; background:rgba(0,0,0,0.1); border:1px solid var(--border-color); color:#fff; border-radius:4px; flex:1;">
                                    <button type="button" id="btn-checkout-coupon" class="btn btn-secondary" style="padding:0.4rem 0.8rem; font-size:0.8rem;">Aplicar</button>
                                </div>
                                <div id="checkout-coupon-msg" style="font-size:0.75rem; margin-top:0.25rem;"></div>
                            </div>
                            
                            <div id="checkout-discount-row" style="display:${selectedCoupon ? 'flex' : 'none'}; justify-content:space-between; color:var(--success); font-weight:500;">
                                <span id="checkout-discount-label">Descuento (${selectedCoupon ? selectedCoupon.codigo : ''}):</span>
                                <span id="checkout-discount-val">-$0.00</span>
                            </div>
                        </div>

                        <div style="display:flex; justify-content:space-between; align-items:center; font-size:1.15rem; font-weight:700;">
                            <span style="color:var(--text-primary);">Total Mensual:</span>
                            <span style="color:var(--primary); font-size:1.5rem;" id="checkout-total-val">$${finalPrice.toFixed(2)}</span>
                        </div>
                        
                        <div style="display:flex; flex-direction:column; gap:0.5rem; margin-top:0.5rem;">
                            <button type="button" id="btn-wompi-checkout-submit" class="btn btn-primary" style="padding:0.9rem; font-size:1rem; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; display:flex; justify-content:center; align-items:center; gap:0.5rem; cursor:pointer;"><i class="fa-solid fa-credit-card"></i> Suscribirse con Wompi</button>
                            <span style="font-size:0.7rem; color:var(--text-muted); text-align:center; line-height:1.3;">Al suscribirte, autorizas a Wompi a realizar cargos automáticos mensuales en tu tarjeta por el monto indicado. Puedes cancelar cuando quieras.</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    // JavaScript behavior within pasarela
    setTimeout(() => {
        const checkoutCoupon = document.getElementById('checkout-coupon');
        const applyCouponBtn = document.getElementById('btn-checkout-coupon');
        const discountRow = document.getElementById('checkout-discount-row');
        const discountLabel = document.getElementById('checkout-discount-label');
        const discountVal = document.getElementById('checkout-discount-val');
        const totalValEl = document.getElementById('checkout-total-val');
        const couponMsg = document.getElementById('checkout-coupon-msg');
        
        // Coupon logic
        function applyCouponCode(code) {
            if (!code) {
                selectedCoupon = null;
                if (discountRow) discountRow.style.display = 'none';
                finalPrice = originalPlan.precio;
                if (totalValEl) totalValEl.textContent = `$${finalPrice.toFixed(2)}`;
                if (couponMsg) couponMsg.innerHTML = '';
                return;
            }

            const currentDb = getDatabase();
            const coupon = (currentDb.saas_coupons || []).find(c => c.codigo === code && c.activo);

            if (coupon) {
                selectedCoupon = coupon;
                let discount = 0;
                if (coupon.tipo === 'porcentaje') {
                    discount = originalPlan.precio * (coupon.valor / 100);
                } else if (coupon.tipo === 'fijo') {
                    discount = Math.min(originalPlan.precio, coupon.valor);
                }
                finalPrice = Math.max(0, originalPlan.precio - discount);
                
                if (discountRow) discountRow.style.display = 'flex';
                if (discountLabel) discountLabel.textContent = `Descuento (${coupon.codigo}):`;
                if (discountVal) discountVal.textContent = `-$${discount.toFixed(2)}`;
                if (totalValEl) totalValEl.textContent = `$${finalPrice.toFixed(2)}`;
                if (couponMsg) couponMsg.innerHTML = html`<span style="color:var(--success);"><i class="fa-solid fa-check"></i> Cupón válido aplicado</span>`;
                showToast("Cupón de descuento aplicado con éxito.", "success");
            } else {
                selectedCoupon = null;
                if (discountRow) discountRow.style.display = 'none';
                finalPrice = originalPlan.precio;
                if (totalValEl) totalValEl.textContent = `$${finalPrice.toFixed(2)}`;
                if (couponMsg) couponMsg.innerHTML = html`<span style="color:var(--danger);"><i class="fa-solid fa-circle-xmark"></i> Cupón inválido</span>`;
                showToast("Código de cupón inválido o vencido.", "error");
            }
        }

        if (applyCouponBtn) {
            applyCouponBtn.addEventListener('click', () => {
                applyCouponCode(checkoutCoupon.value.trim().toUpperCase());
            });
        }

        // Run initial coupon apply if workshop registered with a coupon
        if (ws.cupon_usado) {
            applyCouponCode(ws.cupon_usado);
        }

        // Click handler for Wompi checkout submit
        const checkoutSubmitBtn = document.getElementById('btn-wompi-checkout-submit');
        if (checkoutSubmitBtn) {
            checkoutSubmitBtn.addEventListener('click', () => {
                const overlay = document.getElementById('payment-loading-overlay');
                const stepText = document.getElementById('loading-step-text');
                if (overlay) overlay.style.display = 'flex';
                if (stepText) stepText.textContent = "Conectando con Wompi SV...";

                const currentDb = getDatabase();
                const saasConfig = currentDb.saas_config || { wompi: {} };
                const today = new Date();
                const diaDePago = today.getDate(); // 1-31

                const payload = {
                    workshopId: targetId,
                    workshopName: ws.nombre,
                    planName: ws.plan,
                    amount: finalPrice,
                    diaDePago: diaDePago,
                    wompiConfig: saasConfig.wompi
                };

                const backendUrl = getBackendUrl(currentDb);
                fetch(`${backendUrl}/api/wompi/create-link`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                })
                .then(res => res.json())
                .then(data => {
                    if (data.success) {
                        if (stepText) stepText.textContent = "Redireccionando a la pasarela de Wompi...";
                        
                        // Save Wompi details
                        ws.idEnlace = data.idEnlace;
                        ws.urlEnlace = data.urlEnlace;
                        ws.cupon_usado = selectedCoupon ? selectedCoupon.codigo : null;
                        ws.precio_mensual = finalPrice;
                        
                        dataService.saas.updateRequestStatus(targetId, ws.status, {
                            idEnlace: data.idEnlace,
                            urlEnlace: data.urlEnlace,
                            cupon_usado: ws.cupon_usado,
                            precio_mensual: ws.precio_mensual
                        }).then(() => {
                            saveDatabase(currentDb);
                            setTimeout(() => {
                                window.location.href = data.urlEnlace;
                            }, 800);
                        });
                    } else {
                        if (overlay) overlay.style.display = 'none';
                        showToast(`Error de Wompi: ${data.message || 'No se pudo generar el enlace.'}`, "error");
                    }
                })
                .catch(err => {
                    if (overlay) overlay.style.display = 'none';
                    console.error("Wompi Link Generation Error:", err);
                    showToast("Error de conexión al generar el enlace de pago.", "error");
                });
            });
        }
    }, 50);
}

// STANDALONE GLOBAL SUCCESS STATE RENDERER


export function renderSuccessState(container, payment, workshop) {
    container.innerHTML = html`
        <div style="max-width: 600px; margin: 4rem auto; padding: 3rem; background: var(--bg-sidebar); border: 1px solid var(--success); border-radius: 12px; text-align: center;" class="saas-container">
            <div style="font-size: 5rem; color: var(--success); margin-bottom: 1.5rem;">
                <i class="fa-solid fa-circle-check"></i>
            </div>
            <h2 style="font-family:'Outfit', sans-serif; font-size: 2rem; font-weight: 800; color: var(--text-primary); margin-bottom: 1rem;">
                ¡Suscripción Procesada con Éxito!
            </h2>
            <p style="color: var(--text-secondary); font-size: 1.05rem; line-height: 1.6; margin-bottom: 2rem;">
                La suscripción de <strong>${workshop.nombre}</strong> ha sido activada/renovada exitosamente. Tu acceso a la plataforma está habilitado por los próximos 30 días.
            </p>

            <div style="background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: 8px; padding: 1.5rem; margin-bottom: 2rem; text-align: left; font-size: 0.9rem;">
                <div style="display:flex; justify-content:space-between; margin-bottom:0.5rem;">
                    <span style="color:var(--text-muted);">Comprobante:</span>
                    <strong style="color:var(--text-primary); font-family:monospace;">${payment.factura}</strong>
                </div>
                <div style="display:flex; justify-content:space-between; margin-bottom:0.5rem;">
                    <span style="color:var(--text-muted);">Monto Pagado:</span>
                    <strong style="color:var(--success);">$${Number(payment.monto).toFixed(2)} USD</strong>
                </div>
                <div style="display:flex; justify-content:space-between; margin-bottom:0.5rem;">
                    <span style="color:var(--text-muted);">Método:</span>
                    <span style="color:var(--text-primary);">${payment.metodo}</span>
                </div>
                <div style="display:flex; justify-content:space-between;">
                    <span style="color:var(--text-muted);">Próximo Pago:</span>
                    <strong style="color:var(--text-primary);">${new Date(workshop.proximo_pago).toLocaleDateString()}</strong>
                </div>
            </div>

            <div style="display:flex; gap:1rem;">
                <a href="#taller-dashboard" class="btn btn-primary" style="flex:1; padding:0.8rem;"><i class="fa-solid fa-gauge"></i> Entrar a Mecanic OS</a>
                <a href="#landing" class="btn btn-secondary" style="flex:1; padding:0.8rem;"><i class="fa-solid fa-house"></i> Volver a Landing</a>
            </div>
        </div>
    `;
    showToast("Membresía activada con éxito.", "success");
}

// WOMPI RETURN CALLBACK ROUTE RENDERER


export function renderPagoSuscripcionWompiCallback(container, queryParams) {
    const id = queryParams.id;
    const idEnlace = queryParams.idEnlace;
    const status = queryParams.status;

    if (!id || !idEnlace || status !== 'success') {
        container.innerHTML = html`
            <div style="max-width: 500px; margin: 8rem auto; padding: 3rem; background: var(--bg-sidebar); border: 1px solid var(--danger); border-radius: 12px; text-align: center;">
                <div style="font-size: 4rem; color: var(--danger); margin-bottom: 1rem;">
                    <i class="fa-solid fa-circle-xmark"></i>
                </div>
                <h2 style="font-family:'Outfit', sans-serif; color: var(--text-primary);">Error de Afiliación</h2>
                <p style="color: var(--text-secondary); margin-bottom: 2rem;">No pudimos confirmar la afiliación recurrente de Wompi. Si realizaste el pago y crees que es un error, por favor contacta con soporte.</p>
                <a href="#landing" class="btn btn-primary">Volver al Inicio</a>
            </div>
        `;
        return;
    }

    container.innerHTML = html`
        <div style="max-width: 600px; margin: 6rem auto; padding: 3rem; background: var(--bg-sidebar); border: 1px solid var(--border-color); border-radius: 12px; text-align: center;" class="saas-container">
            <div class="spinner-large" style="border: 4px solid rgba(99, 102, 241, 0.1); border-left-color: var(--primary); border-radius: 50%; width: 60px; height: 60px; animation: spin 1s linear infinite; margin: 0 auto 1.5rem auto;"></div>
            <h2 id="callback-title" style="font-family:'Outfit', sans-serif; font-size: 1.75rem; font-weight: 800; color: var(--text-primary); margin-bottom: 1rem;">
                Verificando Suscripción con Wompi
            </h2>
            <p id="callback-desc" style="color: var(--text-secondary); font-size: 1rem; line-height: 1.6; margin-bottom: 1.5rem;">
                Conectando con la pasarela de pagos para confirmar tu registro recurrente...
            </p>
            <div id="callback-action-container" style="display:none; justify-content:center; gap:1rem;">
                <button type="button" id="btn-reverify-wompi" class="btn btn-primary" style="padding:0.75rem 1.5rem;"><i class="fa-solid fa-sync"></i> Reintentar Verificación</button>
                <a href="#landing" class="btn btn-secondary" style="padding:0.75rem 1.5rem;">Ir a Inicio</a>
            </div>
        </div>
    `;

    function verifySubscription() {
        const db = getDatabase();
        const saasConfig = db.saas_config || { wompi: {} };
        const actionContainer = document.getElementById('callback-action-container');
        const titleEl = document.getElementById('callback-title');
        const descEl = document.getElementById('callback-desc');

        if (actionContainer) actionContainer.style.display = 'none';

        const backendUrl = getBackendUrl(db);
        fetch(`${backendUrl}/api/wompi/check-subscription`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idEnlace: idEnlace, wompiConfig: saasConfig.wompi })
        })
        .then(res => res.json())
        .then(data => {
            if (data.success && data.subscribed) {
                const currentDb = getDatabase();
                const targetWs = currentDb.solicitudes_registro.find(s => s.id === id);
                
                if (targetWs) {
                    const existingPayment = (currentDb.saas_payments || []).find(p => p.wompiEnlaceId === idEnlace);
                    if (existingPayment) {
                        console.log("Wompi Callback: Payment already recorded. Showing success state.");
                        renderSuccessState(container, existingPayment, targetWs);
                        return;
                    }

                    const nextFacturaNum = 'SUS-' + new Date().getFullYear() + '-' + String((currentDb.saas_payments || []).length + 1).padStart(3, '0');
                    
                    const newPayment = {
                        id: 'PAY-' + Date.now().toString().slice(-4),
                        workshopId: id,
                        workshopName: targetWs.nombre,
                        plan: targetWs.plan,
                        monto: targetWs.precio_mensual || 75.00,
                        subtotal: targetWs.precio_mensual || 75.00,
                        descuento_aplicado: 0,
                        cupon_usado: targetWs.cupon_usado || null,
                        fecha: Date.now(),
                        factura: nextFacturaNum,
                        metodo: 'Suscripción Recurrente (Wompi SV)',
                        wompiEnlaceId: idEnlace,
                        estado: 'completado'
                    };
                    
                    if (!currentDb.saas_payments) currentDb.saas_payments = [];
                    currentDb.saas_payments.push(newPayment);

                    targetWs.suscripcion_status = 'activo';
                    targetWs.proximo_pago = Date.now() + 30 * 24 * 60 * 60 * 1000;

                    if (currentDb.saas_state && currentDb.saas_state.workshopData && currentDb.saas_state.workshopData.id === id) {
                        currentDb.saas_state.status = 'active';
                        currentDb.saas_state.workshopData = targetWs;
                        currentDb.saas_state.termsSigned = true;
                    }

                    saveDatabase(currentDb).then(() => {
                        if (typeof window !== 'undefined' && typeof window.emitSubscriptionDTE === 'function') {
                            window.emitSubscriptionDTE(newPayment, targetWs);
                        }
                        renderSuccessState(container, newPayment, targetWs);
                    });
                } else {
                    if (titleEl) titleEl.textContent = "Error de Datos";
                    if (descEl) descEl.textContent = "La cuenta del taller asociada a este pago no pudo ser localizada.";
                    if (actionContainer) actionContainer.style.display = 'flex';
                }
            } else {
                if (titleEl) titleEl.textContent = "Suscripción Pendiente";
                if (descEl) descEl.textContent = "Wompi aún no ha reportado una suscripción activa para este enlace. Si acabas de realizar el pago, puede tardar un momento en registrarse.";
                if (actionContainer) actionContainer.style.display = 'flex';
            }
        })
        .catch(err => {
            console.error("Wompi Callback verification error:", err);
            if (titleEl) titleEl.textContent = "Error de Red";
            if (descEl) descEl.textContent = "Ocurrió un error al intentar validar tu suscripción. Por favor reintenta la verificación.";
            if (actionContainer) actionContainer.style.display = 'flex';
        });
    }

    setTimeout(() => {
        verifySubscription();
        
        const reverifyBtn = document.getElementById('btn-reverify-wompi');
        if (reverifyBtn) {
            reverifyBtn.addEventListener('click', verifySubscription);
        }
    }, 1000);
}
