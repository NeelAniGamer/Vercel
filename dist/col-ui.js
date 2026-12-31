// Shared UI Logic: Cursor, Ambient Background, Theme Toggle, Mobile Menu
;(function () {
  // Vercel Speed Insights for legacy/static pages. The React GamePage uses
  // the package component directly; this covers the other HTML entrypoints.
  const _isLocalDev = /^(localhost|127\.0\.0\.1|::1)$/.test(location.hostname) || location.protocol === 'file:'
  if (!window.si && !_isLocalDev) {
    window.si = function () { (window.siq = window.siq || []).push(arguments); };
    const speedInsightsScript = document.createElement('script');
    speedInsightsScript.defer = true;
    speedInsightsScript.src = '/_vercel/speed-insights/script.js';
    document.head.appendChild(speedInsightsScript);
  }

  // Haptic feedback helper — silent on desktop, uses navigator.vibrate on mobile
  function haptic(style) {
    if (!navigator.vibrate) {return}
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {return}
    try {
      switch (style) {
        case 'light': navigator.vibrate(8); break
        case 'medium': navigator.vibrate(15); break
        case 'heavy': navigator.vibrate(25); break
        case 'success': navigator.vibrate([10, 50, 15]); break
        default: navigator.vibrate(10)
      }
    } catch (e) {}
  }

  // Generic UI Input Debounce Helper (Point 4: Debounce search and autocomplete inputs)
  window.colDebounce = function (func, waitMs = 300) {
    let timeout = null;
    return function (...args) {
      clearTimeout(timeout);
      timeout = setTimeout(() => func.apply(this, args), waitMs);
    };
  };

  // OS & Platform Detection System: Windows, Mac, Linux, Android, iOS
  function initColOS() {
    var nav = window.navigator || {};
    var ua = nav.userAgent || '';
    var platform = nav.platform || '';
    var userAgentData = nav.userAgentData || null;
    var osName = 'windows';

    if (userAgentData && userAgentData.platform) {
      var p = userAgentData.platform.toLowerCase();
      if (p.includes('win')) osName = 'windows';
      else if (p.includes('mac')) osName = 'mac';
      else if (p.includes('linux')) osName = 'linux';
      else if (p.includes('android')) osName = 'android';
      else if (p.includes('ios') || p.includes('iphone') || p.includes('ipad')) osName = 'ios';
    } else {
      if (/Win/i.test(platform) || /Windows/i.test(ua)) osName = 'windows';
      else if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) osName = 'mac';
      else if (/Linux/i.test(platform) || /Linux/i.test(ua)) osName = 'linux';
      else if (/Android/i.test(ua)) osName = 'android';
      else if (/iPhone|iPad|iPod/i.test(ua)) osName = 'ios';
    }

    var isMac = osName === 'mac' || osName === 'ios';
    var isWin = osName === 'windows';
    var isLinux = osName === 'linux';
    var isAndroid = osName === 'android';

    document.documentElement.setAttribute('data-os', osName);
    document.documentElement.classList.add('os-' + osName);

    window.__colOS = {
      name: osName,
      isMac: isMac,
      isWindows: isWin,
      isAndroid: isAndroid,
      isLinux: isLinux,
      modKey: isMac ? '⌘' : 'Ctrl',
      shortcutText: isMac ? '⌘K' : 'Ctrl+K',
      shortcutInline: isMac ? '⌘K' : 'Ctrl K'
    };

    function applyPlatformKeys() {
      var kText = window.__colOS.shortcutInline;
      var fullKey = window.__colOS.shortcutText;
      var tip = 'Press ' + fullKey + ' or / to search all 16 applications';

      var navTrig = document.querySelector('.nav-cmd-trigger');
      if (navTrig) {
        navTrig.setAttribute('title', tip);
        var nk = navTrig.querySelector('kbd');
        if (nk) nk.textContent = kText;
      }

      var heroPill = document.querySelector('.hero-cmd-pill');
      if (heroPill) {
        heroPill.setAttribute('title', tip);
        var hk = heroPill.querySelector('.hcp-kbd');
        if (hk) hk.textContent = kText;
      }

      var sfBtn = document.querySelector('.sf-cmd-btn');
      if (sfBtn) {
        sfBtn.setAttribute('title', tip);
        var sk = sfBtn.querySelector('kbd');
        if (sk) sk.textContent = kText;
      }

      var osHint = document.querySelector('.col-cmd-hint-toggle kbd');
      if (osHint) {
        osHint.textContent = fullKey;
      }

      document.querySelectorAll('.col-os-key').forEach(function (el) {
        el.textContent = kText;
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', applyPlatformKeys);
    } else {
      applyPlatformKeys();
    }

    window.addEventListener('keydown', function (e) {
      var isK = (isMac ? e.metaKey : e.ctrlKey) && (e.key === 'k' || e.key === 'K');
      if (isK && typeof window.toggleColCmdPalette === 'function') {
        e.preventDefault();
        e.stopPropagation();
        window.toggleColCmdPalette();
      }
    }, true);
  }
  initColOS();

  // Global Liquid Glass Toggle Fallback (ensures desktop PC toggle works even when pull-refresh.js is not loaded)
  if (typeof window.toggleAppleLiquidGlass !== 'function') {
    window.toggleAppleLiquidGlass = function (force) {
      var isCurrentlyOn = document.documentElement.classList.contains('apple-glass');
      var willEnable = typeof force === 'boolean' ? force : !isCurrentlyOn;
      try {
        if (window.ColCookie) window.ColCookie.set('liquid_glass', willEnable ? 'true' : 'false', 365);
        localStorage.setItem('liquid_glass', willEnable ? 'true' : 'false');
      } catch (e) {}
      document.documentElement.classList.toggle('apple-glass', willEnable);
      return willEnable;
    };
  }

  // 0. Ambient Visual System Auto-Injector (Aurora Mesh & Cyber Grid)
  // Full-fidelity 3-orb ambient mesh + cyber spotlight across all devices.
  // Hardware-accelerated GPU layers run at full unthrottled refresh rates.
  function initAmbientVisuals() {
    if (document.querySelector('.col-ambient-bg')) {return;}
    if ((document.body && document.body.getAttribute('data-col-no-ambient') === '1') || document.getElementById('apple-liquid-backdrop') || document.documentElement.classList.contains('apple-glass') || document.documentElement.classList.contains('is-iphone')) {
      return;
    }
    const bg = document.createElement('div');
    bg.className = 'col-ambient-bg';
    bg.setAttribute('aria-hidden', 'true');
    const orbs = '<div class="col-ambient-orb col-orb-1"></div><div class="col-ambient-orb col-orb-2"></div><div class="col-ambient-orb col-orb-3"></div><div class="col-ambient-spotlight"></div>';
    bg.innerHTML = orbs;
    if (document.body) {
      document.body.insertBefore(bg, document.body.firstChild);
      setupAmbientPause(bg);
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        document.body.insertBefore(bg, document.body.firstChild);
        setupAmbientPause(bg);
      });
    }
  }
  // Pause ambient animations ONLY when tab is explicitly hidden to release background cycles
  function setupAmbientPause(bg) {
    function apply() {
      bg.classList.toggle('col-perf-pause', document.hidden);
    }
    document.addEventListener('visibilitychange', apply);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAmbientVisuals);
  } else {
    initAmbientVisuals();
  }

  // 1. Cursor & Mouse Spotlight Tracking (Desktop pointer only — zero mobile CPU overhead)
  const isTouch = window.matchMedia('(pointer: coarse)').matches
  const isGamePage = /Driving|Academy|solar|gesture|rpg/i.test(location.pathname)

  if (!isTouch && !isGamePage) {
    const dot = document.getElementById('cDot'),
      ring = document.getElementById('cRing')
    let spot = null
    let mx = window.innerWidth / 2,
      my = window.innerHeight / 3,
      rx = mx,
      ry = my
    let ringRaf = null

    let lastRingTime = null
    function updateRing(now) {
      now = now || performance.now()
      const dt = lastRingTime ? Math.min((now - lastRingTime) / 1000, 0.05) : 0.016
      lastRingTime = now
      const dx = mx - rx
      const dy = my - ry
      // Exponential decay spring: mathematically identical tracking whether at 60Hz, 90Hz, 120Hz, or 144Hz
      const alpha = 1 - Math.exp(-24 * dt)
      rx += dx * alpha
      ry += dy * alpha
      if (ring) {
        ring.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0) translate(-50%,-50%)'
      }
      if (Math.abs(dx) > 0.15 || Math.abs(dy) > 0.15) {
        ringRaf = requestAnimationFrame(updateRing)
      } else {
        rx = mx
        ry = my
        if (ring) {
          ring.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0) translate(-50%,-50%)'
        }
        ringRaf = null
        lastRingTime = null
      }
    }

    let cursorRaf = null
    document.addEventListener(
      'mousemove',
      function (e) {
        if (!document.body.classList.contains('has-mouse')) {
          document.body.classList.add('has-mouse')
        }
        mx = e.clientX
        my = e.clientY
        if (!cursorRaf) {
          cursorRaf = requestAnimationFrame(function () {
            cursorRaf = null
            if (dot) {
              dot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0) translate(-50%,-50%)'
            }
            if (!spot) {
              spot = document.querySelector('.col-ambient-spotlight')
            }
            if (spot) {
              spot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)'
            }
          })
        }
        if (!ringRaf && ring) {
          ringRaf = requestAnimationFrame(updateRing)
        }
      },
      { passive: true }
    )

    // Event delegation for cursor hover state on interactive targets
    document.addEventListener('mouseover', function (e) {
      if (e.target && e.target.closest('a, button, select, input, .typing-area, [role="button"], .hz-toggle, .pc')) {
        document.body.classList.add('ch')
      }
    }, { passive: true })

    document.addEventListener('mouseout', function (e) {
      if (e.target && e.target.closest('a, button, select, input, .typing-area, [role="button"], .hz-toggle, .pc')) {
        document.body.classList.remove('ch')
      }
    }, { passive: true })
  }

  // 2. Mobile Menu & In-App Updater — Engineered for 720p→2K
  const mmb = document.getElementById('mmb'),
    nl = document.getElementById('navLinks') || document.querySelector('.top-nav .nav-links, .nav .nav-links') || document.querySelector('.top-nav .nav-links, .nav .nav-links')
  if (mmb) {
    mmb.innerHTML = '<span class="m-line"></span><span class="m-line"></span><span class="m-line"></span>'
    mmb.setAttribute('aria-label', 'Toggle navigation menu')
    mmb.setAttribute('aria-expanded', 'false')
    if (mmb) {
      // — Helper: lock body scroll without layout shift —
      let _lockY = 0
      let _navLocked = false
      function lockNav() {
        _lockY = window.scrollY
        _navLocked = true
        const sb = window.innerWidth - document.documentElement.clientWidth
        if (sb > 0) {document.documentElement.style.setProperty('--scrollbar-comp', sb + 'px')}
        document.body.classList.add('nav-lock')
        document.body.style.top = '-' + _lockY + 'px'
        document.body.style.position = 'fixed'
        document.body.style.width = '100%'
        mmb.setAttribute('aria-expanded', 'true')
        if (nl) nl.setAttribute('aria-hidden', 'false')
      }
      function unlockNav() {
        document.body.classList.remove('nav-lock')
        document.body.style.position = ''
        document.body.style.top = ''
        document.body.style.width = ''
        document.documentElement.style.removeProperty('--scrollbar-comp')
        // Only restore the scroll position if the nav was actually locked.
        // Without this guard, unlockNav() ran window.scrollTo(0, 0) on every
        // desktop resize (createOrUpdateBar calls closeMobileDrawer), which
        // yanked the reader back to the top of the page.
        if (_navLocked) {
          window.scrollTo(0, _lockY)
          _navLocked = false
        }
        mmb.setAttribute('aria-expanded', 'false')
        if (nl) nl.setAttribute('aria-hidden', 'true')
      }
      function isNavOpen() {
        return Boolean(_drawer && _drawer.classList.contains('active'))
      }

      // Dedicated, Isolated Centered Mobile Drawer
      let _drawer = null
      function getOrCreateMobileDrawer() {
        if (_drawer) {return _drawer}
        const existing = document.getElementById('colMobileDrawer')
        if (existing) {
          _drawer = existing
          return _drawer
        }

        const d = document.createElement('div')
        d.id = 'colMobileDrawer'
        d.className = 'col-mobile-drawer'
        d.setAttribute('aria-modal', 'true')
        d.setAttribute('role', 'dialog')
        d.setAttribute('aria-label', 'Mobile Navigation')

        let curPath = (location.pathname.split('/').pop() || 'home').replace('.html', '').toLowerCase()
        if (curPath === '' || curPath === 'index') {curPath = 'home'}
        const isKoraQrPage = curPath === 'qr' || curPath === 'qr-editor' || curPath === 'qr-compare' || curPath === 'q'

        function isActLink(target) {
          return curPath === target ? ' act' : ''
        }

        const cmdSecondaryBtn = isKoraQrPage
          ? ('<a href="' + (curPath === 'qr-editor' ? '/qr' : '/qr-editor') + '" class="cmd-btn-secondary">' +
              '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' +
              '<span>' + (curPath === 'qr-editor' ? 'Saved Library' : 'KoraQR Studio') + '</span>' +
            '</a>')
          : ('<a href="/download" class="cmd-btn-secondary">' +
              '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
              '<span>Downloads Hub</span>' +
            '</a>')

        d.innerHTML =
          '<div class="cmd-backdrop" id="cmdBackdrop"></div>' +
          '<div class="cmd-panel">' +
            '<div class="cmd-header">' +
              '<div class="cmd-brand">' +
                '<img src="/assets/images/Class.png" alt="Class Of Learners" class="cmd-logo" width="36" height="36" />' +
                '<div class="cmd-brand-text">' +
                  '<span class="cmd-brand-name">Class Of Learners</span>' +
                  '<span class="cmd-brand-badge">v1.4</span>' +
                '</div>' +
              '</div>' +
              '<button type="button" class="cmd-close-btn" id="cmdCloseBtn" aria-label="Close menu">' +
                '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
              '</button>' +
            '</div>' +

            '<div class="cmd-nav-group">' +
              '<a href="/" class="cmd-link' + isActLink('home') + '">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>' +
                '<span>Home</span>' +
              '</a>' +
              '<a href="/about" class="cmd-link' + isActLink('about') + '">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>' +
                '<span>About</span>' +
              '</a>' +
              '<a href="/school" class="cmd-link' + isActLink('school') + '">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></svg>' +
                '<span>School</span>' +
              '</a>' +
              '<a href="/sneh-asha" class="cmd-link' + isActLink('sneh-asha') + '">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>' +
                '<span>Sneh Asha</span>' +
              '</a>' +
              '<a href="/making" class="cmd-link' + isActLink('making') + '">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"/></svg>' +
                '<span>Making</span>' +
              '</a>' +

              '<div class="cmd-accordion" id="cmdAccordion">' +
                '<button type="button" class="cmd-accordion-btn" id="cmdAccBtn">' +
                  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>' +
                  '<span>Projects</span>' +
                  '<svg class="cmd-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>' +
                '</button>' +
                '<div class="cmd-accordion-list" id="cmdAccList">' +
                  '<a href="/ati" class="cmd-acc-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg><span>Typing Instructor</span></a>' +
                  '<a href="/solar" class="cmd-acc-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg><span>Solar Engine</span></a>' +
                  '<a href="/gesture" class="cmd-acc-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8h1a4 4 0 010 8h-1"/><path d="M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg><span>Perceptus Flow</span></a>' +
                  '<a href="/rpg" class="cmd-acc-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg><span>RPG Game</span></a>' +
                  '<a href="/qr-editor" class="cmd-acc-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="8" height="8" rx="1"/><rect x="14" y="2" width="8" height="8" rx="1"/><rect x="2" y="14" width="8" height="8" rx="1"/><rect x="14" y="14" width="4" height="4"/><rect x="20" y="14" width="2" height="2"/><rect x="14" y="20" width="2" height="2"/><rect x="20" y="20" width="2" height="2"/></svg><span>KoraQR Studio</span></a>' +
                  '<a href="/Terra3D/" class="cmd-acc-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/></svg><span>Terra3D Atlas</span></a>' +
                  '<a href="/Career" class="cmd-acc-item"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg><span>Career Compass</span></a>' +
                  '<a href="/civiclogic" class="cmd-acc-item"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="9" y1="7" x2="16" y2="7"/><line x1="9" y1="11" x2="14" y2="11"/></svg><span>CivicLogic DB</span></a>' +
                  '<a href="/CastFlow" class="cmd-acc-item"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg><span>CastFlow Studio</span></a>' +
                  '<a href="/cereal" class="cmd-acc-item"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg><span>Cereal AI App</span></a>' +
                  '<a href="/Traffic/Driving" class="cmd-acc-item"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg><span>Traffic Academy</span></a>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="cmd-setting-card">' +
              '<div class="cmd-setting-info">' +
                '<div class="cmd-setting-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg></div>' +
                '<div>' +
                  '<div class="cmd-setting-title">Appearance</div>' +
                  '<div class="cmd-setting-desc" id="cmdThemeDesc">' + (document.body.classList.contains('lm') ? 'Light Mica' : 'Dark VisionOS') + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="hz-toggle cmd-hz-toggle" id="cmdHzToggle">' +
                '<div class="hz-clouds"></div><div class="hz-stars"></div><div class="hz-orb"></div>' +
              '</div>' +
            '</div>' +

            '<div class="cmd-setting-card cmd-liquid-card">' +
              '<div class="cmd-setting-info">' +
                '<div class="cmd-setting-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg></div>' +
                '<div>' +
                  '<div class="cmd-setting-title">Liquid Glass UI</div>' +
                  '<div class="cmd-setting-desc" id="cmdLiquidDesc">' + (document.documentElement.classList.contains('is-iphone') ? 'Apple VisionOS &amp; iOS' : 'Standard Material') + '</div>' +
                '</div>' +
              '</div>' +
              '<button type="button" class="cmd-toggle-pill' + (document.documentElement.classList.contains('is-iphone') ? ' active' : '') + '" id="cmdLiquidToggle" aria-label="Toggle Apple Liquid Glass">' +
                '<span class="cmd-toggle-thumb"></span>' +
              '</button>' +
            '</div>' +

            '<div class="cmd-quick-deck">' +
              '<a href="/making" class="cmd-tile highlight">' +
                '<span class="cmd-tile-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span>' +
                '<span class="cmd-tile-title">Making</span>' +
                '<span class="cmd-tile-sub">AIs, Services &amp; Stack</span>' +
              '</a>' +
              '<a href="/ati" class="cmd-tile">' +
                '<span class="cmd-tile-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/></svg></span>' +
                '<span class="cmd-tile-title">Typing Instructor</span>' +
                '<span class="cmd-tile-sub">Tutor &amp; Speed Test</span>' +
              '</a>' +
              '<a href="/solar" class="cmd-tile">' +
                '<span class="cmd-tile-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/></svg></span>' +
                '<span class="cmd-tile-title">Solar 3D Engine</span>' +
                '<span class="cmd-tile-sub">Cosmic Physics Sim</span>' +
              '</a>' +
            '</div>' +

            '<div class="cmd-actions-deck">' +
              '<button type="button" class="cmd-btn-primary" id="cmdLoginBtn">' +
                '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' +
                '<span>Sign In</span>' +
              '</button>' +
              cmdSecondaryBtn +
            '</div>' +

            '<div class="cmd-footer">' +
              '<span>Class Of Learners &copy; 2026</span>' +
              '<div>' +
                '<a href="/privacy" style="margin-right: 12px;">Privacy</a>' +
                '<a href="/terms">Terms</a>' +
              '</div>' +
            '</div>' +
          '</div>'

        document.body.appendChild(d)
        _drawer = d

        // Close handlers
        const closeBtn = d.querySelector('#cmdCloseBtn')
        if (closeBtn) {closeBtn.addEventListener('click', closeDrawer)}
        const backdrop = d.querySelector('#cmdBackdrop')
        if (backdrop) {backdrop.addEventListener('click', closeDrawer)}

        // Accordion toggle
        const accBtn = d.querySelector('#cmdAccBtn')
        const acc = d.querySelector('#cmdAccordion')
        if (accBtn && acc) {
          accBtn.addEventListener('click', function () {
            acc.classList.toggle('active')
          })
        }

        // Theme toggle
        const cmdHz = d.querySelector('#cmdHzToggle')
        if (cmdHz) {
          cmdHz.addEventListener('click', function () {
            if (typeof window.hzToggle === 'function') {
              window.hzToggle()
            } else {
              document.body.classList.toggle('lm')
              try { localStorage.setItem('theme', document.body.classList.contains('lm') ? 'light' : 'dark') } catch (e) {}
            }
            setTimeout(function () {
              const desc = document.getElementById('cmdThemeDesc')
              if (desc) {desc.textContent = document.body.classList.contains('lm') ? 'Light Mica' : 'Dark VisionOS'}
            }, 60)
          })
        }

        // Apple Liquid Glass toggle
        const cmdLiquid = d.querySelector('#cmdLiquidToggle')
        if (cmdLiquid) {
          cmdLiquid.addEventListener('click', function () {
            const enabled = typeof window.toggleAppleLiquidGlass === 'function' ? window.toggleAppleLiquidGlass() : false
            cmdLiquid.classList.toggle('active', enabled)
            const desc = document.getElementById('cmdLiquidDesc')
            if (desc) {
              desc.textContent = enabled ? 'Apple VisionOS & iOS' : 'Standard Material'
            }
          })
        }

        // Login button
        const loginBtn = d.querySelector('#cmdLoginBtn')
        if (loginBtn) {
          loginBtn.addEventListener('click', function () {
            closeDrawer()
            if (typeof window.openLogin === 'function') {window.openLogin()}
            else {location.href = '/dashboard'}
          })
        }

        // Auto-close on link tap
        d.querySelectorAll('a').forEach(function (link) {
          link.addEventListener('click', closeDrawer)
        })

        // Swipe to dismiss mobile drawer (horizontal swipe > 80px)
        let _sx = 0, _sy = 0
        d.addEventListener(
          'touchstart',
          function (e) {
            _sx = e.touches[0].clientX
            _sy = e.touches[0].clientY
          },
          { passive: true }
        )
        d.addEventListener(
          'touchend',
          function (e) {
            const dx = e.changedTouches[0].clientX - _sx
            const dy = e.changedTouches[0].clientY - _sy
            if (dx > 80 && Math.abs(dx) > Math.abs(dy) * 1.5) {
              closeDrawer()
            }
          },
          { passive: true }
        )

        return _drawer
      }

      function openDrawer() {
        const d = getOrCreateMobileDrawer()
        d.classList.add('active')
        lockNav()
        if (mmb) {mmb.classList.add('active')}
        const bbarMenu = document.querySelector('.bbar-menu')
        if (bbarMenu) {bbarMenu.classList.add('act')}
        haptic('light')
      }

      function closeDrawer() {
        const wasOpen = _drawer && _drawer.classList.contains('active')
        if (_drawer) {_drawer.classList.remove('active')}
        unlockNav()
        if (mmb) {mmb.classList.remove('active')}
        const bbarMenu = document.querySelector('.bbar-menu')
        if (bbarMenu) {bbarMenu.classList.remove('act')}
        if (wasOpen) {haptic('medium')}
      }

      window.openMobileDrawer = openDrawer
      window.closeMobileDrawer = closeDrawer

      if (mmb && !mmb.dataset.mmbBound) {
        mmb.dataset.mmbBound = 'true'
        mmb.addEventListener('click', function () {
          const d = getOrCreateMobileDrawer()
          if (d.classList.contains('active')) {closeDrawer()}
          else {openDrawer()}
        })
      }

      // Android Native App detection
      if (/ClassOfLearnersApp/i.test(navigator.userAgent)) {
        document.documentElement.classList.add('is-android-app')
        document.body.classList.add('is-android-app')
      }

      // Close on Escape
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && isNavOpen()) {
          closeDrawer()
        }
      })

      // Mobile dropdown toggle (accordion, no propagation to drawer close)
      const dropdowns = nl ? nl.querySelectorAll('.dropdown') : []
      dropdowns.forEach(function (dd) {
        const btn = dd.querySelector('.dropdown-btn')
        if (btn) {
          btn.setAttribute('aria-expanded', 'false')
          btn.addEventListener('click', function (e) {
            e.preventDefault()
            e.stopPropagation()
            const willOpen = !dd.classList.contains('active')
            // close others (accordion)
            dropdowns.forEach(function (o) {
              if (o !== dd) {
                o.classList.remove('active')
                const b = o.querySelector('.dropdown-btn')
                if (b) {b.setAttribute('aria-expanded', 'false')}
              }
            })
            dd.classList.toggle('active')
            btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false')
            haptic('light')
          })
        }
      })


      // In-App Update Button (Version Aware)
      try {
        const isWebView = /wv/i.test(navigator.userAgent) || /Build\//i.test(navigator.userAgent)
        if (isWebView) {
          fetch('/version.json', { signal: AbortSignal.timeout(5000) })
            .then((r) => r.json())
            .then((data) => {
              const currentV = localStorage.getItem('col_apk_version') || '0'
              if (parseInt(data.versionCode, 10) > parseInt(currentV, 10)) {
                if (!document.getElementById('apkUpdateBtn')) {
                  const updBtn = document.createElement('a')
                  updBtn.id = 'apkUpdateBtn'
                  updBtn.href = data.apkUrl || '/COL.apk'
                  updBtn.className = 'cmd-btn-primary mobile-dl'
                  updBtn.innerHTML = 'Update App (v' + (data.versionName || data.versionCode) + ')'
                  updBtn.style.display = 'flex'
                  updBtn.style.backgroundColor = 'var(--signal, #F2B84B)'
                  updBtn.style.color = '#000'
                  updBtn.style.textAlign = 'center'
                  updBtn.setAttribute('download', '')
                  updBtn.onclick = function () {
                    localStorage.setItem('col_apk_version', data.versionCode)
                    setTimeout(() => {
                      this.style.display = 'none'
                    }, 1000)
                    if (typeof window.toast === 'function') { window.toast('Downloading update... Check notifications or your file manager to install.', '#10b981') }
                  }
                  const drawer = getOrCreateMobileDrawer()
                  const deck = drawer ? drawer.querySelector('.cmd-actions-deck') : null
                  if (deck) {
                    deck.prepend(updBtn)
                  } else {
                    const nlElem = document.querySelector('.nav-links')
                    if (nlElem) {nlElem.appendChild(updBtn)}
                  }
                }
              }
            })
            .catch((_e) => console.warn('Could not fetch version for update check.'))
        }
      } catch (_e) {}
    }
  }
})()

// 3. Desktop Navbar Scroll State (.top-nav.s with Hysteresis & Initial Sync)
;(function () {
  function syncNavScroll() {
    var topNav = document.getElementById('topNav') || document.querySelector('.top-nav')
    if (!topNav) return
    var isPill = topNav.classList.contains('s')
    // Hysteresis deadzone: 60px down to enter pill mode, 25px up to return to stuck
    var threshold = isPill ? 25 : 60
    var shouldBePill = window.scrollY > threshold
    if (isPill !== shouldBePill) {
      topNav.classList.toggle('s', shouldBePill)
    }
  }

  var navTicking = false
  window.addEventListener(
    'scroll',
    function () {
      if (!navTicking) {
        requestAnimationFrame(function () {
          syncNavScroll()
          navTicking = false
        })
        navTicking = true
      }
    },
    { passive: true }
  )

  // Immediate sync on page load / DOM ready so back-navigation or pre-scrolled pages don't jump
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncNavScroll)
  } else {
    syncNavScroll()
  }
  window.addEventListener('load', syncNavScroll, { once: true })
})()

// Register Service Worker for PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      navigator.serviceWorker.getRegistrations().then(function (registrations) {
        for (var r of registrations) { r.unregister(); }
      });
      if (typeof caches !== 'undefined') {
        caches.keys().then(function (names) {
          for (var name of names) { caches.delete(name); }
        });
      }
      return;
    }
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(
      function (registration) {
        console.log('SW registered: ', registration.scope)
      },
      function (err) {
        console.log('SW registration failed: ', err)
      }
    )
  })
}

// 4. APK Verification Badge (shown in-app after cert check)
window.addEventListener('col-apk-verified', function (e) {
  try {
    const existing = document.getElementById('colApkBadge')
    if (existing) {existing.remove()}
    if (!e.detail || !e.detail.verified) {return}
    const badge = document.createElement('div')
    badge.id = 'colApkBadge'
    badge.textContent = 'Verified APK'
    badge.style.cssText =
      'position:fixed;bottom:64px;left:50%;transform:translateX(-50%);background:var(--em,#34D399);color:#070A14;font-family:var(--sans,sans-serif);font-size:0.75rem;font-weight:600;padding:4px 12px;border-radius:20px;z-index:998;pointer-events:none;opacity:0;transition:opacity 0.3s;'
    document.body.appendChild(badge)
    requestAnimationFrame(function () {
      badge.style.opacity = '1'
    })
    setTimeout(function () {
      badge.style.opacity = '0'
      setTimeout(function () {
        badge.remove()
      }, 400)
    }, 3000)
  } catch (e) {}
})  // 5. Mobile App Download Popup — fixed popup var + uses new bottom bar
  // Popup is suppressed inside the Android WebView (in-app users already have the app)
  // and on non-Android devices (was a dead no-op branch before).
  try {
    const isAndroid = /Android/i.test(navigator.userAgent)
    const isWebView = /wv/i.test(navigator.userAgent) || /Build\//i.test(navigator.userAgent)
    const hasPrompted = sessionStorage.getItem('col_app_prompted')

    if (isAndroid && !isWebView && !hasPrompted) {
    sessionStorage.setItem('col_app_prompted', 'true')

    const popup = document.createElement('div')
    popup.id = 'colAppPopup'
    const hasBotNav = document.querySelector('.col-bottom-bar') || document.querySelector('.mobile-bottom-nav')
    popup.style.position = 'fixed'
    popup.style.bottom = hasBotNav ? '75px' : '20px'
    popup.style.left = '20px'
    popup.style.right = '20px'
    popup.style.backgroundColor = 'var(--panel, #111827)'
    popup.style.color = 'var(--ink, #E8E3D8)'
    popup.style.padding = '15px 20px'
    popup.style.borderRadius = '12px'
    popup.style.boxShadow = '0 10px 25px rgba(0,0,0,0.5)'
    popup.style.zIndex = '9999'
    popup.style.display = 'flex'
    popup.style.flexDirection = 'column'
    popup.style.gap = '10px'
    popup.style.border = '1px solid var(--line, rgba(255,255,255,0.08))'
    popup.style.fontFamily = 'var(--sans, sans-serif)'

    popup.innerHTML =
      '<div style="display:flex; justify-content:space-between; align-items:center;">' +
      '<div style="font-weight:bold; font-size:1.1rem; color:var(--signal, #F2B84B);">Get the App</div>' +
      '<button id="closeAppPopup" aria-label="Close" style="background:none; border:none; color:var(--dim, #8891AA); font-size:1.4rem; cursor:pointer; padding:0; line-height:1; min-width:44px; min-height:44px;">&times;</button>' +
      '</div>' +
      '<div style="font-size:0.9rem; color:var(--dim, #8891AA); line-height:1.4;">Experience Class Of Learners natively on your mobile device for better performance.</div>' +
      '<a href="/COL.apk" download style="display:block; text-align:center; background:var(--signal, #F2B84B); color:#070A14; text-decoration:none; padding:12px; border-radius:8px; font-weight:bold; font-size:0.95rem; margin-top:5px; transition: opacity 0.2s;">Download Android APK</a>'

    document.body.appendChild(popup)

    document.getElementById('closeAppPopup').addEventListener('click', function () {
      popup.remove()
    })
  }
} catch (e) {}

// 6. Mobile Bottom Menu Bar (5-item thumb navigation, smooth scroll, haptics, safe-area aware)
function initBottomBar() {
  const isGame = /Driving|Academy|TrafficSetup/i.test(location.pathname)
  const isKoraQr = /^\/(qr|qr-editor|qr-compare|q|qube|qube-studio|qube-library)(\.html)?$/i.test(location.pathname)
  if (isGame || isKoraQr) {return}

  function createOrUpdateBar() {
    // 1100px matches the CSS breakpoint that hides the desktop .nav-links and
    // shows the thumb bar. Using 900px left a 901–1100px dead zone where the
    // desktop nav was hidden AND the bottom bar was removed.
    if (window.innerWidth > 1024) {
      const existing = document.querySelector('.col-bottom-bar')
      if (existing) {existing.remove()}
      document.body.classList.remove('nav-lock')
      if (typeof window.closeMobileDrawer === 'function') {window.closeMobileDrawer()}
      const mmb = document.getElementById('mmb')
      if (mmb) {mmb.classList.remove('active')}
      return
    }
    if (document.querySelector('.col-bottom-bar')) {return}

    const bar = document.createElement('nav')
    bar.className = 'col-bottom-bar'
    bar.setAttribute('aria-label', 'Primary Mobile Navigation')

    let curPath = (location.pathname.split('/').pop() || 'home').replace('.html', '').toLowerCase()
    if (curPath === '' || curPath === 'index') {curPath = 'home'}
    const curHash = location.hash || ''

    function isAct(target) {
      if (target === 'home') {
        return (curPath === 'home' && (!curHash || curHash === '#' || curHash === '#hero')) ? ' act' : ''
      }
      if (target === 'projects') {
        return (curHash === '#projects' || curPath === 'projects') ? ' act' : ''
      }
      return curPath === target ? ' act' : ''
    }

    bar.innerHTML =
      '<a href="/" class="bbar-item' + isAct('home') + '" data-tab="home" aria-label="Home">' +
      '<svg viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>' +
      '<span>Home</span>' +
      '</a>' +
      '<a href="/#projects" class="bbar-item' + isAct('projects') + '" data-tab="projects" aria-label="Projects">' +
      '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>' +
      '<span>Projects</span>' +
      '</a>' +
      '<button type="button" class="bbar-item bbar-menu bbar-menu-center" data-tab="menu" aria-label="Open Menu">' +
      '<svg viewBox="0 0 24 24"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>' +
      '<span>Menu</span>' +
      '</button>' +
      '<a href="/school" class="bbar-item' + isAct('school') + '" data-tab="school" aria-label="School">' +
      '<svg viewBox="0 0 24 24"><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></svg>' +
      '<span>School</span>' +
      '</a>' +
      '<a href="/about" class="bbar-item' + isAct('about') + '" data-tab="about" aria-label="About">' +
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>' +
      '<span>About</span>' +
      '</a>'

    document.body.appendChild(bar)

    // Event handlers with haptic feedback
    bar.querySelectorAll('.bbar-item').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        if (navigator.vibrate) {navigator.vibrate(10)}
        const tab = btn.getAttribute('data-tab')

        if (tab === 'projects' && (curPath === 'home' || curPath === '')) {
          const pTarget = document.getElementById('projects')
          if (pTarget) {
            e.preventDefault()
            pTarget.scrollIntoView({ behavior: 'smooth' })
            try { history.replaceState(null, '', '#projects') } catch (err) {}
            bar.querySelectorAll('.bbar-item').forEach(function (el) { el.classList.remove('act') })
            btn.classList.add('act')
          }
        } else if (tab === 'menu') {
          e.preventDefault()
          if (typeof window.openMobileDrawer === 'function') {
            const d = document.getElementById('colMobileDrawer')
            if (d && d.classList.contains('active')) {
              window.closeMobileDrawer()
            } else {
              window.openMobileDrawer()
            }
          } else {
            const mmb = document.getElementById('mmb')
            if (mmb) {mmb.click()}
          }
        }
      })
    })

  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createOrUpdateBar)
  } else {
    createOrUpdateBar()
  }
  if (window.matchMedia) {
    var mqlBar = window.matchMedia('(min-width: 1025px)')
    if (mqlBar.addEventListener) mqlBar.addEventListener('change', createOrUpdateBar)
    else if (mqlBar.addListener) mqlBar.addListener(createOrUpdateBar)
  }
  window.addEventListener('resize', window.colDebounce ? window.colDebounce(createOrUpdateBar, 150) : createOrUpdateBar, { passive: true })
}
initBottomBar()

// 7. Buy Me A Coffee Global Floating Action Badge
function initBmcBadge() {
  // Respect a previous dismissal so the badge stops getting in the way.
  try { if (localStorage.getItem('bmc-dismissed') === '1') {return} } catch (e) {}

  if (document.getElementById('bmc-floating-badge')) {return}

  function createBadge() {
    if (document.getElementById('bmc-floating-badge')) {return}
    if (!document.body) {return}

    const badge = document.createElement('aside')
    badge.id = 'bmc-floating-badge'
    badge.className = 'bmc-floating-badge'
    badge.setAttribute('aria-label', 'Support Creator')
    badge.innerHTML = '<button type="button" class="bmc-dismiss" aria-label="Dismiss support badge" title="Dismiss">&times;</button><a href="https://www.buymeacoffee.com/NeelAniGamer" target="_blank" rel="noopener noreferrer" title="Buy Me A Coffee" aria-label="Buy Me A Coffee"><img src="/assets/images/bmc-button.svg" draggable="false" onerror="if(this.src.indexOf(\'img.buymeacoffee.com\')===-1)this.src=\'https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20coffee&emoji=&slug=NeelAniGamer&button_colour=5F7FFF&font_colour=ffffff&font_family=Cookie&outline_colour=000000&coffee_colour=FFDD00\'" alt="Buy Me A Coffee" width="180" height="40" loading="lazy" /></a>'

    document.body.appendChild(badge)

    const dismiss = badge.querySelector('.bmc-dismiss')
    if (dismiss) {
      dismiss.addEventListener('click', function (e) {
        e.preventDefault()
        e.stopPropagation()
        try { localStorage.setItem('bmc-dismissed', '1') } catch (err) {}
        badge.remove()
      })
    }

    // 7. Draggable badge: let users move it out of the way.
    makeBmcDraggable(badge)
  }

  function makeBmcDraggable(badge) {
    // Restore saved position.
    try {
      const saved = JSON.parse(localStorage.getItem('bmc-pos') || 'null')
      if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') {
        badge.style.left = saved.x + 'px'
        badge.style.top = saved.y + 'px'
        badge.style.right = 'auto'
        badge.style.bottom = 'auto'
      }
    } catch (e) {}

    // The badge surface is entirely covered by the <a> (and the dismiss
    // button), so the old `closest('.bmc-dismiss, a')` guard made every
    // pointer-down bail out and dragging could never start. Instead we
    // allow a drag to begin anywhere except the dismiss button, and only
    // treat it as a drag once the pointer has travelled more than 6px.
    let pointerDown = false
    let didDrag = false
    let suppressNextClick = false
    let startX = 0, startY = 0, origX = 0, origY = 0, origW = 180, origH = 40
    let dragRaf = null, currentDx = 0, currentDy = 0

    function onDown(e) {
      if (e.target && e.target.closest && e.target.closest('.bmc-dismiss')) {return}
      if (e.type === 'mousedown' && e.button !== 0) {return}
      pointerDown = true
      didDrag = false
      suppressNextClick = false
      const pt = e.touches ? e.touches[0] : e
      startX = pt.clientX
      startY = pt.clientY
      const rect = badge.getBoundingClientRect()
      origX = rect.left
      origY = rect.top
      origW = rect.width || badge.offsetWidth || 180
      origH = rect.height || badge.offsetHeight || 40
      currentDx = 0
      currentDy = 0
      // Suppress the browser's native image drag. Without this the <img>
      // starts a native drag on the first few pixels of movement, which
      // swallows the remaining mousemove/mouseup events and the badge
      // never tracks the pointer.
      if (e.cancelable) {e.preventDefault()}
    }

    function onMove(e) {
      if (!pointerDown) {return}
      const pt = e.touches ? e.touches[0] : e
      const dx = pt.clientX - startX
      const dy = pt.clientY - startY
      if (!didDrag && Math.hypot(dx, dy) > 6) {
        didDrag = true
        badge.style.cursor = 'grabbing'
      }
      if (!didDrag) {return}
      if (e.cancelable) {e.preventDefault()}
      currentDx = dx
      currentDy = dy
      if (!dragRaf) {
        dragRaf = requestAnimationFrame(function () {
          dragRaf = null
          const x = Math.max(8, Math.min(window.innerWidth - origW - 8, origX + currentDx))
          const y = Math.max(8, Math.min(window.innerHeight - origH - 8, origY + currentDy))
          badge.style.left = x + 'px'
          badge.style.top = y + 'px'
          badge.style.right = 'auto'
          badge.style.bottom = 'auto'
        })
      }
    }

    function onUp() {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('touchmove', onMove)
      if (!pointerDown) {return}
      pointerDown = false
      if (dragRaf) {
        cancelAnimationFrame(dragRaf)
        dragRaf = null
      }
      badge.style.cursor = 'grab'
      if (didDrag) {
        // The click that follows a drag must not open the badge link.
        // Use a dedicated flag rather than reusing `didDrag`, because the
        // dismiss button's own click handler lives inside the badge and
        // would be swallowed by a capture-phase stopPropagation().
        suppressNextClick = true
        try {
          const rect = badge.getBoundingClientRect()
          localStorage.setItem('bmc-pos', JSON.stringify({ x: rect.left, y: rect.top }))
        } catch (e) {}
      }
    }

    // Swallow the click that ends a drag so the badge link does not open.
    // The dismiss button is exempt so it stays usable after a drag.
    badge.addEventListener(
      'click',
      function (e) {
        if (!suppressNextClick) {return}
        if (e.target && e.target.closest && e.target.closest('.bmc-dismiss')) {
          suppressNextClick = false
          return
        }
        e.preventDefault()
        e.stopPropagation()
        suppressNextClick = false
      },
      true
    )

    badge.addEventListener('mousedown', function (e) {
      onDown(e)
      if (!pointerDown) return
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', onUp, { once: true })
    })
    badge.addEventListener('touchstart', function (e) {
      onDown(e)
      if (!pointerDown) return
      window.addEventListener('touchmove', onMove, { passive: false })
      window.addEventListener('touchend', onUp, { once: true })
    }, { passive: true })
    badge.style.cursor = 'grab'
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createBadge)
  } else {
    createBadge()
  }
}
initBmcBadge()

// Universal Cookie & Data Management Subsystem
;(function (global) {
  if (global.ColCookie && global.ColUserData) return

  var ColCookie = {
    set: function (name, value, days, options) {
      if (!name) return false
      options = options || {}
      var d = typeof days === 'number' ? days : 365
      var expires = ''
      if (d !== 0) {
        var date = new Date()
        date.setTime(date.getTime() + (d * 24 * 60 * 60 * 1000))
        expires = '; expires=' + date.toUTCString()
      }
      var isSecure = (options.secure !== undefined ? options.secure : (location.protocol === 'https:')) ? '; Secure' : ''
      var sameSite = options.sameSite ? '; SameSite=' + options.sameSite : '; SameSite=Lax'
      var path = options.path ? '; path=' + options.path : '; path=/'

      var rawVal
      try {
        rawVal = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)
      } catch (e) {
        rawVal = String(value)
      }

      var cookieStr = encodeURIComponent(name) + '=' + encodeURIComponent(rawVal) + expires + path + sameSite + isSecure
      try {
        document.cookie = cookieStr
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('col_ck_' + name, rawVal)
          }
        } catch (_ls) {}
        return true
      } catch (e) {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('col_ck_' + name, rawVal)
            return true
          }
        } catch (_err) {}
        return false
      }
    },

    get: function (name, fallback) {
      if (fallback === undefined) fallback = null
      if (!name) return fallback
      try {
        var prefix = encodeURIComponent(name) + '='
        var cookies = (document.cookie || '').split(';')
        for (var i = 0; i < cookies.length; i++) {
          var c = cookies[i].trim()
          if (c.indexOf(prefix) === 0) {
            var raw = decodeURIComponent(c.substring(prefix.length))
            try {
              return JSON.parse(raw)
            } catch (_) {
              return raw
            }
          }
        }
      } catch (e) {}

      try {
        if (typeof localStorage !== 'undefined') {
          var lsVal = localStorage.getItem('col_ck_' + name)
          if (lsVal !== null) {
            try {
              return JSON.parse(lsVal)
            } catch (_) {
              return lsVal
            }
          }
        }
      } catch (_ls) {}

      return fallback
    },

    has: function (name) {
      return this.get(name) !== null
    },

    remove: function (name, path) {
      if (!name) return
      path = path || '/'
      try {
        document.cookie = encodeURIComponent(name) + '=; expires=Thu, 01 Jan 1970 00:00:01 GMT; path=' + path + '; SameSite=Lax'
      } catch (e) {}
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('col_ck_' + name)
        }
      } catch (_ls) {}
    },

    getAll: function () {
      var map = {}
      try {
        var cookies = (document.cookie || '').split(';')
        for (var i = 0; i < cookies.length; i++) {
          var c = cookies[i].trim()
          if (!c) continue
          var eq = c.indexOf('=')
          if (eq > 0) {
            var k = decodeURIComponent(c.substring(0, eq))
            var v = decodeURIComponent(c.substring(eq + 1))
            try {
              map[k] = JSON.parse(v)
            } catch (_) {
              map[k] = v
            }
          }
        }
      } catch (e) {}
      return map
    }
  }

  var _memUser = null

  var ColUserData = {
    getUser: function () {
      var live = (typeof global !== 'undefined' && global.colUser && !global.colUser.isLocal) ? global.colUser : _memUser
      if (live && (live.name || live.username || live.email)) return live
      var local = ColCookie.get('col_local_user')
      if (local && (local.name || local.username)) return local
      try {
        if (typeof localStorage !== 'undefined') {
          var raw = localStorage.getItem('col_active_local_user') || localStorage.getItem('traffic_local_user')
          if (raw) return JSON.parse(raw)
        }
      } catch (e) {}
      return null
    },

    setUser: function (user) {
      if (!user) return
      var safe = {
        id: user.id || null,
        name: user.name || user.full_name || user.displayName || 'Learner',
        username: user.username || null,
        email: user.email ? String(user.email).toLowerCase() : null,
        picture: user.picture || user.avatar_url || null,
        role: user.role || 'learner',
        lastActive: Date.now()
      }
      _memUser = safe
      ColCookie.remove('col_user')
      ColCookie.set('col_user_hint', safe.name, 365)
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('col_user')
        }
      } catch (e) {}
    },

    setLocalUser: function (localUser) {
      if (!localUser) return
      var safe = {
        id: localUser.id || ('local_' + Date.now()),
        name: localUser.name || localUser.username || 'Guest Learner',
        username: localUser.username || null,
        vehicle: localUser.vehicle || 'Car',
        age: localUser.age || 18,
        language: localUser.language || 'en',
        picture: localUser.picture || null,
        isLocal: true,
        lastActive: Date.now()
      }
      ColCookie.set('col_local_user', safe, 365)
    },

    clearUser: function () {
      _memUser = null
      ColCookie.remove('col_user')
      ColCookie.remove('col_user_hint')
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('col_user')
        }
      } catch (e) {}
    },

    clearLocalUser: function () {
      ColCookie.remove('col_local_user')
    },

    getPref: function (key, defaultVal) {
      if (defaultVal === undefined) defaultVal = null
      var prefs = ColCookie.get('col_prefs') || {}
      if (typeof prefs === 'object' && prefs !== null && key in prefs) {
        return prefs[key]
      }
      var single = ColCookie.get('col_pref_' + key)
      if (single !== null) return single
      try {
        if (typeof localStorage !== 'undefined') {
          var ls = localStorage.getItem('col_pref_' + key)
          if (ls !== null) return ls
        }
      } catch (e) {}
      return defaultVal
    },

    setPref: function (key, value) {
      if (!key) return
      var prefs = ColCookie.get('col_prefs') || {}
      if (typeof prefs !== 'object' || prefs === null) prefs = {}
      prefs[key] = value
      ColCookie.set('col_prefs', prefs, 365)
      ColCookie.set('col_pref_' + key, value, 365)
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('col_pref_' + key, typeof value === 'object' ? JSON.stringify(value) : String(value))
        }
      } catch (e) {}
    },

    getAllPrefs: function () {
      var prefs = ColCookie.get('col_prefs') || {}
      return typeof prefs === 'object' && prefs !== null ? prefs : {}
    },

    recordVisit: function () {
      try {
        var path = window.location.pathname || '/'
        var title = document.title || 'Class Of Learners'
        if (path.indexOf('login') !== -1 || path.indexOf('404') !== -1) return
        var info = {
          path: path,
          title: title.split('—')[0].split('|')[0].trim(),
          time: Date.now()
        }
        ColCookie.set('col_last_visit', info, 30)
      } catch (e) {}
    },

    getLastVisit: function () {
      return ColCookie.get('col_last_visit', null)
    },

    exportData: function () {
      var data = {
        exportedAt: new Date().toISOString(),
        user: this.getUser(),
        theme: ColCookie.get('theme') || 'dark',
        preferences: this.getAllPrefs(),
        lastVisit: this.getLastVisit()
      }
      return JSON.stringify(data, null, 2)
    },

    importData: function (source) {
      try {
        var data = typeof source === 'string' ? JSON.parse(source) : source
        if (!data || typeof data !== 'object') return false
        if (data.theme) {
          ColCookie.set('theme', data.theme, 365)
          if (typeof window.safeThemeSet === 'function') {
            window.safeThemeSet(data.theme)
          }
        }
        if (data.preferences && typeof data.preferences === 'object') {
          for (var k in data.preferences) {
            if (Object.prototype.hasOwnProperty.call(data.preferences, k)) {
              this.setPref(k, data.preferences[k])
            }
          }
        }
        if (data.user && typeof data.user === 'object') {
          this.setUser(data.user)
        }
        return true
      } catch (e) {
        console.warn('[ColUserData] Import failed:', e)
        return false
      }
    },

    clearAllData: function () {
      ColCookie.remove('theme')
      ColCookie.remove('col_user')
      ColCookie.remove('col_user_hint')
      ColCookie.remove('col_local_user')
      ColCookie.remove('col_prefs')
      ColCookie.remove('col_last_visit')
      ColCookie.remove('liquid_glass')
      ColCookie.remove('force_iphone')
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('col_user')
          localStorage.removeItem('col_active_local_user')
          localStorage.removeItem('traffic_local_user')
        }
      } catch (e) {}
    }
  }

  global.ColCookie = ColCookie
  global.ColUserData = ColUserData
  global.ColStorage = ColCookie
})(typeof window !== 'undefined' ? window : this)

// Automatically record lesson/page visit for seamless resume
if (window.ColUserData) {
  try { window.ColUserData.recordVisit() } catch (e) {}
}

// Global canonical theme helpers for all pages
window.safeThemeGet = function () {
  try {
    var fromCookie = window.ColCookie ? window.ColCookie.get('theme') : null
    if (fromCookie === 'light' || fromCookie === 'dark') {
      try { localStorage.setItem('theme', fromCookie) } catch (_) {}
      return fromCookie
    }
    var fromLs = localStorage.getItem('theme')
    if (fromLs && window.ColCookie) {
      window.ColCookie.set('theme', fromLs, 365)
    }
    return fromLs
  } catch (e) {
    return null
  }
}

window.safeThemeSet = function (val) {
  try {
    if (window.ColCookie) {
      window.ColCookie.set('theme', val, 365)
    }
    localStorage.setItem('theme', val)
  } catch (e) {}
}

window.COL_THEME_PRESETS = [
  { id: 'cosmic', label: 'Studio', color: '#f2b84b' },
  { id: 'fern', label: 'Midnight Fern', color: '#00594e' },
  { id: 'grove', label: 'Golden Grove', color: '#c47623' },
  { id: 'harbor', label: 'Arctic Harbor', color: '#2e4f6b' },
  { id: 'coral', label: 'Coral Horizon', color: '#781c2e' }
]

window.getColThemePreset = function () {
  try {
    return localStorage.getItem('col_theme_preset') || 'cosmic'
  } catch (_e) {
    return 'cosmic'
  }
}

window.syncColThemeSwatches = function () {
  const active = window.getColThemePreset()
  document.querySelectorAll('[data-col-swatch]').forEach(function (btn) {
    const isAct = btn.getAttribute('data-col-swatch') === active
    btn.classList.toggle('is-active', isAct)
    btn.setAttribute('aria-pressed', isAct ? 'true' : 'false')
  })
}

window.setColThemePreset = function (id) {
  const valid = window.COL_THEME_PRESETS.some(function (p) { return p.id === id })
  const next = valid ? id : 'cosmic'
  if (next === 'cosmic') {
    document.documentElement.removeAttribute('data-col-theme')
  } else {
    document.documentElement.setAttribute('data-col-theme', next)
  }
  try { localStorage.setItem('col_theme_preset', next) } catch (_e) {}
  window.syncColThemeSwatches()
  if (typeof window.hzSync === 'function') { window.hzSync() }
  if (typeof window.dispatchEvent === 'function') {
    try { window.dispatchEvent(new CustomEvent('col-theme-preset-change', { detail: { preset: next } })) } catch (_e) {}
  }
}

window.injectColThemeSwatches = function () {
  const targets = document.querySelectorAll('.sf-actions')
  targets.forEach(function (container) {
    if (container.querySelector('.col-theme-swatches')) return
    const bar = document.createElement('div')
    bar.className = 'col-theme-swatches'
    bar.setAttribute('role', 'group')
    bar.setAttribute('aria-label', 'Color Palette')
    bar.innerHTML =
      '<span class="col-theme-swatch-lbl">Palette</span>' +
      window.COL_THEME_PRESETS.map(function (p) {
        return (
          '<button type="button" class="col-swatch-btn" data-col-swatch="' + p.id + '" ' +
          'title="' + p.label + '" aria-label="Switch palette to ' + p.label + '" ' +
          'style="background:' + p.color + ';"></button>'
        )
      }).join('')
    bar.addEventListener('click', function (ev) {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-col-swatch]') : null
      if (!btn) return
      window.setColThemePreset(btn.getAttribute('data-col-swatch'))
    })
    container.prepend(bar)
  })
  window.syncColThemeSwatches()
}

window.hzSync = function () {
  const isLight = document.body ? document.body.classList.contains('lm') : document.documentElement.classList.contains('lm')
  const toggles = document.querySelectorAll('.hz-toggle')
  toggles.forEach(function (el) {
    if (isLight) {el.classList.remove('night')}
    else {el.classList.add('night')}
  })
  const desc = document.getElementById('cmdThemeDesc')
  if (desc) {desc.textContent = isLight ? 'Light Editorial' : 'Dark Studio'}
  const tl = document.getElementById('tLabel')
  if (tl) {tl.textContent = isLight ? 'Light Mode' : 'Dark Mode'}
  const tsck = document.getElementById('tsck')
  if (tsck) {tsck.checked = isLight}
  const meta = document.getElementById('themeMeta') || document.querySelector('meta[name="theme-color"]')
  if (meta) {
    const computedVoid = getComputedStyle(document.documentElement).getPropertyValue('--void').trim()
    meta.setAttribute('content', computedVoid || (isLight ? '#f6f3ec' : '#070a14'))
  }
}

window.hzToggle = function () {
  if (navigator.vibrate) {
    try { navigator.vibrate(8) } catch (_e) {}
  }
  const willBeLight = !document.documentElement.classList.contains('lm')
  if (willBeLight) {
    document.documentElement.classList.add('lm')
    if (document.body) {document.body.classList.add('lm')}
    window.safeThemeSet('light')
  } else {
    document.documentElement.classList.remove('lm')
    if (document.body) {document.body.classList.remove('lm')}
    window.safeThemeSet('dark')
  }
  window.hzSync()
}

// Canonical alias for legacy pages calling window.toggleTheme
window.toggleTheme = function (el) {
  if (el && typeof el.checked === 'boolean') {
    const wantLight = el.checked
    if (wantLight) {
      document.documentElement.classList.add('lm')
      if (document.body) {document.body.classList.add('lm')}
      window.safeThemeSet('light')
    } else {
      document.documentElement.classList.remove('lm')
      if (document.body) {document.body.classList.remove('lm')}
      window.safeThemeSet('dark')
    }
    window.hzSync()
  } else {
    window.hzToggle()
  }
}

// Immediately restore theme & preset on script load
;(function () {
  const savedPreset = window.getColThemePreset()
  if (savedPreset && savedPreset !== 'cosmic') {
    document.documentElement.setAttribute('data-col-theme', savedPreset)
  }
  const saved = window.safeThemeGet()
  if (saved === 'light') {
    document.documentElement.classList.add('lm')
    if (document.body) {document.body.classList.add('lm')}
    else {document.addEventListener('DOMContentLoaded', function () { document.body.classList.add('lm') })}
  } else if (saved === 'dark') {
    document.documentElement.classList.remove('lm')
    if (document.body) {document.body.classList.remove('lm')}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      window.hzSync()
      window.injectColThemeSwatches()
    })
  } else {
    window.hzSync()
    window.injectColThemeSwatches()
  }
})()

// Smooth Scroll Performance: Passive window scroll flag without DOM tree invalidation
;(function () {
  let scrollTimeout = null
  window.addEventListener(
    'scroll',
    function () {
      window.__isWindowScrolling = true
      clearTimeout(scrollTimeout)
      scrollTimeout = setTimeout(function () {
        window.__isWindowScrolling = false
      }, 80)
    },
    { passive: true }
  )
})()

// Universal CoL Skeleton Screen Lifecycle & Global Controls
;(function () {
  var isDebugSkeleton = false
  var manualSkeletonShown = false
  try {
    isDebugSkeleton = /[?&]skeleton(=|&|$)/i.test(window.location.search)
  } catch (e) {}

  window.showSkeleton = function () {
    var l = document.getElementById('loader') || document.querySelector('.col-skeleton-screen')
    if (l) {
      manualSkeletonShown = true
      var prevTransition = l.style.transition
      l.style.transition = 'none'
      l.style.display = 'flex'
      l.scrollTop = 0
      l.classList.remove('gone')
      l.removeAttribute('aria-hidden')
      l.setAttribute('aria-busy', 'true')
      l.style.opacity = '1'
      l.style.visibility = 'visible'
      l.style.transform = 'none'
      l.style.pointerEvents = 'all'
      requestAnimationFrame(function () { l.style.transition = prevTransition || '' })
    }
  }

  window.hideSkeleton = function () {
    var l = document.getElementById('loader') || document.querySelector('.col-skeleton-screen')
    manualSkeletonShown = false
    if (l) {
      l.style.opacity = ''
      l.style.visibility = ''
      l.style.transform = ''
      l.classList.add('gone')
      l.setAttribute('aria-busy', 'false')
      l.setAttribute('aria-hidden', 'true')
      l.style.pointerEvents = 'none'
      setTimeout(function () {
        if (l.classList.contains('gone')) l.style.display = 'none'
      }, 360)
    }
  }

  window.toggleSkeleton = function () {
    var l = document.getElementById('loader') || document.querySelector('.col-skeleton-screen')
    if (l && l.classList.contains('gone')) {
      window.showSkeleton()
    } else {
      window.hideSkeleton()
    }
  }

  function handleAutoDismiss() {
    if (manualSkeletonShown) return
    if (isDebugSkeleton && !navigator.webdriver) {
      console.info('[CoL] Skeleton screen debug active (?skeleton). Call window.hideSkeleton() to dismiss.')
      return
    }
    var l = document.getElementById('loader') || document.querySelector('.col-skeleton-screen')
    if (l && !l.classList.contains('gone')) {
      l.setAttribute('aria-busy', 'false')
      l.setAttribute('aria-hidden', 'true')
      l.style.pointerEvents = 'none'
      if (navigator.webdriver) {
        l.style.display = 'none'
        l.classList.add('gone')
      } else {
        l.classList.add('gone')
        setTimeout(function () {
          if (l.classList.contains('gone')) l.style.display = 'none'
        }, 360)
      }
    }
    if (document.body) document.body.classList.add('hero-ready')
  }

  if (navigator.webdriver) {
    handleAutoDismiss()
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      requestAnimationFrame(handleAutoDismiss)
    })
  } else {
    requestAnimationFrame(handleAutoDismiss)
  }
  window.addEventListener('load', handleAutoDismiss, { once: true })
  setTimeout(function () { handleAutoDismiss() }, 3200)
})()

// ==========================================================================
// CoL Universal Cookie & Privacy Banner Subsystem
// ==========================================================================
;(function () {
  var CONSENT_KEY = 'col_cookie_consent'

  function closeBanner() {
    var banner = document.getElementById('colCookieBanner')
    if (banner) {
      banner.classList.remove('open')
      setTimeout(function () {
        if (!banner.classList.contains('open')) {
          banner.style.display = 'none'
        }
      }, 380)
    }
  }

  function injectBanner() {
    if (document.getElementById('colCookieBanner')) return
    var el = document.createElement('div')
    el.id = 'colCookieBanner'
    el.className = 'col-cookie-banner'
    el.setAttribute('role', 'region')
    el.setAttribute('aria-label', 'Cookie and Privacy Preferences')
    el.innerHTML = [
      '<div class="col-cookie-content">',
      '  <div class="col-cookie-header">',
      '    <div class="col-cookie-badge">',
      '      <span class="col-cookie-dot"></span>',
      '      <span>Privacy &amp; Data Preferences</span>',
      '    </div>',
      '    <button type="button" class="col-cookie-close" data-col-cookie="dismiss" aria-label="Dismiss cookie notice">&times;</button>',
      '  </div>',
      '  <div class="col-cookie-body">',
      '    <p class="col-cookie-text">',
      '      Class Of Learners uses essential local cookies and session storage to preserve your typing curriculum, simulation state, and secure account authentication. Optional performance telemetry helps us optimize real-time physics engines.',
      '    </p>',
      '  </div>',
      '  <div class="col-cookie-actions">',
      '    <button type="button" class="col-cookie-btn col-cookie-accept" data-col-cookie="all">Accept All</button>',
      '    <button type="button" class="col-cookie-btn col-cookie-essential" data-col-cookie="essential">Essential Only</button>',
      '    <a href="/privacy.html#cookies" class="col-cookie-link">Learn More</a>',
      '  </div>',
      '</div>'
    ].join('\n')
    el.addEventListener('click', function (ev) {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-col-cookie]') : null
      if (!btn) return
      const act = btn.getAttribute('data-col-cookie')
      if (act === 'dismiss') colDismissCookieBanner()
      else if (act === 'all') colAcceptAllCookies()
      else if (act === 'essential') colAcceptEssentialCookies()
    })
    document.body.appendChild(el)
  }

  window.showCookieBanner = function () {
    var banner = document.getElementById('colCookieBanner')
    if (!banner) {
      injectBanner()
      banner = document.getElementById('colCookieBanner')
    }
    if (banner) {
      banner.style.display = 'block'
      requestAnimationFrame(function () { banner.classList.add('open') })
    }
  }

  window.colAcceptAllCookies = function () {
    try {
      localStorage.setItem(CONSENT_KEY, 'all')
      localStorage.setItem(CONSENT_KEY + '_time', new Date().toISOString())
      if (window.ColCookie) {
        window.ColCookie.set(CONSENT_KEY, 'all', 365)
      }
    } catch (_e) {}
    closeBanner()
    if (typeof window.toast === 'function') {
      window.toast('All cookie preferences accepted and saved.', '#10b981')
    }
  }

  window.colAcceptEssentialCookies = function () {
    try {
      localStorage.setItem(CONSENT_KEY, 'essential')
      localStorage.setItem(CONSENT_KEY + '_time', new Date().toISOString())
      if (window.ColCookie) {
        window.ColCookie.set(CONSENT_KEY, 'essential', 365)
      }
    } catch (_e) {}
    closeBanner()
    if (typeof window.toast === 'function') {
      window.toast('Essential cookie preferences active.', '#f59e0b')
    }
  }

  window.colDismissCookieBanner = function () {
    window.colAcceptEssentialCookies()
  }

  function initCookieBanner() {
    try {
      var saved = localStorage.getItem(CONSENT_KEY)
      if (saved) return
    } catch (_e) {}

    setTimeout(function () {
      if (document.body) {
        window.showCookieBanner()
      }
    }, 700)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCookieBanner)
  } else {
    initCookieBanner()
  }
})()

// ==========================================================================
// Universal CoL Command Palette Launcher Trigger (Ctrl+K / Cmd+K)
// ==========================================================================
if (typeof window.openColCmdPalette !== 'function') {
  window.openColCmdPalette = function () {
    var p = document.getElementById('colCmdPalette')
    if (p) {
      p.style.display = 'flex'
      p.removeAttribute('aria-hidden')
      requestAnimationFrame(function () {
        p.classList.add('is-open')
        var inp = p.querySelector('.col-cmd-input') || p.querySelector('input')
        if (inp) {
          inp.value = ''
          inp.focus()
        }
      })
    } else {
      window.location.href = '/?search=true'
    }
  }
}

document.addEventListener('keydown', function (e) {
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
    // If not typing inside an editable field or textarea
    var tag = (e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '')
    if (tag !== 'input' && tag !== 'textarea' && !e.target.isContentEditable) {
      e.preventDefault()
      if (typeof window.openColCmdPalette === 'function') {
        window.openColCmdPalette()
      }
    }
  }
})

// ==========================================================================
// Progressive Exact-Mirror Scroll Skeleton & Media Hydration Engine
// ==========================================================================
;(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') {return}
  try {
    if (/[?&]noskel(=|&|$)/i.test(window.location.search)) {return}
  } catch (e) {}

  var TRANSPARENT_PX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
  var TEST_SCROLL_SKEL = false
  try {
    TEST_SCROLL_SKEL = /[?&]testscrollskel(=|&|$)/i.test(window.location.search)
  } catch (e) {}
  var INSTANT_WEBDRIVER = Boolean(navigator.webdriver && !TEST_SCROLL_SKEL)
  var REDUCED_MOTION = false
  try {
    REDUCED_MOTION = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  } catch (e) {}

  var pillSelector = [
    '.badge', '.bflag', '.tag', '.pill', '.chip', '.btn', '.btn-p', '.btn-g', '.btn-hero',
    '.nav-btn', '.suite-tab', '.ofc-pill', '.plink', '.arch-badge', '.m-item', '.pn', '.sey',
    '.status-pill', '.status-badge', '.btn-action', '.btn-share', '.btn-locked', '.h-filter',
    '.h-filter-status', '.history-tool-btn', '.ft-pill span'
  ].join(', ')

  var accentPillSelector = '.btn-p, .bflag, .bflag-prime, .pri, .is-active, .act, .btn-hero, .nav-dl-btn'

  var hostObserver = null
  var isFastScrolling = false
  var lastScrollY = 0
  var lastScrollTs = 0
  var settleTimer = null
  var pendingRevealQueue = new Set()

  function wireMediaPreview(img) {
    if (!img || img.dataset.colMediaWired) {return}
    img.dataset.colMediaWired = '1'
    var box = img.closest('.pv')
    if (!box) {return}

    function markLoaded() {
      box.classList.remove('col-media-loading')
      box.classList.add('col-media-loaded')
    }

    if (
      img.complete &&
      img.naturalWidth > 0 &&
      img.getAttribute('src') !== TRANSPARENT_PX &&
      !img.getAttribute('data-col-src') &&
      !img.getAttribute('data-src')
    ) {
      markLoaded()
      return
    }

    box.classList.add('col-media-loading')
    img.addEventListener('load', function () {
      if (img.getAttribute('src') === TRANSPARENT_PX || img.getAttribute('data-col-src') || img.getAttribute('data-src')) {return}
      markLoaded()
    })
    img.addEventListener('error', markLoaded, { once: true })
  }

  function isSkippedContext(el) {
    if (!el || !el.tagName) {return true}
    if (
      el.closest(
        '#loader, .col-skeleton-screen, header, nav, .top-nav, .topbar, .mo, .modal-overlay, .col-auth-mo, .col-cmd-modal, .col-cookie-banner, .col-bottom-bar, #colMobileDrawer, #lockScreen, [data-col-no-skeleton], .career-grid, .career-card, .career-skeleton, .studio-layout, .studio-grid, #viewStudio, #stepContent, .studio-shell'
      )
    ) {
      return true
    }
    if (el.hasAttribute('hidden') || el.hasAttribute('inert') || el.getAttribute('aria-hidden') === 'true') {
      return true
    }
    return false
  }

  function readAttrBox(el) {
    var wa = el.getAttribute('width')
    var ha = el.getAttribute('height')
    var w = wa && /^\d+(?:\.\d+)?$/.test(wa) ? Math.round(parseFloat(wa)) : 0
    var h = ha && /^\d+(?:\.\d+)?$/.test(ha) ? Math.round(parseFloat(ha)) : 0
    return (w > 0 && h > 0) ? { w: w, h: h } : null
  }

  function getElementMetricsSnapshot(root) {
    var svgRects = []
    var svgs = root.getElementsByTagName('svg')
    for (var i = 0; i < svgs.length; i++) {
      var sv = svgs[i]
      if (sv.closest && sv.closest('.pv')) {continue}
      var inStage = Boolean(sv.closest && sv.closest('.vg, .pf-stage'))
      var attrBox = !inStage ? readAttrBox(sv) : null
      var r = attrBox || sv.getBoundingClientRect()
      svgRects.push({ w: Math.round(r.w || r.width || 0), h: Math.round(r.h || r.height || 0), inStage: inStage })
    }
    var imgRects = []
    var medias = root.querySelectorAll('img, video, canvas, iframe')
    for (var j = 0; j < medias.length; j++) {
      var m = medias[j]
      if (m.closest && m.closest('.pv')) {continue}
      var mBox = readAttrBox(m)
      var rm = mBox || m.getBoundingClientRect()
      imgRects.push({ w: Math.round(rm.w || rm.width || 0), h: Math.round(rm.h || rm.height || 0) })
    }
    return { svgRects: svgRects, imgRects: imgRects }
  }

  function cloneSkippingPv(node) {
    var out = node.cloneNode(false)
    if (node.nodeType !== 1) {return out}
    if (node.classList && node.classList.contains('pv')) {return out}
    var kids = node.childNodes
    for (var i = 0; i < kids.length; i++) {
      out.appendChild(cloneSkippingPv(kids[i]))
    }
    return out
  }

  function transformCloneToSkeleton(clone, snapshot) {
    clone.removeAttribute('id')
    clone.removeAttribute('data-delay')
    clone.removeAttribute('data-cat')
    clone.querySelectorAll('[data-cat]').forEach(function (n) { n.removeAttribute('data-cat') })
    clone.setAttribute('aria-hidden', 'true')
    clone.setAttribute('inert', '')
    clone.className = (clone.className ? clone.className + ' ' : '') + 'col-sk-overlay'
    clone.classList.remove(
      'col-sk-host', 'col-sk-pending', 'col-sk-ready',
      'col-scroll-skel-host', 'col-scroll-skel-pending', 'col-scroll-skel-ready',
      'rv', 'vis', 'in-view', 'rev'
    )

    clone.querySelectorAll('script, style, noscript, template').forEach(function (n) {
      if (n.parentNode) {n.parentNode.removeChild(n)}
    })
    clone.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id') })
    clone.querySelectorAll('[style*="will-change"]').forEach(function (n) { n.style.willChange = 'auto' })
    clone.querySelectorAll('[for]').forEach(function (n) { n.removeAttribute('for') })
    clone.querySelectorAll('[name]').forEach(function (n) { n.removeAttribute('name') })

    clone.querySelectorAll('a, button, input, select, textarea, summary').forEach(function (el) {
      el.setAttribute('tabindex', '-1')
      if (el.tagName === 'A') {el.removeAttribute('href')}
      if (/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {el.setAttribute('disabled', 'true')}
      el.removeAttribute('onclick')
      el.removeAttribute('onchange')
      el.removeAttribute('oninput')
    })

    // Replace SVG icons/illustrations outside .pv BEFORE clearing .pv
    var cloneSvgs = Array.from(clone.querySelectorAll('svg')).filter(function (s) { return !s.closest('.pv') })
    cloneSvgs.forEach(function (svg, idx) {
      var meta = snapshot.svgRects[idx] || { w: 20, h: 20, inStage: false }
      var w = meta.w || parseInt(svg.getAttribute('width'), 10) || 20
      var h = meta.h || parseInt(svg.getAttribute('height'), 10) || 20
      var rep
      if (w > 46 || h > 46 || meta.inStage) {
        rep = document.createElement('div')
        rep.className = 'col-sk-media-bone'
        rep.style.width = w ? w + 'px' : '100%'
        rep.style.height = h ? h + 'px' : '140px'
        rep.style.borderRadius = '12px'
        rep.style.margin = 'auto'
      } else {
        rep = document.createElement('span')
        rep.className = 'col-sk-icon-bone'
        rep.style.width = Math.max(10, Math.min(w || 18, 40)) + 'px'
        rep.style.height = Math.max(10, Math.min(h || 18, 40)) + 'px'
      }
      if (svg.parentNode) {svg.parentNode.replaceChild(rep, svg)}
    })

    // Replace standalone media outside .pv cleanly without copying img network requests
    var cloneMedia = Array.from(clone.querySelectorAll('img, video, canvas, iframe')).filter(function (m) { return !m.closest('.pv') })
    cloneMedia.forEach(function (m, idx) {
      var meta = snapshot.imgRects[idx] || { w: 120, h: 80 }
      var rep = document.createElement('div')
      rep.className = 'col-sk-media-bone'
      if (meta.w > 0) {rep.style.width = meta.w + 'px'}
      if (meta.h > 0) {rep.style.height = meta.h + 'px'}
      rep.style.maxWidth = '100%'
      rep.style.borderRadius = (m.tagName === 'IMG' && meta.w > 0 && meta.w <= 64 && meta.h <= 64 && Math.abs(meta.w - meta.h) <= 4) ? '50%' : '12px'
      if (m.parentNode) {m.parentNode.replaceChild(rep, m)}
    })

    // Collapse preview stage boxes (.pv) cleanly while keeping exact box dimensions
    clone.querySelectorAll('.pv').forEach(function (pv) {
      pv.classList.add('col-sk-media-bone')
      pv.innerHTML = ''
    })

    clone.querySelectorAll(pillSelector).forEach(function (pill) {
      pill.classList.add('col-sk-pill-bone')
      if (pill.matches(accentPillSelector)) {pill.classList.add('col-sk-pill-accent')}
    })

    clone.querySelectorAll('.arch-metric-bar, .progress-track, .progress').forEach(function (bar) {
      bar.classList.add('col-sk-line-box')
      bar.innerHTML = ''
    })

    clone.querySelectorAll('h1, h2, h3, h4, h5, h6, .st, .pname, .vp-title, .arch-title').forEach(function (hd) {
      hd.classList.add('col-sk-heading-bone')
    })

    var walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT, null)
    var textNodes = []
    var cur = walker.nextNode()
    while (cur) {
      if (cur.nodeValue && /\S/.test(cur.nodeValue)) {
        var pe = cur.parentElement
        if (
          pe &&
          !pe.closest('.col-sk-pill-bone, .col-sk-media-bone, .col-sk-icon-bone, .col-sk-line-box') &&
          !/^(SCRIPT|STYLE|NOSCRIPT|SVG|TEXTAREA)$/.test(pe.tagName)
        ) {
          textNodes.push(cur)
        }
      }
      cur = walker.nextNode()
    }
    textNodes.forEach(function (tn) {
      var span = document.createElement('span')
      span.className = 'col-sk-text-bars'
      span.textContent = tn.nodeValue
      if (tn.parentNode) {tn.parentNode.replaceChild(span, tn)}
    })
  }

  function deferHostImages(host) {
    host.querySelectorAll('img').forEach(function (img) {
      wireMediaPreview(img)
      if (img.dataset.colImgDeferred) {return}
      var src = img.getAttribute('src')
      if (!src || src === TRANSPARENT_PX || src.indexOf('data:') === 0) {return}
      if (img.complete && img.naturalWidth > 0) {return}
      var hasSizedBox = (img.getAttribute('width') && img.getAttribute('height')) || img.closest('.pv, .hero-img, .bento-media, .img-wrap, .card-img')
      if (!hasSizedBox) {
        img.setAttribute('loading', 'lazy')
        return
      }
      img.dataset.colImgDeferred = '1'
      img.setAttribute('data-col-src', src)
      img.setAttribute('src', TRANSPARENT_PX)
      var srcset = img.getAttribute('srcset')
      if (srcset) {
        img.setAttribute('data-col-srcset', srcset)
        img.removeAttribute('srcset')
      }
    })
  }

  function restoreDeferredImages(root) {
    var imgs = []
    root.querySelectorAll('img[data-src], img[data-col-src]').forEach(function (img) {
      var s = img.getAttribute('data-col-src') || img.getAttribute('data-src')
      var ss = img.getAttribute('data-col-srcset')
      img.decoding = 'async'
      if (s) {
        img.setAttribute('src', s)
        img.removeAttribute('data-col-src')
        img.removeAttribute('data-src')
      }
      if (ss) {
        img.setAttribute('srcset', ss)
        img.removeAttribute('data-col-srcset')
      }
      wireMediaPreview(img)
      imgs.push(img)
    })
    return imgs
  }

  function waitForHostImages(imgs) {
    var waits = []
    imgs.forEach(function (img) {
      if (img.complete && img.naturalWidth > 0) {return}
      waits.push(new Promise(function (resolve) {
        var settled = false
        var finish = function () {
          if (settled) {return}
          settled = true
          resolve()
        }
        img.addEventListener('load', finish, { once: true })
        img.addEventListener('error', finish, { once: true })
        if (typeof img.decode === 'function') {
          img.decode().then(finish, function () {})
        }
        setTimeout(function () { finish() }, 650)
      }))
    })
    return waits.length ? Promise.all(waits) : Promise.resolve()
  }

  function hydrateHost(host, immediate) {
    if (!host || host.dataset.colSkDone === '1' || host.dataset.colSkHydrating === '1') {return}
    host.dataset.colSkHydrating = '1'
    if (hostObserver) {hostObserver.unobserve(host)}

    var imgs = restoreDeferredImages(host)
    var minBeatMs = (immediate || INSTANT_WEBDRIVER || REDUCED_MOTION) ? 0 : 260
    var startTs = performance.now()

    waitForHostImages(imgs).then(function () {
      var elapsed = performance.now() - startTs
      var remaining = Math.max(0, minBeatMs - elapsed)
      var commitReveal = function () {
        host.dataset.colSkDone = '1'
        delete host.dataset.colSkHydrating
        host.classList.remove('col-sk-pending')
        host.classList.add('col-sk-ready')
        if (host.classList.contains('pc')) {host.classList.add('in-view', 'rev')}
        if (host.classList.contains('rv')) {host.classList.add('vis')}
        var ov = host.querySelector(':scope > .col-sk-overlay')
        if (ov) {
          ov.classList.add('col-sk-fading')
          setTimeout(function () {
            if (ov.parentNode) {ov.parentNode.removeChild(ov)}
          }, immediate ? 40 : 300)
        }
      }
      if (remaining > 0) {
        setTimeout(function () { requestAnimationFrame(commitReveal) }, remaining)
      } else {
        requestAnimationFrame(commitReveal)
      }
    })
  }

  function attachPreparedItem(item) {
    var h = item.host
    if (!h || h.dataset.colSkAttached === '1') {return}
    h.dataset.colSkAttached = '1'
    deferHostImages(h)
    var clone = cloneSkippingPv(h)
    transformCloneToSkeleton(clone, item.snapshot)
    h.classList.add('col-sk-host', 'col-sk-pending')
    h.appendChild(clone)
    if (hostObserver) {hostObserver.observe(h)}
  }

  function attachHostsSliced(pendingHosts) {
    if (!pendingHosts || !pendingHosts.length) {return}
    // One single clean READ pass across all targets (zero read/write interleaving!)
    var prepared = []
    for (var i = 0; i < pendingHosts.length; i++) {
      var h = pendingHosts[i]
      if (!h || h.dataset.colSkAttached === '1') {continue}
      prepared.push({ host: h, snapshot: getElementMetricsSnapshot(h) })
    }
    if (!prepared.length) {return}
    var idx = 0
    var firstBatch = Math.min(4, prepared.length)
    for (var k = 0; k < firstBatch; k++) {
      attachPreparedItem(prepared[idx++])
    }
    if (idx >= prepared.length) {return}
    function pump() {
      var t0 = performance.now()
      while (idx < prepared.length) {
        attachPreparedItem(prepared[idx++])
        if (performance.now() - t0 >= 6) {break}
      }
      if (idx < prepared.length) {
        requestAnimationFrame(pump)
      }
    }
    requestAnimationFrame(pump)
  }

  function collectScrollTargets() {
    var root = document.querySelector('main') || document.body
    if (!root) {return []}

    var selected = []
    var selectedSet = new Set()

    function addIfValid(el) {
      if (!el || selectedSet.has(el) || el.dataset.colSkDone === '1' || el.dataset.colSkAttached === '1') {return false}
      if (isSkippedContext(el)) {return false}
      selectedSet.add(el)
      selected.push(el)
      return true
    }

    var cardSelectors = [
      '.ps > .sh', '.arch-section > .arch-header', '.section > .section-header', '.section-wrap > .section-header',
      '.pgrid > .pc', '.vp-grid > .vp-card', '.arch-grid > .arch-card',
      '.feat-grid > .feat', '.bento-grid > *', '.team-grid > *', '.tools-grid > *',
      '.features-row > *', '.mk-grid > *', '.pillars-grid > *', '.faq > details',
      '.studio-marquee-section', '.suite-filter-wrap', '.stats-bar', '.stats-deck',
      '.table-wrap', '.cmp-card', '.chart-grid > *'
    ].join(', ')

    root.querySelectorAll(cardSelectors).forEach(function (el) {
      if (selected.some(function (s) { return s.contains(el) || el.contains(s) })) {return}
      addIfValid(el)
    })

    var bandSelectors = 'section, .mk-section, .agreement-section, .block, .controls-section, .features-section, .notify-section, .career-seo-guide, .section-wrap, footer.sf, footer.site-footer'
    document.querySelectorAll(bandSelectors).forEach(function (sec) {
      if (selectedSet.has(sec)) {return}
      if (sec.classList.contains('hero') || sec.id === 'heroSection' || sec.classList.contains('hero-section')) {return}
      if (selected.some(function (s) { return s.contains(sec) || sec.contains(s) })) {return}
      addIfValid(sec)
    })

    var foldY = Math.max(window.innerHeight * 0.88, 520)
    var hashTarget = (window.location.hash || '').slice(1)
    var targetEl = hashTarget ? document.getElementById(hashTarget) : null
    var measured = selected.map(function (el) {
      return { el: el, cs: getComputedStyle(el), rect: el.getBoundingClientRect() }
    })

    var pendingBelowFold = []
    measured.forEach(function (item) {
      var cs = item.cs
      var r = item.rect
      if (cs.display === 'none' || cs.display === 'contents' || cs.visibility === 'hidden') {return}
      if (r.width < 32 || r.height < 32) {return}
      var isHashMatch = targetEl && (item.el === targetEl || item.el.contains(targetEl) || targetEl.contains(item.el))
      if (r.top < foldY || isHashMatch) {
        item.el.dataset.colSkDone = '1'
        restoreDeferredImages(item.el)
        item.el.querySelectorAll('img').forEach(wireMediaPreview)
        return
      }
      pendingBelowFold.push(item.el)
    })

    return pendingBelowFold
  }

  function hydrateAboveViewportAndVisible() {
    var vh = window.innerHeight || 800
    document.querySelectorAll('.col-sk-host.col-sk-pending').forEach(function (host) {
      var r = host.getBoundingClientRect()
      if (r.bottom < -40) {
        hydrateHost(host, true)
      } else if (r.top < vh + 40 && r.bottom > -20) {
        hydrateHost(host, false)
      }
    })
  }

  function flushPendingQueue() {
    if (isFastScrolling || !pendingRevealQueue.size) {return}
    var batch = Array.from(pendingRevealQueue)
    pendingRevealQueue.clear()
    batch.forEach(function (host) { hydrateHost(host, false) })
  }

  function ensureObservers() {
    if (!hostObserver && 'IntersectionObserver' in window) {
      hostObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var host = entry.target
          if (!entry.isIntersecting) {
            pendingRevealQueue.delete(host)
            if (entry.boundingClientRect && entry.boundingClientRect.bottom < 0) {
              hydrateHost(host, true)
            }
            return
          }
          if (isFastScrolling) {
            pendingRevealQueue.add(host)
          } else {
            hydrateHost(host, false)
          }
        })
      }, { rootMargin: '36px 0px 36px 0px', threshold: 0.01 })
    }

    if (!window.__colSkScrollWired) {
      window.__colSkScrollWired = true
      lastScrollY = window.scrollY || 0
      lastScrollTs = performance.now()
      window.addEventListener('scroll', function () {
        var now = performance.now()
        var y = window.scrollY || 0
        var dy = Math.abs(y - lastScrollY)
        var rawDt = now - lastScrollTs
        var dt = Math.max(1, Math.min(34, rawDt))
        var vel = dy / dt
        lastScrollY = y
        lastScrollTs = now
        if (vel > 0.75 || dy >= 22) {isFastScrolling = true}
        clearTimeout(settleTimer)
        settleTimer = setTimeout(function () {
          isFastScrolling = false
          flushPendingQueue()
          hydrateAboveViewportAndVisible()
        }, 95)
      }, { passive: true })

      document.addEventListener('focusin', function (e) {
        var h = e.target && e.target.closest ? e.target.closest('.col-sk-host.col-sk-pending') : null
        if (h) {hydrateHost(h, true)}
      })
      document.addEventListener('beforematch', function (e) {
        var h = e.target && e.target.closest ? e.target.closest('.col-sk-host.col-sk-pending') : null
        if (h) {hydrateHost(h, true)}
      })
      window.addEventListener('hashchange', function () {
        var id = (window.location.hash || '').slice(1)
        if (!id) {return}
        var t = document.getElementById(id)
        if (t) {
          var h = t.closest('.col-sk-host.col-sk-pending') || (t.classList.contains('col-sk-pending') ? t : null)
          if (h) {hydrateHost(h, true)}
          t.querySelectorAll('.col-sk-host.col-sk-pending').forEach(function (c) { hydrateHost(c, true) })
        }
      })
    }
  }

  function hydrateAll() {
    document.querySelectorAll('.col-sk-host.col-sk-pending').forEach(function (h) {
      hydrateHost(h, true)
    })
  }

  function initProgressiveScrollSkeletons() {
    ensureObservers()

    if (!('IntersectionObserver' in window) || REDUCED_MOTION) {
      document.querySelectorAll('img[data-src], img[data-col-src]').forEach(function (img) {
        var s = (img.getAttribute('data-col-src') || img.getAttribute('data-src') || '').trim()
        if (s && /^(?:https?:|blob:|data:image\/(?:png|jpe?g|webp|gif|bmp|avif)[;,]|\/(?!\/)|\.\.?\/)/i.test(s)) {
          img.setAttribute('src', s)
        }
        img.removeAttribute('data-col-src')
        img.removeAttribute('data-src')
        wireMediaPreview(img)
      })
      return
    }

    var pendingHosts = collectScrollTargets()
    document.querySelectorAll('.pv img').forEach(wireMediaPreview)
    attachHostsSliced(pendingHosts)

    var looseDeferred = document.querySelectorAll('img[data-src]')
    if (looseDeferred.length) {
      var imgIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) {return}
          var img = entry.target
          imgIO.unobserve(img)
          if (img.closest('.col-sk-host.col-sk-pending')) {return}
          var src = img.getAttribute('data-src')
          if (src) { img.setAttribute('src', src); img.removeAttribute('data-src') }
          wireMediaPreview(img)
        })
      }, { rootMargin: '160px 0px', threshold: 0.01 })
      looseDeferred.forEach(function (img) {
        if (!img.closest('.col-sk-host.col-sk-pending')) {imgIO.observe(img)}
      })
    }
  }

  window.ColProgressiveLoader = {
    refresh: initProgressiveScrollSkeletons,
    hydrate: hydrateHost,
    hydrateAll: hydrateAll
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      requestAnimationFrame(initProgressiveScrollSkeletons)
    })
  } else {
    requestAnimationFrame(initProgressiveScrollSkeletons)
  }
})()
