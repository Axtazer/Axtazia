'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { once } = require('node:events');

const SECRET = 'secret-de-test';
const fakeClient = { isReady: () => true };

function sign(messageId, timestamp, body, secret = SECRET) {
    return 'sha256=' + crypto.createHmac('sha256', secret).update(messageId + timestamp + body).digest('hex');
}

async function startServer(env) {
    // Module rechargé à chaque fois : son état (serveur, IDs déjà vus) repart de zéro
    for (const key of Object.keys(require.cache)) {
        if (key.includes('/src/twitch/')) delete require.cache[key];
    }
    Object.assign(process.env, env);
    const webhook = require('../src/twitch/webhookServer');
    const server = webhook.startWebhookServer(fakeClient);
    if (!server.listening) await once(server, 'listening');
    return { webhook, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

function post(baseUrl, { body, type = 'notification', id = crypto.randomUUID(), timestamp = new Date().toISOString(), signature }) {
    return fetch(`${baseUrl}/webhook/twitch`, {
        method: 'POST',
        headers: {
            'twitch-eventsub-message-id': id,
            'twitch-eventsub-message-timestamp': timestamp,
            'twitch-eventsub-message-type': type,
            'twitch-eventsub-message-signature': signature ?? sign(id, timestamp, body),
        },
        body,
    });
}

describe('serveur webhook Twitch configuré', () => {
    let ctx;
    before(async () => { ctx = await startServer({ TWITCH_WEBHOOK_SECRET: SECRET, TWITCH_WEBHOOK_PORT: '0' }); });
    after(() => ctx.webhook.stopWebhookServer());

    test('GET /healthz répond 200 quand Discord est prêt', async () => {
        const res = await fetch(`${ctx.baseUrl}/healthz`);
        assert.strictEqual(res.status, 200);
    });

    test('une signature invalide est rejetée (403)', async () => {
        const res = await post(ctx.baseUrl, { body: '{}', signature: 'sha256=deadbeef' });
        assert.strictEqual(res.status, 403);
    });

    test('un message trop ancien est rejeté (403)', async () => {
        const timestamp = new Date(Date.now() - 11 * 60 * 1000).toISOString();
        const res = await post(ctx.baseUrl, { body: '{}', timestamp });
        assert.strictEqual(res.status, 403);
    });

    test('le challenge de vérification est renvoyé tel quel', async () => {
        const body = JSON.stringify({ challenge: 'abc123' });
        const res = await post(ctx.baseUrl, { body, type: 'webhook_callback_verification' });
        assert.strictEqual(res.status, 200);
        assert.strictEqual(await res.text(), 'abc123');
    });

    test('un corps trop volumineux est rejeté (413)', async () => {
        const res = await post(ctx.baseUrl, { body: 'x'.repeat(70 * 1024) });
        assert.strictEqual(res.status, 413);
    });

    test('les autres routes répondent 404', async () => {
        const res = await fetch(`${ctx.baseUrl}/autre`);
        assert.strictEqual(res.status, 404);
    });
});

describe('serveur webhook Twitch sans secret', () => {
    let ctx;
    before(async () => {
        delete process.env.TWITCH_WEBHOOK_SECRET;
        ctx = await startServer({ TWITCH_WEBHOOK_PORT: '0' });
    });
    after(() => ctx.webhook.stopWebhookServer());

    test('/healthz reste servi (sonde Kubernetes)', async () => {
        const res = await fetch(`${ctx.baseUrl}/healthz`);
        assert.strictEqual(res.status, 200);
    });

    test('le webhook répond 503', async () => {
        const res = await post(ctx.baseUrl, { body: '{}' });
        assert.strictEqual(res.status, 503);
    });
});
