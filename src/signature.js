// Checks that a request really came from Twilio (the X-Twilio-Signature header).
// Twilio signs: the full URL + every POST field sorted by name (name + value),
// using HMAC-SHA1 with your Auth Token, encoded as base64.
import crypto from 'node:crypto';

export function computeSignature(authToken, url, params = {}) {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  return crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

// Twilio sometimes signs with the default port written out, sometimes without.
function urlVariants(url) {
  const out = new Set([url]);
  try {
    const u = new URL(url);
    const defaultPort = { 'https:': '443', 'wss:': '443', 'http:': '80', 'ws:': '80' }[u.protocol];
    if (u.port) {
      const noPort = new URL(url);
      noPort.port = '';
      out.add(noPort.toString());
    } else if (defaultPort) {
      out.add(url.replace(`${u.protocol}//${u.host}`, `${u.protocol}//${u.hostname}:${defaultPort}`));
    }
  } catch {
    // not a URL, keep as is
  }
  return [...out];
}

export function isValidSignature(authToken, signature, url, params = {}) {
  if (!authToken || !signature) return false;
  return urlVariants(url).some((u) => safeEqual(computeSignature(authToken, u, params), signature));
}
