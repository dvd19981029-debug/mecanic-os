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
    setupMarcasModelosSelect,
    getGirosOptionsHtml,
    getValidEconomicActivityCode,
    calculateElSalvadorPeriodPayroll
} from '../../app.js?v=103';
import {
    showToast,
    escapeHtml,
    hashPassword,
    encryptString,
    decryptString,
    sanitizeBackendUrl,
    getBackendUrl,
    downloadExcelReport,
    matchesMultiFieldSearch
} from '../utils.js?v=72';
import { scanCirculationCards } from '../ocr_tarjeta.js?v=2';

export function renderClientesVehiculos(container, queryParams) {
    const activeUser = typeof getActiveUser === 'function' ? getActiveUser() : null;
    const roleName = activeUser ? activeUser.Nivel_Acceso || "Mecánico" : "Mecánico";
    const searchRole = roleName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const isAdmin = searchRole === "administrador";

    const db = getDatabase();

    // Toggle Client Document fields dynamically based on Client Type (Natural vs Juridica)
    function toggleClientDocSection(typeSelectId, docSectionId, docNumInputId) {
        const typeSelect = document.getElementById(typeSelectId);
        const docSection = document.getElementById(docSectionId);
        const docNumInput = document.getElementById(docNumInputId);
        if (!typeSelect || !docSection || !docNumInput) return;
        
        const isJuridica = typeSelect.value === 'JURIDICA';
        if (isJuridica) {
            docSection.style.display = 'none';
            docNumInput.removeAttribute('required');
        } else {
            docSection.style.display = 'flex';
            docNumInput.setAttribute('required', 'required');
        }
    }
    
    // Render framework
    container.innerHTML = html`
        <div class="master-detail-container">
            <div class="glass-card list-panel">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                    <div class="search-bar-container" style="flex: 1; min-width: 150px; max-width: 100%;">
                        <i class="fa-solid fa-magnifying-glass"></i>
                        <input type="text" id="client-search" placeholder="Buscar cliente por nombre o doc...">
                    </div>
                    <div style="display: flex; gap: 0.35rem; align-items: center;">
                        ${isAdmin ? safe(html`
                        <button class="btn btn-secondary" id="btn-template-clientes" title="Descargar Plantilla Excel" style="padding: 0.6rem 0.8rem; background:transparent; border:1px solid var(--border-color); color:var(--text-primary);"><i class="fa-solid fa-file-excel" style="color:var(--success);"></i></button>
                        <button class="btn btn-secondary" id="btn-import-clientes" title="Importar desde Excel" style="padding: 0.6rem 0.8rem; background:transparent; border:1px solid var(--border-color); color:var(--text-primary);"><i class="fa-solid fa-file-import" style="color:var(--cyan);"></i></button>
                        <input type="file" id="import-clientes-file" accept=".xlsx, .xls" style="display:none;">
                        `) : ''}
                        <button class="btn btn-primary" id="add-client-btn" style="padding: 0.6rem 0.8rem;"><i class="fa-solid fa-user-plus"></i></button>
                    </div>
                </div>
                
                <div class="scrollable-list" id="clients-list-container">
                    <!-- Loaded dynamically -->
                </div>
            </div>
            
            <div class="glass-card detail-panel" id="client-detail-container">
                <div style="text-align: center; padding: 4rem 1rem; color: var(--text-secondary);">
                    <i class="fa-solid fa-id-card-user" style="font-size: 4rem; color: var(--border-color); margin-bottom: 1.5rem;"></i>
                    <h3>Selecciona un cliente de la lista</h3>
                    <p>Para ver su información fiscal, flota de vehículos e historial del taller.</p>
                </div>
            </div>
        </div>

        <!-- Add Client Modal -->
        <div id="add-client-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 700px;">
                <div class="modal-header">
                    <h2>Registrar Nuevo Cliente</h2>
                    <button class="close-modal-btn" id="close-add-client-modal">&times;</button>
                </div>
                <form id="add-client-form">
                    <div class="form-row">
                        <div class="form-group">
                            <label>Nombre Completo / Razón Social</label>
                            <input type="text" id="new-client-name" required placeholder="Nombre completo">
                        </div>
                        <div class="form-group">
                            <label>Tipo de Cliente</label>
                            <select id="new-client-type">
                                <option value="NATURAL">Persona Natural</option>
                                <option value="JURIDICA">Persona Jurídica (Empresa)</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Contribuyente (IVA)?</label>
                            <select id="new-client-contrib">
                                <option value="NO">No (Consumidor Final)</option>
                                <option value="SI">Sí (Crédito Fiscal)</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Línea de Crédito Autorizada?</label>
                            <select id="new-client-has-credit">
                                <option value="NO">No (Solo Contado)</option>
                                <option value="SI">Sí (Permite Crédito)</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-row" id="new-client-doc-section">
                        <div class="form-group">
                            <label>Tipo de Documento</label>
                            <select id="new-client-doc-type">
                                <option value="DUI">DUI</option>
                                <option value="NIT">NIT</option>
                                <option value="PASAPORTE">Pasaporte</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Nº de Documento</label>
                            <input type="text" id="new-client-doc-num" required placeholder="00000000-0">
                        </div>
                    </div>
                    
                    <!-- Sección de Contribuyente (Oculta por defecto) -->
                    <div id="new-client-contrib-section" style="display: none; border-left: 3px solid var(--primary); padding-left: 1rem; margin: 1.25rem 0; background: rgba(255,255,255,0.01); padding-top: 0.75rem; padding-bottom: 0.75rem; border-radius: 0 8px 8px 0;">
                        <div class="form-row">
                            <div class="form-group">
                                <label>NIT (Contribuyente)</label>
                                <input type="text" id="new-client-nit" placeholder="0000-000000-000-0">
                            </div>
                            <div class="form-group">
                                <label>NRC (Nº de Registro Contribuyente)</label>
                                <input type="text" id="new-client-nrc" placeholder="00000-0">
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Giro Comercial (Actividad Económica)</label>
                                <input type="text" id="new-client-giro" list="giros-list" placeholder="Escribe para buscar giro...">
                            </div>
                            <div class="form-group">
                                <label>Categoría Contribuyente (DTE El Salvador)</label>
                                <select id="new-client-cat">
                                    <option value="OTROS">Otros Contribuyentes</option>
                                    <option value="MEDIANO">Mediano Contribuyente</option>
                                    <option value="GRANDE">Gran Contribuyente</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Retención IVA (1% - Compras Grandes)</label>
                                <select id="new-client-ret">
                                    <option value="0">No aplica</option>
                                    <option value="0.01">Aplica 1% Retención (Gran Contribuyente)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Percepción IVA (2%)</label>
                                <select id="new-client-perc">
                                    <option value="0">No aplica</option>
                                    <option value="0.02">Aplica 2% Percepción</option>
                                </select>
                            </div>
                        </div>
                    </div>
                    <div class="form-row" id="credit-fields-row" style="display: none;">
                        <div class="form-group">
                            <label>Monto de Crédito ($)</label>
                            <input type="number" id="new-client-credit-limit" value="0" min="0" step="100">
                        </div>
                        <div class="form-group">
                            <label>Plazo de Crédito (Días)</label>
                            <input type="number" id="new-client-credit-days" value="30" min="0">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Correo Electrónico (Envío DTE)</label>
                            <input type="email" id="new-client-email" required placeholder="cliente@correo.com">
                        </div>
                        <div class="form-group">
                            <label>Teléfono 1</label>
                            <input type="text" id="new-client-phone" required placeholder="7000-0000">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Departamento</label>
                            <select id="new-client-departamento" required>
                                <option value="">-- Seleccione Departamento --</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Municipio / Distrito</label>
                            <select id="new-client-municipio" required disabled>
                                <option value="">-- Seleccione Municipio --</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Dirección Completa (Detallada)</label>
                        <input type="text" id="new-client-address" required placeholder="Calle, pasaje, colonia, casa #">
                    </div>
                    <div style="display: flex; justify-content: flex-end; gap: 1rem; margin-top: 1.5rem;">
                        <button type="button" class="btn btn-secondary" id="cancel-add-client">Cancelar</button>
                        <button type="submit" class="btn btn-primary">Registrar Cliente</button>
                    </div>
                </form>
            </div>
        </div>

        <!-- Edit Client Modal -->
        <div id="edit-client-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 700px;">
                <div class="modal-header">
                    <h2>Editar Datos del Cliente</h2>
                    <button class="close-modal-btn" id="close-edit-client-modal">&times;</button>
                </div>
                <form id="edit-client-form">
                    <input type="hidden" id="edit-client-code">
                    <div class="form-row">
                        <div class="form-group">
                            <label>Nombre Completo / Razón Social</label>
                            <input type="text" id="edit-client-name" required placeholder="Nombre completo">
                        </div>
                        <div class="form-group">
                            <label>Tipo de Cliente</label>
                            <select id="edit-client-type">
                                <option value="NATURAL">Persona Natural</option>
                                <option value="JURIDICA">Persona Jurídica (Empresa)</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Contribuyente (IVA)?</label>
                            <select id="edit-client-contrib">
                                <option value="NO">No (Consumidor Final)</option>
                                <option value="SI">Sí (Crédito Fiscal)</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Línea de Crédito Autorizada?</label>
                            <select id="edit-client-has-credit">
                                <option value="NO">No (Solo Contado)</option>
                                <option value="SI">Sí (Permite Crédito)</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-row" id="edit-client-doc-section">
                        <div class="form-group">
                            <label>Tipo de Documento</label>
                            <select id="edit-client-doc-type">
                                <option value="DUI">DUI</option>
                                <option value="NIT">NIT</option>
                                <option value="PASAPORTE">Pasaporte</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Nº de Documento</label>
                            <input type="text" id="edit-client-doc-num" required placeholder="00000000-0">
                        </div>
                    </div>
                    
                    <!-- Sección de Contribuyente (Oculta por defecto) -->
                    <div id="edit-client-contrib-section" style="display: none; border-left: 3px solid var(--primary); padding-left: 1rem; margin: 1.25rem 0; background: rgba(255,255,255,0.01); padding-top: 0.75rem; padding-bottom: 0.75rem; border-radius: 0 8px 8px 0;">
                        <div class="form-row">
                            <div class="form-group">
                                <label>NIT (Contribuyente)</label>
                                <input type="text" id="edit-client-nit" placeholder="0000-000000-000-0">
                            </div>
                            <div class="form-group">
                                <label>NRC (Nº de Registro Contribuyente)</label>
                                <input type="text" id="edit-client-nrc" placeholder="00000-0">
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Giro Comercial (Actividad Económica)</label>
                                <input type="text" id="edit-client-giro" list="giros-list" placeholder="Escribe para buscar giro...">
                            </div>
                            <div class="form-group">
                                <label>Categoría Contribuyente (DTE El Salvador)</label>
                                <select id="edit-client-cat">
                                    <option value="OTROS">Otros Contribuyentes</option>
                                    <option value="MEDIANO">Mediano Contribuyente</option>
                                    <option value="GRANDE">Gran Contribuyente</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Retención IVA (1% - Compras Grandes)</label>
                                <select id="edit-client-ret">
                                    <option value="0">No aplica</option>
                                    <option value="0.01">Aplica 1% Retención (Gran Contribuyente)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Percepción IVA (2%)</label>
                                <select id="edit-client-perc">
                                    <option value="0">No aplica</option>
                                    <option value="0.02">Aplica 2% Percepción</option>
                                </select>
                            </div>
                        </div>
                    </div>
                    <div class="form-row" id="edit-credit-fields-row" style="display: none;">
                        <div class="form-group">
                            <label>Monto de Crédito ($)</label>
                            <input type="number" id="edit-client-credit-limit" value="0" min="0" step="100">
                        </div>
                        <div class="form-group">
                            <label>Plazo de Crédito (Días)</label>
                            <input type="number" id="edit-client-credit-days" value="30" min="0">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Correo Electrónico (Envío DTE)</label>
                            <input type="email" id="edit-client-email" required placeholder="cliente@correo.com">
                        </div>
                        <div class="form-group">
                            <label>Teléfono 1</label>
                            <input type="text" id="edit-client-phone" required placeholder="7000-0000">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Departamento</label>
                            <select id="edit-client-departamento" required>
                                <option value="">-- Seleccione Departamento --</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Municipio / Distrito</label>
                            <select id="edit-client-municipio" required disabled>
                                <option value="">-- Seleccione Municipio --</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Dirección Completa (Detallada)</label>
                        <input type="text" id="edit-client-address" required placeholder="Calle, pasaje, colonia, casa #">
                    </div>
                    <div style="display: flex; justify-content: flex-end; gap: 1rem; margin-top: 1.5rem;">
                        <button type="button" class="btn btn-secondary" id="cancel-edit-client">Cancelar</button>
                        <button type="submit" class="btn btn-primary">Guardar Cambios</button>
                    </div>
                </form>
            </div>
        </div>

        <!-- Add Vehicle Modal -->
        <div id="add-vehicle-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 600px;">
                <div class="modal-header">
                    <h2>Agregar Vehículo a Flota</h2>
                    <button class="close-modal-btn" id="close-add-vehicle-modal">&times;</button>
                </div>
                <form id="add-vehicle-form">
                    <input type="hidden" id="vehicle-client-code">
                    <p style="font-size: 0.8rem; color: var(--text-secondary); margin: 0 0 0.75rem;">Consejos para la foto: tarjeta recta y de cerca, ocupando casi toda la imagen, con buena luz y sin reflejos.</p>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Tarjeta de Circulación (Frente)</label>
                            <input type="file" id="scan-card-front" accept="image/*">
                        </div>
                        <div class="form-group">
                            <label>Tarjeta de Circulación (Reverso)</label>
                            <input type="file" id="scan-card-back" accept="image/*">
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 1rem;">
                        <button type="button" class="btn btn-secondary" id="btn-scan-card">Escanear y llenar datos</button>
                        <span id="scan-card-status" style="font-size: 0.8rem; color: var(--text-secondary);"></span>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Número de Placas</label>
                            <input type="text" id="new-veh-placa" required placeholder="P 000000, C 00000">
                        </div>
                        <div class="form-group">
                            <label>Marca</label>
                            <input type="text" id="new-veh-marca" required placeholder="Toyota, Freightliner, Hino">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Modelo</label>
                            <input type="text" id="new-veh-modelo" required placeholder="Hilux, Cascadia, M3">
                        </div>
                        <div class="form-group">
                            <label>Año</label>
                            <input type="number" id="new-veh-year" required placeholder="2018">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Color</label>
                            <input type="text" id="new-veh-color" placeholder="Blanco, Gris, Rojo">
                        </div>
                        <div class="form-group">
                            <label>Odómetro (Kilometraje/Millas)</label>
                            <input type="text" id="new-veh-odo" placeholder="125,000 Km">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Número de Motor</label>
                            <input type="text" id="new-veh-motor" placeholder="Código de Motor">
                        </div>
                        <div class="form-group">
                            <label>Nº de Chasis / VIN</label>
                            <input type="text" id="new-veh-vin" placeholder="17 dígitos">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Nº de Equipo</label>
                            <input type="text" id="new-veh-equipo" placeholder="Ej. E-114">
                        </div>
                        <div class="form-group">
                            <!-- Placeholder to keep grid layout -->
                        </div>
                    </div>
                    <div style="display: flex; justify-content: flex-end; gap: 1rem; margin-top: 1.5rem;">
                        <button type="button" class="btn btn-secondary" id="cancel-add-vehicle">Cancelar</button>
                        <button type="submit" class="btn btn-primary">Registrar Vehículo</button>
                    </div>
                </form>
            </div>
        </div>

        <!-- Edit Vehicle Modal -->
        <div id="edit-vehicle-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 600px;">
                <div class="modal-header">
                    <h2>Editar Vehículo</h2>
                    <button class="close-modal-btn" id="close-edit-vehicle-modal">&times;</button>
                </div>
                <form id="edit-vehicle-form">
                    <input type="hidden" id="edit-veh-id">
                    <div class="form-row">
                        <div class="form-group">
                            <label>Número de Placas</label>
                            <input type="text" id="edit-veh-placa" required placeholder="P 000000, C 00000">
                        </div>
                        <div class="form-group">
                            <label>Marca</label>
                            <input type="text" id="edit-veh-marca" required placeholder="Toyota, Freightliner, Hino">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Modelo</label>
                            <input type="text" id="edit-veh-modelo" required placeholder="Hilux, Cascadia, M3">
                        </div>
                        <div class="form-group">
                            <label>Año</label>
                            <input type="number" id="edit-veh-year" required placeholder="2018">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Color</label>
                            <input type="text" id="edit-veh-color" placeholder="Blanco, Gris, Rojo">
                        </div>
                        <div class="form-group">
                            <label>Odómetro (Kilometraje/Millas)</label>
                            <input type="text" id="edit-veh-odo" placeholder="125,000 Km">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Número de Motor</label>
                            <input type="text" id="edit-veh-motor" placeholder="Código de Motor">
                        </div>
                        <div class="form-group">
                            <label>Nº de Chasis / VIN</label>
                            <input type="text" id="edit-veh-vin" placeholder="17 dígitos">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Nº de Equipo</label>
                            <input type="text" id="edit-veh-equipo" placeholder="Ej. E-114">
                        </div>
                        <div class="form-group">
                            <!-- Placeholder to keep grid layout -->
                        </div>
                    </div>
                    <div style="display: flex; justify-content: flex-end; gap: 1rem; margin-top: 1.5rem;">
                        <button type="button" class="btn btn-secondary" id="cancel-edit-vehicle">Cancelar</button>
                        <button type="submit" class="btn btn-primary">Guardar Cambios</button>
                    </div>
                </form>
            </div>
        </div>
    `;
    
    const clientsListContainer = document.getElementById('clients-list-container');
    const clientSearch = document.getElementById('client-search');
    const clientDetailContainer = document.getElementById('client-detail-container');
    
    // Function to render the client items
    function populateClientsList(filter = '') {
        clientsListContainer.innerHTML = '';
        const filtered = db.clientes.filter(c => 
            matchesMultiFieldSearch([
                c.Nombre,
                c.Codigo_Cliente,
                c.Num_Doc,
                c['Telefono 1 '],
                c.Telefono,
                c.Correo
            ], filter)
        );
        
        if (filtered.length === 0) {
            clientsListContainer.innerHTML = '<div style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Sin coincidencias</div>';
            return;
        }
        
        filtered.forEach(client => {
            const item = document.createElement('div');
            item.className = 'list-item';
            item.setAttribute('data-id', client.Codigo_Cliente);
            item.innerHTML = html`
                <div class="list-item-main">
                    <span class="list-item-title">${escapeHtml(client.Nombre)}</span>
                    <span class="list-item-subtitle">${escapeHtml(client.Codigo_Cliente)} • Tel: ${escapeHtml(client['Telefono 1 '] || client.Telefono || 'N/A')}</span>
                </div>
                <i class="fa-solid fa-chevron-right" style="color: var(--text-muted); font-size: 0.8rem;"></i>
            `;
            
            item.addEventListener('click', () => {
                document.querySelectorAll('.list-item').forEach(el => el.classList.remove('selected'));
                item.classList.add('selected');
                showClientDetail(client);
                // On mobile, scroll to details panel smoothly
                if (window.innerWidth <= 900) {
                    clientDetailContainer.scrollIntoView({ behavior: 'smooth' });
                }
            });
            clientsListContainer.appendChild(item);
        });
    }
    
    function showClientDetail(client) {
        const clientVehicles = db.vehiculos.filter(v => v.Codigo_Cliente === client.Codigo_Cliente);
        const clientBudgets = db.presupuestos.filter(p => p.Codigo_Cliente === client.Codigo_Cliente);
        
        // Sort by date descending (newest first), secondary by ID Presupuesto descending
        clientBudgets.sort((a, b) => {
            const dateA = new Date(a.Fecha).getTime() || 0;
            const dateB = new Date(b.Fecha).getTime() || 0;
            if (dateB !== dateA) {
                return dateB - dateA;
            }
            const idA = a['ID Presupuesto'] || '';
            const idB = b['ID Presupuesto'] || '';
            return idB.localeCompare(idA);
        });
        
        clientDetailContainer.innerHTML = html`
            <button class="btn btn-secondary mobile-only-btn" id="client-detail-back-btn" style="margin-bottom: 1.25rem; display: none; align-items: center; gap: 0.25rem;"><i class="fa-solid fa-arrow-left"></i> Volver a la Lista</button>
            <div class="client-detail-header" style="display: flex; justify-content: space-between; align-items: start; border-bottom: 1px solid var(--border-color); padding-bottom: 1.5rem; margin-bottom: 1.5rem;">
                <div class="client-detail-title-block">
                    <h2>${escapeHtml(client.Nombre)}</h2>
                    <span class="badge-tag badge-primary" style="margin-top: 0.5rem;">${escapeHtml(client['Tipo Cliente'] || 'Persona Natural')}</span>
                    ${safe(client['Contribuyente?'] === 'SI' ? '<span class="badge-tag badge-success">Contribuyente IVA</span>' : '<span class="badge-tag badge-warning">Consumidor Final</span>')}
                </div>
                <div class="client-detail-actions" style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                    <button class="btn btn-secondary" id="edit-client-trigger-btn" style="background:rgba(255,255,255,0.05); border:1px solid var(--border-color); color:var(--text-primary);"><i class="fa-solid fa-user-pen"></i> Editar</button>
                    <button class="btn btn-secondary" id="delete-client-trigger-btn" style="background:rgba(220,53,69,0.1); border:1px solid rgba(220,53,69,0.4); color:#ff6b6b;"><i class="fa-solid fa-user-xmark"></i> Eliminar</button>
                    <button class="btn btn-secondary" id="add-vehicle-trigger-btn"><i class="fa-solid fa-car-side"></i> Agregar Auto</button>
                    <button class="btn btn-primary" id="start-ins-trigger-btn"><i class="fa-solid fa-clipboard-check"></i> Nueva Recepción</button>
                </div>
            </div>
            
            <div class="form-row client-detail-info-grid">
                <div class="client-fiscal-card">
                    <h4 style="margin-bottom: 0.75rem; color: var(--text-secondary);">Datos Fiscales y Contacto</h4>
                    <table class="client-detail-table" style="width: 100%; font-size: 0.85rem;">
                        <tr><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Código:</td><td class="client-table-value"><strong>${escapeHtml(client.Codigo_Cliente)}</strong></td></tr>
                        <tr><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Doc ID (${escapeHtml(client['Tipo Doc'] || 'DUI')}):</td><td class="client-table-value">${escapeHtml(client['Num Doc'] || 'N/A')}</td></tr>
                        <tr><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">NIT/NRC:</td><td class="client-table-value">${escapeHtml(client.NIT || 'N/A')} / ${escapeHtml(client.NRC || 'N/A')}</td></tr>
                        <tr><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Giro:</td><td class="client-table-value">${escapeHtml(client.Giro || 'N/A')}</td></tr>
                        <tr class="table-row-stacked-mobile"><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Correo:</td><td class="client-table-value">${escapeHtml(client.Correo || 'N/A')}</td></tr>
                        <tr><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Departamento:</td><td class="client-table-value">${(() => {
                            if (client.Departamento && typeof DEPARTAMENTOS_CATALOG !== 'undefined') {
                                const d = DEPARTAMENTOS_CATALOG.find(x => x.id === client.Departamento);
                                return d ? d.nombre.toUpperCase() : escapeHtml(client.Departamento);
                            }
                            return 'N/A';
                        })()}</td></tr>
                        <tr><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Municipio:</td><td class="client-table-value">${(() => {
                            if (client.Municipio && typeof MUNICIPIOS_CATALOG !== 'undefined') {
                                const m = MUNICIPIOS_CATALOG.find(x => x.id === client.Municipio && x.departamentoId === client.Departamento);
                                return m ? m.nombre.toUpperCase() : escapeHtml(client.Municipio);
                            }
                            return 'N/A';
                        })()}</td></tr>
                        <tr class="table-row-stacked-mobile"><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Dirección Detalle:</td><td class="client-table-value">${escapeHtml(client.Direccion || 'N/A')}</td></tr>
                    </table>
                </div>
                
                <div class="client-financial-card" style="border-left: 1px solid var(--border-color); padding-left: 1.5rem;">
                    <h4 style="margin-bottom: 0.75rem; color: var(--text-secondary);">Estado Financiero</h4>
                    <table class="client-detail-table" style="width: 100%; font-size: 0.85rem;">
                        <tr><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Crédito Autorizado:</td><td class="client-table-value"><strong>${client['Credito?'] || 'NO'}</strong></td></tr>
                        <tr><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Monto Crédito:</td><td class="client-table-value">$ ${(parseFloat(client['Monto Credito'] || client.Monto_Credito || 0)).toFixed(2)}</td></tr>
                        <tr><td class="client-table-label" style="color: var(--text-muted); padding: 0.4rem 0;">Saldo Pendiente:</td><td class="client-table-value" style="color: var(--danger); font-weight: bold;">$ ${getClientPendingBalance(client.Codigo_Cliente, db).toFixed(2)}</td></tr>
                    </table>
                </div>
            </div>
            
            <h3 style="margin-top: 2rem;">Flota de Vehículos (${clientVehicles.length})</h3>
            <div class="vehicles-grid">
                ${safe(clientVehicles.length === 0 
                    ? '<div style="color: var(--text-muted); font-size: 0.85rem; padding: 1rem 0;">No se han registrado vehículos para este cliente.</div>' 
                    : clientVehicles.map(v => `
                        <div class="vehicle-card">
                            <div class="vehicle-actions" style="position: absolute; top: 0.75rem; right: 0.75rem; display: flex; gap: 0.25rem; z-index: 10;">
                                <button class="vehicle-action-btn edit" onclick="window.editVehicle('${v.ID_Vehiculo || v.Placas}')" title="Editar Vehículo"><i class="fa-solid fa-pen-to-square"></i></button>
                                <button class="vehicle-action-btn delete" onclick="window.deleteVehicle('${v.ID_Vehiculo || v.Placas}')" title="Eliminar Vehículo"><i class="fa-solid fa-trash-can"></i></button>
                            </div>
                            <i class="fa-solid fa-car-side vehicle-card-bg-icon"></i>
                            <div class="vehicle-placa">${escapeHtml(v.Placas)}</div>
                            <div class="vehicle-detail-row"><span>Marca/Modelo:</span><span><strong>${escapeHtml(v.Marca)} ${escapeHtml(v.Modelo)}</strong></span></div>
                            <div class="vehicle-detail-row"><span>Año/Color:</span><span>${escapeHtml(v.Año || 'N/A')} • ${escapeHtml(v.Color || 'N/A')}</span></div>
                            <div class="vehicle-detail-row"><span>Nº Equipo:</span><span><strong>${escapeHtml(v.N_Equipo || 'N/A')}</strong></span></div>
                            <div class="vehicle-detail-row"><span>Odómetro:</span><span>${escapeHtml(v.Odometro || '0')}</span></div>
                            <div class="vehicle-detail-row"><span>VIN/Nº Motor:</span><span>${escapeHtml(v.Nª_VIN || 'N/A')}</span></div>
                        </div>
                    `).join(''))}
            </div>

            <h3 style="margin-top: 2rem;">Historial de Presupuestos e Inicios (${clientBudgets.length})</h3>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>ID Presupuesto</th>
                            <th>Fecha</th>
                            <th>Placas</th>
                            <th>Trabajo Diagnóstico</th>
                            <th>Total</th>
                            <th>Estado</th>
                            <th style="text-align: right; min-width: 150px;">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${safe(clientBudgets.length === 0 
                            ? '<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">Sin presupuestos previos</td></tr>'
                            : clientBudgets.map(p => {
                                let statusBadge = '';
                                if (p.Estado == 1) statusBadge = '<span class="badge-tag badge-warning">Creado</span>';
                                else if (p.Estado == 2) statusBadge = '<span class="badge-tag badge-primary">Aprobado</span>';
                                else if (p.Estado == 3) statusBadge = '<span class="badge-tag badge-success">Facturado</span>';
                                else if (p.Estado == 4) statusBadge = '<span class="badge-tag badge-danger">Anulado</span>';
                                else if (p.Estado == 5) statusBadge = '<span class="badge-tag" style="background:rgba(168,85,247,0.1); color:#a855f7;">Finalizado</span>';
                                else statusBadge = `<span class="badge-tag badge-secondary">Estado ${p.Estado || 'N/A'}</span>`;

                                let actionsHtml = `<a href="#presupuestos?id=${p['ID Presupuesto']}" class="btn btn-secondary" style="padding: 0.25rem 0.5rem; font-size: 0.75rem; display: inline-flex; align-items: center; justify-content: center; gap: 0.25rem; background: rgba(255,255,255,0.05); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px;" title="Ver Detalle / Editar Presupuesto"><i class="fa-solid fa-eye"></i> Detalle</a>`;
                                
                                if (p.Estado == 5) {
                                    actionsHtml += `
                                        <a href="#facturador?presId=${p['ID Presupuesto']}" class="btn btn-success" style="padding: 0.25rem 0.5rem; font-size: 0.75rem; display: inline-flex; align-items: center; justify-content: center; gap: 0.25rem; border-radius: 4px; margin-left: 0.25rem; background: var(--success); color: white;" title="Facturar Trabajo"><i class="fa-solid fa-file-signature"></i> Facturar</a>
                                    `;
                                } else if (p.Estado == 3) {
                                    const genCode = p.controlNumber || p.DTE_Codigo_Generacion || p.Codigo_Generacion || '';
                                    actionsHtml += `
                                        <button class="btn btn-primary btn-client-dte-pdf" data-id="${genCode}" style="padding: 0.25rem 0.5rem; font-size: 0.75rem; display: inline-flex; align-items: center; justify-content: center; gap: 0.25rem; border-radius: 4px; margin-left: 0.25rem;" title="Ver Representación Gráfica PDF DTE"><i class="fa-solid fa-file-pdf"></i> PDF</button>
                                        <button class="btn btn-secondary btn-client-dte-ticket" data-id="${p['ID Presupuesto']}" style="padding: 0.25rem 0.5rem; font-size: 0.75rem; display: inline-flex; align-items: center; justify-content: center; gap: 0.25rem; background: rgba(255,255,255,0.05); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; margin-left: 0.25rem;" title="Imprimir Ticket DTE"><i class="fa-solid fa-receipt"></i> Ticket</button>
                                    `;
                                }

                                return `
                                    <tr>
                                        <td><strong>${p['ID Presupuesto']}</strong></td>
                                        <td>${p.Fecha ? new Date(p.Fecha).toLocaleDateString('es-SV') : 'N/A'}</td>
                                        <td>${p.Placas || 'N/A'}</td>
                                        <td style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${p.Fallas_Detectadas || p['Fallas Detectadas'] || 'Diagnóstico de taller'}</td>
                                        <td style="font-weight: 600;">$ ${getBudgetGrandTotal(p, db).toFixed(2)}</td>
                                        <td>${statusBadge}</td>
                                        <td style="text-align: right; white-space: nowrap;">${actionsHtml}</td>
                                    </tr>
                                `;
                            }).join(''))}
                    </tbody>
                </table>
            </div>
        `;
        
        // Bind DTE PDF & Ticket actions
        clientDetailContainer.querySelectorAll('.btn-client-dte-pdf').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                if (typeof window.viewDtePdf === 'function') {
                    window.viewDtePdf(btn.getAttribute('data-id'));
                } else {
                    showToast("El visualizador de DTE no se ha inicializado todavía.", "warning");
                }
            });
        });

        clientDetailContainer.querySelectorAll('.btn-client-dte-ticket').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                if (typeof window.printDteTicket === 'function') {
                    window.printDteTicket(btn.getAttribute('data-id'));
                } else {
                    showToast("La función de impresión de ticket no se ha inicializado todavía.", "warning");
                }
            });
        });

        // Wire up triggers inside detail panel
        document.getElementById('edit-client-trigger-btn').addEventListener('click', () => {
            document.getElementById('edit-client-code').value = client.Codigo_Cliente;
            document.getElementById('edit-client-name').value = client.Nombre;
            document.getElementById('edit-client-type').value = client['Tipo Cliente'] || 'NATURAL';
            document.getElementById('edit-client-contrib').value = client['Contribuyente?'] || 'NO';
            document.getElementById('edit-client-doc-type').value = client['Tipo Doc'] || 'DUI';
            document.getElementById('edit-client-doc-num').value = client['Num Doc'] || '';
            document.getElementById('edit-client-nit').value = client.NIT || '';
            document.getElementById('edit-client-nrc').value = client.NRC || '';
            document.getElementById('edit-client-giro').value = client.Giro || '';
            document.getElementById('edit-client-cat').value = client['Categoría Contribuyente'] || 'OTROS';
            document.getElementById('edit-client-has-credit').value = client['Credito?'] || 'NO';
            document.getElementById('edit-client-ret').value = client.AplicaRetencion || '0';
            document.getElementById('edit-client-perc').value = client.AplicaPercepcion || '0';
            document.getElementById('edit-client-credit-limit').value = client['Monto Credito'] || client.Monto_Credito || 0;
            document.getElementById('edit-client-credit-days').value = client['Plazo Credito Días'] || 30;
            document.getElementById('edit-client-email').value = client.Correo || '';
            document.getElementById('edit-client-phone').value = client['Telefono 1 '] || '';
            document.getElementById('edit-client-address').value = client.Direccion || '';
            
            // Populate and select department & municipality
            setupOfficialCatalogsSelect('edit-client-departamento', 'edit-client-municipio', client.Departamento || '', client.Municipio || '');

            // Show/hide contributor section based on current client state
            const isContrib = client['Contribuyente?'] === 'SI';
            document.getElementById('edit-client-contrib-section').style.display = isContrib ? 'block' : 'none';

            // Show/hide credit section based on current client state
            const hasCredit = client['Credito?'] === 'SI';
            document.getElementById('edit-credit-fields-row').style.display = hasCredit ? 'flex' : 'none';

            toggleClientDocSection('edit-client-type', 'edit-client-doc-section', 'edit-client-doc-num');

            document.getElementById('edit-client-modal').classList.add('active');
        });

        document.getElementById('delete-client-trigger-btn').addEventListener('click', () => {
            if (confirm(`¿Estás seguro de que deseas eliminar permanentemente al cliente ${client.Nombre}? Esta acción no se puede deshacer y afectará a sus registros.`)) {
                db.clientes = db.clientes.filter(c => c.Codigo_Cliente !== client.Codigo_Cliente);
                saveDatabase(db);
                showToast("Cliente eliminado correctamente", "success");
                clientDetailContainer.innerHTML = html`
                    <div style="text-align: center; padding: 4rem 1rem; color: var(--text-secondary);">
                        <i class="fa-solid fa-id-card-user" style="font-size: 4rem; color: var(--border-color); margin-bottom: 1.5rem;"></i>
                        <h3>Selecciona un cliente de la lista</h3>
                        <p>Para ver su información fiscal, flota de vehículos e historial del taller.</p>
                    </div>
                `;
                populateClientsList(clientSearch.value);
            }
        });

        document.getElementById('add-vehicle-trigger-btn').addEventListener('click', () => {
            document.getElementById('vehicle-client-code').value = client.Codigo_Cliente;
            setupMarcasModelosSelect('new-veh-marca', 'new-veh-modelo');
            document.getElementById('add-vehicle-modal').classList.add('active');
        });
        
        document.getElementById('start-ins-trigger-btn').addEventListener('click', () => {
            window.location.hash = `#revision-21?client=${client.Codigo_Cliente}`;
        });

        // Mobile back button event listener
        const backBtn = document.getElementById('client-detail-back-btn');
        if (backBtn) {
            backBtn.addEventListener('click', () => {
                clientsListContainer.scrollIntoView({ behavior: 'smooth' });
            });
        }
    }
    
    // Search filter listener
    clientSearch.addEventListener('input', (e) => {
        populateClientsList(e.target.value);
    });

    if (isAdmin) {
        // Template button listener
    document.getElementById('btn-template-clientes').addEventListener('click', () => {
        if (typeof XLSX === 'undefined') {
            showToast("Error: La librería de Excel no está cargada. Intente de nuevo.", "danger");
            return;
        }
        try {
            // Sheet 1: Clientes
            const headersClientes = [
                'Código de Cliente',
                'Nombre Completo / Razón Social',
                'Tipo de Cliente (NATURAL/JURIDICA)',
                '¿Es Contribuyente? (SI/NO)',
                'Tipo Documento (DUI/PASAPORTE/NIT/OTRO)',
                'Número Documento',
                'NIT',
                'NRC (Registro Contribuyente)',
                'Giro (Actividad Económica)',
                'Categoría Contribuyente (OTROS/MEDIANO/GRANDE)',
                'Correo Electrónico',
                'Teléfono',
                'Dirección',
                'Departamento',
                'Municipio',
                '¿Tiene Crédito? (SI/NO)',
                'Límite de Crédito ($)',
                'Plazo de Crédito (Días)'
            ];
            
            const samplesClientes = [
                [
                    'CLI-01',
                    'JUAN ANTONIO PEREZ MEJIA',
                    'NATURAL',
                    'NO',
                    'DUI',
                    '01234567-8',
                    '0614-101090-101-2',
                    '',
                    '',
                    'OTROS',
                    'juan.perez@gmail.com',
                    '7788-9900',
                    'Urbanización Altavista, Senda 5, Block B',
                    'San Salvador',
                    'San Salvador',
                    'NO',
                    0,
                    0
                ],
                [
                    'CLI-02',
                    'DISTRIBUIDORA GEMA S.A. DE C.V.',
                    'JURIDICA',
                    'SI',
                    'NIT',
                    '',
                    '0614-200515-102-3',
                    '123456-7',
                    'Venta de repuestos automotrices',
                    'MEDIANO',
                    'compras@grupogema.com.sv',
                    '2233-4455',
                    'Calle El Mirador, Edificio Torre Futura, Nivel 12',
                    'San Salvador',
                    'San Salvador',
                    'SI',
                    500.00,
                    30
                ]
            ];
            
            // Sheet 2: Vehículos
            const headersVehiculos = [
                'Código de Cliente',
                'Nombre de Cliente (Opcional)',
                'Placas',
                'Marca',
                'Modelo',
                'Año',
                'Color',
                'Odómetro',
                'Nº Motor',
                'Nº VIN',
                'Nº Equipo'
            ];
            
            const samplesVehiculos = [
                [
                    'CLI-01',
                    'JUAN ANTONIO PEREZ MEJIA',
                    'P342765',
                    'TOYOTA',
                    'COROLLA',
                    '2015',
                    'GRIS',
                    '125000',
                    '1ZZ-123456',
                    'VIN12345678901234',
                    ''
                ],
                [
                    'CLI-02',
                    'DISTRIBUIDORA GEMA S.A. DE C.V.',
                    'P852963',
                    'NISSAN',
                    'FRONTIER',
                    '2020',
                    'ROJO',
                    '45000',
                    'YD25-987654',
                    'VIN98765432109876',
                    'EQ-01'
                ]
            ];
            
            const wsClientes = XLSX.utils.aoa_to_sheet([headersClientes, ...samplesClientes]);
            wsClientes['!cols'] = [
                { wch: 18 }, // Código de Cliente
                { wch: 35 }, // Nombre
                { wch: 32 }, // Tipo de Cliente
                { wch: 25 }, // ¿Es Contribuyente?
                { wch: 32 }, // Tipo Documento
                { wch: 20 }, // Número Documento
                { wch: 20 }, // NIT
                { wch: 25 }, // NRC
                { wch: 30 }, // Giro
                { wch: 40 }, // Categoría
                { wch: 30 }, // Correo
                { wch: 15 }, // Teléfono
                { wch: 45 }, // Dirección
                { wch: 20 }, // Departamento
                { wch: 20 }, // Municipio
                { wch: 22 }, // ¿Tiene Crédito?
                { wch: 22 }, // Límite de Crédito
                { wch: 22 }  // Plazo de Crédito
            ];
            
            const wsVehiculos = XLSX.utils.aoa_to_sheet([headersVehiculos, ...samplesVehiculos]);
            wsVehiculos['!cols'] = [
                { wch: 18 }, // Código de Cliente
                { wch: 35 }, // Nombre de Cliente
                { wch: 15 }, // Placas
                { wch: 15 }, // Marca
                { wch: 18 }, // Modelo
                { wch: 12 }, // Año
                { wch: 12 }, // Color
                { wch: 15 }, // Odómetro
                { wch: 18 }, // Nº Motor
                { wch: 22 }, // Nº VIN
                { wch: 15 }  // Nº Equipo
            ];
            
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, wsClientes, "Clientes");
            XLSX.utils.book_append_sheet(wb, wsVehiculos, "Vehículos");
            XLSX.writeFile(wb, "Plantilla_Clientes_y_Vehiculos.xlsx");
            showToast("Plantilla de clientes y flota descargada correctamente", "success");
        } catch (err) {
            console.error(err);
            showToast("Error al generar la plantilla: " + err.message, "danger");
        }
    });

    // Trigger file input click when Import button is clicked
    const fileInput = document.getElementById('import-clientes-file');
    document.getElementById('btn-import-clientes').addEventListener('click', () => {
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
                
                const sheetNames = workbook.SheetNames;
                if (sheetNames.length === 0) {
                    showToast("El archivo de Excel no contiene hojas de cálculo.", "warning");
                    fileInput.value = '';
                    return;
                }
                
                // Smart sheet identification based on name or column headers
                let clientSheetName = null;
                let vehicleSheetName = null;

                sheetNames.forEach(name => {
                    const lowerName = name.toLowerCase();
                    if (lowerName.includes('client')) clientSheetName = name;
                    if (lowerName.includes('vehic') || lowerName.includes('auto') || lowerName.includes('carro') || lowerName.includes('flota') || lowerName.includes('unidad')) vehicleSheetName = name;
                });

                // Inspect headers of sheets if not identified by name
                sheetNames.forEach(name => {
                    if (clientSheetName && vehicleSheetName) return;
                    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1 });
                    if (!rows || rows.length === 0) return;
                    const headersStr = (rows[0] || []).map(cell => String(cell || '').toLowerCase()).join(' ');

                    if (!vehicleSheetName && (headersStr.includes('placa') || headersStr.includes('marca') || headersStr.includes('modelo') || headersStr.includes('odometro'))) {
                        vehicleSheetName = name;
                    } else if (!clientSheetName && (headersStr.includes('dui') || headersStr.includes('nit') || headersStr.includes('documento') || headersStr.includes('nombre') || headersStr.includes('giro'))) {
                        clientSheetName = name;
                    }
                });

                if (!clientSheetName && !vehicleSheetName) {
                    if (sheetNames.length === 1) {
                        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetNames[0]], { header: 1 });
                        const headersStr = (rows[0] || []).map(cell => String(cell || '').toLowerCase()).join(' ');
                        if (headersStr.includes('placa') || headersStr.includes('marca')) {
                            vehicleSheetName = sheetNames[0];
                        } else {
                            clientSheetName = sheetNames[0];
                        }
                    } else {
                        clientSheetName = sheetNames[0];
                        vehicleSheetName = sheetNames[1];
                    }
                }

                const importedClients = [];
                let clientErrors = [];
                
                const findDeptId = (name) => {
                    if (!name) return '06';
                    if (typeof DEPARTAMENTOS_CATALOG === 'undefined') return '06';
                    const cleaned = String(name).trim().toLowerCase()
                        .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                    const paddedCode = cleaned.padStart(2, '0');
                    if (DEPARTAMENTOS_CATALOG.some(d => d.id === paddedCode)) {
                        return paddedCode;
                    }
                    const match = DEPARTAMENTOS_CATALOG.find(d => 
                        d.nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") === cleaned
                    );
                    return match ? match.id : '06';
                };
                
                const findMunId = (name, deptId) => {
                    if (!name) return '14';
                    if (typeof MUNICIPIOS_CATALOG === 'undefined') return '14';
                    const cleaned = String(name).trim().toLowerCase()
                        .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                    const paddedCode = cleaned.padStart(3, '0').slice(-2);
                    if (MUNICIPIOS_CATALOG.some(m => m.id === paddedCode && m.departamentoId === deptId)) {
                        return paddedCode;
                    }
                    const match = MUNICIPIOS_CATALOG.find(m => 
                        m.departamentoId === deptId &&
                        m.nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") === cleaned
                    );
                    return match ? match.id : '14';
                };

                // Parse Clients Sheet (if valid and not vehicle sheet)
                if (clientSheetName && clientSheetName !== vehicleSheetName && workbook.Sheets[clientSheetName]) {
                    const clientsRows = XLSX.utils.sheet_to_json(workbook.Sheets[clientSheetName], { header: 1 });
                    for (let i = 1; i < clientsRows.length; i++) {
                        const row = clientsRows[i];
                        if (!row || row.length === 0) continue;
                        if (row.every(cell => cell === null || cell === undefined || cell === '')) continue;
                        
                        const customCode = row[0] ? String(row[0]).trim() : '';
                        const name = row[1] ? String(row[1]).trim() : '';
                        const type = row[2] ? String(row[2]).trim().toUpperCase() : 'NATURAL';
                        const contrib = row[3] ? String(row[3]).trim().toUpperCase() : 'NO';
                        const docType = row[4] ? String(row[4]).trim().toUpperCase() : 'DUI';
                        const docNum = row[5] ? String(row[5]).trim() : '';
                        const nit = row[6] ? String(row[6]).trim() : '';
                        const nrc = row[7] ? String(row[7]).trim() : '';
                        const giro = row[8] ? String(row[8]).trim() : '';
                        const cat = row[9] ? String(row[9]).trim().toUpperCase() : 'OTROS';
                        const email = row[10] ? String(row[10]).trim() : '';
                        const phone = row[11] ? String(row[11]).trim() : '';
                        const address = row[12] ? String(row[12]).trim() : '';
                        const deptName = row[13] ? String(row[13]).trim() : 'San Salvador';
                        const munName = row[14] ? String(row[14]).trim() : 'San Salvador';
                        const hasCredit = row[15] ? String(row[15]).trim().toUpperCase() : 'NO';
                        const creditLimit = parseFloat(row[16] || 0);
                        const creditDays = parseInt(row[17] || 30);
                        
                        if (!name) {
                            clientErrors.push(`Línea ${i + 1} (Clientes): Nombre Completo es requerido.`);
                            continue;
                        }
                        
                        let finalDocNum = docNum;
                        let finalNit = nit;

                        if (type === 'NATURAL' && docType === 'NIT') {
                            if (!finalDocNum && finalNit) {
                                finalDocNum = finalNit;
                            } else if (!finalNit && finalDocNum) {
                                finalNit = finalDocNum;
                            }
                        }

                        if (type === 'NATURAL' && !finalDocNum && !finalNit) {
                            clientErrors.push(`Línea ${i + 1} (Clientes) "${name.substring(0, 15)}": Debe proporcionar al menos un documento (DUI o NIT) para persona natural.`);
                            continue;
                        }
                        
                        const resolvedDept = findDeptId(deptName);
                        const resolvedMun = findMunId(munName, resolvedDept);
                        
                        let resolvedGiro = giro;
                        if (giro && typeof GIROS_CATALOG !== 'undefined') {
                            const cleanedGiro = String(giro).trim();
                            let match = GIROS_CATALOG.find(g => g.codigo === cleanedGiro);
                            if (!match) {
                                match = GIROS_CATALOG.find(g => g.descripcion.toLowerCase() === cleanedGiro.toLowerCase());
                            }
                            if (match) {
                                resolvedGiro = `${match.codigo} - ${match.descripcion}`;
                            }
                        }
                        
                        importedClients.push({
                            customCode: customCode,
                            nombre: name,
                            tipoCliente: type === 'JURIDICA' ? 'JURIDICA' : 'NATURAL',
                            contribuyente: contrib === 'SI' ? 'SI' : 'NO',
                            tipoDoc: type === 'JURIDICA' ? '' : docType,
                            numDoc: type === 'JURIDICA' ? '' : finalDocNum,
                            nit: finalNit,
                            nrc: nrc,
                            giro: resolvedGiro,
                            categoria: (cat === 'GRANDE' || cat === 'MEDIANO') ? cat : 'OTROS',
                            correo: email,
                            telefono: phone,
                            direccion: address,
                            departamento: resolvedDept,
                            municipio: resolvedMun,
                            credito: hasCredit === 'SI' ? 'SI' : 'NO',
                            limiteCredito: isNaN(creditLimit) ? 0 : creditLimit,
                            plazoCredito: isNaN(creditDays) ? 30 : creditDays
                        });
                    }
                }
                
                if (clientErrors.length > 0) {
                    showToast(`Errores en Clientes: ${clientErrors.slice(0, 3).join(' | ')}`, "danger");
                    fileInput.value = '';
                    return;
                }
                
                // Parse Vehicles Sheet (if available)
                const importedVehicles = [];
                let vehicleErrors = [];
                
                if (vehicleSheetName && workbook.Sheets[vehicleSheetName]) {
                    const vehiclesRows = XLSX.utils.sheet_to_json(workbook.Sheets[vehicleSheetName], { header: 1 });
                    for (let i = 1; i < vehiclesRows.length; i++) {
                        const row = vehiclesRows[i];
                        if (!row || row.length === 0) continue;
                        if (row.every(cell => cell === null || cell === undefined || cell === '')) continue;
                        
                        const clientRef = row[0] ? String(row[0]).trim() : '';
                        const clientNameRef = row[1] ? String(row[1]).trim() : '';
                        const placa = row[2] ? String(row[2]).trim().toUpperCase() : '';
                        const marca = row[3] ? String(row[3]).trim().toUpperCase() : '';
                        const modelo = row[4] ? String(row[4]).trim().toUpperCase() : '';
                        const year = row[5] ? String(row[5]).trim() : '';
                        const color = row[6] ? String(row[6]).trim().toUpperCase() : '';
                        const odo = row[7] ? parseInt(row[7]) : 0;
                        const motor = row[8] ? String(row[8]).trim().toUpperCase() : '';
                        const vin = row[9] ? String(row[9]).trim().toUpperCase() : '';
                        const equipo = row[10] ? String(row[10]).trim().toUpperCase() : '';
                        
                        if (!placa) {
                            vehicleErrors.push(`Línea ${i + 1} (Vehículos): Placa del vehículo es requerida.`);
                            continue;
                        }
                        
                        importedVehicles.push({
                            clientRef: clientRef,
                            clientNameRef: clientNameRef,
                            placas: placa,
                            marca: marca,
                            modelo: modelo,
                            year: year,
                            color: color,
                            odometro: isNaN(odo) ? 0 : odo,
                            motor: motor,
                            vin: vin,
                            equipo: equipo
                        });
                    }
                }
                
                if (vehicleErrors.length > 0) {
                    showToast(`Errores en Vehículos: ${vehicleErrors.slice(0, 3).join(' | ')}`, "danger");
                    fileInput.value = '';
                    return;
                }

                if (importedClients.length === 0 && importedVehicles.length === 0) {
                    showToast("No se encontraron datos de clientes ni de vehículos para importar.", "warning");
                    fileInput.value = '';
                    return;
                }
                
                const currentDb = getDatabase();
                let clientNewCount = 0;
                let clientUpdateCount = 0;
                let vehNewCount = 0;
                let vehUpdateCount = 0;
                let unresolvedVehiclesCount = 0;
                
                // Mapeos temporales para resolver IDs de clientes
                const customCodeToDbClient = {};
                const nameToDbClient = {};
                
                const activeUser = typeof getActiveUser === 'function' ? getActiveUser() : null;
                const userId = activeUser ? activeUser.Tecnico_ID : '';
                const cleanDoc = (str) => str ? String(str).replace(/\D/g, '') : '';

                importedClients.forEach(item => {
                    const existingClient = currentDb.clientes.find(c => {
                        const cleanItemDoc = cleanDoc(item.numDoc);
                        const cleanDbDoc = cleanDoc(c['Num Doc'] || c['Num Doc'] || c.DUI);
                        if (cleanItemDoc && cleanDbDoc && cleanItemDoc === cleanDbDoc) return true;
                        
                        const cleanItemNit = cleanDoc(item.nit);
                        const cleanDbNit = cleanDoc(c.NIT);
                        if (cleanItemNit && cleanDbNit && cleanItemNit === cleanDbNit) return true;
                        
                        return c.Nombre.toLowerCase().trim() === item.nombre.toLowerCase().trim();
                    });

                    let clientCode = '';
                    let clientName = item.nombre;
                    
                    if (existingClient) {
                        clientUpdateCount++;
                        clientCode = existingClient.Codigo_Cliente;
                        existingClient.Nombre = item.nombre;
                        existingClient['Tipo Persona'] = item.tipoCliente;
                        existingClient.Contribuyente = item.contribuyente;
                        existingClient['Tipo Doc'] = item.tipoDoc;
                        existingClient['Num Doc'] = item.numDoc;
                        existingClient.NIT = item.nit;
                        existingClient.NRC = item.nrc;
                        existingClient.Giro = item.giro;
                        existingClient.Categoria = item.categoria;
                        existingClient.Correo = item.correo;
                        existingClient.Telefono = item.telefono;
                        existingClient.Direccion = item.direccion;
                        existingClient.Departamento = item.departamento;
                        existingClient.Municipio = item.municipio;
                        existingClient.Credito = item.credito;
                        existingClient.Limite_Credito = item.limiteCredito;
                        existingClient.Plazo_Credito = item.plazoCredito;
                    } else {
                        clientNewCount++;
                        clientCode = item.customCode ? item.customCode : ("CLI-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + Math.floor(Math.random() * 100));
                        currentDb.clientes.push({
                            Codigo_Cliente: clientCode,
                            Nombre: item.nombre,
                            "Tipo Persona": item.tipoCliente,
                            Contribuyente: item.contribuyente,
                            "Tipo Doc": item.tipoDoc,
                            "Num Doc": item.numDoc,
                            NIT: item.nit,
                            NRC: item.nrc,
                            Giro: item.giro,
                            Categoria: item.categoria,
                            Correo: item.correo,
                            Telefono: item.telefono,
                            Direccion: item.direccion,
                            Departamento: item.departamento,
                            Municipio: item.municipio,
                            Credito: item.credito,
                            Limite_Credito: item.limiteCredito,
                            Plazo_Credito: item.plazoCredito,
                            "% Impuesto": 0.13,
                            Usuario: userId
                        });
                    }
                    
                    if (item.customCode) {
                        customCodeToDbClient[item.customCode.toLowerCase().trim()] = { code: clientCode, name: clientName };
                    }
                    nameToDbClient[clientName.toLowerCase().trim()] = { code: clientCode, name: clientName };
                });
                
                // Guardar o actualizar Vehículos
                importedVehicles.forEach((v, index) => {
                    let targetClientCode = '';
                    let targetClientName = '';
                    
                    const refLower = (v.clientRef || '').toLowerCase().trim();
                    const nameLower = (v.clientNameRef || '').toLowerCase().trim();

                    // 1. Buscar en clientes importados en esta sesión
                    if (refLower && customCodeToDbClient[refLower]) {
                        targetClientCode = customCodeToDbClient[refLower].code;
                        targetClientName = customCodeToDbClient[refLower].name;
                    } else if (nameLower && nameToDbClient[nameLower]) {
                        targetClientCode = nameToDbClient[nameLower].code;
                        targetClientName = nameToDbClient[nameLower].name;
                    }

                    // 2. Buscar en base de datos existente por Código de Cliente / ID / Documento
                    if (!targetClientCode && refLower) {
                        const match = currentDb.clientes.find(c => {
                            const code = (c.Codigo_Cliente || c.ID_Cliente || c.id || '').toLowerCase().trim();
                            if (code === refLower) return true;
                            const doc = cleanDoc(c['Num Doc'] || c.DUI || c.NIT);
                            const refDoc = cleanDoc(refLower);
                            return doc && refDoc && doc === refDoc;
                        });
                        if (match) {
                            targetClientCode = match.Codigo_Cliente || match.ID_Cliente || match.id;
                            targetClientName = match.Nombre;
                        }
                    }

                    // 3. Buscar en base de datos existente por Nombre de Cliente
                    if (!targetClientCode && nameLower) {
                        const match = currentDb.clientes.find(c => (c.Nombre || '').toLowerCase().trim() === nameLower);
                        if (match) {
                            targetClientCode = match.Codigo_Cliente || match.ID_Cliente || match.id;
                            targetClientName = match.Nombre;
                        }
                    }
                    
                    if (!targetClientCode) {
                        console.warn(`No se pudo resolver el cliente para el vehículo con placas ${v.placas}. Ref: "${v.clientRef}", Nombre: "${v.clientNameRef}"`);
                        unresolvedVehiclesCount++;
                        return;
                    }
                    
                    const existingVeh = currentDb.vehiculos.find(x => (x.Placas || x.Placa || '').trim().toUpperCase() === v.placas.toUpperCase());
                    if (existingVeh) {
                        vehUpdateCount++;
                        existingVeh.Codigo_Cliente = targetClientCode;
                        existingVeh.Nombre_Cliente = targetClientName;
                        existingVeh.Marca = v.marca;
                        existingVeh.Modelo = v.modelo;
                        existingVeh.Año = v.year;
                        existingVeh.Color = v.color;
                        existingVeh.Odometro = v.odometro;
                        existingVeh["Nª_Motor"] = v.motor;
                        existingVeh["Nª_VIN"] = v.vin;
                        existingVeh.N_Equipo = v.equipo;
                    } else {
                        vehNewCount++;
                        const newVehId = "VEHICULO-CS-" + Math.floor(Date.now() / 1000).toString().substring(3) + "-" + index;
                        currentDb.vehiculos.push({
                            ID_Vehiculo: newVehId,
                            Codigo_Cliente: targetClientCode,
                            Nombre_Cliente: targetClientName,
                            Placas: v.placas,
                            Marca: v.marca,
                            Modelo: v.modelo,
                            Año: v.year,
                            Color: v.color,
                            Odometro: v.odometro,
                            "Nª_Motor": v.motor,
                            "Nª_VIN": v.vin,
                            N_Equipo: v.equipo
                        });
                    }
                });
                
                saveDatabase(currentDb);
                
                let successMsg = `Importación completada: ${clientNewCount + clientUpdateCount} clientes y ${vehNewCount + vehUpdateCount} vehículos procesados`;
                if (importedClients.length === 0 && (vehNewCount + vehUpdateCount) > 0) {
                    successMsg = `Vehículos procesados correctamente: ${vehNewCount} nuevos y ${vehUpdateCount} actualizados para clientes registrados.`;
                }
                showToast(successMsg, "success");

                if (unresolvedVehiclesCount > 0) {
                    setTimeout(() => {
                        showToast(`Atención: ${unresolvedVehiclesCount} vehículos no pudieron asociarse porque su Código o Nombre de Cliente no existe en el sistema.`, "warning");
                    }, 2500);
                }

                populateClientsList();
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
    // Open/Close Add Client Modal
    document.getElementById('add-client-btn').addEventListener('click', () => {
        document.getElementById('new-client-type').value = 'NATURAL';
        toggleClientDocSection('new-client-type', 'new-client-doc-section', 'new-client-doc-num');
        
        document.getElementById('add-client-modal').classList.add('active');
        document.getElementById('new-client-contrib-section').style.display = 'none'; // reset to default
        document.getElementById('new-client-has-credit').value = 'NO';
        document.getElementById('credit-fields-row').style.display = 'none';
        document.getElementById('new-client-credit-limit').value = 0;
        document.getElementById('new-client-credit-days').value = 0;
        setupOfficialCatalogsSelect('new-client-departamento', 'new-client-municipio');
    });
    
    document.getElementById('close-add-client-modal').addEventListener('click', () => {
        document.getElementById('add-client-modal').classList.remove('active');
    });
    document.getElementById('cancel-add-client').addEventListener('click', () => {
        document.getElementById('add-client-modal').classList.remove('active');
    });
    
    // Open/Close Add Vehicle Modal
    document.getElementById('close-add-vehicle-modal').addEventListener('click', () => {
        document.getElementById('add-vehicle-modal').classList.remove('active');
    });
    document.getElementById('cancel-add-vehicle').addEventListener('click', () => {
        document.getElementById('add-vehicle-modal').classList.remove('active');
    });
    
    // Open/Close Edit Vehicle Modal
    document.getElementById('close-edit-vehicle-modal').addEventListener('click', () => {
        document.getElementById('edit-vehicle-modal').classList.remove('active');
    });
    document.getElementById('cancel-edit-vehicle').addEventListener('click', () => {
        document.getElementById('edit-vehicle-modal').classList.remove('active');
    });
    // Handle Add Client Submit
    document.getElementById('add-client-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const newCode = "CLIENT-CS-" + Math.floor(Date.now() / 1000).toString().substring(3);
        const name = document.getElementById('new-client-name').value;
        const type = document.getElementById('new-client-type').value;
        const contrib = document.getElementById('new-client-contrib').value;
        const docType = document.getElementById('new-client-doc-type').value;
        const docNum = document.getElementById('new-client-doc-num').value;
        const nit = document.getElementById('new-client-nit').value;
        const nrc = document.getElementById('new-client-nrc').value;
        const giro = document.getElementById('new-client-giro').value;
        const email = document.getElementById('new-client-email').value;
        const phone = document.getElementById('new-client-phone').value;
        const address = document.getElementById('new-client-address').value;
        const departamento = document.getElementById('new-client-departamento').value;
        const municipio = document.getElementById('new-client-municipio').value;
        
        // DTE & Credit settings
        const cat = document.getElementById('new-client-cat').value;
        const hasCredit = document.getElementById('new-client-has-credit').value;
        const ret = parseFloat(document.getElementById('new-client-ret').value || 0);
        const perc = parseFloat(document.getElementById('new-client-perc').value || 0);
        const creditLimit = parseFloat(document.getElementById('new-client-credit-limit').value || 0);
        const creditDays = parseInt(document.getElementById('new-client-credit-days').value || 30);
        
        const newClient = {
            Codigo_Cliente: newCode,
            Nombre: name.toUpperCase(),
            "Tipo Cliente": type,
            "Contribuyente?": contrib,
            "Tipo Doc": type === 'JURIDICA' ? '' : docType,
            "Num Doc": type === 'JURIDICA' ? '' : docNum,
            NIT: nit,
            NRC: nrc,
            Giro: giro,
            Correo: email,
            "Telefono 1 ": phone,
            Direccion: address,
            Departamento: departamento,
            Municipio: municipio,
            "Categoría Contribuyente": cat,
            "Credito?": hasCredit,
            AplicaRetencion: ret,
            AplicaPercepcion: perc,
            "Monto Credito": creditLimit,
            "Plazo Credito Días": creditDays,
            "% Impuesto": 0.13,
            Usuario: getActiveUser() ? getActiveUser().Tecnico_ID : ''
        };
        
        db.clientes.unshift(newClient);
        saveDatabase(db);
        showToast("Cliente registrado correctamente", "success");
        document.getElementById('add-client-modal').classList.remove('active');
        document.getElementById('add-client-form').reset();
        document.getElementById('credit-fields-row').style.display = 'none'; // hide credit inputs again
        populateClientsList();
    });

    // Close/Cancel Edit Client Modal
    if (document.getElementById('close-edit-client-modal')) {
        document.getElementById('close-edit-client-modal').addEventListener('click', () => {
            document.getElementById('edit-client-modal').classList.remove('active');
        });
    }
    if (document.getElementById('cancel-edit-client')) {
        document.getElementById('cancel-edit-client').addEventListener('click', () => {
            document.getElementById('edit-client-modal').classList.remove('active');
        });
    }
    // Handle Edit Client Submit
    if (document.getElementById('edit-client-form')) {
        document.getElementById('edit-client-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const code = document.getElementById('edit-client-code').value;
            const client = db.clientes.find(c => c.Codigo_Cliente === code);
            if (client) {
                client.Nombre = document.getElementById('edit-client-name').value.toUpperCase();
                client['Tipo Cliente'] = document.getElementById('edit-client-type').value;
                client['Contribuyente?'] = document.getElementById('edit-client-contrib').value;
                client['Tipo Doc'] = client['Tipo Cliente'] === 'JURIDICA' ? '' : document.getElementById('edit-client-doc-type').value;
                client['Num Doc'] = client['Tipo Cliente'] === 'JURIDICA' ? '' : document.getElementById('edit-client-doc-num').value;
                client.NIT = document.getElementById('edit-client-nit').value;
                client.NRC = document.getElementById('edit-client-nrc').value;
                client.Giro = document.getElementById('edit-client-giro').value;
                client['Categoría Contribuyente'] = document.getElementById('edit-client-cat').value;
                client['Credito?'] = document.getElementById('edit-client-has-credit').value;
                client.AplicaRetencion = parseFloat(document.getElementById('edit-client-ret').value || 0);
                client.AplicaPercepcion = parseFloat(document.getElementById('edit-client-perc').value || 0);
                client['Monto Credito'] = parseFloat(document.getElementById('edit-client-credit-limit').value || 0);
                client.Monto_Credito = client['Monto Credito'];
                client['Plazo Credito Días'] = parseInt(document.getElementById('edit-client-credit-days').value || 30);
                client.Correo = document.getElementById('edit-client-email').value;
                client['Telefono 1 '] = document.getElementById('edit-client-phone').value;
                client.Direccion = document.getElementById('edit-client-address').value;
                client.Departamento = document.getElementById('edit-client-departamento').value;
                client.Municipio = document.getElementById('edit-client-municipio').value;
                
                saveDatabase(db);
                showToast("Datos del cliente actualizados correctamente", "success");
                document.getElementById('edit-client-modal').classList.remove('active');
                
                // Refresh views
                showClientDetail(client);
                populateClientsList();
            }
        });
    }
    
    // Helper to auto-save brand & model if new
    function ensureBrandAndModelExist(marcaName, modeloName) {
        if (!marcaName) return;
        db.marcas_vehiculos = db.marcas_vehiculos || [];
        db.modelos_vehiculos = db.modelos_vehiculos || [];

        const normalizedMarca = marcaName.trim();
        let foundMarca = db.marcas_vehiculos.find(m => m.nombre.toLowerCase() === normalizedMarca.toLowerCase());
        if (!foundMarca) {
            foundMarca = {
                id: 'marca-' + normalizedMarca.toLowerCase().replace(/[^a-z0-9]/g, '-'),
                nombre: normalizedMarca,
                activa: true
            };
            db.marcas_vehiculos.push(foundMarca);
        }

        if (modeloName) {
            const normalizedModelo = modeloName.trim();
            const foundModelo = db.modelos_vehiculos.find(m => 
                (m.marca_id === foundMarca.id || m.marca_nombre?.toLowerCase() === foundMarca.nombre.toLowerCase()) && 
                m.nombre.toLowerCase() === normalizedModelo.toLowerCase()
            );
            if (!foundModelo) {
                db.modelos_vehiculos.push({
                    id: 'mod-' + Math.random().toString(36).substring(2, 9),
                    marca_id: foundMarca.id,
                    marca_nombre: foundMarca.nombre,
                    nombre: normalizedModelo
                });
            }
        }
    }

    // Scan circulation card (local OCR, images are discarded after reading)
    const scanBtn = document.getElementById('btn-scan-card');
    if (scanBtn) {
        scanBtn.addEventListener('click', async () => {
            const frontInput = document.getElementById('scan-card-front');
            const backInput = document.getElementById('scan-card-back');
            const status = document.getElementById('scan-card-status');
            const frontFile = frontInput.files[0];
            const backFile = backInput.files[0];
            if (!frontFile && !backFile) {
                status.textContent = 'Selecciona al menos una imagen.';
                return;
            }
            scanBtn.disabled = true;
            try {
                const r = await scanCirculationCards(frontFile, backFile, (msg) => { status.textContent = msg; });
                const map = {
                    placa: 'new-veh-placa', marca: 'new-veh-marca', modelo: 'new-veh-modelo',
                    year: 'new-veh-year', color: 'new-veh-color', motor: 'new-veh-motor', vin: 'new-veh-vin'
                };
                let filled = 0;
                Object.keys(map).forEach(k => {
                    if (r[k]) { document.getElementById(map[k]).value = r[k]; filled++; }
                });
                status.textContent = filled
                    ? `Se llenaron ${filled} campos. Revisa los datos antes de registrar.` + (r.warnings.length ? ' ' + r.warnings.join(' ') : '')
                    : 'No se pudo leer la tarjeta. Intenta con una foto más cercana, recta y sin reflejos.';
            } catch (err) {
                console.error('Error escaneando tarjeta:', err);
                status.textContent = 'No se pudo escanear: ' + (err.message || 'error desconocido');
            } finally {
                frontInput.value = '';
                backInput.value = '';
                scanBtn.disabled = false;
            }
        });
    }

    // Handle Add Vehicle Submit
    document.getElementById('add-vehicle-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const clientCode = document.getElementById('vehicle-client-code').value;
        const client = db.clientes.find(c => c.Codigo_Cliente === clientCode);
        const newVehId = "VEHICULO-CS-" + Math.floor(Date.now() / 1000).toString().substring(3);
        
        const placa = document.getElementById('new-veh-placa').value.toUpperCase();
        const marca = document.getElementById('new-veh-marca').value.trim();
        const modelo = document.getElementById('new-veh-modelo').value.trim();
        const year = document.getElementById('new-veh-year').value;
        const color = document.getElementById('new-veh-color').value.toUpperCase();
        const odo = document.getElementById('new-veh-odo').value;
        const motor = document.getElementById('new-veh-motor').value.toUpperCase();
        const vin = document.getElementById('new-veh-vin').value.toUpperCase();
        const equipo = document.getElementById('new-veh-equipo') ? document.getElementById('new-veh-equipo').value.trim().toUpperCase() : '';
        
        ensureBrandAndModelExist(marca, modelo);

        const newVehicle = {
            ID_Vehiculo: newVehId,
            Codigo_Cliente: clientCode,
            Nombre_Cliente: client.Nombre,
            Placas: placa,
            Marca: marca,
            Modelo: modelo,
            Año: year,
            Color: color,
            Odometro: odo,
            Nª_Motor: motor,
            Nª_VIN: vin,
            N_Equipo: equipo
        };
        
        db.vehiculos.unshift(newVehicle);
        saveDatabase(db);
        showToast("Vehículo agregado a la flota", "success");
        document.getElementById('add-vehicle-modal').classList.remove('active');
        document.getElementById('add-vehicle-form').reset();
        showClientDetail(client);
    });

    // Run initial loaders
    populateClientsList();

    // Populate Giros datalist dynamically
    let girosDatalist = document.getElementById('giros-list');
    if (!girosDatalist) {
        girosDatalist = document.createElement('datalist');
        girosDatalist.id = 'giros-list';
        document.body.appendChild(girosDatalist);
    }
    if (girosDatalist && typeof GIROS_CATALOG !== 'undefined') {
        girosDatalist.innerHTML = GIROS_CATALOG.map(g => `<option value="${g.codigo} - ${g.descripcion}"></option>`).join('');
    }

    // Toggle new client contributor fields dynamically
    const newClientContrib = document.getElementById('new-client-contrib');
    const newClientContribSec = document.getElementById('new-client-contrib-section');
    if (newClientContrib && newClientContribSec) {
        newClientContrib.addEventListener('change', (e) => {
            newClientContribSec.style.display = e.target.value === 'SI' ? 'block' : 'none';
        });
    }

    // Toggle edit client contributor fields dynamically
    const editClientContrib = document.getElementById('edit-client-contrib');
    const editClientContribSec = document.getElementById('edit-client-contrib-section');
    if (editClientContrib && editClientContribSec) {
        editClientContrib.addEventListener('change', (e) => {
            editClientContribSec.style.display = e.target.value === 'SI' ? 'block' : 'none';
        });
    }

    // Toggle new client credit fields dynamically
    const newClientHasCredit = document.getElementById('new-client-has-credit');
    const newCreditFieldsRow = document.getElementById('credit-fields-row');
    if (newClientHasCredit && newCreditFieldsRow) {
        newClientHasCredit.addEventListener('change', (e) => {
            const hasCredit = e.target.value === 'SI';
            newCreditFieldsRow.style.display = hasCredit ? 'flex' : 'none';
            if (!hasCredit) {
                document.getElementById('new-client-credit-limit').value = 0;
                document.getElementById('new-client-credit-days').value = 0;
            } else {
                document.getElementById('new-client-credit-limit').value = 500;
                document.getElementById('new-client-credit-days').value = 30;
            }
        });
    }

    // Toggle edit client credit fields dynamically
    const editClientHasCredit = document.getElementById('edit-client-has-credit');
    const editCreditFieldsRow = document.getElementById('edit-credit-fields-row');
    if (editClientHasCredit && editCreditFieldsRow) {
        editClientHasCredit.addEventListener('change', (e) => {
            const hasCredit = e.target.value === 'SI';
            editCreditFieldsRow.style.display = hasCredit ? 'flex' : 'none';
            if (!hasCredit) {
                document.getElementById('edit-client-credit-limit').value = 0;
                document.getElementById('edit-client-credit-days').value = 0;
            } else {
                document.getElementById('edit-client-credit-limit').value = 500;
                document.getElementById('edit-client-credit-days').value = 30;
            }
        });
    }
    const newClientType = document.getElementById('new-client-type');
    if (newClientType) {
        newClientType.addEventListener('change', () => {
            toggleClientDocSection('new-client-type', 'new-client-doc-section', 'new-client-doc-num');
        });
    }

    const editClientType = document.getElementById('edit-client-type');
    if (editClientType) {
        editClientType.addEventListener('change', () => {
            toggleClientDocSection('edit-client-type', 'edit-client-doc-section', 'edit-client-doc-num');
        });
    }
    
    // Handle Edit Vehicle Submit
    document.getElementById('edit-vehicle-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const vehicleId = document.getElementById('edit-veh-id').value;
        const vehicle = db.vehiculos.find(v => v.ID_Vehiculo === vehicleId || v.Placas === vehicleId);
        if (!vehicle) {
            showToast("Error: Vehículo no encontrado al guardar", "error");
            return;
        }
        
        const oldPlaca = vehicle.Placas;
        const newPlaca = document.getElementById('edit-veh-placa').value.toUpperCase().trim();
        const newMarca = document.getElementById('edit-veh-marca').value.trim();
        const newModelo = document.getElementById('edit-veh-modelo').value.trim();
        
        ensureBrandAndModelExist(newMarca, newModelo);

        vehicle.Placas = newPlaca;
        vehicle.Marca = newMarca;
        vehicle.Modelo = newModelo;
        vehicle.Año = document.getElementById('edit-veh-year').value;
        vehicle.Color = document.getElementById('edit-veh-color').value.toUpperCase().trim();
        vehicle.Odometro = document.getElementById('edit-veh-odo').value.trim();
        vehicle.Nª_Motor = document.getElementById('edit-veh-motor').value.toUpperCase().trim();
        vehicle.Nª_VIN = document.getElementById('edit-veh-vin').value.toUpperCase().trim();
        if (document.getElementById('edit-veh-equipo')) {
            vehicle.N_Equipo = document.getElementById('edit-veh-equipo').value.trim().toUpperCase();
        }
        
        // Update all budgets referencing this vehicle's old plate number
        if (oldPlaca !== newPlaca) {
            (db.presupuestos || []).forEach(p => {
                if (p.Placas === oldPlaca) {
                    p.Placas = newPlaca;
                }
            });
        }
        
        saveDatabase(db);
        showToast("Vehículo actualizado con éxito", "success");
        document.getElementById('edit-vehicle-modal').classList.remove('active');
        
        const client = db.clientes.find(c => c.Codigo_Cliente === vehicle.Codigo_Cliente);
        if (client) {
            showClientDetail(client);
        }
    });

    window.editVehicle = function(vehicleIdOrPlaca) {
        const vehicle = db.vehiculos.find(v => v.ID_Vehiculo === vehicleIdOrPlaca || v.Placas === vehicleIdOrPlaca);
        if (!vehicle) {
            showToast("Vehículo no encontrado", "error");
            return;
        }
        
        document.getElementById('edit-veh-id').value = vehicle.ID_Vehiculo || vehicle.Placas;
        document.getElementById('edit-veh-placa').value = vehicle.Placas || '';
        document.getElementById('edit-veh-year').value = vehicle.Año || '';
        document.getElementById('edit-veh-color').value = vehicle.Color || '';
        document.getElementById('edit-veh-odo').value = vehicle.Odometro || '';
        document.getElementById('edit-veh-motor').value = vehicle.Nª_Motor || '';
        document.getElementById('edit-veh-vin').value = vehicle.Nª_VIN || '';
        if (document.getElementById('edit-veh-equipo')) {
            document.getElementById('edit-veh-equipo').value = vehicle.N_Equipo || '';
        }
        
        setupMarcasModelosSelect('edit-veh-marca', 'edit-veh-modelo', vehicle.Marca || '', vehicle.Modelo || '');
        document.getElementById('edit-vehicle-modal').classList.add('active');
    };

    window.deleteVehicle = function(vehicleIdOrPlaca) {
        const vehicle = db.vehiculos.find(v => v.ID_Vehiculo === vehicleIdOrPlaca || v.Placas === vehicleIdOrPlaca);
        if (!vehicle) {
            showToast("Vehículo no encontrado", "error");
            return;
        }
        
        if (confirm(`¿Estás seguro de que deseas eliminar el vehículo con placas ${vehicle.Placas}? Esta acción no se puede deshacer.`)) {
            db.vehiculos = db.vehiculos.filter(v => v.ID_Vehiculo !== vehicle.ID_Vehiculo && v.Placas !== vehicle.Placas);
            saveDatabase(db);
            showToast("Vehículo eliminado de la flota", "success");
            
            const client = db.clientes.find(c => c.Codigo_Cliente === vehicle.Codigo_Cliente);
            if (client) {
                showClientDetail(client);
            }
        }
    };

    // Auto select client if parameter was passed
    if (queryParams.id) {
        const client = db.clientes.find(c => c.Codigo_Cliente === queryParams.id);
        if (client) {
            showClientDetail(client);
        }
    }
}

// 3. REVISION DE 21 PUNTOS VIEW


