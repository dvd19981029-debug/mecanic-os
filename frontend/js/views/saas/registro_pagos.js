import {
    getDatabase,
    saveDatabase,
    setupMunicipiosSelect,
    getGirosOptionsHtml,
    safe
} from '../../../app.js?v=101';
import {
    showToast,
    getBackendUrl
} from '../../utils.js?v=95';

const REGISTRO_CLAY_STYLES = `
    :where(html, body, #app, .app-container, .main-content, #view-container, main):has(.registro-clay) {
        padding: 0 !important;
        margin: 0 !important;
        background: #eef1f6 !important;
        max-inline-size: none !important;
    }

    .registro-clay {
        --clay-canvas: #eef1f6;
        --clay-canvas-warm: #f4f1ea;
        --clay-surface: #faf9f6;
        --clay-surface-pure: #ffffff;
        --clay-well: #e4e8f0;
        --clay-ink: #182132;
        --clay-ink-soft: #465266;
        --clay-ink-muted: #5a667a;
        --clay-border: rgba(255, 255, 255, 0.88);
        --clay-line: rgba(24, 33, 50, 0.08);
        --clay-cobalt: #2855d6;
        --clay-cobalt-soft: #e6edfc;
        --clay-cobalt-ink: #1d40a8;
        --clay-emerald: #15803d;
        --clay-emerald-soft: #e4f4eb;
        --clay-rose: #be2b3c;
        --clay-rose-soft: #f9e8ea;

        --clay-shadow-sm:
            0 10px 20px -10px rgba(24, 33, 50, 0.16),
            0 4px 8px -4px rgba(24, 33, 50, 0.08),
            inset 0 4px 8px rgba(255, 255, 255, 0.92),
            inset 0 -5px 10px rgba(154, 165, 188, 0.24);
        --clay-shadow-md:
            0 20px 36px -14px rgba(24, 33, 50, 0.16),
            0 8px 16px -6px rgba(24, 33, 50, 0.08),
            inset 0 7px 12px rgba(255, 255, 255, 0.95),
            inset 0 -9px 16px rgba(152, 163, 186, 0.26);
        --clay-shadow-well:
            inset 0 5px 10px rgba(132, 145, 170, 0.26),
            inset 0 -4px 8px rgba(255, 255, 255, 0.88);

        color-scheme: light;
        min-block-size: 100dvh;
        overflow-y: auto;
        overflow-x: clip;
        background: linear-gradient(165deg, var(--clay-canvas-warm) 0%, var(--clay-canvas) 52%, #e9edf4 100%);
        color: var(--clay-ink);
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
        line-height: 1.5;
        padding-block: 1.25rem 3.5rem;
        padding-inline: 1rem;
    }

    @supports (background: linear-gradient(in oklab, white, black)) {
        .registro-clay {
            background: linear-gradient(165deg in oklab, var(--clay-canvas-warm) 0%, var(--clay-canvas) 52%, #e9edf4 100%);
        }
    }

    .registro-clay .reg-shell {
        inline-size: min(100%, 820px);
        margin-inline: auto;
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
    }

    .registro-clay .reg-top-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        padding-block: 0.65rem;
        padding-inline: 1.1rem;
        background: rgba(250, 249, 246, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.95);
        border-radius: 999px;
        box-shadow: var(--clay-shadow-sm);
    }

    .registro-clay .reg-brand {
        display: inline-flex;
        align-items: center;
        gap: 0.55rem;
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: 1.25rem;
        font-weight: 800;
        color: var(--clay-ink);
        text-decoration: none;
    }

    .registro-clay .reg-brand-mark {
        inline-size: 36px;
        block-size: 36px;
        border-radius: 12px;
        corner-shape: squircle;
        display: grid;
        place-items: center;
        background: var(--clay-cobalt);
        color: #ffffff;
        font-size: 1rem;
        box-shadow:
            0 8px 14px -6px rgba(40, 85, 214, 0.45),
            inset 0 4px 6px rgba(255, 255, 255, 0.34),
            inset 0 -4px 7px rgba(17, 36, 108, 0.42);
    }

    .registro-clay .reg-card {
        background: var(--clay-surface);
        border: 1px solid var(--clay-border);
        border-radius: 32px;
        corner-shape: squircle;
        box-shadow: var(--clay-shadow-md);
        padding: clamp(1.5rem, 4vw, 2.75rem);
    }

    .registro-clay .reg-head {
        margin-block-end: 2rem;
        padding-block-end: 1.35rem;
        border-block-end: 1px solid var(--clay-line);
    }

    .registro-clay .reg-head h1 {
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: clamp(1.6rem, 1.2rem + 1.4vw, 2.2rem);
        font-weight: 800;
        line-height: 1.15;
        color: var(--clay-ink);
        margin: 0 0 0.4rem 0;
        text-wrap: balance;
    }

    .registro-clay .reg-head p {
        color: var(--clay-ink-soft);
        font-size: 0.94rem;
        margin: 0;
        text-wrap: pretty;
    }

    .registro-clay .reg-form {
        display: flex;
        flex-direction: column;
        gap: 1.75rem;
    }

    .registro-clay .reg-fieldset {
        border: 1px solid rgba(255, 255, 255, 0.85);
        border-radius: 24px;
        corner-shape: squircle;
        background: rgba(255, 255, 255, 0.55);
        box-shadow: var(--clay-shadow-sm);
        padding: clamp(1.15rem, 2.5vw, 1.6rem);
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .registro-clay .reg-legend {
        font-family: 'Outfit', system-ui, sans-serif;
        font-size: 1.05rem;
        font-weight: 800;
        color: var(--clay-cobalt-ink);
        padding: 0.3rem 0.9rem;
        border-radius: 999px;
        background: var(--clay-cobalt-soft);
        box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.8), inset 0 -2px 4px rgba(40, 85, 214, 0.14);
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
    }

    .registro-clay .reg-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1rem;
    }

    .registro-clay .reg-grid-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 1rem;
    }

    .registro-clay .reg-field {
        display: flex;
        flex-direction: column;
        gap: 0.38rem;
        min-inline-size: 0;
    }

    .registro-clay .reg-field label {
        font-size: 0.86rem;
        font-weight: 700;
        color: var(--clay-ink);
    }

    .registro-clay .reg-field :where(input, select) {
        font: inherit;
        font-size: max(1rem, 1em);
        min-block-size: 48px;
        inline-size: 100%;
        box-sizing: border-box;
        padding-block: 0.65rem;
        padding-inline: 0.95rem;
        border-radius: 16px;
        corner-shape: squircle;
        background: var(--clay-well);
        color: var(--clay-ink);
        border: 1px solid rgba(24, 33, 50, 0.12);
        box-shadow: var(--clay-shadow-well);
        transition: box-shadow 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
    }

    .registro-clay .reg-field input::placeholder {
        color: var(--clay-ink-muted);
    }

    .registro-clay .reg-field :where(input, select):focus-visible {
        outline: 3px solid var(--clay-cobalt);
        outline-offset: 2px;
        background: var(--clay-surface-pure);
    }

    .registro-clay .reg-field :where(input, select):user-invalid {
        border-color: var(--clay-rose);
        background: var(--clay-rose-soft);
    }

    .registro-clay .reg-field input[type="file"] {
        padding-block: 0.55rem;
        cursor: pointer;
    }

    .registro-clay .reg-logo-preview-box {
        display: none;
        margin-block-start: 0.5rem;
        text-align: center;
        padding: 1rem;
        border-radius: 18px;
        background: var(--clay-well);
        box-shadow: var(--clay-shadow-well);
    }

    .registro-clay .reg-logo-preview-box img {
        max-block-size: 85px;
        max-inline-size: 200px;
        object-fit: contain;
        border-radius: 12px;
        padding: 8px;
        background: #ffffff;
        box-shadow: var(--clay-shadow-sm);
    }

    .registro-clay .reg-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.55rem;
        min-block-size: 46px;
        padding-block: 0.75rem;
        padding-inline: 1.4rem;
        border-radius: 18px;
        corner-shape: squircle;
        border: 1px solid transparent;
        font-family: 'Outfit', system-ui, sans-serif;
        font-weight: 700;
        font-size: 1rem;
        text-decoration: none;
        cursor: pointer;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease, background-color 0.18s ease;
    }

    .registro-clay .reg-btn:focus-visible {
        outline: 3px solid var(--clay-cobalt);
        outline-offset: 3px;
    }

    .registro-clay .reg-btn-back {
        min-block-size: 40px;
        padding-block: 0.45rem;
        padding-inline: 1rem;
        border-radius: 999px;
        font-size: 0.875rem;
        background: var(--clay-surface-pure);
        color: var(--clay-ink);
        border-color: var(--clay-border);
        box-shadow: var(--clay-shadow-sm);
    }

    .registro-clay .reg-btn-back:hover {
        transform: translateY(-2px);
    }

    .registro-clay .reg-btn-submit {
        min-block-size: 54px;
        inline-size: 100%;
        font-size: 1.05rem;
        background: var(--clay-cobalt);
        color: #ffffff;
        border-color: rgba(255, 255, 255, 0.28);
        box-shadow:
            0 14px 26px -8px rgba(40, 85, 214, 0.44),
            0 4px 10px -4px rgba(24, 33, 50, 0.2),
            inset 0 5px 9px rgba(255, 255, 255, 0.32),
            inset 0 -6px 11px rgba(17, 36, 108, 0.45);
    }

    .registro-clay .reg-btn-submit:hover:not(:disabled) {
        background: color-mix(in oklab, var(--clay-cobalt) 92%, white);
        transform: translateY(-2px);
    }

    .registro-clay .reg-btn-submit:active:not(:disabled) {
        transform: translateY(1px) scale(0.99);
    }

    .registro-clay .reg-btn-submit:disabled {
        opacity: 0.7;
        cursor: wait;
    }

    @media (max-width: 680px) {
        .registro-clay .reg-grid-2,
        .registro-clay .reg-grid-3 {
            grid-template-columns: 1fr;
        }
    }

    @media (forced-colors: active) {
        .registro-clay .reg-card,
        .registro-clay .reg-fieldset,
        .registro-clay .reg-btn,
        .registro-clay .reg-field :where(input, select) {
            border: 2px solid CanvasText;
            box-shadow: none;
        }
    }
`;

export async function renderRegistroSaaS(container) {
    const db = getDatabase();
    const plans = await dataService.saas.getPlans();
    const coupons = await dataService.saas.getCoupons();
    window.saasSelectedLogoBase64 = ''; // Reset selected logo

    container.innerHTML = html`
        <div class="registro-clay">
            <style>${safe(REGISTRO_CLAY_STYLES)}</style>

            <div class="reg-shell">
                <header class="reg-top-bar">
                    <a href="#landing" class="reg-brand">
                        <span class="reg-brand-mark" aria-hidden="true">
                            <i class="fa-solid fa-gears"></i>
                        </span>
                        <span>Mecanic<span style="color: var(--clay-cobalt);">OS</span></span>
                    </a>
                    <a href="#landing" class="reg-btn reg-btn-back">
                        <i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Volver
                    </a>
                </header>

                <div class="reg-card">
                    <div class="reg-head">
                        <h1>Registrar Nuevo Taller</h1>
                        <p>Completa los datos comerciales y de facturación (FacturaLlama) para tu cuenta</p>
                    </div>

                    <form id="saas-register-form" class="reg-form">
                        <!-- 1. DATOS GENERALES -->
                        <fieldset class="reg-fieldset">
                            <legend class="reg-legend">Datos Generales</legend>

                            <div class="reg-field">
                                <label for="reg-taller-nombre">Nombre o Razón Social</label>
                                <input type="text" id="reg-taller-nombre" name="nombre" autocomplete="organization" required placeholder="Ej: Taller Automotriz San José S.A. de C.V.">
                            </div>

                            <div class="reg-field">
                                <label for="reg-taller-nombre-comercial">Nombre Comercial</label>
                                <input type="text" id="reg-taller-nombre-comercial" name="nombre_comercial" required placeholder="Ej: Taller San José">
                            </div>

                            <div class="reg-grid-2">
                                <div class="reg-field">
                                    <label for="reg-taller-correo">Correo Electrónico</label>
                                    <input type="email" id="reg-taller-correo" name="correo" autocomplete="email" autocorrect="off" autocapitalize="none" spellcheck="false" required placeholder="contacto@taller.com">
                                </div>
                                <div class="reg-field">
                                    <label for="reg-taller-telefono">Teléfono de Contacto</label>
                                    <input type="tel" id="reg-taller-telefono" name="telefono" autocomplete="tel" required placeholder="2222-2222">
                                </div>
                            </div>

                            <div class="reg-grid-3">
                                <div class="reg-field">
                                    <label for="reg-taller-tipo-persona">Tipo de Persona</label>
                                    <select id="reg-taller-tipo-persona" name="tipo_persona">
                                        <option value="Natural">Natural</option>
                                        <option value="Jurídica" selected>Jurídica</option>
                                    </select>
                                </div>
                                <div class="reg-field">
                                    <label for="reg-taller-clasificacion">Clasificación Tributaria</label>
                                    <select id="reg-taller-clasificacion" name="clasificacion">
                                        <option value="Otros" selected>Otros</option>
                                        <option value="Pequeño contribuyente">Pequeño contribuyente</option>
                                        <option value="Mediano contribuyente">Mediano contribuyente</option>
                                        <option value="Gran contribuyente">Gran contribuyente</option>
                                    </select>
                                </div>
                                <div class="reg-field">
                                    <label for="reg-taller-sujeto-excluido">¿Es sujeto excluido?</label>
                                    <select id="reg-taller-sujeto-excluido" name="sujeto_excluido">
                                        <option value="No" selected>No</option>
                                        <option value="Sí">Sí</option>
                                    </select>
                                </div>
                            </div>
                        </fieldset>

                        <!-- 2. DATOS FISCALES -->
                        <fieldset class="reg-fieldset">
                            <legend class="reg-legend">Datos Fiscales</legend>

                            <div class="reg-grid-2">
                                <div class="reg-field">
                                    <label for="reg-taller-tipo-doc">Tipo de Documento</label>
                                    <select id="reg-taller-tipo-doc" name="tipo_documento">
                                        <option value="NIT" selected>NIT (Empresa/Persona)</option>
                                        <option value="DUI">DUI (Persona Natural)</option>
                                        <option value="Pasaporte">Pasaporte</option>
                                        <option value="Carnet de Extranjería">Carnet de Extranjería</option>
                                        <option value="Otro">Otro</option>
                                    </select>
                                </div>
                                <div class="reg-field">
                                    <label for="reg-taller-num-doc">Número de Documento</label>
                                    <input type="text" id="reg-taller-num-doc" name="num_documento" autocorrect="off" spellcheck="false" required placeholder="0614-111111-101-1">
                                </div>
                            </div>

                            <div class="reg-grid-2">
                                <div class="reg-field">
                                    <label for="reg-taller-nrc">NRC (Registro Contribuyente)</label>
                                    <input type="text" id="reg-taller-nrc" name="nrc" autocorrect="off" spellcheck="false" required placeholder="123456-7">
                                </div>
                                <div class="reg-field">
                                    <label for="reg-taller-giro">Giro / Actividad Económica</label>
                                    <select id="reg-taller-giro" name="giro" required>
                                        ${safe(getGirosOptionsHtml())}
                                    </select>
                                </div>
                            </div>
                        </fieldset>

                        <!-- 3. DIRECCIÓN -->
                        <fieldset class="reg-fieldset">
                            <legend class="reg-legend">Dirección</legend>

                            <div class="reg-grid-3">
                                <div class="reg-field">
                                    <label for="reg-taller-pais">País</label>
                                    <select id="reg-taller-pais" name="pais">
                                        <option value="El Salvador" selected>El Salvador</option>
                                    </select>
                                </div>
                                <div class="reg-field">
                                    <label for="reg-taller-departamento">Departamento</label>
                                    <select id="reg-taller-departamento" name="departamento">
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
                                <div class="reg-field">
                                    <label for="reg-taller-municipio">Municipio</label>
                                    <select id="reg-taller-municipio" name="municipio">
                                    </select>
                                </div>
                            </div>

                            <div class="reg-field">
                                <label for="reg-taller-direccion">Dirección Comercial Detallada</label>
                                <input type="text" id="reg-taller-direccion" name="direccion" autocomplete="street-address" required placeholder="Carr. Sonsonate, col. Cuyagualo #16">
                            </div>
                        </fieldset>

                        <!-- 4. LOGOTIPO -->
                        <fieldset class="reg-fieldset">
                            <legend class="reg-legend">Logotipo del Taller (Para Documentos)</legend>

                            <div class="reg-field">
                                <label for="reg-taller-logo">Subir Logotipo (Formatos recomendados: PNG, JPG)</label>
                                <input type="file" id="reg-taller-logo" name="logo" accept="image/*">
                            </div>

                            <div id="reg-logo-preview-container" class="reg-logo-preview-box">
                                <span style="display:block; font-size:0.8rem; color:var(--clay-ink-soft); margin-block-end:0.5rem; font-weight:600;">Vista Previa del Logotipo:</span>
                                <img id="reg-logo-preview" alt="Vista previa del logotipo" />
                            </div>
                        </fieldset>

                        <!-- 5. CUENTA DE ACCESO -->
                        <fieldset class="reg-fieldset">
                            <legend class="reg-legend">Cuenta del Administrador</legend>

                            <div class="reg-grid-2">
                                <div class="reg-field">
                                    <label for="reg-prop-nombre">Nombre Completo del Administrador</label>
                                    <input type="text" id="reg-prop-nombre" name="propietario" autocomplete="name" required placeholder="Tu Nombre y Apellido">
                                </div>
                                <div class="reg-field">
                                    <label for="reg-prop-pass">Contraseña de Acceso</label>
                                    <input type="password" id="reg-prop-pass" name="password" autocomplete="new-password" required minlength="4" placeholder="Mínimo 4 caracteres">
                                </div>
                            </div>
                        </fieldset>

                        <button type="submit" class="reg-btn reg-btn-submit">
                            <i class="fa-solid fa-circle-check" aria-hidden="true"></i> Registrar Taller y Activar
                        </button>
                    </form>
                </div>
            </div>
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
                                    <input type="text" id="checkout-coupon" value="${ws.cupon_usado || ''}" placeholder="CUPÓN" style="padding:0.45rem 0.7rem; text-transform:uppercase; font-size:0.82rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:10px; flex:1;">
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
