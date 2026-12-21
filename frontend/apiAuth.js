/**
 * Mecanic OS - Autenticacion de llamadas al backend propio.
 * Agrega el token de la sesion de Firebase (Authorization: Bearer) a las peticiones /api/dte, /api/wompi y /api/export.
 * Asi el servidor solo atiende a usuarios con sesion iniciada.
 */
(function () {
    const originalFetch = window.fetch.bind(window);
    const OWN_API = /^https?:\/\/[^/]+\/api\/(dte|wompi|export)(\/|$|\?)/i;

    window.fetch = async function (input, init) {
        try {
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            if (OWN_API.test(url) && typeof firebase !== 'undefined' && firebase.apps && firebase.apps.length > 0) {
                const user = firebase.auth().currentUser;
                if (user) {
                    const token = await user.getIdToken();
                    const headers = new Headers((init && init.headers) || (input && input.headers) || {});
                    if (!headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
                    init = Object.assign({}, init, { headers });
                }
            }
        } catch (e) {
            // Si no se puede obtener el token, la peticion sale igual (el servidor decidira)
        }
        return originalFetch(input, init);
    };
})();
