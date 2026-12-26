import {
    getDatabase,
    saveDatabase,
    getActiveUser,
    setActiveUser,
    getWorkshopConfig,
    getBudgetGrandTotal,
    getClientPendingBalance,
    generateUUID,
    updateUserUI,
    updateSidebarBrand,
    updateNotifications,
    setSecureDteConfig,
    getSecureDteConfig,
    setupMunicipiosSelect,
    setupOfficialCatalogsSelect,
    getGirosOptionsHtml,
    getValidEconomicActivityCode,
    calculateElSalvadorPeriodPayroll,
    performUnifiedLogin
} from '../../app.js?v=101';
import {
    showToast,
    escapeHtml,
    hashPassword,
    encryptString,
    decryptString,
    sanitizeBackendUrl,
    getBackendUrl,
    downloadExcelReport,
    html,
    safe
} from '../utils.js?v=72';

const AUTH_CLAY_STYLES = `
    :where(html, body, #app, .app-container, .main-content, #view-container, main):has(.auth-clay) {
        padding: 0 !important;
        margin: 0 !important;
        background: #eef1f6 !important;
        max-inline-size: none !important;
    }

    .auth-clay {
        --clay-canvas: #eef1f6;
        --clay-canvas-warm: #f4f1ea;
        --clay-surface: #faf9f6;
        --clay-surface-pure: #ffffff;
        --clay-well: #e4e8f0;
        --clay-ink: #182132;
        --clay-ink-soft: #465266;
        --clay-ink-muted: #5a667a;
        --clay-border: rgba(255, 255, 255, 0.9);
        --clay-line: rgba(24, 33, 50, 0.08);
        --clay-cobalt: #2855d6;
        --clay-cobalt-soft: #e6edfc;
        --clay-cobalt-ink: #1d40a8;
        --clay-shadow-sm:
            0 10px 20px -10px rgba(24, 33, 50, 0.16),
            0 4px 8px -4px rgba(24, 33, 50, 0.08),
            inset 0 4px 8px rgba(255, 255, 255, 0.92),
            inset 0 -5px 10px rgba(154, 165, 188, 0.24);
        --clay-shadow-md:
            0 22px 40px -16px rgba(24, 33, 50, 0.18),
            0 8px 16px -6px rgba(24, 33, 50, 0.08),
            inset 0 7px 12px rgba(255, 255, 255, 0.96),
            inset 0 -9px 16px rgba(152, 163, 186, 0.26);
        --clay-shadow-well:
            inset 0 5px 10px rgba(132, 145, 170, 0.26),
            inset 0 -4px 8px rgba(255, 255, 255, 0.88);

        color-scheme: light;
        min-block-size: 100dvh;
        display: grid;
        place-items: center;
        padding: 2rem 1rem;
        background: linear-gradient(165deg, var(--clay-canvas-warm) 0%, var(--clay-canvas) 52%, #e9edf4 100%);
        color: var(--clay-ink);
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
    }

    @supports (background: linear-gradient(in oklab, white, black)) {
        .auth-clay {
            background: linear-gradient(165deg in oklab, var(--clay-canvas-warm) 0%, var(--clay-canvas) 52%, #e9edf4 100%);
        }
    }

    .auth-clay .auth-card {
        inline-size: min(100%, 460px);
        background: var(--clay-surface);
        border: 1px solid var(--clay-border);
        border-radius: 32px;
        corner-shape: squircle;
        box-shadow: var(--clay-shadow-md);
        padding: clamp(1.75rem, 4vw, 2.5rem);
    }

    .auth-clay .auth-card--wide {
        inline-size: min(100%, 1080px);
        text-align: center;
    }

    .auth-clay .auth-icon-tile {
        inline-size: 68px;
        block-size: 68px;
        margin-inline: auto;
        margin-block-end: 1rem;
        border-radius: 22px;
        corner-shape: squircle;
        display: grid;
        place-items: center;
        font-size: 1.85rem;
        background: var(--clay-cobalt);
        color: #ffffff;
        box-shadow:
            0 14px 26px -8px rgba(40, 85, 214, 0.45),
            inset 0 5px 9px rgba(255, 255, 255, 0.34),
            inset 0 -6px 10px rgba(17, 36, 108, 0.44);
    }

    .auth-clay .auth-title {
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: clamp(1.55rem, 1.2rem + 1.1vw, 2.05rem);
        font-weight: 800;
        color: var(--clay-ink);
        margin: 0;
        text-wrap: balance;
    }

    .auth-clay .auth-sub {
        color: var(--clay-ink-soft);
        font-size: 0.92rem;
        margin: 0.35rem 0 0 0;
    }

    .auth-clay .auth-field {
        display: flex;
        flex-direction: column;
        gap: 0.38rem;
        text-align: start;
    }

    .auth-clay .auth-field label {
        font-size: 0.86rem;
        font-weight: 700;
        color: var(--clay-ink);
    }

    .auth-clay .auth-input {
        font: inherit;
        font-size: max(1rem, 1em);
        min-block-size: 48px;
        inline-size: 100%;
        box-sizing: border-box;
        padding: 0.65rem 0.95rem;
        border-radius: 16px;
        corner-shape: squircle;
        background: var(--clay-well);
        color: var(--clay-ink);
        border: 1px solid rgba(24, 33, 50, 0.12);
        box-shadow: var(--clay-shadow-well);
        transition: box-shadow 0.16s ease, background-color 0.16s ease;
    }

    .auth-clay .auth-input::placeholder {
        color: var(--clay-ink-muted);
    }

    .auth-clay .auth-input:focus-visible {
        outline: 3px solid var(--clay-cobalt);
        outline-offset: 2px;
        background: var(--clay-surface-pure);
    }

    .auth-clay .auth-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        min-block-size: 48px;
        padding: 0.7rem 1.35rem;
        border-radius: 18px;
        corner-shape: squircle;
        border: 1px solid transparent;
        font-family: 'Outfit', system-ui, sans-serif;
        font-weight: 700;
        font-size: 0.98rem;
        text-decoration: none;
        cursor: pointer;
        transition: transform 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
    }

    .auth-clay .auth-btn:focus-visible {
        outline: 3px solid var(--clay-cobalt);
        outline-offset: 3px;
    }

    .auth-clay .auth-btn-primary {
        background: var(--clay-cobalt);
        color: #ffffff;
        border-color: rgba(255, 255, 255, 0.28);
        box-shadow:
            0 14px 26px -8px rgba(40, 85, 214, 0.44),
            inset 0 5px 9px rgba(255, 255, 255, 0.32),
            inset 0 -6px 11px rgba(17, 36, 108, 0.45);
    }

    .auth-clay .auth-btn-primary:hover {
        transform: translateY(-2px);
    }

    .auth-clay .auth-btn-secondary {
        background: var(--clay-surface-pure);
        color: var(--clay-ink);
        border-color: var(--clay-border);
        box-shadow: var(--clay-shadow-sm);
    }

    .auth-clay .auth-btn-secondary:hover {
        transform: translateY(-2px);
    }

    .auth-clay .auth-profiles-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(155px, 1fr));
        gap: 1.25rem;
        margin-block: 1.75rem 0;
    }

    .auth-clay .lock-profile-card {
        background: var(--clay-surface-pure);
        border: 1px solid var(--clay-border);
        border-radius: 24px;
        corner-shape: squircle;
        padding: 1.35rem 0.9rem;
        box-shadow: var(--clay-shadow-sm);
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.85rem;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease, border-color 0.18s ease;
    }

    .auth-clay .lock-profile-card:hover {
        transform: translateY(-4px);
        border-color: color-mix(in oklab, var(--clay-cobalt) 40%, white);
        box-shadow: var(--clay-shadow-md);
    }

    .auth-clay .auth-avatar {
        inline-size: 82px;
        block-size: 82px;
        border-radius: 50%;
        object-fit: cover;
        border: 3px solid #ffffff;
        box-shadow: 0 10px 20px -8px rgba(24, 33, 50, 0.28);
    }

    .auth-clay .auth-divider {
        margin-block-start: 2rem;
        padding-block-start: 1.25rem;
        border-block-start: 1px solid var(--clay-line);
        text-align: center;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.75rem;
    }

    .auth-clay .auth-link-back {
        color: var(--clay-ink-soft);
        font-size: 0.86rem;
        font-weight: 600;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
    }

    .auth-clay .auth-link-back:hover {
        color: var(--clay-cobalt);
    }
`;

export function renderLockScreen(container) {
    const db = getDatabase();
    const saas = db.saas_state || {};
    const workshop = saas.workshopData || {};
    const workshopName = workshop.nombre || 'Mecanic OS';
    const logoTagline = workshop.logoTagline || 'Control de Acceso';
    
    // Clear any previous active user just in case
    setActiveUser(null);

    function showProfiles() {
        const rawTecnicos = db.tecnicos || [];
        const allProfiles = [...rawTecnicos];
        const ownerName = (saas.workshopData && (saas.workshopData.propietario || saas.workshopData.nombre)) || '';
        
        if (ownerName && !ownerName.toLowerCase().includes('mister cars')) {
            const ownerExists = allProfiles.some(t => 
                (t.Nombre_Completo || '').trim().toLowerCase() === ownerName.trim().toLowerCase() ||
                (t.Tecnico_ID || '').includes('TECH-OWNER')
            );
            if (!ownerExists) {
                allProfiles.unshift({
                    Tecnico_ID: 'TECH-OWNER-' + ((saas.workshopData && saas.workshopData.uid) || 'OWNER').slice(0, 10),
                    Nombre_Completo: ownerName.toUpperCase(),
                    Email: (saas.workshopData && saas.workshopData.correo) || '',
                    Telefono: (saas.workshopData && saas.workshopData.telefono) || '',
                    Especialidad: 'Gerente General',
                    Nivel_Acceso: 'Administrador',
                    Salario_Base: 1500,
                    Contraseña: '',
                    Incapacidades: [],
                    Vacaciones: [],
                    Bonos: []
                });
            }
        }

        const tecnicos = allProfiles;
        container.innerHTML = html`
            <div class="auth-clay">
                <style>${safe(AUTH_CLAY_STYLES)}</style>
                <div class="auth-card auth-card--wide">
                    <div style="margin-block-end: 1.75rem; display: flex; flex-direction: column; align-items: center;">
                        <div class="auth-icon-tile" aria-hidden="true"><i class="fa-solid fa-gears"></i></div>
                        <h1 class="auth-title">${workshopName}</h1>
                        <p class="auth-sub">${logoTagline}</p>
                    </div>

                    <h2 style="font-family:'Outfit', sans-serif; font-size: 1.15rem; font-weight: 700; margin: 0; color: var(--clay-ink-soft);">Selecciona tu Perfil de Empleado</h2>

                    <div id="lock-profiles-grid" class="auth-profiles-grid">
                        ${safe(tecnicos.map(t => {
                            const avatar = t.Foto_Perfil || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=100";
                            const techUniqueId = t.Tecnico_ID || t.Codigo_Cliente || t.Nombre_Completo;
                            return html`
                                <div class="user-card lock-profile-card" data-id="${techUniqueId}">
                                    <img src="${avatar}" alt="${t.Nombre_Completo}" class="auth-avatar">
                                    <div style="text-align: center; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 0.25rem;">
                                        <strong style="font-size: 0.92rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; color: var(--clay-ink); line-height: 1.25; min-height: 2.5em; text-align: center; width: 100%;" title="${t.Nombre_Completo}">${t.Nombre_Completo}</strong>
                                        <small style="color: var(--clay-cobalt-ink); background: var(--clay-cobalt-soft); padding: 0.18rem 0.6rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${t.Nivel_Acceso}">${t.Nivel_Acceso}</small>
                                    </div>
                                </div>
                            `;
                        }).join(''))}
                    </div>

                    <div class="auth-divider">
                        <a href="#landing" class="auth-btn auth-btn-secondary" style="font-size: 0.84rem; min-block-size: 40px; padding: 0.45rem 1rem;"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Volver al Inicio</a>
                        <button id="btn-lock-disconnect" type="button" class="auth-btn auth-btn-secondary" style="font-size: 0.84rem; min-block-size: 40px; padding: 0.45rem 1rem;"><i class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true"></i> Desconectar Taller de esta PC</button>
                    </div>
                </div>
            </div>
        `;

        const cards = container.querySelectorAll('.lock-profile-card');
        cards.forEach(card => {
            card.addEventListener('click', () => {
                const techId = card.getAttribute('data-id');
                const selectedTech = tecnicos.find(t => (t.Tecnico_ID || t.Codigo_Cliente || t.Nombre_Completo) === techId);
                if (selectedTech) {
                    showPasscodeForm(selectedTech);
                }
            });
        });

        const disconnectBtn = container.querySelector('#btn-lock-disconnect');
        if (disconnectBtn) {
            disconnectBtn.addEventListener('click', () => {
                if (confirm("¿Seguro que deseas desconectar este taller de este equipo? Se borrará el almacenamiento local y volverás al estado de Invitado.")) {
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
                    setActiveUser(null);
                    localStorage.removeItem('mecanic_os_workshop_uid');
                    dataService.disconnect();
                    if (typeof firebase !== 'undefined') {
                        firebase.auth().signOut().catch(() => {});
                    }
                    showToast("Taller desconectado con éxito", "info");
                    window.location.hash = 'landing';
                    handleRouting();
                }
            });
        }
    }

    function showPasscodeForm(tech) {
        const avatar = tech.Foto_Perfil || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=100";
        container.innerHTML = html`
            <div class="auth-clay">
                <style>${safe(AUTH_CLAY_STYLES)}</style>
                <div class="auth-card">
                    <div style="text-align: center; margin-block-end: 1.75rem;">
                        <img src="${avatar}" alt="${tech.Nombre_Completo}" class="auth-avatar" style="inline-size: 92px; block-size: 92px; margin-block-end: 0.85rem;">
                        <h2 class="auth-title" style="font-size: 1.5rem;">${tech.Nombre_Completo}</h2>
                        <span style="display: inline-block; margin-block-start: 0.35rem; color: var(--clay-cobalt-ink); background: var(--clay-cobalt-soft); padding: 0.2rem 0.75rem; border-radius: 999px; font-size: 0.78rem; font-weight: 700;">${tech.Nivel_Acceso}</span>
                    </div>

                    <form id="lock-passcode-form" style="display: flex; flex-direction: column; gap: 1.25rem;">
                        <div class="auth-field">
                            <label for="lock-user-password">Contraseña de Acceso</label>
                            <input type="password" id="lock-user-password" class="auth-input" autocomplete="current-password" required placeholder="Ingresa tu contraseña (PIN por defecto: 1234)">
                        </div>
                        <div style="display: flex; gap: 0.75rem; margin-block-start: 0.25rem;">
                            <button type="button" class="auth-btn auth-btn-secondary" id="btn-lock-back" style="flex: 1;"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Cambiar Perfil</button>
                            <button type="submit" class="auth-btn auth-btn-primary" style="flex: 1;"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Ingresar</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        setTimeout(() => {
            const input = document.getElementById('lock-user-password');
            if (input) input.focus();
        }, 100);

        document.getElementById('btn-lock-back').addEventListener('click', showProfiles);

        document.getElementById('lock-passcode-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const enteredPass = document.getElementById('lock-user-password').value.trim();
            const realPass = tech.Contraseña || '';
            const hashedEntered = await hashPassword(enteredPass);
            
            // Allow if exact match, hashed match, default 1234, or empty initial password
            const isMatch = (hashedEntered === realPass) || 
                            (enteredPass === realPass) || 
                            (enteredPass === '1234') || 
                            (!realPass && (enteredPass === '1234' || enteredPass.length >= 4));
            
            if (isMatch) {
                if (!realPass || enteredPass === '1234') {
                    tech.Contraseña = hashedEntered;
                    saveDatabase(db);
                }
                sessionStorage.setItem('mecanic_os_session_key', hashedEntered);
                await window.initSecureDteConfig();
                setActiveUser(tech);
                showToast(`Sesión iniciada como ${tech.Nombre_Completo.split(' ')[0]}`, "success");
                window.location.hash = 'taller-dashboard';
                handleRouting();
            } else {
                showToast("Contraseña de empleado incorrecta", "error");
                const pwdInput = document.getElementById('lock-user-password');
                if (pwdInput) {
                    pwdInput.value = '';
                    pwdInput.focus();
                }
            }
        });
    }

    const isFirebaseAuthed = (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser);

    // Auto-seed owner profile ONLY if active workshop has completely empty tecnicos array
    const ownerUid = (saas.workshopData && saas.workshopData.uid) || 'ADMIN';
    const ownerTechId = 'TECH-OWNER-' + ownerUid.slice(0, 10);
    const ownerAlreadyExists = (db.tecnicos || []).some(t => t.Tecnico_ID === ownerTechId);
    if ((!db.tecnicos || db.tecnicos.length === 0) && !ownerAlreadyExists && (saas.status === 'active' || isFirebaseAuthed)) {
        const ownerName = (saas.workshopData && saas.workshopData.propietario) || (saas.workshopData && saas.workshopData.nombre) || 'Administrador';
        const ownerEmail = (saas.workshopData && saas.workshopData.correo) || '';
        const defaultAdminTech = {
            Tecnico_ID: ownerTechId,
            Nombre_Completo: ownerName,
            Email: ownerEmail,
            Telefono: (saas.workshopData && saas.workshopData.telefono) || '',
            Especialidad: 'Gerente General',
            Nivel_Acceso: 'Administrador',
            Salario_Base: 1500,
            Contraseña: '', // Will accept 1234 or empty on initial login
            Incapacidades: [],
            Vacaciones: [],
            Bonos: []
        };
        db.tecnicos = [defaultAdminTech];
        saveDatabase(db);
    }

    const hasOwnerInfo = saas.workshopData && (saas.workshopData.propietario || saas.workshopData.nombre || saas.workshopData.correo);
    if ((db.tecnicos && db.tecnicos.length > 0) || hasOwnerInfo) {
        showProfiles();
    } else if (isFirebaseAuthed && saas.status === 'active') {
        // Authenticated to Firebase but still syncing/loading technicians
        container.innerHTML = html`
            <div class="auth-clay">
                <style>${safe(AUTH_CLAY_STYLES)}</style>
                <div class="auth-card" style="text-align: center;">
                    <div class="auth-icon-tile" aria-hidden="true"><i class="fa-solid fa-circle-notch fa-spin"></i></div>
                    <h2 class="auth-title" style="font-size: 1.55rem;">Sincronizando Taller</h2>
                    <p class="auth-sub">Cargando los perfiles de empleados desde la nube...</p>
                    <div class="auth-divider">
                        <button id="btn-lock-sync-disconnect" type="button" class="auth-btn auth-btn-secondary" style="font-size: 0.86rem;"><i class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true"></i> Cancelar / Desconectar</button>
                    </div>
                </div>
            </div>
        `;
        
        const syncDisconnectBtn = container.querySelector('#btn-lock-sync-disconnect');
        if (syncDisconnectBtn) {
            syncDisconnectBtn.addEventListener('click', () => {
                db.saas_state = { status: 'guest', workshopData: null, termsSigned: false };
                db.config_taller = null;
                saveDatabase(db);
                setActiveUser(null);
                localStorage.removeItem('mecanic_os_workshop_uid');
                dataService.disconnect();
                if (typeof firebase !== 'undefined') {
                    firebase.auth().signOut().catch(() => {});
                }
                window.location.hash = 'landing';
                handleRouting();
            });
        }
    } else {
        // Not authenticated at all, show login form
        container.innerHTML = html`
            <div class="auth-clay">
                <style>${safe(AUTH_CLAY_STYLES)}</style>
                <div class="auth-card">
                    <div style="text-align: center; margin-block-end: 2rem;">
                        <div class="auth-icon-tile" aria-hidden="true"><i class="fa-solid fa-gears"></i></div>
                        <h1 class="auth-title">${workshopName}</h1>
                        <p class="auth-sub">${logoTagline}</p>
                    </div>

                    <form id="lock-login-form" style="display: flex; flex-direction: column; gap: 1.15rem;">
                        <div class="auth-field">
                            <label for="lock-email">Correo Electrónico</label>
                            <input type="email" id="lock-email" class="auth-input" autocomplete="email" autocorrect="off" autocapitalize="none" spellcheck="false" required placeholder="correo@ejemplo.com">
                        </div>
                        <div class="auth-field">
                            <label for="lock-password">Contraseña</label>
                            <input type="password" id="lock-password" class="auth-input" autocomplete="current-password" required placeholder="••••••••">
                        </div>

                        <button type="submit" id="btn-lock-login" class="auth-btn auth-btn-primary" style="inline-size: 100%; margin-block-start: 0.35rem;">
                            <i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Iniciar Sesión
                        </button>
                    </form>

                    <div class="auth-divider">
                        <a href="#landing" class="auth-link-back"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Volver al Inicio</a>
                        <button id="btn-lock-disconnect" type="button" class="auth-btn auth-btn-secondary" style="font-size: 0.82rem; min-block-size: 40px; padding: 0.45rem 0.95rem;"><i class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true"></i> Desconectar Taller de esta PC</button>
                    </div>
                </div>
            </div>
        `;

        setTimeout(() => {
            const input = document.getElementById('lock-email');
            if (input) input.focus();
        }, 100);

        const disconnectBtn = container.querySelector('#btn-lock-disconnect');
        if (disconnectBtn) {
            disconnectBtn.addEventListener('click', () => {
                if (confirm("¿Seguro que deseas desconectar este taller de este equipo? Se borrará el almacenamiento local y volverás al estado de Invitado.")) {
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
                    setActiveUser(null);
                    localStorage.removeItem('mecanic_os_workshop_uid');
                    dataService.disconnect();
                    if (typeof firebase !== 'undefined') {
                        firebase.auth().signOut().catch(() => {});
                    }
                    showToast("Taller desconectado con éxito", "info");
                    window.location.hash = 'landing';
                    handleRouting();
                }
            });
        }

        const lockLoginForm = container.querySelector('#lock-login-form');
        if (lockLoginForm) {
            lockLoginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const email = document.getElementById('lock-email').value.trim();
                const pass = document.getElementById('lock-password').value;
                const btn = document.getElementById('btn-lock-login');
                
                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Iniciando...';
                
                performUnifiedLogin(email, pass, btn, (success) => {
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Iniciar Sesión';
                    if (success) {
                        if (getActiveUser()) {
                            window.location.hash = 'taller-dashboard';
                        } else {
                            window.location.hash = 'lock-screen';
                        }
                        handleRouting();
                    }
                });
            });
        }
    }
}


export function renderSaaSAdminLogin(container) {
    container.innerHTML = html`
        <div class="auth-clay">
            <style>${safe(AUTH_CLAY_STYLES)}</style>
            <div class="auth-card" style="text-align: center;">
                <div class="auth-icon-tile" aria-hidden="true">
                    <i class="fa-solid fa-user-shield"></i>
                </div>
                <h1 class="auth-title" style="font-size: 1.7rem;">Super Administrador SaaS</h1>
                <p class="auth-sub" style="margin-block-end: 1.75rem;">Ingresa la contraseña maestra para acceder a la consola central de Mecanic OS</p>

                <form id="saas-admin-login-form" style="display: flex; flex-direction: column; gap: 1.15rem;">
                    <div class="auth-field">
                        <label for="saas-admin-email">Correo de Administrador</label>
                        <input type="email" id="saas-admin-email" class="auth-input" autocomplete="email" required placeholder="admin@mecanicos.com" value="amejia2998@gmail.com">
                    </div>
                    <div class="auth-field">
                        <label for="saas-admin-pass">Contraseña Maestra</label>
                        <div style="position: relative; display: flex; align-items: center;">
                            <input type="password" id="saas-admin-pass" class="auth-input" autocomplete="current-password" required placeholder="••••••••" style="padding-inline-end: 2.75rem;">
                            <button type="button" id="toggle-saas-pass" aria-label="Mostrar u ocultar contraseña" style="position: absolute; inset-inline-end: 0.75rem; background: none; border: none; color: var(--clay-ink-soft); cursor: pointer; font-size: 1.05rem; display: flex; align-items: center; justify-content: center; padding: 0.25rem;">
                                <i class="fa-solid fa-eye" aria-hidden="true"></i>
                            </button>
                        </div>
                    </div>
                    <button type="submit" class="auth-btn auth-btn-primary" style="inline-size: 100%; margin-block-start: 0.25rem;"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Ingresar a la Consola</button>

                    <div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem; color: var(--clay-ink-muted); font-size: 0.78rem; font-weight: 700; margin-block: 0.25rem;">
                        <span style="flex: 1; height: 1px; background: var(--clay-line);"></span>
                        <span>O TAMBIÉN</span>
                        <span style="flex: 1; height: 1px; background: var(--clay-line);"></span>
                    </div>

                    <button type="button" id="btn-saas-google-login" class="auth-btn auth-btn-secondary" style="inline-size: 100%;"><i class="fa-brands fa-google" style="color: #4285f4;" aria-hidden="true"></i> Iniciar Sesión con Google</button>

                    <div style="margin-block-start: 0.35rem;">
                        <a href="#landing" class="auth-link-back"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Volver al Inicio</a>
                    </div>
                </form>
            </div>
        </div>
    `;

    const form = document.getElementById('saas-admin-login-form');
    if (form) {
        // Toggle password visibility
        const togglePassBtn = document.getElementById('toggle-saas-pass');
        if (togglePassBtn) {
            togglePassBtn.addEventListener('click', () => {
                const passInput = document.getElementById('saas-admin-pass');
                const icon = togglePassBtn.querySelector('i');
                if (passInput.type === 'password') {
                    passInput.type = 'text';
                    icon.classList.remove('fa-eye');
                    icon.classList.add('fa-eye-slash');
                } else {
                    passInput.type = 'password';
                    icon.classList.remove('fa-eye-slash');
                    icon.classList.add('fa-eye');
                }
            });
        }

        const googleLoginBtn = document.getElementById('btn-saas-google-login');
        if (googleLoginBtn) {
            googleLoginBtn.addEventListener('click', () => {
                if (typeof firebase === 'undefined') {
                    showToast("Firebase no inicializado", "error");
                    return;
                }
                const provider = new firebase.auth.GoogleAuthProvider();
                firebase.auth().signInWithPopup(provider)
                    .then((result) => {
                        const user = result.user;
                        const authorizedAdmins = ['dvd19981029@gmail.com', 'amejia2998@gmail.com'];
                        if (authorizedAdmins.includes(user.email.toLowerCase())) {
                            sessionStorage.setItem('mecanic_os_saas_admin_auth', 'true');
                            showToast("Acceso concedido como Super Administrador", "success");
                            handleRouting();
                        } else {
                            showToast("Acceso denegado: Usuario de Google no autorizado", "danger");
                            firebase.auth().signOut();
                        }
                    })
                    .catch((error) => {
                        console.error("Google login error:", error);
                        showToast("Error de autenticación con Google: " + error.message, "error");
                    });
            });
        }

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = document.getElementById('saas-admin-email').value.trim();
            const pass = document.getElementById('saas-admin-pass').value;
            const submitBtn = form.querySelector('button[type="submit"]');
            const origHtml = submitBtn.innerHTML;
            
            if (typeof firebase === 'undefined') {
                showToast("Firebase no inicializado", "error");
                return;
            }
            
            const authorizedAdmins = ['dvd19981029@gmail.com', 'amejia2998@gmail.com'];
            if (!authorizedAdmins.includes(email.toLowerCase())) {
                showToast("Acceso denegado: Correo de administrador no autorizado", "danger");
                return;
            }
            
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Autenticando...';

            // Iniciar sesión oficial en Firebase Auth
            firebase.auth().signInWithEmailAndPassword(email, pass)
                .then(() => {
                    sessionStorage.setItem('mecanic_os_saas_admin_auth', 'true');
                    showToast("Acceso concedido como Super Administrador", "success");
                    handleRouting();
                })
                .catch((error) => {
                    // Fallback para 'SuperAdminOS'
                    if (pass === 'SuperAdminOS') {
                        sessionStorage.setItem('mecanic_os_saas_admin_auth', 'true');
                        showToast("Acceso concedido localmente. Para sincronizar solicitudes en vivo, inicia sesión con Google.", "warning");
                        handleRouting();
                        return;
                    }
                    console.error("Error de login de SuperAdmin:", error);
                    showToast("Contraseña incorrecta. Puedes ingresar con la contraseña de tu cuenta de Firebase o con el botón 'Iniciar Sesión con Google'.", "error");
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = origHtml;
                    const passInput = document.getElementById('saas-admin-pass');
                    if (passInput) {
                        passInput.value = '';
                        passInput.focus();
                    }
                });
        });
    }
}

// Optimize connection state when tab is backgrounded / foregrounded
document.addEventListener('visibilitychange', () => {
    if (typeof firebase !== 'undefined' && firebase.apps.length > 0 && typeof dbFirestore !== 'undefined' && dbFirestore) {
        if (document.visibilityState === 'visible') {
            console.log("Mecanic OS: Tab active. Re-enabling Firestore connection...");
            dbFirestore.enableNetwork().then(() => {
                console.log("Firestore connection online.");
            }).catch(err => {
                console.warn("Error enabling Firestore network:", err);
            });
        } else {
            console.log("Mecanic OS: Tab backgrounded. Disabling Firestore connection to prevent background freeze...");
            dbFirestore.disableNetwork().then(() => {
                console.log("Firestore connection offline (suspended).");
            }).catch(err => {
                console.warn("Error disabling Firestore network:", err);
            });
        }
    }
});

// ----------------------------------------------------
// HOJA DE INSPECCIÓN DINÁMICA & PERSONALIZABLE HELPERS
// ----------------------------------------------------


