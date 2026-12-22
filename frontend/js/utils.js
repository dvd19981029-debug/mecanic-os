/**
 * Mecanic OS - Utilities Module
 */

// Show Toast Alert
export function showToast(message, type = 'primary', duration = null) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconClass = 'fa-info-circle';
    if (type === 'success') iconClass = 'fa-circle-check';
    if (type === 'warning') iconClass = 'fa-triangle-exclamation';
    if (type === 'danger') iconClass = 'fa-circle-exclamation';
    
    const finalDuration = duration || (type === 'danger' ? 15000 : 4000);
    
    toast.innerHTML = `<i class="fa-solid ${iconClass}"></i><span>${message}</span>`;
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'toast-in 0.3s cubic-bezier(0.18, 0.89, 0.32, 1.28) reverse';
        setTimeout(() => toast.remove(), 300);
    }, finalDuration);
}

// Parse FacturaLlama / Ministerio de Hacienda (MH) Error Objects
export function parseDteError(errData) {
    if (!errData) return { title: 'Error de Transmisión', message: 'No se recibió respuesta del servidor DTE.', mhCode: '', mhStatus: '', observaciones: [] };
    if (typeof errData === 'string') return { title: 'Error de Transmisión', message: errData, mhCode: '', mhStatus: '', observaciones: [] };

    let message = '';
    let mhCode = '';
    let mhStatus = '';
    let observaciones = [];

    // Extract from mh object if present
    const mhData = errData.mh?.data || errData.data || errData;
    if (mhData && typeof mhData === 'object') {
        if (mhData.descripcionMsg) message = mhData.descripcionMsg;
        if (mhData.codigoMsg) mhCode = mhData.codigoMsg;
        if (mhData.estado) mhStatus = mhData.estado;
        if (Array.isArray(mhData.observaciones) && mhData.observaciones.length > 0) {
            observaciones = mhData.observaciones.map(o => typeof o === 'string' ? o : JSON.stringify(o));
        }
    }

    // Direct fallback fields
    if (!message) {
        message = errData.descripcionMsg || errData.message || errData.error || errData.descripcion || errData.details || errData.detalles || '';
    }

    // Deep search fallback if message is still empty
    if (!message && typeof errData === 'object') {
        const deepSearch = (obj) => {
            if (!obj) return null;
            if (typeof obj === 'string' && obj.length > 3) return obj;
            if (typeof obj === 'object') {
                for (const key of ['descripcionMsg', 'descripcion', 'message', 'error', 'detalles', 'details']) {
                    if (obj[key] && typeof obj[key] === 'string') return obj[key];
                }
                for (const k in obj) {
                    const res = deepSearch(obj[k]);
                    if (res) return res;
                }
            }
            return null;
        };
        message = deepSearch(errData) || 'Error al emitir DTE en Hacienda';
    }

    return {
        title: mhStatus ? `DTE ${mhStatus}` : 'Rechazo / Error en DTE',
        message: message || 'Error al emitir DTE en Hacienda',
        mhCode: mhCode || '',
        mhStatus: mhStatus || 'RECHAZADO',
        observaciones: observaciones
    };
}

// Display Interactive Modal for DTE Rejections / Errors
export function showDteErrorModal(errData) {
    const errInfo = parseDteError(errData);
    
    // Remove existing modal if open
    const existingModal = document.getElementById('dte-error-modal');
    if (existingModal) existingModal.remove();

    const modalId = 'dte-error-modal';
    const modalHtml = `
        <div class="modal" id="${modalId}" style="display:flex; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.75); z-index:99999; justify-content:center; align-items:center; backdrop-filter:blur(4px);">
            <div class="modal-content glass-card" style="max-width:520px; width:92%; padding:1.75rem; border:1px solid #ef4444; border-radius:12px; background:#111827; box-shadow:0 20px 50px rgba(239,68,68,0.25); color:#f9fafb;">
                <div style="display:flex; align-items:flex-start; gap:1rem; border-bottom:1px solid rgba(239,68,68,0.3); padding-bottom:1rem; margin-bottom:1.25rem;">
                    <div style="width:48px; height:48px; border-radius:50%; background:rgba(239,68,68,0.2); display:flex; justify-content:center; align-items:center; color:#ef4444; font-size:1.5rem; flex-shrink:0;">
                        <i class="fa-solid fa-triangle-exclamation"></i>
                    </div>
                    <div style="flex:1;">
                        <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                            <h3 style="margin:0; font-size:1.15rem; color:#f87171; font-weight:800;">${escapeHtml(errInfo.title)}</h3>
                            ${errInfo.mhCode ? `<span style="background:rgba(239,68,68,0.3); color:#fca5a5; font-size:0.75rem; padding:0.15rem 0.5rem; border-radius:4px; font-weight:700;">Código MH: ${escapeHtml(errInfo.mhCode)}</span>` : ''}
                        </div>
                        <p style="margin:0.25rem 0 0 0; font-size:0.8rem; color:#9ca3af;">El Ministerio de Hacienda rechazó la emisión del documento electrónico.</p>
                    </div>
                    <button id="btn-close-dte-err-x" style="background:none; border:none; color:#9ca3af; font-size:1.5rem; cursor:pointer; padding:0; line-height:1;">&times;</button>
                </div>

                <div style="margin-bottom:1.25rem;">
                    <label style="display:block; font-size:0.75rem; text-transform:uppercase; color:#fca5a5; font-weight:700; margin-bottom:0.4rem;">Motivo del Rechazo / Mensaje Oficial de MH:</label>
                    <div style="background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.4); border-radius:8px; padding:1rem; color:#fecdd3; font-weight:600; font-size:0.95rem; line-height:1.4; word-break:break-word;">
                        <i class="fa-solid fa-circle-xmark" style="color:#ef4444; margin-right:0.4rem;"></i>
                        ${escapeHtml(errInfo.message)}
                    </div>
                </div>

                ${errInfo.observaciones.length > 0 ? `
                <div style="margin-bottom:1.25rem;">
                    <label style="display:block; font-size:0.75rem; text-transform:uppercase; color:#9ca3af; font-weight:700; margin-bottom:0.4rem;">Observaciones Específicas de Validación:</label>
                    <div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.1); border-radius:8px; padding:0.75rem 1rem; max-height:120px; overflow-y:auto; font-size:0.82rem; color:#d1d5db; line-height:1.5;">
                        ${errInfo.observaciones.map(obs => `<div>• ${escapeHtml(obs)}</div>`).join('')}
                    </div>
                </div>
                ` : ''}

                <div style="display:flex; justify-content:flex-end; border-top:1px solid rgba(255,255,255,0.1); padding-top:1rem; margin-top:1rem;">
                    <button id="btn-close-dte-err-btn" class="btn btn-primary" style="background:#ef4444; border:none; padding:0.6rem 1.5rem; font-weight:700; color:#fff; border-radius:6px; cursor:pointer;">
                        <i class="fa-solid fa-check"></i> Entendido / Corregir
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const closeModal = () => {
        const m = document.getElementById(modalId);
        if (m) m.remove();
    };

    document.getElementById('btn-close-dte-err-x')?.addEventListener('click', closeModal);
    document.getElementById('btn-close-dte-err-btn')?.addEventListener('click', closeModal);

    showToast(`Rechazo MH: ${errInfo.message}`, "danger", 15000);
}

// Escape HTML for security
export function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    if (typeof str !== 'string') str = String(str);
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Hash password with SHA-256
export async function hashPassword(password) {
    if (!password) return '';
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Derives a cryptographic key from a password string using PBKDF2
async function deriveKey(password, salt) {
    const encoder = new TextEncoder();
    const passwordKey = await crypto.subtle.importKey(
        'raw',
        encoder.encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveKey']
    );
    return await crypto.subtle.deriveKey(
        {
            name: 'PBKDF2',
            salt: salt,
            iterations: 100000,
            hash: 'SHA-256'
        },
        passwordKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    );
}

// Encrypt string with AES-256-GCM (asynchronous)
export async function encryptString(str, key) {
    if (!key) return str;
    try {
        const encoder = new TextEncoder();
        const data = encoder.encode(str);
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        
        const cryptoKey = await deriveKey(key, salt);
        const encrypted = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv: iv },
            cryptoKey,
            data
        );
        
        const combined = new Uint8Array(salt.length + iv.length + encrypted.byteLength);
        combined.set(salt, 0);
        combined.set(iv, salt.length);
        combined.set(new Uint8Array(encrypted), salt.length + iv.length);
        
        let binary = '';
        for (let i = 0; i < combined.length; i++) {
            binary += String.fromCharCode(combined[i]);
        }
        return btoa(binary);
    } catch (e) {
        console.error("Encryption error:", e);
        return str;
    }
}

// Decrypt string with AES-256-GCM (asynchronous)
export async function decryptString(str, key) {
    if (!key) return str;
    try {
        const binary = atob(str);
        const combined = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            combined[i] = binary.charCodeAt(i);
        }
        
        const salt = combined.slice(0, 16);
        const iv = combined.slice(16, 28);
        const encrypted = combined.slice(28);
        
        const cryptoKey = await deriveKey(key, salt);
        const decrypted = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: iv },
            cryptoKey,
            encrypted
        );
        
        const decoder = new TextDecoder();
        return decoder.decode(decrypted);
    } catch (e) {
        console.error("Decryption error:", e);
        return str;
    }
}

// Sanitize Backend URL
export function sanitizeBackendUrl(url) {
    if (!url) return '';
    let clean = url.trim();
    if (clean.endsWith('/')) {
        clean = clean.slice(0, -1);
    }
    if (clean.endsWith('/api/dte/test-connection')) {
        clean = clean.slice(0, -24);
    }
    if (clean.endsWith('/api/dte/invalidate')) {
        clean = clean.slice(0, -19);
    }
    if (clean.endsWith('/api/dte/retrieve')) {
        clean = clean.slice(0, -17);
    }
    if (clean.endsWith('/api/dte')) {
        clean = clean.slice(0, -8);
    }
    if (clean.endsWith('/api')) {
        clean = clean.slice(0, -4);
    }
    if (clean.endsWith('/')) {
        clean = clean.slice(0, -1);
    }
    return clean;
}

// Get Backend URL
export function getBackendUrl(db) {
    const config = db || (typeof window.getDatabase === 'function' ? window.getDatabase() : null);
    let url = (config && config.saas_config && config.saas_config.backendUrl) || '';
    if (!url && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
        return 'http://localhost:3005';
    }
    return sanitizeBackendUrl(url);
}

// Export report data to Excel natively in the browser (100% Client-Side & Offline Compatible)
export function downloadExcelReport(filename, jsonData) {
    try {
        if (!jsonData || !Array.isArray(jsonData) || jsonData.length === 0) {
            showToast("No hay datos disponibles para exportar", "warning");
            return;
        }

        showToast("Generando reporte para Excel...", "info");

        if (typeof XLSX !== 'undefined') {
            const processedData = jsonData.map(row => {
                const newRow = {};
                for (let key in row) {
                    let val = row[key];
                    if (typeof val === 'string' && key.includes('($)')) {
                        const parsed = parseFloat(val);
                        if (!isNaN(parsed)) {
                            val = parsed;
                        }
                    }
                    newRow[key] = val;
                }
                return newRow;
            });

            const worksheet = XLSX.utils.json_to_sheet(processedData);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "Reporte");
            
            let cleanFilename = filename || 'Reporte';
            cleanFilename = cleanFilename.replace(/\.xlsx$/i, '').replace(/\.xls$/i, '').replace(/\.csv$/i, '');
            
            XLSX.writeFile(workbook, cleanFilename + '.xlsx');
            return;
        }

        console.warn("SheetJS (XLSX) no disponible. Usando fallback CSV.");
        const headers = Object.keys(jsonData[0]);
        let csvContent = headers.join(",") + "\n";
        
        jsonData.forEach(row => {
            const rowValues = headers.map(h => {
                let cell = row[h] === null || row[h] === undefined ? "" : String(row[h]);
                cell = cell.replace(/"/g, '""');
                return `"${cell}"`;
            });
            csvContent += rowValues.join(",") + "\n";
        });

        const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        
        let cleanFilename = filename || 'Reporte';
        cleanFilename = cleanFilename.replace(/\.xlsx$/i, '').replace(/\.xls$/i, '').replace(/\.csv$/i, '');
        a.download = cleanFilename + '.csv';
        
        document.body.appendChild(a);
        a.click();
        
        setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        }, 100);
        
    } catch (err) {
        console.error("Error exporting to Excel:", err);
        showToast("Error al exportar: " + err.message, "danger");
    }
}


// Tagged template literal for secure HTML escaping to prevent XSS
export class SafeString {
    constructor(val) {
        this.val = val instanceof SafeString ? val.val : String(val);
    }
    toString() {
        return this.val;
    }
    valueOf() {
        return this.val;
    }
    [Symbol.toPrimitive](hint) {
        return this.val;
    }
}

export function safe(val) {

    return new SafeString(val);
}

export function html(strings, ...values) {
    let result = strings[0];
    for (let i = 0; i < values.length; i++) {
        let val = values[i] === null || values[i] === undefined ? '' : values[i];
        if (Array.isArray(val)) {
            val = val.map(item => item instanceof SafeString ? item.toString() : escapeHtml(item)).join('');
            result += val + strings[i + 1];
        } else if (val instanceof SafeString) {
            result += val.toString() + strings[i + 1];
        } else {
            result += escapeHtml(val) + strings[i + 1];
        }
    }
    return new SafeString(result);
}

export function saveDteLogToFirestore(action, workshopId, docType, requestPayload, responseStatus, responseBody, endpoint) {
    if (typeof dbFirestore === 'undefined' || !dbFirestore) {
        console.warn("Firestore is not initialized on the frontend. Log not saved.");
        return;
    }
    
    let parsedResBody = responseBody;
    if (typeof responseBody === 'string') {
        try {
            parsedResBody = JSON.parse(responseBody);
        } catch (e) {
            // keep as string
        }
    }
    
    dbFirestore.collection('dte_api_logs').add({
        action: action || 'DTE',
        workshopId: workshopId || 'desconocido',
        docType: docType || 'desconocido',
        endpoint: endpoint || '',
        requestPayload: requestPayload || null,
        responseStatus: responseStatus || 0,
        responseBody: parsedResBody || null,
        timestamp: new Date().toISOString()
    })
    .then(() => console.log("DTE log written to Firestore successfully from frontend"))
    .catch(err => console.error("Error writing DTE log to Firestore:", err));
}

// Flexible Search Helpers (Accents, Punctuation, Multi-token, Compact match)
export function normalizeSearchText(str) {
    return (str || '')
        .toString()
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/['"`\u2019\u2018\-_/\\.,;:()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function matchesSearchQuery(target, query) {
    if (!query || !query.trim()) return true;
    if (!target) return false;
    const normTarget = normalizeSearchText(target);
    const compactTarget = normTarget.replace(/\s+/g, '');
    const normQuery = normalizeSearchText(query);
    const compactQuery = normQuery.replace(/\s+/g, '');

    if (!normQuery) return true;
    if (compactTarget.includes(compactQuery)) return true;

    const tokens = normQuery.split(' ').filter(t => t.length > 0);
    return tokens.every(token => normTarget.includes(token));
}

export function matchesMultiFieldSearch(fields, query) {
    if (!query || !query.trim()) return true;
    if (!Array.isArray(fields)) return matchesSearchQuery(fields, query);
    const combined = fields.filter(Boolean).join(' ');
    return matchesSearchQuery(combined, query);
}

// Make a select element searchable with autocomplete input
export function makeSelectSearchable(selectId, placeholderText) {
    const originalSelect = document.getElementById(selectId);
    if (!originalSelect) return null;

    // Prevent global clay-select enhancer from wrapping searchable selects
    originalSelect.dataset.claySelectSkip = '1';
    if (typeof originalSelect._clayDestroy === 'function') {
        originalSelect._clayDestroy();
    }
    
    // Hide original select
    originalSelect.style.display = 'none';
    if (originalSelect.required) {
        originalSelect.required = false;
        originalSelect.dataset.wasRequired = 'true';
    }
    
    // Create container
    const container = document.createElement('div');
    container.className = 'searchable-select-container';

    // Create text input
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'searchable-select-input';
    input.placeholder = placeholderText;
    input.autocomplete = 'off';
    if (originalSelect.dataset.wasRequired === 'true') {
        input.required = true;
    }

    // Set initial value
    const selectedIdx = originalSelect.selectedIndex;
    if (selectedIdx >= 0 && originalSelect.options[selectedIdx].value !== '') {
        input.value = originalSelect.options[selectedIdx].text;
    } else {
        input.value = '';
    }

    // Chevron icon
    const chevron = document.createElement('i');
    chevron.className = 'fa-solid fa-chevron-down searchable-select-chevron';
    chevron.setAttribute('aria-hidden', 'true');

    // Dropdown list
    const dropdown = document.createElement('div');
    dropdown.className = 'searchable-select-dropdown';
    dropdown.setAttribute('role', 'listbox');
    dropdown.style.display = 'none';

    container.appendChild(input);
    container.appendChild(chevron);
    container.appendChild(dropdown);

    // Insert container after original select
    originalSelect.parentNode.insertBefore(container, originalSelect.nextSibling);

    function positionSearchableDropdown() {
        if (dropdown.style.display === 'none') return;
        const rect = input.getBoundingClientRect();
        const margin = 12;
        const gap = 6;
        const width = Math.min(Math.max(rect.width, 220), window.innerWidth - margin * 2);
        let left = rect.left;
        if (left + width > window.innerWidth - margin) {
            left = Math.max(margin, window.innerWidth - margin - width);
        }
        const spaceBelow = window.innerHeight - rect.bottom - margin;
        const spaceAbove = rect.top - margin;
        const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
        const maxH = Math.max(120, Math.min(280, (openUp ? spaceAbove : spaceBelow) - gap));

        dropdown.style.position = 'fixed';
        dropdown.style.zIndex = '200000';
        dropdown.style.width = `${width}px`;
        dropdown.style.left = `${left}px`;
        dropdown.style.right = 'auto';
        dropdown.style.maxHeight = `${maxH}px`;
        const dh = Math.min(dropdown.offsetHeight || maxH, maxH);
        dropdown.style.top = openUp
            ? `${Math.max(margin, rect.top - gap - dh)}px`
            : `${Math.min(window.innerHeight - margin - 40, rect.bottom + gap)}px`;
    }

    function onWindowScrollOrResize(e) {
        if (e && e.target && (e.target === dropdown || dropdown.contains(e.target))) return;
        if (!document.body.contains(container)) {
            closeDropdown();
            return;
        }
        positionSearchableDropdown();
    }

    function openDropdown() {
        if (dropdown.parentNode !== document.body) {
            document.body.appendChild(dropdown);
        }
        dropdown.style.display = 'flex';
        container.classList.add('is-open');
        positionSearchableDropdown();
        window.addEventListener('scroll', onWindowScrollOrResize, true);
        window.addEventListener('resize', onWindowScrollOrResize);
    }

    function closeDropdown() {
        dropdown.style.display = 'none';
        container.classList.remove('is-open');
        if (dropdown.parentNode === document.body && document.body.contains(container)) {
            container.appendChild(dropdown);
        } else if (dropdown.parentNode === document.body) {
            dropdown.remove();
        }
        window.removeEventListener('scroll', onWindowScrollOrResize, true);
        window.removeEventListener('resize', onWindowScrollOrResize);
    }

    // Helper to render matching options
    function populateDropdown(filterText = '') {
        dropdown.innerHTML = '';
        const options = Array.from(originalSelect.options);

        // Filter out initial empty placeholder if we have search input
        const filtered = options.filter((opt, idx) => {
            if (idx === 0 && opt.value === '') return false;
            return matchesMultiFieldSearch([opt.textContent, opt.value], filterText);
        });

        if (filtered.length === 0) {
            dropdown.innerHTML = '<div class="searchable-select-empty">Sin resultados</div>';
            return;
        }

        const maxOptions = filterText.trim() ? 200 : 100;
        const toShow = filtered.slice(0, maxOptions);
        const currentValue = originalSelect.value;

        toShow.forEach(opt => {
            const item = document.createElement('div');
            item.className = 'searchable-select-item';
            item.setAttribute('role', 'option');
            if (opt.value === currentValue && currentValue !== '') {
                item.classList.add('is-selected');
                item.setAttribute('aria-selected', 'true');
            }

            const labelSpan = document.createElement('span');
            labelSpan.className = 'searchable-select-item-label';
            labelSpan.textContent = opt.textContent;
            item.appendChild(labelSpan);

            if (opt.value === currentValue && currentValue !== '') {
                const checkIcon = document.createElement('i');
                checkIcon.className = 'fa-solid fa-check searchable-select-check';
                checkIcon.setAttribute('aria-hidden', 'true');
                item.appendChild(checkIcon);
            }

            item.addEventListener('click', () => {
                input.value = opt.textContent;
                originalSelect.value = opt.value;
                originalSelect.dispatchEvent(new Event('change'));
                closeDropdown();
            });
            dropdown.appendChild(item);
        });

        if (filtered.length > maxOptions) {
            const more = document.createElement('div');
            more.className = 'searchable-select-more';
            more.textContent = `Mostrando ${maxOptions} de ${filtered.length}. Escribe para filtrar...`;
            dropdown.appendChild(more);
        }
    }

    // Open on focus/click
    input.addEventListener('focus', () => {
        if (originalSelect.disabled) return;
        populateDropdown(''); // Show all options initially on focus
        openDropdown();
        setTimeout(() => input.select(), 50); // Highlight text to allow immediate typing
    });

    // Keyboard navigation
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeDropdown();
            input.blur();
            const curIdx = originalSelect.selectedIndex;
            if (curIdx >= 0 && originalSelect.options[curIdx].value !== '') {
                input.value = originalSelect.options[curIdx].text;
            } else {
                input.value = '';
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const firstItem = dropdown.querySelector('.searchable-select-item');
            if (firstItem) {
                firstItem.click();
            } else {
                closeDropdown();
            }
            input.blur();
        }
    });

    // Close when clicking outside
    document.addEventListener('click', (e) => {
        if (!container.contains(e.target) && !dropdown.contains(e.target)) {
            closeDropdown();
            // Restore correct value text if invalid
            const curIdx = originalSelect.selectedIndex;
            if (curIdx >= 0 && originalSelect.options[curIdx].value !== '') {
                input.value = originalSelect.options[curIdx].text;
            } else {
                input.value = '';
            }
        }
    });
    
    // Filter on type
    input.addEventListener('input', () => {
        populateDropdown(input.value);
    });
    
    // Sync disabled and changed state from original select
    const observer = new MutationObserver(() => {
        input.disabled = originalSelect.disabled;
        if (originalSelect.disabled) {
            input.style.opacity = '0.5';
            input.value = '';
        } else {
            input.style.opacity = '1';
            const curIdx = originalSelect.selectedIndex;
            if (curIdx >= 0 && originalSelect.options[curIdx].value !== '') {
                input.value = originalSelect.options[curIdx].text;
            } else {
                input.value = '';
            }
        }
    });
    observer.observe(originalSelect, { attributes: true, attributeFilter: ['disabled'] });
    
    // Also listen to options additions/deletions (childList)
    const optionsObserver = new MutationObserver(() => {
        const curIdx = originalSelect.selectedIndex;
        if (curIdx >= 0 && originalSelect.options[curIdx].value !== '') {
            input.value = originalSelect.options[curIdx].text;
        } else {
            input.value = '';
        }
    });
    optionsObserver.observe(originalSelect, { childList: true });
    
    // Listen to manual changes of selection value
    originalSelect.addEventListener('change', () => {
        const curIdx = originalSelect.selectedIndex;
        if (curIdx >= 0 && originalSelect.options[curIdx].value !== '') {
            input.value = originalSelect.options[curIdx].text;
        } else {
            input.value = '';
        }
    });
    
    // Initial sync
    input.disabled = originalSelect.disabled;
    if (originalSelect.disabled) {
        input.style.opacity = '0.5';
    }
    
    return container;
}

/**
 * Concatena el nombre del producto según la fórmula oficial de AppSheet:
 * [Descripcion] & " " & [Barra] & " " & [Aplicación]
 */
export function getNombreProducto(p) {
    if (!p) return '';
    if (typeof p === 'string') return p;
    const desc = (p.Descripcion || '').trim();
    const barra = (p.Barra || '').trim();
    const aplicacion = (p['Aplicación'] || '').trim();
    const parts = [];
    if (desc) parts.push(desc);
    if (barra) parts.push(barra);
    if (aplicacion) parts.push(aplicacion);
    return parts.join(' ').replace(/\s+/g, ' ').trim() || desc || p['ID_ Producto'] || '';
}

// =========================================================================
// GLOBAL CLAYMORPHISM SELECT ENHANCER (Cross-browser: Safari, Chrome, etc.)
// =========================================================================
let _claySelectEnhancerStarted = false;
let _claySelectIdCounter = 0;
let _activeClayClose = null;

function _shouldSkipClaySelect(select) {
    if (!select || select.tagName !== 'SELECT') return true;
    if (select.dataset.claySelectEnhanced === '1') return true;
    if (select.dataset.claySelectSkip === '1') return true;
    if (select.dataset.nativeSelect === 'true') return true;
    if (select.multiple || (select.size && select.size > 1)) return true;
    if (select.closest('.searchable-select-container')) return true;
    const next = select.nextElementSibling;
    if (next && next.classList && next.classList.contains('searchable-select-container')) return true;
    if (select.style.display === 'none' || select.hasAttribute('hidden')) return true;
    return false;
}

export function enhanceClaySelect(select) {
    if (typeof document === 'undefined' || _shouldSkipClaySelect(select)) return null;

    select.dataset.claySelectEnhanced = '1';
    const uid = ++_claySelectIdCounter;
    const menuId = `clay-select-menu-${uid}`;

    const wrapper = document.createElement('div');
    wrapper.className = 'clay-select-wrapper';
    if (
        select.closest('.form-group') ||
        select.closest('.clay-field') ||
        select.classList.contains('form-control') ||
        select.style.width === '100%'
    ) {
        wrapper.classList.add('is-full-width');
    }

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'clay-select-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', menuId);

    const labelSpan = document.createElement('span');
    labelSpan.className = 'clay-select-trigger-label';

    const chevron = document.createElement('span');
    chevron.className = 'clay-select-trigger-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;

    trigger.appendChild(labelSpan);
    trigger.appendChild(chevron);
    wrapper.appendChild(trigger);

    // Preserve native select for forms, validation, IDs, and event listeners
    select.classList.add('clay-select-native-hidden');
    select.setAttribute('tabindex', '-1');
    select.setAttribute('aria-hidden', 'true');
    select.parentNode.insertBefore(wrapper, select.nextSibling);

    let menu = null;
    let isOpen = false;
    let focusedIndex = -1;
    let typeaheadBuffer = '';
    let typeaheadTimer = null;

    function syncTrigger() {
        const idx = select.selectedIndex;
        const opt = idx >= 0 ? select.options[idx] : null;
        const text = opt ? (opt.textContent || '').trim() : '';
        labelSpan.textContent = text || 'Seleccionar...';
        trigger.classList.toggle('is-placeholder', !opt || opt.value === '');
        trigger.disabled = !!select.disabled;
        wrapper.classList.toggle('is-disabled', !!select.disabled);

        // Mirror explicit display:none / hidden changes made by view scripts
        const hiddenByScript = select.style.display === 'none' || select.hasAttribute('hidden');
        wrapper.style.display = hiddenByScript ? 'none' : '';
    }

    function positionMenu() {
        if (!menu || !isOpen) return;
        const rect = trigger.getBoundingClientRect();
        const viewportH = window.innerHeight;
        const viewportW = window.innerWidth;
        const gap = 6;
        const margin = 12;

        const minW = Math.max(rect.width, 180);
        const maxW = Math.min(viewportW - margin * 2, Math.max(minW, 380));
        menu.style.minWidth = `${Math.min(minW, maxW)}px`;
        menu.style.maxWidth = `${maxW}px`;

        const spaceBelow = viewportH - rect.bottom - margin;
        const spaceAbove = rect.top - margin;
        const preferredMaxH = 280;

        let openUp = false;
        let maxH = preferredMaxH;
        if (spaceBelow < 180 && spaceAbove > spaceBelow) {
            openUp = true;
            maxH = Math.max(120, Math.min(preferredMaxH, spaceAbove - gap));
        } else {
            maxH = Math.max(120, Math.min(preferredMaxH, spaceBelow - gap));
        }

        menu.style.maxHeight = `${maxH}px`;
        menu.classList.toggle('is-above', openUp);

        const menuRect = menu.getBoundingClientRect();
        let left = rect.left;
        if (left + menuRect.width > viewportW - margin) {
            left = Math.max(margin, viewportW - margin - menuRect.width);
        }
        menu.style.left = `${left}px`;

        if (openUp) {
            menu.style.top = `${Math.max(margin, rect.top - gap - Math.min(menuRect.height, maxH))}px`;
        } else {
            menu.style.top = `${Math.min(viewportH - margin - 40, rect.bottom + gap)}px`;
        }
    }

    function getOptionButtons() {
        if (!menu) return [];
        return Array.from(menu.querySelectorAll('.clay-select-option:not(:disabled)'));
    }

    function setFocusedOption(index) {
        const btns = getOptionButtons();
        if (!btns.length) return;
        const clamped = ((index % btns.length) + btns.length) % btns.length;
        btns.forEach((b, i) => b.classList.toggle('is-focused', i === clamped));
        focusedIndex = clamped;
        btns[clamped].scrollIntoView({ block: 'nearest' });
    }

    function selectOptionValue(value) {
        const changed = select.value !== value;
        select.value = value;
        syncTrigger();
        closeMenu(true);
        if (changed) {
            select.dispatchEvent(new Event('input', { bubbles: true }));
            select.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    function buildMenuItems() {
        if (!menu) return;
        menu.innerHTML = '';
        const currentValue = select.value;

        function appendOption(opt) {
            if (opt.hidden) return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'clay-select-option';
            btn.setAttribute('role', 'option');
            btn.disabled = !!opt.disabled;
            btn.dataset.value = opt.value;

            const isSelected = opt.selected || opt.value === currentValue;
            if (isSelected) {
                btn.classList.add('is-selected');
                btn.setAttribute('aria-selected', 'true');
            } else {
                btn.setAttribute('aria-selected', 'false');
            }

            const textSpan = document.createElement('span');
            textSpan.className = 'clay-select-option-label';
            textSpan.textContent = (opt.textContent || '').trim();
            btn.appendChild(textSpan);

            if (isSelected) {
                const check = document.createElement('span');
                check.className = 'clay-select-option-check';
                check.setAttribute('aria-hidden', 'true');
                check.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
                btn.appendChild(check);
            }

            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!btn.disabled) selectOptionValue(opt.value);
            });
            menu.appendChild(btn);
        }

        Array.from(select.children).forEach(child => {
            if (child.tagName === 'OPTGROUP') {
                const groupLabel = document.createElement('div');
                groupLabel.className = 'clay-select-group-label';
                groupLabel.textContent = child.label || '';
                menu.appendChild(groupLabel);
                Array.from(child.children).forEach(opt => {
                    if (opt.tagName === 'OPTION') appendOption(opt);
                });
            } else if (child.tagName === 'OPTION') {
                appendOption(child);
            }
        });

        if (!menu.children.length) {
            const empty = document.createElement('div');
            empty.className = 'clay-select-empty';
            empty.textContent = 'Sin opciones disponibles';
            menu.appendChild(empty);
        }
    }

    function onDocumentPointerDown(e) {
        if (!wrapper.contains(e.target) && (!menu || !menu.contains(e.target))) {
            closeMenu(false);
        }
    }

    function onWindowScroll(e) {
        if (menu && e.target && (e.target === menu || menu.contains(e.target))) return;
        positionMenu();
    }

    function onWindowResize() {
        positionMenu();
    }

    function onHashChange() {
        closeMenu(false);
    }

    function closeMenu(returnFocus) {
        if (!isOpen) return;
        isOpen = false;
        focusedIndex = -1;
        wrapper.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
        if (menu && menu.parentNode) {
            menu.parentNode.removeChild(menu);
        }
        menu = null;
        if (_activeClayClose === closeMenu) {
            _activeClayClose = null;
        }
        document.removeEventListener('pointerdown', onDocumentPointerDown, true);
        window.removeEventListener('scroll', onWindowScroll, true);
        window.removeEventListener('resize', onWindowResize);
        window.removeEventListener('hashchange', onHashChange);
        if (returnFocus && document.body.contains(trigger)) {
            trigger.focus();
        }
    }

    function openMenu() {
        if (isOpen || select.disabled) return;
        if (_activeClayClose && _activeClayClose !== closeMenu) {
            _activeClayClose(false);
        }
        isOpen = true;
        _activeClayClose = closeMenu;
        wrapper.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');

        menu = document.createElement('div');
        menu.id = menuId;
        menu.className = 'clay-select-menu';
        menu.setAttribute('role', 'listbox');
        buildMenuItems();
        document.body.appendChild(menu);

        positionMenu();

        const btns = getOptionButtons();
        const selIdx = btns.findIndex(b => b.classList.contains('is-selected'));
        if (selIdx >= 0) {
            setFocusedOption(selIdx);
        } else if (btns.length > 0) {
            setFocusedOption(0);
        }

        document.addEventListener('pointerdown', onDocumentPointerDown, true);
        window.addEventListener('scroll', onWindowScroll, true);
        window.addEventListener('resize', onWindowResize);
        window.addEventListener('hashchange', onHashChange);
    }

    trigger.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isOpen) {
            closeMenu(false);
        } else {
            openMenu();
        }
    });

    trigger.addEventListener('keydown', (e) => {
        if (select.disabled) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!isOpen) {
                openMenu();
            } else {
                setFocusedOption(focusedIndex + (e.key === 'ArrowDown' ? 1 : -1));
            }
        } else if (e.key === 'Home' && isOpen) {
            e.preventDefault();
            setFocusedOption(0);
        } else if (e.key === 'End' && isOpen) {
            e.preventDefault();
            setFocusedOption(getOptionButtons().length - 1);
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!isOpen) {
                openMenu();
            } else {
                const btns = getOptionButtons();
                if (focusedIndex >= 0 && btns[focusedIndex]) {
                    selectOptionValue(btns[focusedIndex].dataset.value);
                } else {
                    closeMenu(true);
                }
            }
        } else if (e.key === 'Escape' && isOpen) {
            e.preventDefault();
            e.stopPropagation();
            closeMenu(true);
        } else if (e.key === 'Tab' && isOpen) {
            closeMenu(false);
        } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            // Typeahead search by typed letters
            typeaheadBuffer += e.key.toLowerCase();
            clearTimeout(typeaheadTimer);
            typeaheadTimer = setTimeout(() => { typeaheadBuffer = ''; }, 550);
            const opts = Array.from(select.options).filter(o => !o.disabled && !o.hidden);
            const match = opts.find(o => (o.textContent || '').trim().toLowerCase().startsWith(typeaheadBuffer));
            if (match) {
                if (isOpen) {
                    const btns = getOptionButtons();
                    const mIdx = btns.findIndex(b => b.dataset.value === match.value);
                    if (mIdx >= 0) setFocusedOption(mIdx);
                } else {
                    selectOptionValue(match.value);
                }
            }
        }
    });

    // Sync when native select changes programmatically or via user/form
    const onNativeChange = () => syncTrigger();
    const onNativeInvalid = () => {
        trigger.classList.add('is-invalid');
        trigger.focus();
    };
    select.addEventListener('change', onNativeChange);
    select.addEventListener('invalid', onNativeInvalid);

    const onFormReset = () => requestAnimationFrame(syncTrigger);
    const parentForm = select.form;
    if (parentForm) {
        parentForm.addEventListener('reset', onFormReset);
    }

    // Intercept programmatic select.value = ... and select.selectedIndex = ...
    const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    const idxDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
    if (valueDesc && valueDesc.configurable) {
        Object.defineProperty(select, 'value', {
            configurable: true,
            get() { return valueDesc.get.call(this); },
            set(v) {
                valueDesc.set.call(this, v);
                trigger.classList.remove('is-invalid');
                syncTrigger();
            }
        });
    }
    if (idxDesc && idxDesc.configurable) {
        Object.defineProperty(select, 'selectedIndex', {
            configurable: true,
            get() { return idxDesc.get.call(this); },
            set(v) {
                idxDesc.set.call(this, v);
                trigger.classList.remove('is-invalid');
                syncTrigger();
            }
        });
    }

    // Observe dynamic option changes (e.g., Departamento -> Municipio) and disabled/style attributes
    const selectObserver = new MutationObserver(() => {
        syncTrigger();
        if (isOpen) {
            buildMenuItems();
            positionMenu();
        }
    });
    selectObserver.observe(select, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['disabled', 'style', 'hidden', 'class']
    });

    // Clean teardown helper (used if makeSelectSearchable takes over)
    select._clayDestroy = () => {
        closeMenu(false);
        selectObserver.disconnect();
        select.removeEventListener('change', onNativeChange);
        select.removeEventListener('invalid', onNativeInvalid);
        if (parentForm) parentForm.removeEventListener('reset', onFormReset);
        delete select.value;
        delete select.selectedIndex;
        select.classList.remove('clay-select-native-hidden');
        select.removeAttribute('tabindex');
        select.removeAttribute('aria-hidden');
        delete select.dataset.claySelectEnhanced;
        delete select._clayDestroy;
        if (wrapper.parentNode) wrapper.parentNode.removeChild(wrapper);
    };

    syncTrigger();
    return wrapper;
}

export function initClaySelectEnhancer() {
    if (typeof document === 'undefined' || _claySelectEnhancerStarted) return;
    _claySelectEnhancerStarted = true;

    const scan = (root) => {
        if (!root || root.nodeType !== 1) return;
        if (root.tagName === 'SELECT') {
            enhanceClaySelect(root);
            return;
        }
        const selects = root.querySelectorAll('select');
        for (let i = 0; i < selects.length; i++) {
            enhanceClaySelect(selects[i]);
        }
    };

    scan(document.body);

    const domObserver = new MutationObserver((mutations) => {
        for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            if (m.type === 'childList') {
                for (let j = 0; j < m.addedNodes.length; j++) {
                    const node = m.addedNodes[j];
                    if (node.nodeType === 1) scan(node);
                }
            } else if (m.type === 'attributes' && m.target && m.target.tagName === 'SELECT') {
                enhanceClaySelect(m.target);
            }
        }
    });

    domObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'hidden']
    });
}
