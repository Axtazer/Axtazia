'use strict';

// Délai max d'un appel à une API externe. Discord laisse 15 min pour éditer une réponse différée,
// mais l'utilisateur attend : au-delà de quelques secondes, on préfère afficher une erreur.
const DEFAULT_TIMEOUT_MS = 8000;

/**
 * fetch() avec un timeout (AbortSignal.timeout).
 * @param {string|URL} url
 * @param {RequestInit} [options]
 * @param {number} [timeoutMs]
 * @returns {Promise<Response>}
 */
function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
    return fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
}

module.exports = { fetchWithTimeout, DEFAULT_TIMEOUT_MS };
