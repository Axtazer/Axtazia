'use strict';

const { fetchWithTimeout } = require('../utils/http');
const { version } = require('../../package.json');

const PROMETHEUS_URL = process.env.PROMETHEUS_URL || 'http://vmsingle-victoria-metrics-k8s-stack.monitoring.svc.cluster.local:8428';
// Requête PromQL de l'heure de démarrage du nœud. Avec plusieurs nœuds, la restreindre à un seul,
// ex: node_boot_time_seconds{instance="harkesh:9100"}
const UPTIME_QUERY = process.env.PROMETHEUS_UPTIME_QUERY || 'node_boot_time_seconds';

/**
 * Formate une durée en secondes en chaîne courte (ex: 93132 -> "1d 1h 52m").
 * @param {number} totalSeconds
 * @returns {string}
 */
function formatUptime(totalSeconds) {
    const seconds = Math.max(0, Math.floor(totalSeconds));
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    const parts = [];
    if (days) parts.push(`${days}d`);
    if (days || hours) parts.push(`${hours}h`);
    parts.push(`${minutes}m`);

    return parts.join(' ');
}

/**
 * Récupère l'uptime du node (en secondes) via Prometheus (node_boot_time_seconds).
 * @returns {Promise<number>}
 */
async function fetchServerUptimeSeconds() {
    const url = new URL('/api/v1/query', PROMETHEUS_URL);
    url.searchParams.set('query', UPTIME_QUERY);

    const res = await fetchWithTimeout(url);

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Échec de la requête Prometheus (${res.status}): ${text}`);
    }

    const data = await res.json();
    const results = data.data?.result || [];

    if (results.length === 0) {
        throw new Error(`Aucune série retournée par Prometheus pour « ${UPTIME_QUERY} ».`);
    }
    if (results.length > 1) {
        console.warn(`[ProfileWidget] ${results.length} séries pour « ${UPTIME_QUERY} » : la première est utilisée. Précise PROMETHEUS_UPTIME_QUERY.`);
    }

    const result = results[0];

    const bootTime = Number(result.value[1]);
    return Date.now() / 1000 - bootTime;
}

/**
 * ID du compte personnel ciblé par le widget (pas le bot lui-même).
 * Note : oauth2/applications/@me renvoie owner.id = l'ID de la Team si
 * l'app est possédée par une Team, pas un vrai compte utilisateur — donc
 * on utilise directement OWNER_ID plutôt que de faire confiance à ce champ.
 * @returns {string}
 */
function getApplicationOwnerId() {
    const ownerId = process.env.OWNER_ID;

    if (!ownerId) {
        throw new Error('OWNER_ID non défini.');
    }

    return ownerId;
}

/**
 * Met à jour le widget de profil (identity profile) avec l'uptime formaté.
 * @param {string} formattedUptime
 * @returns {Promise<void>}
 */
async function updateProfileWidget(formattedUptime) {
    const applicationId = process.env.CLIENT_ID;
    const token = process.env.DISCORD_TOKEN;
    const userId = getApplicationOwnerId();

    // Route des widgets de profil : on garde la version d'API (v9) avec laquelle elle a été
    // mise au point, le reste du bot passant par discord.js (v10).
    const url = `https://discord.com/api/v9/applications/${applicationId}/users/${userId}/identities/0/profile`;

    const body = {
        data: {
            dynamic: [
                { type: 1, name: 'uptime', value: formattedUptime },
            ],
        },
    };

    const res = await fetchWithTimeout(url, {
        method: 'PATCH',
        headers: {
            'Authorization': `Bot ${token}`,
            'Content-Type': 'application/json',
            'User-Agent': `DiscordBot (https://github.com/Axtazer/Axtazia, ${version})`,
        },
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Échec de la mise à jour du widget de profil (${res.status}): ${text}`);
    }
}

const TEN_MINUTES = 10 * 60 * 1000;
const THIRTY_MINUTES = 30 * 60 * 1000;
const ONE_DAY_SECONDS = 24 * 60 * 60;

let refreshTimeout = null;
let running = false;

/**
 * Rafraîchit le widget de profil et reprogramme le prochain rafraîchissement.
 * Fréquence adaptative : 10 min si uptime < 24h, sinon 30 min.
 */
async function refreshAndReschedule() {
    let nextDelay = TEN_MINUTES;

    try {
        const uptimeSeconds = await fetchServerUptimeSeconds();
        await updateProfileWidget(formatUptime(uptimeSeconds));
        nextDelay = uptimeSeconds < ONE_DAY_SECONDS ? TEN_MINUTES : THIRTY_MINUTES;
    } catch (err) {
        console.error('[ProfileWidget] Erreur lors du rafraîchissement de l\'uptime:', err);
    }

    // Arrêt demandé pendant le rafraîchissement : on ne reprogramme pas
    if (!running) return;
    refreshTimeout = setTimeout(refreshAndReschedule, nextDelay);
}

/**
 * Démarre le cycle de mise à jour périodique du widget de profil.
 */
function startProfileWidgetUpdates() {
    if (running) return;
    running = true;
    refreshAndReschedule();
}

/**
 * Arrête les mises à jour périodiques (arrêt propre du bot).
 */
function stopProfileWidgetUpdates() {
    running = false;
    clearTimeout(refreshTimeout);
    refreshTimeout = null;
}

module.exports = {
    formatUptime,
    fetchServerUptimeSeconds,
    updateProfileWidget,
    startProfileWidgetUpdates,
    stopProfileWidgetUpdates,
};
