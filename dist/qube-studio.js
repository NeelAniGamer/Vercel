/* Qube Studio — editor logic. Reuses qr-compose.js (QRC) and qr-dynamic.js (DYNAMIC_QR). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var g = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
  var toastEl = $('#toast');
  function toast(msg, err) {
    toastEl.textContent = msg;
    toastEl.className = 'toast on' + (err ? ' err' : '');
    clearTimeout(window._qt);
    window._qt = setTimeout(function () { toastEl.classList.remove('on'); }, 3000);
  }
  window.toast = toast;

  var Storage = {
    get: function (k) { try { var c = window.ColCookie ? window.ColCookie.get(k) : null; return c !== null ? c : localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { if (window.ColCookie) window.ColCookie.set(k, v, 365); localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  };

  function icon(paths) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>'; }
  var IC = {
    link: icon('<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'),
    menu: icon('<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 1-2 2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>'),
    card: icon('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/><path d="M19 11v6m-3-3h6"/>'),
    hub: icon('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'),
    star: icon('<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>'),
    ticket: icon('<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 1-2-2H4a2 2 0 0 1-2 2Z"/><line x1="13" y1="5" x2="13" y2="19" stroke-dasharray="2 2"/>'),
    pay: icon('<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>'),
    app: icon('<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>'),
    cal: icon('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>'),
    ev: icon('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="m9 16 2 2 4-4"/>'),
    pdf: icon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>'),
    img: icon('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>'),
    vid: icon('<polygon points="5 3 19 12 5 21 5 3"/>'),
    biz: icon('<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="9" y1="22" x2="9" y2="18"/><line x1="15" y1="22" x2="15" y2="18"/>'),
    soc: icon('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>'),
    pin: icon('<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>'),
    form: icon('<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>'),
    page: icon('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>'),
    mp3: icon('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
    list: icon('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>'),
    box: icon('<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>'),
    barcode: icon('<path d="M3 5v14M7 5v14M11 5v14M15 5v14M19 5v14"/><rect x="1" y="3" width="22" height="18" rx="2"/>'),
    upi: icon('<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'),
    wifi: icon('<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>'),
    contact: icon('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
    wa: icon('<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 0 1 2.5 12 8.5 8.5 0 0 1 12 3.5a8.5 8.5 0 0 1 9 8z"/>'),
    mail: icon('<rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/>'),
    sms: icon('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
    phone: icon('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 0 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>'),
    btc: icon('<circle cx="12" cy="12" r="10"/><path d="M9.5 8h4a2 2 0 0 1 0 4h-4zm0 4h4.5a2 2 0 0 1 0 4H9.5zM11 6v2m0 8v2"/>'),
    geo: icon('<polygon points="3 11 22 2 13 21 11 13 3 11"/>'),
    txt: icon('<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>')
  };

  var DYN = [
    ['url', 'dynamic', 'Website Link', 'Editable URL with analytics & smart rules', IC.link],
    ['menu', 'payments', 'Digital Menu', 'Full café/restaurant menu card with prices', IC.menu],
    ['vcard+', 'contact', 'Contact+ Card', 'Mobile digital business card + .vcf save', IC.card],
    ['links', 'dynamic', 'Link-in-Bio', 'Branded multi-button link hub', IC.hub],
    ['feedback', 'payments', 'Review Gate', '4–5 stars to Google, 1–3 stars private', IC.star],
    ['coupon', 'payments', 'Coupon & Deal', 'Promo code card with expiry', IC.ticket],
    ['payment', 'payments', 'Payment Page', 'Checkout + optional UPI card', IC.pay],
    ['appstore', 'dynamic', 'App Store Router', 'Right store, automatically', IC.app],
    ['calendar', 'contact', 'Calendar RSVP', 'One-tap .ics + Google Calendar', IC.cal],
    ['event', 'contact', 'Event & Tickets', 'Event page with venue & ticket CTA', IC.ev],
    ['pdf', 'dynamic', 'PDF Showcase', 'Branded download & preview card', IC.pdf],
    ['images', 'dynamic', 'Photo Gallery', 'Multi-image grid on scan', IC.img],
    ['video', 'dynamic', 'Video Card', 'Embedded YouTube / Vimeo showcase', IC.vid],
    ['business', 'contact', 'Business Page', 'Store hours, phone, website & intro', IC.biz],
    ['social', 'dynamic', 'Social Profile', 'Direct profile link with analytics', IC.soc],
    ['maps', 'contact', 'Location Pin', 'Google / Apple Maps directions', IC.pin],
    ['survey', 'payments', 'Survey / Form', 'Responses with optional reward', IC.form],
    ['landing', 'dynamic', 'Landing Page', 'Modular mobile landing page + CTAs', IC.page],
    ['mp3', 'dynamic', 'MP3 / Audio', 'Hosted audio track player', IC.mp3],
    ['playlist', 'dynamic', 'Playlist', 'Multi-track music / podcast hub', IC.list],
    ['product', 'payments', 'Product Info', 'Ingredients, specs & buy CTA', IC.box]
  ];
  var STA = [
    ['gs1', 'static', 'GS1 Digital Link', 'GTIN, lot, expiry, serial', IC.barcode],
    ['upi', 'payments', 'UPI Pay (India)', 'Direct GPay / PhonePe / Paytm', IC.upi],
    ['wifi', 'static', 'Wi-Fi Network', 'Instant scan-to-join', IC.wifi],
    ['vcard', 'contact', 'vCard 3.0', 'Offline contact card (.vcf)', IC.contact],
    ['whatsapp', 'contact', 'WhatsApp Chat', 'Pre-filled WhatsApp message', IC.wa],
    ['email', 'static', 'Email Draft', 'Pre-addressed mailto composer', IC.mail],
    ['sms', 'static', 'SMS Text', 'Pre-filled SMS message', IC.sms],
    ['phone', 'static', 'Phone Call', 'Direct tap-to-dial', IC.phone],
    ['crypto', 'payments', 'Crypto Wallet', 'Bitcoin / Ethereum / Solana URI', IC.btc],
    ['geo', 'static', 'GPS Coordinates', 'Offline latitude & longitude', IC.geo],
    ['text', 'static', 'Plain Text', 'Raw alphanumeric / serial text', IC.txt]
  ];
  var ALL_TYPES = DYN.concat(STA).map(function (t) { return { id: t[0], cat: t[1], name: t[2], desc: t[3], icon: t[4] }; });
  var STATIC_IDS = STA.map(function (t) { return t[0]; });
  function typeById(id) { return ALL_TYPES.find(function (t) { return t.id === id; }) || ALL_TYPES[0]; }

  function F(label, id, opts) {
    opts = opts || {};
    var type = opts.type || 'text';
    var ph = opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '';
    var val = opts.val != null ? ' value="' + esc(opts.val) + '"' : '';
    if (opts.area) return '<div class="field"><label for="' + id + '">' + label + '</label><textarea class="ta" id="' + id + '" rows="' + (opts.rows || 4) + '"' + ph + '>' + esc(opts.val || '') + '</textarea></div>';
    if (opts.select) return '<div class="field"><label for="' + id + '">' + label + '</label><select class="fi" id="' + id + '">' + opts.select.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === opts.val ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>';
    var extra = '';
    if (opts.media) extra = ' <button type="button" class="btn sm ghost media-pick" data-target="' + id + '" data-accept="' + esc(opts.media) + '" data-multi="' + (opts.multi ? '1' : '0') + '">Upload</button>';
    return '<div class="field"><label for="' + id + '">' + label + extra + '</label><input class="fi" id="' + id + '" type="' + type + '"' + ph + val + ' /></div>';
  }
  var FORMS = {
    url: F('Destination URL *', 'f0', { type: 'url', ph: 'https://example.com' }),
    menu: F('Restaurant / Café name *', 'mn0', { ph: 'Artisan Roasters' }) +
      '<div class="grid2">' + F('Tagline / hours', 'mn1', { ph: 'Open 8am – 10pm' }) + F('Order / reserve URL', 'mn2', { type: 'url', ph: 'https://…' }) + '</div>' +
      F('Menu items * (Category | Dish | Price | Note)', 'mn3', { area: true, rows: 6, ph: 'Coffee | Pour Over | ₹240 | Ethiopian' }),
    'vcard+': '<div class="grid2">' + F('Full name *', 'vp0', { ph: 'Aarav Mehta' }) + F('Company', 'vp1', { ph: 'Studio' }) + '</div>' +
      '<div class="grid2">' + F('Job title', 'vp2', { ph: 'Product Lead' }) + F('Phone', 'vp3', { type: 'tel', ph: '+91 98765 43210' }) + '</div>' +
      '<div class="grid2">' + F('Email', 'vp4', { type: 'email', ph: 'hello@example.com' }) + F('Website', 'vp5', { type: 'url', ph: 'https://…' }) + '</div>' +
      F('Address', 'vp6', { ph: 'Mumbai, India' }) + F('Short bio', 'vp7', { ph: 'Designing tools for everyone.' }),
    links: F('Page title *', 'hb0', { ph: 'My links' }) + F('Bio / subtitle', 'hb1', { ph: 'Designer & developer' }) + F('Buttons * (Label | URL, one per line)', 'hb2', { area: true, rows: 5, ph: 'Portfolio | https://example.com' }),
    feedback: F('Business name *', 'fb0', { ph: 'Café Solis' }) + F('Public review URL (4–5 stars) *', 'fb1', { type: 'url', ph: 'https://g.page/r/…' }) + F('Private feedback URL (1–3 stars)', 'fb2', { ph: 'https://forms.gle/… or mailto:care@example.com' }),
    coupon: '<div class="grid2">' + F('Coupon code *', 'cp0', { ph: 'CRAFT25' }) + F('Brand / store', 'cp1', { ph: 'My Store' }) + '</div>' +
      '<div class="grid2">' + F('Discount %', 'cp2', { type: 'number', ph: '25' }) + F('Valid until', 'cp3', { type: 'date' }) + '</div>' +
      F('Redeem URL', 'cp4', { type: 'url', ph: 'https://store.example.com' }) + F('Terms / note', 'cp5', { ph: 'Valid above ₹500' }),
    payment: F('Checkout / payment URL *', 'pm0', { type: 'url', ph: 'https://buy.stripe.com/…' }) +
      '<div class="grid2">' + F('Amount (optional)', 'pm1', { type: 'number', ph: '499.00' }) + F('Currency', 'pm2', { select: [['INR', 'INR (₹)'], ['USD', 'USD ($)'], ['EUR', 'EUR (€)'], ['GBP', 'GBP (£)']] }) + '</div>' +
      F('Merchant / item description', 'pm3', { ph: 'Workshop pass' }),
    appstore: F('iOS App Store URL *', 'f0', { type: 'url', ph: 'https://apps.apple.com/app/id…' }) + F('Google Play URL *', 'f1', { type: 'url', ph: 'https://play.google.com/store/apps/details?id=…' }),
    calendar: F('Event title *', 'f0', { ph: 'Design review' }) + '<div class="grid2">' + F('Start *', 'f1', { type: 'datetime-local' }) + F('End', 'f2', { type: 'datetime-local' }) + '</div>' + F('Location / meet link', 'f4', { ph: 'Auditorium / Zoom' }) + F('Description', 'f3', { area: true, rows: 3 }),
    event: F('Event name *', 'ev0', { ph: 'Mumbai builders meetup' }) + '<div class="grid2">' + F('Date & time', 'ev1', { type: 'datetime-local' }) + F('Venue / city', 'ev2', { ph: 'Bandra, Mumbai' }) + '</div>' + F('Tickets / RSVP link *', 'ev3', { type: 'url', ph: 'https://lu.ma/…' }) + F('About the event', 'ev4', { area: true, rows: 2 }),
    pdf: F('Document title', 'pf0', { ph: 'Product brochure 2026' }) + F('Hosted PDF URL *', 'pf1', { type: 'url', ph: 'https://example.com/brochure.pdf', media: '.pdf,application/pdf' }) + F('Summary', 'pf2', { ph: '12-page specification' }),
    images: F('Gallery title', 'im0', { ph: 'Showcase gallery' }) + F('Image URLs * (one per line)', 'im1', { area: true, rows: 4, ph: 'https://example.com/photo1.jpg', media: 'image/*', multi: true }),
    video: F('Video title', 'vd0', { ph: 'Product walkthrough' }) + F('YouTube / Vimeo / MP4 URL *', 'vd1', { type: 'url', ph: 'https://youtube.com/watch?v=…', media: 'video/mp4,video/webm,video/quicktime' }) + F('Caption', 'vd2', { ph: 'Watch the 2-minute overview' }),
    landing: F('Page headline *', 'lp0', { ph: 'Welcome to our studio' }) + F('Subtitle / intro', 'lp1', { area: true, rows: 2, ph: 'Everything you need in one scannable page.' }) + F('Cover image URL', 'lp2', { type: 'url', ph: 'https://…', media: 'image/*' }) + F('Highlights (one per line)', 'lp3', { area: true, rows: 3 }) +
      '<div class="grid2">' + F('Primary CTA label *', 'lp4', { ph: 'Explore now' }) + F('Primary CTA URL *', 'lp5', { type: 'url', ph: 'https://…' }) + '</div>' +
      '<div class="grid2">' + F('Secondary CTA label', 'lp6', { ph: 'Contact us' }) + F('Secondary CTA URL', 'lp7', { type: 'url', ph: 'https://…' }) + '</div>',
    mp3: F('Track title *', 'mp0', { ph: 'Morning acoustic mix' }) + F('Artist / host', 'mp1', { ph: 'Studio sessions' }) + F('Audio URL *', 'mp2', { type: 'url', ph: 'https://example.com/track.mp3', media: 'audio/*' }) + F('Cover art URL', 'mp3img', { type: 'url', ph: 'https://…' }),
    playlist: F('Playlist title *', 'pl0', { ph: 'Storefront focus radio' }) + F('Curator / description', 'pl1', { ph: 'Curated weekly tracks' }) + F('Tracks * (Title | Artist | URL)', 'pl2', { area: true, rows: 5, ph: 'Golden Hour | Indie Folk | https://…' }),
    product: '<div class="grid2">' + F('Product name *', 'pr0', { ph: 'Single origin matcha' }) + F('Brand / SKU', 'pr1', { ph: 'SKU-100' }) + '</div>' +
      '<div class="grid2">' + F('Price / pack size', 'pr2', { ph: '₹899 · 100g' }) + F('Certifications', 'pr3', { ph: 'USDA Organic, Vegan' }) + '</div>' +
      F('Ingredients / technical specs *', 'pr4', { area: true, rows: 3 }) + F('Product image URL', 'pr5', { type: 'url', ph: 'https://…', media: 'image/*' }) + F('Buy / reorder URL', 'pr6', { type: 'url', ph: 'https://…' }),
    gs1: '<div class="grid2">' + F('GTIN (8–14 digits) *', 'gs0', { ph: '09506000134352' }) + F('Batch / lot', 'gs1', { ph: 'LOT2026A' }) + '</div>' +
      '<div class="grid2">' + F('Expiry YYMMDD', 'gs2', { ph: '271231' }) + F('Serial number', 'gs3', { ph: 'SN98765' }) + '</div>' +
      F('GS1 resolver domain', 'gs4', { type: 'url', val: 'https://id.gs1.org' }),
    business: F('Business name *', 'bz0', { ph: 'Qube Print Shop' }) + '<div class="grid2">' + F('Tagline', 'bz1', { ph: 'Custom packaging & print' }) + F('Opening hours', 'bz2', { ph: 'Mon–Sat, 9am–8pm' }) + '</div>' +
      '<div class="grid2">' + F('Phone', 'bz3', { type: 'tel', ph: '+91 …' }) + F('Website *', 'bz4', { type: 'url', ph: 'https://…' }) + '</div>',
    social: F('Social profile URL *', 'f0', { type: 'url', ph: 'https://instagram.com/…' }),
    maps: F('Google Maps / location URL *', 'f0', { type: 'url', ph: 'https://maps.google.com/?q=…' }),
    survey: F('Survey / form URL *', 'sv0', { type: 'url', ph: 'https://forms.gle/…' }) + F('Headline', 'sv1', { ph: 'Quick 30-second feedback' }) + F('Reward / incentive', 'sv2', { ph: '10% off after completing' }),
    upi: '<div class="grid2">' + F('UPI ID (VPA) *', 'up0', { ph: 'merchant@okicici' }) + F('Payee name *', 'up1', { ph: 'My Store' }) + '</div>' +
      '<div class="grid2">' + F('Fixed amount ₹ (optional)', 'up2', { type: 'number', ph: 'Leave blank for any amount' }) + F('Payment note', 'up3', { ph: 'Order #104' }) + '</div>',
    wifi: F('Network name (SSID) *', 'wf0', { ph: 'Guest_WiFi_5G' }) + F('Password', 'wf1', { type: 'password', ph: 'Wi-Fi password' }) +
      F('Encryption', 'wf2', { select: [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP (legacy)'], ['', 'Open network']] }) +
      '<label class="ck"><input type="checkbox" id="wf3" /> Hidden SSID</label>',
    vcard: '<div class="grid2">' + F('Full name *', 'vc0', { ph: 'Your name' }) + F('Company', 'vc1', { ph: 'Acme Co' }) + '</div>' +
      '<div class="grid2">' + F('Phone', 'vc2', { ph: '+91 …' }) + F('Email', 'vc3', { type: 'email', ph: 'hello@example.com' }) + '</div>' +
      F('Website', 'vc4', { type: 'url', ph: 'https://example.com' }) + F('Address', 'vc5', { ph: 'City, Country' }),
    whatsapp: F('WhatsApp number (with country code) *', 'wa0', { ph: '+91 98765 43210' }) + F('Pre-filled message', 'wa1', { area: true, rows: 3, ph: 'Hi! I scanned your QR code…' }),
    email: F('Recipient email *', 'em0', { type: 'email', ph: 'hello@example.com' }) + F('Subject', 'em1', { ph: 'Inquiry' }) + F('Message body', 'em2', { area: true, rows: 3 }),
    sms: F('Phone number *', 'sm0', { ph: '+91 …' }) + F('SMS message', 'sm1', { area: true, rows: 3 }),
    phone: F('Phone number *', 'ph0', { type: 'tel', ph: '+91 …' }),
    crypto: '<div class="grid2">' + F('Network', 'cr0', { select: [['bitcoin', 'Bitcoin (BTC)'], ['ethereum', 'Ethereum (ETH)'], ['solana', 'Solana (SOL)']] }) + F('Amount (optional)', 'cr2', { type: 'number', ph: '0.01' }) + '</div>' + F('Wallet address *', 'cr1', { ph: 'bc1q…' }),
    geo: '<div class="grid2">' + F('Latitude *', 'ge0', { ph: '19.0760' }) + F('Longitude *', 'ge1', { ph: '72.8777' }) + '</div>' + F('Label (optional)', 'ge2', { ph: 'Mumbai studio' }),
    text: F('Plain text *', 'f0', { area: true, rows: 4, ph: 'Enter any text to encode offline…' })
  };

  var SAMPLES = {
    url: { f0: 'https://advancedlogiclabs.dpdns.org' },
    upi: { up0: 'qube@okaxis', up1: 'Qube Store', up2: '199', up3: 'Workshop pass' },
    wifi: { wf0: 'Qube_Guest_5G', wf1: 'scan2join', wf2: 'WPA' },
    menu: { mn0: 'Alabaster Coffee Co.', mn1: 'Daily 8am – 10pm', mn2: 'https://advancedlogiclabs.dpdns.org', mn3: 'Coffee | Pour Over | ₹240 | Floral\nBakery | Almond Croissant | ₹190\nCold | Iced Matcha | ₹260' },
    vcard: { vc0: 'Neel Badri', vc1: 'Class Of Learners', vc2: '+91 84336 14159', vc3: 'neelgbadri@col.dpdns.org', vc4: 'https://advancedlogiclabs.dpdns.org', vc5: 'Mumbai, India' },
    'vcard+': { vp0: 'Neel Badri', vp1: 'Class Of Learners', vp2: 'Founder', vp3: '+91 84336 14159', vp4: 'neelgbadri@col.dpdns.org', vp5: 'https://advancedlogiclabs.dpdns.org', vp6: 'Mumbai, India', vp7: 'Building open tools for everyone.' },
    coupon: { cp0: 'CUBE25', cp1: 'Qube Print Shop', cp2: '25', cp3: '2026-12-31', cp4: 'https://advancedlogiclabs.dpdns.org', cp5: 'Valid on sticker sheets' },
    feedback: { fb0: 'Qube Print Shop', fb1: 'https://g.page/r/example', fb2: 'mailto:care@example.com' },
    mp3: { mp0: 'Ambient focus loop', mp1: 'Class Of Learners Audio', mp2: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' }
  };

  function getContent(type) {
    try {
      var enc = function (o) { return window.DYNAMIC_QR.encodePayload(o); };
      switch (type) {
        case 'phone': return 'tel:' + g('ph0').replace(/[^\d+]/g, '');
        case 'upi': {
          var pa = encodeURIComponent(g('up0').trim()), pn = encodeURIComponent(g('up1').trim() || 'Merchant'), am = g('up2').trim(), tn = encodeURIComponent(g('up3').trim());
          return 'upi://pay?pa=' + pa + '&pn=' + pn + (am ? '&am=' + encodeURIComponent(am) : '') + '&cu=INR' + (tn ? '&tn=' + tn : '');
        }
        case 'crypto': {
          var net = g('cr0') || 'bitcoin', addr = g('cr1').trim(), am2 = g('cr2').trim();
          return net + ':' + addr + (am2 ? '?amount=' + encodeURIComponent(am2) : '');
        }
        case 'geo': {
          var lat = g('ge0').trim(), lng = g('ge1').trim(), q = g('ge2').trim();
          return 'geo:' + lat + ',' + lng + (q ? '?q=' + encodeURIComponent(q) : '');
        }
        case 'vcard': {
          var n = g('vc0'), o = g('vc1'), p = g('vc2'), e = g('vc3'), u = g('vc4'), a = g('vc5');
          var parts = n.trim().split(/\s+/); var fam = parts.length > 1 ? parts.pop() : ''; var giv = parts.join(' ');
          return 'BEGIN:VCARD\nVERSION:3.0\nN:' + fam + ';' + giv + ';;;\nFN:' + n + '\nORG:' + o + '\nTEL:' + p + '\nEMAIL:' + e + '\nURL:' + u + '\nADR:;;' + a + ';;;\nEND:VCARD';
        }
        case 'wifi': {
          var s = g('wf0'), pw = g('wf1'), t = g('wf2');
          var wf3 = document.getElementById('wf3');
          var h = wf3 && wf3.checked ? 'true' : 'false';
          var escW = function (x) { return String(x).replace(/([\\;,:"])/g, '\\$1'); };
          return 'WIFI:T:' + (t || 'nopass') + ';S:' + escW(s) + ';' + (t ? 'P:' + escW(pw) + ';' : '') + (h === 'true' ? 'H:true;' : '');
        }
        case 'whatsapp': {
          var ph = g('wa0').replace(/\D/g, ''), m = encodeURIComponent(g('wa1'));
          return 'https://wa.me/' + ph + (m ? '?text=' + m : '');
        }
        case 'email': return 'mailto:' + g('em0') + '?subject=' + encodeURIComponent(g('em1')) + '&body=' + encodeURIComponent(g('em2'));
        case 'sms': return 'sms:' + g('sm0') + '?body=' + encodeURIComponent(g('sm1'));
        case 'appstore': return enc({ t: 'app', title: 'Get the App', ios: g('f0').trim(), android: g('f1').trim() });
        case 'calendar': return enc({ t: 'event', title: g('f0'), start: g('f1'), end: g('f2'), desc: g('f3'), loc: g('f4') });
        case 'event': return enc({ t: 'event', title: g('ev0'), start: g('ev1'), loc: g('ev2'), url: g('ev3'), desc: g('ev4') });
        case 'coupon': return enc({ t: 'coupon', title: g('cp1') || 'Special Offer', code: g('cp0'), off: g('cp2'), expiry: g('cp3'), url: g('cp4'), desc: g('cp5') });
        case 'links': return enc({ t: 'links', title: g('hb0') || 'My Links', desc: g('hb1'), links: g('hb2').split('\n').map(function (l) { var i = l.indexOf('|'); return i > 0 ? { label: l.slice(0, i).trim(), url: l.slice(i + 1).trim() } : { label: l.trim(), url: l.trim() }; }).filter(function (l) { return l.url; }) });
        case 'vcard+': return enc({ t: 'vcard', title: g('vp0'), desc: g('vp7') || [g('vp1'), g('vp2')].filter(Boolean).join(' · '), name: g('vp0'), org: g('vp1'), role: g('vp2'), phone: g('vp3'), email: g('vp4'), url: g('vp5'), adr: g('vp6') });
        case 'menu': return enc({ t: 'menu', title: g('mn0') || 'Digital Menu', desc: g('mn1'), url: g('mn2'), items: g('mn3').split('\n').map(function (l) { return l.split('|').map(function (s) { return s.trim(); }); }).filter(function (a) { return a[0] || a[1]; }) });
        case 'feedback': return enc({ t: 'feedback', title: g('fb0') || 'Share Your Experience', url: g('fb1'), fbUrl: g('fb2') });
        case 'payment': return enc({ t: 'payment', title: g('pm3') || 'Complete Payment', url: g('pm0'), amount: g('pm1'), currency: g('pm2') });
        case 'pdf': return enc({ t: 'pdf', title: g('pf0') || 'Document Preview', url: g('pf1'), desc: g('pf2') });
        case 'images': return enc({ t: 'images', title: g('im0') || 'Photo Gallery', imgs: g('im1').split('\n').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 12) });
        case 'video': return enc({ t: 'video', title: g('vd0') || 'Video Showcase', url: g('vd1'), desc: g('vd2') });
        case 'business': return enc({ t: 'business', title: g('bz0') || 'Business Profile', desc: g('bz1'), hours: g('bz2'), phone: g('bz3'), url: g('bz4') });
        case 'survey': return enc({ t: 'survey', title: g('sv1') || 'Quick Survey', url: g('sv0'), desc: g('sv2') });
        case 'landing': return enc({ t: 'landing', title: g('lp0') || 'Welcome', desc: g('lp1'), img: g('lp2'), bullets: g('lp3').split('\n').map(function (s) { return s.trim(); }).filter(Boolean), ctaLabel: g('lp4'), ctaUrl: g('lp5'), cta2Label: g('lp6'), cta2Url: g('lp7') });
        case 'mp3': return enc({ t: 'mp3', title: g('mp0') || 'Audio Track', artist: g('mp1'), url: g('mp2'), cover: g('mp3img') });
        case 'playlist': return enc({ t: 'playlist', title: g('pl0') || 'Playlist', desc: g('pl1'), tracks: g('pl2').split('\n').map(function (l) { var p = l.split('|').map(function (s) { return s.trim(); }); return p.length >= 3 ? { title: p[0], artist: p[1], url: p.slice(2).join('|') } : { title: p[0], artist: '', url: p[1] || p[0] }; }).filter(function (x) { return x.url; }) });
        case 'product': return enc({ t: 'product', title: g('pr0') || 'Product', sku: g('pr1'), price: g('pr2'), certs: g('pr3').split(',').map(function (s) { return s.trim(); }).filter(Boolean), specs: g('pr4'), img: g('pr5'), url: g('pr6') });
        case 'gs1': {
          var base = (g('gs4') || 'https://id.gs1.org').trim().replace(/\/+$/, '');
          var gtin = g('gs0').replace(/\D/g, '').padStart(14, '0');
          var lot = g('gs1').trim(), exp = g('gs2').trim(), ser = g('gs3').trim();
          let gs1Url = base + '/01/' + gtin;
          if (lot) gs1Url += '/10/' + encodeURIComponent(lot);
          if (ser) gs1Url += '/21/' + encodeURIComponent(ser);
          if (exp) gs1Url += '?17=' + encodeURIComponent(exp);
          return gs1Url;
        }
        default: return g('f0') || 'https://advancedlogiclabs.dpdns.org';
      }
    } catch (e) { return 'https://advancedlogiclabs.dpdns.org'; }
  }

  /* ---------- state ---------- */
  var selType = 'url';
  var selFrame = 'scan';
  var typeFilter = 'all';
  var editId = null;
  var previewCode = null;
  var opts = {
    width: 280, height: 280, data: 'https://advancedlogiclabs.dpdns.org', margin: 0,
    dotsOptions: { type: 'rounded', color: '#161A22' },
    backgroundOptions: { color: '#FFFFFF' },
    cornersSquareOptions: { type: 'extra-rounded', color: '#6A5AE0' },
    cornersDotOptions: { type: 'dot', color: '#FF6B4A' },
    imageOptions: { crossOrigin: 'anonymous', margin: 5, imageSize: 0.28, hideBackgroundDots: true },
    qrOptions: { errorCorrectionLevel: 'H' }
  };
  var design = null;

  function loadSaved() {
    try { var d = Storage.get('qrs_min'); return d ? JSON.parse(d) : []; } catch (e) { return []; }
  }
  function saveSaved(list) { return Storage.set('qrs_min', JSON.stringify(list.slice(0, 500))); }
  function isDynamic() { return STATIC_IDS.indexOf(selType) === -1; }
  function shortBase() { return (window.DYNAMIC_QR && DYNAMIC_QR.baseUrl) || (location.origin + '/q.html'); }
  function dynCode() {
    if (!previewCode && window.DYNAMIC_QR) previewCode = DYNAMIC_QR.generateShortCode();
    if (!previewCode) previewCode = 'Q' + Date.now().toString(36).toUpperCase().slice(-6);
    return previewCode;
  }
  function fieldsNow() {
    var f = {};
    $$('#cfArea input, #cfArea textarea, #cfArea select').forEach(function (el) { if (el.id) f[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
    return f;
  }
  function payloadString() {
    var d = isDynamic() ? (shortBase() + '?id=' + dynCode()) : getContent(selType);
    try { return unescape(encodeURIComponent(d)); } catch (e) { return d; }
  }
  function currentEntry() {
    var o = JSON.parse(JSON.stringify(opts));
    o.data = payloadString();
    return {
      id: editId ? parseInt(editId, 10) : Date.now(),
      type: selType, typeName: typeById(selType).name, typeIcon: typeById(selType).icon,
      content: getContent(selType), opts: o, design: design, frame: selFrame,
      isDynamic: isDynamic(), shortCode: isDynamic() ? dynCode() : null,
      shortUrl: isDynamic() ? shortBase() + '?id=' + dynCode() : null,
      advSettings: collectAdv(), fields: fieldsNow()
    };
  }

  /* ---------- safety: undo stack + local draft autosave ---------- */
  var undoStack = [];
  var lastSnap = null;
  var suspendUndoUntil = 0;
  var draftReady = false;
  var draftTimer = null;
  var DRAFT_KEY = 'qube_studio_draft';

  function snapNow() {
    return JSON.stringify({ t: selType, f: selFrame, o: opts, d: design, c: fieldsNow() });
  }
  function showDraftChip(state) {
    var row = $('#draftRow'), chip = $('#draftChip'), time = $('#draftTime');
    if (!row || !chip) return;
    row.hidden = false;
    if (state === 'saving') { chip.textContent = 'Saving draft…'; chip.className = 'pill'; if (time) time.textContent = ''; }
    else { chip.textContent = 'Draft saved on this device'; chip.className = 'pill ok'; if (time) time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  }
  function saveDraft() {
    if (!draftReady) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ type: selType, frame: selFrame, opts: opts, design: design, fields: fieldsNow(), advName: g('advName'), ts: Date.now() }));
        showDraftChip('saved');
      } catch (e) {}
    }, 600);
  }
  function captureUndo() {
    if (!draftReady) return;
    var s = snapNow();
    if (Date.now() < suspendUndoUntil) { lastSnap = s; return; }
    if (lastSnap === null) { lastSnap = s; return; }
    if (s === lastSnap) return;
    undoStack.push(lastSnap);
    if (undoStack.length > 20) undoStack.shift();
    lastSnap = s;
    var rb = $('#restoreBar');
    if (rb && !rb.hidden) rb.hidden = true;
    showDraftChip('saving');
    saveDraft();
  }
  function applySnap(s) {
    var p = JSON.parse(s);
    if (p.t && typeById(p.t)) selType = p.t;
    selectType(selType, false);
    if (p.c) Object.keys(p.c).forEach(function (k) { var el = document.getElementById(k); if (el) { if (el.type === 'checkbox') el.checked = !!p.c[k]; else el.value = p.c[k]; } });
    if (p.o) opts = JSON.parse(JSON.stringify(p.o));
    if (p.d) design = QRC.norm(p.d);
    if (p.f) selFrame = p.f;
    renderFrameGrid();
    syncDesignControls();
    queueRender();
  }
  function doUndo() {
    if (!undoStack.length) { toast('Nothing to undo yet'); return; }
    var prev = undoStack.pop();
    suspendUndoUntil = Date.now() + 600;
    try { applySnap(prev); } catch (e) { toast('Could not undo that step.', true); return; }
    toast('Undone — your last change is back');
  }
  function applyDraft(dr) {
    if (!dr) return;
    if (dr.type && typeById(dr.type)) selType = dr.type;
    selectType(selType, false);
    if (dr.fields) Object.keys(dr.fields).forEach(function (k) { var el = document.getElementById(k); if (el) { if (el.type === 'checkbox') el.checked = !!dr.fields[k]; else el.value = dr.fields[k]; } });
    if (dr.opts) opts = Object.assign({}, opts, dr.opts);
    if (dr.design) design = QRC.norm(dr.design);
    if (dr.frame) selFrame = dr.frame;
    if (dr.advName) { var n = $('#advName'); if (n) n.value = dr.advName; }
    renderFrameGrid();
    syncDesignControls();
    queueRender();
  }
  var stepVisited = { stepFormat: true, stepContent: false, stepDesign: false };
  function updateSteps() {
    var done = { stepFormat: true, stepContent: !!getContent(selType), stepDesign: stepVisited.stepDesign };
    Object.keys(done).forEach(function (id) {
      var b = document.querySelector('.step-btn[data-goto="' + id + '"]');
      if (b) b.classList.toggle('done', !!done[id]);
    });
  }

  /* ---------- preview ---------- */
  var renderTimer = null;
  function queueRender() { clearTimeout(renderTimer); renderTimer = setTimeout(function () { renderPreview(); captureUndo(); updateSteps(); }, 140); }
  function luminance(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    if (h.length !== 6) return 1;
    var rgb = [0, 2, 4].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }
  function healthCheck(entry) {
    var box = $('#healthBox'), txt = $('#healthText');
    if (!box) return;
    var data = (entry.opts && entry.opts.data) || '';
    var bytes;
    try { bytes = new TextEncoder().encode(data).length; } catch (e) { bytes = data.length; }
    var ec = (opts.qrOptions && opts.qrOptions.errorCorrectionLevel) || 'H';
    var caps = { L: 2200, M: 1600, Q: 1100, H: 750 };
    var fg = (opts.dotsOptions && opts.dotsOptions.gradient) ? '#444444' : (opts.dotsOptions.color || '#000000');
    var bg = (opts.backgroundOptions && opts.backgroundOptions.color && opts.backgroundOptions.color !== '#00000000') ? opts.backgroundOptions.color : '#FFFFFF';
    var ratio = (function () { var a = luminance(fg), b = luminance(bg); var hi = Math.max(a, b), lo = Math.min(a, b); return (hi + 0.05) / (lo + 0.05); })();
    var hasLogo = !!opts.image;
    box.classList.remove('warn', 'bad');
    if (ratio < 2) { box.classList.add('bad'); txt.textContent = 'Low contrast — scanners may miss this. Darken modules or lighten the background.'; return; }
    if (bytes > (caps[ec] || 750)) { box.classList.add('warn'); txt.textContent = 'Dense payload (' + bytes + ' bytes at EC ' + ec + ') — print at 40mm+ and test with a real phone.'; return; }
    if (hasLogo && ec !== 'H') { box.classList.add('warn'); txt.textContent = 'Logo present with error correction ' + ec + ' — use H for reliable scans.'; return; }
    if (ratio < 3.2) { box.classList.add('warn'); txt.textContent = 'Soft contrast — fine on screen, risky in print. Increase the contrast ratio.'; return; }
    txt.textContent = 'Scannable ✓ · ' + bytes + ' bytes · EC ' + ec + (hasLogo ? ' · logo' : '');
  }
  function renderPreview() {
    if (!window.QRC || typeof QRCodeStyling === 'undefined') return;
    var entry = currentEntry();
    QRC.renderCanvas(entry, { size: 560 }).then(function (cv) {
      var w = $('#qrWrap'); if (!w) return;
      w.innerHTML = ''; w.appendChild(cv);
      healthCheck(entry);
    }).catch(function () { var w = $('#qrWrap'); if (w) w.textContent = 'Preview unavailable — check your connection.'; });
  }

  /* ---------- types UI ---------- */
  var FILTERS = [['all', 'All formats'], ['dynamic', 'Dynamic pages'], ['payments', 'Payments & retail'], ['contact', 'Contact & events'], ['static', 'Offline static']];
  function renderChips() {
    $('#typeFilterChips').innerHTML = FILTERS.map(function (f) {
      return '<button type="button" class="chip' + (typeFilter === f[0] ? ' act' : '') + '" data-filter="' + f[0] + '" role="tab" aria-selected="' + (typeFilter === f[0]) + '">' + f[1] + '</button>';
    }).join('');
    $$('#typeFilterChips .chip').forEach(function (b) { b.addEventListener('click', function () { typeFilter = b.dataset.filter; renderChips(); renderTypes(); }); });
  }
  function renderTypes() {
    var q = (g('typeSearch') || '').toLowerCase().trim();
    var list = ALL_TYPES.filter(function (t) {
      if (typeFilter !== 'all' && t.cat !== typeFilter) return false;
      if (q && (t.name + ' ' + t.desc + ' ' + t.id).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    $('#typeGrid').innerHTML = list.length ? list.map(function (t) {
      var dyn = STATIC_IDS.indexOf(t.id) === -1;
      return '<button type="button" class="type-card' + (t.id === selType ? ' sel' : '') + '" data-type="' + t.id + '" aria-pressed="' + (t.id === selType) + '">' +
        '<span class="ic">' + t.icon + '</span><b>' + esc(t.name) + '</b><span>' + esc(t.desc) + '</span>' +
        '<span class="tag pill ' + (dyn ? 'ok' : '') + '">' + (dyn ? 'Dynamic · editable' : 'Static · offline') + '</span></button>';
    }).join('') : '<p class="mut" style="grid-column:1/-1">No formats match that search.</p>';
    $$('#typeGrid .type-card').forEach(function (b) { b.addEventListener('click', function () { selectType(b.dataset.type, true); }); });
  }
  function selectType(id, _saveFields) {
    selType = id;
    previewCode = null;
    var t = typeById(id);
    $('#cfArea').innerHTML = FORMS[id] || FORMS.url;
    var sample = SAMPLES[id];
    if (sample) Object.keys(sample).forEach(function (k) { var el = document.getElementById(k); if (el && !el.value) el.value = sample[k]; });
    $('#contentDesc').textContent = t.desc;
    $('#proofTypePill').textContent = t.name;
    $('#typeModePill').textContent = isDynamic() ? 'Dynamic · editable after print' : 'Static · baked into the code';
    $('#dynRules').style.display = isDynamic() ? '' : 'none';
    $$('#typeGrid .type-card').forEach(function (b) { var on = b.dataset.type === id; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); });
    bindContentInputs();
    queueRender();
  }
  function bindContentInputs() {
    $$('#cfArea input, #cfArea textarea, #cfArea select').forEach(function (el) {
      el.addEventListener('input', queueRender);
      el.addEventListener('change', queueRender);
    });
  }

  /* ---------- design controls ---------- */
  var DOT_TYPES = ['square', 'dots', 'rounded', 'extra-rounded', 'classy', 'classy-rounded', 'diamond', 'star', 'cross'];
  var CSQ_TYPES = ['square', 'extra-rounded', 'dot', 'diamond', 'star', 'cross'];
  var CDT_TYPES = ['square', 'dot'];
  var FRAME_LABELS = { none: 'None', border: 'Border', double: 'Double', shadow: 'Shadow', rounded: 'Rounded', corners: 'Corners', scan: 'Scan bar', ribbon: 'Ribbon', ticket: 'Ticket', badge: 'Badge', phone: 'Phone', polaroid: 'Polaroid', card: 'Card', neon: 'Neon', stamp: 'Stamp', 'pill-top': 'Pill top', split: 'Split', 'minimal-tag': 'Minimal tag', bubble: 'Bubble', 'dashed-pro': 'Coupon' };
  function fillSelect(id, values, current) {
    var el = document.getElementById(id); if (!el) return;
    el.innerHTML = values.map(function (v) { return '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('');
  }
  function gradientFor(c1, c2, type, angle) {
    return { type: type === 'radial' ? 'radial' : 'linear', rotation: (parseInt(angle, 10) || 0) * Math.PI / 180, colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] };
  }
  function syncDesignControls() {
    fillSelect('dotType', DOT_TYPES, opts.dotsOptions.type || 'square');
    fillSelect('csqType', CSQ_TYPES, opts.cornersSquareOptions.type || 'square');
    fillSelect('cdtType', CDT_TYPES, opts.cornersDotOptions.type || 'dot');
    var fonts = window.QRC ? Object.keys(QRC.FONT_MAP) : ['Inter'];
    fillSelect('lblFont', fonts, design.label.font || 'IBM Plex Sans');
    $('#fgColor').value = opts.dotsOptions.color || '#161A22';
    $('#fgColor2').value = '#6A5AE0';
    $('#fgGrad').checked = !!opts.dotsOptions.gradient;
    $('#csqColor').value = opts.cornersSquareOptions.color || '#161A22';
    $('#cdtColor').value = opts.cornersDotOptions.color || '#161A22';
    var bgc = opts.backgroundOptions.color;
    $('#bgTransparent').checked = !bgc || bgc === '#00000000' || bgc === 'transparent';
    $('#bgColor').value = (!bgc || bgc === '#00000000') ? '#FFFFFF' : bgc;
    $('#errLevel').value = (opts.qrOptions && opts.qrOptions.errorCorrectionLevel) || 'H';
    // frame
    $('#frColor').value = design.color || '#161A22';
    $('#frColor2').value = design.color2 || '#FF6B4A';
    $('#frGrad').checked = !!design.frameGradient;
    $('#frWidth').value = design.width; $('#frWidthV').textContent = '· ' + design.width;
    $('#frRadius').value = design.radius; $('#frRadiusV').textContent = '· ' + design.radius + '%';
    $('#frPad').value = design.pad; $('#frPadV').textContent = '· ' + design.pad + '%';
    $('#frDash').value = design.dashStyle || 'solid';
    $('#frShadow').checked = !!design.shadow;
    $('#frGlow').checked = !!design.glow;
    $('#lblText').value = design.label.text || '';
    $('#lblSub').value = design.label.subtext || '';
    $('#lblFont').value = design.label.font || 'IBM Plex Sans';
    $('#lblWeight').value = String(design.label.weight || 700);
    $('#lblPos').value = design.label.pos || 'bottom';
    $('#lblSize').value = design.label.size; $('#lblSizeV').textContent = '· ' + design.label.size + '%';
    $('#lblTracking').value = design.label.tracking; $('#lblTrackingV').textContent = '· ' + design.label.tracking;
    $('#lblColor').value = design.label.color || '#161A22';
    $('#lblBarRadius').value = design.label.barRadius || 0; $('#lblBarRadiusV').textContent = '· ' + (design.label.barRadius || 0);
    $('#lblUpper').checked = design.label.uppercase !== false;
    // canvas
    $('#cardBg').value = design.cardBg || '#FFFFFF';
    $('#cardBg2').value = design.cardBg2 || '#F1EEE6';
    $('#cardGrad').checked = !!design.cardGradient;
    $('#cardTransparent').checked = !!design.cardTransparent;
    $('#bgImageUrl').value = design.bgImage || '';
    $('#bgOpacity').value = design.bgOpacity == null ? 1 : design.bgOpacity; $('#bgOpacityV').textContent = '· ' + Math.round(($('#bgOpacity').value) * 100) + '%';
    $('#bgBlur').value = design.bgBlur || 0; $('#bgBlurV').textContent = '· ' + design.bgBlur + 'px';
    $('#quietZone').value = opts.margin || 0; $('#quietV').textContent = '· ' + (opts.margin || 0);
    var im = opts.imageOptions || {};
    $('#logoSize').value = im.imageSize || 0.28; $('#logoSizeV').textContent = '· ' + Math.round((im.imageSize || 0.28) * 100) + '%';
    $('#logoMargin').value = im.margin == null ? 5 : im.margin; $('#logoMarginV').textContent = '· ' + $('#logoMargin').value;
    $('#logoHideDots').checked = im.hideBackgroundDots !== false;
    var hasLogo = !!opts.image;
    $('#logoPreview').style.display = hasLogo ? '' : 'none';
    $('#logoDropEmpty').style.display = hasLogo ? 'none' : '';
    if (hasLogo) {
      var safeLogo = safeImgSrc(opts.image);
      if (safeLogo) $('#logoPreview').src = safeLogo;
      else $('#logoPreview').removeAttribute('src');
    }
    $$('#frameGrid .frame-btn').forEach(function (b) { b.classList.toggle('sel', b.dataset.frame === selFrame); });
  }
  function safeImgSrc(u) {
    var s = String(u || '').trim();
    if (!s) return '';
    if (/^(?:https?:|blob:|data:image\/(?:png|jpe?g|webp|gif|bmp|avif)[;,])/i.test(s)) return s;
    if (/^\/(?!\/)/.test(s) || /^\.?\.?\//.test(s)) return s;
    return '';
  }
  function renderFrameGrid() {
    var frames = window.QRC ? Object.keys(QRC.FRAME_DEF) : ['none', 'scan', 'card'];
    $('#frameGrid').innerHTML = frames.map(function (f) {
      return '<button type="button" class="frame-btn' + (f === selFrame ? ' sel' : '') + '" data-frame="' + esc(f) + '"><span class="mini"><i></i></span>' + esc(FRAME_LABELS[f] || f) + '</button>';
    }).join('');
    $$('#frameGrid .frame-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        selFrame = b.dataset.frame;
        design = QRC.norm(Object.assign({}, design, QRC.defaultsFor(selFrame), { frame: selFrame }));
        design.frame = selFrame;
        syncDesignControls();
        queueRender();
      });
    });
  }
  function bindDesign() {
    var on = function (ids, fn) { ids.forEach(function (id) { var el = document.getElementById(id); if (el) { el.addEventListener('input', fn); el.addEventListener('change', fn); } }); };
    on(['dotType'], function () { opts.dotsOptions.type = g('dotType'); queueRender(); });
    on(['csqType'], function () { opts.cornersSquareOptions.type = g('csqType'); queueRender(); });
    on(['cdtType'], function () { opts.cornersDotOptions.type = g('cdtType'); queueRender(); });
    on(['errLevel'], function () { opts.qrOptions.errorCorrectionLevel = g('errLevel'); queueRender(); });
    on(['fgColor'], function () { if (!$('#fgGrad').checked) { opts.dotsOptions.color = g('fgColor'); opts.dotsOptions.gradient = undefined; } queueRender(); });
    on(['fgColor2', 'fgGrad'], function () {
      if ($('#fgGrad').checked) { opts.dotsOptions.gradient = gradientFor(g('fgColor'), g('fgColor2'), 'linear', 45); opts.dotsOptions.color = undefined; }
      else { opts.dotsOptions.color = g('fgColor'); opts.dotsOptions.gradient = undefined; }
      queueRender();
    });
    on(['csqColor'], function () { opts.cornersSquareOptions.color = g('csqColor'); queueRender(); });
    on(['cdtColor'], function () { opts.cornersDotOptions.color = g('cdtColor'); queueRender(); });
    on(['bgColor'], function () { if (!$('#bgTransparent').checked) { opts.backgroundOptions.color = g('bgColor'); } queueRender(); });
    on(['bgTransparent'], function () { opts.backgroundOptions.color = $('#bgTransparent').checked ? '#00000000' : g('bgColor'); queueRender(); });
    on(['frColor'], function () { design.color = g('frColor'); queueRender(); });
    on(['frColor2', 'frGrad'], function () { design.color2 = g('frColor2'); design.frameGradient = $('#frGrad').checked; queueRender(); });
    on(['frWidth'], function () { design.width = +g('frWidth'); $('#frWidthV').textContent = '· ' + design.width; queueRender(); });
    on(['frRadius'], function () { design.radius = +g('frRadius'); $('#frRadiusV').textContent = '· ' + design.radius + '%'; queueRender(); });
    on(['frPad'], function () { design.pad = +g('frPad'); $('#frPadV').textContent = '· ' + design.pad + '%'; queueRender(); });
    on(['frDash'], function () { design.dashStyle = g('frDash'); design.dash = design.dashStyle !== 'solid'; queueRender(); });
    on(['frShadow'], function () { design.shadow = $('#frShadow').checked; queueRender(); });
    on(['frGlow'], function () { design.glow = $('#frGlow').checked; queueRender(); });
    on(['lblText'], function () { design.label.text = g('lblText'); queueRender(); });
    on(['lblSub'], function () { design.label.subtext = g('lblSub'); queueRender(); });
    on(['lblFont'], function () { design.label.font = g('lblFont'); queueRender(); });
    on(['lblWeight'], function () { design.label.weight = +g('lblWeight'); queueRender(); });
    on(['lblPos'], function () { design.label.pos = g('lblPos'); queueRender(); });
    on(['lblSize'], function () { design.label.size = +g('lblSize'); $('#lblSizeV').textContent = '· ' + design.label.size + '%'; queueRender(); });
    on(['lblTracking'], function () { design.label.tracking = +g('lblTracking'); $('#lblTrackingV').textContent = '· ' + design.label.tracking; queueRender(); });
    on(['lblBarRadius'], function () { design.label.barRadius = +g('lblBarRadius'); $('#lblBarRadiusV').textContent = '· ' + design.label.barRadius; queueRender(); });
    on(['lblColor'], function () { design.label.color = g('lblColor'); queueRender(); });
    on(['lblUpper'], function () { design.label.uppercase = $('#lblUpper').checked; queueRender(); });
    on(['cardBg'], function () { design.cardBg = g('cardBg'); queueRender(); });
    on(['cardBg2', 'cardGrad'], function () { design.cardBg2 = g('cardBg2'); design.cardGradient = $('#cardGrad').checked; queueRender(); });
    on(['cardTransparent'], function () { design.cardTransparent = $('#cardTransparent').checked; queueRender(); });
    on(['bgImageUrl'], function () { design.bgImage = g('bgImageUrl'); queueRender(); });
    on(['bgOpacity'], function () { design.bgOpacity = +g('bgOpacity'); $('#bgOpacityV').textContent = '· ' + Math.round(design.bgOpacity * 100) + '%'; queueRender(); });
    on(['bgBlur'], function () { design.bgBlur = +g('bgBlur'); $('#bgBlurV').textContent = '· ' + design.bgBlur + 'px'; queueRender(); });
    on(['quietZone'], function () { opts.margin = +g('quietZone'); $('#quietV').textContent = '· ' + opts.margin; queueRender(); });
    on(['logoSize'], function () { opts.imageOptions.imageSize = +g('logoSize'); $('#logoSizeV').textContent = '· ' + Math.round(opts.imageOptions.imageSize * 100) + '%'; queueRender(); });
    on(['logoMargin'], function () { opts.imageOptions.margin = +g('logoMargin'); $('#logoMarginV').textContent = '· ' + opts.imageOptions.margin; queueRender(); });
    on(['logoHideDots'], function () { opts.imageOptions.hideBackgroundDots = $('#logoHideDots').checked; queueRender(); });
    on(['logoUrl'], function () { opts.image = g('logoUrl').trim() || undefined; syncDesignControls(); queueRender(); });
    on(['exportSize'], function () { try { localStorage.setItem('qube_def_size', g('exportSize')); } catch (e) {} });
    // logo upload
    var drop = $('#logoDrop'), file = $('#logoFile');
    drop.addEventListener('click', function () { file.click(); });
    drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
    drop.addEventListener('dragover', function (e) { e.preventDefault(); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) readLogo(f); });
    file.addEventListener('change', function () { if (file.files[0]) readLogo(file.files[0]); file.value = ''; });
    $('#logoRemove').addEventListener('click', function () { opts.image = undefined; $('#logoUrl').value = ''; syncDesignControls(); queueRender(); });
    function readLogo(f) {
      var r = new FileReader();
      r.onload = function () { opts.image = String(r.result); syncDesignControls(); queueRender(); toast('Logo added'); };
      r.readAsDataURL(f);
    }
    // tabs
    $$('.tab-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.tab-btn').forEach(function (x) { x.classList.toggle('act', x === b); });
        $$('.tab-pane').forEach(function (p) { p.classList.toggle('act', p.id === 'pane-' + b.dataset.tab); });
      });
    });
    $('#resetDesignBtn').addEventListener('click', function () {
      opts = {
        width: 280, height: 280, data: opts.data, margin: 0,
        dotsOptions: { type: 'rounded', color: '#161A22' },
        backgroundOptions: { color: '#FFFFFF' },
        cornersSquareOptions: { type: 'extra-rounded', color: '#6A5AE0' },
        cornersDotOptions: { type: 'dot', color: '#FF6B4A' },
        imageOptions: { crossOrigin: 'anonymous', margin: 5, imageSize: 0.28, hideBackgroundDots: true },
        qrOptions: { errorCorrectionLevel: 'H' }
      };
      selFrame = 'scan';
      design = QRC.norm(Object.assign({}, QRC.defaultsFor('scan'), { frame: 'scan' }));
      design.label.text = 'SCAN ME';
      syncDesignControls(); queueRender(); toast('Design reset — press Ctrl+Z to undo');
    });
    $('#saveTemplateBtn').addEventListener('click', function () {
      var name = window.prompt('Template name:', g('advName') || 'My Qube style');
      if (!name) return;
      if (window.DYNAMIC_QR) DYNAMIC_QR.templates.save({ name: name, qr_type: selType, design_config: { opts: JSON.parse(JSON.stringify(opts)), design: design, frame: selFrame } });
      renderTemplates();
      toast('Template saved');
    });
  }

  var PRESETS = [
    ['Minimal', { frame: 'none', dots: 'square', fg: '#161A22', csq: '#161A22', cd: '#161A22', bg: '#FFFFFF' }],
    ['Studio', { frame: 'scan', dots: 'rounded', fg: '#161A22', csq: '#6A5AE0', cd: '#FF6B4A', bg: '#FFFFFF' }],
    ['Neon', { frame: 'neon', dots: 'dots', fg: '#00E5C0', csq: '#00E5C0', cd: '#FF6BFF', bg: '#101014', glow: true }],
    ['Polaroid', { frame: 'polaroid', dots: 'rounded', fg: '#2A2118', csq: '#2A2118', cd: '#BF3B1E', bg: '#FFFFFF' }],
    ['Ticket', { frame: 'ticket', dots: 'square', fg: '#1C1B19', csq: '#BF3B1E', cd: '#1C1B19', bg: '#FFF8EC' }],
    ['Ocean', { frame: 'rounded', dots: 'classy-rounded', fg: '#0B3B4D', csq: '#0E7C86', cd: '#FFB224', bg: '#F2FBFC' }]
  ];
  function customPresets() {
    try { var raw = localStorage.getItem('qube_custom_presets'); var list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : []; } catch (e) { return []; }
  }
  function saveCustomPresets(list) {
    try { localStorage.setItem('qube_custom_presets', JSON.stringify(list.slice(0, 24))); } catch (e) {}
  }
  function applyPresetConfig(p) {
    if (!p) return;
    if (p.frame) selFrame = p.frame;
    if (p.design) design = QRC.norm(p.design);
    if (p.opts) opts = Object.assign({}, opts, JSON.parse(JSON.stringify(p.opts)));
    syncDesignControls(); queueRender();
  }
  function renderPresets() {
    var custom = customPresets();
    $('#presetRow').innerHTML = '<span class="mut small" style="font-weight:700">Presets:</span>' + PRESETS.map(function (p, i) {
      return '<button type="button" class="chip" data-preset="' + i + '">' + esc(p[0]) + '</button>';
    }).join('') + custom.map(function (p, i) {
      return '<button type="button" class="chip" data-cpreset="' + i + '">' + esc(p.name) + ' <span data-del-cpreset="' + i + '" style="margin-left:4px;color:var(--bad)">×</span></button>';
    }).join('') + '<button type="button" class="chip" data-save-preset="1">+ Save Current</button>';
    $$('#presetRow [data-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = PRESETS[+b.dataset.preset][1];
        selFrame = p.frame;
        design = QRC.norm(Object.assign({}, QRC.defaultsFor(p.frame), { frame: p.frame, glow: !!p.glow }));
        opts.dotsOptions = { type: p.dots, color: p.fg };
        opts.cornersSquareOptions = { type: 'extra-rounded', color: p.csq };
        opts.cornersDotOptions = { type: 'dot', color: p.cd };
        opts.backgroundOptions = { color: p.bg };
        syncDesignControls(); queueRender();
        toast(PRESETS[+b.dataset.preset][0] + ' preset applied');
      });
    });
    $$('#presetRow [data-cpreset]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        var i = +b.dataset.cpreset;
        if (e.target && e.target.hasAttribute('data-del-cpreset')) {
          var list = customPresets(); list.splice(i, 1); saveCustomPresets(list); renderPresets(); return;
        }
        applyPresetConfig(customPresets()[i]);
        toast('Preset applied');
      });
    });
    $$('#presetRow [data-save-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var name = window.prompt('Preset name:', 'My style');
        if (!name) return;
        var list = customPresets();
        list.unshift({ name: name.slice(0, 40), opts: JSON.parse(JSON.stringify(opts)), design: JSON.parse(JSON.stringify(design)), frame: selFrame });
        saveCustomPresets(list); renderPresets();
        toast('Preset saved');
      });
    });
  }
  function renderTemplates() {
    var list = [];
    try { list = (window.DYNAMIC_QR && DYNAMIC_QR.templates.getAll()) || []; } catch (e) {}
    var user = list.filter(function (t) { return t && t.design_config; });
    $('#templateList').innerHTML = user.length
      ? user.slice(-6).reverse().map(function (t) {
          return '<div class="row" style="justify-content:space-between;border:1px solid var(--line);border-radius:10px;padding:9px 11px"><span style="font-weight:600;font-size:13.5px">' + esc(t.name) + '</span><span class="row"><button type="button" class="btn sm" data-apply-tmpl="' + esc(t.id) + '">Apply</button><button type="button" class="btn sm ghost danger" data-del-tmpl="' + esc(t.id) + '">Delete</button></span></div>';
        }).join('')
      : '<p class="mut small" style="margin:0">No saved templates yet — design once, save above.</p>';
    $$('#templateList [data-apply-tmpl]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = user.find(function (x) { return String(x.id) === b.dataset.applyTmpl; });
        if (!t || !t.design_config) return;
        if (t.design_config.opts) opts = Object.assign({}, opts, t.design_config.opts);
        if (t.design_config.design) design = QRC.norm(t.design_config.design);
        if (t.design_config.frame) selFrame = t.design_config.frame;
        if (t.qr_type && typeById(t.qr_type)) selectType(t.qr_type, false);
        syncDesignControls(); queueRender(); toast('Template applied');
      });
    });
    $$('#templateList [data-del-tmpl]').forEach(function (b) {
      b.addEventListener('click', function () { if (window.DYNAMIC_QR) DYNAMIC_QR.templates.delete(b.dataset.delTmpl); renderTemplates(); });
    });
  }

  /* ---------- advanced / save ---------- */
  function collectAdv() {
    return {
      name: g('advName').trim(),
      folderId: g('advFolderId') || '',
      domainId: '',
      utm: { s: g('advUtmS').trim(), m: g('advUtmM').trim(), c: g('advUtmC').trim() },
      expiry: g('advExpiry') || '',
      schedStart: g('advSchedStart') || '', schedEnd: g('advSchedEnd') || '',
      hasSchedule: !!(g('advSchedStart') || g('advSchedEnd')),
      pwdOn: !!($('#advPwdOn') && $('#advPwdOn').checked),
      rulesRaw: {
        advIos: g('advIos').trim(), advAndroid: g('advAndroid').trim(), advDesktop: g('advDesktop').trim(),
        advLangRules: g('advLangRules').trim(), advDayPart: g('advDaypart').trim(), advAB: g('advAB').trim(),
        advMaxScans: g('advMaxScans').trim(), advFallback: g('advFallback').trim()
      }
    };
  }
  function pixelConfig() {
    var px = {};
    var ga4 = g('pxGa4').trim(), gtm = g('pxGtm').trim(), meta = g('pxMeta').trim();
    if (ga4) px.ga4 = ga4;
    if (gtm) px.gtm = gtm;
    if (meta) px.meta = meta;
    return px;
  }
  function _iso(v) { if (!v) return null; var d = new Date(v); return isNaN(d) ? null : d.toISOString(); }
  async function cloudUpsert(row) {
    try {
      if (!window.DYNAMIC_QR) return;
      await DYNAMIC_QR.getSb();
      if (!window.supabaseClient) return;
      var sb = window.supabaseClient;
      var user = (window.colAuth && window.colAuth.currentUser) || window.colUser;
      if (!user) { try { var s = await sb.auth.getSession(); user = s.data && s.data.session && s.data.session.user; } catch (e) {} }
      if (!user || !user.id) return; // guests stay local; cloud needs a session (RLS)
      row.user_id = user.id;
      if (row.short_code) await sb.from('qr_codes').upsert(row, { onConflict: 'short_code' });
      else await sb.from('qr_codes').insert([row]);
    } catch (e) { console.warn('cloud sync skipped', e); }
  }
  async function saveQR(silent) {
    var adv = collectAdv();
    var t = typeById(selType);
    var entry0 = currentEntry();
    var lockedDest = entry0.content;
    var pixels = pixelConfig();
    var rules = {};
    var R = adv.rulesRaw;
    if (R.advIos) rules.ios = R.advIos;
    if (R.advAndroid) rules.android = R.advAndroid;
    if (R.advDesktop) rules.desktop = R.advDesktop;
    if (R.advLangRules) rules.lang = R.advLangRules.split('\n').map(function (l) { var i = l.indexOf('|'); return i > 0 ? [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()] : null; }).filter(Boolean);
    if (R.advDayPart) rules.daypart = R.advDayPart.split('\n').map(function (l) { var i = l.indexOf('|'); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : null; }).filter(Boolean);
    if (R.advAB) rules.ab = R.advAB.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (parseInt(R.advMaxScans, 10) > 0) rules.max = parseInt(R.advMaxScans, 10);
    if (R.advFallback) rules.fb = R.advFallback;
    if (adv.utm.s || adv.utm.m || adv.utm.c) rules.utm = { s: adv.utm.s, m: adv.utm.m, c: adv.utm.c };

    if (isDynamic() && (adv.expiry || (adv.hasSchedule && (adv.schedStart || adv.schedEnd)) || Object.keys(rules).length)) {
      var base = (window.DYNAMIC_QR && DYNAMIC_QR.decodePayload(lockedDest)) || { t: 'go', url: lockedDest };
      var keep = base.t === 'go' ? rules : { max: rules.max, fb: rules.fb };
      lockedDest = DYNAMIC_QR.encodePayload(Object.assign({}, base, keep, { exp: adv.expiry || null, start: adv.hasSchedule ? _iso(adv.schedStart) : null, end: adv.hasSchedule ? _iso(adv.schedEnd) : null }));
    }
    var pwd = g('advPwd');
    if (adv.pwdOn && pwd) {
      try { lockedDest = await DYNAMIC_QR.lock(lockedDest, pwd); } catch (e) { toast('Passcodes need HTTPS or a secure context.', true); return null; }
    }

    var saved = loadSaved();
    var existingShortCode = null;
    if (editId) { var ex = saved.find(function (x) { return x.id === parseInt(editId, 10); }); if (ex && ex.shortCode) existingShortCode = ex.shortCode; }
    var shortCode = isDynamic() ? (existingShortCode || dynCode()) : null;
    var shortUrl = shortCode ? shortBase() + '?id=' + shortCode : null;

    var thumb = '';
    try { thumb = await QRC.renderCanvas(entry0, { size: 440 }).then(function (cv) { return cv.toDataURL('image/png'); }); } catch (e) {}

    var entry = {
      id: editId ? parseInt(editId, 10) : Date.now(),
      type: selType, typeName: t.name, typeIcon: t.icon, content: getContent(selType),
      thumb: thumb, date: new Date().toLocaleDateString(),
      opts: entry0.opts, isDynamic: isDynamic(), shortCode: shortCode, shortUrl: shortUrl,
      folderId: adv.folderId || null, advSettings: adv, frame: selFrame, design: design, fields: fieldsNow()
    };
    entry.opts.data = shortCode ? shortUrl : entry0.opts.data;

    var idx = saved.findIndex(function (x) { return x.id === entry.id; });
    if (idx > -1) saved[idx] = entry; else saved.unshift(entry);
    if (!saveSaved(saved) && !silent) toast('Storage full — delete old codes in the library.', true);
    updateLibCount();

    if (isDynamic() && shortCode && window.DYNAMIC_QR) {
      try {
        await DYNAMIC_QR.save(Object.assign({
          id: entry.id, shortCode: shortCode, destination: lockedDest, type: selType,
          title: adv.name || t.name, password: null, removePassword: true,
          isPasswordProtected: adv.pwdOn && !!pwd, expiry: adv.expiry || null, schedule: null, pixelConfig: pixels
        }, editId ? {} : { created: new Date().toISOString() }));
      } catch (e) { console.warn('dynamic save', e); }
    }

    var uuidRe = /^[0-9a-f-]{36}$/i;
    await cloudUpsert({
      short_code: shortCode, title: adv.name || t.name, qr_type: selType,
      destination_url: lockedDest, is_dynamic: isDynamic(), design_config: entry.opts,
      folder_id: uuidRe.test(adv.folderId || '') ? adv.folderId : null,
      pixel_config: pixels,
      qr_data: (adv.pwdOn && pwd) ? Object.assign({}, entry, { content: lockedDest, fields: {} }) : entry,
      updated_at: new Date().toISOString()
    });

    if (!silent) {
      var ok = $('#saveSuccess');
      ok.style.display = '';
      var link = $('#savedLink');
      if (shortUrl) { link.href = shortUrl; link.textContent = shortUrl; link.style.display = ''; }
      else { link.style.display = 'none'; }
      $('#copySaved').style.display = shortUrl ? '' : 'none';
      toast(shortCode ? 'Saved — destination stays editable' : 'Saved to this device');
    }
    return entry;
  }
  function updateLibCount() {
    var c = $('#libCount'); if (!c) return;
    var n = loadSaved().length;
    c.hidden = !n; c.textContent = n;
  }

  /* ---------- bulk ---------- */
  var bulkCancelled = false;
  function fillSequence() {
    var tpl = (g('seqTemplate') || 'code-{n},https://example.com/?ref={n}').trim();
    var s = Math.max(1, parseInt(g('seqStart'), 10) || 1);
    var e = Math.min(500, Math.max(s, parseInt(g('seqEnd'), 10) || 20));
    var out = [];
    for (var i = s; i <= e; i++) out.push(tpl.split('{n}').join(String(i).padStart(2, '0')));
    $('#bulkData').value = out.join('\n');
    toast('Generated ' + out.length + ' rows');
  }
  async function runBulk() {
    var lines = g('bulkData').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) { toast('Add at least one line.', true); return; }
    if (lines.length > 500) { toast('Max 500 items per batch.', true); return; }
    if (typeof JSZip === 'undefined') { toast('ZIP library still loading — retry in a second.', true); return; }
    var fmt = g('bulkFormat'), ext = fmt === 'svg-tiny' ? 'svg' : fmt;
    var dyn = $('#bulkDynamic').checked;
    bulkCancelled = false;
    var btn = $('#bulkGenBtn'), prog = $('#bulkProgress'), bar = $('#bulkBar');
    btn.textContent = 'Cancel';
    btn.onclick = function () { bulkCancelled = true; };
    prog.textContent = '0 / ' + lines.length;
    try {
      var zip = new JSZip(), used = new Set();
      var base = currentEntry();
      var saved = loadSaved();
      var cloudRows = [];
      var sbUser = null, sb = null;
      if (dyn && window.DYNAMIC_QR) {
        sb = await DYNAMIC_QR.getSb();
        if (sb) { try { var ss = await sb.auth.getSession(); sbUser = ss.data && ss.data.session && ss.data.session.user; } catch (e) {} }
      }
      for (var i = 0; i < lines.length; i++) {
        if (bulkCancelled) break;
        var line = lines[i], comma = line.indexOf(',');
        var fname = 'qube-' + (i + 1), url = line;
        if (comma > 0 && !/^[a-z][a-z0-9+.-]*:\/\//i.test(line.slice(0, comma))) {
          fname = line.slice(0, comma).trim().replace(/[^a-z0-9_-]/gi, '_') || fname;
          url = line.slice(comma + 1).trim();
        }
        var target = url;
        if (dyn && window.DYNAMIC_QR) {
          var sc = DYNAMIC_QR.generateShortCode();
          var su = shortBase() + '?id=' + sc;
          var bid = Date.now() + i;
          target = su;
          var bEntry = {
            id: bid, type: 'url', typeName: 'Website Link', content: url, date: new Date().toLocaleDateString(),
            opts: Object.assign({}, base.opts, { data: su }), isDynamic: true, shortCode: sc, shortUrl: su,
            folderId: g('advFolderId') || null, advSettings: { name: fname, folderId: g('advFolderId') || '' },
            frame: base.frame || selFrame, design: base.design
          };
          saved.unshift(bEntry);
          try { await DYNAMIC_QR.save({ id: bid, shortCode: sc, destination: url, type: 'url', title: fname }); } catch (e) {}
          cloudRows.push({ user_id: sbUser ? sbUser.id : undefined, short_code: sc, title: fname, qr_type: 'url', destination_url: url, is_dynamic: true, design_config: bEntry.opts, qr_data: bEntry, folder_id: /^[0-9a-f-]{36}$/i.test(g('advFolderId') || '') ? g('advFolderId') : null, updated_at: new Date().toISOString() });
        }
        var safeUrl = target;
        try { safeUrl = unescape(encodeURIComponent(target)); } catch (e) {}
        var item = Object.assign({}, base, { opts: Object.assign({}, base.opts, { data: safeUrl }) });
        var res = await QRC.exportBlob(item, { format: fmt, size: 1024 });
        var outName = fname + '.' + ext, n = 2;
        while (used.has(outName)) outName = fname + '_' + (n++) + '.' + ext;
        used.add(outName);
        zip.file(outName, res.blob);
        prog.textContent = 'Rendered ' + (i + 1) + ' / ' + lines.length;
        bar.style.width = Math.round(((i + 1) / lines.length) * 100) + '%';
      }
      if (dyn && !bulkCancelled) {
        saveSaved(saved);
        if (sb && cloudRows.length) { try { await sb.from('qr_codes').insert(cloudRows.map(function (r) { if (!r.user_id) delete r.user_id; return r; })); } catch (e) {} }
        updateLibCount();
      }
      if (!bulkCancelled) {
        prog.textContent = 'Packaging ZIP…';
        var blob = await zip.generateAsync({ type: 'blob' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = dyn ? 'Qube_Dynamic_Bulk.zip' : 'Qube_Bulk.zip';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        toast('Bulk ZIP downloaded');
      }
    } catch (e) { console.error(e); toast('Bulk export failed.', true); }
    btn.textContent = 'Generate ZIP';
    btn.onclick = runBulk;
    setTimeout(function () { prog.textContent = 'Ready'; bar.style.width = '0'; }, 1800);
  }

  /* ---------- scanner ---------- */
  var scanStream = null, scanRaf = null, scanCanvas = null, lastScan = '';
  function decodeFromCanvas(cv) {
    if (typeof jsQR === 'undefined') return null;
    try {
      var ctx = cv.getContext('2d', { willReadFrequently: true });
      var img = ctx.getImageData(0, 0, cv.width, cv.height);
      var hit = jsQR(img.data, img.width, img.height);
      return hit && hit.data ? hit.data : null;
    } catch (e) { return null; }
  }
  function setScanResult(text) {
    if (!text) return;
    lastScan = text;
    $('#scanResult').value = text;
    $('#scanUseBtn').disabled = false;
    $('#scanCopyBtn').disabled = false;
    toast('QR decoded');
  }
  async function startCamera() {
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      var v = $('#scanVideo');
      v.srcObject = scanStream;
      await v.play();
      $('#camStartBtn').disabled = true; $('#camStopBtn').disabled = false;
      if (!scanCanvas) scanCanvas = document.createElement('canvas');
      var tick = function () {
        if (!scanStream) return;
        if (v.videoWidth) {
          scanCanvas.width = v.videoWidth; scanCanvas.height = v.videoHeight;
          scanCanvas.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0);
          var hit = decodeFromCanvas(scanCanvas);
          if (hit) { setScanResult(hit); }
        }
        scanRaf = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) { toast('Camera unavailable — upload an image instead.', true); }
  }
  function stopCamera() {
    if (scanRaf) cancelAnimationFrame(scanRaf);
    scanRaf = null;
    if (scanStream) { scanStream.getTracks().forEach(function (t) { t.stop(); }); scanStream = null; }
    var v = $('#scanVideo'); if (v) v.srcObject = null;
    var s = $('#camStartBtn'), t = $('#camStopBtn');
    if (s) s.disabled = false; if (t) t.disabled = true;
  }
  function decodeImageFile(file) {
    if (!file) return;
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      cv.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
      var hit = decodeFromCanvas(cv);
      URL.revokeObjectURL(url);
      if (hit) setScanResult(hit); else toast('No QR found in that image.', true);
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('Could not read that image.', true); };
    img.src = url;
  }
  function switchView(view) {
    ['studio', 'bulk', 'scan'].forEach(function (v) {
      var el = document.getElementById('view' + (v === 'studio' ? 'Studio' : v === 'bulk' ? 'Bulk' : 'Scan'));
      if (el) el.style.display = v === view ? '' : 'none';
    });
    if (view !== 'scan') stopCamera();
    $$('[data-view]').forEach(function (b) { b.classList.toggle('act', b.dataset.view === view); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- palette ---------- */
  var paletteSel = 0, paletteList = [];
  function openPalette() {
    $('#scrim').classList.add('on');
    $('#palette').classList.add('on');
    var inp = $('#paletteInput');
    inp.value = '';
    renderPalette('');
    setTimeout(function () { inp.focus(); }, 30);
  }
  function closePalette() { $('#scrim').classList.remove('on'); $('#palette').classList.remove('on'); }
  function renderPalette(q) {
    q = (q || '').toLowerCase().trim();
    paletteList = ALL_TYPES.filter(function (t) { return !q || (t.name + ' ' + t.desc + ' ' + t.id).toLowerCase().indexOf(q) > -1; }).slice(0, 12);
    paletteSel = 0;
    $('#paletteItems').innerHTML = paletteList.length
      ? paletteList.map(function (t, i) { return '<button type="button" class="it' + (i === 0 ? ' sel' : '') + '" data-pick="' + t.id + '"><span class="ic" style="width:32px;height:32px;display:grid;place-items:center;border-radius:9px;background:var(--surface-3);color:var(--accent)"><span style="width:18px;height:18px;display:block">' + t.icon + '</span></span><span style="flex:1"><strong style="display:block;font-size:14px">' + esc(t.name) + '</strong><span class="mut small">' + esc(t.desc) + '</span></span><span class="pill">' + (STATIC_IDS.indexOf(t.id) > -1 ? 'Static' : 'Dynamic') + '</span></button>'; }).join('')
      : '<p class="mut" style="padding:14px">No match.</p>';
    $$('#paletteItems [data-pick]').forEach(function (b) { b.addEventListener('click', function () { closePalette(); selectType(b.dataset.pick, true); document.getElementById('stepContent').scrollIntoView({ behavior: 'smooth' }); }); });
  }

  /* ---------- media upload ---------- */
  var mediaTarget = null, mediaMulti = false;
  async function handleMediaFiles(files) {
    if (!mediaTarget || !files || !files.length) return;
    var target = document.getElementById(mediaTarget);
    if (!target) return;
    var sbReady = false;
    try {
      if (window.DYNAMIC_QR) {
        await DYNAMIC_QR.getSb();
        var sb = window.supabaseClient;
        if (sb) { var s = await sb.auth.getSession(); sbReady = !!(s.data && s.data.session && s.data.session.user); }
      }
    } catch (e) {}
    var vals = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i], url = null;
      if (sbReady) { try { url = await DYNAMIC_QR.uploadMedia(f); } catch (e) { console.warn(e); } }
      if (!url) {
        url = await new Promise(function (res) { var r = new FileReader(); r.onload = function () { res(String(r.result)); }; r.onerror = function () { res(null); }; r.readAsDataURL(f); });
        if (!sbReady) toast('Stored locally as data — sign in to host it in the cloud.');
      }
      if (url) vals.push(url);
    }
    if (vals.length) {
      target.value = mediaMulti ? (target.value ? target.value.replace(/\s+$/, '') + '\n' : '') + vals.join('\n') : vals[0];
      target.dispatchEvent(new Event('input', { bubbles: true }));
      toast('File added');
    }
  }

  /* ---------- edit / template load ---------- */
  function applyEntry(entry) {
    if (!entry) return;
    editId = entry.id;
    if (entry.type && typeById(entry.type)) selType = entry.type;
    selectType(selType, false);
    if (entry.fields) Object.keys(entry.fields).forEach(function (k) { var el = document.getElementById(k); if (el) { if (el.type === 'checkbox') el.checked = !!entry.fields[k]; else el.value = entry.fields[k]; } });
    if (entry.opts) opts = Object.assign({}, opts, entry.opts);
    if (entry.design) design = QRC.norm(entry.design);
    if (entry.frame) selFrame = entry.frame;
    var adv = entry.advSettings || {};
    if (adv.name) $('#advName').value = adv.name;
    if (adv.folderId) $('#advFolderId').value = adv.folderId;
    if (adv.utm) { $('#advUtmS').value = adv.utm.s || ''; $('#advUtmM').value = adv.utm.m || ''; $('#advUtmC').value = adv.utm.c || ''; }
    if (adv.expiry) $('#advExpiry').value = adv.expiry;
    if (adv.rulesRaw) {
      $('#advIos').value = adv.rulesRaw.advIos || ''; $('#advAndroid').value = adv.rulesRaw.advAndroid || ''; $('#advDesktop').value = adv.rulesRaw.advDesktop || '';
      $('#advLangRules').value = adv.rulesRaw.advLangRules || ''; $('#advDaypart').value = adv.rulesRaw.advDayPart || ''; $('#advAB').value = adv.rulesRaw.advAB || '';
      $('#advMaxScans').value = adv.rulesRaw.advMaxScans || ''; $('#advFallback').value = adv.rulesRaw.advFallback || '';
    }
    if (entry.shortCode) previewCode = entry.shortCode;
    $('#studioTitle').textContent = 'Editing — ' + (adv.name || entry.typeName || 'QR code');
    syncDesignControls();
    queueRender();
  }

  /* ---------- init ---------- */
  function populateFolders() {
    var sel = $('#advFolderId');
    var folders = [];
    try { folders = JSON.parse(Storage.get('qr_folders') || '[]'); } catch (e) {}
    sel.innerHTML = '<option value="">No folder</option>' + folders.map(function (f) { return '<option value="' + esc(f.id) + '">' + esc(f.name) + '</option>'; }).join('');
  }
  function init() {
    design = QRC.norm(Object.assign({}, QRC.defaultsFor('scan'), { frame: 'scan' }));
    design.label.text = 'SCAN ME';
    var qs = new URLSearchParams(location.search);
    var wantType = qs.get('type');
    var editParam = qs.get('id');
    if (editParam) {
      var found = loadSaved().find(function (x) { return String(x.id) === String(editParam); });
      if (found) applyEntry(found);
      else { selectType(wantType && typeById(wantType) ? wantType : 'url', true); }
    } else {
      selectType(wantType && typeById(wantType) ? wantType : 'url', true);
    }
    var tmpl = qs.get('template');
    if (tmpl) {
      var preset = PRESETS.find(function (p) { return p[0].toLowerCase() === tmpl.toLowerCase(); });
      if (preset) $$('#presetRow [data-preset]')[PRESETS.indexOf(preset)]?.click();
    }
    var hadPending = false;
    try {
      var pending = sessionStorage.getItem('qube_pending_template');
      if (pending) {
        sessionStorage.removeItem('qube_pending_template');
        hadPending = true;
        var pcfg = JSON.parse(pending);
        if (pcfg && pcfg.opts) opts = Object.assign({}, opts, pcfg.opts);
        if (pcfg && pcfg.design) design = QRC.norm(pcfg.design);
        if (pcfg && pcfg.frame) selFrame = pcfg.frame;
      }
    } catch (e) {}

    // Offer to restore an unsaved draft — only on a plain new-code visit.
    if (!editParam && !tmpl && !hadPending) {
      var dr = null;
      try { dr = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) {}
      if (dr && (dr.opts || dr.fields)) {
        var rbar = $('#restoreBar');
        if (rbar) {
          rbar.hidden = false;
          var when = dr.ts ? new Date(dr.ts) : null;
          var whenTxt = when && !isNaN(when) ? ' from ' + when.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
          var barMut = rbar.querySelector('.mut');
          if (barMut) barMut.textContent = 'We found an unsaved draft' + whenTxt + ' on this device.';
          $('#restoreDraftBtn').addEventListener('click', function () {
            applyDraft(dr);
            rbar.hidden = true;
            toast('Draft restored — nothing was lost');
          });
          $('#discardDraftBtn').addEventListener('click', function () {
            try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
            rbar.hidden = true;
            $('#draftRow').hidden = true;
            toast('Starting fresh');
          });
        }
      }
    }
    renderFrameGrid();
    renderPresets();
    renderTemplates();
    populateFolders();
    bindDesign();
    syncDesignControls();
    updateLibCount();
    renderPreview();

    $('#typeSearch').addEventListener('input', renderTypes);
    $('#advPwdOn').addEventListener('change', function () { $('#advPwdWrap').style.display = this.checked ? '' : 'none'; });
    $$('#cfArea');
    document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('#cfArea')) queueRender(); });
    document.addEventListener('change', function (e) { if (e.target.closest && e.target.closest('#cfArea')) queueRender(); });
    document.addEventListener('click', function (e) {
      var mp = e.target.closest && e.target.closest('.media-pick');
      if (mp) {
        mediaTarget = mp.dataset.target;
        mediaMulti = mp.dataset.multi === '1';
        var f = $('#mediaFile');
        f.accept = mp.dataset.accept || 'image/*';
        f.multiple = mediaMulti;
        f.click();
      }
    });
    $('#mediaFile').addEventListener('change', async function () { await handleMediaFiles(this.files); this.value = ''; });

    $('#saveBtn').addEventListener('click', function () { saveQR(false); });
    $('#downloadBtn').addEventListener('click', function () {
      var size = parseInt(g('exportSize') || '1024', 10);
      QRC.download(currentEntry(), { format: 'png', size: size, name: g('advName') || 'qube-code' }).then(function (r) { if (r) toast('PNG downloaded'); });
    });
    $('#exportBtn').addEventListener('click', function () {
      var host = $('#kqrExportPageHost');
      QRC.openExport(currentEntry());
      setTimeout(function () { if (host) host.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    });
    $('#verifyBtn').addEventListener('click', async function () {
      try {
        var cv = await QRC.renderCanvas(currentEntry(), { size: 800, transparent: false });
        var hit = decodeFromCanvas(cv);
        if (hit) toast('Verified — scans decode correctly ✓');
        else toast('Could not decode the preview — increase size or contrast.', true);
      } catch (e) { toast('Verification failed in this browser.', true); }
    });
    $('#copySaved').addEventListener('click', function () {
      var a = $('#savedLink');
      if (a.href) navigator.clipboard.writeText(a.href).then(function () { toast('Link copied'); }, function () { toast('Copy failed', true); });
    });
    $$('[data-view]').forEach(function (b) { b.addEventListener('click', function () { switchView(b.dataset.view); }); });
    $$('[data-goto]').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.step-btn').forEach(function (x) { x.classList.toggle('act', x === b); });
        stepVisited[b.dataset.goto] = true;
        updateSteps();
        var t = document.getElementById(b.dataset.goto);
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    var designPanel = $('#stepDesign');
    if (designPanel) designPanel.addEventListener('change', function () { stepVisited.stepDesign = true; updateSteps(); });
    $('#seqFillBtn').addEventListener('click', fillSequence);
    $('#bulkGenBtn').addEventListener('click', runBulk);
    $('#bulkUploadBtn').addEventListener('click', function () { $('#bulkFile').click(); });
    $('#bulkFile').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { $('#bulkData').value = String(r.result || ''); toast('Loaded ' + f.name); };
      r.readAsText(f); this.value = '';
    });
    $$('[data-scantab]').forEach(function (b) {
      b.addEventListener('click', function () {
        var cam = b.dataset.scantab === 'camera';
        $('#scanCameraBox').style.display = cam ? '' : 'none';
        $('#scanImageBox').style.display = cam ? 'none' : '';
        if (!cam) stopCamera();
      });
    });
    $('#camStartBtn').addEventListener('click', startCamera);
    $('#camStopBtn').addEventListener('click', stopCamera);
    var decDrop = $('#decodeDrop');
    decDrop.addEventListener('click', function () { $('#decodeFile').click(); });
    decDrop.addEventListener('dragover', function (e) { e.preventDefault(); });
    decDrop.addEventListener('drop', function (e) { e.preventDefault(); decodeImageFile(e.dataTransfer.files[0]); });
    $('#decodeFile').addEventListener('change', function () { decodeImageFile(this.files[0]); this.value = ''; });
    $('#scanUseBtn').addEventListener('click', function () {
      if (!lastScan) return;
      switchView('studio');
      selectType(/^https?:\/\//i.test(lastScan) ? 'url' : 'text', false);
      var f0 = document.getElementById('f0');
      if (f0) f0.value = lastScan;
      queueRender();
      toast('Decoded content loaded');
    });
    $('#scanCopyBtn').addEventListener('click', function () { if (lastScan) navigator.clipboard.writeText(lastScan).then(function () { toast('Copied'); }); });
    $('#openPalette').addEventListener('click', openPalette);
    $('#paletteInput').addEventListener('input', function () { renderPalette(this.value); });
    $('#paletteInput').addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        paletteSel = Math.max(0, Math.min(paletteList.length - 1, paletteSel + (e.key === 'ArrowDown' ? 1 : -1)));
        $$('#paletteItems .it').forEach(function (el, i) { el.classList.toggle('sel', i === paletteSel); });
      } else if (e.key === 'Enter') {
        var t = paletteList[paletteSel];
        if (t) { closePalette(); selectType(t.id, true); document.getElementById('stepContent').scrollIntoView({ behavior: 'smooth' }); }
      } else if (e.key === 'Escape') closePalette();
    });
    $('#scrim').addEventListener('click', closePalette);
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        var t = e.target;
        var tag = t && t.tagName;
        var texty = t && (t.isContentEditable || (tag === 'TEXTAREA') || (tag === 'INPUT' && ['text', 'search', 'number', 'url', 'email', 'password', 'tel', ''].indexOf(t.type) > -1));
        if (!texty) { e.preventDefault(); doUndo(); }
      }
      if (e.key === 'Escape') closePalette();
    });
    $('#themeBtn').addEventListener('click', function () {
      var light = document.documentElement.classList.toggle('lm');
      document.body.classList.toggle('lm', light);
      try { localStorage.setItem('theme', light ? 'light' : 'dark'); } catch (e) {}
    });
    window.addEventListener('col-auth-changed', function () { populateFolders(); });
    // topbar progress
    var bar = $('#topbar'), line = $('.progress-line');
    addEventListener('scroll', function () {
      var y = window.scrollY || 0;
      if (bar) bar.classList.toggle('scrolled', y > 8);
      if (line) { var h = (document.documentElement.scrollHeight - innerHeight) || 1; line.style.width = Math.min(100, (y / h) * 100) + '%'; }
    }, { passive: true });
    renderChips();
    renderTypes();
    // Arm the safety net only after the initial state is rendered, so boot
    // itself never records undo steps or writes a draft.
    undoStack = [];
    lastSnap = snapNow();
    draftReady = true;
    updateSteps();
  }

  var tries = 0;
  (function boot() {
    if (window.QRC && typeof QRCodeStyling !== 'undefined' && window.DYNAMIC_QR) { init(); return; }
    if (++tries < 50) setTimeout(boot, 160);
    else { init(); }
  })();
})();
