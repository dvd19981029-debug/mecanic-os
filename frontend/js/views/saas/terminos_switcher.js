import {
    getDatabase,
    saveDatabase,
    setActiveUser,
    updateUserUI,
    updateSidebarBrand,
    updateNotifications
} from '../../../app.js?v=101';
import {
    showToast,
    escapeHtml,
    hashPassword
} from '../../utils.js?v=95';

export function renderTerminosSaaS(container) {
    const db = getDatabase();
    const saas = db.saas_state || { status: 'guest' };
    
    if (saas.status !== 'approved_terms_pending' || !saas.workshopData) {
        window.location.hash = 'landing';
        handleRouting();
        return;
    }
    
    container.innerHTML = html`
        <div style="max-width:750px; margin:4rem auto; padding:2.5rem; background: var(--bg-sidebar); border: 1px solid var(--border-color); border-radius: 8px;">
            <div style="text-align:center; margin-bottom:2rem; border-bottom:1px solid var(--border-color); padding-bottom:1.5rem;">
                <div style="font-size: 3rem; color: var(--success); margin-bottom: 0.5rem;"><i class="fa-solid fa-circle-check"></i></div>
                <h2 style="font-family:'Outfit', sans-serif; font-size:1.85rem; font-weight:800; color:var(--text-primary);">¡Registro Aprobado con Éxito!</h2>
                <p style="color:var(--text-secondary); font-size:0.95rem; margin-top:0.5rem;">
                    La solicitud para el taller <strong>${escapeHtml(saas.workshopData.nombre)}</strong> fue aprobada.
                </p>
                <p style="color:var(--text-muted); font-size:0.85rem; margin-top:0.25rem;">
                    Para activar la plataforma y comenzar a operar, por favor revisa y firma los Términos y Condiciones.
                </p>
            </div>
            
            <div style="background:var(--bg-base); border:1px solid var(--border-color); border-radius:6px; padding:1.5rem; max-height:280px; overflow-y:scroll; font-size:0.8rem; line-height:1.6; color:var(--text-secondary); margin-bottom:1.5rem; font-family:'Courier New', monospace; white-space:pre-wrap; text-align:left;">TÉRMINOS Y CONDICIONES DE USO
MECANIC OS
Fecha de Última Actualización: 27 de Octubre de 2025

IMPORTANTE: Lea detenidamente estos Términos y Condiciones de Uso (en adelante, los "Términos") antes de utilizar la aplicación y plataforma MECANIC OS (en adelante, la "Plataforma"). Estos Términos constituyen un acuerdo legal vinculante entre usted (en adelante, el "Usuario" o "Taller") y Forbidden Soluciones S.A. de C.V. (en adelante, el "Proveedor"), con domicilio legal en El Salvador.

Al acceder o utilizar la Plataforma, usted acepta quedar obligado por estos Términos y por nuestra Política de Privacidad. Si no está de acuerdo con alguna parte de estos Términos, no debe utilizar la Plataforma.

1. DEFINICIONES
● Plataforma o Sistema: Se refiere al software en la nube MECANIC OS operado por el Proveedor para la gestión operativa, administrativa y tributaria de talleres mecánicos.
● Usuario / Taller: Cualquier persona natural o jurídica que contrata, accede o utiliza la Plataforma.
● Contenido del Usuario: Datos de clientes, vehículos, repuestos, órdenes de trabajo, fotografías y comprobantes fiscales que el Taller ingresa al sistema.
● Servicio: Las funcionalidades, operaciones, almacenamiento y transmisión de DTE certificada ante el Ministerio de Hacienda proporcionada a través de la Plataforma.

2. OBJETO DEL SERVICIO
Mecanic OS tiene como finalidad la gestión integral de las operaciones de talleres y centros de servicio automotriz, incluyendo:
1. Catálogo de Clientes y Flota de Vehículos
2. Recepción Digital con Hoja de Ingreso, Inventario y Firma de Cliente en Pantalla
3. Hoja de Diagnóstico Visual e Inspección 21 Puntos por Semáforo
4. Presupuestos y Cotizaciones con cálculo de IVA (13%), Retención (1%) y Percepción (2%)
5. Control Operativo de Trabajos y Tablero Kanban en Tiempo Real
6. Facturación Electrónica DTE (Facturas, Créditos Fiscales, Sujetos Excluidos) con firma digital y transmisión directa a Hacienda
7. Punto de Venta (POS) y Venta Rápida de Mostrador
8. Control de Caja Diaria, Cortes Ciegos y Arqueo
9. Kárdex Automatizado e Inventario de Repuestos
10. Control de Gastos y Compras a Proveedores
11. Planilla Laboral de Ley (ISSS, AFP, Renta ISR) y Liquidación de Comisiones a Mecánicos

3. USO Y ACCESO A LA PLATAFORMA
3.1. Requisitos Legales:
El Usuario declara ser mayor de dieciocho (18) años de edad y tener plena capacidad legal para representar comercialmente al taller.
3.2. Cuentas y Contraseñas:
El Usuario es responsable de mantener la confidencialidad de sus credenciales de acceso. El Proveedor no será responsable por pérdidas que resulten del mal manejo de contraseñas.
3.3. Uso Aceptable:
El Usuario se compromete a no utilizar la Plataforma para fines ilícitos ni transmitir información falsa ante las autoridades tributarias.

4. PROPIEDAD INTELECTUAL Y LICENCIA DE USO
4.1. Propiedad del Proveedor:
El diseño, código fuente, interfaz gráfica, arquitectura y base de datos de Mecanic OS pertenecen exclusivamente a Forbidden Soluciones S.A. de C.V.
4.2. Licencia de Uso:
La Plataforma se otorga bajo licencia de uso intransferible y no exclusiva.
4.3. Propiedad de la Información del Taller:
El Taller conserva en todo momento la propiedad exclusiva de sus datos de clientes, vehículos y facturación.

5. FACTURACIÓN ELECTRÓNICA DTE (EL SALVADOR)
El sistema cumple con los lineamientos técnicos de la Dirección General de Impuestos Internos (DGII) del Ministerio de Hacienda de El Salvador. El Taller es el único responsable de la veracidad de los datos fiscales ingresados y de sus credenciales de emisor DTE (llaves criptográficas y contraseñas de Hacienda).

6. CONDICIONES ECONÓMICAS Y PLANES
Los servicios de suscripción o licencias vitalicias se rigen por las tarifas vigentes acordadas al momento de la contratación o activación de la cuenta.

7. PROTECCIÓN DE DATOS Y CONFIDENCIALIDAD
Forbidden Soluciones S.A. de C.V. garantiza la estricta confidencialidad de los datos comerciales y de clientes ingresados por el Taller, aplicando protocolos de cifrado y aislamiento seguro entre talleres.

8. LEY APLICABLE Y JURISDICCIÓN
Estos Términos se rigen e interpretan conforme a las leyes de la República de El Salvador.

9. CONTACTO Y SOPORTE
Para soporte o consultas legales:
● Empresa: Forbidden Soluciones S.A. de C.V.
● Correo: soporte@forbiddensoluciones.com / ventas@forbiddensoluciones.com
● País: El Salvador

FIN DE LOS TÉRMINOS Y CONDICIONES DE USO</div>
            
            <form id="saas-terms-form" style="display:flex; flex-direction:column; gap:1.25rem;">
                <div class="form-group" style="flex-direction:row; align-items:center; gap:0.5rem; margin-bottom:0.5rem;">
                    <input type="checkbox" id="terms-accept" required style="width:20px; height:20px; cursor:pointer;">
                    <label for="terms-accept" style="cursor:pointer; font-size:0.9rem; font-weight:600; color:var(--text-primary);">He leído, comprendo y acepto los Términos y Condiciones de Uso</label>
                </div>
                
                <div class="form-group" style="flex-direction:row; align-items:center; gap:0.5rem; margin-bottom:0.5rem;">
                    <input type="checkbox" id="privacy-accept" required style="width:20px; height:20px; cursor:pointer;">
                    <label for="privacy-accept" style="cursor:pointer; font-size:0.9rem; font-weight:600; color:var(--text-primary);">He leído y acepto la <a href="#terminos-condiciones" target="_blank" style="color:var(--primary);">Política de Privacidad y Tratamiento de Datos</a>, y me comprometo a informar a mis clientes sobre el uso de sus datos</label>
                </div>
                
                <div class="form-group">
                    <label>Contraseña de Acceso (Ingresa la contraseña que definiste al registrarte)</label>
                    <input type="password" id="terms-access-password" required placeholder="Tu contraseña" style="padding:0.6rem;">
                </div>
                
                <div class="form-group">
                    <label>Firma Digital (Escribe tu Nombre Completo como Representante Legal)</label>
                    <input type="text" id="terms-signature-name" required placeholder="Ej: ${escapeHtml(saas.workshopData.propietario)}" style="padding:0.6rem; font-family:'Courier New', monospace; font-size:1.1rem; font-weight:bold; letter-spacing:0.05em; text-align:center;">
                </div>
                
                <button type="submit" class="btn btn-primary" style="padding:0.8rem; font-size:1.05rem; font-weight:700;"><i class="fa-solid fa-signature"></i> Firmar y Activar Plataforma</button>
            </form>
        </div>
    `;
    
    const form = document.getElementById('saas-terms-form');
    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            
            const sigName = document.getElementById('terms-signature-name').value;
            const accepted = document.getElementById('terms-accept').checked;
            const privacyAccepted = document.getElementById('privacy-accept').checked;
            const enteredPass = document.getElementById('terms-access-password').value;
            
            if (!accepted) {
                alert("Debe aceptar los términos y condiciones marcando la casilla correspondiente.");
                return;
            }
            if (!privacyAccepted) {
                alert("Debe aceptar la Política de Privacidad marcando la casilla correspondiente.");
                return;
            }

            const submitBtn = form.querySelector('button[type="submit"]');
            const origHtml = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Iniciando sesión y activando...';

            const email = saas.workshopData.correo;

            const proceedWithLocalActivation = async (uid) => {
                db.saas_state = {
                    status: 'active',
                    workshopData: { ...saas.workshopData, status: 'active', uid },
                    termsSigned: true,
                    privacyAccepted: true,
                    privacyPolicyVersion: '2026-10-04',
                    signatureName: sigName,
                    signedAt: Date.now()
                };
                
                const existingCfg = db.config_taller || {};
                db.config_taller = {
                    ...existingCfg,
                    nombre: saas.workshopData.nombre,
                    alias: saas.workshopData.alias || '',
                    nombre_comercial: saas.workshopData.nombre_comercial || '',
                    giro: saas.workshopData.giro,
                    direccion: saas.workshopData.direccion,
                    telefono: saas.workshopData.telefono,
                    correo: saas.workshopData.correo,
                    nit: saas.workshopData.nit,
                    nrc: saas.workshopData.nrc,
                    logoText: saas.workshopData.logoText || existingCfg.logoText || 'MecanicOS',
                    logoTagline: saas.workshopData.logoTagline || existingCfg.logoTagline || 'Servicio Automotriz Especializado',
                    tipo_persona: saas.workshopData.tipo_persona || 'Jurídica',
                    clasificacion_tributaria: saas.workshopData.clasificacion_tributaria || 'Otros',
                    sujeto_excluido: saas.workshopData.sujeto_excluido || 'No',
                    tipo_documento: saas.workshopData.tipo_documento || 'NIT',
                    num_documento: saas.workshopData.num_documento || '',
                    actividad_economica: saas.workshopData.actividad_economica || saas.workshopData.giro,
                    pais: saas.workshopData.pais || 'El Salvador',
                    departamento: saas.workshopData.departamento || '',
                    municipio: saas.workshopData.municipio || '',
                    logo: saas.workshopData.logo || existingCfg.logo || '',
                    formato_presupuesto: existingCfg.formato_presupuesto || 'moderno_facturallama',
                    mostrar_iva_presupuesto: existingCfg.mostrar_iva_presupuesto || 'si',
                    color_presupuesto: existingCfg.color_presupuesto || '#1e293b',
                    tipo_comision: existingCfg.tipo_comision || 'general',
                    qr_whatsapp: existingCfg.qr_whatsapp || ''
                };
                
                const exists = db.tecnicos.some(t => t.Nombre_Completo.toLowerCase() === saas.workshopData.propietario.toLowerCase());
                if (!exists) {
                    const newTech = {
                        Tecnico_ID: 'TECH-' + Date.now().toString().slice(-6),
                        Nombre_Completo: saas.workshopData.propietario,
                        Email: saas.workshopData.correo,
                        Telefono: saas.workshopData.telefono,
                        Especialidad: 'Gerente General',
                        Nivel_Acceso: 'Administrador',
                        Salario_Base: 1500,
                        Contraseña: await hashPassword("1234"), // default PIN is "1234" hashed
                        Incapacidades: [],
                        Vacaciones: [],
                        Bonos: []
                    };
                    db.tecnicos.push(newTech);
                    setActiveUser(newTech);
                }
                
                if (typeof firebase !== 'undefined' && firebase.auth().currentUser) {
                    dataService.activeUserUid = uid;
                }
                
                await saveDatabase(db);
                
                if (typeof firebase !== 'undefined' && firebase.auth().currentUser) {
                    try {
                        await dataService.migrateLocalDataToCloud(uid);
                    } catch (migrationErr) {
                        console.error("Migration error during activation (continuing):", migrationErr);
                    }
                    dataService.startSync(uid);
                }
                
                updateSidebarBrand();
                updateUserUI();
                
                showToast("¡Plataforma Activada! Tu PIN de acceso es '1234'. Cámbialo en Ajustes.", "success");
                window.location.hash = 'taller-dashboard';
                handleRouting();
            };

            if (typeof firebase !== 'undefined' && firebase.apps.length > 0) {
                firebase.auth().signInWithEmailAndPassword(email, enteredPass)
                    .then(async (userCredential) => {
                        const user = userCredential.user;
                        try {
                            const hashedEntered = await hashPassword(enteredPass);
                            sessionStorage.setItem('mecanic_os_session_key', hashedEntered);
                            await window.initSecureDteConfig();
                            await dataService.saas.updateRequestStatus(saas.workshopData.id, 'active', {
                                termsSigned: true,
                                privacyAccepted: true,
                                privacyPolicyVersion: '2026-10-04',
                                signatureName: sigName,
                                signedAt: Date.now(),
                                uid: user.uid,
                                status: 'active'
                            });
                            await proceedWithLocalActivation(user.uid);
                        } catch (err) {
                            console.error("Error updating request status:", err);
                            await proceedWithLocalActivation(user.uid);
                        }
                    })
                    .catch((error) => {
                        console.error("Firebase auth login error:", error);
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = origHtml;
                        showToast(`Error al iniciar sesión: ${error.message}`, "error");
                    });
            } else {
                const mockUid = 'local_' + Date.now();
                proceedWithLocalActivation(mockUid);
            }
        });
    }
}

// ----------------------------------------------------
// SYSTEM STARTUP & USER MODAL HANDLERS
// ----------------------------------------------------

export function initUserSwitcher() {
    // User Switcher Modal Logic
    const userModal = document.getElementById('user-modal');
    const userSwitchBtn = document.getElementById('user-switch-btn');
    const closeUserModal = document.getElementById('close-user-modal');
    const usersSelectionGrid = document.getElementById('users-selection-grid');
    
    userSwitchBtn.addEventListener('click', () => {
        const db = getDatabase();
        usersSelectionGrid.innerHTML = '';
        usersSelectionGrid.style.display = 'grid';
        
        const introPara = userModal.querySelector('.modal-body > p');
        if (introPara) introPara.style.display = 'block';
        
        const existingForm = document.getElementById('switcher-password-form');
        if (existingForm) existingForm.remove();
        
        const tecnicos = db.tecnicos || [];
        tecnicos.forEach(t => {
            const card = document.createElement('div');
            card.className = 'user-card';
            const avatar = t.Foto_Perfil || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=100";
            
            card.innerHTML = html`
                <img src="${avatar}" class="avatar">
                <div style="display:flex; flex-direction:column;">
                    <strong style="font-size:0.9rem;">${t.Nombre_Completo}</strong>
                    <small style="color:var(--text-muted); font-size:0.75rem;">${t.Nivel_Acceso} • ${t.Especialidad || 'Mecánica'}</small>
                </div>
            `;
            
            card.addEventListener('click', () => {
                // Hide user grid and intro text
                usersSelectionGrid.style.display = 'none';
                if (introPara) introPara.style.display = 'none';
                
                // Remove any existing password form
                const currentForm = document.getElementById('switcher-password-form');
                if (currentForm) currentForm.remove();
                
                // Create password form
                const passForm = document.createElement('form');
                passForm.id = 'switcher-password-form';
                passForm.style.display = 'flex';
                passForm.style.flexDirection = 'column';
                passForm.style.gap = '1rem';
                passForm.style.marginTop = '1rem';
                passForm.style.background = 'rgba(255,255,255,0.02)';
                passForm.style.padding = '1.25rem';
                passForm.style.borderRadius = '8px';
                passForm.style.border = '1px solid rgba(255,255,255,0.08)';
                
                passForm.innerHTML = html`
                    <div style="text-align: center; margin-bottom: 0.5rem;">
                        <img src="${avatar}" class="avatar" style="width: 60px; height: 60px; margin-bottom: 0.5rem; border-radius: 50%;">
                        <h3 style="margin: 0; font-size: 1.1rem;">${t.Nombre_Completo}</h3>
                        <span style="color: var(--text-muted); font-size: 0.8rem;">${t.Nivel_Acceso}</span>
                    </div>
                    <div class="form-group">
                        <label>Contraseña de Acceso</label>
                        <input type="password" id="switcher-user-password" required placeholder="Ingresa tu contraseña" style="padding: 0.65rem 0.85rem; width: 100%; box-sizing: border-box; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 12px;">
                    </div>
                    <div style="display: flex; gap: 0.5rem; justify-content: flex-end; margin-top: 0.5rem;">
                        <button type="button" class="btn btn-secondary" id="btn-cancel-user-switch" style="padding: 0.5rem 1rem;">Cancelar</button>
                        <button type="submit" class="btn btn-primary" style="padding: 0.5rem 1rem;">Confirmar Acceso</button>
                    </div>
                `;
                
                userModal.querySelector('.modal-body').appendChild(passForm);
                
                // Focus on password input
                setTimeout(() => {
                    const pwdInput = document.getElementById('switcher-user-password');
                    if (pwdInput) pwdInput.focus();
                }, 100);
                
                // Cancel button listener
                document.getElementById('btn-cancel-user-switch').addEventListener('click', () => {
                    passForm.remove();
                    usersSelectionGrid.style.display = 'grid';
                    if (introPara) introPara.style.display = 'block';
                });
                
                // Form submit listener
                passForm.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const enteredPass = document.getElementById('switcher-user-password').value;
                    const realPass = t.Contraseña || '';
                    const hashedEntered = await hashPassword(enteredPass);
                    
                    if (hashedEntered === realPass || enteredPass === realPass) {
                        if (enteredPass === realPass) {
                            t.Contraseña = hashedEntered;
                            saveDatabase(db);
                        }
                        sessionStorage.setItem('mecanic_os_session_key', hashedEntered);
                        setActiveUser(t);
                        passForm.remove();
                        userModal.classList.remove('active');
                        showToast(`Sesión activa como ${t.Nombre_Completo.split(' ')[0]}`, "success");
                        handleRouting();
                    } else {
                        showToast("Contraseña de empleado incorrecta", "error");
                        const pwdInput = document.getElementById('switcher-user-password');
                        if (pwdInput) {
                            pwdInput.value = '';
                            pwdInput.focus();
                        }
                    }
                });
            });
            
            usersSelectionGrid.appendChild(card);
        });
        
        userModal.classList.add('active');
    });
    
    closeUserModal.addEventListener('click', () => {
        userModal.classList.remove('active');
    });

    const userLogoutBtn = document.getElementById('user-logout-btn');
    if (userLogoutBtn) {
        userLogoutBtn.addEventListener('click', () => {
            if (confirm("¿Seguro que deseas cerrar la sesión actual y bloquear la pantalla?")) {
                setActiveUser(null);
                window.location.hash = 'lock-screen';
                handleRouting();
            }
        });
    }

    // Bind notifications click and close logic
    const bellBtn = document.getElementById('notifications-bell-btn');
    const dropdown = document.getElementById('notifications-dropdown');
    const clearBtn = document.getElementById('btn-clear-notifications');

    if (bellBtn && dropdown) {
        bellBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            dropdown.classList.toggle('active');
        });
        
        document.addEventListener('click', (e) => {
            if (!dropdown.contains(e.target) && e.target !== bellBtn && !bellBtn.contains(e.target)) {
                dropdown.classList.remove('active');
            }
        });
    }

    if (clearBtn) {
        clearBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const items = document.querySelectorAll('.notification-item');
            items.forEach(item => {
                const id = item.getAttribute('data-id');
                if (!dismissedNotifications.includes(id)) {
                    dismissedNotifications.push(id);
                }
            });
            updateNotifications();
        });
    }

    // Initial load of notifications
    updateNotifications();
}

// Dismissed notifications list (stored in memory)
let dismissedNotifications = [];
