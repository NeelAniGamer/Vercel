/* Qube Library — dashboard logic. Data: localStorage qrs_min + Supabase qr_codes. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function g(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  var toastEl = $('#toast');
  function toast(msg, err) {
    toastEl.textContent = msg;
    toastEl.className = 'toast on' + (err ? ' err' : '');
    clearTimeout(window._qt);
    window._qt = setTimeout(function () { toastEl.classList.remove('on'); }, 3000);
  }
  var Storage = {
    get: function (k) { try { var c = window.ColCookie ? window.ColCookie.get(k) : null; return c !== null ? c : localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { if (window.ColCookie) window.ColCookie.set(k, v, 365); localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  };

  var saved = [];
  var folders = [];
  try { var sData = Storage.get('qrs_min'); if (sData) saved = JSON.parse(sData).map(function (q) { if (q && q.thumb && !/^data:image\//.test(q.thumb)) q.thumb = ''; return q; }); } catch (e) {}
  try { folders = JSON.parse(Storage.get('qr_folders') || '[]'); } catch (e) {}
  var viewMode = Storage.get('qube_view') || 'grid';
  var statsDays = 30;
  var chartInst = null;

  function persist() { return Storage.set('qrs_min', JSON.stringify(saved.slice(0, 500))); }
  function persistFolders() { Storage.set('qr_folders', JSON.stringify(folders)); }
  function nameOf(q) { return (q.advSettings && q.advSettings.name) || q.typeName || 'QR code'; }
  function scansOf(q) {
    if (typeof q.scans_count === 'number') return q.scans_count;
    var d = q.shortCode && window.DYNAMIC_QR ? DYNAMIC_QR.getByCode(q.shortCode) : null;
    return (d && d.scans) || 0;
  }
  async function sb() {
    if (window.DYNAMIC_QR) await DYNAMIC_QR.getSb();
    return window.supabaseClient || null;
  }
  async function sessionUser() {
    var client = await sb();
    if (!client) return null;
    try { var s = await client.auth.getSession(); return (s.data && s.data.session && s.data.session.user) || null; } catch (e) { return null; }
  }

  /* ---------- library grid ---------- */
  function filteredList() {
    var q = (g('libSearch') || '').toLowerCase().trim();
    var tf = g('libTypeFilter') || 'all';
    var ff = $('#libFolderFilter').value;
    var sort = g('libSort') || 'newest';
    var list = saved.filter(function (x) {
      if (tf !== 'all' && x.type !== tf) return false;
      if (ff !== 'all' && String(x.folderId || '') !== String(ff)) return false;
      if (q) {
        var hay = [nameOf(x), x.typeName, x.type, x.content, x.shortCode, x.shortUrl].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    list.sort(function (a, b) {
      if (sort === 'name') return nameOf(a).localeCompare(nameOf(b));
      if (sort === 'type') return String(a.type || '').localeCompare(String(b.type || ''));
      if (sort === 'scans') return scansOf(b) - scansOf(a);
      if (sort === 'oldest') return (a.id || 0) - (b.id || 0);
      return (b.id || 0) - (a.id || 0);
    });
    return list;
  }
  function statusPill(q) {
    if (q.paused) return '<span class="pill warn">Paused</span>';
    if (q.shortCode && window.DYNAMIC_QR) {
      var d = DYNAMIC_QR.getByCode(q.shortCode);
      if (d && DYNAMIC_QR.isExpired(d)) return '<span class="pill bad">Expired</span>';
    }
    return q.isDynamic ? '<span class="pill ok live">Dynamic</span>' : '<span class="pill">Static</span>';
  }
  function renderLibrary() {
    var list = filteredList();
    var totalScans = saved.reduce(function (n, q) { return n + scansOf(q); }, 0);
    $('#statTotal').textContent = saved.length;
    $('#statDyn').textContent = saved.filter(function (q) { return q.isDynamic; }).length;
    $('#statScans').textContent = totalScans;
    $('#statFolders').textContent = folders.length;
    $('#navCount').textContent = saved.length;
    $('#libCountLine').textContent = saved.length ? ('Showing ' + list.length + ' of ' + saved.length + ' codes') : '';
    $('#qrEmpty').style.display = saved.length ? 'none' : '';
    $('#qrGridWrap').style.display = viewMode === 'grid' ? '' : 'none';
    $('#qrListWrap').style.display = viewMode === 'grid' ? 'none' : '';
    $('#viewGridBtn').classList.toggle('act', viewMode === 'grid');
    $('#viewListBtn').classList.toggle('act', viewMode !== 'grid');

    function safeImgSrc(u) {
      var s = String(u || '').trim();
      if (!s) return '';
      if (/^(?:https?:|blob:|data:image\/(?:png|jpe?g|webp|gif|bmp|avif)[;,])/i.test(s)) return s;
      if (/^\/(?!\/)/.test(s) || /^\.?\.?\//.test(s)) return s;
      return '';
    }
    if (viewMode === 'grid') {
      $('#qrGrid').innerHTML = list.map(function (q) {
        var safeThumb = safeImgSrc(q.thumb);
        var thumb = safeThumb ? '<img class="thumb" src="' + esc(safeThumb) + '" alt="" loading="lazy" />' : '<div class="thumb" style="display:grid;place-items:center;color:var(--faint)">No preview</div>';
        return '<article class="qr-card' + (q.paused ? ' paused' : '') + '" data-open="' + esc(q.id) + '" tabindex="0" role="button" aria-label="Open ' + esc(nameOf(q)) + '">' +
          thumb +
          '<h3>' + esc(nameOf(q)) + '</h3>' +
          '<div class="meta"><span class="pill">' + esc(q.typeName || q.type || 'QR') + '</span>' + statusPill(q) +
          (q.folderId ? '<span class="pill">' + esc((folders.find(function (f) { return String(f.id) === String(q.folderId); }) || {}).name || 'Folder') + '</span>' : '') + '</div>' +
          '<div class="foot"><span class="mut small">' + esc(scansOf(q)) + ' scans · ' + esc(q.date || '') + '</span><span style="flex:1"></span>' +
          '<button class="btn sm" type="button" data-act="edit" data-id="' + esc(q.id) + '">Edit</button>' +
          '<button class="btn sm ghost" type="button" data-act="menu" data-id="' + esc(q.id) + '" aria-label="More actions">···</button></div></article>';
      }).join('');
    } else {
      $('#qrList').innerHTML = list.map(function (q) {
        var safeThumb = safeImgSrc(q.thumb);
        return '<div class="list-row" data-open="' + esc(q.id) + '" tabindex="0" role="button">' +
          (safeThumb ? '<img src="' + esc(safeThumb) + '" alt="" loading="lazy" />' : '<span style="width:48px;height:48px;display:grid;place-items:center;background:var(--surface-2);border-radius:8px;color:var(--faint)">QR</span>') +
          '<span style="flex:1;min-width:0"><strong style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(nameOf(q)) + '</strong><span class="mut small">' + esc(q.typeName || q.type || '') + ' · ' + esc(scansOf(q)) + ' scans · ' + esc(q.date || '') + '</span></span>' +
          statusPill(q) +
          '<button class="btn sm" type="button" data-act="edit" data-id="' + esc(q.id) + '">Edit</button></div>';
      }).join('');
    }
    bindOpeners();
    renderDashboard();
  }
  function renderDashboard() {
    var host = $('#dashRecent');
    if (!host) return;
    var recent = saved.slice().sort(function (a, b) { return (b.id || 0) - (a.id || 0); }).slice(0, 5);
    if (!recent.length) {
      host.innerHTML = '<div style="padding:26px 4px;text-align:center"><p class="mut" style="margin-bottom:14px">No codes yet — your first one takes about a minute.</p><a class="btn pri" href="/qube-studio">Create your first QR</a></div>';
      return;
    }
    function safeDashThumb(u) {
      var s = String(u || '').trim();
      if (!s) return '';
      if (/^(?:https?:|blob:|data:image\/(?:png|jpe?g|webp|gif|bmp|avif)[;,])/i.test(s)) return s;
      if (/^\/(?!\/)/.test(s) || /^\.?\.?\//.test(s)) return s;
      return '';
    }
    host.innerHTML = recent.map(function (q) {
      var safeThumb = safeDashThumb(q.thumb);
      return '<div class="list-row" data-dashopen="' + esc(q.id) + '" tabindex="0" role="button" aria-label="Open ' + esc(nameOf(q)) + '">' +
        (safeThumb ? '<img src="' + esc(safeThumb) + '" alt="" loading="lazy" />' : '<span style="width:44px;height:44px;display:grid;place-items:center;background:var(--surface-2);border:1px solid var(--line);color:var(--faint);font:600 10px var(--font-mono)">QR</span>') +
        '<span style="flex:1;min-width:0"><strong style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(nameOf(q)) + '</strong><span class="mut small">' + esc(q.typeName || q.type || '') + ' · ' + esc(scansOf(q)) + ' scans · ' + esc(q.date || '') + '</span></span>' +
        statusPill(q) + '</div>';
    }).join('');
    $$('[data-dashopen]').forEach(function (el) {
      el.addEventListener('click', function () { openInspector(+el.dataset.dashopen); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') openInspector(+el.dataset.dashopen); });
    });
  }
  function bindOpeners() {
    $$('[data-open]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target.closest('[data-act]')) return;
        openInspector(+el.dataset.open);
      });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') openInspector(+el.dataset.open); });
    });
    $$('[data-act="edit"]').forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); location.href = '/qube-studio?id=' + encodeURIComponent(b.dataset.id); }); });
    $$('[data-act="menu"]').forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); openInspector(+b.dataset.id); }); });
  }

  /* ---------- inspector ---------- */
  function entryFor(q) {
    return {
      id: q.id, type: q.type, typeName: q.typeName, content: q.content,
      opts: q.opts || { data: q.content || '' }, design: q.design || null, frame: q.frame || 'none',
      isDynamic: q.isDynamic, shortCode: q.shortCode, shortUrl: q.shortUrl,
      advSettings: q.advSettings || {}, folderId: q.folderId || null
    };
  }
  function currentDestination(q) {
    if (!q.isDynamic || !q.shortCode) return q.content || '';
    var d = window.DYNAMIC_QR ? DYNAMIC_QR.getByCode(q.shortCode) : null;
    var dest = (d && d.destination) || q.content || '';
    if (window.DYNAMIC_QR) {
      var dec = DYNAMIC_QR.decodePayload(dest);
      if (dec && dec.url) return dec.url;
    }
    return dest;
  }
  function openInspector(id) {
    var q = saved.find(function (x) { return x.id === id; });
    if (!q) return;
    inspId = id;
    $('#inspTitle').textContent = nameOf(q);
    var body = $('#inspBody');
    var folderOpts = '<option value="">No folder</option>' + folders.map(function (f) { return '<option value="' + esc(f.id) + '"' + (String(q.folderId || '') === String(f.id) ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('');
    body.innerHTML =
      '<div style="display:flex;justify-content:center;margin-bottom:14px"><div id="inspQr" style="width:220px;height:220px;display:grid;place-items:center;background:var(--surface-2);border:1px dashed var(--line-2);border-radius:14px;padding:10px" role="img" aria-label="QR preview"></div></div>' +
      '<div class="row">' + statusPill(q) + '<span class="pill">' + esc(q.typeName || q.type || 'QR') + '</span><span class="pill">' + esc(scansOf(q)) + ' scans</span></div>' +
      (q.shortUrl ? '<div class="field" style="margin-top:14px"><label>Dynamic short link</label><div class="row"><input class="fi mono" id="inspShort" type="text" readonly value="' + esc(q.shortUrl) + '" style="flex:1" /><button class="btn sm" type="button" id="inspCopy">Copy</button></div></div>' : '') +
      '<div class="field" style="margin-top:12px"><label for="inspName">Name</label><input class="fi" id="inspName" type="text" value="' + esc(nameOf(q)) + '" maxlength="80" /></div>' +
      '<div class="field" style="margin-top:12px"><label for="inspDest">' + (q.isDynamic ? 'Destination (editable after printing)' : 'Content (static — baked into the code)') + '</label><textarea class="ta" id="inspDest" rows="3">' + esc(currentDestination(q)) + '</textarea></div>' +
      '<div class="field" style="margin-top:12px"><label for="inspFolder">Folder</label><select class="fi" id="inspFolder">' + folderOpts + '</select></div>' +
      '<div class="stack" style="margin-top:18px">' +
      '<button class="btn pri" type="button" id="inspSave">Save changes</button>' +
      '<div class="grid2"><a class="btn" href="/qube-studio?id=' + encodeURIComponent(q.id) + '">Edit in Studio</a><button class="btn" type="button" id="inspExport">Export &amp; print…</button></div>' +
      '<div class="grid2"><button class="btn" type="button" id="inspPause">' + (q.paused ? 'Resume code' : 'Pause code') + '</button><button class="btn" type="button" id="inspDup">Duplicate</button></div>' +
      '<button class="btn danger" type="button" id="inspDelete">Delete code</button>' +
      '</div>' +
      '<p class="mut small" style="margin-top:14px">Created ' + esc(q.date || '') + (q.isDynamic ? ' · destination edits apply instantly to printed codes.' : ' · static content cannot change after printing.') + '</p>';
    $('#scrim').classList.add('on');
    var dr = $('#inspector');
    dr.classList.add('on');
    dr.setAttribute('aria-hidden', 'false');
    $('#inspClose').focus();

    if (window.QRC && typeof QRCodeStyling !== 'undefined') {
      QRC.renderCanvas(entryFor(q), { size: 440 }).then(function (cv) {
        var host = $('#inspQr'); if (host) { host.innerHTML = ''; host.appendChild(cv); }
      }).catch(function () {});
    } else {
      var host2 = $('#inspQr');
      if (host2 && q.thumb) { var im = document.createElement('img'); im.src = q.thumb; im.style.maxHeight = '200px'; host2.appendChild(im); }
    }

    $('#inspCopy') && $('#inspCopy').addEventListener('click', function () { navigator.clipboard.writeText(q.shortUrl).then(function () { toast('Link copied'); }); });
    $('#inspSave').addEventListener('click', async function () { await saveInspector(q); });
    $('#inspExport').addEventListener('click', function () {
      if (window.QRC) QRC.openExport(entryFor(q));
      else toast('Export engine still loading.', true);
    });
    $('#inspPause').addEventListener('click', async function () {
      q.paused = !q.paused;
      persist();
      if (q.shortCode) {
        var client = await sb();
        if (client) { try { await client.from('qr_codes').update({ is_paused: q.paused }).eq('short_code', q.shortCode); } catch (e) {} }
      }
      toast(q.paused ? 'Paused — scans now show a paused page' : 'Resumed');
      renderLibrary(); openInspector(q.id);
    });
    $('#inspDup').addEventListener('click', async function () { await duplicateQR(q); });
    $('#inspDelete').addEventListener('click', async function () { await deleteQR(q); });
  }
  function closeInspector() {
    $('#inspector').classList.remove('on');
    $('#inspector').setAttribute('aria-hidden', 'true');
    $('#scrim').classList.remove('on');
    inspId = null;
  }
  async function saveInspector(q) {
    var newName = $('#inspName').value.trim();
    var newDest = $('#inspDest').value.trim();
    var newFolder = $('#inspFolder').value || null;
    if (!q.advSettings) q.advSettings = {};
    if (newName) q.advSettings.name = newName;
    q.folderId = newFolder;
    if (q.isDynamic && q.shortCode) {
      if (window.DYNAMIC_QR) DYNAMIC_QR.updateDestination(q.shortCode, newDest);
      q.content = newDest;
      var client = await sb();
      if (client) {
        try { await client.from('qr_codes').update({ destination_url: newDest, title: newName || q.title || nameOf(q), folder_id: /^[0-9a-f-]{36}$/i.test(newFolder || '') ? newFolder : null, qr_data: q, updated_at: new Date().toISOString() }).eq('short_code', q.shortCode); } catch (e) {}
      }
    } else {
      q.content = newDest;
      if (q.opts) q.opts.data = newDest;
    }
    persist();
    toast('Saved');
    renderLibrary();
    populateFilters();
    openInspector(q.id);
  }
  async function duplicateQR(q) {
    var copy = JSON.parse(JSON.stringify(q));
    copy.id = Date.now();
    copy.date = new Date().toLocaleDateString();
    if (!copy.advSettings) copy.advSettings = {};
    copy.advSettings.name = (nameOf(q) + ' copy').slice(0, 80);
    copy.paused = false;
    if (copy.isDynamic && copy.shortCode && window.DYNAMIC_QR) {
      var src = DYNAMIC_QR.getByCode(q.shortCode);
      var nc = DYNAMIC_QR.generateShortCode();
      copy.shortCode = nc;
      copy.shortUrl = (DYNAMIC_QR.baseUrl || location.origin + '/q.html') + '?id=' + nc;
      if (copy.opts) copy.opts.data = copy.shortUrl;
      try { await DYNAMIC_QR.save({ id: copy.id, shortCode: nc, destination: (src && src.destination) || q.content || '', type: q.type, title: copy.advSettings.name, pixelConfig: (src && src.pixelConfig) || {} }); } catch (e) {}
      var client = await sb();
      if (client) {
        try {
          var user = await sessionUser();
          await client.from('qr_codes').upsert({ short_code: nc, title: copy.advSettings.name, qr_type: q.type, destination_url: (src && src.destination) || q.content || '', is_dynamic: true, design_config: copy.opts, qr_data: copy, user_id: user ? user.id : undefined, updated_at: new Date().toISOString() }, { onConflict: 'short_code' });
        } catch (e) {}
      }
    }
    saved.unshift(copy);
    persist();
    toast('Duplicated');
    renderLibrary();
    populateFilters();
    openInspector(copy.id);
  }
  async function deleteQR(q) {
    if (!window.confirm('Delete "' + nameOf(q) + '"? This cannot be undone.')) return;
    saved = saved.filter(function (x) { return x.id !== q.id; });
    persist();
    if (q.shortCode && window.DYNAMIC_QR) { try { DYNAMIC_QR.bulkDelete([q.shortCode]); } catch (e) {} }
    var client = await sb();
    if (client && q.shortCode) { try { await client.from('qr_codes').delete().eq('short_code', q.shortCode); } catch (e) {} }
    closeInspector();
    toast('Deleted');
    renderLibrary();
    populateFilters();
  }

  /* ---------- filters / folders ---------- */
  function populateFilters() {
    var tf = $('#libTypeFilter');
    var cur = tf.value || 'all';
    var types = [...new Set(saved.map(function (q) { return q.type; }).filter(Boolean))].sort();
    tf.innerHTML = '<option value="all">All types</option>' + types.map(function (t) { return '<option value="' + esc(t) + '">' + esc(t) + '</option>'; }).join('');
    tf.value = types.includes(cur) ? cur : 'all';
    var ff = $('#libFolderFilter');
    var curF = ff.value;
    ff.innerHTML = '<option value="all">All folders</option><option value="">No folder</option>' + folders.map(function (f) { return '<option value="' + esc(f.id) + '">' + esc(f.name) + '</option>'; }).join('');
    ff.value = [...ff.options].some(function (o) { return o.value === curF; }) ? curF : 'all';
    renderFolderNav();
  }
  function renderFolderNav() {
    var host = $('#folderNav');
    host.innerHTML = '<button class="lib-nav' + (g('libFolderFilter') === 'all' ? ' act' : '') + '" type="button" data-folder="all">All codes<span class="cnt">' + saved.length + '</span></button>' +
      folders.map(function (f) {
        var n = saved.filter(function (q) { return String(q.folderId || '') === String(f.id); }).length;
        return '<div class="row" style="gap:2px"><button class="lib-nav" type="button" data-folder="' + esc(f.id) + '" style="flex:1"><span style="width:9px;height:9px;border-radius:3px;background:' + esc(f.color || '#6A5AE0') + ';display:inline-block"></span>' + esc(f.name) + '<span class="cnt">' + n + '</span></button><button class="icon-btn" type="button" data-delfolder="' + esc(f.id) + '" aria-label="Delete folder ' + esc(f.name) + '" style="width:30px;height:30px">✕</button></div>';
      }).join('');
    $$('#folderNav [data-folder]').forEach(function (b) {
      b.addEventListener('click', function () { $('#libFolderFilter').value = b.dataset.folder; renderLibrary(); renderFolderNav(); });
    });
    $$('#folderNav [data-delfolder]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var f = folders.find(function (x) { return String(x.id) === String(b.dataset.delfolder); });
        if (!f || !window.confirm('Delete folder "' + f.name + '"? Codes inside stay, unfiled.')) return;
        saved.forEach(function (q) { if (String(q.folderId || '') === String(f.id)) q.folderId = null; });
        folders = folders.filter(function (x) { return String(x.id) !== String(f.id); });
        persist(); persistFolders();
        var client = await sb();
        if (client && /^[0-9a-f-]{36}$/i.test(f.id)) { try { await client.from('qr_folders').delete().eq('id', f.id); } catch (e) {} }
        populateFilters(); renderLibrary();
      });
    });
  }
  async function addFolder() {
    var name = window.prompt('Folder name:');
    if (!name || !name.trim()) return;
    name = name.trim().slice(0, 60);
    var client = await sb();
    var user = client ? await sessionUser() : null;
    var folder = { id: 'local-' + Date.now(), name: name, color: '#6A5AE0' };
    if (client && user) {
      try {
        var res = await client.from('qr_folders').insert([{ user_id: user.id, name: name, color: folder.color }]).select().single();
        if (res.data) folder = res.data;
      } catch (e) {}
    }
    folders.push(folder);
    persistFolders();
    populateFilters();
    toast('Folder created');
  }

  /* ---------- cloud sync ---------- */
  var syncBackoff = 0, lastSync = 0;
  async function syncCloud(interactive) {
    if (!interactive && Date.now() - lastSync < syncBackoff) return;
    lastSync = Date.now();
    var client = await sb();
    var status = $('#storageStatus');
    if (!client) { status.textContent = 'Local storage'; if (interactive) toast('Cloud unavailable offline — your codes stay on this device.', true); return; }
    var user = await sessionUser();
    if (!user) { status.textContent = 'Local storage'; if (interactive) toast('Sign in first to sync.', true); return; }
    try {
      if (!sessionStorage.getItem('qube_invites_checked')) {
        try { await client.rpc('accept_qr_workspace_invites'); sessionStorage.setItem('qube_invites_checked', '1'); } catch (e) {}
      }
      var results = await Promise.all([
        client.from('qr_codes').select('id, short_code, title, qr_type, is_dynamic, is_paused, folder_id, scans_count, unique_scans_count, qr_data, updated_at').order('updated_at', { ascending: false }).limit(500),
        client.from('qr_folders').select('id, name, color').order('name').limit(100)
      ]);
      if (results[1].data && results[1].data.length) { folders = results[1].data; persistFolders(); }
      if (results[0].error) { syncBackoff = 60000; if (interactive) toast('Cloud sync is unavailable right now.', true); return; }
      syncBackoff = 5000;
      status.textContent = 'Cloud synced ✓';
      (results[0].data || []).forEach(function (row) {
        if (row.qr_data && typeof row.qr_data === 'object') {
          var idx = saved.findIndex(function (x) { return (row.short_code && x.shortCode === row.short_code) || x.id === row.qr_data.id; });
          var merged = Object.assign({}, row.qr_data, {
            cloudId: row.id, scans_count: row.scans_count || 0,
            paused: !!row.is_paused, folderId: row.folder_id || row.qr_data.folderId || null
          });
          if (idx > -1) saved[idx] = Object.assign({}, saved[idx], merged);
          else saved.unshift(merged);
        }
      });
      saved.forEach(function (q) { if (q.thumb && !/^data:image\//.test(q.thumb)) q.thumb = ''; });
      persist();
      populateFilters();
      renderLibrary();
      if (interactive) toast('Synced ' + saved.length + ' codes');
    } catch (e) {
      syncBackoff = 60000;
      status.textContent = 'Sync failed — local copy kept';
    }
  }

  /* ---------- stats ---------- */
  function populateStatsCodes() {
    var sel = $('#statsCode');
    var dyn = saved.filter(function (q) { return q.isDynamic && q.shortCode; });
    sel.innerHTML = dyn.length ? dyn.map(function (q) { return '<option value="' + esc(q.shortCode) + '">' + esc(nameOf(q)) + '</option>'; }).join('') : '<option value="">No dynamic codes yet</option>';
  }
  async function loadAnalytics(code) {
    var rows = [], events = [];
    if (window.DYNAMIC_QR && code) {
      var d = DYNAMIC_QR.getByCode(code);
      ((d && d.analytics) || []).forEach(function (a) {
        rows.push({ time: a.time, device: a.device, browser: a.browser, os: a.os, country: a.country, city: a.city, language: a.language, referrer: a.referrer, visitor: a.ip });
      });
    }
    var client = await sb();
    if (client && code) {
      try {
        var sr = await client.from('qr_scans').select('scanned_at, device_type, browser, os, country, city, language, referer, ip_hash').eq('short_code', code).order('scanned_at', { ascending: false }).limit(2000);
        ((sr.data) || []).forEach(function (r) {
          rows.push({ time: r.scanned_at, device: r.device_type, browser: r.browser, os: r.os, country: r.country, city: r.city, language: r.language, referrer: r.referer, visitor: r.ip_hash });
        });
        var er = await client.from('qr_events').select('event_name, event_value, created_at').eq('short_code', code).order('created_at', { ascending: false }).limit(500);
        events = er.data || [];
      } catch (e) {}
    }
    rows.sort(function (a, b) { return new Date(b.time) - new Date(a.time); });
    return { rows: rows, events: events };
  }
  function tally(rows, key) {
    var m = {};
    rows.forEach(function (r) { var k = r[key] || 'Unknown'; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
  }
  async function renderStats() {
    populateStatsCodes();
    var code = $('#statsCode').value;
    if (!code) {
      $('#stTotal').textContent = '0'; $('#stUnique').textContent = '0'; $('#stToday').textContent = '0'; $('#stWeek').textContent = '0';
      $('#statsChartNote').textContent = 'Create a dynamic code in the Studio to see analytics here.';
      $('#statsBreakdowns').innerHTML = '';
      $('#recentScansBody').innerHTML = '<tr><td colspan="7" class="mut">No dynamic codes yet.</td></tr>';
      return;
    }
    var data = await loadAnalytics(code);
    var cutoff = new Date(Date.now() - statsDays * 86400000);
    var inRange = data.rows.filter(function (r) { return new Date(r.time) >= cutoff; });
    var today = new Date().toISOString().split('T')[0];
    var weekCut = new Date(Date.now() - 7 * 86400000);
    var visitors = new Set(inRange.map(function (r) { return r.visitor; }).filter(Boolean));
    $('#stTotal').textContent = inRange.length;
    $('#stUnique').textContent = visitors.size;
    $('#stToday').textContent = inRange.filter(function (r) { return String(r.time).startsWith(today); }).length;
    $('#stWeek').textContent = inRange.filter(function (r) { return new Date(r.time) >= weekCut; }).length;
    $('#statsChartNote').textContent = code + ' · last ' + (statsDays >= 3650 ? 'all time' : statsDays + ' days');

    var byDay = {};
    inRange.forEach(function (r) { var d = String(r.time).split('T')[0]; byDay[d] = (byDay[d] || 0) + 1; });
    var labels = Object.keys(byDay).sort();
    var counts = labels.map(function (l) { return byDay[l] || 0; });
    await loadChartLib();
    if (window.Chart) {
      var cv = $('#statsChart');
      if (chartInst) chartInst.destroy();
      chartInst = new Chart(cv, {
        type: 'line',
        data: { labels: labels, datasets: [{ label: 'Scans', data: counts, borderColor: '#8B7CFF', backgroundColor: 'rgba(139,124,255,.18)', fill: true, tension: .35, pointRadius: 2 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { ticks: { maxTicksLimit: 8 } } } }
      });
    }
    var fields = [['country', 'Countries'], ['device', 'Devices'], ['browser', 'Browsers'], ['os', 'Operating systems']];
    $('#statsBreakdowns').innerHTML = fields.map(function (f) {
      var top = tally(inRange, f[0]);
      return '<div class="panel"><h3 style="font-size:15px;margin-bottom:8px">' + f[1] + '</h3>' + (top.length ? top.map(function (kv) { return '<div class="row" style="justify-content:space-between;padding:3px 0"><span>' + esc(kv[0]) + '</span><strong>' + kv[1] + '</strong></div>'; }).join('') : '<p class="mut small">No scans in range.</p>') + '</div>';
    }).join('') +
      '<div class="panel"><h3 style="font-size:15px;margin-bottom:8px">Custom events</h3>' + (data.events.length
        ? data.events.slice(0, 8).map(function (e) { return '<div class="row" style="justify-content:space-between;padding:3px 0"><span>' + esc(e.event_name) + (e.event_value ? ' · ' + esc(e.event_value) : '') + '</span><span class="mut small">' + esc(String(e.created_at || '').slice(0, 10)) + '</span></div>'; }).join('')
        : '<p class="mut small">No pixel events yet. Add GA4 / GTM / Meta IDs when you create the code.</p>') + '</div>' +
      '<div class="panel"><h3 style="font-size:15px;margin-bottom:8px">Export</h3><p class="mut small">CSV opens in Sheets/Excel. XLS is an Excel-ready sheet.</p></div>';
    $('#recentScansBody').innerHTML = inRange.slice(0, 25).map(function (r) {
      return '<tr><td>' + esc(String(r.time || '').replace('T', ' ').slice(0, 19)) + '</td><td>' + esc(r.device || 'Unknown') + '</td><td>' + esc([r.browser, r.os].filter(Boolean).join(' / ') || 'Unknown') + '</td><td>' + esc(r.country || 'Unknown') + '</td><td>' + esc(r.city || 'Unknown') + '</td><td>' + esc(r.language || 'Unknown') + '</td><td>' + esc(r.referrer || 'Direct') + '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="mut">No scans in this range yet.</td></tr>';
    $('#view-stats').dataset.code = code;
    $('#view-stats').dataset.rows = JSON.stringify(inRange);
  }
  var chartPromise = null;
  function loadChartLib() {
    if (window.Chart) return Promise.resolve();
    if (chartPromise) return chartPromise;
    chartPromise = new Promise(function (res) {
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js';
      s.integrity = 'sha384-vsrfeLOOY6KuIYKDlmVH5UiBmgIdB1oEf7p01YgWHuqmOHfZr374+odEv96n9tNC';
      s.crossOrigin = 'anonymous';
      s.onload = res; s.onerror = res;
      document.head.appendChild(s);
    });
    return chartPromise;
  }
  function statsRows() {
    try { return JSON.parse($('#view-stats').dataset.rows || '[]'); } catch (e) { return []; }
  }
  function downloadText(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' }));
    a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  /* ---------- templates view ---------- */
  var BUILTIN = [
    ['Minimal', 'Clean square modules, no frame.'],
    ['Studio', 'Rounded modules, scan bar, violet + coral eyes.'],
    ['Neon', 'Dark canvas, glowing dots for screens.'],
    ['Polaroid', 'Photo-card frame with a caption line.'],
    ['Ticket', 'Dashed coupon edge on warm paper.'],
    ['Ocean', 'Classy modules in deep teal and amber.']
  ];
  async function renderTemplates() {
    $('#templateGrid').innerHTML = BUILTIN.map(function (b) {
      return '<article class="qr-card" style="cursor:default"><h3>' + esc(b[0]) + '</h3><p class="mut small">' + esc(b[1]) + '</p><div class="foot"><span class="pill">Built-in</span><span style="flex:1"></span><button class="btn sm" type="button" data-builtin="' + esc(b[0]) + '">Use in Studio</button></div></article>';
    }).join('');
    $$('#templateGrid [data-builtin]').forEach(function (btn) {
      btn.addEventListener('click', function () { location.href = '/qube-studio?template=' + encodeURIComponent(btn.dataset.builtin); });
    });

    var local = [];
    try { local = (window.DYNAMIC_QR && DYNAMIC_QR.templates.getAll()) || []; } catch (e) {}
    var mine = local.filter(function (t) { return t && t.design_config; });
    var client = await sb();
    var user = client ? await sessionUser() : null;
    if (client && user) {
      try {
        var r = await client.from('qr_templates').select('id, name, qr_type, design_config, created_at').order('created_at', { ascending: false }).limit(50);
        (r.data || []).forEach(function (t) { mine.push({ id: 'cloud-' + t.id, name: t.name, qr_type: t.qr_type, design_config: t.design_config, cloudId: t.id }); });
      } catch (e) {}
    }
    $('#savedTemplates').innerHTML = mine.length
      ? mine.slice(0, 12).map(function (t) {
          return '<div class="row" style="justify-content:space-between;border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:var(--surface)"><span><strong>' + esc(t.name) + '</strong> <span class="mut small">' + esc(t.qr_type || 'url') + '</span></span><span class="row"><button class="btn sm" type="button" data-use-tmpl="' + esc(t.id) + '">Use</button>' + (String(t.id).startsWith('cloud-') ? '' : '<button class="btn sm ghost danger" type="button" data-del-tmpl2="' + esc(t.id) + '">Delete</button>') + '</span></div>';
        }).join('')
      : '<p class="mut small">None yet. In the Studio, design a code and choose “Save as template”.</p>';
    $$('#savedTemplates [data-use-tmpl]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = mine.find(function (x) { return String(x.id) === String(b.dataset.useTmpl); });
        if (!t) return;
        try { sessionStorage.setItem('qube_pending_template', JSON.stringify(t.design_config)); } catch (e) {}
        location.href = '/qube-studio' + (t.qr_type ? '?type=' + encodeURIComponent(t.qr_type) : '');
      });
    });
    $$('#savedTemplates [data-del-tmpl2]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (window.DYNAMIC_QR) DYNAMIC_QR.templates.delete(b.dataset.delTmpl2);
        toast('Template deleted');
        renderTemplates();
      });
    });
  }

  /* ---------- team / domains / api ---------- */
  function rowSkeletonHtml(rows) {
    var out = '';
    for (var i = 0; i < (rows || 2); i++) {
      out += '<div class="col-sk-qube-card" aria-hidden="true" style="margin-bottom:10px"><span class="col-skel-bar" style="width:42%;height:16px"></span><span class="col-skel-bar" style="width:74%;height:12px"></span></div>';
    }
    return out;
  }

  async function renderTeam() {
    var host = $('#teamBody');
    host.innerHTML = rowSkeletonHtml(2);
    var client = await sb();
    var user = client ? await sessionUser() : null;
    if (!client || !user) { host.innerHTML = '<div class="empty"><h3>Sign in to build a team</h3><p>Workspaces sync codes, folders and roles across people.</p><button class="btn pri" type="button" id="teamSignin" style="margin-top:14px">Sign in</button></div>'; var b = $('#teamSignin'); if (b) b.addEventListener('click', signIn); return; }
    var wsRes = await client.from('qr_workspaces').select('id, name, owner_id, created_at').order('created_at', { ascending: false }).limit(50);
    var workspaces = wsRes.data || [];
    var memRes = workspaces.length ? await client.from('qr_workspace_members').select('id, workspace_id, user_id, email, role, status').limit(500) : { data: [] };
    var members = memRes.data || [];
    host.innerHTML =
      '<div class="panel" style="margin-bottom:16px"><div class="panel-h"><div><h3 style="font-size:17px">Create a workspace</h3><p class="d">You own it; invite editors and viewers by email.</p></div></div><div class="row"><input class="fi" id="wsNameInput" type="text" placeholder="Acme Marketing" style="flex:1;min-width:180px" /><button class="btn pri" type="button" id="wsCreateBtn">Create</button></div></div>' +
      (workspaces.length ? workspaces.map(function (w) {
        var mine = members.filter(function (m) { return m.workspace_id === w.id; });
        return '<div class="panel" style="margin-bottom:14px"><div class="panel-h"><div><h3 style="font-size:17px">' + esc(w.name) + '</h3><p class="d">' + (w.owner_id === user.id ? 'You own this workspace' : 'Shared with you') + ' · ' + mine.length + ' members</p></div></div>' +
          '<div class="stack">' + (mine.length ? mine.map(function (m) { return '<div class="row" style="justify-content:space-between"><span>' + esc(m.email) + ' <span class="pill">' + esc(m.role) + '</span> <span class="pill ' + (m.status === 'active' ? 'ok' : 'warn') + '">' + esc(m.status) + '</span></span>' + (m.role !== 'owner' ? '<button class="btn sm ghost danger" type="button" data-rm-member="' + m.id + '">Remove</button>' : '') + '</div>'; }).join('') : '<p class="mut small">No members yet.</p>') + '</div>' +
          '<div class="row" style="margin-top:12px"><input class="fi" type="email" placeholder="teammate@example.com" id="inv-' + w.id + '" style="flex:1;min-width:180px" /><select class="fi" id="invrole-' + w.id + '" style="width:auto"><option value="editor">Editor</option><option value="admin">Admin</option><option value="viewer">Viewer</option></select><button class="btn" type="button" data-invite="' + w.id + '">Invite</button></div></div>';
      }).join('') : '<div class="empty"><h3>No workspaces yet</h3><p>Create one above, then invite your team.</p></div>');
    var createBtn = $('#wsCreateBtn');
    if (createBtn) createBtn.addEventListener('click', async function () {
      var name = ($('#wsNameInput').value || '').trim();
      if (!name) { toast('Name the workspace first.', true); return; }
      var ins = await client.from('qr_workspaces').insert([{ name: name, owner_id: user.id }]);
      if (ins.error) { toast('Could not create workspace.', true); return; }
      toast('Workspace created');
      renderTeam();
    });
    $$('#teamBody [data-invite]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var wsId = b.dataset.invite;
        var email = ($('#inv-' + wsId).value || '').trim().toLowerCase();
        var role = $('#invrole-' + wsId).value || 'editor';
        if (!email.includes('@')) { toast('Enter a valid email.', true); return; }
        var up = await client.from('qr_workspace_members').upsert([{ workspace_id: wsId, email: email, role: role, status: 'invited', invited_by: user.id }], { onConflict: 'workspace_id,email' });
        if (up.error) { toast('Invite failed — do you own this workspace?', true); return; }
        toast('Invited ' + email);
        renderTeam();
      });
    });
    $$('#teamBody [data-rm-member]').forEach(function (b) {
      b.addEventListener('click', async function () {
        await client.from('qr_workspace_members').delete().eq('id', b.dataset.rmMember);
        toast('Member removed');
        renderTeam();
      });
    });
  }
  async function renderDomains() {
    var host = $('#domainsBody');
    host.innerHTML = rowSkeletonHtml(2);
    var client = await sb();
    var user = client ? await sessionUser() : null;
    if (!client || !user) { host.innerHTML = '<div class="empty"><h3>Sign in to add a domain</h3><p>Custom domains brand your short links, e.g. go.yourbrand.com.</p></div>'; return; }
    var res = await client.from('qr_custom_domains').select('*').order('created_at', { ascending: false });
    var list = res.data || [];
    host.innerHTML =
      '<div class="panel" style="margin-bottom:16px"><div class="panel-h"><div><h3 style="font-size:17px">Add a domain</h3><p class="d">We will give you a TXT token and a CNAME target.</p></div></div><div class="row"><input class="fi" id="newDomInput" type="text" placeholder="go.yourbrand.com" style="flex:1;min-width:180px" /><button class="btn pri" type="button" id="addDomBtn">Add domain</button></div></div>' +
      (list.length ? list.map(function (d) {
        return '<div class="panel" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><strong>' + esc(d.domain) + '</strong><span class="row"><span class="pill ' + (d.verified ? 'ok' : 'warn') + '">' + (d.verified ? 'Verified' : 'Pending') + '</span><span class="pill">SSL: ' + esc(d.ssl_status || 'pending') + '</span></span></div>' +
          '<div class="stack" style="margin-top:12px"><p class="small mut" style="margin:0">1 · Add DNS TXT record <span class="mono">_qube-verify.' + esc(d.domain) + '</span> = <span class="mono">' + esc(d.verification_token) + '</span></p>' +
          '<p class="small mut" style="margin:0">2 · Point the host to <span class="mono">' + esc(d.cname_target) + '</span> (CNAME), then verify.</p></div>' +
          '<div class="row" style="margin-top:12px">' + (d.verified ? '' : '<button class="btn sm pri" type="button" data-verify-dom="' + d.id + '">Verify now</button>') + '<button class="btn sm danger" type="button" data-del-dom="' + d.id + '">Remove</button></div></div>';
      }).join('') : '<div class="empty"><h3>No domains yet</h3><p>Add one above — for example go.yourbrand.com.</p></div>');
    var addBtn = $('#addDomBtn');
    if (addBtn) addBtn.addEventListener('click', async function () {
      var dom = ($('#newDomInput').value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!dom.includes('.')) { toast('Enter a full hostname like go.example.com.', true); return; }
      var ins = await client.from('qr_custom_domains').insert([{ user_id: user.id, domain: dom }]);
      if (ins.error) { toast('Could not add that domain.', true); return; }
      toast('Domain added — add the TXT record, then verify');
      renderDomains();
    });
    $$('#domainsBody [data-verify-dom]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var d = list.find(function (x) { return x.id === b.dataset.verifyDom; });
        if (!d) return;
        var ok = false;
        try {
          var r = await fetch('https://dns.google/resolve?name=_qube-verify.' + encodeURIComponent(d.domain) + '&type=TXT');
          var j = await r.json();
          var answers = ((j.Answer || []).map(function (a) { return String(a.data || '').replace(/"/g, ''); })).join(' ');
          ok = answers.indexOf(d.verification_token) > -1;
        } catch (e) {}
        if (ok) {
          await client.from('qr_custom_domains').update({ verified: true, ssl_status: 'active' }).eq('id', d.id);
          toast('Domain verified ✓');
        } else {
          toast('TXT record not found yet — DNS can take a few minutes.', true);
        }
        renderDomains();
      });
    });
    $$('#domainsBody [data-del-dom]').forEach(function (b) {
      b.addEventListener('click', async function () {
        await client.from('qr_custom_domains').delete().eq('id', b.dataset.delDom);
        toast('Domain removed');
        renderDomains();
      });
    });
  }
  async function sha256Hex(text) {
    if (window.DYNAMIC_QR && DYNAMIC_QR.sha256Hex) return DYNAMIC_QR.sha256Hex(text);
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  async function renderApi() {
    var host = $('#apiBody');
    host.innerHTML = rowSkeletonHtml(2);
    var client = await sb();
    var user = client ? await sessionUser() : null;
    if (!client || !user) { host.innerHTML = '<div class="empty"><h3>Sign in to manage API keys</h3><p>Keys let your systems create codes without opening the Studio.</p></div>'; return; }
    var res = await client.from('qr_api_keys').select('id, name, key_prefix, last_used_at, revoked_at, created_at').is('revoked_at', null).order('created_at', { ascending: false });
    var list = res.data || [];
    host.innerHTML =
      '<div class="panel" style="margin-bottom:16px"><div class="panel-h"><div><h3 style="font-size:17px">Create a key</h3><p class="d">Shown once. We store only a SHA-256 hash.</p></div></div><div class="row"><input class="fi" id="newKeyName" type="text" placeholder="Production key" style="flex:1;min-width:180px" /><button class="btn pri" type="button" id="createKeyBtn">Create key</button></div></div>' +
      (list.length ? list.map(function (k) {
        return '<div class="row" style="justify-content:space-between;border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:var(--surface);margin-bottom:8px"><span><strong>' + esc(k.name) + '</strong> <span class="mono mut small">' + esc(k.key_prefix) + '…</span><span class="mut small"> · created ' + esc(String(k.created_at || '').slice(0, 10)) + (k.last_used_at ? ' · last used ' + esc(String(k.last_used_at).slice(0, 10)) : '') + '</span></span><button class="btn sm danger" type="button" data-revoke-key="' + k.id + '">Revoke</button></div>';
      }).join('') : '<div class="empty"><h3>No API keys yet</h3><p>Create your first key above.</p></div>');
    var createBtn = $('#createKeyBtn');
    if (createBtn) createBtn.addEventListener('click', async function () {
      var name = ($('#newKeyName').value || '').trim() || 'Qube API key';
      var bytes = crypto.getRandomValues(new Uint8Array(24));
      var hex = Array.from(bytes).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      var raw = 'qube_live_' + hex;
      var hash = await sha256Hex(raw);
      var ins = await client.from('qr_api_keys').insert([{ user_id: user.id, name: name, key_prefix: raw.slice(0, 14), key_hash: hash }]);
      if (ins.error) { toast('Could not create key.', true); return; }
      $('#newKeyOut').value = raw;
      $('#scrim').classList.add('on');
      $('#keyModal').classList.add('on');
      renderApi();
    });
    $$('#apiBody [data-revoke-key]').forEach(function (b) {
      b.addEventListener('click', async function () {
        await client.from('qr_api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', b.dataset.revokeKey);
        toast('Key revoked');
        renderApi();
      });
    });
  }

  /* ---------- auth / settings ---------- */
  async function refreshAuthUI() {
    var user = await sessionUser();
    var btn = $('#authBtn');
    var line = $('#accountLine');
    var acctBtn = $('#accountBtn');
    if (user) {
      btn.textContent = (user.email || 'Account').split('@')[0];
      if (line) line.textContent = 'Signed in as ' + user.email + ' — cloud sync on.';
      if (acctBtn) acctBtn.textContent = 'Sign out';
    } else {
      btn.textContent = 'Sign in';
      if (line) line.textContent = 'Not signed in — codes live on this device.';
      if (acctBtn) acctBtn.textContent = 'Sign in';
    }
    return user;
  }
  async function signIn() {
    var client = await sb();
    if (!client) { toast('Cloud client unavailable right now.', true); return; }
    var res = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/qube-library' } });
    if (res.error) toast('Sign-in could not start: ' + res.error.message, true);
  }
  async function signOut() {
    var client = await sb();
    if (client) { try { await client.auth.signOut(); } catch (e) {} }
    toast('Signed out — local codes kept');
    refreshAuthUI();
  }

  /* ---------- view switching + boot ---------- */
  function switchLibView(view) {
    ['dashboard', 'library', 'stats', 'templates', 'team', 'domains', 'api', 'settings'].forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (el) el.style.display = v === view ? '' : 'none';
    });
    $$('[data-libview]').forEach(function (b) { b.classList.toggle('act', b.dataset.libview === view); });
    if (view === 'dashboard') renderDashboard();
    if (view === 'stats') renderStats();
    if (view === 'templates') renderTemplates();
    if (view === 'team') renderTeam();
    if (view === 'domains') renderDomains();
    if (view === 'api') renderApi();
    if (window.ColProgressiveLoader && typeof window.ColProgressiveLoader.refresh === 'function') {
      requestAnimationFrame(function () { window.ColProgressiveLoader.refresh(); });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function init() {
    $$('[data-libview]').forEach(function (b) { b.addEventListener('click', function () { switchLibView(b.dataset.libview); }); });
    $('#libSearch').addEventListener('input', renderLibrary);
    $('#libTypeFilter').addEventListener('change', renderLibrary);
    $('#libFolderFilter').addEventListener('change', function () { renderLibrary(); renderFolderNav(); });
    $('#libSort').addEventListener('change', renderLibrary);
    $('#viewGridBtn').addEventListener('click', function () { viewMode = 'grid'; Storage.set('qube_view', 'grid'); renderLibrary(); });
    $('#viewListBtn').addEventListener('click', function () { viewMode = 'list'; Storage.set('qube_view', 'list'); renderLibrary(); });
    $('#addFolderBtn').addEventListener('click', addFolder);
    $('#inspClose').addEventListener('click', closeInspector);
    $('#scrim').addEventListener('click', function () { closeInspector(); $('#keyModal').classList.remove('on'); $('#scrim').classList.remove('on'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeInspector(); $('#keyModal').classList.remove('on'); $('#scrim').classList.remove('on'); } });
    $('#keyCopyBtn').addEventListener('click', function () { var v = $('#newKeyOut').value; if (v) navigator.clipboard.writeText(v).then(function () { toast('Key copied'); }); });
    $('#keyDoneBtn').addEventListener('click', function () { $('#keyModal').classList.remove('on'); $('#scrim').classList.remove('on'); });
    $('#authBtn').addEventListener('click', async function () { var u = await sessionUser(); if (u) { if (window.confirm('Sign out of Qube? Local codes stay on this device.')) signOut(); } else signIn(); });
    $('#accountBtn').addEventListener('click', async function () { var u = await sessionUser(); if (u) { if (window.confirm('Sign out?')) signOut(); } else signIn(); });
    window.addEventListener('col-auth-changed', function () { refreshAuthUI(); syncCloud(false); });
    $('#themeBtn').addEventListener('click', function () {
      var light = document.documentElement.classList.toggle('lm');
      document.body.classList.toggle('lm', light);
      try { localStorage.setItem('theme', light ? 'light' : 'dark'); } catch (e) {}
    });
    // stats controls
    $$('#statsRange button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('#statsRange button').forEach(function (x) { x.classList.toggle('act', x === b); });
        statsDays = parseInt(b.dataset.days, 10) || 30;
        renderStats();
      });
    });
    $('#statsCode').addEventListener('change', renderStats);
    $('#expCsvBtn').addEventListener('click', function () {
      var code = $('#statsCode').value;
      if (!code) return;
      var rows = statsRows();
      var cell = function (v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
      var csv = ['Time,Device,Browser,OS,Country,City,Language,Referrer,Visitor'].concat(rows.map(function (r) { return [r.time, r.device, r.browser, r.os, r.country, r.city, r.language, r.referrer, r.visitor].map(cell).join(','); })).join('\n');
      downloadText('qube-' + code + '-scans.csv', csv, 'text/csv');
      toast('CSV downloaded');
    });
    $('#expXlsBtn').addEventListener('click', function () {
      var code = $('#statsCode').value;
      if (!code || !window.DYNAMIC_QR) return;
      var rows = statsRows().map(function (r) { return { code: code, time: r.time, country: r.country, city: r.city, device: r.device, os: r.os, browser: r.browser, language: r.language, referrer: r.referrer, visitor: r.visitor }; });
      downloadText('qube-' + code + '-scans.xls', DYNAMIC_QR.exportXLS(rows, 'Qube Scans'), 'application/vnd.ms-excel');
      toast('XLS downloaded');
    });
    $('#resetScansBtn').addEventListener('click', async function () {
      var code = $('#statsCode').value;
      if (!code || !window.confirm('Reset all scan analytics for this code?')) return;
      if (window.DYNAMIC_QR) await DYNAMIC_QR.resetScans(code);
      toast('Scans reset');
      renderStats(); renderLibrary();
    });
    // settings
    $('#exportJsonBtn').addEventListener('click', function () {
      downloadText('qube-library-backup.json', JSON.stringify({ app: 'qube', exportedAt: new Date().toISOString(), codes: saved, folders: folders }, null, 2), 'application/json');
      toast('Backup downloaded');
    });
    $('#importJsonBtn').addEventListener('click', function () { $('#importFile').click(); });
    $('#importFile').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var data = JSON.parse(String(r.result || ''));
          var codes = Array.isArray(data) ? data : (data.codes || []);
          var added = 0;
          codes.forEach(function (c) {
            if (!c || !c.opts) return;
            var exists = saved.some(function (x) { return x.id === c.id || (c.shortCode && x.shortCode === c.shortCode); });
            if (!exists) { saved.unshift(c); added++; }
          });
          if (Array.isArray(data.folders)) data.folders.forEach(function (f2) { if (!folders.some(function (x) { return String(x.id) === String(f2.id); })) folders.push(f2); });
          persist(); persistFolders();
          populateFilters(); renderLibrary();
          toast('Imported ' + added + ' codes');
        } catch (e) { toast('That file is not a Qube backup.', true); }
      };
      r.readAsText(f); this.value = '';
    });
    $('#clearAllBtn').addEventListener('click', function () {
      if (!window.confirm('Remove every code from this device? Cloud copies are not deleted.')) return;
      saved = [];
      persist();
      populateFilters(); renderLibrary();
      toast('Local library cleared');
    });
    var df = $('#defFormat'), ds = $('#defSize');
    try {
      var sf = localStorage.getItem('col_qr_def_fmt'); if (sf) df.value = sf;
      var ss = localStorage.getItem('col_qr_def_sz'); if (ss) ds.value = String(ss);
    } catch (e) {}
    df.addEventListener('change', function () { try { localStorage.setItem('col_qr_def_fmt', df.value); } catch (e) {} });
    ds.addEventListener('change', function () { try { localStorage.setItem('col_qr_def_sz', ds.value); } catch (e) {} });

    populateFilters();
    renderLibrary();
    refreshAuthUI();
    syncCloud(false);
    // deep link: #stats etc. Default landing view is the dashboard.
    var h = (location.hash || '').replace('#', '');
    if (['dashboard', 'library', 'stats', 'templates', 'team', 'domains', 'api', 'settings'].includes(h)) switchLibView(h);
    else switchLibView('dashboard');
  }

  var tries = 0;
  (function boot() {
    if (window.DYNAMIC_QR) { init(); return; }
    if (++tries < 40) setTimeout(boot, 150);
    else init();
  })();
})();
