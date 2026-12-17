/* Cifrado AES-GCM con clave derivada de contraseña (PBKDF2). Compartido por la app y la herramienta proteger.html */
(function (root) {
  const b64 = (u) => { const a = new Uint8Array(u); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function key(pass, salt) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 250000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  }
  async function encrypt(text, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), k = await key(pass, salt);
    const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(text));
    return JSON.stringify({ v: 1, s: b64(salt), i: b64(iv), c: b64(c) });
  }
  async function decryptWithKey(pkg, k) {
    const p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(pkg.i) }, k, unb64(pkg.c));
    return new TextDecoder().decode(p);
  }
  root.FinCrypto = { encrypt, key, decryptWithKey, unb64, b64 };
})(window);
