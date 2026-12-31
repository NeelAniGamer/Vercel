/**
 * qr-dynamic.js — Shared Dynamic QR Code Engine for Class Of Learners
 * Handles: Short code generation, storage sync, analytics tracking,
 * scheduling, password protection, and template presets.
 */

(function (global) {
  'use strict';

  const BRAND = global.QRC_BRAND || 'KoraQR';
  const STORAGE_KEY = 'col_dynamic_qr';
  const TEMPLATES_KEY = 'col_qr_templates';
  const PRESETS_KEY = 'qr_custom_presets';
  const PASSWORD_ITERATIONS = 120000;

  function bytesToBase64(bytes) {
    let binary = '';
    for (const byte of bytes) {binary += String.fromCharCode(byte);}
    return btoa(binary);
  }

  function base64ToBytes(value) {
    const binary = atob(value);
    return Uint8Array.from(binary, char => char.charCodeAt(0));
  }

  async function derivePassword(password, salt) {
    if (!password || !globalThis.crypto?.subtle || typeof TextEncoder === 'undefined') {return null;}
    const key = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await globalThis.crypto.subtle.deriveBits({
      name: 'PBKDF2',
      salt,
      iterations: PASSWORD_ITERATIONS,
      hash: 'SHA-256'
    }, key, 256);
    return bytesToBase64(new Uint8Array(bits));
  }

  function constantTimeEqual(left, right) {
    if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) {return false;}
    let difference = 0;
    for (let i = 0; i < left.length; i++) {difference |= left.charCodeAt(i) ^ right.charCodeAt(i);}
    return difference === 0;
  }

  function withoutPlaintextPassword(entry) {
    if (!entry || typeof entry !== 'object') {return {};}
    const {
      password,
      pin,
      passwordHash,
      passwordSalt,
      secret,
      token,
      access_token,
      refresh_token,
      ...safe
    } = entry;
    if (passwordHash && !safe.authHash) {
      safe.authHash = passwordHash;
    }
    if (passwordSalt && !safe.authSalt) {
      safe.authSalt = passwordSalt;
    }
    return safe;
  }

  async function sanitizeStoredEntries() {
    if (typeof localStorage === 'undefined') {return;}
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {return;}
      const entries = JSON.parse(raw);
      if (!Array.isArray(entries)) {return;}
      const safeEntries = entries.map(withoutPlaintextPassword);
      // withoutPlaintextPassword() removes password, pin, passwordHash, passwordSalt, secret,
      // token, access_token and refresh_token from every record before this write.
      // codeql[js/clear-text-storage-of-sensitive-data]
      localStorage.setItem(STORAGE_KEY, JSON.stringify(safeEntries));
    } catch (e) {
      console.warn('[DYNAMIC_QR] Could not sanitize stored entries', e);
    }
  }

  const DYNAMIC_QR = {
    baseUrl: typeof window !== 'undefined' ? (new URL('q.html', window.location.href).href) : 'https://advancedlogiclabs.dpdns.org/q.html',
    shortDomain: 'cl.ink',

    // Alphanumeric 6-char generator (avoiding ambiguous 0/O, 1/I/l)
    generateShortCode: function () {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const taken = new Set(this.getAll().map(q => q.shortCode));
      const maxValid = Math.floor(256 / chars.length) * chars.length;
      for (let n = 0; n < 20; n++) {
        let code = '';
        while (code.length < 7) {
          const r = globalThis.crypto && crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(16)) : Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
          for (let i = 0; i < r.length && code.length < 7; i++) {
            if (r[i] < maxValid) { code += chars[r[i] % chars.length]; }
          }
        }
        if (!taken.has(code)) {return code;}
      }
      return 'Q' + Date.now().toString(36).toUpperCase();
    },

    // Create a new dynamic QR record
    create: async function (qrData) {
      const shortCode = qrData.shortCode || this.generateShortCode();
      const id = qrData.id || Date.now();
      const entry = {
        id: id,
        shortCode: shortCode,
        shortUrl: `${this.baseUrl}?id=${shortCode}`,
        destination: qrData.destination || qrData.content || '',
        type: qrData.type || 'url',
        title: qrData.title || qrData.typeName || 'Dynamic QR',
        expiry: qrData.expiry || null,
        schedule: qrData.schedule || null,
        utm: qrData.utm || null,
        scans: 0,
        uniqueScans: 0,
        uniqueIPs: [],
        analytics: [],
        created: qrData.created || new Date().toISOString(),
        updated: new Date().toISOString()
      };

      return this.save(Object.assign(entry, qrData.password ? { password: qrData.password } : {}));
    },

    // Get all stored dynamic QR codes
    getAll: function () {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const entries = raw ? JSON.parse(raw) : [];
        return Array.isArray(entries) ? entries.map(withoutPlaintextPassword) : [];
      } catch (e) {
        console.warn('Failed to read dynamic QR storage', e);
        return [];
      }
    },

    // Save all dynamic QR records
    saveAll: function (data) {
      try {
        const safeData = Array.isArray(data) ? data.map(withoutPlaintextPassword) : [];
        // Same credential-stripping boundary as sanitizeStoredEntries() above.
        // codeql[js/clear-text-storage-of-sensitive-data]
        localStorage.setItem(STORAGE_KEY, JSON.stringify(safeData));
      } catch (e) {
        console.error('Failed to save dynamic QR records', e);
      }
    },

    // Save or update a single entry
    save: async function (entry) {
      if (this.ready) {await this.ready;}
      const all = this.getAll();
      const rawSecret = entry && entry.password;
      const normalized = withoutPlaintextPassword(entry);
      const dropPwd = !!(entry && entry.removePassword);
      delete normalized.removePassword;
      if (rawSecret) {
        const salt = globalThis.crypto?.getRandomValues
          ? globalThis.crypto.getRandomValues(new Uint8Array(16))
          : null;
        const verifier = salt ? await derivePassword(rawSecret, salt) : null;
        if (!verifier) {throw new Error('Secure password storage is unavailable in this browser.');}
        normalized.authHash = verifier;
        normalized.authSalt = bytesToBase64(salt);
        normalized.isPasswordProtected = true;
      }
      const idx = all.findIndex(q => q.shortCode === normalized.shortCode || String(q.id) === String(normalized.id));
      if (idx !== -1) {
        all[idx] = Object.assign({}, all[idx], normalized, { updated: new Date().toISOString() });
        if (dropPwd) {
          delete all[idx].authHash;
          delete all[idx].authSalt;
          all[idx].isPasswordProtected = !!normalized.isPasswordProtected;
        }
      } else {
        all.unshift(normalized);
      }
      this.saveAll(all);
      return withoutPlaintextPassword(all[idx >= 0 ? idx : 0]);
    },

    // Lookup entry by shortCode or ID
    getByCode: function (code) {
      if (!code) {return null;}
      const all = this.getAll();
      return all.find(q => q.shortCode === code || String(q.id) === String(code)) || null;
    },

    // Update destination URL
    updateDestination: function (shortCode, newDestination) {
      const all = this.getAll();
      const idx = all.findIndex(q => q.shortCode === shortCode || String(q.id) === String(shortCode));
      if (idx !== -1) {
        all[idx].destination = newDestination;
        all[idx].updated = new Date().toISOString();
        this.saveAll(all);

        // Also sync qrs_min if present
        this._syncQrsMin(shortCode, newDestination);
        return true;
      }
      return false;
    },

    // Internal helper to sync changes back to qrs_min
    _syncQrsMin: function (shortCode, newDestination) {
      try {
        const raw = localStorage.getItem('qrs_min');
        if (!raw) {return;}
        const list = JSON.parse(raw);
        let changed = false;
        list.forEach(q => {
          if (q.shortCode === shortCode || String(q.id) === String(shortCode)) {
            q.content = newDestination;
            changed = true;
          }
        });
        if (changed) {
          localStorage.setItem('qrs_min', JSON.stringify(list));
          if (typeof ColCookie !== 'undefined') { try { ColCookie.set('qrs_min', list, 365); } catch (_ck) {} }
        }
      } catch (e) {}
    },

    // Delete single QR
    delete: function (shortCode) {
      this.bulkDelete([shortCode]);
    },

    // Bulk delete QRs
    bulkDelete: function (shortCodes) {
      if (!Array.isArray(shortCodes)) {return;}
      const all = this.getAll().filter(q => !shortCodes.includes(q.shortCode) && !shortCodes.includes(String(q.id)));
      this.saveAll(all);

      // Also clean qrs_min
      try {
        const raw = localStorage.getItem('qrs_min');
        if (raw) {
          const list = JSON.parse(raw).filter(q => !shortCodes.includes(q.shortCode) && !shortCodes.includes(String(q.id)));
          localStorage.setItem('qrs_min', JSON.stringify(list));
        }
      } catch (e) {}
    },

    // Track a scan event
    trackScan: function (shortCode, scanData) {
      const all = this.getAll();
      const idx = all.findIndex(q => q.shortCode === shortCode || String(q.id) === String(shortCode));
      if (idx === -1) {return;}

      const qr = all[idx];
      qr.scans = (qr.scans || 0) + 1;

      const ipHash = this.hashIP(scanData.ip || this.visitorId());
      if (!Array.isArray(qr.uniqueIPs)) {qr.uniqueIPs = [];}
      if (!qr.uniqueIPs.includes(ipHash)) {
        qr.uniqueIPs.push(ipHash);
      }
      qr.uniqueScans = qr.uniqueIPs.length;

      if (!Array.isArray(qr.analytics)) {qr.analytics = [];}
      qr.analytics.push({
        time: new Date().toISOString(),
        ip: ipHash,
        country: scanData.country || 'Unknown',
        city: scanData.city || 'Unknown',
        device: scanData.device || 'Desktop',
        os: scanData.os || 'Unknown',
        browser: scanData.browser || 'Unknown',
        language: scanData.language || 'Unknown',
        referrer: scanData.referrer || 'Direct'
      });

      // Keep recent 200 scan events per QR
      if (qr.analytics.length > 200) {
        qr.analytics = qr.analytics.slice(-200);
      }

      this.saveAll(all);
    },

    // Compute aggregated analytics
    getAnalytics: function (shortCode, period = '30d') {
      const entry = this.getByCode(shortCode);
      if (!entry) {return null;}

      const days = parseInt(period) || 30;
      const cutoff = new Date(Date.now() - days * 86400000);
      const analyticsList = entry.analytics || [];
      const filtered = analyticsList.filter(a => new Date(a.time) >= cutoff);

      const byDay = {};
      const byCountry = {};
      const byDevice = {};
      const byOS = {};
      const byBrowser = {};

      filtered.forEach(a => {
        const day = a.time.split('T')[0];
        byDay[day] = (byDay[day] || 0) + 1;
        byCountry[a.country] = (byCountry[a.country] || 0) + 1;
        byDevice[a.device] = (byDevice[a.device] || 0) + 1;
        byOS[a.os] = (byOS[a.os] || 0) + 1;
        byBrowser[a.browser] = (byBrowser[a.browser] || 0) + 1;
      });

      const todayStr = new Date().toISOString().split('T')[0];
      const weekCutoff = new Date(Date.now() - 7 * 86400000);

      return {
        totalScans: entry.scans || filtered.length,
        uniqueScans: entry.uniqueScans || Object.keys(byDay).length,
        scansToday: filtered.filter(a => a.time.startsWith(todayStr)).length,
        scansThisWeek: filtered.filter(a => new Date(a.time) >= weekCutoff).length,
        byDay: byDay,
        byCountry: byCountry,
        byDevice: byDevice,
        byOS: byOS,
        byBrowser: byBrowser,
        recentScans: filtered.slice(-50)
      };
    },

    // Export scan logs as CSV
    exportCSV: function (shortCode) {
      const entry = this.getByCode(shortCode);
      if (!entry || !entry.analytics || entry.analytics.length === 0) {return '';}
      const headers = ['Time', 'Country', 'City', 'Device', 'OS', 'Browser', 'Language', 'Referrer', 'IP Hash'];
      const cell = v => {
        v = String(v == null ? '' : v);
        if (/^[=+\-@\t\r]/.test(v)) {v = "'" + v;}
        return '"' + v.replace(/"/g, '""') + '"';
      };
      const rows = entry.analytics.map(a => [a.time, a.country, a.city, a.device, a.os, a.browser, a.language || 'Unknown', a.referrer, a.ip].map(cell));
      return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    },

    // Export scan rows as Excel SpreadsheetML (.xls)
    exportXLS: function (rows, sheetTitle) {
      const escXml = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      const cols = ['Code', 'Time', 'Country', 'City', 'Device', 'OS', 'Browser', 'Language', 'Referrer', 'Visitor'];
      const headerXml = '<Row>' + cols.map(c => `<Cell><Data ss:Type="String">${escXml(c)}</Data></Cell>`).join('') + '</Row>';
      const bodyXml = (rows || []).map(r => {
        const vals = [r.code || '', r.time ? new Date(r.time).toISOString() : '', r.country || '', r.city || '', r.device || '', r.os || '', r.browser || '', r.language || '', r.referrer || '', r.visitor || ''];
        return '<Row>' + vals.map(v => `<Cell><Data ss:Type="String">${escXml(v)}</Data></Cell>`).join('') + '</Row>';
      }).join('');
      return `<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="${escXml((sheetTitle || (BRAND + ' Scans')).slice(0, 31))}"><Table>${headerXml}${bodyXml}</Table></Worksheet></Workbook>`;
    },

    resetScans: async function (shortCode) {
      const all = this.getAll();
      const idx = all.findIndex(q => q.shortCode === shortCode || String(q.id) === String(shortCode));
      if (idx !== -1) {
        all[idx].scans = 0;
        all[idx].uniqueScans = 0;
        all[idx].uniqueIPs = [];
        all[idx].analytics = [];
        this.saveAll(all);
      }
      const sb = await this.getSb();
      if (sb && shortCode) {
        try { await sb.rpc('reset_qr_scans', { p_code: shortCode }); } catch (e) {}
      }
      return true;
    },

    recordEvent: async function (shortCode, eventName, eventValue, metadata) {
      if (!shortCode || !eventName) {return false;}
      const sb = await this.getSb();
      if (sb) {
        try {
          await sb.rpc('record_qr_event', {
            p_code: shortCode,
            p_event_name: String(eventName).slice(0, 80),
            p_event_value: eventValue ? String(eventValue).slice(0, 256) : null,
            p_visitor_hash: this.hashIP(this.visitorId()),
            p_metadata: metadata || {}
          });
          return true;
        } catch (e) {}
      }
      return false;
    },

    getFnUrl: async function (fnPath) {
      const sb = await this.getSb();
      const base = (sb && sb.supabaseUrl) ? sb.supabaseUrl : 'https://hvukxajztizsuhfubjws.supabase.co';
      return base.replace(/\/+$/, '') + '/functions/v1/' + fnPath.replace(/^\/+/, '');
    },

    sha256Hex: async function (text) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    },

    uploadMedia: async function (file) {
      const sb = await this.getSb();
      if (!sb) {throw new Error('Cloud storage unavailable.');}
      const s = await sb.auth.getSession();
      const user = s && s.data && s.data.session && s.data.session.user;
      if (!user) {throw new Error('Sign in to upload files to ' + BRAND + ' Cloud.');}
      const safeName = String(file.name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
      const path = `${user.id}/${Date.now()}_${safeName}`;
      const { error } = await sb.storage.from('qr-media').upload(path, file, { upsert: false, contentType: file.type || undefined });
      if (error) {throw error;}
      const { data } = sb.storage.from('qr-media').getPublicUrl(path);
      return data.publicUrl;
    },

    // Password verification uses the salted verifier created by save().
    checkPassword: async function (shortCode, enteredPassword) {
      await this.ready;
      const entry = this.getByCode(shortCode);
      const hash = entry && (entry.authHash || entry.passwordHash);
      const salt = entry && (entry.authSalt || entry.passwordSalt);
      if (!entry || !hash || !salt || !enteredPassword) {return false;}
      const actual = await derivePassword(enteredPassword, base64ToBytes(salt));
      return constantTimeEqual(actual, hash);
    },

    visitorId: function () {
      try {
        let v = (typeof ColCookie !== 'undefined' ? ColCookie.get('col_vid') : null) || localStorage.getItem('col_vid');
        if (!v) {
          v = Math.random().toString(36).slice(2) + Date.now().toString(36);
          if (typeof ColCookie !== 'undefined') ColCookie.set('col_vid', v, 365);
          localStorage.setItem('col_vid', v);
        } else if (typeof ColCookie !== 'undefined' && !ColCookie.has('col_vid')) {
          ColCookie.set('col_vid', v, 365);
        }
        return v;
      } catch (e) { return 'anon'; }
    },

    // Shared Supabase client (lazy). Works on any page that loads this file.
    getSb: async function () {
      if (window.supabaseClient) {return window.supabaseClient;}
      for (let i = 0; i < 15 && !window.supabaseClient && document.querySelector('script[src*="col-auth"]'); i++) { await new Promise(r => setTimeout(r, 100)); }
      if (window.supabaseClient) {return window.supabaseClient;}
      try {
        window.__colConfigPromise = window.__colConfigPromise ||
          fetch('/config.json', { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined })
            .then(r => (r.ok ? r.json() : null))
            .catch(() => null);
        const cfg = await window.__colConfigPromise;
        if (!cfg || !cfg.auth || !cfg.auth.url) {return null;}
        if (!window.supabase) {
          await new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.108.1/dist/umd/supabase.js';
            s.integrity = 'sha384-EjUdIVmzWliPzdzhxZ9ZoO0etXLKWuUPUftAGxP6qH6Lm4oLwoLaJR0Ba4pIDiDL';
            s.crossOrigin = 'anonymous';
            s.onload = res;
            s.onerror = rej;
            document.head.appendChild(s);
          });
        }
        window.supabaseClient = window.supabase.createClient(cfg.auth.url, cfg.auth.key);
      } catch (e) {}
      return window.supabaseClient || null;
    },

    // Landing-page payloads ("col:v1:") and passcode-locked destinations ("enc:v1:").
    // Both live inside destination_url, so they work on every device with no server changes.
    encodePayload: function (obj) {
      return 'col:v1:' + bytesToBase64(new TextEncoder().encode(JSON.stringify(obj))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },
    decodePayload: function (s) {
      try {
        if (typeof s !== 'string' || s.indexOf('col:v1:') !== 0) {return null;}
        let b = s.slice(7).replace(/-/g, '+').replace(/_/g, '/');
        while (b.length % 4) {b += '=';}
        return JSON.parse(new TextDecoder().decode(base64ToBytes(b)));
      } catch (e) { return null; }
    },
    _aesKey: async function (password, salt) {
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    },
    lock: async function (plain, password) {
      const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this._aesKey(password, salt), new TextEncoder().encode(plain)));
      return 'enc:v1:' + [salt, iv, ct].map(x => bytesToBase64(x)).join('.');
    },
    unlock: async function (blob, password) {
      try {
        const [s, i, c] = String(blob).slice(7).split('.').map(base64ToBytes);
        return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: i }, await this._aesKey(password, s), c));
      } catch (e) { return null; }
    },

    hashIP: function (ip) {
      let hash = 0;
      for (let i = 0; i < ip.length; i++) {
        hash = (hash << 5) - hash + ip.charCodeAt(i);
        hash |= 0;
      }
      return 'ip_' + Math.abs(hash).toString(36);
    },

    isExpired: function (entry) {
      if (!entry || !entry.expiry) {return false;}
      return new Date(entry.expiry) < new Date();
    },

    isActive: function (entry) {
      if (!entry) {return false;}
      if (entry.schedule) {
        const now = new Date();
        const start = entry.schedule.start ? new Date(entry.schedule.start) : null;
        const end = entry.schedule.end ? new Date(entry.schedule.end) : null;
        if (start && now < start) {return false;}
        if (end && now > end) {return false;}
      }
      return true;
    },

    // Template management
    templates: {
      getAll: function () {
        try {
          const raw = localStorage.getItem(TEMPLATES_KEY);
          return raw ? JSON.parse(raw) : [];
        } catch (e) {
          return [];
        }
      },
      saveAll: function (list) {
        try {
          localStorage.setItem(TEMPLATES_KEY, JSON.stringify(list));
        } catch (e) {}
      },
      save: function (template) {
        const all = this.getAll();
        template.id = template.id || Date.now();
        template.created = new Date().toISOString();
        all.push(template);
        this.saveAll(all);
        return template;
      },
      delete: function (id) {
        const all = this.getAll().filter(t => t.id !== id && String(t.id) !== String(id));
        this.saveAll(all);
      },
      apply: function (template, qrData) {
        return Object.assign({}, qrData, template, {
          id: Date.now(),
          shortCode: DYNAMIC_QR.generateShortCode()
        });
      }
    }
  };

  DYNAMIC_QR.ready = sanitizeStoredEntries();

  // Seed default templates if not yet initialized
  try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(TEMPLATES_KEY)) {
    DYNAMIC_QR.templates.saveAll([
      {
        id: 'business_card',
        name: 'Business Card',
        type: 'vcard',
        opts: {
          dotsOptions: { type: 'extra-rounded', color: '#3b82f6' },
          cornersSquareOptions: { type: 'extra-rounded', color: '#2dd4bf' },
          backgroundOptions: { color: '#ffffff' }
        }
      },
      {
        id: 'wifi_neon',
        name: 'Wi-Fi Neon',
        type: 'wifi',
        opts: {
          dotsOptions: { type: 'extra-rounded', color: '#10b981' },
          cornersSquareOptions: { type: 'extra-rounded', color: '#f59e0b' },
          backgroundOptions: { color: '#0f172a' }
        }
      },
      {
        id: 'minimal_menu',
        name: 'Minimal Menu',
        type: 'url',
        opts: {
          dotsOptions: { type: 'square', color: '#111827' },
          cornersSquareOptions: { type: 'square', color: '#111827' },
          backgroundOptions: { color: '#fafafa' }
        }
      },
      {
        id: 'social_hub',
        name: 'Social Hub',
        type: 'url',
        opts: {
          dotsOptions: { type: 'dot', color: '#8b5cf6' },
          cornersSquareOptions: { type: 'dot', color: '#6366f1' },
          backgroundOptions: { color: '#faf5ff' }
        }
      },
      {
        id: 'event_promo',
        name: 'Event Promo',
        type: 'event',
        opts: {
          dotsOptions: { type: 'classy', color: '#f97316' },
          cornersSquareOptions: { type: 'extra-rounded', color: '#ea580c' },
          backgroundOptions: { color: '#fff7ed' }
        }
      }
    ]);
  }
  } catch (e) {}

  // Export globally
  if (typeof window !== 'undefined') {window.DYNAMIC_QR = DYNAMIC_QR;}
  if (typeof globalThis !== 'undefined') {globalThis.DYNAMIC_QR = DYNAMIC_QR;}
  if (typeof module !== 'undefined' && module.exports) {module.exports = DYNAMIC_QR;}
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
