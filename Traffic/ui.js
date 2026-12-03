let _tt = null
function toast(msg, col = '#ffd54a', duration = 3000) {
  const t = document.getElementById('toast'),
    ti = document.getElementById('ti')
  if (!t || !ti) {return}
  ti.textContent = msg
  t.style.borderColor = col
  t.style.boxShadow = `0 12px 36px rgba(0, 0, 0, 0.85), 0 0 24px ${col}55`
  t.classList.add('on')
  clearTimeout(_tt)
  _tt = setTimeout(() => t.classList.remove('on'), duration)
}
const mob = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)

window.save = async function () {
  try {
    const sObj = window.S || (typeof S !== 'undefined' ? S : null)
    if (sObj) {
      if (window.ProgressTracker && typeof window.ProgressTracker.writeLocalState === 'function') {
        window.ProgressTracker.writeLocalState(sObj)
      } else {
        localStorage.setItem('mth4', JSON.stringify(sObj))
        localStorage.setItem('traffic_save', JSON.stringify(sObj))
        localStorage.setItem('th-save', JSON.stringify(sObj))
      }
      if (window.ColCookie) {
        try {
          const stats = {
            xp: sObj.xp || sObj.total || 0,
            coins: sObj.coins || 0,
            stars: sObj.stars || 0,
            streak: sObj.streak || 0,
            vehicle: sObj.vehicle || 'Car',
            currentLevel: sObj.currentLevel || sObj.level || 1,
            updatedAt: Date.now()
          }
          window.ColCookie.set('traffic_stats', stats, 365)
        } catch (_ck) {}
      }
      if (window.supabaseClient && window.colUser && !window.colUser.isCached) {
        window.supabaseClient.auth.updateUser({ data: { progress: sObj } }).catch(() => {})
        if (window.ProgressTracker && typeof window.ProgressTracker.syncWithCloud === 'function') {
          window.ProgressTracker.syncWithCloud(window.supabaseClient, window.colUser.id).catch(() => {})
        }
      }
    }
  } catch (e) {}
}


window.sfx = Object.assign(window.sfx || {}, {
  _c: null,
  vol: { sfx: 1, ui: 1, env: 1 },
  _cat: { horn: 'sfx', brake: 'sfx', ring: 'ui', challan: 'ui', ok: 'ui', error: 'ui', thunder: 'env' },
  init() {

    if (this._c) {return}
    try {
      this._c = new (window.AudioContext || window.webkitAudioContext)()
    } catch (e) {}
  },
  setVol(cat, v) { if (this.vol[cat] !== undefined) {this.vol[cat] = Math.max(0, Math.min(1, v));} },
  setVolume(v) {
    const val = Math.max(0, Math.min(1, v));
    Object.keys(this.vol).forEach(k => { this.vol[k] = val; });
  },
  play(t) {
    if (!this._c) {return}
    if (this._c.state === 'suspended') { this._c.resume().catch(() => {}); }
    if (t === 'horn') {
      try {
        const catVol = this.vol.sfx !== undefined ? this.vol.sfx : 1
        const now = this._c.currentTime
        const g = this._c.createGain()
        g.gain.setValueAtTime(0.001, now)
        g.gain.linearRampToValueAtTime(0.08 * catVol, now + 0.02)
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24)

        const o1 = this._c.createOscillator()
        o1.type = 'triangle'
        o1.frequency.setValueAtTime(435, now)

        const o2 = this._c.createOscillator()
        o2.type = 'triangle'
        o2.frequency.setValueAtTime(548, now)

        const filt = this._c.createBiquadFilter()
        filt.type = 'lowpass'
        filt.frequency.setValueAtTime(1200, now)

        o1.connect(filt); o2.connect(filt); filt.connect(g); g.connect(this._c.destination)
        o1.start(now); o2.start(now)
        o1.stop(now + 0.25); o2.stop(now + 0.25)
        return
      } catch (e) {}
    }
    if (t === 'ring') {
      try {
        const catVol = this.vol.ui !== undefined ? this.vol.ui : 1
        const now = this._c.currentTime
        // Pleasant modern dual-tone phone chime (853Hz + 960Hz) warbling softly
        ;[0, 0.12].forEach(offset => {
          const g = this._c.createGain()
          g.gain.setValueAtTime(0.001, now + offset)
          g.gain.linearRampToValueAtTime(0.05 * catVol, now + offset + 0.02)
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.10)

          const o1 = this._c.createOscillator()
          o1.type = 'sine'
          o1.frequency.setValueAtTime(853, now + offset)

          const o2 = this._c.createOscillator()
          o2.type = 'sine'
          o2.frequency.setValueAtTime(960, now + offset)

          o1.connect(g); o2.connect(g); g.connect(this._c.destination)
          o1.start(now + offset); o2.start(now + offset)
          o1.stop(now + offset + 0.11); o2.stop(now + offset + 0.11)
        })
        return
      } catch (e) {}
    }
    const p = {
      brake: { f: 140, ty: 'triangle', d: 0.12, v: 0.06 },
      challan: { f: 880, ty: 'triangle', d: 0.32, v: 0.11 },
      ok: { f: 660, ty: 'sine', d: 0.22, v: 0.09 },
      error: { f: 110, ty: 'triangle', d: 0.22, v: 0.08 },
      thunder: { f: 55, ty: 'sawtooth', d: 0.6, v: 0.15 },
      door: { f: 220, ty: 'triangle', d: 0.25, v: 0.10 },
      step: { f: 80, ty: 'sine', d: 0.06, v: 0.04 }
    }
    const pp = p[t] || p.brake
    const cat = this._cat[t] || 'sfx'
    const catVol = this.vol[cat] !== undefined ? this.vol[cat] : 1
    try {
      const o = this._c.createOscillator(),
        g = this._c.createGain()
      o.connect(g)
      g.connect(this._c.destination)
      o.type = pp.ty
      o.frequency.setValueAtTime(pp.f, this._c.currentTime)
      g.gain.setValueAtTime(pp.v * catVol, this._c.currentTime)
      g.gain.exponentialRampToValueAtTime(0.001, this._c.currentTime + pp.d)
      o.start()
      o.stop(this._c.currentTime + pp.d)
    } catch (e) {}
  },
   // Ambient sound generators (procedural)
   _ambNodes: null,
   startAmbient(type) {
     this.stopAmbient()
     if (!this._c || this.vol.env <= 0) {return}
     try {
       const ctx = this._c
       this._ambNodes = {}
       const masterGain = ctx.createGain()
       masterGain.gain.value = 0.06 * this.vol.env
       masterGain.connect(ctx.destination)
       this._ambNodes.master = masterGain
       if (type === 'rain' || type === 'urban' || type === 'highway' || type === 'siren' || type === 'school') {
         const bufferSize = ctx.sampleRate * 2
         const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
         const data = buffer.getChannelData(0)
         for (let i = 0; i < bufferSize; i++) {data[i] = (Math.random() * 2 - 1) * 0.3}
         const noise = ctx.createBufferSource()
         noise.buffer = buffer; noise.loop = true
         const filter = ctx.createBiquadFilter()
         filter.type = 'lowpass'; filter.frequency.value = type === 'rain' ? 3000 : 1500
         noise.connect(filter); filter.connect(masterGain)
         noise.start()
         this._ambNodes.noise = noise; this._ambNodes.filter = filter
       }
       if (type === 'night') {
         const osc = ctx.createOscillator()
         osc.type = 'sine'; osc.frequency.value = 4200
         const gain = ctx.createGain(); gain.gain.value = 0.015
         const lfo = ctx.createOscillator(); lfo.frequency.value = 8
         const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.01
         lfo.connect(lfoGain); lfoGain.connect(gain.gain)
         osc.connect(gain); gain.connect(masterGain)
         osc.start(); lfo.start()
         this._ambNodes.osc = osc; this._ambNodes.lfo = lfo
       }
       if (type === 'festival') {
         const osc = ctx.createOscillator()
         osc.type = 'sine'; osc.frequency.value = 80
         const gain = ctx.createGain(); gain.gain.value = 0.025
         const lfo = ctx.createOscillator(); lfo.frequency.value = 2
         const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.02
         lfo.connect(lfoGain); lfoGain.connect(gain.gain)
         osc.connect(gain); gain.connect(masterGain)
         osc.start(); lfo.start()
         this._ambNodes.osc = osc; this._ambNodes.lfo = lfo
       }
     } catch (e) {}
   },
   stopAmbient() {
     if (!this._ambNodes) {return}
     try {
       Object.values(this._ambNodes).forEach(n => { if (n.stop) {n.stop();} if (n.disconnect) {n.disconnect()} })
     } catch (e) {}
     this._ambNodes = null
   }
});


const CORRECTIVE_QUIZ = {
  'NO_HONKING': { q: 'Corrective Check: What is the rule for honking in silence zones?', o: ['It is strictly prohibited and carries a fine.', 'Honking is allowed once', 'Only honk if traffic is slow', 'Honk to warn pedestrians'], a: 0 },
  'MOBILE_USE': { q: 'Corrective Check: Why is phone use prohibited while driving?', o: ['It causes distraction and significantly increases accident risk.', 'It is only banned on highways', 'It is allowed if using a speaker', 'It only affects the vehicle speed'], a: 0 },
  'SAFETY_VIOLATION': { q: 'Corrective Check: What is the primary purpose of safety gear like helmets/seatbelts?', o: ['To reduce fatalities and injuries during accidents', 'To avoid police fines', 'To make the driver look professional', 'To improve vehicle aerodynamics'], a: 0 },
  'NO_INDICATOR': { q: 'Corrective Check: When is it mandatory to use a turn indicator?', o: ['Every time you intend to change direction or merge', 'Only at red lights', 'Only on highways', 'Only when other cars are present'], a: 0 },
  'LITTER_HIT': { q: 'Corrective Check: How does road litter affect vehicle control?', o: ['It can cause skidding or damage tires', 'It has no effect on control', 'It improves grip on wet roads', 'It only affects the paint'], a: 0 },
  'CHECKPOINT_EVASION': { q: 'Corrective Check: What is the legal consequence of fleeing a police checkpoint?', o: ['It is a serious offense often leading to immediate arrest', 'A simple warning', 'A small fine payable online', 'No consequence if you have a license'], a: 0 },
  'RED_LIGHT_VIOLATION': { q: 'Corrective Check: What is the mandatory action when a signal turns red?', o: ['Stop completely before the stop line', 'Slow down and proceed cautiously', 'Stop only if cars are coming', 'Flash headlights and pass quickly'], a: 0 }
};

var ui = window.ui = Object.assign(window.ui || {}, {
  cur: null,
  _sylLv: null,
  cq: [],
  cbusy: false,
  qst: null,
  _ccb: null,
  _miInited: false,
  adminUnlock() {
    if (typeof toast === 'function') toast('Manual unlock disabled — complete lessons to earn progress.', '#ef4444')
    return false
  },
  toggleGodMode(force) {
    return window.toggleGodModeCheat(force)
  },
  async hardReset() {
    if (confirm('Reset all progress?')) {
      S = { comp: {}, badges: [], total: 0, name: null, wallet: 50000, civicScore: 0 }
      try {
        localStorage.removeItem('mth4')
      } catch (e) {}
      if (window.supabaseClient && window.colUser) {
        try {
          await window.supabaseClient.auth.updateUser({ data: { progress: null } })
        } catch (e) {}
      }
      toast(' Progress Reset!', '#ff3b30')
      if (window.location.pathname.toLowerCase().includes('driving')) {
        window.location.href = 'Academy.html'
        return
      }
      if (this.showStart) {this.showStart()}
      else {
        this.show('ss', { instant: true })
      }
    }
  },
    _hudCloseAll: function () {
      ['#hud-settings-sheet', '#hud-settings-scrim', '#task-tracker', '#player-hud-card']
        .forEach(function (s) {
          const e = document.querySelector(s)
          if (e) e.classList.remove('hud-open')
        })
    },

    _hudToggleSettings: function (force) {
      const sheet = document.getElementById('hud-settings-sheet')
      const scrim = document.getElementById('hud-settings-scrim')
      if (!sheet || !scrim) {return}
      const open = force === undefined ? !sheet.classList.contains('hud-open') : !!force
      // Opening the sheet pauses the run. A settings panel you can adjust while
      // being sideswiped is not a settings panel, and on a 390px-tall screen the
      // sheet would otherwise sit over the gas and brake controls.
      const g = window.game
      if (open) {
        this._hudCloseAll()
        sheet.classList.add('hud-open')
        scrim.classList.add('hud-open')
        if (g && typeof g.togglePause === 'function' && !g.paused) {g.togglePause()}
      } else {
        sheet.classList.remove('hud-open')
        scrim.classList.remove('hud-open')
        if (g && typeof g.togglePause === 'function' && g.paused) {g.togglePause()}
      }
    },

    _hudToggleTasks: function () {
      const t = document.getElementById('task-tracker')
      if (!t) {return}
      const open = !t.classList.contains('hud-open')
      this._hudCloseAll()
      if (open) {t.classList.add('hud-open')}
    },

    _hudToggleStats: function () {
      const c = document.getElementById('player-hud-card')
      if (!c) {return}
      const open = !c.classList.contains('hud-open')
      this._hudCloseAll()
      if (open) {c.classList.add('hud-open')}
    },

    // Scrim tap and Escape dismiss the open drawer without disturbing the pause
    // menu. Registered in capture phase so it runs before the pause handler.
    _hudInit: function () {
      const scrim = document.getElementById('hud-settings-scrim')
      if (scrim && !scrim.__bound) {
        scrim.__bound = true
        scrim.addEventListener('click', () => this._hudToggleSettings(false))
      }
      if (this.__hudKeysBound) {return}
      this.__hudKeysBound = true
      window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') {return}
        const sheet = document.getElementById('hud-settings-sheet')
        if (sheet && sheet.classList.contains('hud-open')) {
          e.stopPropagation()
          this._hudToggleSettings(false)
        } else if (document.querySelector('#task-tracker.hud-open, #player-hud-card.hud-open')) {
          e.stopPropagation()
          this._hudCloseAll()
        }
      }, true)
      this._hudCloseAll()
    },

  init() {









    // Bind the HUD drawers once. Everything else in init() is unrelated to
    // layout; this only wires the settings sheet and the two tap-to-open
    // drawers. See _hudCloseAll above and hud-clean.css.
    if (this._hudInit) {this._hudInit()}

    if (typeof S === 'undefined') {
      let s = window.ProgressTracker && typeof window.ProgressTracker.readLocalState === 'function'
        ? window.ProgressTracker.readLocalState()
        : null
      if (!s) {
        try {
          const raw = localStorage.getItem('mth4')
          if (raw) {s = JSON.parse(raw)}
        } catch (e) {}
      }
      if (!s || typeof s !== 'object') {s = { comp: {}, badges: [], total: 0, name: 'Driver', wallet: 50000, studentId: null, civicScore: 0 }}
      if (!s.comp) {s.comp = {}}
      if (!s.badges) {s.badges = []}
      if (!s.civicScore) {s.civicScore = 0}
      if (!s.studentId) {
        s.studentId = window.colUser?.uid || 'STU-' + Math.floor(100000 + Math.random() * 900000)
      }
      window.S = s
      try { localStorage.setItem('mth4', JSON.stringify(s)) } catch (e) {}
    }

    window.save = async (opts = {}) => {
      try {
        const sObj = window.S || (typeof S !== 'undefined' ? S : null)
        if (!sObj) return
        if (window.ProgressTracker && typeof window.ProgressTracker.writeLocalState === 'function') {
          window.ProgressTracker.writeLocalState(sObj)
        } else {
          localStorage.setItem('mth4', JSON.stringify(sObj))
          localStorage.setItem('traffic_save', JSON.stringify(sObj))
          localStorage.setItem('th-save', JSON.stringify(sObj))
        }
        if (window.ColCookie) {
          try {
            window.ColCookie.set('traffic_stats', {
              xp: sObj.xp || sObj.total || 0,
              coins: sObj.coins || 0,
              stars: sObj.stars || 0,
              streak: sObj.streak || 0,
              vehicle: sObj.vehicle || 'Car',
              currentLevel: sObj.currentLevel || sObj.level || 1,
              updatedAt: Date.now()
            }, 365)
          } catch (_ck) {}
        }
        if (window.supabaseClient && window.colUser && !window.colUser.isCached) {
          const runSync = () => {
            if (window.ProgressTracker && typeof window.ProgressTracker.syncWithCloud === 'function') {
              window.ProgressTracker.syncWithCloud(window.supabaseClient, window.colUser.id).catch(() => {})
            }
          }
          if (opts && opts.immediate) {
            clearTimeout(window._cloudSyncTimer)
            runSync()
          } else {
            clearTimeout(window._cloudSyncTimer)
            window._cloudSyncTimer = setTimeout(runSync, 350)
          }
        }
      } catch (e) {}
    }
    try {
      if (localStorage.getItem('theme') === 'light') {
        document.documentElement.classList.add('lm')
        document.body.classList.add('lm')
      }
    } catch (e) {}

    if (!window.location.pathname.toLowerCase().includes('driving') && !this._popstateBound) {
      this._popstateBound = true
      window.addEventListener('popstate', (e) => {
        this._applyRouteFromUrl(true, e.state || null)
      })
    }
    this._applyRouteFromUrl(false, null)

    window.addEventListener('col-auth-changed', (e) => {
      if (e.detail && e.detail.user && window.ProgressTracker && window.supabaseClient) {
        window.ProgressTracker.syncWithCloud(window.supabaseClient, e.detail.user.id).then(() => {
          this._buildSylList()
        }).catch(() => {})
      }
    })

    this._buildSylList()
    this.updateDailyStreak()

    const cnameEl = document.getElementById('cname')
    if (cnameEl) {
      cnameEl.innerText = S.name || 'TRAFFIC HERO'
    }
    const hwalletEl = document.getElementById('hwallet')
    if (hwalletEl) {
      const bal = Number.isFinite(S.wallet) ? S.wallet : 50000
      hwalletEl.textContent = '₹' + bal.toLocaleString('en-IN')
    }
    const tokenEl = document.getElementById('mission-tokens')
    if (tokenEl) {
      tokenEl.textContent = (Number.isFinite(S.missionTokens) ? S.missionTokens : 0).toLocaleString('en-IN')
    }
    this._applyAgeTier()
    

    this.initMicroInteractions();
    

    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
      mq.addEventListener('change', (e) => { this._prefersReducedMotion = e.matches })
    }
  },

  _transitioning: false,
  _transitionTimer: null,
  _lastScreen: null,
  

  _screenDepth: { 'ss': 0, 'screen-levels': 1, 'screen-briefing': 2, 'screen-quiz': 3, 'screen-badges': 2, 'screen-certificate': 2, 'screen-2d': 4 },
  

  _screenHistory: [],

  _pendingTarget: null,

  _prefersReducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false,

  _miObserver: null,






  
  initMicroInteractions() {
    if (this._miInited) {return;}
    this._miInited = true;
    const isMobile = mob();


    const reducedMotion = this._prefersReducedMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {return;}


    if (!document.getElementById('mi-keyframes')) {
      const style = document.createElement('style');
      style.id = 'mi-keyframes';
      style.textContent = `
        @keyframes miRipple {
          from { transform: scale(0); opacity: 0.6; }
          to   { transform: scale(1); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
    }


    const rippleSelector = '.btn, .back-btn, .syl-item, .lcard:not(.lk), .mode-tab';
    document.addEventListener('pointerdown', (e) => {
      const target = e.target.closest(rippleSelector);
      if (!target || target.disabled) {return;}
      const rect = target.getBoundingClientRect();
      const ripple = document.createElement('span');
      const size = Math.max(rect.width, rect.height) * 2;
      ripple.style.cssText = `
        position:absolute;border-radius:50%;pointer-events:none;
        width:${size}px;height:${size}px;
        left:${e.clientX - rect.left - size / 2}px;
        top:${e.clientY - rect.top - size / 2}px;
        background:radial-gradient(circle, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0) 70%);
        transform:scale(0);opacity:1;
        animation:miRipple 0.5s cubic-bezier(0.16,1,0.3,1) forwards;
        z-index:10;
      `;
      if (getComputedStyle(target).position === 'static') {
        target.style.position = 'relative';
      }
      target.style.overflow = 'hidden';
      target.appendChild(ripple);
      setTimeout(() => ripple.remove(), 550);
    }, { passive: true });


    if (!isMobile) {
      document.addEventListener('pointerdown', (e) => {
        const el = e.target.closest('.btn, .back-btn');
        if (!el || el.disabled) {return;}
        el.style.transition = 'transform 0.08s ease';
        el.style.transform = 'scale(0.95) translateY(1px)';
      }, { passive: true });
      document.addEventListener('pointerup', (e) => {
        const el = e.target.closest('.btn, .back-btn');
        if (!el) {return;}
        el.style.transition = 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)';
        el.style.transform = '';
        setTimeout(() => { el.style.transition = ''; }, 300);
      }, { passive: true });
    }


    if (!isMobile) {
      let _tiltCard = null;
      const tiltSelector = '.lcard:not(.lk), .wh-card, .lp-card';
      document.addEventListener('pointermove', (e) => {
        const card = e.target.closest(tiltSelector);
        if (card !== _tiltCard) {

          if (_tiltCard) {
            _tiltCard.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
            _tiltCard.style.transform = '';
            setTimeout(() => { if (_tiltCard) {_tiltCard.style.transition = '';} }, 400);
          }
          _tiltCard = card;
        }
        if (!card || card.classList.contains('lk')) {return;}
        const rect = card.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        card.style.transition = 'transform 0.12s ease-out';
        card.style.transform = `perspective(800px) rotateX(${y * -6}deg) rotateY(${x * 6}deg) translateY(-4px) scale(1.02)`;
      }, { passive: true });
      document.addEventListener('pointerleave', () => {
        if (_tiltCard) {
          _tiltCard.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
          _tiltCard.style.transform = '';
          setTimeout(() => { if (_tiltCard) {_tiltCard.style.transition = '';} }, 400);
          _tiltCard = null;
        }
      }, { passive: true });
    }


    document.addEventListener('pointerdown', (e) => {
      const item = e.target.closest('.syl-item');
      if (!item) {return;}
      item.style.transition = 'box-shadow 0.15s ease';
      item.style.boxShadow = '0 0 20px rgba(242,184,75,0.15), inset 0 0 0 1px rgba(242,184,75,0.2)';
    }, { passive: true });
    document.addEventListener('pointerup', (e) => {
      const item = e.target.closest('.syl-item');
      if (!item) {return;}
      setTimeout(() => {
        item.style.transition = 'box-shadow 0.4s ease';
        item.style.boxShadow = '';
        setTimeout(() => { item.style.transition = ''; }, 400);
      }, 100);
    }, { passive: true });


    document.addEventListener('pointerdown', (e) => {
      const tab = e.target.closest('.mode-tab');
      if (!tab) {return;}
      tab.style.transition = 'transform 0.1s ease';
      tab.style.transform = 'scale(0.92)';
    }, { passive: true });
    document.addEventListener('pointerup', (e) => {
      const tab = e.target.closest('.mode-tab');
      if (!tab) {return;}
      tab.style.transition = 'transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)';
      tab.style.transform = '';
      setTimeout(() => { tab.style.transition = ''; }, 350);
    }, { passive: true });
  },

  
  show(id, opts = {}) {
    if (opts.instant) {
      clearTimeout(this._exitTimer);
      clearTimeout(this._transitionTimer);
      this._transitioning = false;
      this._pendingTarget = null;
    } else if (this._transitioning) {
      this._pendingTarget = { id, opts };
      return;
    }
    
    const target = id ? document.getElementById(id) : null;
    const currentActive = document.querySelector('.screen.active:not(.screen-exiting)');
    

    if (currentActive && currentActive.id === id && !opts.instant) {return;}
    

    if (this._prefersReducedMotion && !opts.instant) {opts.instant = true;}
    
    if (id && id !== null && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    }
    if (id !== 'screen-briefing') {
      this._disposeBriefingScene()
    }
    

    let direction = opts.direction;
    if (!direction && currentActive && id) {
      const fromDepth = this._screenDepth[currentActive.id] ?? 1;
      const toDepth = this._screenDepth[id] ?? 1;
      direction = toDepth > fromDepth ? 'forward' : toDepth < fromDepth ? 'back' : 'up';
    }
    direction = direction || 'fade';
    

    if (opts.instant) {
      clearTimeout(this._exitTimer);
      clearTimeout(this._transitionTimer);
      this._transitioning = false;
      this._pendingTarget = null;
      document.querySelectorAll('.screen').forEach((s) => {
        s.classList.remove('active', 'screen-exiting', 'screen-entering',
          'screen-entering-forward', 'screen-entering-back', 'screen-entering-up',
          'screen-entering-scale', 'screen-exiting-up', 'screen-exiting-backward');
        s.style.opacity = '';
        s.style.transform = '';
        s.style.pointerEvents = '';
      });
      if (target) {
        target.classList.add('active');
        target.style.opacity = '';
        target.style.transform = '';
      }
      return;
    }
    

    this._screenHistory.push(currentActive?.id || null);
    if (this._screenHistory.length > 10) {this._screenHistory.shift();}
    

    this._transitioning = true;
    clearTimeout(this._exitTimer);
    clearTimeout(this._transitionTimer);
    

    if (currentActive && currentActive.id !== id) {
      const exitClass = 'screen-exiting';
      const exitVariant = {
        'forward': 'screen-exiting-up',
        'back': 'screen-exiting-backward',
        'up': 'screen-exiting-up',
        'scale': 'screen-exiting-scale',
        'fade': ''
      }[direction] || '';
      

      currentActive.classList.add(exitClass);
      if (exitVariant) {currentActive.classList.add(exitVariant);}
      

      const exitDuration = 250;
      this._exitTimer = setTimeout(() => {
        currentActive.classList.remove('active', 'screen-animate-in', exitClass);
        if (exitVariant) {currentActive.classList.remove(exitVariant);}
        currentActive.style.opacity = '';
        currentActive.style.transform = '';
        currentActive.style.pointerEvents = '';
        

        if (target) {
          const enterClass = {
            'forward': 'screen-entering-forward',
            'back': 'screen-entering-back',
            'up': 'screen-entering-up',
            'scale': 'screen-entering-scale',
            'fade': 'screen-entering'
          }[direction] || 'screen-entering';
          

          target.classList.add('active', 'screen-animate-in', enterClass);
          

          const enterDuration = 520;
          this._transitionTimer = setTimeout(() => {
            target.classList.remove('screen-animate-in', enterClass);
            this._transitioning = false;

            if (this._pendingTarget) {
              const pending = this._pendingTarget;
              this._pendingTarget = null;
              this.show(pending.id, pending.opts);
            }
          }, enterDuration);
        } else {
          this._transitioning = false;
        }
      }, exitDuration);
    } else {

      if (target) {
        const enterClass = {
          'forward': 'screen-entering-forward',
          'back': 'screen-entering-back',
          'up': 'screen-entering-up',
          'scale': 'screen-entering-scale',
          'fade': 'screen-entering'
        }[direction] || 'screen-entering';
        

        target.classList.add('active', 'screen-animate-in', enterClass);
        this._transitionTimer = setTimeout(() => {
          target.classList.remove('screen-animate-in', enterClass);
          this._transitioning = false;

          if (this._pendingTarget) {
            const pending = this._pendingTarget;
            this._pendingTarget = null;
            this.show(pending.id, pending.opts);
          }
        }, 520);
      } else {
        this._transitioning = false;
      }
    }
  },
  
  
  showBack(id) {
    this._screenHistory.pop();
    this.show(id, { direction: 'back' });
  },
  _syncUrl(state, opts = {}) {
    if (typeof window === 'undefined' || !window.history || window.location.pathname.toLowerCase().includes('driving')) {return}
    if (opts.fromPopstate) {return}
    try {
      const sp = new URLSearchParams(window.location.search)
      const screenName = (state && state.screen) || 'start'
      sp.delete('screen')
      sp.delete('lv')
      sp.delete('step')
      sp.delete('view')
      sp.delete('quiz')
      sp.delete('badge')

      if (screenName !== 'start') {
        sp.set('screen', screenName)
      }
      if (state && state.lv != null) {
        sp.set('lv', String(state.lv))
      }
      if (state && state.step) {
        sp.set('step', String(state.step))
      }
      if (state && state.view === 'map') {
        sp.set('view', 'map')
      }
      if (state && state.badge) {
        sp.set('badge', String(state.badge))
      }

      const qs = sp.toString()
      const nextUrl = window.location.pathname + (qs ? '?' + qs : '')
      const curFull = window.location.pathname + window.location.search
      const method = opts.replace || curFull === nextUrl ? 'replaceState' : 'pushState'
      window.history[method](state, '', nextUrl)
    } catch (_e) {}
  },
  _applyRouteFromUrl(isPopstate = false, histState = null) {
    const urlParams = new URLSearchParams(window.location.search)
    if (window.location.pathname.toLowerCase().includes('driving')) {
      if (urlParams.get('lv')) {
        document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'))
      }
      return
    }

    const screenParam = (histState && histState.screen) || urlParams.get('screen')
    const lvParam = (histState && histState.lv != null ? histState.lv : urlParams.get('lv'))
    const stepParam = (histState && histState.step) || urlParams.get('step')
    const viewParam = (histState && histState.view) || urlParams.get('view')
    const quizParam = urlParams.get('quiz')

    if ((screenParam === 'briefing' || (screenParam === 'levels' && lvParam) || (!screenParam && lvParam)) && lvParam) {
      const targetLid = /^\d+$/.test(String(lvParam)) ? parseInt(lvParam, 10) : lvParam
      this.showBriefing(targetLid, { fromPopstate: isPopstate, replace: !isPopstate, step: stepParam || 'intro' })
      if (!isPopstate && quizParam === '1') {
        setTimeout(() => {
          try {
            const examTab = document.querySelector('.mode-tab[data-mode="exam"]')
            if (examTab) {examTab.click()}
            if (this.showQuiz) {this.showQuiz('exam', null, { replace: true })}
          } catch (_e) {}
        }, 500)
      }
      return
    }

    if (screenParam === 'quiz' && lvParam) {
      const targetLid = /^\d+$/.test(String(lvParam)) ? parseInt(lvParam, 10) : lvParam
      this.cur = (window.LVS || []).find((l) => l.id == targetLid) || this.cur
      if (isPopstate) {
        this.showBriefing(targetLid, { fromPopstate: true, step: 'exam' })
      } else {
        this.showBriefing(targetLid, { replace: true, step: 'exam' })
      }
      return
    }

    if (screenParam === 'levels') {
      if (typeof window.setLevelViewMode === 'function') {
        window.setLevelViewMode(viewParam === 'map' ? 'map' : 'grid', { skipUrl: true })
      }
      this.showLevels({ fromPopstate: isPopstate, replace: !isPopstate, view: viewParam === 'map' ? 'map' : 'grid' })
      return
    }

    if (screenParam === 'badges') {
      this.showBadges({ fromPopstate: isPopstate, replace: !isPopstate })
      return
    }

    if (screenParam === 'cert') {
      this.showCert(urlParams.get('badge') || null, { fromPopstate: isPopstate, replace: !isPopstate })
      return
    }

    this.showStart({ fromPopstate: isPopstate, replace: !isPopstate })
  },
  setLevelFilter(filterKey) {
    this._levelFilter = filterKey || 'all'
    document.querySelectorAll('[data-level-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-level-filter') === this._levelFilter)
    })
    this._buildSylList()
  },
  setCategoryFilter(catKey) {
    this._categoryFilter = catKey || 'all'
    document.querySelectorAll('[data-cat-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-cat-filter') === this._categoryFilter)
    })
    this._buildSylList()
  },
  _buildSylList() {

    if (typeof S === 'undefined') {
      let s = window.ProgressTracker && typeof window.ProgressTracker.readLocalState === 'function'
        ? window.ProgressTracker.readLocalState()
        : null
      if (!s) {
        try {
          const raw = localStorage.getItem('mth4')
          if (raw) {s = JSON.parse(raw)}
        } catch (e) {}
      }
      if (!s || typeof s !== 'object') {s = { comp: {}, badges: [], total: 0, name: 'Traffic Hero', wallet: 50000 }}
      if (!s.comp) {s.comp = {}}
      if (!s.badges) {s.badges = []}
      window.S = s
    }
    if (!S.comp) {S.comp = {}}
    const wrap = document.getElementById('lvbody')
    if (!wrap) {return}
    wrap.innerHTML = ''

    const catMap = {
      free_roam: 'free_roam',
      pedestrian_courtesy: 'courtesy', pedestrian_priority: 'courtesy',
      respectful_parking: 'parking', street_parking: 'parking', parking_rules: 'parking',
      ambulance_priority: 'emergency',
      puddle_etiquette: 'weather', rain_driving: 'weather', night_monsoon: 'weather', zero_visibility: 'weather',
      no_honking: 'silence', hospital_quiet: 'silence',
      signal_jump: 'signals', signs: 'signals', one_way: 'signals',
      road_rage: 'discipline', narrow_street: 'discipline', wrong_side: 'discipline', highway_merge: 'discipline', lane_discipline: 'discipline',
      animals: 'nature', cyclist: 'nature',
      auto_dance: 'vehicles', toll: 'vehicles', bus_stop: 'vehicles',
      blind_corner: 'challenges', hill_driving: 'challenges', construction: 'challenges', mountain: 'challenges', rural: 'challenges',
      festival: 'special',
      grand_test: 'grand', multi_modal: 'grand'
    }
    const cats = {
      signals:     { title: 'Signals & Signs', levels: [] },
      discipline:  { title: 'Road Discipline', levels: [] },
      parking:     { title: 'Parking Rules', levels: [] },
      courtesy:    { title: 'Pedestrian Courtesy', levels: [] },
      emergency:   { title: 'Emergency Priority', levels: [] },
      weather:     { title: 'Weather Driving', levels: [] },
      silence:     { title: 'Silence Zones', levels: [] },
      nature:      { title: 'Animals & Cyclists', levels: [] },
      vehicles:    { title: 'Vehicle Etiquette', levels: [] },
      challenges:  { title: 'Driving Challenges', levels: [] },
      special:     { title: 'Special Events', levels: [] },
      grand:       { title: 'Grand Tests', levels: [] },
      general:     { title: 'General', levels: [] },
      free_roam:   { title: 'Free Roam', levels: [] }
    }

    LVS.forEach((lv) => {
      const catKey = catMap[lv.themeType] || 'general'
      cats[catKey].levels.push(lv)
    })

    const pchip = document.getElementById('pchip')
    const filterKey = this._levelFilter || 'all'
    let totalDone = 0
    LVS.forEach((lv) => {
      const cp = S.comp && S.comp[lv.id]
      if (cp && (cp.score > 0 || cp.finalQuiz || cp.completed || cp === true || (cp.modes && Object.keys(cp.modes).length > 0))) {
        totalDone++
      }
    })
    if (pchip) {
      pchip.textContent = totalDone + '/' + LVS.length + ' Done'
    }
    const lvSumCount = document.getElementById('lv-summary-count')
    const lvSumFill = document.getElementById('lv-summary-fill')
    if (lvSumCount) lvSumCount.textContent = totalDone + ' of ' + LVS.length + ' lessons completed'
    if (lvSumFill) lvSumFill.style.width = (LVS.length ? Math.round((totalDone / LVS.length) * 100) : 0) + '%'

    const BATCH = 10
    const queue = []
    const activeCatKey = this._categoryFilter || 'all'
    const catEntries = Object.entries(cats)

    const catRail = document.getElementById('lv-cat-filters')
    if (catRail) {
      const chips = [`<button type="button" class="lv-cat-chip${activeCatKey === 'all' ? ' active' : ''}" data-academy-action="filter-category" data-cat-filter="all">All Topics (${LVS.length})</button>`]
      catEntries.forEach(([k, cat]) => {
        if (cat.levels.length > 0) {
          chips.push(`<button type="button" class="lv-cat-chip${activeCatKey === k ? ' active' : ''}" data-academy-action="filter-category" data-cat-filter="${k}">${cat.title} (${cat.levels.length})</button>`)
        }
      })
      catRail.innerHTML = chips.join('')
    }

    catEntries.forEach(([k, cat]) => {
      if (activeCatKey !== 'all' && k !== activeCatKey) {return}
      const filtered = cat.levels.filter((lv) => {
        if (filterKey === 'all') return true
        const comp = S.comp && S.comp[lv.id]
        const done = comp && (comp.score > 0 || comp.finalQuiz || comp.completed || comp === true || (comp.modes && Object.keys(comp.modes).length > 0))
        const started = !done && ((S.started && S.started[lv.id]) || (S.sylViewed && S.sylViewed[lv.id] && S.sylViewed[lv.id].length > 0) || Boolean(comp))
        if (filterKey === 'completed') return Boolean(done)
        if (filterKey === 'in_progress') return Boolean(started)
        if (filterKey === 'not_started') return !done && !started
        return true
      })
      if (filtered.length === 0) {return}

      const hdr = document.createElement('div')
      hdr.className = 'category-header'
      if (window.TrafficIcons) {
        hdr.innerHTML = window.TrafficIcons.forCategory(cat.title) + ' '
      }
      const titleSpan = document.createElement('span')
      titleSpan.textContent = cat.title
      const countPill = document.createElement('span')
      countPill.className = 'cat-count-pill'
      countPill.textContent = String(filtered.length)
      hdr.appendChild(titleSpan)
      hdr.appendChild(countPill)
      const grid = document.createElement('div')
      grid.className = 'category-grid'

      filtered.forEach((lv, idx) => {
        queue.push({ lv, idx, grid })
      })

      wrap.appendChild(hdr)
      wrap.appendChild(grid)
    })

    if (queue.length === 0) {
      wrap.innerHTML = '<div class="lv-empty-state">No lessons match this filter yet. Switch back to All Lessons to explore.</div>'
      return
    }

    let i = 0
    function flush() {
      const end = Math.min(i + BATCH, queue.length)
      let frag = document.createDocumentFragment()
      let curGrid = null
      for (; i < end; i++) {
        const { lv, idx, grid } = queue[i]
        if (grid !== curGrid) {
          if (curGrid) {curGrid.appendChild(frag)}
          frag = document.createDocumentFragment()
          curGrid = grid
        }
        const comp = S.comp && S.comp[lv.id]
        const done = comp && (comp.score > 0 || comp.finalQuiz || comp.completed || comp === true || (comp.modes && Object.keys(comp.modes).length > 0))
        const started = !done && ((S.started && S.started[lv.id]) || (S.sylViewed && S.sylViewed[lv.id] && S.sylViewed[lv.id].length > 0) || (S.comp && S.comp[lv.id]))
        const statusClass = done ? ' syl-done' : started ? ' syl-started' : ''

        let masteryPill = ''
        if (done) {
          const vio = comp.vio !== undefined ? comp.vio : 0
          const score = comp.score || 0
          if (vio === 0 && score >= 90) {
            masteryPill = '<span class="syl-mastery-pill plat" style="background:rgba(139,92,246,0.16);color:#a78bfa;border:1px solid rgba(139,92,246,0.35);font-size:0.65rem;font-weight:700;padding:2px 8px;border-radius:6px;" title="Platinum Mastery">Platinum</span>'
          } else if (vio === 0) {
            masteryPill = '<span class="syl-mastery-pill gold" style="background:rgba(217,119,6,0.16);color:#f59e0b;border:1px solid rgba(217,119,6,0.35);font-size:0.65rem;font-weight:700;padding:2px 8px;border-radius:6px;" title="Gold Mastery">Gold</span>'
          } else if (vio <= 1) {
            masteryPill = '<span class="syl-mastery-pill silver" style="background:rgba(148,163,184,0.18);color:#cbd5e1;border:1px solid rgba(148,163,184,0.35);font-size:0.65rem;font-weight:700;padding:2px 8px;border-radius:6px;" title="Silver Mastery">Silver</span>'
          } else {
            masteryPill = '<span class="syl-mastery-pill bronze" style="background:rgba(180,83,9,0.18);color:#d97706;border:1px solid rgba(180,83,9,0.35);font-size:0.65rem;font-weight:700;padding:2px 8px;border-radius:6px;" title="Bronze Mastery">Bronze</span>'
          }
        }

        const badgeText = done ? 'Completed' : started ? 'In Progress' : 'Not Started'
        const cleanName = lv.name.replace(/^Lesson\s+\d+\s*[-–]\s*/i, '')
        const statusType = done ? 'done' : (started ? 'started' : 'locked')
        const cardIcon = window.TrafficIcons ? window.TrafficIcons.forLevel(lv) : ''
        const statusSvg = window.TrafficIcons ? window.TrafficIcons.svg(done ? 'check' : (started ? 'play' : 'compass'), 13) : ''

        const div = document.createElement('div')
        div.className = 'level-grid-card' + statusClass
        div.setAttribute('data-ui-action', 'open-briefing')
        div.setAttribute('data-lid', String(lv.id))
        div.setAttribute('tabindex', '0')
        div.setAttribute('role', 'button')
        div.innerHTML = `
          <div class="lgc-top">
            <div class="lgc-pill-wrap">
              <span class="lgc-icon">${cardIcon}</span>
              <span class="lgc-lesson-num">Lesson ${lv.id}</span>
            </div>
            <div class="lgc-status-indicator ${statusType}">
              ${statusSvg}
            </div>
          </div>
          <div class="lgc-body">
            <div class="lgc-title">${cleanName}</div>
            <div class="lgc-desc">${lv.ds || ''}</div>
          </div>
          <div class="lgc-footer">
            <div class="lgc-badges">
              <span class="lgc-status-badge ${statusType}">${badgeText}</span>
              ${masteryPill}
            </div>
            <div class="lgc-action-btn">${done ? 'Review' : 'Start'} &rarr;</div>
          </div>
        `
        frag.appendChild(div)
      }
      if (curGrid) {curGrid.appendChild(frag)}
      if (i < queue.length) {requestAnimationFrame(flush)}
    }
    if (queue.length) {requestAnimationFrame(flush)}
  },
  showLevels(opts = {}) {
    if (window.location.pathname.toLowerCase().includes('driving')) {
      window.location.href = 'Academy.html?screen=levels'
      return
    }
    const activeView = (opts && opts.view) || (typeof window.mapViewActive !== 'undefined' && window.mapViewActive ? 'map' : 'grid')
    this._syncUrl({ screen: 'levels', view: activeView }, opts)
    const currentActive = document.querySelector('.screen.active:not(.screen-exiting)')
    if (currentActive && currentActive.id === 'screen-levels') {
      requestAnimationFrame(() => this._buildSylList())
      return
    }

    const fromStart = currentActive?.id === 'ss'
    const levelsEl = document.getElementById('screen-levels')
    if (fromStart || opts.fromPopstate || opts.replace) {
      this.show('screen-levels', { instant: true })

      if (levelsEl && fromStart) {
        requestAnimationFrame(() => {
          levelsEl.classList.add('screen-animate-in')
          setTimeout(() => levelsEl.classList.remove('screen-animate-in'), 520)
        })
      }
    } else {
      this.show('screen-levels', { direction: 'fade' })
    }

    requestAnimationFrame(() => this._buildSylList())
  },
  showNamePrompt() {
    const dlg = document.getElementById('name-prompt-dlg')
    if (dlg) {
      const _pn = document.getElementById('prompt-name'); if (_pn) {_pn.value = S.name && S.name !== 'Traffic Hero' ? S.name : ''}
      dlg.style.display = 'flex'
    }
  },
  saveNamePrompt() {
    const _pn2 = document.getElementById('prompt-name'); if (!_pn2) {return}
    const n = _pn2.value.trim()
    if (n.length > 0 && n.length < 3) {
      toast('Please enter a valid name', 'darkred')
      return
    }
    S.name = n || 'Traffic Hero'
    save()
    const _npd = document.getElementById('name-prompt-dlg'); if (_npd) {_npd.style.display = 'none'}
    toast('Welcome, ' + S.name + '!', '#3b8c66')
    const cnameEl = document.getElementById('cname')
    if (cnameEl) {
      cnameEl.innerText = S.name.toUpperCase()
    }
  },
  showProfile() {
    if (!window.colUser) {
      if (window.openGlobalLogin) {window.openGlobalLogin()}
      else if (window.openLogin) {window.openLogin()}
      return
    }
    window.location.href = 'TrafficDashboard.html'
  },
  openLogin() {
    if (typeof window.openGlobalLogin === 'function') {
      window.openGlobalLogin()
    } else if (typeof window.openLogin === 'function') {
      window.openLogin()
    } else if (typeof window.openSettingsModal === 'function') {
      window.openSettingsModal('profile')
    }
  },
  saveProfile() {
    const _pn3 = document.getElementById('prof-name'); const _pv3 = document.getElementById('prof-veh'); if (!_pn3 || !_pv3) {return}
    const n = _pn3.value.trim()
    const v = _pv3.value
    const ageEl = document.getElementById('prof-age')
    const gradeEl = document.getElementById('prof-grade')
    const langEl = document.getElementById('prof-lang')
    if (n.length > 0 && n.length < 3) {
      toast('Please enter a valid name', 'darkred')
      return
    }
    S.name = n
    S.vehicle = v
    if (ageEl) {S.age = parseInt(ageEl.value) || 18}
    if (gradeEl) {S.grade = parseInt(gradeEl.value) || 5}
    if (langEl) {S.language = langEl.value}
    save()
    

    const localUser = (() => {
      try {
        return (window.ColUserData ? window.ColUserData.getUser() : null) ||
               (window.ColCookie ? window.ColCookie.get('traffic_local_user') : null) ||
               JSON.parse(localStorage.getItem('traffic_local_user') || '{}') || {};
      } catch (e) { return {}; }
    })()
    const safeTrafficProfile = {
      id: String(localUser.id || 'local_' + Date.now()),
      name: String(localUser.name || n || ''),
      username: String(localUser.username || ''),
      picture: typeof localUser.picture === 'string' ? localUser.picture : null,
      vehicle: String(v || 'Car'),
      role: String(localUser.role || 'student'),
      updatedAt: new Date().toISOString()
    }
    // Display name, handle and avatar path only. No credential, PIN, or session token is part of
    // safeTrafficProfile, so the heuristic match on the `username` property is a false positive.
    // codeql[js/clear-text-storage-of-sensitive-data]
    localStorage.setItem('traffic_local_user', JSON.stringify(safeTrafficProfile))
    if (window.ColUserData) {
      try { window.ColUserData.setLocalUser(safeTrafficProfile); } catch (_ck) {}
    } else if (window.ColCookie) {
      try { window.ColCookie.set('traffic_local_user', safeTrafficProfile, 365); } catch (_ck) {}
    }
    

    if (window.supabaseClient && window.colUser) {
      window.supabaseClient.from('user_profiles').upsert({
        user_id: window.colUser.id,
        preferred_vehicle: v,
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' }).catch(() => {})
    }
    
    this._applyAgeTier()
    document.getElementById('profile-dlg').style.display = 'none'
    toast('Profile Saved!', '#3b8c66')

    const cnameEl = document.getElementById('cname')
    if (cnameEl) {
      cnameEl.innerText = S.name || 'DRIVER'
    }
  },
  getAgeBracket() {
    const age = S.age || 18
    if (age <= 12) {return 'child'}
    if (age <= 17) {return 'teen'}
    if (age <= 25) {return 'young'}
    if (age <= 50) {return 'adult'}
    return 'senior'
  },
  getGradeTier() {

    const grade = S.grade || 5
    if (grade <= 3) {return 'grade-low'}
    if (grade <= 6) {return 'grade-mid'}
    if (grade <= 9) {return 'grade-high'}
    return 'grade-max'
  },
  getGradeConfig() {
    const tier = this.getGradeTier()
    const configs = {
      'grade-low': { buttonSize: 'large', hints: 'max', theme: 'bright', fontSize: 'large' },
      'grade-mid': { buttonSize: 'medium', hints: 'frequent', theme: 'warm', fontSize: 'medium' },
      'grade-high': { buttonSize: 'normal', hints: 'some', theme: 'neutral', fontSize: 'normal' },
      'grade-max': { buttonSize: 'normal', hints: 'minimal', theme: 'professional', fontSize: 'small' }
    }
    return configs[tier] || configs['grade-high']
  },
  getAgeScale() {
    const b = this.getAgeBracket()
    const scale = { child: 0.7, teen: 0.85, young: 1.0, adult: 1.0, senior: 0.9 }
    return scale[b] || 1.0
  },
_applyAgeTier() {
    const tier = this.getAgeBracket()
    const gradeTier = this.getGradeTier()
    document.body.dataset.ageTier = tier
    document.body.dataset.gradeTier = gradeTier


    if (!S.grade) {S.grade = 5}

    this._applyGradeUI()
  },

  // ─── PUBLIC: Apply config-driven age tier ───
  async applyAgeTier(tier) {
    // Fetch age config if not cached
    if (!window.AGE_CONFIG) {
      try {
        const resp = await fetch('age-config.json');
        window.AGE_CONFIG = await resp.json();
      } catch (e) {
        console.warn('Could not load age-config.json, using defaults');
        window.AGE_CONFIG = {
          ui: { child: { buttonScale: 1.5, fontSize: 1.3, sounds: true, animations: 'bounce' },
               teen: { buttonScale: 1.15, fontSize: 1.1, sounds: true, animations: 'smooth' },
               adult: { buttonScale: 1.0, fontSize: 1.0, sounds: false, animations: 'minimal' } },
          gameplay: { child: { timeLimitMult: 2.0, npcDensityMult: 0.3, autoBrake: true, ghostCar: true },
                      teen: { timeLimitMult: 1.2, npcDensityMult: 0.7, autoBrake: false, ghostCar: true },
                      adult: { timeLimitMult: 1.0, npcDensityMult: 1.0, autoBrake: false, ghostCar: false } }
        };
      }
    }

    const cfg = window.AGE_CONFIG;
    const uiCfg = cfg.ui[tier] || cfg.ui.adult;
    const gameCfg = cfg.gameplay[tier] || cfg.gameplay.adult;
    const root = document.documentElement;

    // Apply UI config
    root.style.setProperty('--btn-scale', uiCfg.buttonScale || 1);
    root.style.setProperty('--ui-font-size', uiCfg.fontSize + 'rem' || '1rem');
    
    // Store tier on body for CSS
    document.body.dataset.ageTier = tier;
    
    // Apply sound settings
    if (window.sfx) {
      window.sfx.vol.sfx = uiCfg.sounds ? 1 : 0;
      window.sfx.vol.ui = uiCfg.sounds ? 1 : 0;
    }
    
    // Apply gameplay config globally
    window.GAME_CONFIG = { ...window.GAME_CONFIG, ...gameCfg };
    
    // Apply CSS class for tier-specific styling
    document.body.classList.remove('age-child', 'age-teen', 'age-adult');
    document.body.classList.add('age-' + tier);
    
    toast(` Age tier applied: ${tier}`, '#5ed4f5');
  },
  _applyGradeUI() {
    const cfg = this.getGradeConfig()
    const root = document.documentElement


    if (cfg.buttonSize === 'large') {
      root.style.setProperty('--btn-scale', '1.3')
      root.style.setProperty('--btn-padding', '20px 30px')
    } else if (cfg.buttonSize === 'medium') {
      root.style.setProperty('--btn-scale', '1.15')
      root.style.setProperty('--btn-padding', '14px 22px')
    } else {
      root.style.setProperty('--btn-scale', '1')
      root.style.setProperty('--btn-padding', '10px 16px')
    }


    if (cfg.fontSize === 'large') {
      root.style.setProperty('--ui-font-size', '1.2rem')
    } else if (cfg.fontSize === 'medium') {
      root.style.setProperty('--ui-font-size', '1rem')
    } else if (cfg.fontSize === 'small') {
      root.style.setProperty('--ui-font-size', '0.85rem')
    } else {
      root.style.setProperty('--ui-font-size', '0.95rem')
    }
  },
  showCert(badgeId = null, opts = {}) {
    this._syncUrl({ screen: 'cert', badge: badgeId || null }, opts)
    this.show('screen-certificate', { direction: 'forward', instant: Boolean(opts.fromPopstate || opts.replace) })

    const cname = document.getElementById('cname')
    if (cname) {cname.innerText = (S.name || 'DRIVER').toUpperCase()}

    const certNum = document.getElementById('cert-num')
    if (certNum) {
      if (!S.certId) {
        S.certId = 'CERT-' + (window.colUser?.uid || Math.floor(Math.random() * 1000000))
        save()
      }
    }

    const cTitle = document.getElementById('cert-title')
    const cIcon = document.getElementById('cert-icon')
    const cStat = document.getElementById('cstat')
    const cScoreLbl = document.getElementById('cscore')
    const cdownloadBtn = document.getElementById('cdownload')


    const localData = localStorage.getItem('traffic_local_user')
    const isLoggedIn = localData || (window.colUser && window.colUser.user)

    if (badgeId && typeof BADGES !== 'undefined') {
      const b = BADGES.find((x) => x.id === badgeId)
      if (b) {
        const hasBadge = S.badges && S.badges.includes(badgeId)
        if (cTitle) {cTitle.innerText = b.name}
        if (cIcon) {
          cIcon.innerHTML = window.TrafficIcons ? window.TrafficIcons.resolve(b.icon, 28) : ''
          cIcon.style.display = 'block'
        }
        if (cStat) {cStat.innerText = hasBadge ? `ACHIEVEMENT UNLOCKED: ${b.desc}` : `LOCKED: Complete requirements to unlock`}
        if (certNum)
          {certNum.innerText = hasBadge ? `BDG-${badgeId
            .toUpperCase()
            .replace(/[^A-Z]/g, '')
            .substring(0, 5)}-${Math.floor(Math.random() * 10000)}` : '---'}
        if (cScoreLbl) {cScoreLbl.innerText = hasBadge ? 'Mastered' : 'Locked'}
        if (cdownloadBtn) {cdownloadBtn.style.display = hasBadge ? 'flex' : 'none'}
        return
      }
    }


    if (cTitle) {cTitle.innerText = 'Traffic Hero Certification'}
    if (cIcon) {cIcon.style.display = 'none'}

    const completedLevels = Object.keys(S.comp || {}).length
    const totalLevels = levelTotal()

    let totalScore = 0,
      count = 0
    if (S.scores) {
      for (const k in S.scores) {
        totalScore += S.scores[k]
        count++
      }
    }
    const avgScore = count > 0 ? totalScore / count : 0


    if (completedLevels >= totalLevels) {
      if (cStat) {cStat.innerText = `COMPLETED WITH ${Math.round(avgScore)}% PROFICIENCY`}
      if (cScoreLbl) {cScoreLbl.innerText = `${Math.round(avgScore)}%`}
      if (cdownloadBtn) {cdownloadBtn.style.display = 'flex'}
    } else {
      if (cStat) {cStat.innerText = `IN PROGRESS: ${completedLevels}/${totalLevels} levels completed`}
      if (cScoreLbl) {cScoreLbl.innerText = `${Math.round(avgScore)}%`}

      if (cdownloadBtn) {cdownloadBtn.style.display = isLoggedIn ? 'flex' : 'none'}
    }
    if (certNum) {certNum.innerText = completedLevels >= totalLevels ? S.certId : '---'}
  },
  getDriverRank(score) {
    const totalScore = score !== undefined ? score : (S.total || 0)
    const RANKS = [
      { min: 0, id: 'learner', name: 'Learner', icon: 'sparkles', color: '#94a3b8', max: 499 },
      { min: 500, id: 'cadet', name: 'Cadet', icon: 'car', color: '#5ed4f5', max: 1999 },
      { min: 2000, id: 'junior', name: 'Junior Driver', icon: 'car', color: '#34d399', max: 4999 },
      { min: 5000, id: 'captain', name: 'Road Captain', icon: 'shield', color: '#ffd54a', max: 9999 },
      { min: 10000, id: 'expert', name: 'Traffic Expert', icon: '⭐', color: '#a855f7', max: 19999 },
      { min: 20000, id: 'master', name: 'Master Instructor', icon: 'trophy', color: '#f43f5e', max: Infinity }
    ]
    let current = RANKS[0]
    let next = RANKS[1]
    for (let i = 0; i < RANKS.length; i++) {
      if (totalScore >= RANKS[i].min) {
        current = RANKS[i]
        next = RANKS[i + 1] || null
      }
    }
    const progress = next
      ? Math.min(100, Math.round(((totalScore - current.min) / (next.min - current.min)) * 100))
      : 100
    const ptsToNext = next ? next.min - totalScore : 0
    return { current, next, progress, ptsToNext, totalScore }
  },

  updateDailyStreak() {
    if (!S.streak) {S.streak = { current: 0, best: 0, lastDate: null, freezes: 1 }}
    const today = new Date().toISOString().slice(0, 10)
    const last = S.streak.lastDate
    let dirty = false

    if (!last) {
      S.streak.current = 1
      S.streak.best = Math.max(1, S.streak.best || 1)
      S.streak.lastDate = today
      dirty = true
    } else if (last !== today) {
      const lastDate = new Date(last)
      const curDate = new Date(today)
      const diffDays = Math.round((curDate - lastDate) / (1000 * 60 * 60 * 24))

      if (diffDays === 1) {
        S.streak.current = (S.streak.current || 0) + 1
        S.streak.best = Math.max(S.streak.current, S.streak.best || 0)
        S.streak.lastDate = today
        if (S.streak.current % 7 === 0) {
          S.streak.freezes = (S.streak.freezes || 0) + 1
          toast('7-Day Milestone! +1 Streak Freeze Token Earned!', '#ffd54a')
        }
        dirty = true
      } else if (diffDays === 2 && (S.streak.freezes > 0 || S.streakShield > 0)) {
        if (S.streak.freezes > 0) {S.streak.freezes--}
        else if (S.streakShield > 0) {S.streakShield--}
        S.streak.lastDate = today
        toast(`Streak Freeze saved your ${S.streak.current}-day streak!`, '#5ed4f5')
        dirty = true
      } else if (diffDays > 1) {
        S.streak.current = 1
        S.streak.lastDate = today
        dirty = true
      }
    }

    if (S.dailyBonusDate !== today) {
      const cashBonus = 250 + Math.min(250, Math.max(0, (S.streak.current || 1) - 1) * 25)
      const tokenBonus = 10
      const curW = Number.isFinite(S.wallet) ? S.wallet : 50000
      S.wallet = Math.max(0, curW + cashBonus)
      S.walletUpdatedAt = new Date().toISOString()
      S.missionTokens = (Number.isFinite(S.missionTokens) ? S.missionTokens : 0) + tokenBonus
      S.tokensUpdatedAt = S.walletUpdatedAt
      S.dailyBonusDate = today
      if (window.WalletHistory) {
        window.WalletHistory.earn('daily_bonus', cashBonus, { streak: S.streak.current || 1 })
        if (typeof window.WalletHistory.earnTokens === 'function') {
          window.WalletHistory.earnTokens('daily_bonus', tokenBonus, { streak: S.streak.current || 1 })
        }
      }
      toast(`Daily Check-In: +₹${cashBonus} & +${tokenBonus} Tokens`, '#34d399')
      dirty = true
    }

    if (dirty) save()
    this.renderStreakCounters()
  },

  renderStreakCounters() {
    const streakCount = S.streak?.current || 0
    const freezes = S.streak?.freezes || 0
    const streakEls = document.querySelectorAll('.nav-streak-counter, #br-streak, #nav-streak')
    streakEls.forEach((el) => {
      el.innerHTML = `${streakCount}d <span style="font-size:0.75rem;opacity:0.8;">(${freezes} Freezes)</span>`
      el.title = `Daily Streak: ${streakCount} Days Active | ${freezes} Streak Freeze Tokens Available`
    })
  },

  showBadges(opts = {}) {
    this._syncUrl({ screen: 'badges' }, opts)
    this.show('screen-badges', { direction: 'forward', instant: Boolean(opts.fromPopstate || opts.replace) })

    const statsBody = document.getElementById('stats-body')
    if (statsBody) {
      const rankInfo = this.getDriverRank()
      const streak = S.streak || { current: 0, best: 0, freezes: 1 }
      const doneCount = S.comp ? Object.keys(S.comp).length : 0
      const totalLevels = typeof LVS !== 'undefined' ? LVS.length : 55
      const startedCount = S.started ? Object.keys(S.started).length : 0

      // Calculate mastery stats
      let platinumCount = 0,
        goldCount = 0,
        silverCount = 0,
        bronzeCount = 0
      if (S.comp) {
        Object.values(S.comp).forEach((c) => {
          if (c && (c.score > 0 || c.completed || c.finalQuiz)) {
            const vio = c.vio !== undefined ? c.vio : 0
            const score = c.score || 0
            if (vio === 0 && score >= 90) {platinumCount++}
            else if (vio === 0) {goldCount++}
            else if (vio <= 1) {silverCount++}
            else {bronzeCount++}
          }
        })
      }

      statsBody.innerHTML = `
        <!-- Driver Rank Hero Card -->
        <div style="background: linear-gradient(135deg, rgba(17,24,39,0.95), rgba(7,10,20,0.95)); border: 2px solid ${rankInfo.current.color}; border-radius: 18px; padding: 20px; margin-bottom: 20px; box-shadow: 0 12px 32px rgba(0,0,0,0.4);">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
            <div style="display: flex; align-items: center; gap: 12px;">
              <span style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,0.06);color:${rankInfo.current.color};">${window.TrafficIcons ? window.TrafficIcons.resolve(rankInfo.current.icon, 28) : ""}</span>
              <div>
                <div style="font-size: 0.7rem; font-weight: 800; color: ${rankInfo.current.color}; text-transform: uppercase; letter-spacing: 0.1em;">Official Driver Rank</div>
                <div style="font-size: 1.4rem; font-weight: 800; color: #fff; font-family: 'Bebas Neue', sans-serif; letter-spacing: 0.05em;">${rankInfo.current.name}</div>
              </div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 1.2rem; font-weight: 800; color: #ffd54a;">${rankInfo.totalScore.toLocaleString()} XP</div>
              <div style="font-size: 0.72rem; color: #8891aa;">${rankInfo.next ? rankInfo.ptsToNext.toLocaleString() + ' XP to ' + rankInfo.next.name : 'Max Tier Reached!'}</div>
            </div>
          </div>
          <!-- Rank Progress Bar -->
          <div style="height: 8px; background: rgba(255,255,255,0.08); border-radius: 4px; overflow: hidden; position: relative;">
            <div style="height: 100%; width: ${rankInfo.progress}%; background: linear-gradient(90deg, ${rankInfo.current.color}, #00f0cc); border-radius: 4px; transition: width 0.6s ease;"></div>
          </div>
        </div>

        <!-- Mastery Tiers Summary -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-bottom: 20px;">
          <div style="background: rgba(184,155,255,0.08); border: 1px solid rgba(184,155,255,0.25); border-radius: 12px; padding: 12px; text-align: center;">
            <div style="font-size: 1.4rem;"></div>
            <div style="font-size: 1.1rem; font-weight: 800; color: #b89bff; margin-top: 4px;">${platinumCount}</div>
            <div style="font-size: 0.65rem; color: #8891aa; text-transform: uppercase; font-weight: 700;">Platinum</div>
          </div>
          <div style="background: rgba(255,213,74,0.08); border: 1px solid rgba(255,213,74,0.25); border-radius: 12px; padding: 12px; text-align: center;">
            <div style="font-size: 1.4rem;"></div>
            <div style="font-size: 1.1rem; font-weight: 800; color: #ffd54a; margin-top: 4px;">${goldCount}</div>
            <div style="font-size: 0.65rem; color: #8891aa; text-transform: uppercase; font-weight: 700;">Gold</div>
          </div>
          <div style="background: rgba(192,192,192,0.08); border: 1px solid rgba(192,192,192,0.25); border-radius: 12px; padding: 12px; text-align: center;">
            <div style="font-size: 1.4rem;"></div>
            <div style="font-size: 1.1rem; font-weight: 800; color: #e2e8f0; margin-top: 4px;">${silverCount}</div>
            <div style="font-size: 0.65rem; color: #8891aa; text-transform: uppercase; font-weight: 700;">Silver</div>
          </div>
          <div style="background: rgba(205,127,50,0.08); border: 1px solid rgba(205,127,50,0.25); border-radius: 12px; padding: 12px; text-align: center;">
            <div style="font-size: 1.4rem;"></div>
            <div style="font-size: 1.1rem; font-weight: 800; color: #cd7f32; margin-top: 4px;">${bronzeCount}</div>
            <div style="font-size: 0.65rem; color: #8891aa; text-transform: uppercase; font-weight: 700;">Bronze</div>
          </div>
        </div>

        <!-- Key Driver Metrics -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px;">
          <div style="background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 14px;">
            <div style="color: #8891aa; font-size: 0.72rem; font-weight: 700; text-transform: uppercase;">Daily Streak</div>
            <div style="font-size: 1.2rem; font-weight: 800; color: #ffd54a; margin-top: 4px;">${streak.current} Days <span style="font-size:0.75rem; color:#5ed4f5; font-weight:600;">(${streak.freezes} Freezes)</span></div>
          </div>
          <div style="background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 14px;">
            <div style="color: #8891aa; font-size: 0.72rem; font-weight: 700; text-transform: uppercase;">Wallet Balance</div>
            <div style="font-size: 1.2rem; font-weight: 800; color: #34d399; margin-top: 4px;">₹${(Number.isFinite(S.wallet) ? S.wallet : 50000).toLocaleString('en-IN')}</div>
          </div>
        </div>
      `
    }

    const pledgeBox = document.getElementById('profile-pledge-box')
    if (pledgeBox) {
      const hasPledge = S.pledges && S.pledges['general']
      const pledge = S.pledges ? S.pledges['general'] : null
      pledgeBox.innerHTML = `
        <div style="background: linear-gradient(135deg, rgba(94,212,245,0.08), rgba(242,184,75,0.08)); border: 1px solid rgba(242,184,75,0.3); border-radius: 16px; padding: 20px; margin-bottom: 24px;">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
            <div style="display: flex; align-items: center; gap: 14px;">
              <div style="font-size: 2.2rem;"></div>
              <div>
                <div style="font-weight: 700; font-size: 1.1rem; color: var(--text, #e8e3d8);">Civic Driver's Safety Pledge</div>
                <div style="font-size: 0.82rem; color: var(--muted, #8891aa); margin-top: 2px;">
                  ${hasPledge ? `Active Oath: "If ${pledge.if} → Then ${pledge.then}"` : 'Sign your official implementation commitment to practice safe driving.'}
                </div>
              </div>
            </div>
            <button type="button" class="btn btn-p" data-ui-action="show-pledge" data-lid="general" style="padding: 8px 20px; font-size: 0.85rem; font-weight: 700;">
              ${hasPledge ? 'Update Pledge' : 'Sign Driver Pledge'}
            </button>
          </div>
        </div>
      `
    }

    const bgrid = document.getElementById('bgrid')
    if (bgrid && typeof BADGES !== 'undefined') {
      let bHtml = ''
      BADGES.forEach((b) => {
        const has = S.badges && S.badges.includes(b.id)
        const bIcon = window.TrafficIcons ? window.TrafficIcons.svg('medal', 34) : ''
        bHtml += `
                    <div style="background:var(--card, #ffffff);padding:20px;border-radius:12px;border:2px solid ${has ? 'var(--accent, #d97706)' : 'var(--border, #cbd5e1)'};text-align:center;box-shadow:0 4px 15px rgba(0,0,0,0.05);filter:${has ? 'none' : 'grayscale(1)'};opacity:${has ? '1' : '0.5'};${has ? 'cursor:pointer;' : ''}" ${has ? `data-ui-action="show-cert" data-badge-id="${b.id}"` : ''}>
                        <div style="display:flex;justify-content:center;margin-bottom:10px;color:${has ? 'var(--accent, #d97706)' : 'var(--muted)'};">${bIcon}</div>
                        <div style="font-weight:700;margin-bottom:6px;color:var(--text, #0f172a);">${b.name}</div>
                        <div style="font-size:0.85rem;color:var(--muted, #475569);">${b.desc}</div>
                        ${has ? `<div style="margin-top:12px; font-size:0.75rem; color:var(--accent, #b45309); font-weight:bold; text-transform:uppercase;">Click to view Certificate</div>` : ''}
                    </div>
                `
      })
      bgrid.innerHTML = bHtml
    }
  },
  dlCert() {
    if (typeof html2pdf !== 'undefined') {
      const wrapper = document.getElementById('cert-wrapper')
      const crt = document.getElementById('cert')
      if (!crt || !crt.parentNode) {
        toast('Certificate not ready. Please wait a moment.', '#ff9500')
        return
      }

      const prevWrapperOverflow = wrapper.style.overflow
      const prevWrapperJustify = wrapper.style.justifyContent
      const prevWrapperMargin = wrapper.style.margin
      const prevCrtTransform = crt.style.transform
      const prevCrtTransformOrigin = crt.style.transformOrigin
      const prevCrtWidth = crt.style.width
      const prevCrtPageBreak = crt.style.pageBreakInside
      const prevCrtBreakInside = crt.style.breakInside

      const restoreStyles = () => {
        wrapper.style.overflow = prevWrapperOverflow
        wrapper.style.justifyContent = prevWrapperJustify
        wrapper.style.margin = prevWrapperMargin
        crt.style.transform = prevCrtTransform
        crt.style.transformOrigin = prevCrtTransformOrigin
        crt.style.width = prevCrtWidth
        crt.style.pageBreakInside = prevCrtPageBreak
        crt.style.breakInside = prevCrtBreakInside
      }
      wrapper.style.overflow = 'visible'
      wrapper.style.justifyContent = 'center'
      wrapper.style.margin = '0'
      crt.style.transform = 'none'
      crt.style.transformOrigin = 'top center'
      crt.style.width = '1056px'
      crt.style.pageBreakInside = 'avoid'
      crt.style.breakInside = 'avoid'
      html2pdf()
        .set({
          margin: [0, 0, 0, 0],
          filename: 'Traffic_Hero_Certificate.pdf',
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            logging: false,
            width: 1056,
            windowWidth: 1100,
            allowTaint: true
          },
          jsPDF: {
            unit: 'mm',
            format: 'a4',
            orientation: 'landscape',
            hotfixes: ['px_scaling']
          },
          pagebreak: { mode: ['avoid-all'] }
        })
        .from(crt)
        .save()
        .then(restoreStyles)
        .catch(restoreStyles)
    } else {
      alert('PDF library not loaded. Please ensure you have internet access.')
    }
  },

  showStart(opts = {}) {
    if (window.location.pathname.toLowerCase().includes('driving')) {
      window.location.href = 'Academy.html'
      return
    }
    this._syncUrl({ screen: 'start' }, opts)
    this.show('ss', { direction: 'back', instant: Boolean(opts.fromPopstate || opts.replace) })
    this._rain()
    

    let hasStarted = false;
    if (S.completed && S.completed.length > 0) {hasStarted = true;}
    if (S.started && Object.keys(S.started).length > 0) {hasStarted = true;}
    if (S.comp && Object.keys(S.comp).length > 0) {hasStarted = true;}
    
    const enterBtn = document.getElementById('enter-academy-btn');
    if (enterBtn) {
      if (hasStarted) {
        enterBtn.textContent = 'Continue Learning';
      } else {
        enterBtn.textContent = 'Browse All Lessons';
      }
    }

    if (!S.name || S.name === 'Traffic Hero') {
      setTimeout(() => this.showNamePrompt(), 1000)
    }
  },
  showNameDlg() {
    document.getElementById('name-dlg').classList.add('on')
    setTimeout(() => {
      const i = document.getElementById('name-input')
      if (i) {i.focus()}
    }, 200)
  },
  _rain() {
    const r = document.getElementById('rl')
    if (r && !r._b) {
      r._b = 1
      for (let i = 0; i < 30; i++) {
        const d = document.createElement('div')
        d.className = 'rd'
        d.style.left = Math.random() * 100 + '%'
        d.style.height = 50 + Math.random() * 50 + 'px'
        d.style.animationDuration = '.6' + Math.random() * 0.5 + 's'
        r.appendChild(d)
      }
    }
  },
  showLevels_old() {
    this.show('screen-levels', { direction: 'forward' })
    this._bldLvs()
  },
  _bldLvs() {
    const body = document.getElementById('lvbody')
    body.innerHTML = ''
    const done = Object.keys(S.comp).length
    document.getElementById('pchip').textContent = done + '/' + LVS.length + ' '
    const total = LVS.length
    const chunk = Math.ceil(total / 5)
    const secs = [
      { t: ' Fundamentals (Levels 1–' + Math.min(chunk, total) + ')', ids: LVS.slice(0, chunk).map(l => l.id) },
      { t: ' Signals & Discipline (Levels ' + (chunk + 1) + '–' + Math.min(chunk * 2, total) + ')', ids: LVS.slice(chunk, chunk * 2).map(l => l.id) },
      { t: ' Weather & Animals (Levels ' + (chunk * 2 + 1) + '–' + Math.min(chunk * 3, total) + ')', ids: LVS.slice(chunk * 2, chunk * 3).map(l => l.id) },
      { t: ' Challenges (Levels ' + (chunk * 3 + 1) + '–' + Math.min(chunk * 4, total) + ')', ids: LVS.slice(chunk * 3, chunk * 4).map(l => l.id) },
      { t: ' Grand Tests (Levels ' + (chunk * 4 + 1) + '–' + total + ')', ids: LVS.slice(chunk * 4).map(l => l.id) }
    ]
    secs.forEach((sec) => {
      const sh = document.createElement('div')
      sh.className = 'sec-hdr'
      sh.textContent = sec.t
      body.appendChild(sh)
      const tr = document.createElement('div')
      tr.className = 'lv-track'
      sec.ids.forEach((id) => {
        const lv = LVS.find((l) => l.id === id),
          idx = LVS.indexOf(lv)
        const isDone = (lvlId) => S.comp[lvlId]?.finalQuiz || (S.comp[lvlId] && S.comp[lvlId].score !== undefined && Object.keys(S.comp[lvlId]).length > 1)
        const un = idx === 0 || isDone(LVS[idx - 1].id)
        const cm = !!isDone(lv.id)
        const ip = !cm && un
        

        let levelProgress = 0
        if (cm) {levelProgress = 100}
        else if (ip && S.comp[lv.id]) {

          const subModules = ['intro', ...lv.hps.map((_, i) => 'rule' + i), 'law', 'theory', 'practical']
          let doneSubs = 0
          subModules.forEach(sm => {
            if (S.comp[lv.id] && S.comp[lv.id][sm]) {doneSubs++}
          })
          levelProgress = Math.round((doneSubs / subModules.length) * 100)
        }
        
        const c = document.createElement('div')
        c.className = 'lcard' + (cm ? ' done' : '') + (un ? '' : ' lk')
        c.style.setProperty('--level-progress', levelProgress + '%')
        c.innerHTML = `
          <div class="lbar" style="background: ${levelProgress >= 100 ? 'linear-gradient(90deg, var(--green), var(--teal))' : (levelProgress > 0 ? 'linear-gradient(90deg, var(--signal), var(--green))' : 'var(--border)')}; width: ${levelProgress}%"></div>
          <div class="lct">
            <div class="lico" style="background: ${levelProgress >= 100 ? 'var(--green)' : (levelProgress > 0 ? 'var(--signal)' : 'var(--muted)')}">
              ${window.TrafficIcons ? window.TrafficIcons.forLevel(lv) : ''}
            </div>
            <div class="lst" style="background: ${levelProgress >= 100 ? 'rgba(52, 211, 153, 0.15)' : (levelProgress > 0 ? 'rgba(242, 184, 75, 0.15)' : 'var(--hover)')}; color: ${levelProgress >= 100 ? 'var(--green)' : (levelProgress > 0 ? 'var(--signal)' : 'var(--muted)')}">
              ${window.TrafficIcons ? window.TrafficIcons.svg(levelProgress >= 100 ? 'check' : (levelProgress > 0 ? 'play' : 'lock'), 14) : (levelProgress >= 100 ? 'OK' : (levelProgress > 0 ? 'GO' : 'LK'))}
            </div>
          </div>
          <div class="lcard-body">
            <div class="lcard-header">
              <div class="lnum">Level ${lv.id}</div>
              <div class="lnm">${lv.name}</div>
            </div>
            <div class="ltg">${lv.ds || ''}</div>
            <div class="lcard-progress">
              <canvas class="level-progress-ring" width="64" height="64" data-progress="${levelProgress}"></canvas>
              <div class="lcard-status">
                <div class="lcard-status-label">${levelProgress >= 100 ? 'Completed' : (levelProgress > 0 ? levelProgress + '% Complete' : 'Locked')}</div>
                <div class="lcard-status-action">${un ? (cm ? ' Completed' : '▶ Start Module') : ' Complete Previous'}</div>
              </div>
            </div>
          </div>
        `
if (un) {
          c.onclick = () => {
            ui.showSyllabus(lv.id);
          }
        }
        tr.appendChild(c)
      })
      body.appendChild(tr)
    })
    

    setTimeout(() => {
      if (window.TrafficCharts) {
        document.querySelectorAll('.level-progress-ring').forEach(canvas => {
          const progress = parseFloat(canvas.dataset.progress) || 0
          window.TrafficCharts.createRadialProgress(canvas, progress, {
            strokeWidth: 4,
            fontSize: 14,
            subtitle: ''
          })
        })
      }
    }, 50)
  },
  showBriefing(lid, optsOrStep = {}) {
    const lv = (window.LVS || []).find((l) => l.id === lid)
    if (!lv) {
      if (typeof toast === 'function') toast('Lesson Not Found', '#ff3b30')
      return this.showLevels()
    }
    const opts = (optsOrStep && typeof optsOrStep === 'object') ? optsOrStep : { step: typeof optsOrStep === 'string' ? optsOrStep : null }
    this.cur = lv
    S.lastLevelId = lv.id
    S.lastScreen = 'briefing'
    const availModes = lv.modes || ['car']
    const preferred = S.vehicle === 'Bike' && availModes.includes('bike') ? 'bike'
      : S.vehicle === 'Car' && availModes.includes('car') ? 'car'
      : availModes[0]
    this.curMode = preferred
    const items = this._getSyllabusForMode(lv, 'learn')
    const initialStep = opts.step && items.some(it => it.id === opts.step) ? opts.step : 'intro'
    this._syncUrl({ screen: 'briefing', lv: lv.id, step: initialStep }, opts)
    const lblText = (lv.id === 99 || lv.id === 'custom' || lv.id === 'custom_downtown') ? 'Free Roam' : ('Lesson ' + lv.id)
    const bltEl = document.getElementById('blt')
    if (bltEl) bltEl.textContent = lblText
    const brLvlNum = document.getElementById('br-level-num')
    if (brLvlNum) brLvlNum.textContent = String(lv.id)
    const brLvlHeading = document.getElementById('br-level-heading')
    if (brLvlHeading) {
      brLvlHeading.innerHTML = (lv.id === 99 || lv.id === 'custom' || lv.id === 'custom_downtown')
        ? 'Free Roam <span id="br-level-num">' + lv.id + '</span>'
        : 'Lesson <span id="br-level-num">' + lv.id + '</span>'
    }
    const bvhEl = document.getElementById('bvh')
    if (bvhEl) {
      const vName = lv.veh || lv.v || (lv.modes && lv.modes[0]) || 'car'
      bvhEl.textContent = vName.charAt(0).toUpperCase() + vName.slice(1)
    }

    if (!S.streak) {S.streak = { current: 0, best: 0, lastDate: null }}

    const streakEl = document.getElementById('br-streak')
    if (streakEl) {
      const isActive = S.streak && S.streak.current > 0
      const flameSvg = window.TrafficIcons ? window.TrafficIcons.svg('flame', 13) : ''
      streakEl.innerHTML = flameSvg + ' <span>' + (S.streak.current || 0) + ' Day Streak</span>'
      streakEl.style.background = isActive
        ? 'linear-gradient(90deg, var(--signal), var(--accent))'
        : 'var(--hover, rgba(148,163,184,0.2))'
      streakEl.style.color = isActive ? '#0f172a' : 'var(--text)'
    }
    

    this._initModeTabs(lv)
    
    const isCompleted = S.comp && S.comp[lv.id] && (S.comp[lv.id].score > 0 || S.comp[lv.id].finalQuiz || S.comp[lv.id].completed || S.comp[lv.id] === true || (S.comp[lv.id].modes && Object.keys(S.comp[lv.id].modes).length > 0))

    const progFill = document.getElementById('br-prog-fill')
    const progLabel = document.getElementById('br-prog-label')
    if (progFill && progLabel) {
      if (isCompleted) {
        progFill.style.width = '100%'
        progLabel.textContent = '100% Complete (Mastered)'
      } else {
        const viewedCount = (S.sylViewed && S.sylViewed[lv.id]) ? S.sylViewed[lv.id].length : 0
        const pct = Math.min(90, Math.round((viewedCount / 4) * 100))
        progFill.style.width = pct + '%'
        progLabel.textContent = pct > 0 ? `${pct}% Complete` : '0% Complete'
      }
    }

    this._sylItems = items
    this._sylViewed = new Set((S.sylViewed && S.sylViewed[lv.id]) ? S.sylViewed[lv.id] : [])
    this._sylLv = lv
    this._lawLang = S.language === 'hi' ? 'hi' : 'en'
    const list = document.getElementById('br-syllabus')
    if (list) {
      list.innerHTML = ''
      items.forEach((it) => {
        const el = document.createElement('div')
        el.className = 'syl-item' + (isCompleted || this._sylViewed.has(it.id) ? ' syl-done' : '')
        el.id = 'syl-' + it.id
        el.innerHTML = `<div class="syl-ck" id="sylck-${it.id}"></div><div class="syl-info"><div class="syl-lbl">${it.icon} ${it.label}</div><div class="syl-sub">${it.sub}</div></div>`
        el.setAttribute('data-ui-action', 'sel-syl')
        el.setAttribute('data-syl-id', it.id)
        list.appendChild(el)
      })
    }
    const brL = document.querySelector('#screen-briefing .br-l')
    if (brL) {brL.classList.remove('syl-collapsed')}
    this._initialSylSelect = true
    this._selSyl(initialStep)
    this.show('screen-briefing', { direction: 'forward', instant: Boolean(opts.fromPopstate || opts.replace) })
  },
  _initModeTabs(lv) {
    const tabs = document.querySelectorAll('#br-mode-tabs .mode-tab')
    tabs.forEach(tab => {
      tab.onclick = () => {
        tabs.forEach(t => { t.classList.remove('active'); t.style.color = 'var(--muted)'; t.style.background = 'transparent' })
        tab.classList.add('active')
        tab.style.color = 'var(--text)'
        tab.style.background = 'var(--panel)'
        this._currentModeTab = tab.dataset.mode
        if (tab.dataset.mode === 'learn') {this._selSyl('intro')}
        else if (tab.dataset.mode === 'practice') {this._selSyl('practical')}
        else if (tab.dataset.mode === 'chaos') {this._selSyl('chaos')}
        else if (tab.dataset.mode === 'exam') {this._selSyl('exam')}
      }

      if (tab.dataset.mode === 'learn') {
        tab.classList.add('active')
        tab.style.color = 'var(--text)'
        tab.style.background = 'var(--panel)'
      }
    })
    this._currentModeTab = 'learn'
  },
  _updateBriefingForMode(lv, mode) {
    const config = window.COURSE?.getModeConfig?.(lv.id, mode.toUpperCase()) || {}
    const contentEl = document.getElementById('br-content')
    if (!contentEl) {return}
    
    const syllabusEl = document.getElementById('br-syllabus')
    const items = this._getSyllabusForMode(lv, mode)
    this._sylItems = items
    
    const isCompleted = S.comp && S.comp[lv.id] && (S.comp[lv.id].score > 0 || S.comp[lv.id].finalQuiz || S.comp[lv.id].completed || S.comp[lv.id] === true || (S.comp[lv.id].modes && Object.keys(S.comp[lv.id].modes).length > 0))
    this._sylViewed = new Set((S.sylViewed && S.sylViewed[lv.id]) ? S.sylViewed[lv.id] : [])
    this._sylLv = lv

    const progFill = document.getElementById('br-prog-fill')
    const progLabel = document.getElementById('br-prog-label')
    if (progFill && progLabel) {
      if (isCompleted) {
        progFill.style.width = '100%'
        progLabel.textContent = '100% Complete (Mastered)'
      } else {
        const viewedCount = this._sylViewed.size
        const pct = Math.min(90, Math.round((viewedCount / Math.max(1, items.length)) * 100))
        progFill.style.width = pct + '%'
        progLabel.textContent = pct > 0 ? `${pct}% Complete` : '0% Complete'
      }
    }

    if (syllabusEl) {
      syllabusEl.innerHTML = ''
      items.forEach((it) => {
        const el = document.createElement('div')
        el.className = 'syl-item' + (isCompleted || this._sylViewed.has(it.id) ? ' syl-done' : '')
        el.id = 'syl-' + it.id
        el.innerHTML = `<div class="syl-ck" id="sylck-${it.id}"></div><div class="syl-info"><div class="syl-lbl">${it.icon} ${it.label}</div><div class="syl-sub">${it.sub}</div></div>`
        el.onclick = () => this._selSyl(it.id)
        syllabusEl.appendChild(el)
      })
    }
    
    const firstUnviewed = items.find(it => !this._sylViewed.has(it.id))
    this._selSyl(firstUnviewed ? firstUnviewed.id : (items[0]?.id || 'intro'))
    
    this._renderRewardsPreview(lv, mode, config)
  },
  _getSyllabusForMode(lv, mode) {
    const ic = (name) => window.TrafficIcons ? window.TrafficIcons.svg(name, 15) : ''
    const base = [
      { id: 'intro', icon: ic('book'), label: 'Overview', sub: 'What You Will Learn' },
      ...lv.hps.map((hp, i) => ({ id: 'rule' + i, icon: ic('scale'), label: 'Key Rule ' + (i + 1), sub: hp.split(':')[0].trim() })),
      { id: 'law', icon: ic('shield'), label: 'Penalty & Law', sub: 'Traffic Act & Fine' },
      { id: 'theory', icon: ic('barChart'), label: 'Why It Matters', sub: 'Road Science & Braking' },
      { id: 'practical', icon: ic('target'), label: '2D Scenario & Drive', sub: 'Preview + 3D Test' },
      { id: 'chaos', icon: ic('alert'), label: 'Chaos Mode', sub: 'High-Density Stress Test' },
      { id: 'exam', icon: ic('check'), label: 'Quick Check', sub: `${window.COURSE?.MODE_CONFIG?.EXAM?.mcqCount || 5} MCQ Questions` }
    ]
    return base
  },
  _renderModuleChecklist(lv) {
    const moduleId = lv.module?.id || 1
    const progress = window.COURSE?.getModuleProgress?.(S) || []
    const mod = progress.find(p => p.module.id === moduleId)
    const container = document.getElementById('br-module-checklist')
    if (!container || !mod) {return}
    
    const modes = Object.keys(window.COURSE?.MODES || {})
    
    let html = '<div style="font-size:0.7rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:8px;">MODULE ' + moduleId + ' PROGRESS</div>'
    
    html += '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;">'
    mod.module.levels.forEach(l => {
      modes.forEach((mode, mi) => {
        const done = S.comp?.[l.id]?.modes?.[mode.toLowerCase()] || false
        const modeConfig = window.COURSE?.MODES?.[mode.toUpperCase()]
        const color = modeConfig?.color || '--signal'
        html += `<div style="background:var(--card);border:1px solid var(--border);border-radius:6px;padding:6px 4px;text-align:center;opacity:${done ? 1 : 0.4};transition:all 0.2s;" title="${modeConfig?.label || mode}: ${done ? 'Complete' : 'Incomplete'}">
          <div style="font-size:0.6rem;color:${done ? 'var(--green)' : 'var(--muted)'};font-weight:700;">${done ? 'OK' : (mi+1)}</div>
          <div style="font-size:0.55rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.02em;">${window.TrafficIcons && modeConfig?.icon ? window.TrafficIcons.resolve(modeConfig.icon, 13) : (modeConfig?.label || '')}</div>
        </div>`
      })
    })
    html += '</div>'
    container.innerHTML = html
  },
  _renderCampaignProgress(lv) {
    const campaignManager = window.game?.campaignManager
    if (!campaignManager || !window.getCampaignsForModule) {return}
    
    const campaigns = window.getCampaignsForModule(lv.module?.id || 1)
    if (!campaigns || campaigns.length === 0) {return}
    
    const campaign = campaigns[0]
    const progress = campaignManager.getCampaignProgress(campaign.id)
    if (!progress) {return}
    
    const container = document.getElementById('br-campaign-progress')
    if (!container) {return}
    
    const { campaign: c, completedCount, totalMissions, currentMission, unlocked, progressPercent } = progress
    
    if (!unlocked) {
      container.innerHTML = `
        <div style="padding:16px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);border-radius:12px;text-align:center;">
          <div style="display:flex;justify-content:center;margin-bottom:8px;color:#ef4444;">${window.TrafficIcons ? window.TrafficIcons.svg('lock', 22) : ''}</div>
          <div style="font-size:0.7rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:8px;">CAMPAIGN LOCKED</div>
          <div style="font-size:0.85rem;color:var(--text);">${c.prerequisite ? 'Complete ' + window.getCampaign(c.prerequisite)?.name + ' first' : 'Requirements not met'}</div>
        </div>
      `
      return
    }
    
    const missionsHtml = c.missions.map((m, i) => {
      const status = i < completedCount ? 'completed' : 
                     (currentMission && m.levelId === currentMission.levelId ? 'current' : 'pending')
      const statusIcon = window.TrafficIcons ? window.TrafficIcons.svg(status === 'completed' ? 'check' : status === 'current' ? 'play' : 'clock', 16) : ''
      const statusColor = status === 'completed' ? 'var(--green)' : status === 'current' ? 'var(--signal)' : 'var(--muted)'
      return `
        <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:var(--card);border:1px solid var(--border);border-radius:8px;margin-bottom:6px;transition:all 0.2s;">
          <div style="font-size:1.2rem;flex-shrink:0;">${statusIcon}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:0.85rem;font-weight:600;color:var(--text);">${m.title}</div>
            <div style="font-size:0.7rem;color:var(--muted);margin-top:2px;">${m.briefing}</div>
          </div>
          <div style="font-size:0.7rem;font-weight:700;color:${statusColor};text-transform:uppercase;letter-spacing:0.03em;">${status}</div>
        </div>
      `
    }).join('')
    
    container.innerHTML = `
      <div style="margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="display:flex;align-items:center;">${window.TrafficIcons ? window.TrafficIcons.resolve(c.icon, 28) : ""}</div>
            <div>
              <div style="font-size:0.7rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em;">CAMPAIGN</div>
              <div style="font-size:1.1rem;font-weight:800;color:var(--text);font-family:'Bebas Neue',sans-serif;letter-spacing:0.02em;">${c.name}</div>
            </div>
          </div>
          <div style="font-size:0.85rem;font-weight:700;color:var(--signal);">${Math.round(progressPercent)}%</div>
        </div>
        <div style="height:6px;background:rgba(255,255,255,0.08);border-radius:3px;overflow:hidden;">
          <div style="height:100%;width:${progressPercent}%;background:linear-gradient(90deg,var(--signal),var(--accent));border-radius:3px;transition:width 0.5s ease;"></div>
        </div>
        <div style="margin-top:16px;max-height:300px;overflow-y:auto;padding-right:8px;">
          ${missionsHtml}
        </div>
        ${progress.completed ? `
          <div style="margin-top:16px;padding:16px;background:rgba(255,213,74,0.15);border:1px solid rgba(255,213,74,0.4);border-radius:12px;text-align:center;">
            <div style="display:flex;justify-content:center;margin-bottom:8px;color:#ffd54a;">${window.TrafficIcons ? window.TrafficIcons.svg("trophy", 32) : ""}</div>
            <div style="font-size:1rem;font-weight:800;color:var(--signal);font-family:'Bebas Neue',sans-serif;">CAMPAIGN COMPLETE!</div>
            <div style="font-size:0.85rem;color:var(--muted);margin-top:4px;">Rewards: ${c.rewards.wallet?.toLocaleString()}₹ + ${c.rewards.xp?.toLocaleString()} XP + Badge</div>
          </div>
        ` : ''}
    `
  },
  _renderRewardsPreview(lv, mode, config) {
    const contentEl = document.getElementById('br-content')
    if (!contentEl) {return}
    
    const xp = config.xpBase || 0
    const streakBonus = config.streakBonus || 0
    const badge = config.badge
    const mysteryChance = 0.15
    

    const existingCard = contentEl.querySelector('.bc-card')
    if (existingCard && mode === 'practice') {
      const rewardsHtml = `
        <div style="margin-top:20px;padding:16px;background:var(--card);border:1px solid var(--border);border-radius:12px;">
          <div style="font-size:0.7rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:12px;display:flex;align-items:center;gap:8px;"> REWARDS PREVIEW</div>
          <div style="display:flex;gap:16px;flex-wrap:wrap;">
            <div style="flex:1;min-width:120px;padding:12px;background:rgba(94,212,245,0.1);border:1px solid rgba(94,212,245,0.3);border-radius:8px;text-align:center;">
              <div style="font-size:1.5rem;font-weight:800;color:var(--signal);font-family:'Lora',serif;">+${xp} XP</div>
              <div style="font-size:0.7rem;color:var(--muted);text-transform:uppercase;">Base Experience</div>
            </div>
            <div style="flex:1;min-width:120px;padding:12px;background:rgba(242,184,75,0.1);border:1px solid rgba(242,184,75,0.3);border-radius:8px;text-align:center;">
              <div style="font-size:1.5rem;font-weight:800;color:var(--accent);font-family:'Lora',serif;">+${streakBonus}</div>
              <div style="font-size:0.7rem;color:var(--muted);text-transform:uppercase;">Streak Bonus</div>
            </div>
            ${badge ? `<div style="flex:1;min-width:120px;padding:12px;background:rgba(204,155,255,0.1);border:1px solid rgba(204,155,255,0.3);border-radius:8px;text-align:center;">
              <div style="font-size:1.5rem;font-weight:800;color:var(--plasma);font-family:'Lora',serif;"></div>
              <div style="font-size:0.7rem;color:var(--muted);text-transform:uppercase;">Badge: ${badge}</div>
            </div>` : ''}
          </div>
          <div style="margin-top:12px;padding:10px;background:rgba(0,240,204,0.1);border:1px dashed rgba(0,240,204,0.3);border-radius:8px;font-size:0.7rem;color:var(--teal);text-align:center;">
             Mystery Reward Chance: ${Math.round(mysteryChance * 100)}% — Complete perfectly for a surprise!
          </div>
        </div>
      `
      existingCard.insertAdjacentHTML('beforeend', rewardsHtml)
    }
  },
  showCommitmentPledge(levelId) {
    const lv = LVS.find(l => l.id === levelId)
    if (!lv) {return}
    
    const modal = document.createElement('div')
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.8);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;'
    modal.innerHTML = `
      <div style="background:var(--card);border:1px solid var(--border);border-radius:16px;padding:24px;max-width:400px;width:100%;">
        <div style="text-align:center;margin-bottom:16px;">
          <div style="font-size:2.5rem;margin-bottom:8px;"></div>
          <h2 style="font-family:'Instrument Serif',serif;font-size:1.5rem;margin:0;">Commitment Pledge</h2>
          <p style="color:var(--muted);font-size:0.9rem;margin-top:8px;">Implementation intention: Plan your if-then strategy</p>
        </div>
        <div style="background:var(--void);border-radius:12px;padding:16px;margin-bottom:16px;">
          <div style="font-size:0.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:8px;">If I encounter a red signal...</div>
          <input type="text" id="pledge-if" value="I will stop completely and wait for green" style="width:100%;padding:10px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:0.9rem;margin-bottom:12px;">
          <div style="font-size:0.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:8px;">Then I will...</div>
          <input type="text" id="pledge-then" value="Not creep forward or rush through" style="width:100%;padding:10px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:0.9rem;">
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" style="flex:1;background:var(--signal);color:#000;font-weight:700;" data-ui-action="save-pledge" data-lid="${levelId}">Save Pledge</button>
          <button type="button" class="btn btn-s" style="flex:1;" data-ui-action="close-modal">Cancel</button>
        </div>
      </div>
    `
    modal.className = 'modal'
    document.body.appendChild(modal)
  },
  savePledge(levelId, ifStatement, thenStatement) {
    if (!S.pledges) {S.pledges = {}}
    S.pledges[levelId] = { if: ifStatement, then: thenStatement, created: Date.now() }
    save()
    toast('Pledge saved! Your if-then plan is set.', '#5ED4F5')

    const lv = LVS.find(l => l.id === levelId)
    if (lv) {this._renderPledgeCard(lv)}
  },
  _renderPledgeCard(lv) {
    const container = document.getElementById('br-pledge')
    if (!container) {return}
    const hasPledge = S.pledges && S.pledges[lv.id]
    const shieldIcon = window.TrafficIcons ? window.TrafficIcons.svg('shield', 20) : ''
    container.style.display = 'block'
    if (hasPledge) {
      const pledge = S.pledges[lv.id]
      container.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;padding:12px 16px;background:rgba(52,211,153,0.08);border:1px solid rgba(52,211,153,0.25);border-radius:12px;">
          <div style="color:var(--green);display:flex;">${shieldIcon}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:0.8rem;font-weight:700;color:var(--green);">Pledge Active</div>
            <div style="font-size:0.75rem;color:var(--muted);margin-top:2px;">If ${pledge.if || 'red signal'} &rarr; Then ${pledge.then || 'stop'}</div>
          </div>
          <button type="button" class="btn btn-s" style="padding:6px 14px;font-size:0.7rem;border:1px solid var(--border);background:var(--card);color:var(--text);border-radius:8px;cursor:pointer;flex-shrink:0;" data-ui-action="show-pledge" data-lid="${lv.id}">Edit</button>
        </div>`
    } else {
      container.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;padding:12px 16px;background:linear-gradient(135deg,rgba(94,212,245,0.08),rgba(242,184,75,0.08));border:1px solid rgba(242,184,75,0.2);border-radius:12px;">
          <div style="color:var(--signal);display:flex;">${shieldIcon}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:0.85rem;font-weight:700;color:var(--text);">Commitment Pledge</div>
            <div style="font-size:0.72rem;color:var(--muted);margin-top:2px;">Set a simple rule-of-thumb before driving</div>
          </div>
          <button type="button" class="btn pulse-btn" style="padding:8px 18px;font-size:0.75rem;background:linear-gradient(90deg,var(--signal),var(--accent));color:#000;font-weight:700;border:none;border-radius:8px;cursor:pointer;flex-shrink:0;white-space:nowrap;box-shadow:0 4px 15px rgba(242,184,75,0.3);" data-ui-action="show-pledge" data-lid="${lv.id}">+ Make Pledge</button>
        </div>`
    }
  },
  _selSyl(id) {
    const lv = this._sylLv,
      items = this._sylItems
    if (!lv) {return}


    if (id === 'pledge') {
      document.querySelectorAll('.syl-item').forEach((el) => el.classList.remove('syl-active'))
      const el = document.getElementById('syl-' + id)
      if (el) {el.classList.add('syl-active')}
      this.showCommitmentPledge(lv.id)
      if (!this._sylViewed.has(id)) {
        this._sylViewed.add(id)
        if (!S.sylViewed) {S.sylViewed = {}}
        if (!S.sylViewed[lv.id]) {S.sylViewed[lv.id] = []}
        if (!S.sylViewed[lv.id].includes(id)) {
          S.sylViewed[lv.id].push(id)
        }
        if (typeof save === 'function') {save()}
        const sylEl = document.getElementById('syl-' + id)
        if (sylEl) {sylEl.classList.add('syl-done')}
      }
      const pct = Math.round((this._sylViewed.size / items.length) * 100)
      const progFill = document.getElementById('br-prog-fill')
      const progLabel = document.getElementById('br-prog-label')
      if (progFill) {progFill.style.width = pct + '%'}
      if (progLabel) {progLabel.textContent = pct + '%'}
      return
    }

    this._disposeBriefingScene()
    ui.curMode = ui.curMode || (lv.modes ? lv.modes[0] : 'car')
    this._syncUrl({ screen: 'briefing', lv: lv.id, step: id }, { replace: true })
    document.querySelectorAll('.syl-item').forEach((el) => el.classList.remove('syl-active'))
    const el = document.getElementById('syl-' + id)
    if (el) {el.classList.add('syl-active')}
    if (!this._sylViewed.has(id)) {
      this._sylViewed.add(id)
      

      if (!S.sylViewed) {S.sylViewed = {}}
      if (!S.sylViewed[lv.id]) {S.sylViewed[lv.id] = []}
      if (!S.sylViewed[lv.id].includes(id)) {
        S.sylViewed[lv.id].push(id)
      }
      
      if (!S.started) {S.started = {}}
      S.started[lv.id] = true


      // Reading the syllabus records S.sylViewed only. It must NOT write S.comp.
      //
      // This used to grant `score: 100, finalQuiz: true, modes.learn` as soon as
      // every topic was opened (or as soon as `practical`/`exam` was opened), so
      // simply browsing a briefing completed the lesson at a perfect score. That
      // fed Object.keys(S.comp).length, the dashboard's /N counters, the
      // level_10/20/30/40 badges and eventually certificate eligibility.
      //
      // Completion is earned in exactly two places:
      //   - ui._fq() / ui.showResults()  (quiz + driving result)
      //   - game_core.completeLevel()     (3D run)
      // Both write a real score. Syllabus browsing is not completion.
      const allViewed = items.every(it => S.sylViewed[lv.id].includes(it.id))
      if (allViewed && !S.sylViewedAll) {S.sylViewedAll = {}}
      if (allViewed) {S.sylViewedAll[lv.id] = true}

      if (typeof save === 'function') {save()}

      const sylEl = document.getElementById('syl-' + id)
      if (sylEl) {sylEl.classList.add('syl-done')}
    }
    

    const pct = Math.round((this._sylViewed.size / items.length) * 100)
    const progFill = document.getElementById('br-prog-fill')
    const progLabel = document.getElementById('br-prog-label')
    if (progFill) {progFill.style.width = pct + '%'}
    if (progLabel) {progLabel.textContent = pct + '%'}

    const c = document.getElementById('br-content')
    c.innerHTML = ''
    const brR = document.querySelector('#screen-briefing .br-r')
    if (brR) {brR.scrollTop = 0}
    const brScreen = document.getElementById('screen-briefing')
    if (brScreen && window.innerWidth > 900) {brScreen.scrollTop = 0}

    const activeStep = items.find(it => it.id === id)
    const toggleLbl = document.getElementById('br-syl-toggle-label')
    const toggleBtn = document.getElementById('br-syl-toggle-btn')
    if (toggleLbl && activeStep) {
      const idx = items.indexOf(activeStep) + 1
      toggleLbl.textContent = `Step ${idx}/${items.length}: ${activeStep.label}`
    }
    if (window.innerWidth <= 900 && !this._initialSylSelect) {
      const brL = document.querySelector('#screen-briefing .br-l')
      if (brL) {
        brL.classList.add('syl-collapsed')
        if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false')
      }
      if (brR) {
        requestAnimationFrame(() => brR.scrollIntoView({ behavior: 'smooth', block: 'start' }))
      }
    }
    this._initialSylSelect = false
    const card = document.createElement('div')
    card.className = 'bc-card'

    // Add Top Breadcrumb Bar for clear orientation
    const topicHeaderHTML = this._renderTopicHeader(lv, id, items)

    if (id === 'intro') {
      const curriculumRows = items.filter(it => it.id !== 'intro').map((it, idx) => {
        const isDone = this._sylViewed && this._sylViewed.has(it.id)
        const checkSvg = window.TrafficIcons ? window.TrafficIcons.svg('check', 13) : ''
        return `
          <div class="syl-curriculum-row" data-ui-action="sel-syl" data-syl-id="${it.id}">
            <div style="display:flex; align-items:center; min-width:0; flex:1;">
              <span class="syl-cur-num">${String(idx + 1).padStart(2, '0')}</span>
              <div class="syl-cur-info">
                <div class="syl-cur-title">${it.icon} ${it.label}</div>
                <div class="syl-cur-desc">${it.sub}</div>
              </div>
            </div>
            <div class="syl-cur-btn">
              ${isDone ? '<span style="color:#10b981;display:inline-flex;align-items:center;gap:4px;">' + checkSvg + ' Viewed</span>' : '<span>Start &rarr;</span>'}
            </div>
          </div>
        `
      }).join('')

      card.innerHTML = `
        ${topicHeaderHTML}
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <div class="bc-ttl" style="margin:0;">Lesson Overview</div>
          <span class="bc-level-pill">Lesson ${lv.id}</span>
        </div>
        <div class="bc-hero-title">${lv.name}</div>
        <div class="bc-hero-desc">${lv.ds}</div>
        
        <div class="stat-row" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:12px; margin-bottom:24px;">
          <div class="stat-box">
            <div class="stat-val" style="color:var(--signal);">${lv.hps.length}</div>
            <div class="stat-lbl">Key Rules</div>
          </div>
          <div class="stat-box bc-stat-penalty">
            <div class="stat-val" style="color:var(--red);">${lv.law?.fine || '₹1,000'}</div>
            <div class="stat-lbl">Max Penalty</div>
          </div>
          <div class="stat-box bc-stat-bounty">
            <div class="stat-val" style="color:var(--green);">+₹2,000</div>
            <div class="stat-lbl">Safe Drive Bonus</div>
          </div>
        </div>

        <div class="bc-toc-title">
          <span>Lesson Steps</span>
          <span style="font-size:0.75rem; color:var(--muted); font-weight:500;">(Select any step below or click Next)</span>
        </div>
        <div class="syl-curriculum-index">
          ${curriculumRows}
        </div>

        ${this._renderCardFooter(lv, id, items)}
      `
    } else if (id.startsWith('rule')) {
      const idx = parseInt(id.replace('rule', ''))
      const hp = lv.hps[idx]
      let hpTitle = hp,
        hpDesc = ''
      if (hp.includes(':')) {
        const parts = hp.split(':')
        hpTitle = parts[0]
        hpDesc = parts.slice(1).join(':').trim()
      }
      const meta = this._getScenarioMeta(lv)
      const checkIco = window.TrafficIcons ? window.TrafficIcons.svg('check', 15) : ''
      const alertIco = window.TrafficIcons ? window.TrafficIcons.svg('alert', 15) : ''
      const compassIco = window.TrafficIcons ? window.TrafficIcons.svg('compass', 15) : ''
      card.innerHTML = `
        ${topicHeaderHTML}
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:8px;">
          <div class="bc-ttl" style="margin:0;">Key Driving Rule</div>
          <span class="bc-rule-pill">Rule ${idx + 1} of ${lv.hps.length}</span>
        </div>
        
        <div class="bc-surface-panel">
          <div class="bc-rule-txt" style="margin-bottom:12px;color:var(--text);">${hpTitle}</div>
          ${hpDesc ? `<div class="bc-rule-note">${hpDesc}</div>` : `<div class="bc-rule-note">Apply this standard on ${meta.location || 'Mumbai city roads'} while maintaining your ${meta.speedLimit || 40} km/h safe corridor limit.</div>`}
        </div>

        <div class="bc-rule-grid">
          <div class="bc-rule-do">
            <div class="bc-rule-box-hdr do">${checkIco} Safe Practice</div>
            <div class="bc-rule-box-body">Hold a 2-second safety buffer, check mirrors and blind spots 3 seconds before shifting lanes, and signal every maneuver early.</div>
          </div>
          <div class="bc-rule-avoid">
            <div class="bc-rule-box-hdr avoid">${alertIco} Common Violation</div>
            <div class="bc-rule-box-body">${lv.law?.off || 'Lane or signal non-compliance'}${lv.law?.fine ? ' (' + lv.law.fine + ' penalty under ' + (lv.law.sec || 'MV Act') + ')' : ''}.</div>
          </div>
        </div>

        <div class="bc-rule-context-bar">
          <div class="bc-rule-ctx-left">
            ${compassIco}
            <span><strong>Field Context:</strong> ${(() => {
              const parts = []
              const loc = (meta.location || 'Mumbai').trim()
              const cond = (meta.conditionText || 'Daylight Dry Road').trim()
              const speed = `Speed Limit ${meta.speedLimit || 40} km/h`
              parts.push(loc)
              cond.split(/\s*[·•]\s*/).forEach(seg => {
                const s = seg.trim()
                if (s && !parts.some(p => p.toLowerCase() === s.toLowerCase())) parts.push(s)
              })
              if (!parts.some(p => /speed limit/i.test(p))) parts.push(speed)
              return parts.join(' &middot; ')
            })()}</span>
          </div>
          <button type="button" class="bc-rule-preview-btn" data-ui-action="sel-syl" data-syl-id="practical">Preview 2D Scenario &rarr;</button>
        </div>
        
        ${this._renderCardFooter(lv, id, items)}
      `
    } else if (id === 'law') {
      const lawEn = lv.law
      const lawHi = { sec: lv.law.secHi || lv.law.sec, fine: lv.law.fineHi || lv.law.fine, off: lv.law.offHi || lv.law.off }
      this._lawLang = this._lawLang || (S.language === 'hi' ? 'hi' : 'en')
      const d = this._lawLang === 'hi' ? lawHi : lawEn
      const langLabel = this._lawLang === 'hi' ? 'English' : 'हिन्दी'
      const globeSvg = window.TrafficIcons ? window.TrafficIcons.svg('globe', 14) : ''
      card.innerHTML = `
        ${topicHeaderHTML}
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px;">
          <div class="bc-ttl" style="margin:0;">Penalty &amp; Traffic Law</div>
          <button type="button" class="btn btn-s" data-ui-action="toggle-law-lang" style="font-size:0.8rem; padding:6px 14px; border-radius:20px; display:inline-flex; align-items:center; gap:6px;">${globeSvg} ${langLabel}</button>
        </div>

        <div class="bc-law-box">
          <div style="font-size:0.75rem; font-weight:700; color:var(--signal); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:6px;">Motor Vehicles Act Section</div>
          <div style="font-size:1.35rem; font-weight:800; color:var(--text); font-family:monospace; letter-spacing:0.02em; margin-bottom:8px;">${d.sec}</div>
          <div style="font-size:1.02rem; color:var(--ink); line-height:1.5;">${d.off}</div>
        </div>

        <div class="fr bc-fine-box">
          <div>
            <div style="font-size:0.75rem; font-weight:700; color:var(--red); text-transform:uppercase; letter-spacing:0.05em;">Fine / Penalty</div>
            <div style="font-size:0.82rem; color:var(--muted); margin-top:2px;">Applies via traffic enforcement &amp; camera challans</div>
          </div>
          <div style="font-size:1.8rem; font-weight:800; color:var(--red); font-family:'Lora',serif;">${d.fine}</div>
        </div>

        ${this._renderCardFooter(lv, id, items)}
      `
    } else if (id === 'theory') {
      const bracket = this.getAgeBracket()
      const isYoung = bracket === 'child' || bracket === 'teen'
      this._theoryLang = this._theoryLang || (S.language === 'hi' ? 'hi' : 'en')
      const theoryLabel = isYoung ? 'Simple Road Guide' : 'Road Science & Stopping Margin'
      const theoryHint = isYoung ? '<div style="font-size:0.8rem; color:var(--signal); margin-bottom:12px; font-weight:600;">Plain-language guide for new drivers</div>' : ''
      const langLabel = this._theoryLang === 'hi' ? 'English' : 'हिन्दी'
      const globeSvg = window.TrafficIcons ? window.TrafficIcons.svg('globe', 14) : ''

      let theoryContent = lv.theory || ''
      if (this._theoryLang === 'hi' && lv.theoryHi) {
        theoryContent = lv.theoryHi
      }

      card.innerHTML = `
        ${topicHeaderHTML}
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px;">
          <div class="bc-ttl" style="margin:0;">${theoryLabel}</div>
          <button type="button" class="btn btn-s" data-ui-action="toggle-theory-lang" style="font-size:0.8rem; padding:6px 14px; border-radius:20px; display:inline-flex; align-items:center; gap:6px;">${globeSvg} ${langLabel}</button>
        </div>
        ${theoryHint}
        <div class="dw">${this._diag(lv.id)}</div>
        <div class="theory-rich-content">
          ${theoryContent}
        </div>
        ${this._renderCardFooter(lv, id, items)}
      `
    } else if (id === 'practical') {
      const availModes = lv.modes || ['car']
      const preferredMode = this.curMode || availModes[0]
      const isPedMode = preferredMode === 'pedestrian'
      const isBikeMode = preferredMode === 'bike'
      const ic = (name, sz) => window.TrafficIcons ? window.TrafficIcons.svg(name, sz || 20) : ''

      // Playable Role Buttons (zero inline onclick)
      const btnsHTML = availModes
        .map((m) => {
          const iconNames = { car: 'car', bike: 'bike', auto: 'car', truck: 'truck', bus: 'bus', pedestrian: 'pedestrian' }
          const labels = { car: 'Vehicle Driver', bike: 'Two-Wheeler / Bike', pedestrian: 'Pedestrian', auto: 'Auto-Rickshaw', truck: 'Heavy Truck', bus: 'BEST Bus' }
          const isPreferred = m === preferredMode
          return `<button type="button" class="btn br-role-btn ${isPreferred ? 'active' : ''}" data-mode="${m}" data-ui-action="select-mode">
            <span class="br-role-ico">${ic(iconNames[m] || 'car', 22)}</span>
            <span style="font-size:0.82rem; font-weight:700;">${labels[m] || m}</span>
            <span style="font-size:0.68rem; opacity:0.85; text-transform:uppercase; letter-spacing:0.5px;">${isPreferred ? 'Selected' : 'Select'}</span>
          </button>`
        })
        .join('')

      // Dynamic Controls based on chosen role
      let controlsHTML = ''
      if (isPedMode) {
        controlsHTML = `
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
             <div style="display:flex; gap:4px;"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div>
             <span style="font-size:0.85rem; color:var(--muted);">Walk</span>
             <kbd>SHIFT</kbd>
             <span style="font-size:0.85rem; color:var(--muted);">Sprint</span>
             <kbd>SPACE</kbd>
             <span style="font-size:0.85rem; color:var(--muted);">Look / Cross</span>
          </div>`
      } else if (isBikeMode) {
        controlsHTML = `
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
             <div style="display:flex; gap:4px;"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div>
             <span style="font-size:0.85rem; color:var(--muted);">Steer</span>
             <kbd>SPACE</kbd>
             <span style="font-size:0.85rem; color:var(--muted);">Brake</span>
             <kbd>F</kbd>
             <span style="font-size:0.85rem; color:var(--muted);">Mount</span>
          </div>`
      } else {
        controlsHTML = `
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
             <div style="display:flex; gap:4px;"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div>
             <span style="font-size:0.85rem; color:var(--muted);">Drive</span>
             <kbd>SPACE</kbd>
             <span style="font-size:0.85rem; color:var(--muted);">Brake</span>
             <kbd>F</kbd>
             <span style="font-size:0.85rem; color:var(--muted);">Enter</span>
          </div>`
      }

      // Vehicle selection box or Pedestrian summary box
      let roleDetailHTML = ''
      if (isPedMode) {
        roleDetailHTML = `
          <div class="bc-surface-panel" style="display:flex; align-items:center; gap:16px;">
            <div style="color:var(--accent);display:flex;">${ic('pedestrian', 32)}</div>
            <div style="flex:1;">
              <div style="font-size:0.95rem; font-weight:700; color:var(--accent);">Pedestrian Mode Active</div>
              <div style="font-size:0.85rem; color:var(--ink); margin-top:3px; line-height:1.4;">Complete this route on foot. Use footpaths, check both directions before crossing, and follow pedestrian signals.</div>
            </div>
          </div>`
      } else if (isBikeMode) {
        const twoWheelers = [
          { id: 'bike', name: 'Motorcycle', iconName: 'bike' },
          { id: 'cycle', name: 'Bicycle', iconName: 'bike' }
        ]
        const currentVeh = (S.vehicle || 'bike').toLowerCase()
        const selectedId = (currentVeh === 'cycle' || currentVeh === 'bicycle') ? 'cycle' : 'bike'

        roleDetailHTML = `
          <div class="bc-surface-panel">
             <div style="font-size:0.8rem; color:var(--muted); text-transform:uppercase; font-weight:700; margin-bottom:12px;">Choose Two-Wheeler</div>
             <div id="br-vehicle-list" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:12px;">
               ${twoWheelers.map(v => {
                 const sel = selectedId === v.id
                 const rec = window.COURSE?.getRecommendedVehicle?.(lv.id) === v.id
                 return `<div class="br-veh-card ${sel ? 'selected' : ''}" data-ui-action="select-vehicle" data-veh-id="${v.id}">
                   <div style="display:flex;justify-content:center;color:${sel ? 'var(--accent)' : 'var(--text)'};">${ic(v.iconName, 26)}</div>
                   <div style="font-size:0.9rem;font-weight:700;color:var(--text);margin-top:6px;">${v.name}</div>
                   ${rec ? '<div style="font-size:0.65rem;color:var(--signal);font-weight:700;margin-top:3px;">Recommended</div>' : ''}
                   ${sel ? '<div style="font-size:0.65rem;color:var(--accent);font-weight:700;margin-top:3px;">Selected</div>' : ''}
                 </div>`
               }).join('')}
             </div>
          </div>`
      } else {
        const fourWheelers = [
          { id: 'car', name: 'Sedan', iconName: 'car' },
          { id: 'supercar_white', name: 'White Supercar', iconName: 'car' },
          { id: 'sports_cyan', name: 'Cyan Sports GT', iconName: 'car' },
          { id: 'bus_green', name: 'City Green Bus', iconName: 'bus' },
          { id: 'taxi', name: 'Kaali-Peeli', iconName: 'car' },
          { id: 'auto', name: 'Auto-Rickshaw', iconName: 'car' },
          { id: 'bus', name: 'BEST Bus', iconName: 'bus' },
          { id: 'truck', name: 'Heavy Truck', iconName: 'truck' },
          { id: 'ambulance', name: 'Ambulance', iconName: 'ambulance' },
          { id: 'police', name: 'Police Jeep', iconName: 'shield' }
        ]
        const currentVeh = (S.vehicle || 'car').toLowerCase()
        const isBikeVeh = currentVeh === 'bike' || currentVeh === 'cycle' || currentVeh === 'bicycle' || currentVeh === 'motorcycle'
        const effectiveVeh = isBikeVeh ? 'car' : currentVeh

        roleDetailHTML = `
          <div class="bc-surface-panel">
             <div style="font-size:0.8rem; color:var(--muted); text-transform:uppercase; font-weight:700; margin-bottom:12px;">Choose 4-Wheeler / Commercial Vehicle</div>
             <div id="br-vehicle-list" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(115px, 1fr)); gap:10px;">
               ${fourWheelers.map(v => {
                 const sel = effectiveVeh === v.name?.toLowerCase() || effectiveVeh === v.id
                 const rec = window.COURSE?.getRecommendedVehicle?.(lv.id) === v.id
                 return `<div class="br-veh-card ${sel ? 'selected' : ''}" data-ui-action="select-vehicle" data-veh-id="${v.id}">
                   <div style="display:flex;justify-content:center;color:${sel ? 'var(--accent)' : 'var(--text)'};">${ic(v.iconName, 22)}</div>
                   <div style="font-size:0.82rem;font-weight:700;color:var(--text);margin-top:6px;">${v.name || v.id}</div>
                   ${rec ? '<div style="font-size:0.62rem;color:var(--signal);font-weight:700;margin-top:3px;">Recommended</div>' : ''}
                   ${sel ? '<div style="font-size:0.62rem;color:var(--accent);font-weight:700;margin-top:3px;">Selected</div>' : ''}
                 </div>`
               }).join('')}
             </div>
          </div>`
      }

      const finalBtnLabel = isPedMode ? 'Start Pedestrian Run &rarr;' : (isBikeMode ? 'Start Bike Ride &rarr;' : 'Start 3D Driving Test &rarr;')
      const finalBtn = `<button type="button" class="btn btn-p" data-ui-action="dispatch-start" data-mode="${preferredMode}">${finalBtnLabel}</button>`
      const levelIconSvg = window.TrafficIcons ? window.TrafficIcons.forLevel(lv) : ''

      card.innerHTML = `
      ${topicHeaderHTML}
      <div class="bc-ttl">2D Scenario &amp; 3D Launch</div>
      <div style="display:flex; flex-direction:column; gap:16px; margin-bottom: 20px;">
        
        <div class="pract-banner bc-surface-panel" style="display:flex; align-items:center; gap:16px;">
          <div class="pract-icon-big" style="color:var(--accent);display:flex;align-items:center;justify-content:center;width:50px;height:50px;border-radius:12px;background:rgba(217,119,6,0.12);">${levelIconSvg}</div>
          <div style="flex:1;">
            <div style="font-size:1.3rem;font-family:var(--serif,'Lora',serif);font-weight:700; color:var(--text);">${lv.name}</div>
            <div style="font-size:0.92rem;color:var(--muted);line-height:1.45;margin-top:4px;">${lv.pract}</div>
          </div>
        </div>

        <div style="position:relative; width:100%; border-radius:20px; overflow:hidden; border:1px solid var(--border); background:#080d1a;">
          ${this._simAnim(lv)}
        </div>
        
        <div style="display:flex; flex-wrap:wrap; gap:16px;">
          <div class="bc-surface-panel" style="flex:1.2; min-width:260px;">
            <div style="color:var(--muted); font-size:0.8rem; font-weight:700; text-transform:uppercase; margin-bottom:12px;">Drive Controls</div>
            ${controlsHTML}
          </div>
          
          <div class="bc-surface-panel" style="flex:1; min-width:240px; display:flex; justify-content:space-between; align-items:center; gap:12px;">
            <div>
              <div style="font-size:0.75rem; color:var(--muted); text-transform:uppercase; font-weight:700; margin-bottom:4px;">Rule Violation</div>
              <div style="font-size:0.95rem; color:var(--text); font-weight:600;">${lv.law.off}</div>
            </div>
            <div style="text-align:right; border-left:1px solid var(--border); padding-left:16px;">
              <div style="font-size:0.75rem; color:var(--muted); text-transform:uppercase; font-weight:700; margin-bottom:4px;">Fine</div>
              <div style="font-size:1.3rem; color:var(--red); font-weight:800; line-height:1;">${lv.law.fine}</div>
            </div>
          </div>
        </div>

        <div class="bc-surface-panel">
           <div style="font-size:0.8rem; color:var(--muted); text-transform:uppercase; font-weight:700; margin-bottom:12px;">Playable Role / Mode</div>
           <div style="display:flex; gap:10px; flex-wrap:wrap;">${btnsHTML}</div>
        </div>

        ${roleDetailHTML}
        
        <div style="font-size:0.84rem;color:var(--text); background:rgba(217,119,6,0.1); padding:12px 18px; border-radius:10px; border-left:3px solid var(--accent); line-height:1.45;">
          <strong>Pass Goal:</strong> Complete the route without traffic violations or collisions to unlock the next lesson.
        </div>
      </div>
      
      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border); padding-top:16px;">
        <button type="button" class="btn btn-s" data-ui-action="sel-syl" data-syl-id="theory">&larr; Prev</button>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px;">
          <div style="font-size:0.75rem; color:var(--muted);">Ready to drive?</div>
          ${finalBtn}
        </div>
      </div>`
    } else if (id === 'chaos') {
      const chaosVehicles = (window.COURSE?.VEHICLES || [{ id: 'car', name: 'Sedan' }]).map(v => {
        const sel = v.id === (S.vehicle?.toLowerCase() || 'car')
        return `<div class="br-veh-card ${sel ? 'selected' : ''}" style="flex:1;min-width:95px;" data-ui-action="select-vehicle" data-veh-id="${v.id}">
          <div style="font-size:0.82rem;font-weight:700;color:var(--text);">${v.name}</div>
        </div>`
      }).join('')
      const chaosBtn = `<button type="button" class="btn" style="background:linear-gradient(90deg, #ef4444, #f59e0b); color:#fff; font-weight:bold; padding:12px 24px; border-radius:12px; font-size:0.95rem; border:none; cursor:pointer;" data-ui-action="dispatch-start" data-mode="chaos">Launch Chaos Run &rarr;</button>`
      card.innerHTML = `
      ${topicHeaderHTML}
      <div class="bc-ttl" style="color:var(--red);">Chaos Mode &mdash; Peak Traffic Stress Test</div>
      <div style="display:flex; flex-direction:column; gap:16px; margin-bottom: 20px;">
        <div class="pract-banner bc-surface-panel" style="border-color:rgba(239,68,68,0.35);">
          <div style="font-size:1.3rem;font-family:var(--serif,'Lora',serif);font-weight:700; color:var(--red);">Adaptive Stress Simulation</div>
          <div style="font-size:0.95rem;color:var(--text);line-height:1.45;margin-top:4px;">Test your reflexes under heavy Mumbai conditions: weaving rickshaws, wet monsoon braking, and emergency yields.</div>
        </div>

        <div class="bc-surface-panel">
           <div style="font-size:0.8rem; color:var(--muted); text-transform:uppercase; font-weight:700; margin-bottom:12px;">Select Vehicle for Chaos Run</div>
           <div id="br-vehicle-list" style="display:flex; gap:8px; flex-wrap:wrap;">
             ${chaosVehicles}
           </div>
        </div>
      </div>
      
      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border); padding-top:16px;">
        <button type="button" class="btn btn-s" data-ui-action="sel-syl" data-syl-id="practical">&larr; Practical</button>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px;">
          <div style="font-size:0.75rem; color:var(--muted);">2x XP Multiplier Active</div>
          ${chaosBtn}
        </div>
      </div>`
    } else if (id === 'exam') {
      const examBtn = `<button type="button" class="btn btn-p" data-ui-action="show-quiz" data-quiz-mode="exam">Start Quick Check &rarr;</button>`
      card.innerHTML = `
      ${topicHeaderHTML}
      <div class="bc-ttl">Lesson Assessment &amp; Quick Check</div>
      <div style="display:flex; flex-direction:column; gap:16px; margin-bottom: 20px;">
        <div class="pract-banner bc-surface-panel">
          <div style="font-size:1.3rem;font-family:var(--serif,'Lora',serif);font-weight:700; color:var(--text);">Traffic Rule Assessment</div>
          <div style="font-size:0.95rem;color:var(--muted);line-height:1.45;margin-top:4px;">Answer 5 short scenario questions covering "${lv.name}".</div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px;">
          <div class="bc-surface-panel" style="text-align:center;">
            <div style="font-size:1.8rem; font-weight:800; color:var(--signal);">5</div>
            <div style="font-size:0.75rem; color:var(--muted); text-transform:uppercase;">Questions</div>
          </div>
          <div class="bc-surface-panel" style="text-align:center;">
            <div style="font-size:1.8rem; font-weight:800; color:var(--green);">80%</div>
            <div style="font-size:0.75rem; color:var(--muted); text-transform:uppercase;">Pass Score</div>
          </div>
          <div class="bc-surface-panel" style="text-align:center;">
            <div style="font-size:1.8rem; font-weight:800; color:var(--accent);">+₹2,500</div>
            <div style="font-size:0.75rem; color:var(--muted); text-transform:uppercase;">Bonus</div>
          </div>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border); padding-top:16px;">
        <button type="button" class="btn btn-s" data-ui-action="sel-syl" data-syl-id="chaos">&larr; Chaos Mode</button>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px;">
          <div style="font-size:0.75rem; color:var(--muted);">Counts toward certification</div>
          ${examBtn}
        </div>
      </div>`
    }
    c.appendChild(card)
    if (id === 'practical') {
      requestAnimationFrame(() => this._initBriefingArt(lv))
    }
    if (window.innerWidth <= 860 && id !== 'intro') {
      setTimeout(() => {
        c.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 50)
    }
  },
  _renderTopicHeader(lv, currentId, items) {
    const currentIndex = items.findIndex(it => it.id === currentId)
    const currentItem = items[currentIndex] || items[0]
    return `
      <div class="syl-breadcrumb-bar">
        <div class="syl-crumb-left">
          <span class="syl-crumb-badge">Module ${lv.id}</span>
          <span class="syl-crumb-arrow">&rsaquo;</span>
          <span class="syl-crumb-step">Step ${currentIndex + 1} of ${items.length}</span>
          <span class="syl-crumb-arrow">&rsaquo;</span>
          <span class="syl-crumb-curr">${currentItem.icon} ${currentItem.label}</span>
        </div>
        <div class="syl-crumb-dots">
          ${items.map((item) => {
            const isDone = this._sylViewed && this._sylViewed.has(item.id)
            const isCurr = item.id === currentId
            return `<div class="syl-dot ${isCurr ? 'active' : (isDone ? 'done' : '')}" data-ui-action="sel-syl" data-syl-id="${item.id}" title="${item.label}"></div>`
          }).join('')}
        </div>
      </div>
    `
  },
  _renderCardFooter(lv, currentId, items) {
    const currentIndex = items.findIndex(it => it.id === currentId)
    const prevItem = items[currentIndex - 1]
    const nextItem = items[currentIndex + 1]

    return `
      <div class="syl-footer-nav">
        ${prevItem 
          ? `<button type="button" class="btn btn-syl-prev" data-ui-action="sel-syl" data-syl-id="${prevItem.id}">&larr; ${prevItem.label}</button>`
          : `<div></div>`
        }
        <div class="syl-footer-progress">
          <span>Step ${currentIndex + 1} of ${items.length}</span>
        </div>
        ${nextItem
          ? `<button type="button" class="btn btn-syl-next" data-ui-action="sel-syl" data-syl-id="${nextItem.id}">${nextItem.label} &rarr;</button>`
          : `<button type="button" class="btn btn-syl-next btn-syl-start" data-ui-action="dispatch-start">Start Driving Test &rarr;</button>`
        }
      </div>
    `
  },
  _diag(id) {
    const lv = LVS.find((l) => l.id === id)
    if (!lv) {return ''}
    const themeLabel = (lv.themeType || 'traffic_safety').replace(/_/g, ' ')
    const fineText = lv.law?.fine || '₹500 - ₹2000'
    const levelSvg = window.TrafficIcons ? window.TrafficIcons.forLevel(lv) : ''
    return `
      <div class="bc-surface-panel" style="margin-bottom:20px;display:flex;align-items:center;gap:18px;">
        <div style="color:var(--accent);background:rgba(217,119,6,0.12);width:56px;height:56px;border-radius:14px;display:flex;align-items:center;justify-content:center;border:1px solid var(--border);flex-shrink:0;">${levelSvg}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:1.25rem;font-weight:700;color:var(--text);letter-spacing:0.01em;margin-bottom:6px;font-family:var(--sans,'Inter'),sans-serif;">${lv.name}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <span style="background:var(--hover);color:var(--text);font-size:0.75rem;font-weight:700;padding:3px 10px;border-radius:20px;text-transform:uppercase;letter-spacing:0.05em;border:1px solid var(--border);">${themeLabel}</span>
            <span style="background:rgba(239,68,68,0.14);color:var(--red);font-size:0.75rem;font-weight:700;padding:3px 10px;border-radius:20px;letter-spacing:0.03em;border:1px solid rgba(239,68,68,0.3);">Fine: ${fineText}</span>
          </div>
        </div>
      </div>
    `
  },
  _getScenarioMeta(lv) {
    if (window.TrafficScenarioPresets && typeof window.TrafficScenarioPresets.forLevel === 'function') {
      return window.TrafficScenarioPresets.forLevel(lv)
    }
    return {
      key: 'signal_jump',
      isNight: false,
      isRain: false,
      location: 'Mumbai Junction',
      conditionText: 'Daylight · Dry Road',
      ruleText: 'Motor Vehicles Act Compliance',
      prompt: 'Amber just switched to Red ahead. What should you do?',
      options: [
        { id: 'brake', label: 'Stop behind the white stop line', correct: true },
        { id: 'speed', label: 'Accelerate before cross traffic starts', correct: false }
      ]
    }
  },

  _simAnim(lv) {
    const meta = this._getScenarioMeta(lv)
    const optionsHtml = (meta.options || []).map((opt, idx) =>
      `<button type="button" class="sim-opt-btn" data-ui-action="sim-check" data-opt-idx="${idx}" data-correct="${opt.correct ? '1' : '0'}">${opt.label}</button>`
    ).join('')
    return `
      <div id="briefing-canvas-wrap" class="scenario-sim-container">
        <canvas id="scenario-sim-canvas"></canvas>
        <div class="sim-hud-top">
          <div class="sim-live-badge">
            <span class="sim-record-dot"></span>
            <span>SCENARIO ${lv.id}</span>
          </div>
          <div class="sim-condition-pill" id="sim-condition-pill">${meta.conditionText}</div>
          <div class="sim-rule-pill" id="sim-rule-pill">${meta.ruleText}</div>
        </div>
        <div class="sim-alert-banner" id="sim-alert-banner">COMPLIANCE REQUIRED</div>
        <div class="sim-hud-bottom">
          <div class="sim-telemetry-bar">
            <div class="sim-telem-item">
              <span class="sim-telem-lbl">SPEED</span>
              <span class="sim-telem-val" id="sim-speed-val">40 km/h</span>
            </div>
            <div class="sim-telem-item">
              <span class="sim-telem-lbl">BRAKING</span>
              <span class="sim-telem-val" id="sim-brake-val">0%</span>
            </div>
            <div class="sim-telem-item">
              <span class="sim-telem-lbl">STATUS</span>
              <span class="sim-telem-val" id="sim-status-val" style="color:#10b981;">CRUISING</span>
            </div>
          </div>
          <div class="sim-ctrl-bar">
            <button type="button" class="sim-btn" id="sim-play-btn" title="Play/Pause" data-ui-action="sim-play">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
            </button>
            <button type="button" class="sim-btn" id="sim-speed-btn" title="Playback Speed" data-ui-action="sim-speed">1x</button>
            <button type="button" class="sim-btn" id="sim-reset-btn" title="Restart" data-ui-action="sim-restart">&#8634;</button>
            <div class="sim-timeline-wrap">
              <input type="range" min="0" max="100" value="0" class="sim-slider" id="sim-timeline">
            </div>
          </div>
        </div>
      </div>
      <div class="sim-check-card">
        <div class="sim-check-q">Quick Decision Check (${meta.location || 'Mumbai'}): ${meta.prompt || 'Choose the safest driving action.'}</div>
        <div class="sim-check-opts">${optionsHtml}</div>
        <div class="sim-check-fb" id="sim-check-fb"></div>
      </div>
    `
  },

  _simState: { isPlaying: true, speed: 1.0, time: 0, duration: 8.0 },
  _simTogglePlay() {
    this._simState.isPlaying = !this._simState.isPlaying;
    const btn = document.getElementById('sim-play-btn');
    if (btn) {
      btn.innerHTML = this._simState.isPlaying 
        ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>' 
        : '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    }
  },
  _simToggleSpeed() {
    const speeds = [1.0, 2.0, 0.5];
    const idx = (speeds.indexOf(this._simState.speed) + 1) % speeds.length;
    this._simState.speed = speeds[idx];
    const btn = document.getElementById('sim-speed-btn');
    if (btn) {btn.textContent = this._simState.speed + 'x';}
  },
  _simRestart() {
    this._simState.time = 0;
  },
  _simSeek(val) {
    this._simState.time = (parseFloat(val) / 100) * this._simState.duration;
  },

  _initBriefingArt(lv) {
    if (this._simAnimId) {
      cancelAnimationFrame(this._simAnimId);
      this._simAnimId = null;
    }
    const canvas = document.getElementById('scenario-sim-canvas');
    if (!canvas) {return;}
    const ctx = canvas.getContext('2d');
    if (!ctx) {return;}

    this._simState.isPlaying = true;
    this._simState.speed = 1.0;
    this._simState.time = 0;
    this._simState.duration = 8.0;

    const meta = this._getScenarioMeta(lv);
    const scenarioKey = meta.key;
    const isNight = meta.isNight;
    const isRain = meta.isRain;

    // Generate persistent rain streaks
    const rainDrops = [];
    for (let i = 0; i < 75; i++) {
      rainDrops.push({
        x: Math.random() * 1000,
        y: Math.random() * 300,
        speed: 600 + Math.random() * 300,
        length: 12 + Math.random() * 10
      });
    }

    let lastTimestamp = performance.now();

    const renderFrame = (now) => {
      const dt = Math.min((now - lastTimestamp) / 1000, 0.1);
      lastTimestamp = now;

      if (this._simState.isPlaying) {
        this._simState.time += dt * this._simState.speed;
        if (this._simState.time >= this._simState.duration) {
          this._simState.time = 0;
        }
      }

      const wrap = canvas.parentElement;
      if (!wrap) {return;}
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;

      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const t = this._simState.time;
      const progress = t / this._simState.duration;

      // Update Slider
      const slider = document.getElementById('sim-timeline');
      if (slider && document.activeElement !== slider) {
        slider.value = (progress * 100).toFixed(1);
      }

      // ── 1. SKY & BACKDROP ──
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.7);
      if (Array.isArray(meta.sky) && meta.sky.length >= 2) {
        skyGrad.addColorStop(0, meta.sky[0]);
        skyGrad.addColorStop(1, meta.sky[1]);
      } else if (isNight) {
        skyGrad.addColorStop(0, '#040711');
        skyGrad.addColorStop(1, '#0c1427');
      } else if (isRain) {
        skyGrad.addColorStop(0, '#1a2233');
        skyGrad.addColorStop(1, '#2c374d');
      } else {
        skyGrad.addColorStop(0, '#0a192f');
        skyGrad.addColorStop(1, '#1e293b');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle Mumbai location marker board per level
      if (meta.location) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.beginPath();
        ctx.roundRect(14, 48, 178, 22, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = '700 10px sans-serif';
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(String(meta.location).toUpperCase().slice(0, 24), 22, 63);
      }

      if (isNight || scenarioKey === 'festival') {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (let i = 0; i < 30; i++) {
          const sx = (i * 37) % w;
          const sy = (i * 23) % (h * 0.45);
          ctx.fillRect(sx, sy, 1.5, 1.5);
        }
      }

      // Mountain / Skyline Silhouette
      if (scenarioKey === 'blind_corner' || scenarioKey === 'hill_driving') {
        // Mountain Backdrop
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(0, h * 0.6);
        ctx.lineTo(w * 0.25, h * 0.25);
        ctx.lineTo(w * 0.5, h * 0.48);
        ctx.lineTo(w * 0.75, h * 0.2);
        ctx.lineTo(w, h * 0.6);
        ctx.fill();
      } else {
        // City Skyline
        ctx.fillStyle = isNight ? '#070b14' : '#111827';
        ctx.beginPath();
        ctx.moveTo(0, h * 0.55);
        const skyline = [
          [0.05, 0.42], [0.08, 0.42], [0.08, 0.52], [0.15, 0.52], [0.18, 0.35],
          [0.22, 0.35], [0.25, 0.55], [0.32, 0.48], [0.38, 0.48], [0.42, 0.32],
          [0.48, 0.32], [0.52, 0.54], [0.60, 0.40], [0.68, 0.40], [0.72, 0.55],
          [0.80, 0.38], [0.85, 0.38], [0.88, 0.52], [0.95, 0.45], [1.0, 0.55]
        ];
        skyline.forEach(([px, py]) => ctx.lineTo(w * px, h * py));
        ctx.lineTo(w, h * 0.6);
        ctx.lineTo(0, h * 0.6);
        ctx.fill();

        // Sea Link Bridge Cables
        if (scenarioKey === 'ambulance_priority' || scenarioKey === 'toll' || scenarioKey === 'highway_merge') {
          ctx.strokeStyle = isNight ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255, 255, 255, 0.15)';
          ctx.lineWidth = 1.5;
          const towerX = w * 0.78, towerY = h * 0.28;
          ctx.beginPath();
          ctx.moveTo(towerX - 25, h * 0.55); ctx.lineTo(towerX, towerY); ctx.lineTo(towerX + 25, h * 0.55);
          for (let c = 1; c <= 4; c++) {
            ctx.moveTo(towerX, towerY + c * 10); ctx.lineTo(towerX - c * 20, h * 0.55);
            ctx.moveTo(towerX, towerY + c * 10); ctx.lineTo(towerX + c * 20, h * 0.55);
          }
          ctx.stroke();
        }
      }

      // ── 2. ROADWAY & INFRASTRUCTURE ──
      const roadTop = h * 0.58;
      const roadHeight = h * 0.32;
      const roadBottom = roadTop + roadHeight;
      const sidewalkHeight = 16;
      const sidewalkTop = roadTop - sidewalkHeight;

      // Sidewalk Pavement
      ctx.fillStyle = '#2b3240';
      ctx.fillRect(0, sidewalkTop, w, sidewalkHeight);
      ctx.fillStyle = '#374151';
      ctx.fillRect(0, sidewalkTop, w, 2);

      // Curb Stones (Alternating Yellow & Black hazard blocks)
      const curbSize = 24;
      for (let x = 0; x < w; x += curbSize) {
        ctx.fillStyle = Math.floor(x / curbSize) % 2 === 0 ? '#f59e0b' : '#1e293b';
        ctx.fillRect(x, roadTop - 4, curbSize, 4);
      }

      // Asphalt Surface
      const roadGrad = ctx.createLinearGradient(0, roadTop, 0, roadBottom);
      roadGrad.addColorStop(0, isRain ? '#181e29' : '#1e2430');
      roadGrad.addColorStop(1, isRain ? '#10141c' : '#141822');
      ctx.fillStyle = roadGrad;
      ctx.fillRect(0, roadTop, w, roadHeight);

      // Road Edge Solid White Lines
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(0, roadTop + 2, w, 3);
      ctx.fillRect(0, roadBottom - 4, w, 3);

      // Center Dashed Lines
      ctx.fillStyle = '#f59e0b';
      const dashW = 28, gapW = 20;
      const centerLineY = roadTop + roadHeight / 2;
      for (let x = 0; x < w; x += dashW + gapW) {
        ctx.fillRect(x, centerLineY - 1.5, dashW, 3);
      }

      // ── 3. VECTOR DRAWING PRIMITIVES ──
      function drawVectorCar(cx, cy, color, isBraking, headlightsOn, turnSignal, rollAngle, isPolice) {
        ctx.save();
        ctx.translate(cx, cy);
        if (rollAngle) {ctx.rotate(rollAngle);}

        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, 10, 36, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        if (headlightsOn) {
          const hlGrad = ctx.createLinearGradient(30, 0, 110, 0);
          hlGrad.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
          hlGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
          ctx.fillStyle = hlGrad;
          ctx.beginPath();
          ctx.moveTo(32, 2); ctx.lineTo(120, -14); ctx.lineTo(120, 18); ctx.closePath(); ctx.fill();
        }

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(-32, -4, 64, 16, [4, 6, 2, 2]);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(-16, -14, 34, 12, [6, 8, 0, 0]);
        ctx.fill();

        ctx.fillStyle = isNight ? '#1e293b' : '#93c5fd';
        ctx.beginPath();
        ctx.roundRect(-13, -12, 14, 8, [3, 2, 0, 0]);
        ctx.roundRect(3, -12, 12, 8, [2, 4, 0, 0]);
        ctx.fill();

        ;[-18, 18].forEach(wx => {
          ctx.fillStyle = '#111827';
          ctx.beginPath(); ctx.arc(wx, 11, 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath(); ctx.arc(wx, 11, 3.5, 0, Math.PI * 2); ctx.fill();
        });

        ctx.fillStyle = headlightsOn ? '#fef08a' : '#cbd5e1';
        ctx.fillRect(30, 0, 3, 5);

        ctx.fillStyle = isBraking ? '#ef4444' : '#991b1b';
        ctx.fillRect(-33, 0, 3, 5);
        if (isBraking) {
          ctx.beginPath();
          ctx.arc(-32, 2, 8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.4)';
          ctx.fill();
        }

        if (turnSignal && Math.floor(now / 220) % 2 === 0) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(28, 6, 4, 3);
          ctx.fillRect(-30, 6, 4, 3);
        }
        ctx.restore();
      }

      function drawAmbulance(ax, ay) {
        ctx.save();
        ctx.translate(ax, ay);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.beginPath(); ctx.ellipse(0, 12, 42, 8, 0, 0, Math.PI * 2); ctx.fill();

        const hlGrad = ctx.createLinearGradient(35, 0, 140, 0);
        hlGrad.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
        hlGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = hlGrad;
        ctx.beginPath(); ctx.moveTo(38, 2); ctx.lineTo(140, -18); ctx.lineTo(140, 24); ctx.closePath(); ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.beginPath(); ctx.roundRect(-38, -16, 76, 26, [6, 10, 3, 3]); ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-38, 0, 76, 6);
        ctx.fillRect(-12, -10, 10, 3); ctx.fillRect(-8.5, -13.5, 3, 10);

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.roundRect(14, -14, 18, 11, [2, 6, 0, 0]); ctx.fill();

        const flashPhase = Math.floor(now / 120) % 2 === 0;
        ctx.fillStyle = flashPhase ? '#ef4444' : '#3b82f6';
        ctx.fillRect(-4, -21, 6, 5);
        ctx.fillStyle = flashPhase ? '#3b82f6' : '#ef4444';
        ctx.fillRect(4, -21, 6, 5);

        const sirenGlow = ctx.createRadialGradient(0, -20, 4, 0, -20, 60);
        sirenGlow.addColorStop(0, flashPhase ? 'rgba(239, 68, 68, 0.45)' : 'rgba(59, 130, 246, 0.45)');
        sirenGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sirenGlow;
        ctx.beginPath(); ctx.arc(0, -20, 60, 0, Math.PI * 2); ctx.fill();

        ;[-22, 22].forEach(wx => {
          ctx.fillStyle = '#111827';
          ctx.beginPath(); ctx.arc(wx, 12, 8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath(); ctx.arc(wx, 12, 4, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();
      }

      function drawAutoRickshaw(rx, ry, isWobbling) {
        ctx.save();
        ctx.translate(rx, ry);
        if (isWobbling) {ctx.rotate(Math.sin(now * 0.015) * 0.06);}

        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.beginPath(); ctx.ellipse(0, 9, 24, 5, 0, 0, Math.PI * 2); ctx.fill();

        // Yellow canopy, green body (Mumbai auto colors)
        ctx.fillStyle = '#eab308';
        ctx.beginPath(); ctx.roundRect(-20, -18, 40, 14, [8, 8, 0, 0]); ctx.fill();
        ctx.fillStyle = '#16a34a';
        ctx.beginPath(); ctx.roundRect(-22, -4, 44, 12, [2, 4, 2, 2]); ctx.fill();

        ctx.fillStyle = '#93c5fd';
        ctx.beginPath(); ctx.roundRect(4, -14, 12, 8, [2, 4, 0, 0]); ctx.fill();

        ;[-12, 14].forEach(wx => {
          ctx.fillStyle = '#111827';
          ctx.beginPath(); ctx.arc(wx, 8, 6, 0, Math.PI * 2); ctx.fill();
        });
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(20, -2, 3, 4);
        ctx.restore();
      }

      function drawBus(bx, by, isDoorOpen) {
        ctx.save();
        ctx.translate(bx, by);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath(); ctx.ellipse(0, 14, 55, 7, 0, 0, Math.PI * 2); ctx.fill();

        // BEST Red Bus Body
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.roundRect(-52, -26, 104, 38, [6, 10, 2, 2]); ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-52, -6, 104, 4); // Yellow stripe

        // Windows
        ctx.fillStyle = '#93c5fd';
        for (let i = 0; i < 4; i++) {
          ctx.fillRect(-42 + i * 22, -22, 16, 12);
        }
        ctx.beginPath(); ctx.roundRect(36, -22, 12, 14, [2, 4, 0, 0]); ctx.fill();

        ;[-32, 32].forEach(wx => {
          ctx.fillStyle = '#111827';
          ctx.beginPath(); ctx.arc(wx, 13, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath(); ctx.arc(wx, 13, 4.5, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();
      }

      function drawCow(cx, cy, isChewing) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath(); ctx.ellipse(0, 8, 22, 5, 0, 0, Math.PI * 2); ctx.fill();

        // Cow Body (White with black spots)
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath(); ctx.roundRect(-18, -12, 36, 18, 6); ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.beginPath(); ctx.arc(-4, -6, 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(8, -4, 4, 0, Math.PI * 2); ctx.fill();

        // Cow Head
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath(); ctx.arc(18, -10 + (isChewing ? Math.sin(now * 0.01) * 1.5 : 0), 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fca5a5';
        ctx.beginPath(); ctx.ellipse(22, -9, 3, 2.5, 0, 0, Math.PI * 2); ctx.fill();

        // Horns
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(16, -15); ctx.lineTo(13, -19); ctx.moveTo(19, -15); ctx.lineTo(21, -19); ctx.stroke();

        ;[-10, -3, 6, 12].forEach(lx => {
          ctx.fillStyle = '#e2e8f0'; ctx.fillRect(lx, 6, 3, 4);
        });
        ctx.restore();
      }

      function drawCyclist(cx, cy, pedalPhase) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath(); ctx.ellipse(0, 8, 16, 3, 0, 0, Math.PI * 2); ctx.fill();

        // Wheels
        ctx.strokeStyle = '#475569'; ctx.lineWidth = 2;
        ;[-14, 14].forEach(wx => {
          ctx.beginPath(); ctx.arc(wx, 2, 7, 0, Math.PI * 2); ctx.stroke();
        });

        // Frame
        ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-14, 2); ctx.lineTo(-2, -6); ctx.lineTo(10, -6); ctx.lineTo(14, 2);
        ctx.lineTo(0, 2); ctx.lineTo(-2, -6);
        ctx.stroke();

        // Rider
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.roundRect(-4, -18, 8, 11, 2); ctx.fill();
        ctx.fillStyle = '#fed7aa';
        ctx.beginPath(); ctx.arc(2, -22, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#eab308'; // Delivery bag
        ctx.fillRect(-8, -17, 4, 7);
        ctx.restore();
      }

      function drawPedestrian(px, py, stride, hasBackpack, hasUmbrella, isChild) {
        ctx.save();
        ctx.translate(px, py);
        const scale = isChild ? 0.75 : 1.0;
        ctx.scale(scale, scale);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath(); ctx.ellipse(0, 8, 8, 3, 0, 0, Math.PI * 2); ctx.fill();

        const legAngle = Math.sin(stride) * 0.45;
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(legAngle) * 8, 7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-Math.sin(legAngle) * 8, 7); ctx.stroke();

        ctx.fillStyle = hasBackpack ? '#3b82f6' : '#f59e0b';
        ctx.beginPath(); ctx.roundRect(-4, -12, 8, 12, 2); ctx.fill();

        if (hasBackpack) {
          ctx.fillStyle = '#ef4444'; ctx.fillRect(-6, -10, 3, 8);
        }

        ctx.fillStyle = '#fed7aa';
        ctx.beginPath(); ctx.arc(0, -16, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#451a03';
        ctx.beginPath(); ctx.arc(0, -18, 3.5, Math.PI, Math.PI * 2); ctx.fill();

        if (hasUmbrella) {
          ctx.fillStyle = '#ec4899';
          ctx.beginPath(); ctx.arc(0, -23, 11, Math.PI, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(0, -23); ctx.lineTo(0, -13); ctx.stroke();
        }
        ctx.restore();
      }

      // ── 4. SCENARIO DISPATCH & SIMULATION TIMELINES ──
      let carSpeed = 40;
      let isBraking = false;
      let statusText = 'CRUISING';
      let statusColor = '#10b981';
      let brakePercent = 0;
      const speedValEl = document.getElementById('sim-speed-val');
      const brakeValEl = document.getElementById('sim-brake-val');
      const statusValEl = document.getElementById('sim-status-val');
      const alertEl = document.getElementById('sim-alert-banner');

      // Helper to trigger alert banner
      const showAlert = (msg, active) => {
        if (alertEl) {
          alertEl.textContent = msg;
          alertEl.classList.toggle('show', active);
        }
      };

      switch(scenarioKey) {

        case 'signal_jump': {
          // RED LIGHT CAMERA ENFORCEMENT
          const stopLineX = w * 0.52;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(stopLineX, roadTop + 2, 4, roadHeight / 2 - 4);
          ctx.font = '800 10px monospace';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
          ctx.fillText('STOP', stopLineX - 32, roadTop + roadHeight * 0.28);

          // Traffic Signal
          const signalX = stopLineX + 10, signalY = roadTop - 48;
          ctx.fillStyle = '#1e293b'; ctx.fillRect(signalX - 8, signalY - 24, 16, 42);
          const sigState = (t < 3.0) ? 'yellow' : (t < 6.8 ? 'red' : 'green');
          [{ c: '#ef4444', a: sigState === 'red', y: signalY - 16 },
           { c: '#f59e0b', a: sigState === 'yellow', y: signalY - 3 },
           { c: '#10b981', a: sigState === 'green', y: signalY + 10 }].forEach(b => {
            ctx.beginPath(); ctx.arc(signalX, b.y, 4, 0, Math.PI * 2);
            ctx.fillStyle = b.a ? b.c : '#0f172a'; ctx.fill();
            if (b.a) { ctx.beginPath(); ctx.arc(signalX, b.y, 8, 0, Math.PI * 2); ctx.fillStyle = b.c + '44'; ctx.fill(); }
          });

          // Player Car stopping before line
          let px = 0;
          if (t < 2.5) {
            px = (t / 2.5) * (stopLineX - 90) - 40;
            carSpeed = Math.round(40 - (t / 2.5) * 35);
            isBraking = t > 1.0; brakePercent = isBraking ? 70 : 0;
            statusText = 'APPROACHING RED LIGHT'; statusColor = '#38bdf8';
          } else if (t < 6.8) {
            px = stopLineX - 45; carSpeed = 0; isBraking = true; brakePercent = 100;
            statusText = 'STOPPED AT RED LIGHT '; statusColor = '#ef4444';
          } else {
            const lt = (t - 6.8) / 1.2; px = (stopLineX - 45) + lt * (w * 0.6);
            carSpeed = Math.round(lt * 38); isBraking = false; brakePercent = 0;
            statusText = 'GREEN LIGHT · PROCEEDING'; statusColor = '#10b981';
          }
          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', isBraking, true, false);

          // Violator NPC car running red light at t=4.2s
          if (t > 3.5 && t < 6.5) {
            const nx = ((t - 3.5) / 3.0) * (w + 120) - 60;
            drawVectorCar(nx, roadTop + roadHeight * 0.72, '#ef4444', false, true, false);
            if (t > 4.4 && t < 4.7) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(0, 0, w, h); } // Flash
            showAlert(' RED LIGHT RUNNER CAPTURED ON CAMERA — ₹1,000 FINE', t > 4.5 && t < 6.5);
          } else { showAlert('', false); }
          break;
        }

        case 'street_parking': {
          // PARALLEL PARKING IN EMPTY BAY
          const bayX = w * 0.48, bayY = roadTop + roadHeight * 0.28;
          ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
          ctx.strokeRect(bayX - 35, bayY - 14, 70, 28); ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(34, 197, 94, 0.15)'; ctx.fillRect(bayX - 35, bayY - 14, 70, 28);

          // Parked cars front and rear
          drawVectorCar(bayX - 85, bayY, '#94a3b8', false, false, false);
          drawVectorCar(bayX + 85, bayY, '#64748b', false, false, false);

          let px = 0, py = bayY, roll = 0, rev = false;
          if (t < 2.2) {
            px = (t / 2.2) * (bayX + 80) - 50; py = bayY + 20;
            carSpeed = 18; statusText = 'PULLING AHEAD OF BAY'; statusColor = '#38bdf8';
          } else if (t < 5.5) {
            const pt = (t - 2.2) / 3.3; rev = true; isBraking = true; brakePercent = 40;
            px = (bayX + 80) - pt * 80;
            py = (bayY + 20) - pt * 20;
            roll = -Math.sin(pt * Math.PI) * 0.25;
            carSpeed = 6; statusText = 'REVERSING INTO PARKING SLOT'; statusColor = '#f59e0b';
          } else {
            px = bayX; py = bayY; carSpeed = 0; isBraking = true; brakePercent = 100;
            statusText = 'PARKED PERFECTLY IN BAY '; statusColor = '#10b981';
          }
          drawVectorCar(px, py, '#3b82f6', isBraking, true, rev, roll);
          showAlert(' PARALLEL PARKING COMPLETE — LEGAL SPOT', t > 5.5);
          break;
        }

        case 'ambulance_priority': {
          // AMBULANCE CORRIDOR YIELD
          const ambX = ((t * 1.6) / this._simState.duration) * (w + 140) - 70;
          const playerYieldX = w * 0.45;
          const playerLaneY = roadTop + roadHeight * 0.28 + (t > 2.0 && t < 6.0 ? 18 : 0);
          const playerBraking = t > 2.0 && t < 4.5;
          const playerTurnSignal = t > 1.8 && t < 5.5;

          drawAmbulance(ambX, roadTop + roadHeight * 0.28);
          drawVectorCar(playerYieldX, playerLaneY, '#3b82f6', playerBraking, true, playerTurnSignal);
          drawVectorCar(w * 0.85, roadTop + roadHeight * 0.72, '#eab308', false, true, false);

          carSpeed = playerBraking ? 18 : 38; brakePercent = playerBraking ? 65 : 0;
          statusText = playerTurnSignal ? 'YIELDING TO AMBULANCE ' : 'CLEAR CORRIDOR'; statusColor = '#f59e0b';
          showAlert(' STATUTORY PRIORITY: YIELD TO EMERGENCY VEHICLES (SEC 194E)', t > 1.5 && t < 5.5);
          break;
        }

        case 'puddle_etiquette': {
          // MONSOON PUDDLE SLOWDOWN (NO SPLASH)
          const puddleX = w * 0.52, puddleY = roadTop + roadHeight * 0.28;
          ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.beginPath(); ctx.ellipse(puddleX, puddleY + 4, 45, 8, 0, 0, Math.PI * 2); ctx.fill();

          // Pedestrian on sidewalk with umbrella
          drawPedestrian(puddleX + 10, sidewalkTop + 6, t * 6, false, true);

          let px = 0;
          if (t < 3.0) {
            px = (t / 3.0) * (puddleX - 60) - 50;
            carSpeed = Math.round(42 - (t / 3.0) * 30);
            isBraking = t > 1.0; brakePercent = isBraking ? 75 : 0;
            statusText = 'SLOWING DOWN FOR PUDDLE'; statusColor = '#38bdf8';
          } else if (t < 5.5) {
            const pt = (t - 3.0) / 2.5; px = (puddleX - 60) + pt * 120;
            carSpeed = 12; isBraking = false; brakePercent = 0;
            statusText = 'GENTLE ROLL · ZERO SPLASH '; statusColor = '#10b981';
          } else {
            const lt = (t - 5.5) / 2.5; px = (puddleX + 60) + lt * (w * 0.5);
            carSpeed = Math.round(12 + lt * 28);
            statusText = 'ACCELERATING SAFELY PAST PUDDLE'; statusColor = '#10b981';
          }
          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', isBraking, true, false);
          showAlert(' COURTEOUS DRIVING: REDUCE SPEED NEAR PUDDLES & PEDESTRIANS', t > 2.0 && t < 6.0);
          break;
        }

        case 'silent_zone': {
          // HOSPITAL / SILENT ZONE (NO HONKING)
          const signX = w * 0.38, signY = roadTop - 45;
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(signX, signY, 16, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3.5; ctx.stroke();
          ctx.font = '700 12px sans-serif'; ctx.fillStyle = '#1e293b'; ctx.fillText('', signX - 7, signY + 4);
          ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(signX - 11, signY - 11); ctx.lineTo(signX + 11, signY + 11); ctx.stroke();

          // Sound Decibel Gauge
          const isHonking = t > 3.2 && t < 5.8;
          const dB = isHonking ? 98 : 35;
          ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.roundRect(w * 0.65, roadTop - 50, 110, 28, 6); ctx.fill();
          ctx.font = '700 10px monospace'; ctx.fillStyle = isHonking ? '#ef4444' : '#10b981';
          ctx.fillText(`AUDIO: ${dB} dB ${isHonking ? ' HONK!' : ' QUIET'}`, w * 0.67, roadTop - 32);

          const px = ((t / this._simState.duration) * (w + 120)) - 60;
          carSpeed = 32; isBraking = false;
          statusText = isHonking ? 'VIOLATION DETECTED BEHIND' : 'SILENT CRUISE · 35 dB (QUIET)';
          statusColor = isHonking ? '#ef4444' : '#10b981';

          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', false, true, false);
          if (isHonking) {drawVectorCar(px - 90, roadTop + roadHeight * 0.28, '#ef4444', false, true, false);}
          showAlert(' SILENT ZONE: HONKING PROHIBITED NEAR HOSPITALS/SCHOOLS (SEC 194F)', isHonking);
          break;
        }

        case 'festival': {
          // FESTIVAL PROCESSION CROWD
          const px = ((t / this._simState.duration) * (w * 0.4)) + w * 0.05;
          carSpeed = 8; isBraking = Math.sin(t * 3) > 0.4; brakePercent = isBraking ? 40 : 0;
          statusText = 'FESTIVAL PROCESSION · HAZARD LIGHTS ON'; statusColor = '#f59e0b';

          // Decorative lanterns and marigolds
          for (let x = 20; x < w; x += 60) {
            ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(x, roadTop - 40, 5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)'; ctx.beginPath(); ctx.moveTo(x - 30, roadTop - 45); ctx.lineTo(x + 30, roadTop - 45); ctx.stroke();
          }

          // Procession crowd moving slowly across
          for (let i = 0; i < 5; i++) {
            drawPedestrian(w * 0.45 + i * 22, roadTop + 8 + (i % 2) * 16, t * 4, false, false);
          }

          drawVectorCar(px, roadTop + roadHeight * 0.65, '#3b82f6', isBraking, true, true);
          showAlert(' FESTIVAL CROWD: CRAWL AT LOW SPEED (8 KM/H) & KEEP HAZARD LIGHTS ON', true);
          break;
        }

        case 'road_rage': {
          // DEFENSIVE DRIVING / TAILGATER PASS
          const rageX = ((t / this._simState.duration) * (w + 180)) - 80;
          const playerLaneY = roadTop + roadHeight * 0.28 + (t > 2.5 ? 18 : 0);
          const isSignaling = t > 1.8 && t < 4.0;

          drawVectorCar(rageX, roadTop + roadHeight * 0.28, '#dc2626', false, true, false); // Aggressive Red Tailgater
          drawVectorCar(w * 0.4, playerLaneY, '#3b82f6', false, true, isSignaling); // Player merging left

          carSpeed = 38; statusText = isSignaling ? 'SIGNALING LEFT · LETTING TAILGATER PASS' : 'DEFENSIVE LANE POSITION'; statusColor = '#10b981';
          showAlert(' DEFENSIVE DRIVING: NEVER BRAKE-CHECK; LET AGGRESSIVE DRIVERS PASS', t > 1.5 && t < 5.0);
          break;
        }

        case 'signs': {
          // ROAD SIGN RECOGNITION HUD
          const signX = w * 0.5, signY = roadTop - 50;
          // Speed Limit 40 sign
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(signX, signY, 18, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 4; ctx.stroke();
          ctx.font = '800 13px sans-serif'; ctx.fillStyle = '#1e293b'; ctx.fillText('40', signX - 8, signY + 5);

          // HUD Scan Target Reticle
          const isScanning = t > 2.0 && t < 5.5;
          if (isScanning) {
            ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2; ctx.setLineDash([4, 2]);
            ctx.strokeRect(signX - 24, signY - 24, 48, 48); ctx.setLineDash([]);
            ctx.font = '700 9px monospace'; ctx.fillStyle = '#10b981';
            ctx.fillText('SPEED LIMIT 40 ', signX - 35, signY - 30);
          }

          const px = ((t / this._simState.duration) * (w + 120)) - 60;
          carSpeed = 38; statusText = isScanning ? 'SIGN IDENTIFIED · LIMIT 40 KM/H' : 'CRUISING WITHIN LIMIT'; statusColor = '#10b981';
          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', false, true, false);
          showAlert(' MANDATORY TRAFFIC SIGN: SPEED LIMIT 40 KM/H ENFORCED (SEC 112)', isScanning);
          break;
        }

        case 'animals': {
          // SACRED COWS / ANIMALS ON ROAD
          const cowX = w * 0.52, cowY = roadTop + roadHeight * 0.32;
          drawCow(cowX, cowY, true);

          let px = 0, py = roadTop + roadHeight * 0.28, sig = false;
          if (t < 2.5) {
            px = (t / 2.5) * (cowX - 80) - 40; carSpeed = Math.round(40 - (t / 2.5) * 30);
            isBraking = t > 1.0; brakePercent = isBraking ? 60 : 0;
            statusText = 'SPOTTING CATTLE AHEAD · SLOWING'; statusColor = '#38bdf8';
          } else if (t < 5.5) {
            const pt = (t - 2.5) / 3.0; sig = true;
            px = (cowX - 80) + pt * 160;
            py = roadTop + roadHeight * 0.28 + Math.sin(pt * Math.PI) * 20; // Wide arc
            carSpeed = 12; isBraking = false; brakePercent = 0;
            statusText = 'GENTLE BYPASS AROUND ANIMALS (NO HORN)'; statusColor = '#10b981';
          } else {
            const lt = (t - 5.5) / 2.5; px = (cowX + 80) + lt * (w * 0.4);
            carSpeed = Math.round(12 + lt * 26);
            statusText = 'RESUMING CRUISE SAFELY'; statusColor = '#10b981';
          }
          drawVectorCar(px, py, '#3b82f6', isBraking, true, sig);
          showAlert(' ANIMAL HAZARD: DECELERATE GENTLY WITHOUT HONKING TO PREVENT STARTLE', t > 1.5 && t < 5.5);
          break;
        }

        case 'narrow_street': {
          // NARROW STREET / PASSING BAY YIELD
          const bayX = w * 0.38;
          ctx.fillStyle = '#374151'; ctx.fillRect(bayX - 40, sidewalkTop, 80, sidewalkHeight); // Passing bay cutout

          let px = 0, py = roadTop + roadHeight * 0.28;
          if (t < 2.5) {
            px = (t / 2.5) * (bayX) - 50; py = roadTop + roadHeight * 0.28 - (t / 2.5) * 12;
            carSpeed = 15; statusText = 'PULLING INTO PASSING BAY'; statusColor = '#38bdf8';
          } else if (t < 5.5) {
            px = bayX; py = roadTop + roadHeight * 0.28 - 12;
            carSpeed = 0; isBraking = true; brakePercent = 100;
            statusText = 'YIELDING TO ONCOMING AUTO-RICKSHAW'; statusColor = '#10b981';
          } else {
            const lt = (t - 5.5) / 2.5; px = bayX + lt * (w * 0.5); py = roadTop + roadHeight * 0.28;
            carSpeed = 24; isBraking = false;
            statusText = 'BOTTLENECK CLEARED · MOVING OUT'; statusColor = '#10b981';
          }
          drawVectorCar(px, py, '#3b82f6', isBraking, true, false);

          // Oncoming Auto-Rickshaw passing through narrow lane
          const autoX = (w + 40) - (t / this._simState.duration) * (w + 100);
          drawAutoRickshaw(autoX, roadTop + roadHeight * 0.32, true);
          showAlert('↔️ NARROW STREET: PULL INTO PASSING BAY TO LET ONCOMING TRAFFIC PASS', t > 2.0 && t < 5.5);
          break;
        }

        case 'auto_dance': {
          // AUTO-RICKSHAW SUDDEN LANE CUT
          const autoX = w * 0.45 + (t * 20) % (w * 0.4);
          const autoCutY = roadTop + roadHeight * 0.72 - (t > 2.0 && t < 4.5 ? 18 : 0);
          drawAutoRickshaw(autoX, autoCutY, true);

          const playerBraking = t > 2.0 && t < 4.5;
          carSpeed = playerBraking ? 18 : 36; brakePercent = playerBraking ? 70 : 0;
          statusText = playerBraking ? 'AUTO CUTTING LANE · 3-SEC BUFFER ACTIVE' : 'MAINTAINING SAFE FOLLOWING DISTANCE';
          statusColor = playerBraking ? '#ef4444' : '#10b981';

          drawVectorCar(w * 0.25, roadTop + roadHeight * 0.28, '#3b82f6', playerBraking, true, false);
          showAlert(' ERRATIC VEHICLE TRAFFIC: MAINTAIN 3-SECOND BUFFER FOR SUDDEN TURNS', playerBraking);
          break;
        }

        case 'toll': {
          // FASTag TOLL PLAZA RFID SCAN
          const tollX = w * 0.55, tollY = roadTop - 60;
          // Toll Canopy
          ctx.fillStyle = '#0284c7'; ctx.fillRect(tollX - 45, tollY, 90, 16);
          ctx.fillStyle = '#0f172a'; ctx.fillRect(tollX - 40, tollY + 16, 8, 48);
          ctx.fillRect(tollX + 32, tollY + 16, 8, 48);

          // Boom Barrier Arm
          const isBarrierOpen = t > 4.0;
          ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(tollX + 32, roadTop + 10);
          if (isBarrierOpen) {ctx.lineTo(tollX + 32, roadTop - 40);} // Up
          else {ctx.lineTo(tollX - 35, roadTop + 10);} // Down
          ctx.stroke();

          // Green Laser RFID scan beam
          const isScanning = t > 2.2 && t < 3.8;
          if (isScanning) {
            ctx.strokeStyle = 'rgba(34, 197, 94, 0.8)'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(tollX, tollY + 16); ctx.lineTo(w * 0.38, roadTop + roadHeight * 0.28); ctx.stroke();
          }

          let px = 0;
          if (t < 2.5) {
            px = (t / 2.5) * (tollX - 70) - 40; carSpeed = 25; isBraking = true; brakePercent = 30;
            statusText = 'APPROACHING FASTag LANE'; statusColor = '#38bdf8';
          } else if (t < 4.0) {
            px = tollX - 70; carSpeed = 10; isBraking = true; brakePercent = 50;
            statusText = 'FASTag RFID SCANNING... '; statusColor = '#f59e0b';
          } else {
            const lt = (t - 4.0) / 4.0; px = (tollX - 70) + lt * (w * 0.6);
            carSpeed = Math.round(15 + lt * 30); isBraking = false; brakePercent = 0;
            statusText = 'TOLL CLEARED · ₹100 PAID '; statusColor = '#10b981';
          }
          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', isBraking, true, false);
          showAlert(' FASTag TOLL PLAZA: PROCEED AT 20 KM/H FOR AUTOMATIC RFID SCAN', t > 1.5 && t < 4.5);
          break;
        }

        case 'blind_corner': {
          // BLIND CORNER & CONVEX MIRROR
          const mirrorX = w * 0.5, mirrorY = roadTop - 40;
          ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(mirrorX, mirrorY, 18, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3.5; ctx.stroke();
          ctx.font = '700 9px sans-serif'; ctx.fillStyle = '#0f172a'; ctx.fillText('TRUCK', mirrorX - 14, mirrorY + 3);

          const px = ((t / this._simState.duration) * (w + 100)) - 50;
          carSpeed = 22; isBraking = t > 2.0 && t < 4.5; brakePercent = isBraking ? 55 : 0;
          statusText = isBraking ? 'BLIND CURVE · CHECKING CONVEX MIRROR' : 'HUGGING LEFT EDGE · SAFE PASS';
          statusColor = isBraking ? '#f59e0b' : '#10b981';

          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', isBraking, true, false);
          showAlert(' BLIND CORNER: SOUND SHORT HORN TAP & CHECK CONVEX MIRROR BEFORE BEND', t > 1.5 && t < 5.0);
          break;
        }

        case 'hill_driving': {
          // HILL START (ZERO ROLLBACK)
          const px = w * 0.35 + (t > 4.0 ? ((t - 4.0) / 4.0) * (w * 0.5) : 0);
          const isHillStop = t < 4.0;
          carSpeed = isHillStop ? 0 : Math.round(((t - 4.0) / 4.0) * 30);
          isBraking = isHillStop; brakePercent = isHillStop ? 100 : 0;
          statusText = isHillStop ? 'HANDBRAKE APPLIED ON INCLINE (100%)' : 'CLUTCH RELEASE · ZERO ROLLBACK ACHIEVED';
          statusColor = isHillStop ? '#ef4444' : '#10b981';

          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', isBraking, true, false);
          showAlert(' HILL DRIVING: PREVENT ROLLBACK USING HANDBRAKE & SMOOTH CLUTCH COORDINATION', true);
          break;
        }

        case 'bus_stop': {
          // BEST BUS STOP QUEUEING
          const busX = w * 0.55, busY = roadTop + roadHeight * 0.28;
          drawBus(busX, busY, true);

          // Commuters boarding
          drawPedestrian(busX - 25, sidewalkTop + 6, t * 4, true, false);

          let px = 0;
          if (t < 2.5) {
            px = (t / 2.5) * (busX - 90) - 40; carSpeed = Math.round(35 - (t / 2.5) * 30);
            isBraking = t > 1.0; brakePercent = isBraking ? 70 : 0;
            statusText = 'APPROACHING STOPPED BUS'; statusColor = '#38bdf8';
          } else if (t < 6.5) {
            px = busX - 85; carSpeed = 0; isBraking = true; brakePercent = 100;
            statusText = 'WAITING BEHIND BUS · NO DANGEROUS OVERTAKE'; statusColor = '#10b981';
          } else {
            const lt = (t - 6.5) / 1.5; px = (busX - 85) + lt * (w * 0.5);
            carSpeed = Math.round(lt * 32); isBraking = false; brakePercent = 0;
            statusText = 'BUS MOVING · FOLLOWING IN LANE'; statusColor = '#10b981';
          }
          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', isBraking, true, false);
          showAlert(' BUS STOP COURTESY: NEVER OVERTAKE BLINDLY INTO ONCOMING TRAFFIC', t > 2.0 && t < 6.5);
          break;
        }

        case 'construction': {
          // CONSTRUCTION DETOUR & TRAFFIC CONES
          const coneX = w * 0.5;
          for (let i = 0; i < 4; i++) {
            const cx = coneX + i * 25, cy = roadTop + roadHeight * 0.28;
            ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.moveTo(cx, cy - 14); ctx.lineTo(cx - 7, cy + 6); ctx.lineTo(cx + 7, cy + 6); ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 4, cy - 4, 8, 3);
          }

          const px = ((t / this._simState.duration) * (w + 120)) - 60;
          const py = roadTop + roadHeight * 0.28 + (px > coneX - 70 && px < coneX + 110 ? 18 : 0);
          carSpeed = 22; isBraking = px > coneX - 70 && px < coneX + 110; brakePercent = isBraking ? 40 : 0;
          statusText = isBraking ? 'CONSTRUCTION DETOUR · SPEED 22 KM/H' : 'CRUISING PAST WORK ZONE'; statusColor = '#f59e0b';

          drawVectorCar(px, py, '#3b82f6', isBraking, true, isBraking);
          showAlert(' WORK ZONE: SLOW DOWN & FOLLOW SINGLE-LANE DETOUR ARROWS', true);
          break;
        }

        case 'one_way': {
          // ONE-WAY COMPLIANCE & WRONG-SIDE HAZARD
          const signX = w * 0.45, signY = roadTop - 45;
          // No Entry Sign
          ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(signX, signY, 18, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.fillRect(signX - 12, signY - 3.5, 24, 7);

          const px = ((t / this._simState.duration) * (w + 120)) - 60;
          carSpeed = 35; isBraking = false; statusText = 'STRICT ONE-WAY FLOW · PROPER LANE'; statusColor = '#10b981';
          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', false, true, false);

          if (t > 2.5 && t < 5.5) {
            const wrongX = (w * 0.8) - ((t - 2.5) / 3.0) * (w * 0.5);
            drawVectorCar(wrongX, roadTop + roadHeight * 0.72, '#ef4444', false, true, true);
            showAlert(' WRONG-SIDE DRIVING VIOLATION — ₹5,000 FINE & LICENSE SUSPENSION', true);
          } else { showAlert('', false); }
          break;
        }

        case 'cyclist': {
          // CYCLIST 1.5M CLEARANCE BUFFER
          const cyclistX = w * 0.5;
          drawCyclist(cyclistX, roadTop + roadHeight * 0.22, t * 12);

          const px = ((t / this._simState.duration) * (w + 120)) - 60;
          const py = roadTop + roadHeight * 0.28 + (px > cyclistX - 80 && px < cyclistX + 80 ? 18 : 0);
          const isBuffer = px > cyclistX - 80 && px < cyclistX + 80;
          carSpeed = 32; statusText = isBuffer ? '1.5M CYCLIST CLEARANCE GIVEN' : 'CRUISING'; statusColor = '#10b981';

          drawVectorCar(px, py, '#3b82f6', false, true, isBuffer);
          showAlert(' CYCLIST SAFETY: PROVIDE AT LEAST 1.5 METERS BUFFER WHEN OVERTAKING', isBuffer);
          break;
        }

        case 'highway_merge': {
          // HIGHWAY ACCELERATION MERGE
          const px = ((t / this._simState.duration) * (w + 140)) - 70;
          const py = roadTop + roadHeight * 0.72 - (t > 3.0 ? 18 : 0);
          carSpeed = Math.round(35 + (t / this._simState.duration) * 30);
          statusText = t > 3.0 ? 'MERGED INTO HIGHWAY STREAM (65 KM/H)' : 'ACCELERATING ON SLIP RAMP'; statusColor = '#10b981';

          // Passing highway truck
          drawVectorCar(w * 0.7, roadTop + roadHeight * 0.28, '#475569', false, true, false);
          drawVectorCar(px, py, '#3b82f6', false, true, t > 2.0 && t < 4.0);
          showAlert(' HIGHWAY MERGE: MATCH HIGHWAY SPEED & MERGE SMOOTHLY INTO GAP', true);
          break;
        }

        case 'zero_visibility': {
          // ZERO VISIBILITY MONSOON / NIGHT FOG
          const px = ((t / this._simState.duration) * (w + 100)) - 50;
          carSpeed = 24; isBraking = false;
          statusText = 'LOW BEAM & HAZARDS · FOG GUIDANCE'; statusColor = '#f59e0b';

          // Swirling mist fog overlay
          ctx.fillStyle = 'rgba(203, 213, 225, 0.25)';
          ctx.beginPath(); ctx.ellipse(w * 0.5, roadTop + 10, w * 0.6, 40, 0, 0, Math.PI * 2); ctx.fill();

          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', false, true, true);
          showAlert(' ZERO VISIBILITY: USE LOW-BEAM HEADLIGHTS & HAZARD LIGHTS; DO NOT TAILGATE', true);
          break;
        }

        case 'pedestrian_courtesy':
        case 'grand_test':
        default: {
          // PEDESTRIAN COURTESY & SCHOOL ZONE
          const crossX = w * 0.52, crossW = 90, stopTargetX = crossX - crossW / 2 - 42;
          const numStripes = 6;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          for (let s = 0; s < numStripes; s++) {
            const stripeY = roadTop + 6 + s * ((roadHeight - 12) / numStripes);
            ctx.fillRect(crossX - crossW / 2, stripeY, crossW, (roadHeight - 12) / numStripes - 6);
          }

          const stopLineX = crossX - crossW / 2 - 14;
          ctx.fillStyle = '#ffffff'; ctx.fillRect(stopLineX, roadTop + 2, 4, roadHeight / 2 - 4);
          ctx.font = '800 10px monospace'; ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
          ctx.fillText('STOP', stopLineX - 32, roadTop + roadHeight * 0.28);

          let px = 0;
          if (t < 2.5) {
            px = (t / 2.5) * (stopTargetX + 60) - 60;
            carSpeed = Math.round(40 - (t / 2.5) * 15);
            isBraking = t > 1.2; brakePercent = isBraking ? 50 : 0;
            statusText = 'APPROACHING CROSSWALK'; statusColor = '#38bdf8';
          } else if (t < 6.5) {
            px = stopTargetX; carSpeed = 0; isBraking = true; brakePercent = 90;
            statusText = 'YIELDING TO PEDESTRIANS '; statusColor = '#10b981';
          } else {
            const leaveT = (t - 6.5) / 1.5; px = stopTargetX + leaveT * (w - stopTargetX + 80);
            carSpeed = Math.round(leaveT * 36); isBraking = false; brakePercent = 0;
            statusText = 'CROSSWALK CLEAR · ACCELERATING'; statusColor = '#10b981';
          }

          drawVectorCar(px, roadTop + roadHeight * 0.28, '#3b82f6', isBraking, true, false);

          if (t > 1.8 && t < 7.2) {
            const pedProg = (t - 1.8) / 5.4;
            const pedY = sidewalkTop + pedProg * (roadHeight + 8);
            drawPedestrian(crossX - 18, pedY, t * 10, true, isRain, true);
            drawPedestrian(crossX + 16, pedY - 14, t * 9, true, isRain, true);
          } else {
            drawPedestrian(crossX - 18, sidewalkTop + 6, 0, true, isRain, true);
          }
          showAlert(' PEDESTRIAN PRIORITY: ALWAYS YIELD TO PEDESTRIANS AT ZEBRA CROSSINGS', t > 1.8 && t < 6.5);
          break;
        }
      }

      // ── 5. WEATHER EFFECTS (Rain & Splashes) ──
      if (isRain) {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        rainDrops.forEach(r => {
          r.y += r.speed * dt; r.x -= r.speed * dt * 0.35;
          if (r.y > h) {
            r.y = -10; r.x = Math.random() * (w + 100);
            if (r.y > roadTop) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
              ctx.beginPath(); ctx.ellipse(r.x, roadTop + Math.random() * roadHeight, 4, 1.5, 0, 0, Math.PI * 2); ctx.fill();
            }
          }
          ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - 4, r.y + r.length);
        });
        ctx.stroke();
      }

      // ── 6. TELEMETRY HUD UPDATE ──
      if (speedValEl) {speedValEl.textContent = `${carSpeed} km/h`;}
      if (brakeValEl) {brakeValEl.textContent = `${brakePercent}%`;}
      if (statusValEl) {
        statusValEl.textContent = statusText;
        statusValEl.style.color = statusColor;
      }

      ctx.restore();
      this._simAnimId = requestAnimationFrame(renderFrame);
    };

    this._simAnimId = requestAnimationFrame(renderFrame);
  },
  _disposeBriefingScene() {
    if (this._bScene) {
      if (this._bAnimId) {
        cancelAnimationFrame(this._bAnimId)
        this._bAnimId = null
      }
      if (this._bRenderer) {
        this._bRenderer.dispose()
        this._bRenderer = null
      }
      if (this._bScene) {
        this._bScene.traverse((c) => {
          if (c.geometry) {c.geometry.dispose()}
          if (c.material) {
            if (Array.isArray(c.material)) {c.material.forEach((m) => m.dispose())}
            else {c.material.dispose()}
          }
        })
        this._bScene = null
      }
      this._bCamera = null
    }
  },
  _initBriefingScene(lv) {
    if (typeof THREE === 'undefined') {return}
    const wrap = document.getElementById('briefing-canvas-wrap')
    if (!wrap) {return}
    this._disposeBriefingScene()
    const W = wrap.clientWidth || 600,
      H = wrap.clientHeight || 280
    const scene = new THREE.Scene()
    const cam = new THREE.PerspectiveCamera(38, W / H, 0.1, 200)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(W, H)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setClearColor(0x1a1f2e, 1)
    const oldCanvas = wrap.querySelector('canvas')
    if (oldCanvas) {oldCanvas.remove()}
    wrap.appendChild(renderer.domElement)
    scene.add(new THREE.AmbientLight(0xffffff, 0.6))
    const dl = new THREE.DirectionalLight(0xffffff, 0.8)
    dl.position.set(5, 10, 7)
    scene.add(dl)
    const theme = lv.themeType || 'default'
    const t = new THREE.Group()
    scene.add(t)
    const isPed = (lv.modes || []).includes('pedestrian')
    const isNight = lv.themeType === 'night' || lv.themeType === 'night_blind_spot' || lv.themeType === 'speed_night'
    if (isNight) {
      scene.fog = new THREE.Fog(0x0a0a12, 40, 100)
      renderer.setClearColor(0x0a0a12, 1)
    }
    const groundG = new THREE.PlaneGeometry(80, 80)
    const groundM = new THREE.MeshToonMaterial({ color: isNight ? 0x222233 : 0x888888 })
    const ground = new THREE.Mesh(groundG, groundM)
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.1
    t.add(ground)
    const roadG = new THREE.PlaneGeometry(80, 10)
    const roadM = new THREE.MeshToonMaterial({ color: 0x3d3f45 })
    const road = new THREE.Mesh(roadG, roadM)
    road.rotation.x = -Math.PI / 2
    road.position.y = 0.01
    t.add(road)
    const dashG = new THREE.PlaneGeometry(2, 0.15)
    const dashM = new THREE.MeshBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0.5 })
    for (let dx = -36; dx < 36; dx += 5) {
      const d = new THREE.Mesh(dashG, dashM)
      d.rotation.x = -Math.PI / 2
      d.position.set(dx, 0.02, 0)
      t.add(d)
    }
    const edgeG = new THREE.PlaneGeometry(80, 0.08)
    const edgeM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })
    ;[-5, 5].forEach((z) => {
      const e = new THREE.Mesh(edgeG, edgeM)
      e.rotation.x = -Math.PI / 2
      e.position.set(0, 0.02, z)
      t.add(e)
    })
    const swG = new THREE.PlaneGeometry(80, 4)
    const swM = new THREE.MeshToonMaterial({ color: 0xb5543a })
    ;[-7, 7].forEach((z) => {
      const sw = new THREE.Mesh(swG, swM)
      sw.rotation.x = -Math.PI / 2
      sw.position.set(0, 0.005, z)
      t.add(sw)
    })
    const carG = new THREE.BoxGeometry(1.4, 0.8, 2.8)
    const carM = new THREE.MeshToonMaterial({ color: isNight ? 0x4488cc : 0x3388ee })
    const car = new THREE.Mesh(carG, carM)
    car.position.set(0, 0.5, 0)
    t.add(car)
    const cabinG = new THREE.BoxGeometry(1.2, 0.5, 1.4)
    const cabinM = new THREE.MeshToonMaterial({ color: 0x222222 })
    const cabin = new THREE.Mesh(cabinG, cabinM)
    cabin.position.set(0, 0.5, -0.3)
    car.add(cabin)
    if (isNight) {
      const hlpG = new THREE.SphereGeometry(0.08, 6, 6)
      const hlpM = new THREE.MeshBasicMaterial({ color: 0xffffaa })
      ;[
        [-0.5, 0.4, 1.45],
        [0.5, 0.4, 1.45]
      ].forEach((p) => {
        const hl = new THREE.Mesh(hlpG, hlpM)
        hl.position.set(...p)
        car.add(hl)
      })
      const spotG = new THREE.ConeGeometry(1.2, 6, 8, 1, true)
      const spotM = new THREE.MeshBasicMaterial({ color: 0xffffcc, transparent: true, opacity: 0.08, side: THREE.DoubleSide })
      const spot = new THREE.Mesh(spotG, spotM)
      spot.rotation.x = Math.PI / 2
      spot.position.set(0, 0.4, 5)
      car.add(spot)
    }
    const tlG = new THREE.BoxGeometry(0.5, 2, 0.5)
    const tlM = new THREE.MeshToonMaterial({ color: 0x444444 })
    const pole = new THREE.Mesh(tlG, tlM)
    pole.position.set(12, 1, 6)
    t.add(pole)
    const signalColors = [
      { color: 0xff0000, y: 0.7 },
      { color: 0xffaa00, y: 0 },
      { color: 0x00cc00, y: -0.7 }
    ]
    const signalMeshes = signalColors.map((sc) => {
      const sg = new THREE.SphereGeometry(0.18, 8, 8)
      const sm = new THREE.MeshBasicMaterial({ color: sc.color, transparent: true, opacity: 0.25 })
      const s = new THREE.Mesh(sg, sm)
      s.position.set(0, sc.y, 0)
      pole.add(s)
      return s
    })
    let trafficPhase = 0
    const carColors = [0x22aa55, 0xcc4444, 0xddaa22, 0x8844cc]
    const npcs = []
    for (let i = 0; i < 3; i++) {
      const nc = carColors[i % carColors.length]
      const ncG = new THREE.BoxGeometry(1.3, 0.7, 2.6)
      const ncM = new THREE.MeshToonMaterial({ color: nc })
      const npc = new THREE.Mesh(ncG, ncM)
      npc.position.set(-10 - i * 8, 0.45, i % 2 === 0 ? -2 : 2)
      npc.userData = { speed: 2.5 + Math.random() * 1.5, startX: npc.position.x }
      t.add(npc)
      npcs.push(npc)
    }
    if (theme === 'pedestrian_courtesy' || isPed) {
      const pBodyG = new THREE.CylinderGeometry(0.2, 0.2, 0.7, 6)
      const pBodyM = new THREE.MeshToonMaterial({ color: 0xffcc88 })
      const ped = new THREE.Mesh(pBodyG, pBodyM)
      ped.position.set(8, 0.55, 7)
      t.add(ped)
      const headG = new THREE.SphereGeometry(0.18, 8, 8)
      const headM = new THREE.MeshToonMaterial({ color: 0xffcc88 })
      const head = new THREE.Mesh(headG, headM)
      head.position.y = 0.55
      ped.add(head)
      ped.userData.isPed = true
    }
    if (theme.includes('school') || theme.includes('children')) {
      for (let i = 0; i < 3; i++) {
        const chBody = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 6), new THREE.MeshToonMaterial({ color: [0xff6666, 0x66ccff, 0xffcc00][i] }))
        chBody.position.set(6 + i * 2, 0.45, 6.5)
        const chHead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), new THREE.MeshToonMaterial({ color: 0xffcc88 }))
        chHead.position.y = 0.4
        chBody.add(chHead)
        t.add(chBody)
      }
    }
    if (theme.includes('market')) {
      const stallG = new THREE.BoxGeometry(2, 1.2, 1.5)
      const stallM = new THREE.MeshToonMaterial({ color: 0xcc6633 })
      const stall = new THREE.Mesh(stallG, stallM)
      stall.position.set(-10, 0.6, 7)
      t.add(stall)
      const awningG = new THREE.PlaneGeometry(2.4, 1.6)
      const awningM = new THREE.MeshToonMaterial({ color: 0xdd4444, side: THREE.DoubleSide })
      const awning = new THREE.Mesh(awningG, awningM)
      awning.rotation.x = -0.3
      awning.position.set(0, 0.7, 1)
      stall.add(awning)
    }
    if (theme.includes('temple') || theme.includes('festival')) {
      const tmG = new THREE.BoxGeometry(3, 2, 2)
      const tmM = new THREE.MeshToonMaterial({ color: 0xcc8844 })
      const temple = new THREE.Mesh(tmG, tmM)
      temple.position.set(-10, 1, -7)
      t.add(temple)
      const domeG = new THREE.SphereGeometry(0.8, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2)
      const domeM = new THREE.MeshToonMaterial({ color: 0xddaa44 })
      const dome = new THREE.Mesh(domeG, domeM)
      dome.position.y = 1
      temple.add(dome)
    }
    cam.position.set(8, 14, 22)
    cam.lookAt(0, 0, 0)
    const start = performance.now()
    const animate = () => {
      const animId = requestAnimationFrame(animate)
      this._bAnimId = animId
      const elapsed = (performance.now() - start) / 1000
      car.position.x = Math.sin(elapsed * 1.8) * 16
      car.position.z = Math.sin(elapsed * 1.8) * 0.3
      car.rotation.y = Math.sin(elapsed * 1.8) * 0.06
      trafficPhase = (elapsed % 6) / 6
      signalMeshes.forEach((s, i) => {
        const activePhase = i
        s.material.opacity = Math.floor(trafficPhase * 3) === activePhase ? 1.0 : 0.2
      })
      npcs.forEach((npc) => {
        npc.position.x += npc.userData.speed * 0.016
        if (npc.position.x > 30) {npc.position.x = -30}
      })
      t.children.forEach((c) => {
        if (c.userData && c.userData.isPed) {
          c.position.z = 7 + Math.sin(elapsed * 0.8) * 1.5
        }
      })
      cam.position.x = 8 + Math.sin(elapsed * 0.15) * 3
      cam.lookAt(0, 0, 0)
      renderer.render(scene, cam)
    }
    animate()
    this._bScene = scene
    this._bCamera = cam
    this._bRenderer = renderer
  },
  _selectVehicle(vehicleId) {
    S.vehicle = vehicleId.charAt(0).toUpperCase() + vehicleId.slice(1)
    save()
    toast(` Vehicle set to ${vehicleId}`, '#34d399')

    const lv = this.cur
    if (lv) {this._selSyl('practical')}
  },
  selectMode(mode) {
    this.curMode = mode
    const lv = this.cur
    if (lv) {this._selSyl('practical')}
  },
  dispatchStart(mode) {
    const lv = this.cur || (window.LVS && window.LVS[0]) || { id: 1 }
    const availModes = lv.modes || ['car']
    const chosenMode = mode || this.curMode || availModes[0]
    
    this.curMode = chosenMode
    localStorage.setItem('traffic_lv', lv.id)
    localStorage.setItem('traffic_mode', chosenMode)

    let vehParam = 'car'
    if (chosenMode === 'pedestrian') {
      vehParam = 'pedestrian'
    } else if (chosenMode === 'bike') {
      vehParam = 'bike'
    } else if (chosenMode === 'chaos') {
      vehParam = (S.vehicle || 'car').toLowerCase()
    } else if (S.vehicle) {
      vehParam = S.vehicle.toLowerCase()
    }

    localStorage.setItem('traffic_veh', vehParam)
    window.location.href = `Driving.html?lv=${lv.id}&mode=${chosenMode}&veh=${vehParam}`
  },
  abortQuiz() {
    const quizEl = document.getElementById('screen-quiz')
    if (quizEl) {
      quizEl.classList.remove('active')
      quizEl.style.display = ''
      quizEl.style.opacity = ''
      quizEl.style.pointerEvents = ''
    }
    const lv = this.cur || (window.LVS && window.LVS.find(l => l.id == (this.qst?.lvId || 1))) || window.LVS?.[0]
    if (lv && lv.id) {
      this.showBriefing(lv.id, { step: 'exam' })
    } else {
      this.showLevels()
    }
  },
  showQuiz(mode, perf = null, opts = {}) {
    mode = mode || ui.curMode || (window.game && window.game.vehMode) || 'car';
    ui.curMode = mode;

    // Ensure this.cur is always a valid level object
    if (!this.cur) {
      const curLvId = (window.game && window.game._lv) || 1;
      this.cur = (window.LVS && window.LVS.find(l => l.id == curLvId)) || window.LVS?.[0] || {
        id: curLvId,
        name: 'Lesson ' + curLvId,
        themeType: 'traffic_safety',
        law: { sec: 'Motor Vehicles Act', off: 'Traffic Violation', fine: '₹500 - ₹2000' }
      };
    }
    const lv = this.cur;
    const lawSec = (lv.law && lv.law.sec) || 'Motor Vehicles Act';
    const lawOff = (lv.law && lv.law.off) || 'Traffic Violation';
    const lawFine = (lv.law && lv.law.fine) || '₹500 - ₹2000';
    const themeName = (lv.themeType || 'traffic_safety').replace(/_/g, ' ');

    let qs = lv.quiz && lv.quiz[mode] ? [...lv.quiz[mode]] : lv.quiz && lv.quiz.car ? [...lv.quiz.car] : null;

    if (perf && perf.violations && perf.violations.length > 0) {
      const tag = perf.violations[0];
      const correction = typeof CORRECTIVE_QUIZ !== 'undefined' ? CORRECTIVE_QUIZ[tag] : null;
      if (correction) {
        if (!qs) {qs = [];}
        qs = [...qs, { ...correction, o: [...correction.o] }];
      }
    }

    // Use AdaptiveQuiz engine for syllabus-based + violation-based questions
    let adaptiveQuestions = [];
    try {
      if (typeof AdaptiveQuiz !== 'undefined') {
        const adaptiveQuiz = new AdaptiveQuiz(lv.id || 1, perf);
        adaptiveQuestions = adaptiveQuiz.generateQuiz(3) || [];
      }
    } catch(aqe) {
      console.warn('[Quiz] Adaptive quiz generation error:', aqe);
    }
    
    if (!qs || qs.length === 0) {
      qs = [
        { q: `What is the primary traffic rule for "${lv.name || 'this scenario'}"?`, o: [lawSec + ' compliance and caution', 'Accelerate fast through intersections', 'Ignore traffic signals when late', 'Honk aggressively to clear the way'], a: 0 },
        { q: `What is the legal penalty for ${lawOff}?`, o: [`Fine of ${lawFine} and penalty points`, '₹50 instant cash reward', 'No penalty if you apologize', 'Verbal warning only'], a: 0 },
        { q: `What is the safe procedure in ${themeName} conditions?`, o: ['Maintain safe following distance and obey signs', 'Speed up to cross early', 'Overtake vehicles on blind turns', 'Drive on the sidewalk to avoid traffic'], a: 0 }
      ];
    }
    
    // Merge adaptive questions with base questions if available
    if (adaptiveQuestions.length > 0) {
      qs = [...adaptiveQuestions, ...qs];
    }

    // Ensure all questions are well-formed (deep-cloned options, valid 4 choices)
    const validQuestions = [];
    qs.forEach((rawQ) => {
      if (!rawQ || !rawQ.q || !Array.isArray(rawQ.o) || rawQ.o.length < 2) {return;}
      const q = {
        q: String(rawQ.q),
        o: rawQ.o.map(opt => String(opt || '')),
        a: typeof rawQ.a === 'number' ? rawQ.a : 0
      };
      while (q.o.length < 4) {q.o.push('None of the above');}
      q.o = q.o.slice(0, 4);
      
      // Shuffle options and update answer index
      const correctText = q.o[q.a];
      const rIdx = Math.floor(Math.random() * 4);
      q.o[q.a] = q.o[rIdx];
      q.o[rIdx] = correctText;
      q.a = rIdx;
      validQuestions.push(q);
    });

    this.qst = { qs: validQuestions.slice(0, 5), cur: 0, pass: 0, mode: mode };
    if (this.qst.qs.length === 0) {
      this._fq();
      return;
    }

    // Hide game canvas and pause game loop
    const gc = document.getElementById('gc');
    if (gc) {gc.classList.remove('on');}
    if (window.game) {window.game.playing = false;}

    this._rq();
    this._syncUrl({ screen: 'quiz', lv: lv.id }, opts)
    this.show('screen-quiz', { direction: 'forward', instant: true });
  },
  _rq() {
    const s = this.qst,
      q = s.qs[s.cur]
    document.getElementById('qd').innerHTML = s.qs.map((_, i) => `<div class="qdt ${i < s.cur ? 'dn' : i === s.cur ? 'cu' : ''}"></div>`).join('')
    document.getElementById('qa').innerHTML =
      `<div class="qcard"><div class="qq"><span>Q${s.cur + 1}</span>${q.q}</div><div class="qopts">${q.o.map((o, i) => `<button type="button" class="qo" data-ui-action="answer-q" data-q-idx="${i}">${o}</button>`).join('')}</div><div class="qfb" id="qfb"></div></div>`
    document.getElementById('qnxt').style.display = 'none'
  },
  _aq(idx) {
    const s = this.qst,
      q = s.qs[s.cur]
    document.querySelectorAll('.qo').forEach((o) => (o.disabled = true))
    document.querySelectorAll('.qo')[idx].classList.add(idx === q.a ? 'ok' : 'no')
    if (idx !== q.a) {document.querySelectorAll('.qo')[q.a].classList.add('rv')}
    const fb = document.getElementById('qfb')
    if (idx === q.a) {
      fb.textContent = ' Correct!'
      fb.className = 'qfb ok'
      s.pass++
      sfx.play('ok')
    } else {
      fb.textContent = ` Incorrect. Correct: "${q.o[q.a]}"`
      fb.className = 'qfb no'
      sfx.play('error')
    }
    const nb = document.getElementById('qnxt')
    nb.style.display = 'inline-block'
    nb.textContent = s.cur < s.qs.length - 1 ? 'Next  ' : 'See Results  '
  },
  nextQ() {
    const s = this.qst
    s.cur++
    if (s.cur < s.qs.length) {this._rq()}
    else {this._fq()}
  },
  _fq() {
    const s = this.qst
    if (s.pass < s.qs.length) {
      toast(` ${s.pass}/${s.qs.length} correct  retry!`, '#ff3b30')
      setTimeout(() => this.showQuiz(s.mode), 900)
      return
    }
    if (s.mode === 'final') {
      this.showResults(window.game?.fs || 100, window.game?.fst || { vio: 0 })
    } else {
      const lv = this.cur || (window.LVS && window.LVS.find(l => l.id == (this.qst?.lvId || 1))) || window.LVS?.[0]
      if (lv && lv.id) {
        if (!S.comp[lv.id]) {S.comp[lv.id] = {}}
        if (!S.comp[lv.id].modes) {S.comp[lv.id].modes = {}}
        S.comp[lv.id].modes[s.mode || 'practice'] = true
        S.comp[lv.id].completed = true
        S.comp[lv.id].finalQuiz = true

        const rawScore = window.game?.fs || 100
        const doubleXpApplied = !window.game?.fst?.doubleXpApplied && Boolean(S.doubleXp)
        const finalScore = doubleXpApplied ? Math.round(rawScore * 2) : rawScore
        if (doubleXpApplied) {
          S.doubleXp = false
          toast('2x XP Boost applied!', '#38bdf8')
        }
        const prevScore = S.comp[lv.id].score || 0
        S.comp[lv.id].score = Math.max(finalScore, prevScore)
        S.comp[lv.id].time = Date.now()
        // Idempotent accrual: showResults() runs right after this block and used to
        // add score + civic a SECOND time. Count once per (level, score).
        const _countKey = lv.id + ':' + finalScore
        if (S._counted !== _countKey) {
          S._counted = _countKey
          S.total = (S.total || 0) + finalScore
        }

        // Award first-pass Academy Quiz Bounty when completed in Academy directly
        let quizReward = 0
        let quizTokenReward = 0
        if (!S.examRewarded) {S.examRewarded = {}}
        if (!window.game?.fst?.fromDriving && !S.examRewarded[lv.id]) {
          S.examRewarded[lv.id] = true
          quizReward = 500
          quizTokenReward = 15
          const curW = Number.isFinite(S.wallet) ? S.wallet : 50000
          S.wallet = Math.max(0, curW + quizReward)
          S.walletUpdatedAt = new Date().toISOString()
          S.missionTokens = (Number.isFinite(S.missionTokens) ? S.missionTokens : 0) + quizTokenReward
          S.tokensUpdatedAt = S.walletUpdatedAt
          if (window.WalletHistory) {
            window.WalletHistory.earn('quiz_reward', quizReward, { levelId: lv.id, levelName: lv.name })
            if (typeof window.WalletHistory.earnTokens === 'function') {
              window.WalletHistory.earnTokens('mission_token', quizTokenReward, { levelId: lv.id, source: 'academy_quiz' })
            }
          }
          const hwalletEl = document.getElementById('hwallet')
          if (hwalletEl) hwalletEl.textContent = '₹' + S.wallet.toLocaleString('en-IN')
          const tokenEl = document.getElementById('mission-tokens')
          if (tokenEl) tokenEl.textContent = S.missionTokens.toLocaleString('en-IN')
        }
        if (lv.badge && !S.badges.includes(lv.badge.id)) {S.badges.push(lv.badge.id)}

        const completedCount = Object.keys(S.comp).length
        if (completedCount >= 10 && !S.badges.includes('level_10')) {S.badges.push('level_10')}
        if (completedCount >= 20 && !S.badges.includes('level_20')) {S.badges.push('level_20')}
        if (completedCount >= 30 && !S.badges.includes('level_30')) {S.badges.push('level_30')}
        if (completedCount >= 40 && !S.badges.includes('level_40')) {S.badges.push('level_40')}
        const _total = levelTotal();
        if (completedCount >= _total && !S.badges.includes('level_52')) {S.badges.push('level_52')}
        if (completedCount >= _total && !S.badges.includes('traffic_hero')) {S.badges.push('traffic_hero')}

        const vioCount = window.game?.fst?.vio || 0
        const civicGain = vioCount === 0 ? 25 : vioCount <= 2 ? 10 : vioCount <= 4 ? 3 : 0
        S.civicScore = (S.civicScore || 0) + civicGain

        if (!S.violationHistory) {S.violationHistory = {}
        ;}(window.game?.violationsLog || []).forEach((v) => {
          S.violationHistory[v] = (S.violationHistory[v] || 0) + 1
        })
        const tiers = [
          { at: 500, id: 'civic_platinum', label: 'Platinum Citizen' },
          { at: 250, id: 'civic_gold', label: 'Gold Citizen' },
          { at: 100, id: 'civic_silver', label: 'Silver Citizen' },
          { at: 25, id: 'civic_bronze', label: 'Bronze Citizen' }
        ]
        tiers.forEach((t) => {
          if (S.civicScore >= t.at && !S.badges.includes(t.id)) {
            S.badges.push(t.id)
            toast(` ${t.label} unlocked!`, '#a855f7')
          }
        })
      }
      save({ immediate: true })
      toast(`${(s.mode || 'practice').charAt(0).toUpperCase() + (s.mode || 'practice').slice(1)} quiz passed`, '#00c851')
      const resultScore = (S.comp && lv && lv.id && S.comp[lv.id]?.score) || (window.game?.fs || 100)
      const resultStats = Object.assign({ vio: 0 }, window.game?.fst || {}, {
        reward: (window.game?.fst?.reward || 0) + (typeof quizReward === 'number' ? quizReward : 0),
        tokenReward: typeof quizTokenReward === 'number' ? quizTokenReward : 0,
        doubleXpApplied: Boolean(window.game?.fst?.doubleXpApplied)
      })
      if (window.location.pathname.toLowerCase().includes('driving')) {
        this.showResults(resultScore, resultStats);
      } else {
        const sc = (window.Scenario2DData || {})[lv && lv.themeType];
        if (sc) {
          this.show2D(lv.themeType, () => {
            this.showResults(resultScore, resultStats);
          });
          return;
        }
        this.showResults(resultScore, resultStats);
      }
    }
  },
  showResults(score, stats) {
    const lv = this.cur || (window.LVS && window.LVS[0])
    if (lv && lv.id) {
      const prev = S.comp[lv.id]?.score || 0
      S.comp[lv.id] = { ...S.comp[lv.id], score: Math.max(score, prev), time: Date.now(), finalQuiz: true, completed: true }
      if (!S.comp[lv.id].modes) {S.comp[lv.id].modes = {}}
      S.comp[lv.id].modes.learn = true
      S.comp[lv.id].modes.practice = true
      // Skip if the quiz-pass block just counted this exact (level, score)
      const _countKey = lv.id + ':' + score
      if (S._counted !== _countKey) {
        S._counted = _countKey
        S.total = (S.total || 0) + score
        const vioCount = stats?.vio || 0
        const civicGain = vioCount === 0 ? 25 : vioCount <= 2 ? 10 : vioCount <= 4 ? 3 : 0
        S.civicScore = (S.civicScore || 0) + civicGain
      }
    } else {
      const vioCount = stats?.vio || 0
      const civicGain = vioCount === 0 ? 25 : vioCount <= 2 ? 10 : vioCount <= 4 ? 3 : 0
      S.civicScore = (S.civicScore || 0) + civicGain
    }
    if (!S.violationHistory) {S.violationHistory = {}
    ;}(stats?.violations || window.game?.violationsLog || []).forEach((v) => {
      S.violationHistory[v] = (S.violationHistory[v] || 0) + 1
    })
    ;[
      { at: 500, id: 'civic_platinum', label: 'Platinum Citizen' },
      { at: 250, id: 'civic_gold', label: 'Gold Citizen' },
      { at: 100, id: 'civic_silver', label: 'Silver Citizen' },
      { at: 25, id: 'civic_bronze', label: 'Bronze Citizen' }
    ].forEach((t) => {
      if (S.civicScore >= t.at && !S.badges.includes(t.id)) {
        S.badges.push(t.id)
        toast(` ${t.label} unlocked!`, '#a855f7')
      }
    })
    save()
    let be = null
    // `lv` can be undefined when LVS failed to populate; lv.badge was read
    // outside the `if (lv && lv.id)` guard above and threw a TypeError.
    if (lv && lv.badge && !S.badges.includes(lv.badge.id)) {
      S.badges.push(lv.badge.id)
      be = lv.badge
    }
    if (!S.badges.includes('signal_master') && Object.keys(S.comp).length >= 5 && !stats.vio) {S.badges.push('signal_master')}
    if (S.badges.includes('traffic_hero') && !S.badges.includes('smart_citizen')) {S.badges.push('smart_citizen')}


    const completedCount = Object.keys(S.comp).length
    if (completedCount >= 10 && !S.badges.includes('level_10')) {S.badges.push('level_10')}
    if (completedCount >= 20 && !S.badges.includes('level_20')) {S.badges.push('level_20')}
    if (completedCount >= 30 && !S.badges.includes('level_30')) {S.badges.push('level_30')}
    if (completedCount >= 40 && !S.badges.includes('level_40')) {S.badges.push('level_40')}
    const _total = levelTotal();
        if (completedCount >= _total && !S.badges.includes('level_52')) {S.badges.push('level_52')}
    if (completedCount >= _total && !S.badges.includes('traffic_hero')) {S.badges.push('traffic_hero')}


    const themeTypes = {
      pedestrian_expert: ['pedestrian_courtesy', 'pedestrian_priority', 'pedestrian', 'crosswalk'],
      night_driver: ['night', 'night_driving', 'night_monsoon', 'blind_corner', 'zero_visibility'],
      weather_pro: ['rain', 'rain_driving', 'puddle_etiquette', 'weather', 'monsoon', 'flood'],
      emergency_hero: ['ambulance', 'emergency', 'ambulance_priority', 'hospital'],
      parking_master: ['parking', 'street_parking', 'respectful_parking', 'parking_rules']
    }


    for (const [badgeId, themes] of Object.entries(themeTypes)) {
      if (S.badges.includes(badgeId)) {continue}
      const categoryLevels = LVS.filter(l => themes.some(t => (l.themeType || '').includes(t)))
      const completedCategoryLevels = categoryLevels.filter(l => S.comp[l.id])
      if (completedCategoryLevels.length >= categoryLevels.length && categoryLevels.length > 0) {
        S.badges.push(badgeId)
      }
    }

    save({ immediate: true })
    const rico = document.getElementById('rico')
    if (rico) {rico.innerHTML = window.TrafficIcons ? window.TrafficIcons.svg('trophy', 42) : ''}
    const rtit = document.getElementById('rtit')
    if (rtit) {rtit.textContent = 'Lesson Complete'}
    const rsub = document.getElementById('rsub')
    if (rsub) {rsub.textContent = (lv.name || 'Lesson') + ' — Well done!'}

    // Generate and store certificate data for sharing
    const certData = this._generateCertificateData(lv, score, stats)
    window.LAST_CERTIFICATE = certData
    const walletDisp = Number.isFinite(S.wallet) ? S.wallet : 50000
    const rcard = document.getElementById('rcard')
    if (rcard) {
      rcard.innerHTML = `<div class="rr"><span class="rl">Score</span><span class="rv">${Math.round(score)} XP${stats?.doubleXpApplied ? ' (2x Boost)' : ''}</span></div><div class="rr"><span class="rl">Quiz</span><span class="rv">Passed</span></div>${stats?.fin ? `<div class="rr"><span class="rl">Fines issued</span><span class="rv" style="color:var(--red)">${stats.fin}</span></div>` : ''}<div class="rr"><span class="rl">Violations</span><span class="rv" style="color:${stats?.vio ? 'var(--red)' : 'var(--green)'}">${stats?.vio || 'None'}</span></div><div class="rr"><span class="rl">Level</span><span class="rv">${lv.id} / ${levelTotal()}</span></div>
${stats?.reward ? `<div class="rr"><span class="rl" style="color:var(--green, #059669)">Level Reward</span><span class="rv" style="color:var(--green, #059669)">+₹${stats.reward.toLocaleString('en-IN')}</span></div>` : ''}
${stats?.tokenReward ? `<div class="rr"><span class="rl" style="color:#a855f7">Mission Tokens</span><span class="rv" style="color:#a855f7">+${stats.tokenReward} Tokens</span></div>` : ''}
${stats?.fineAmt ? `<div class="rr"><span class="rl" style="color:#ff3b30">Fines Deducted</span><span class="rv" style="color:#ff3b30">-₹${stats.fineAmt.toLocaleString('en-IN')}</span></div>` : ''}
<div class="rr" style="margin-top:10px; border-top:1px solid var(--line, rgba(0,0,0,0.15)); padding-top:10px;"><span class="rl">Career Wallet</span><span class="rv" style="color:var(--accent, #b45309); font-weight:700;">₹${walletDisp.toLocaleString('en-IN')}</span></div>
<div style="margin-top: 16px; display: flex; gap: 8px; flex-wrap: wrap;">
  <button type="button" class="btn btn-p" data-ui-action="dl-cert" style="flex: 1; min-width: 140px;">
    Download Certificate
  </button>
  <button type="button" class="btn btn-g" data-ui-action="share-cert" style="flex: 1; min-width: 140px;">
    Share Certificate
  </button>
</div>`
    }
    this.show('screen-results', { direction: 'forward' });
    if (stats && !stats.vio && Math.random() < 0.15 && typeof grantMysteryReward === 'function') {
      setTimeout(() => { try { grantMysteryReward() } catch (_e) {} }, 350)
    }
    // "Next Module" only means something when there IS a next lesson.
    const rnxt = document.getElementById('rnxt');
    if (rnxt) {
      const list = window.LVS || [];
      const idx = list.findIndex(l => l && lv && l.id === lv.id);
      rnxt.style.display = (idx >= 0 && list[idx + 1]) ? 'inline-block' : 'none';
    }
    if (window.sfx && typeof window.sfx.play === 'function') {sfx.play('win')}
  },
  // "Next Module →" on the results screen. The button is wired in both pages
  // but this function did not exist anywhere, so clicking it threw
  // "ui.goNext is not a function".
  goNext() {
    const list = window.LVS || [];
    const lv = this.cur || list[0];
    const idx = list.findIndex(l => l && lv && l.id === lv.id);
    const next = (idx >= 0) ? list[idx + 1] : null;
    if (!next) {
      // Last lesson of the course: back to the level grid.
      this.showLevels();
      return;
    }
    this.cur = next;
    this.dispatchStart(this.curMode);
  },
  challanHistory: [],
  issueChallan(off, sec, amt, loc, cb) {
    this.cq.push({ off, sec, amt, loc, cb })
    if (!this.cbusy) {this._nc()}
  },
  _nc() {
    if (!this.cq.length) {
      this.cbusy = false
      return
    }
    this.cbusy = true
    const c = this.cq.shift()
    try {
      const cId = 'MTP/2026/' + (Math.floor(Math.random() * 90000) + 10000)
      const cTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      const challanItem = { id: cId, off: c.off, sec: c.sec, amt: c.amt, loc: c.loc || ' Mumbai', time: cTime }
      if (!this.challanHistory) {this.challanHistory = []}
      this.challanHistory.push(challanItem)
      this._updateChallanSummaryBox()

      const vf = document.getElementById('vflash')
      if (vf) {
        vf.classList.remove('flash')
        void vf.offsetWidth
        vf.classList.add('flash')
      }
      const cnumEl = document.getElementById('cnum')
      if (cnumEl) {cnumEl.textContent = cId}
      const coffEl = document.getElementById('coff')
      if (coffEl) {coffEl.textContent = c.off}
      const clawEl = document.getElementById('claw')
      if (clawEl) {clawEl.textContent = c.sec}
      const camtEl = document.getElementById('camt')
      if (camtEl) {camtEl.textContent = c.amt}
      const locEl = document.getElementById('cloc')
      if (locEl) {locEl.textContent = c.loc || ' Mumbai'}
      const covEl = document.getElementById('cov')
      if (covEl) {covEl.classList.add('on')}
      this._ccb = c.cb || null
      if (game.playing) {game.pause = true}
      sfx.play('challan')
    } catch (e) {
      console.warn('Challan display error:', e)
      this.cbusy = false
      if (this.cq.length > 0) {
        setTimeout(() => this._nc(), 100)
      }
    }
  },
  _updateChallanSummaryBox() {
    const csb = document.getElementById('challan-summary-box')
    if (!csb) {return}
    const totalCount = (this.challanHistory || []).length
    if (totalCount === 0) {
      csb.style.display = 'none'
      return
    }
    csb.style.display = 'flex'
    let totalAmt = 0
    this.challanHistory.forEach(item => {
      const num = parseInt(String(item.amt || '').replace(/[^0-9]/g, '')) || 500
      totalAmt += num
    })
    const latest = this.challanHistory[this.challanHistory.length - 1]
    const titleEl = document.getElementById('csb-title')
    const subEl = document.getElementById('csb-sub')
    if (titleEl) {titleEl.textContent = ' ' + (latest ? latest.off : 'E-Challan')}
    if (subEl) {subEl.textContent = `${totalCount} Violation${totalCount > 1 ? 's' : ''} (₹${totalAmt.toLocaleString('en-IN')})`}
  },
  dismissChallan() {
    const cov = document.getElementById('cov')
    const cvc = document.getElementById('cvc-main')

    if (cvc) {
      try {
        const rect = cvc.getBoundingClientRect()
        const clone = cvc.cloneNode(true)
        clone.id = ''
        clone.style.position = 'fixed'
        clone.style.top = rect.top + 'px'
        clone.style.left = rect.left + 'px'
        clone.style.width = rect.width + 'px'
        clone.style.height = rect.height + 'px'
        clone.style.margin = '0'
        clone.style.zIndex = getComputedStyle(document.documentElement).getPropertyValue('--z-modal').trim() || '100001'
        clone.style.transition = 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)'
        document.body.appendChild(clone)

        setTimeout(() => {
          clone.style.transform = 'scale(0.2)'
          clone.style.top = window.innerHeight - 150 + 'px'
          clone.style.left = window.innerWidth - 150 + 'px'
          clone.style.opacity = '0'
        }, 20)

        setTimeout(() => {
          clone.remove()
        }, 500)
      } catch (e) {
        console.warn('Challan animation error:', e)
      }
    }

    if (cov) {cov.classList.remove('on')}
    this._updateChallanSummaryBox()

    setTimeout(() => {
      if (this._ccb) {
        this._ccb()
        this._ccb = null
      }
      if (game.playing) {game.pause = false}
      this.cbusy = false
      setTimeout(() => this._nc(), 80)
    }, 500)
  },
  openChallanHistoryModal() {
    const modal = document.getElementById('challan-history-modal')
    if (!modal) {return}
    const list = document.getElementById('chm-list')
    const totalValEl = document.getElementById('chm-total-val')
    const history = this.challanHistory || []

    let totalAmt = 0
    if (list) {
      if (history.length === 0) {
        list.innerHTML = '<div class="chm-empty">No violations recorded yet. Keep driving safely!</div>'
      } else {
        list.replaceChildren()
        history.forEach((item, idx) => {
          const num = parseInt(String(item.amt || '').replace(/[^0-9]/g, ''), 10) || 500
          totalAmt += num
          const row = document.createElement('div')
          row.className = 'chm-item'
          const header = document.createElement('div')
          header.className = 'chm-item-header'
          const offEl = document.createElement('span')
          offEl.className = 'chm-item-off'
          offEl.textContent = '#' + (idx + 1) + '. ' + (item.off || '')
          const amtEl = document.createElement('span')
          amtEl.className = 'chm-item-amt'
          amtEl.textContent = item.amt || '₹500'
          header.append(offEl, amtEl)
          const meta = document.createElement('div')
          meta.className = 'chm-item-meta'
          const secEl = document.createElement('span')
          secEl.textContent = ' ' + (item.sec || 'Traffic Regulation')
          const locEl = document.createElement('span')
          locEl.textContent = (item.time || '') + ' • ' + (item.loc || 'Mumbai')
          meta.append(secEl, locEl)
          row.append(header, meta)
          list.appendChild(row)
        })
      }
    }
    if (totalValEl) {totalValEl.textContent = '₹' + totalAmt.toLocaleString('en-IN')}
    modal.classList.add('on')
  },
  closeChallanHistoryModal() {
    const modal = document.getElementById('challan-history-modal')
    if (modal) {modal.classList.remove('on')}
  },
  
  // ─── CERTIFICATE GENERATION ───
  _generateCertificateData(lv, score, stats) {
    const now = new Date();
    const certId = 'MTH-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).substr(2, 4).toUpperCase();
    return {
      id: certId,
      levelId: lv.id,
      levelName: lv.name,
      moduleName: lv.module?.name || 'Unknown',
      score: Math.round(score),
      violations: stats?.vio || 0,
      date: now.toISOString(),
      dateFormatted: now.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
      studentName: S?.name || 'Traffic Hero',
      studentId: S?.studentId || 'STU-' + Math.floor(100000 + Math.random() * 900000),
      civicScore: S?.civicScore || 0,
      wallet: Number.isFinite(S?.wallet) ? S.wallet : 50000,
      badge: lv.badge?.id || null,
      verificationUrl: `${window.location.origin}/verify-cert.html?id=${certId}`
    };
  },
  
  downloadCertificate() {
    if (!window.LAST_CERTIFICATE) {
      toast('No certificate data available', '#ef4444');
      return;
    }
    
    const cert = window.LAST_CERTIFICATE;
    const element = document.createElement('div');
    element.style.cssText = 'position:fixed;left:-9999px;top:0;width:800px;padding:40px;background:white;color:#1a1a2e;font-family:"Inter",sans-serif;';
    element.innerHTML = this._getCertificateHTML(cert);
    document.body.appendChild(element);
    
    const opt = {
      margin: 0,
      filename: `Traffic_Academy_Certificate_${cert.id}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF: { unit: 'px', format: 'a4', orientation: 'landscape' }
    };
    
    if (window.html2pdf) {
      window.html2pdf().set(opt).from(element).save().then(() => {
        element.remove();
        toast(' Certificate downloaded!', '#34d399');
      }).catch(() => {
        element.remove();
        toast(' Download failed', '#ef4444');
      });
    } else {
      element.remove();
      toast(' PDF library not loaded', '#ef4444');
    }
  },
  
  shareCertificate() {
    if (!window.LAST_CERTIFICATE) {
      toast('No certificate to share', '#ef4444');
      return;
    }
    
    const cert = window.LAST_CERTIFICATE;
    const shareUrl = cert.verificationUrl;
    const shareText = ` I earned the "${cert.levelName}" certificate from Mumbai Traffic Hero Academy! Score: ${cert.score.toLocaleString('en-IN')} XP | Civic Score: ${cert.civicScore} | Verify: ${shareUrl}`;
    
    if (navigator.share) {
      navigator.share({ title: 'My Traffic Academy Certificate', text: shareText, url: shareUrl })
        .then(() => toast(' Shared!', '#34d399'))
        .catch(() => {});
    } else {
      // Copy to clipboard fallback
      navigator.clipboard.writeText(shareText).then(() => {
        toast(' Certificate link copied to clipboard!', '#34d399');
      }).catch(() => {
        prompt('Copy this link to share:', shareText);
      });
    }
  },
  
  _getCertificateHTML(cert) {
    return `
      <div style="border: 4px solid #f2b84b; border-radius: 20px; padding: 40px; max-width: 720px; margin: 0 auto; background: linear-gradient(135deg, #fff 0%, #fef9f0 100%);">
        <!-- Header -->
        <div style="text-align: center; margin-bottom: 30px; border-bottom: 2px solid #f2b84b; padding-bottom: 20px;">
          <div style="display: flex; align-items: center; justify-content: center; gap: 16px; margin-bottom: 16px;">
            <img src="../Icon.png" alt="CoL" style="height: 60px;" onerror="this.style.display='none'">
            <img src="mumbai-police-logo.png" alt="MTP" style="height: 60px;" onerror="this.style.display='none'">
          </div>
          <h1 style="font-family: 'Instrument Serif', serif; font-size: 2.5rem; color: #1a1a2e; margin: 0 0 8px; font-weight: 700;">Certificate of Completion</h1>
          <p style="font-size: 1.1rem; color: #666; margin: 0;">Mumbai Traffic Hero Academy</p>
        </div>
        
        <!-- Certificate ID -->
        <div style="text-align: center; margin-bottom: 24px; font-family: 'Space Mono', monospace; font-size: 0.85rem; color: #888;">
          Certificate ID: <strong style="color: #f2b84b;">${cert.id}</strong>
        </div>
        
        <!-- Recipient -->
        <div style="background: #f8fafc; border-radius: 12px; padding: 24px; margin-bottom: 24px; text-align: center;">
          <p style="font-size: 0.85rem; color: #888; margin: 0 0 8px; text-transform: uppercase; letter-spacing: 0.1em;">Awarded to</p>
          <p style="font-family: 'Instrument Serif', serif; font-size: 2rem; color: #1a1a2e; font-weight: 700; margin: 0 0 4px;">${cert.studentName}</p>
          <p style="font-size: 0.85rem; color: #888; margin: 0;">Student ID: ${cert.studentId}</p>
        </div>
        
        <!-- Achievement -->
        <div style="background: linear-gradient(135deg, #f2b84b 0%, #f59e0b 100%); border-radius: 12px; padding: 24px; margin-bottom: 24px; text-align: center; color: #1a1a2e;">
          <p style="font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.1em; margin: 0 0 8px;">Successfully Completed</p>
          <p style="font-family: 'Instrument Serif', serif; font-size: 1.8rem; font-weight: 700; margin: 0 0 4px;">${cert.levelName}</p>
          <p style="font-size: 1rem; opacity: 0.9; margin: 0;">${cert.moduleName} — Level ${cert.levelId}</p>
        </div>
        
        <!-- Stats Grid -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px;">
          <div style="background: #f0fdf4; border-radius: 12px; padding: 16px; text-align: center;">
            <p style="font-size: 2rem; font-weight: 800; color: #059669; margin: 0; font-family: 'Space Mono', monospace;">${cert.score.toLocaleString('en-IN')}</p>
            <p style="font-size: 0.75rem; color: #666; margin-top: 4px; text-transform: uppercase;">Score (XP)</p>
          </div>
          <div style="background: #fff7ed; border-radius: 12px; padding: 16px; text-align: center;">
            <p style="font-size: 2rem; font-weight: 800; color: #d97706; margin: 0; font-family: 'Space Mono', monospace;">${cert.violations === 0 ? 'Perfect' : cert.violations}</p>
            <p style="font-size: 0.75rem; color: #666; margin-top: 4px; text-transform: uppercase;">Violations</p>
          </div>
          <div style="background: #eff6ff; border-radius: 12px; padding: 16px; text-align: center;">
            <p style="font-size: 2rem; font-weight: 800; color: #2563eb; margin: 0; font-family: 'Space Mono', monospace;">${cert.civicScore}</p>
            <p style="font-size: 0.75rem; color: #666; margin-top: 4px; text-transform: uppercase;">Civic Score</p>
          </div>
          <div style="background: #fafafa; border-radius: 12px; padding: 16px; text-align: center;">
            <p style="font-size: 1.5rem; font-weight: 800; color: #f2b84b; margin: 0; font-family: 'Space Mono', monospace;">₹${cert.wallet.toLocaleString('en-IN')}</p>
            <p style="font-size: 0.75rem; color: #666; margin-top: 4px; text-transform: uppercase;">Wallet</p>
          </div>
        </div>
        
        <!-- Date & Verification -->
        <div style="border-top: 1px solid #e5e7eb; padding-top: 16px; text-align: center; font-size: 0.85rem; color: #666;">
          <p style="margin: 0 0 8px;">Completed on <strong>${cert.dateFormatted}</strong></p>
          <p style="margin: 0 0 8px;">Verify at: <a href="${cert.verificationUrl}" style="color: #f2b84b; text-decoration: none;">${cert.verificationUrl}</a></p>
          <p style="margin: 0; font-size: 0.75rem;">© ${new Date().getFullYear()} Mumbai Traffic Hero Academy — Class Of Learners</p>
        </div>
        
        <!-- Badge if earned -->
        ${cert.badge ? `
        <div style="margin-top: 16px; padding-top: 16px; border-top: 1px dashed #e5e7eb; text-align: center;">
          <span style="display:inline-flex;justify-content:center;">${window.TrafficIcons ? window.TrafficIcons.resolve(BADGES.find(b => b.id === cert.badge)?.icon || "medal", 32) : ""}</span>
          <p style="margin: 8px 0 0; font-weight: 700; color: #f2b84b;">${BADGES.find(b => b.id === cert.badge)?.name || 'Special Badge'}</p>
        </div>` : ''}
      </div>
    `;
  },

  show2D(scenarioId, onDone) {
    // The scenario table lives in scenario2d.js, which is an IIFE - it exports
    // it as window.Scenario2DData and the renderer as window.Scenario2D. This
    // used to read a bare `SCENARIOS` and call `initScenario2D`, neither of
    // which exists anywhere, so the 2D screen never opened and the complete
    // renderer behind it was orphaned.
    const data = window.Scenario2DData || {};
    const sc = data[scenarioId];
    if (!sc) {
      console.warn('[ui] Scenario not found:', scenarioId);
      if (typeof onDone === 'function') {onDone();}
      return;
    }
    this._cur2D = { ...sc, id: scenarioId };
    const titleEl = document.getElementById('s2d-title');
    if (titleEl) { titleEl.textContent = (sc.headline || sc.name || scenarioId);}
    this.show('screen-2d');
    const lvId = (this.cur && this.cur.id) || (this.qst && this.qst.lvId) || 1;
    const finish = () => { if (typeof onDone === 'function') {onDone();} else {this.showLevels();} };
    setTimeout(() => {
      if (window.Scenario2D) {
        window.Scenario2D.play(lvId, finish, scenarioId);
      } else {
        finish();
      }
    }, 100);
  },
  exit2D() {
    if (window.Scenario2D && typeof window.Scenario2D.destroy === 'function') {window.Scenario2D.destroy();}
    this._cur2D = null
    this.showLevels()
  },
  restart2D() {
    if (!this._cur2D) {return}
    const id = this._cur2D.id
    if (window.Scenario2D && typeof window.Scenario2D.destroy === 'function') {window.Scenario2D.destroy();}
    setTimeout(() => {
      if (window.Scenario2D) {
        const lvId = (this.cur && this.cur.id) || (this.qst && this.qst.lvId) || 1;
        window.Scenario2D.play(lvId, () => { this.showLevels(); }, id);
      }
    }, 100)
  },
});



const _genTex = (type) => {
  if (type === 'asphalt') {
    const tex = new THREE.TextureLoader().load('textures/road.webp')
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(4, 4)
    return tex
  }
  if (type === 'building') {
    const tex = new THREE.TextureLoader().load('textures/building.webp')
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(2, 2)
    return tex
  }
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')
  if (type === 'pave') {
    ctx.fillStyle = '#666666'
    ctx.fillRect(0, 0, 256, 256)
    ctx.strokeStyle = '#555555'
    ctx.lineWidth = 2
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        ctx.strokeRect(x, y, 32, 32)
      }
    }
  } else if (type === 'police') {
    ctx.fillStyle = '#2980b9'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#34495e'
    for (let y = 0; y < 256; y += 32) {
      ctx.fillRect(0, y, 256, 2)
    }
    for (let x = 0; x < 256; x += 64) {
      for (let y = 0; y < 256; y += 32) {
        ctx.fillRect(x + (y % 64 === 0 ? 32 : 0), y, 2, 32)
      }
    }
  } else if (type === 'hospital') {
    ctx.fillStyle = '#ecf0f1'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#bdc3c7'
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        ctx.strokeRect(x, y, 32, 32)
      }
    }
  } else if (type === 'bank') {
    ctx.fillStyle = '#7f8c8d'
    ctx.fillRect(0, 0, 256, 256)
    const grd = ctx.createLinearGradient(0, 0, 0, 256)
    grd.addColorStop(0, '#95a5a6')
    grd.addColorStop(1, '#7f8c8d')
    ctx.fillStyle = grd
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#2c3e50'
    for (let x = 0; x < 256; x += 40) {
      ctx.fillRect(x, 0, 8, 256)
    }
  } else if (type === 'temple') {
    ctx.fillStyle = '#d35400'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#e67e22'
    for (let y = 0; y < 256; y += 16) {
      ctx.fillRect(0, y, 256, 2)
    }
    for (let x = 0; x < 256; x += 32) {
      for (let y = 0; y < 256; y += 16) {
        ctx.fillRect(x + (y % 32 === 0 ? 16 : 0), y, 2, 16)
      }
    }
  } else if (type === 'shop') {
    ctx.fillStyle = '#f1c40f'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#d35400'
    for (let y = 0; y < 256; y += 128) {
      ctx.fillRect(0, y, 256, 16)
    }
  } else if (type === 'car') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#000000'
    ctx.fillRect(32, 32, 192, 64)
    ctx.fillRect(32, 160, 192, 64)
    ctx.fillStyle = '#c0392b'
    ctx.fillRect(16, 220, 64, 36)
    ctx.fillRect(176, 220, 64, 36)
    ctx.fillStyle = '#f1c40f'
    ctx.fillRect(16, 0, 64, 32)
    ctx.fillRect(176, 0, 64, 32)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  if (type === 'pave' || type === 'asphalt') {tex.repeat.set(4, 4)}
  else if (type === 'building' || type === 'bank' || type === 'temple' || type === 'police' || type === 'hospital') {tex.repeat.set(2, 2)}
  return tex
}

let gTex = null
const initGTex = () => {
  if (gTex) {return}
  gTex = {
    asphalt: _genTex('asphalt'),
    pave: _genTex('pave'),
    building: _genTex('building'),
    police: _genTex('police'),
    hospital: _genTex('hospital'),
    bank: _genTex('bank'),
    temple: _genTex('temple'),
    shop: _genTex('shop'),
    car: _genTex('car')
  }
}

const _buildVehicle = window._buildVehicle = (type, col, opts) => {
  // `opts.exact`  — deterministic model choice (see the Kenney pool below).
  // `opts.tintAll` — force the paint colour onto every body-ish material, not
  //                  just ones whose material is literally named body/paint.
  //                  Kenney GLB meshes usually are not, which is why a film's
  //                  black Fortuner kept rendering in its baked green.
  opts = opts || {}
  let baseModel = null
  let s = 1.20
  const normalizedType = (type || 'car').toLowerCase()

  // 1. Authentic Indian Two-Wheelers (Bikes, Scooters, Cycles)
  if (['bike', 'splendor', 'activa', 'scooter', 'cycle', 'bicycle', 'twowheeler'].includes(normalizedType)) {
    if (typeof window.IndianVehicles !== 'undefined' && typeof window.IndianVehicles.buildVehicle === 'function') {
      const bikeModel = window.IndianVehicles.buildVehicle(normalizedType === 'bike' ? 'splendor' : normalizedType, col)
      if (bikeModel) {
        const g = new THREE.Group()
        bikeModel.rotation.y = Math.PI
        g.add(bikeModel)
        g.type = normalizedType
        g.userData = Object.assign({}, bikeModel.userData, { halfW: bikeModel.userData?.halfW || 0.40, halfD: bikeModel.userData?.halfD || 0.95, isVehicle: true })
        return g
      }
    }
  }

  // 2. Authentic Indian Auto-Rickshaw (Mumbai CNG / Black & Yellow)
  if (['auto', 'rickshaw', 'auto_yellow', 'bajaj'].includes(normalizedType)) {
    if (typeof window.IndianVehicles !== 'undefined' && typeof window.IndianVehicles.buildVehicle === 'function') {
      const autoModel = window.IndianVehicles.buildVehicle('auto', col || 0x2e8b57)
      if (autoModel) {
        const g = new THREE.Group()
        autoModel.rotation.y = Math.PI
        g.add(autoModel)
        g.type = 'auto'
        g.userData = Object.assign({}, autoModel.userData, { halfW: autoModel.userData?.halfW || 0.70, halfD: autoModel.userData?.halfD || 1.35, isVehicle: true })
        const dpL = new THREE.Group(); dpL.position.set(0.70, 0.9, 0.3)
        const dpR = new THREE.Group(); dpR.position.set(-0.70, 0.9, 0.3)
        g.add(dpL, dpR)
        g.userData.doorPivotL = dpL; g.userData.doorPivotR = dpR
        return g
      }
    }
  }

  // 3. Authentic Mumbai BEST & School Buses
  if (['bus', 'school_bus', 'best_bus', 'double_decker'].includes(normalizedType)) {
    if (typeof window.IndianVehicles !== 'undefined' && typeof window.IndianVehicles.buildVehicle === 'function') {
      const busModel = window.IndianVehicles.buildVehicle('bus', col || 0xcc2222)
      if (busModel) {
        const g = new THREE.Group()
        busModel.rotation.y = Math.PI
        g.add(busModel)
        g.type = 'bus'
        g.userData = Object.assign({}, busModel.userData, { halfW: busModel.userData?.halfW || 1.35, halfD: busModel.userData?.halfD || 5.50, isVehicle: true })
        const dpL = new THREE.Group(); dpL.position.set(1.35, 0.9, 0.3)
        const dpR = new THREE.Group(); dpR.position.set(-1.35, 0.9, 0.3)
        g.add(dpL, dpR)
        g.userData.doorPivotL = dpL; g.userData.doorPivotR = dpR
        return g
      }
    }
  }

  // 4. Supercars & Custom Rides (White Supercar, Cyan Sports, BMW M4, Nilu 27, Cyberpunk Bike, Lambo, Green Bus)
  if (['supercar_white', 'car_supercar_white', 'white_supercar', 'supercar'].includes(normalizedType)) {
    const src = window.PRELOADED_MODELS && (window.PRELOADED_MODELS['car_supercar_white'] || window.PRELOADED_MODELS['supercar_white'] || window.PRELOADED_MODELS['car_supercar_1'] || window.PRELOADED_MODELS['car'])
    if (src) {
      baseModel = src.clone ? src.clone(true) : src
      s = 1.0
    }
  } else if (['sports_cyan', 'car_sports_cyan', 'cyan_sports', 'sports_gt'].includes(normalizedType)) {
    const src = window.PRELOADED_MODELS && (window.PRELOADED_MODELS['car_sports_cyan'] || window.PRELOADED_MODELS['sports_cyan'] || window.PRELOADED_MODELS['car_supercar_2'])
    if (src) {
      baseModel = src.clone ? src.clone(true) : src
      s = 1.0
    }
  } else if (['bus_green', 'bus_city_green', 'green_bus', 'bus_green_city'].includes(normalizedType)) {
    const src = window.PRELOADED_MODELS && (window.PRELOADED_MODELS['bus_green'] || window.PRELOADED_MODELS['bus_green_city'] || window.PRELOADED_MODELS['car_supercar_3'])
    if (src) {
      baseModel = src.clone ? src.clone(true) : src
      s = 1.85
    }
  } else if (['bmw_m4', 'bmw', 'm4'].includes(normalizedType)) {
    if (window.PRELOADED_MODELS && window.PRELOADED_MODELS['bmw_m4']) {
      const bSrc = window.PRELOADED_MODELS['bmw_m4']
      baseModel = bSrc.clone ? bSrc.clone(true) : bSrc
      s = 1.0
    }
  } else if (['nilu_27', 'nilu', 'hypercar'].includes(normalizedType)) {
    if (window.PRELOADED_MODELS && window.PRELOADED_MODELS['nilu_27']) {
      const nSrc = window.PRELOADED_MODELS['nilu_27']
      baseModel = nSrc.clone ? nSrc.clone(true) : nSrc
      s = 1.0
    }
  } else if (['cyberpunk_bike', 'cyberbike', 'scifi_bike'].includes(normalizedType)) {
    if (window.PRELOADED_MODELS && window.PRELOADED_MODELS['cyberpunk_bike']) {
      const cbSrc = window.PRELOADED_MODELS['cyberpunk_bike']
      baseModel = cbSrc.clone ? cbSrc.clone(true) : cbSrc
      s = 1.0
    }
  } else if (normalizedType === 'lambo') {
    if (window.PRELOADED_MODELS && window.PRELOADED_MODELS['lambo']) {
      const lSrc = window.PRELOADED_MODELS['lambo']
      baseModel = lSrc.clone ? lSrc.clone(true) : lSrc
      s = 1.45
    } else if (window.PRELOADED_MODELS && window.PRELOADED_MODELS['car_race-future']) {
      baseModel = window.PRELOADED_MODELS['car_race-future'].clone(true)
      s = 1.45
    }
  }

  // 5. Rich Variety from Kenney Car Kit GLB Models
  if (!baseModel && window.PRELOADED_MODELS) {
    const carPool = [
      'car', 'taxi', 'police', 'ambulance', 'suv', 'suv_luxury', 'sedan_sports',
      'hatchback_sports', 'race_future', 'race', 'van', 'delivery', 'delivery_flat',
      'truck', 'truck_flat', 'garbage_truck', 'firetruck', 'tractor',
      'car_suv', 'car_suv-luxury', 'car_sedan-sports', 'car_hatchback-sports',
      'car_race-future', 'car_race', 'car_kart-oobi', 'truck_firetruck', 'truck_garbage-truck'
    ]

    let candidateKeys = []
    if (normalizedType === 'taxi' || normalizedType === 'cab') {
      candidateKeys = ['taxi', 'car']
    } else if (normalizedType === 'police') {
      candidateKeys = ['police', 'car_sedan-sports']
    } else if (normalizedType === 'ambulance') {
      candidateKeys = ['ambulance', 'van']
    } else if (normalizedType === 'truck') {
      candidateKeys = ['truck', 'truck_flat', 'truck_garbage-truck', 'truck_firetruck', 'delivery', 'van']
    } else if (normalizedType === 'suv' || normalizedType === 'creta') {
      candidateKeys = ['suv', 'suv_luxury', 'car_suv', 'car_suv-luxury']
    } else if (normalizedType === 'sedan' || normalizedType === 'car' || normalizedType === 'player') {
      candidateKeys = ['car_supercar_white', 'car_sports_cyan', 'supercar_white', 'sports_cyan', 'car_race-future', 'race_future', 'car_sedan-sports', 'sedan_sports', 'car']
    } else {
      candidateKeys = [normalizedType]
    }

    const available = candidateKeys.filter(k => window.PRELOADED_MODELS[k])
    // `opts.exact` picks the FIRST available candidate instead of a random one.
    //
    // Random selection is right for ambient traffic — variety is the point — and
    // catastrophic for a film: a shot whose subtitle names a Fortuner must show
    // a Fortuner, on every load, or the dialogue and the frame contradict each
    // other. Callers in story/campaign.js pass `exact` and get a deterministic
    // model; everyone else keeps the randomness.
    const chosenKey = opts.exact
      ? (available.length ? available[0] : (window.PRELOADED_MODELS['car'] ? 'car' : null))
      : (available.length ? available[Math.floor(Math.random() * available.length)] : (window.PRELOADED_MODELS['car'] ? 'car' : null))

    if (chosenKey && window.PRELOADED_MODELS[chosenKey]) {
      const srcModel = window.PRELOADED_MODELS[chosenKey]
      baseModel = srcModel.clone ? srcModel.clone(true) : srcModel
      
      // Determine normalized scale based on vehicle type
      if (chosenKey.includes('truck') || chosenKey.includes('firetruck') || chosenKey.includes('garbage')) {
        s = 1.32
      } else if (chosenKey.includes('suv') || chosenKey.includes('van') || chosenKey.includes('delivery')) {
        s = 1.25
      } else {
        s = 1.20
      }

      const paintPool = [0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899, 0xffffff, 0x222222, 0x94a3b8]
      const paintColor = col || (chosenKey === 'taxi' ? 0xffd54a : (chosenKey === 'police' ? 0x1e3a8a : (chosenKey === 'ambulance' ? 0xffffff : paintPool[Math.floor(Math.random() * paintPool.length)])))
      // Materials that must NEVER be repainted: glass, tyres, chrome, lights.
      // Without this list `tintAll` would repaint the windscreen too and the
      // vehicle would render as a solid coloured brick.
      const KEEP = ['glass', 'window', 'windshield', 'windscreen', 'tyre', 'tire',
        'wheel', 'rim', 'chrome', 'metal', 'light', 'lamp', 'head', 'tail',
        'glassdark', 'black', 'trim', 'grille', 'plate', 'interior']
      const castShad = !!opts.exact;
      baseModel.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = castShad
          child.receiveShadow = true
          if (child.material) {
            const matName = (child.material.name || child.name || '').toLowerCase()
            const isPaintable = matName.includes('body') || matName.includes('paint') ||
              matName.includes('chassis') || matName.includes('primary')
            if (isPaintable || opts.tintAll) {
              // Repaint every material that is not glass/tyre/chrome/lamp. An
              // unnamed material is treated as paint, which is the correct guess
              // for a Kenney mesh: its body parts are the ones with blank names.
              const protectedMat = KEEP.some(k => matName.includes(k))
              if (opts.tintAll && protectedMat) { return; }
              child.material = child.material.clone()
              child.material.color.setHex(paintColor)
              if (child.material.metalness !== undefined) {
                child.material.metalness = Math.min(child.material.metalness, 0.25);
              }
              if (child.material.roughness !== undefined) {
                child.material.roughness = Math.max(child.material.roughness, 0.45);
              }
            }
          }
        }
      })
    }
  }

  // If GLB model is ready, assemble clean container group with correct extents
  if (baseModel) {
    const g = new THREE.Group()
    
    // Universal vehicle grounding & scale calibration.
    //
    // Previously this measured the imported model TWICE
    // (Box3.setFromObject before and after scaling) and then threw both
    // measurements away, hardcoding `hw`/`hl` from a 3-way ternary. So every
    // imported car collided as a guessed 1.05 x 2.25 half-extent box no matter
    // what the model actually was, and the `s = 1.20` / `s = 4.4` magic numbers
    // produced cars anywhere from 2.9 m to 5.3 m long.
    //
    // Now: VehicleDims.fitImportedModel() rescales the model UNIFORMLY so its
    // length matches the canonical envelope for its class, re-grounds it, and
    // returns the box. colliderFromBox() derives the collider from that
    // measurement, clamped to the canonical envelope so a mis-authored asset
    // cannot inject a nonsense hitbox into the traffic stream.
    const VD = (typeof window !== 'undefined' && window.VehicleDims) ? window.VehicleDims : null;
    const isHeavy = normalizedType.includes('truck') || normalizedType.includes('bus');

    let hw, hl, fitInfo = null;
    if (VD && VD.fitImportedModel) {
      fitInfo = VD.fitImportedModel(baseModel, THREE.Box3, THREE.Vector3, normalizedType, {});
      baseModel.rotation.y = Math.PI;
      g.add(baseModel);

      const c = VD.colliderFromBox(fitInfo.box, normalizedType);
      hw = c.halfW;
      hl = c.halfD;
      g.userData = {
        halfW: hw, halfD: hl, isVehicle: true,
        measuredW: c.measured.W, measuredL: c.measured.L,
        importScale: fitInfo.scale
      };
    } else {
      // Fallback: preserve the previous behaviour exactly.
      baseModel.updateMatrixWorld(true);
      const vBoxRaw = new THREE.Box3().setFromObject(baseModel)
      const vSizeRaw = new THREE.Vector3()
      vBoxRaw.getSize(vSizeRaw)
      let s = 1.20
      if (vSizeRaw.z < 1.8 && vSizeRaw.x < 1.8 && vSizeRaw.z > 0.4) { s = 4.4 }
      baseModel.scale.set(s, s, s)
      baseModel.updateMatrixWorld(true)
      const vBoxScaled = new THREE.Box3().setFromObject(baseModel)
      baseModel.position.y = -vBoxScaled.min.y
      baseModel.rotation.y = Math.PI
      g.add(baseModel)
      hw = isHeavy ? 1.35 : 1.05
      hl = isHeavy ? 4.80 : 2.25
      g.userData = { halfW: hw, halfD: hl, isVehicle: true }
    }

    if (VD && VD.key) g.userData.dimKey = VD.key(normalizedType);

    // Clean interactive door anchors for player entry
    const dpL = new THREE.Group()
    dpL.position.set(hw, 0.9, 0.3)
    const dpR = new THREE.Group()
    dpR.position.set(-hw, 0.9, 0.3)
    g.add(dpL, dpR)
    g.userData.doorPivotL = dpL
    g.userData.doorPivotR = dpR

    g.type = normalizedType
    return g
  }

  if (typeof window.IndianVehicles !== 'undefined' && typeof window.IndianVehicles.buildVehicle === 'function') {
    const iv = window.IndianVehicles.buildVehicle(type, col);
    if (iv) {
      const g = new THREE.Group()
      iv.rotation.y = Math.PI
      g.add(iv)
      g.type = type
      const VD = (typeof window !== 'undefined' && window.VehicleDims) ? window.VehicleDims : null;
      const d = VD ? VD.halves(type) : { halfW: 1.05, halfD: 2.25 };
      const hw = iv.userData?.halfW || d.halfW;
      const hl = iv.userData?.halfD || d.halfD;
      g.userData = Object.assign({}, iv.userData, { halfW: hw, halfD: hl, isVehicle: true });
      return g
    }
  }

  const g = new THREE.Group()
  g.type = type

  switch (type) {
    case 'car':
    case 'taxi':
    case 'cab':
    case 'sedan':
    case 'wagonr':
    case 'city':
    case 'car_highway': {
      const isT = type === 'taxi' || type === 'cab'
      const paintCol = isT ? 0xffd54a : (col || 0x2563eb)
      const bodyM = new THREE.MeshToonMaterial({ color: paintCol })
      const carbonM = new THREE.MeshToonMaterial({ color: 0x111827 })
      const glassM = new THREE.MeshToonMaterial({ color: 0x0f172a, transparent: true, opacity: 0.88 })
      const wheelM = new THREE.MeshToonMaterial({ color: 0x09090b })
      const rimM = new THREE.MeshToonMaterial({ color: 0xe2e8f0 })
      const brakeM = new THREE.MeshToonMaterial({ color: 0xdc2626 })
      const hlM = new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      const tlM = new THREE.MeshBasicMaterial({ color: 0xff1e1e })

      // Main aerodynamic sports chassis
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.42, 4.2), bodyM)
      body.position.y = 0.38
      g.add(body)

      // Carbon front splitter & side skirts
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.08, 0.5), carbonM)
      splitter.position.set(0, 0.20, 2.0)
      g.add(splitter)

      // Fastback sports cabin canopy
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.38, 2.1), glassM)
      cab.position.set(0, 0.74, -0.1)
      g.add(cab)

      // Carbon fiber roof panel
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 1.4), carbonM)
      roof.position.set(0, 0.94, -0.15)
      g.add(roof)

      // Rear aerodynamic ducktail spoiler
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.06, 0.35), carbonM)
      wing.position.set(0, 0.68, -2.0)
      g.add(wing)

      // Dual chrome exhaust tips
      const exhM = new THREE.MeshToonMaterial({ color: 0xcccccc })
      ;[-0.45, 0.45].forEach(ex => {
        const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.25, 8), exhM)
        exh.rotation.x = Math.PI / 2
        exh.position.set(ex, 0.22, -2.12)
        g.add(exh)
      })

      // Sports alloy wheels with red brake calipers
      ;[
        [0.92, 0, 1.3],
        [-0.92, 0, 1.3],
        [0.92, 0, -1.3],
        [-0.92, 0, -1.3]
      ].forEach(([x, , z]) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12), wheelM)
        wh.rotation.z = Math.PI / 2
        wh.position.set(x, 0.32, z)
        g.add(wh)
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 6), rimM)
        rim.rotation.z = Math.PI / 2
        rim.position.set(x, 0.32, z)
        g.add(rim)
        const cal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.12), brakeM)
        cal.position.set(x > 0 ? x - 0.06 : x + 0.06, 0.38, z + 0.08)
        g.add(cal)
      })

      // Sleek LED projector headlights & rear lightbar
      ;[
        [0.65, 0.42, 2.11, hlM, [0.28, 0.08, 0.04]],
        [-0.65, 0.42, 2.11, hlM, [0.28, 0.08, 0.04]],
        [0, 0.46, -2.11, tlM, [1.5, 0.06, 0.04]]
      ].forEach(([x, y, z, m, dims]) => {
        const l = new THREE.Mesh(new THREE.BoxGeometry(dims[0], dims[1], dims[2]), m)
        l.position.set(x, y, z)
        g.add(l)
      })

      const doorGeoPC = new THREE.BoxGeometry(0.04, 0.38, 0.85)
      const doorMatPC = bodyM.clone()

      const dpLPC = new THREE.Group()
      dpLPC.position.set(0.82, 0.65, 0.4)
      const dmLPC = new THREE.Mesh(doorGeoPC, doorMatPC.clone())
      dmLPC.position.set(0, 0, -0.425)
      dpLPC.add(dmLPC)
      g.add(dpLPC)

      const dpRPC = new THREE.Group()
      dpRPC.position.set(-0.82, 0.65, 0.4)
      const dmRPC = new THREE.Mesh(doorGeoPC, doorMatPC.clone())
      dmRPC.position.set(0, 0, -0.425)
      dpRPC.add(dmRPC)
      g.add(dpRPC)
      g.userData.doorPivotL = dpLPC
      g.userData.doorPivotR = dpRPC
      break
    }
    case 'bus':
    case 'msrtc': {
      const bM = new THREE.MeshToonMaterial({ color: col || 0xe74c3c })
      const gM = new THREE.MeshToonMaterial({ color: 0x88bbdd, transparent: true, opacity: 0.6 })
      const wM = new THREE.MeshToonMaterial({ color: 0x111111 })
      const bdy = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.2, 8.0), bM)
      bdy.position.y = 1.18
      g.add(bdy)
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.18, 7.6), bM)
      roof.position.y = 2.37
      g.add(roof)
      for (let i = 0; i < 4; i++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.78), gM)
        win.position.set(1.16, 1.4, 2.2 - i * 1.8)
        win.rotation.y = Math.PI / 2
        g.add(win)
      }
      const wsB = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.95), gM)
      wsB.position.set(0, 1.5, 4.02)
      g.add(wsB)
      ;[
        [-1.2, 0, 2.8],
        [1.2, 0, 2.8],
        [-1.2, 0, 0],
        [1.2, 0, 0],
        [-1.2, 0, -2.8],
        [1.2, 0, -2.8]
      ].forEach(([x, , z]) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.24, 8), wM)
        wh.rotation.z = Math.PI / 2
        wh.position.set(x, 0.4, z)
        g.add(wh)
      })
      break
    }
    case 'auto':
    case 'auto_yellow': {
      const aM = new THREE.MeshToonMaterial({ color: 0xffd54a })
      const sM = new THREE.MeshToonMaterial({ color: 0x111111 })
      const wM = new THREE.MeshToonMaterial({ color: 0x111111 })
      const abody = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 2.1), aM)
      abody.position.y = 0.52
      g.add(abody)
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 2.1), sM)
      stripe.position.y = 0.68
      g.add(stripe)
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 1.4), aM)
      hood.position.set(0, 0.85, -0.1)
      g.add(hood)

      ;[
        [-0.58, 0, 0.72],
        [0.58, 0, 0.72]
      ].forEach(([x, , z]) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 7), wM)
        wh.rotation.z = Math.PI / 2
        wh.position.set(x, 0.22, z)
        g.add(wh)
      })
      const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 7), wM)
      fw.rotation.z = Math.PI / 2
      fw.position.set(0, 0.22, -0.85)
      g.add(fw)
      break
    }
    case 'truck':
    case 'eicher':
    case 'ace':
    case 'scv':
    case 'dumper': {
      const cM = new THREE.MeshToonMaterial({ color: col || 0x1565c0 })
      const contM = new THREE.MeshToonMaterial({ color: 0xeeeeee })
      const gM2 = new THREE.MeshToonMaterial({ color: 0x88ccff, transparent: true, opacity: 0.6 })
      const wM2 = new THREE.MeshToonMaterial({ color: 0x111111 })
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.1, 2.6), cM)
      cab.position.set(0, 1.05, 2.5)
      g.add(cab)
      const spoi = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 0.3), cM)
      spoi.position.set(0, 2.38, 2.5)
      g.add(spoi)
      const wsT = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.95), gM2)
      wsT.position.set(0, 1.28, 3.81)
      g.add(wsT)
      const cont = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.3, 5.8), contM)
      cont.position.set(0, 1.22, -1.5)
      g.add(cont)
      ;[
        [-1.12, 0, 2.7],
        [1.12, 0, 2.7],
        [-1.12, 0, 0.8],
        [1.12, 0, 0.8],
        [-1.12, 0, -1],
        [1.12, 0, -1],
        [-1.12, 0, -3],
        [1.12, 0, -3]
      ].forEach(([x, , z]) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 8), wM2)
        wh.rotation.z = Math.PI / 2
        wh.position.set(x, 0.42, z)
        g.add(wh)
      })
      break
    }
    case 'bike':
    case 'splendor':
    case 'activa':
    case 'scooter':
    case 'twowheeler':
    case 'ktm':
    case 'sportbike': {
      const bkM = new THREE.MeshToonMaterial({ color: col })
      const wkM = new THREE.MeshToonMaterial({ color: 0x111111 })
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 1.9), bkM)
      frame.position.y = 0.62
      g.add(frame)
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.75), bkM)
      tank.position.set(0, 0.88, 0.3)
      g.add(tank)
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.85), new THREE.MeshToonMaterial({ color: 0x1a1a1a }))
      seat.position.set(0, 0.88, -0.18)
      g.add(seat)
      const hbar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.12), new THREE.MeshToonMaterial({ color: 0xaaaaaa }))
      hbar.position.set(0, 1.02, 0.88)
      g.add(hbar)
      const wf = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 8), wkM)
      wf.rotation.z = Math.PI / 2
      wf.position.set(0, 0.28, 0.88)
      g.add(wf)
      const wr = wf.clone()
      wr.position.z = -0.88
      g.add(wr)
      break
    }
    case 'suv':
    case 'creta':
    case 'innova':
    case 'mpv':
    case 'police':
    case 'ambulance': {
      const suvM = new THREE.MeshToonMaterial({ color: col })
      const gS = new THREE.MeshToonMaterial({ color: 0x1a3a5a, transparent: true, opacity: 0.7 })
      const wS = new THREE.MeshToonMaterial({ color: 0x111111 })
      const sbody = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.58, 4.3), suvM)
      sbody.position.y = 0.44
      g.add(sbody)
      const scab = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.78, 2.6), suvM)
      scab.position.set(0, 0.98, -0.05)
      g.add(scab)
      const sws = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.7), gS)
      sws.position.set(0, 0.98, 1.3)
      sws.rotation.x = Math.PI / 6
      g.add(sws)
      ;[
        [-0.95, 0, 1.45],
        [0.95, 0, 1.45],
        [-0.95, 0, -1.45],
        [0.95, 0, -1.45]
      ].forEach(([x, , z]) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 8), wS)
        wh.rotation.z = Math.PI / 2
        wh.position.set(x, 0.36, z)
        g.add(wh)
      })
      break
    }
    case 'cycle': {
      const cycM = new THREE.MeshToonMaterial({ color: col })
      const wCy = new THREE.MeshToonMaterial({ color: 0x333333 })
      const cyframe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 1.3), cycM)
      cyframe.position.y = 0.5
      g.add(cyframe)
      const han = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.1), new THREE.MeshToonMaterial({ color: 0xaaaaaa }))
      han.position.set(0, 0.85, 0.6)
      g.add(han)
      ;[0.6, -0.6].forEach((z) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.1, 8), wCy)
        wh.rotation.z = Math.PI / 2
        wh.position.set(0, 0.25, z)
        g.add(wh)
      })
      break
    }
    default: {
      const bMat = new THREE.MeshToonMaterial({ color: col || 0x3498db })
      const gMat = new THREE.MeshToonMaterial({ color: 0x1a2e4a, transparent: true, opacity: 0.75 })
      const wMat = new THREE.MeshToonMaterial({ color: 0x111111 })

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 3.8), bMat)
      body.position.y = 0.42
      g.add(body)

      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.44, 1.9), gMat)
      cab.position.set(0, 0.84, 0.08)
      g.add(cab)

      ;[
        [0.85, 0, 1.25],
        [-0.85, 0, 1.25],
        [0.85, 0, -1.25],
        [-0.85, 0, -1.25]
      ].forEach(([x, , z]) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 8), wMat)
        wh.rotation.z = Math.PI / 2
        wh.position.set(x, 0.3, z)
        g.add(wh)
      })
    }
  }
  return g
}

/**
 * Character Studio & High-Fidelity Human Model Implementation for UI.js
 */

/**
 * Character Studio & High-Fidelity Human Model Implementation for UI.js
 */


// The number of lessons the course actually contains. It was hard-coded to 52
// in several places while the level registry holds every lesson file, so the
// certificate and the badge thresholds fired five lessons early and the
// result card told the student "Level 12 / 52" on a 57-lesson course.
function levelTotal() {
  try {
    const n = (window.LVS && window.LVS.length) || 0;
    return n > 0 ? n : 52;
  } catch (e) { return 52; }
}

const SAMPLE_MODELS = [
  { id: 'player_hero', file: 'Models/character_hero_green.glb', name: 'Adventure Hero', tag: 'Hero', icon: 'pedestrian', desc: 'Full 3D stylized adventure protagonist in green tunic' },
  { id: 'player_rpg', file: 'Models/character_rpg_hero.glb', name: 'RPG Warrior', tag: 'Warrior', icon: 'shield', desc: 'Stylized 3D hero with shield and armor' },
  { id: 'player_animated_runner', file: 'Models/anim_runner_biped.glb', name: 'Sprint Athlete', tag: 'Animated', icon: 'zap', desc: 'Skinned 3D biped with skeletal running animation' },
  { id: 'player_animated_walker', file: 'Models/anim_walker_biped.glb', name: 'Citizen Walker', tag: 'Animated', icon: 'pedestrian', desc: 'Skinned 3D biped with skeletal walking animation' },
  { id: 'player_sample', file: 'Models/character_hero_green.glb', name: 'Hero Protagonist', tag: 'Hero', icon: 'zap', desc: 'Default stylized protagonist avatar' }
]
window.SAMPLE_MODELS = SAMPLE_MODELS

const _buildSampleGLBPlayer = (isPlayer = true, app = {}) => {
  const g = new THREE.Group()
  const PM = window.PRELOADED_MODELS || {}
  
  const sampleId = app.sampleModel || (app.charType === 'player_rpg' ? 'player_rpg' : (app.charType === 'player_animated_runner' ? 'player_animated_runner' : (app.charType === 'player_animated_walker' ? 'player_animated_walker' : 'player_hero')))
  const sampleDef = SAMPLE_MODELS.find(s => s.id === sampleId) || SAMPLE_MODELS[0]
  const baseModel = PM[sampleId] || PM[sampleDef.id] || PM['player_sample'] || PM['player_hero'] || window['_sampleGLBModel_' + sampleId]

  const container = new THREE.Group()
  g.add(container)
  let mixer = null

  function setupScene(scene, anims) {
    scene.traverse(function(c) {
      if (c.isMesh) {
        c.castShadow = true
        c.receiveShadow = true
        if (c.material) {
          c.material.roughness = 0.75
          c.material.metalness = 0.10
          if (c.material.map && window.THREE && THREE.SRGBColorSpace) {
            c.material.map.colorSpace = THREE.SRGBColorSpace
          }
        }
      }
    })

    // Universal Bounding-Box Height & Axis Normalizer
    scene.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(scene)
    const size = new THREE.Vector3()
    box.getSize(size)

    // Check dominant height axis
    if (size.z > size.y && size.z > size.x) {
      // Z-up export (convert to Y-up)
      scene.rotation.x = -Math.PI / 2
    } else if (size.x > size.y && size.x > size.z) {
      // X-up export (convert to Y-up)
      scene.rotation.z = Math.PI / 2
    }

    scene.updateMatrixWorld(true)
    box.setFromObject(scene)
    box.getSize(size)

    // Scale to standard human height (1.75m for player, ~1.55m for pedestrian)
    const targetHeight = isPlayer ? 1.75 : 1.55
    const currentHeight = Math.max(0.1, size.y)
    const scale = targetHeight / currentHeight
    scene.scale.multiplyScalar(scale)

    // Recompute box and center horizontally, place feet flush on ground (y = 0)
    scene.updateMatrixWorld(true)
    box.setFromObject(scene)
    const center = new THREE.Vector3()
    box.getCenter(center)
    scene.position.x -= center.x
    scene.position.y -= box.min.y
    scene.position.z -= center.z

    // Natural forward orientation (+Z)
    scene.rotation.y = 0

    // Setup Skeletal AnimationMixer if clips exist
    const availableClips = anims || scene.animations || (baseModel && baseModel.animations)
    if (availableClips && availableClips.length > 0 && typeof THREE.AnimationMixer !== 'undefined') {
      mixer = new THREE.AnimationMixer(scene)
      const action = mixer.clipAction(availableClips[0])
      action.play()
    }

    container.add(scene)
  }

  if (baseModel) {
    const clone = baseModel.clone ? baseModel.clone(true) : baseModel
    setupScene(clone, baseModel.animations)
  } else if (typeof THREE !== 'undefined' && typeof THREE.GLTFLoader !== 'undefined') {
    const fileToLoad = sampleDef ? sampleDef.file : 'Models/character_hero_green.glb'
    new THREE.GLTFLoader().load(fileToLoad, function(gltf) {
      window['_sampleGLBModel_' + sampleId] = gltf.scene
      if (gltf.animations) {gltf.scene.animations = gltf.animations}
      setupScene(gltf.scene, gltf.animations)
    }, undefined, function(err) {
      console.warn('[Player] ' + fileToLoad + ' load error:', err)
    })
  }

  // Hitbox & Shadow Blob
  const hb = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.6), new THREE.MeshBasicMaterial({ visible: false }))
  hb.position.y = 0.9
  g.add(hb)

  const shadowBlob = new THREE.Mesh(
    new THREE.CircleGeometry(0.35, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  )
  shadowBlob.rotation.x = -Math.PI / 2
  shadowBlob.position.y = 0.01
  g.add(shadowBlob)

  g.userData = {
    isGLB: true,
    isPlayer: isPlayer,
    isSampleGLB: true,
    shadowBlob: shadowBlob,
    container: container,
    t: 0,
    update: function(dt, speed) {
      if (mixer) {
        mixer.update(dt * (Math.abs(speed) > 0.05 ? Math.max(0.6, Math.abs(speed) * 1.5) : 0.8))
      } else {
        const t = (this.t || 0) + dt * 9
        this.t = t
        const walkW = Math.min(Math.abs(speed || 0) * 3.5, 1)
        if (walkW > 0.05) {
          container.position.y = Math.abs(Math.sin(t * 2)) * 0.04 * walkW
          container.rotation.z = Math.sin(t) * 0.025 * walkW
          container.rotation.x = Math.sin(t * 2) * 0.015 * walkW
        } else {
          container.position.y = Math.sin(t * 0.5) * 0.004
          container.rotation.z = 0
          container.rotation.x = 0
        }
      }
    }
  }

  return g
}
window._buildSampleGLBPlayer = _buildSampleGLBPlayer

/**
 * Which KayKit clip plays for a given action.
 *
 * The lists are explicit rather than regex-matched because the clip names in these
 * two files are not a consistent vocabulary: locomotion uses `Walking_C`, `Runni
 * ng_A` and `Jump_Full_Long`, while the general set uses `Idle_A`, `Death_A`,
 * `Hit_B` and `Use_Item`. A `/walk/i` test matches `Walking_A` but also nothing
 * else in either file, and an `/idle/i` test matches `Idle_A` and `Idle_B` — so
 * half of this would have been guesswork dressed up as a pattern.
 *
 * `T-Pose` is deliberately absent from every list. It exists in both files, it is
 * a valid clip, and it is the single worst thing to hand an NPC standing on a
 * pavement. An index-based fallback would eventually reach it.
 */
const _KAYKIT_CLIPS = {
  idle:     { src: 'general',    names: ['Idle_A', 'Idle_B'] },
  walk:     { src: 'movement',   names: ['Walking_A', 'Walking_B', 'Walking_C'] },
  run:      { src: 'movement',   names: ['Running_A', 'Running_B'] },
  hit:      { src: 'general',    names: ['Hit_A', 'Hit_B'] },
  death:    { src: 'general',    names: ['Death_A', 'Death_B', 'Death_A_Pose', 'Death_B_Pose'] },
  interact: { src: 'general',    names: ['Interact', 'Use_Item', 'PickUp', 'Throw'] },
  jump:     { src: 'movement',   names: ['Jump_Start', 'Jump_Full_Short', 'Jump_Land'] },
};

/** Resolve an action name to an AnimationClip, or null. */
function _kaykitClip(PM, action) {
  const spec = _KAYKIT_CLIPS[action];
  if (!spec) { return null; }
  const scene = PM['char_rig_medium_' + spec.src];
  if (!scene || !scene.animations || !scene.animations.length) { return null; }
  for (let i = 0; i < spec.names.length; i++) {
    const want = spec.names[i];
    for (let j = 0; j < scene.animations.length; j++) {
      if (scene.animations[j] && scene.animations[j].name === want) { return scene.animations[j]; }
    }
  }
  return null;
}

/**
 * Build an animated actor from the staged KayKit FBX rigs.
 *
 * Returns null whenever the rig is absent or unusable, and the caller falls
 * through to the next character source. That is the whole contract: this is a
 * fallback, and a fallback that can fail has to fail quietly.
 *
 * @param PM   window.PRELOADED_MODELS
 * @param opts { variant, scale, rotY, action, tint }
 */
  function _cloneSkinned(source) {
    if (typeof THREE !== 'undefined' && THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === 'function') {
      return THREE.SkeletonUtils.clone(source);
    }
    if (typeof window.SkeletonUtils !== 'undefined' && typeof window.SkeletonUtils.clone === 'function') {
      return window.SkeletonUtils.clone(source);
    }
    return source.clone ? source.clone(true) : source;
  }

function _buildKayKitRig(PM, opts) {
  opts = opts || {};
  const rig = PM.char_rig_medium_movement;
  if (!rig) { return null; }

  const g = new THREE.Group();
  const sk = opts.scale || 0.74;
  let body;
  try {
    body = _cloneSkinned(rig);
  } catch (e) {
    return null;
  }
  if (!body) { return null; }

  // Normalise height from the measured bounding box rather than a magic scale
  // constant. The Kenney branch uses `sk * 0.0098`, which is right for Kenney's
  // export and meaningless here: KayKit's FBX is authored in centimetres, and a
  // guessed factor that happens to be a centimetre/metre mix-up produces a 40 m
  // pedestrian or a 4 cm one, both of which look like a bug and neither of which
  // is obvious to spot from a screenshot.
  let heightM = 0;
  try {
    body.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(body);
    heightM = Math.max(0.01, box.max.y - box.min.y);
  } catch (e) {
    return null;
  }
  const factor = (sk * 1.55) / heightM;
  body.scale.setScalar(factor);

  // Recentre so the feet are at y = 0 and the actor stands on the pavement.
  try {
    body.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(body);
    const centre = new THREE.Vector3();
    box2.getCenter(centre);
    body.position.x -= centre.x;
    body.position.y -= box2.min.y;
    body.position.z -= centre.z;
  } catch (e) { /* leave the origin where it was */ }

  body.rotation.y = opts.rotY || 0;
  g.add(body);

  // Tint the torso when a variant asks for it. Materials are cloned per instance
  // first: `clone(true)` on a node SHARES materials with the cached original, so
  // setting a colour without this line would recolour every future KayKit actor
  // in the session, including ones already on screen.
  const tint = opts.tint || 0;
  if (tint) {
    body.traverse((c) => {
      if (!c.isMesh || !c.material) { return; }
      const n = (c.name || '').toLowerCase();
      if (!n.includes('body') && !n.includes('torso')) { return; }
      c.material = Array.isArray(c.material)
        ? c.material.map(m => m.clone())
        : c.material.clone();
      if (c.material.color) { c.material.color.setHex(tint); }
    });
  }
  body.traverse((c) => {
    if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; }
  });

  // Mixer is rooted at the CLONE, not the cached rig. Rooting it at the cached
  // object would have every actor in the level drive one skeleton.
  let mixer = null;
  const idleClip = _kaykitClip(PM, 'idle');
  const walkClip = _kaykitClip(PM, 'walk');
  const runClip = _kaykitClip(PM, 'run');
  let idleAction = null;
  let walkAction = null;

  try {
    mixer = new THREE.AnimationMixer(body);
    if (idleClip) { idleAction = mixer.clipAction(idleClip); idleAction.play(); }
    if (walkClip) { walkAction = mixer.clipAction(walkClip); walkAction.play(); }
    // Locomotion and idle are crossfaded rather than both left running at full
    // weight: two clips playing additively on the same bones produces a figure
    // that shimmers and slides, which reads as a broken model rather than as two
    // animations.
    if (idleAction && walkAction) {
      idleAction.setEffectiveWeight(1);
      walkAction.setEffectiveWeight(0);
      idleAction.play();
      walkAction.play();
      mixer.update(0.016); // Pose bones immediately before first render
    }
  } catch (e) {
    mixer = null;
  }

  // A one-shot the caller can fire for a specific beat — 'hit' when a constable
  // is struck, 'death' for the body in the aftermath reveal, 'interact' when
  // someone reaches for a radio. Played once and NOT looped.
  function playAction(name, fade) {
    if (!mixer) { return null; }
    const clip = _kaykitClip(PM, name);
    if (!clip) { return null; }
    try {
      if (idleAction) { idleAction.setEffectiveWeight(0); }
      if (walkAction) { walkAction.setEffectiveWeight(0); }
      const a = mixer.clipAction(clip);
      a.reset();
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      const secs = (fade == null ? 0.25 : fade);
      a.fadeIn(secs).play();
      return a;
    } catch (e) {
      return null;
    }
  }

  const requested = opts.action && opts.action !== 'auto' ? opts.action : null;
  if (requested) { playAction(requested, 0.05); }

  const hb = new THREE.Mesh(
    new THREE.BoxGeometry(0.6 * sk, 1.8 * sk, 0.6 * sk),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hb.position.y = 0.9 * sk;
  g.add(hb);

  const shadowBlob = new THREE.Mesh(
    new THREE.CircleGeometry(0.3 * sk, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 })
  );
  shadowBlob.rotation.x = -Math.PI / 2;
  shadowBlob.position.y = 0.01;
  g.add(shadowBlob);

  g.userData = {
    isKayKit: true,
    variant: opts.variant || 'normal',
    isPlayer: false,
    _sk: sk,
    body: body,
    shadowBlob: shadowBlob,
    mixer: mixer,
    idleAction: idleAction,
    runAction: walkAction,
    // `walkAction` is the name the GLB branch's sibling uses conceptually and the
    // only one of the three that says what the clip IS. `runAction` is the Kenney
    // branch's name and `_walkAction` the GLB branch's; all three are set so a
    // caller reading any of them gets the locomotion clip rather than undefined.
    walkAction: walkAction,
    // The GLB branch exposes these two underscored names and callers in
    // game_core read them, so an actor that reports `isGLB` elsewhere is read the
    // same way. Both shapes are set rather than one, so a future rename in either
    // branch does not silently stop animating this one.
    _mixer: mixer,
    _walkAction: walkAction,
    _idleAction: idleAction,
    playAction: playAction,
    // How fast this actor should move, so callers that only know about
    // `userData.spd` keep working.
    spd: (opts.variant === 'elderly') ? 0.7 : 1.5,
    dir: 1,
    t: Math.random() * 10,
    /** Crossfade between idle and locomotion by speed. */
    setMoving: function (moving, fast) {
      if (!mixer || !idleAction || !walkAction) { return; }
      const secs = 0.22;
      if (moving) {
        walkAction.enabled = true;
        idleAction.crossFadeTo(walkAction, secs, true);
        if (fast) { walkAction.timeScale = 1.45; } else { walkAction.timeScale = 1; }
      } else {
        idleAction.enabled = true;
        walkAction.crossFadeTo(idleAction, secs, true);
      }
    },
    update: function (dt, speed) {
      if (mixer) {
        // Scale playback with movement so a running ped does not moonwalk. The
        // same 0.8 floor as the GLB actor keeps a stationary figure breathing
        // rather than frozen.
        mixer.update(dt * (Math.abs(speed) > 0.05 ? Math.max(0.6, Math.abs(speed) * 1.5) : 0.8));
      }
    }
  };
  return g;
}

const _buildHuman = (isPlayer = false, appearance) => {
  const g = new THREE.Group()
  const app = (isPlayer && (() => { try { return JSON.parse(localStorage.getItem('traffic_appearance')) } catch(e){} return null })()) || appearance || {}
  const variant = app.variant || 'normal'
  const sk = isPlayer ? 0.80 : (variant === 'child' ? 0.58 : 0.74)

  // ── Minecraft Engine Support ─────────────────────────────────────────────
  if (app.charType === 'minecraft' && typeof window._buildMinecraftHuman === 'function') {
    return window._buildMinecraftHuman(isPlayer, app)
  }

  // ── Default GLB Player Character Support (sample.glb) ───────────────────
  if (isPlayer && (app.charType === 'sample' || !app.charType || app.charType === 'default' || app.charType === 'stylized')) {
    return _buildSampleGLBPlayer(isPlayer, app)
  }

  // ── NPC Pedestrians: systematic diversity via VariationKit ──────────────────
  // Keep sample.glb reserved for the player & deterministic film actors rather than
  // cloning the identical green-tunic hero onto 35% of random sidewalk crowds.
  if (!isPlayer && !app.deterministic && typeof window.VariationKit !== 'undefined') {
    const picked = window.VariationKit.pickPedAppearance((window._pedSeedSeq = (window._pedSeedSeq || 0) + 1), variant);
    if (!app.gender) { app.gender = picked.gender; }
    if (!app.shirt) { app.shirt = picked.shirt; }
    if (!app.pants) { app.pants = picked.pants; }
    if (!app.preferredModelKey) { app.preferredModelKey = picked.modelKey; }
  }

  const PM = window.PRELOADED_MODELS || {}

  // ── KayKit Rigged Actors ──────────────────────────────────────────────────
  // Sits BEFORE the Kenney `anim_*` block below, so it wins whenever the rig is
  // loaded. That ordering is the point for a named film actor: with `char_kaykit`
  // requested, Inspector Kadam is always the same rig with the same clips, rather
  // than sometimes a Kenney pack that was chosen for a footpath and sometimes not.
  //
  // For anonymous peds the same ordering is harmless, because `char_kaykit` is
  // opt-in per level — a level that never requests the group never reaches here.
  //
  // Why KayKit earns the slot when it does fire: it carries real named clips in
  // the same file as its mesh, verified by loading it through this game's own
  // FBXLoader rather than by trusting the filename:
  //
  //   char_rig_medium_movement  138 bones  Walking_A/B/C  Running_A/B  Jump_*
  //   char_rig_medium_general    138 bones  Idle_A/B  Death_A/B  Hit_A/B
  //                              Interact  Throw  PickUp  Spawn_Ground
  //
  // Two files, one skeleton: both are the same 138-bone KayKit rig, so the Idle
  // clips on `general` drive the mesh on `movement`. AnimationClip tracks are
  // bone-NAME based, which is the whole reason this works across two files.
  //
  // Note this is NOT the Kenney clip convention. That block plays
  // `fbxChar.animations[0]` and `runFBX.animations[0]`, which is correct when
  // each animation file contains exactly one clip. KayKit files contain 11 and
  // 15, and index 0 on `general` is `Use_Item` — so an NPC handed that path would
  // stand on Linking Road indefinitely miming a door opening. Clips are matched
  // by name instead, with the same explicit lists below as the fallback order.
  if (!isPlayer && !app.procedural && !app.seated && !app.deterministic && PM.char_rig_medium_movement && typeof THREE.AnimationMixer !== 'undefined') {
    const kk = _buildKayKitRig(PM, {
      variant: variant,
      scale: variant === 'child' ? 0.58 : 0.74,
      rotY: Math.PI,
      // What the caller wants this actor doing right now. The film asks for
      // 'idle' and 'walk'; a constable shot in the aftermath asks for 'hit',
      // and a body on the tarmac asks for 'death'.
      action: (app && app.action) || 'auto',
      tint: variant === 'guard' ? 0xff8c00
        : variant === 'worker' ? 0xff8c00
        : variant === 'volunteer' ? 0xaaff00
        : variant === 'elderly' ? 0xf5f0e1
        : 0,
    });
    if (kk) { return kk; }
  }

  // ── FBX-First Animated Character Model (NPCs only) ────────────────────────
  if (!isPlayer && !app.procedural && !app.seated && !app.deterministic) {
    const fbxKey = app.animPack ? 'anim_' + app.animPack : 'anim_protagonists';
    const fbxChar = PM[fbxKey] || PM['anim_retro'] || PM['anim_survivors'];
    if (fbxChar && typeof THREE.AnimationMixer !== 'undefined' && variant === 'normal') {
      try {
        const fbxScene = fbxChar.clone ? fbxChar.clone(true) : fbxChar;
        fbxScene.scale.setScalar(sk * 0.0098);
        fbxScene.rotation.y = Math.PI;
        g.add(fbxScene);

        const mixer = new THREE.AnimationMixer(fbxScene);
        const idleFBX = PM[fbxKey + '_idle'] || PM['anim_protagonists_idle'];
        const runFBX = PM[fbxKey + '_run'] || PM['anim_protagonists_run'];
        let idleAction = null;
        let runAction = null;

        if (idleFBX && idleFBX.animations && idleFBX.animations.length > 0) {
          idleAction = mixer.clipAction(idleFBX.animations[0]);
          idleAction.play();
        } else if (fbxChar.animations && fbxChar.animations.length > 0) {
          idleAction = mixer.clipAction(fbxChar.animations[0]);
          idleAction.play();
        }
        if (runFBX && runFBX.animations && runFBX.animations.length > 0) {
          runAction = mixer.clipAction(runFBX.animations[0]);
          runAction.play();
        }

        const hb = new THREE.Mesh(new THREE.BoxGeometry(0.5*sk, 1.8*sk, 0.5*sk), new THREE.MeshBasicMaterial({ visible: false }));
        hb.position.y = 0.9 * sk;
        g.add(hb);

        const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.3*sk, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }));
        shadowBlob.rotation.x = -Math.PI/2; shadowBlob.position.y = 0.01;
        g.add(shadowBlob);

        g.userData = {
          isFBXAnimated: true,
          variant,
          isPlayer,
          _sk: sk,
          shadowBlob,
          mixer: mixer,
          idleAction: idleAction,
          runAction: runAction,
          t: Math.random() * 10,
          spd: 1.5,
          dir: 1
        };
        return g;
      } catch (e) {
        console.warn('FBX character instantiation fallback:', e);
      }
    }

    // ── GLB-First Character Model (NPCs) ──────────────────────────────────
    const maleKeys = ['char_m_a','char_m_b','char_m_c','char_m_d','char_m_e','char_m_f']
    const femaleKeys = ['char_f_a','char_f_b','char_f_c','char_f_d','char_f_e','char_f_f']
    const isFemale = app.gender === 'female' || Math.random() < 0.45
    const charKeys = isFemale ? femaleKeys : maleKeys
    const preferredKey = app.preferredModelKey || charKeys[Math.floor(Math.random() * charKeys.length)]
    const charGLB = PM[preferredKey]
    const hasAnimations = charGLB && charGLB.animations && charGLB.animations.length > 0
    if (!app.procedural && !app.seated && charGLB && charGLB.scene && hasAnimations) {
      const charScene = charGLB.scene.clone(true)
      charScene.scale.setScalar(sk * 0.90)
      charScene.rotation.y = Math.PI

      const variantColors = {
        normal:    { shirt: app.shirt || [0x3498db,0x2ecc71,0x9b59b6,0xe67e22,0xe74c3c][Math.floor(Math.random()*5)] },
        elderly:   { shirt: 0xf5f0e1, pants: 0xe8dcc8 },
        child:     { shirt: 0xffffff, pants: 0x1a237e },
        guard:     { shirt: 0xff8c00, pants: 0x1a1a1a },
        volunteer: { shirt: 0xaaff00, pants: 0x1a1a1a },
        worker:    { shirt: 0xff8c00, pants: 0x333333 },
        commuter:  { shirt: 0x34495e, pants: 0x2c3e50 },
      }
      const vc = variantColors[variant] || variantColors.normal
      charScene.traverse(c => {
        if (!c.isMesh) {return}
        const nm = c.name.toLowerCase()
        if (nm.includes('shirt') || nm.includes('top') || nm.includes('torso') || nm.includes('body')) {
          c.material = c.material.clone()
          c.material.color.setHex(vc.shirt || 0x3498db)
        }
        if (vc.pants && (nm.includes('pant') || nm.includes('leg') || nm.includes('bottom'))) {
          c.material = c.material.clone()
          c.material.color.setHex(vc.pants)
        }
        c.castShadow = true
        c.receiveShadow = true
      })

      g.add(charScene)

      if (charGLB.animations && charGLB.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(charScene)
        const walkClip = charGLB.animations.find(a => /walk/i.test(a.name)) || charGLB.animations[0]
        const idleClip = charGLB.animations.find(a => /idle/i.test(a.name))
        const walkAction = mixer.clipAction(walkClip)
        const idleAction = idleClip ? mixer.clipAction(idleClip) : null
        walkAction.play()
        g.userData._mixer = mixer
        g.userData._walkAction = walkAction
        g.userData._idleAction = idleAction
        if (variant === 'elderly') {walkAction.timeScale = 0.4}
        if (variant === 'child') {walkAction.timeScale = 1.3}
      }

      const hb = new THREE.Mesh(new THREE.BoxGeometry(0.6*sk, 1.8*sk, 0.6*sk), new THREE.MeshBasicMaterial({ visible: false }))
      hb.position.y = 0.9 * sk
      g.add(hb)

      const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.3*sk, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }))
      shadowBlob.rotation.x = -Math.PI/2; shadowBlob.position.y = 0.01
      g.add(shadowBlob)

      g.userData = {
        isGLB: true,
        variant,
        isPlayer: false,
        _sk: sk,
        shadowBlob,
        t: Math.random() * 10,
        spd: variant==='elderly' ? 0.7 : (variant==='child' ? 2.2 : 1.5 + Math.random()*1.5),
        dir: Math.random() > 0.5 ? 1 : -1,
        startZ: 0,
        idlePhase: Math.random() * Math.PI * 2,
        blinkTimer: Math.random() * 4 + 2,
        _mixer: g.userData._mixer || null
      }
      return g
    }
  }

  // ── HIGH-FIDELITY AAA STYLIZED 3D CHARACTER MODEL ─────────────────────────
  const npcSkins = [0xd4a574, 0xc68642, 0x8d5524, 0xf1c27d, 0xffdbac, 0xe0ac69]
  const npcShirts = [0x3498db, 0x2ecc71, 0x9b59b6, 0xe67e22, 0x1abc9c, 0xe74c3c, 0x34495e]
  const npcPants = [0x555555, 0x2c3e50, 0x444444, 0x3d3d3d, 0x2d2d2d]
  const npcHairs = [0x1a1a1a, 0x3d2b1f, 0x654321, 0x8B4513, 0x2c1810, 0xb5651d]

  const skinColor = (app.skin != null) ? app.skin : (isPlayer ? 0xd4a574 : npcSkins[Math.floor(Math.random() * npcSkins.length)])
  const skinColorDk = new THREE.Color(skinColor).multiplyScalar(0.88).getHex()
  const hairColor = (app.hair != null) ? app.hair : (isPlayer ? 0x1a1a1a : npcHairs[Math.floor(Math.random() * npcHairs.length)])
  const hairHighlight = (app.hairHighlight != null) ? app.hairHighlight : (isPlayer ? 0x3498db : hairColor)
  const shirtColor = (app.shirt != null) ? app.shirt : (isPlayer ? 0xe74c3c : npcShirts[Math.floor(Math.random() * npcShirts.length)])
  const shirtAccent = (app.shirtAccent != null) ? app.shirtAccent : 0xffffff
  const shirtDk = new THREE.Color(shirtColor).multiplyScalar(0.75).getHex()
  const pantsColor = (app.pants != null) ? app.pants : (isPlayer ? 0x2c3e50 : npcPants[Math.floor(Math.random() * npcPants.length)])
  const pantsDk = new THREE.Color(pantsColor).multiplyScalar(0.78).getHex()
  const shoeColor = (app.shoes != null) ? app.shoes : (isPlayer ? 0x1a1a1a : 0x222222)
  const eyeColor = (app.eyeColor != null) ? app.eyeColor : (isPlayer ? 0x4a90d9 : 0x3d2b1f)

  const tGrad = window._toonGrad || null
  const SKIN = new THREE.MeshToonMaterial({ color: skinColor, gradientMap: tGrad })
  const SKIN2 = new THREE.MeshToonMaterial({ color: skinColorDk, gradientMap: tGrad })
  const HAIR = new THREE.MeshToonMaterial({ color: hairColor, gradientMap: tGrad })
  const HAIR_HI = new THREE.MeshToonMaterial({ color: hairHighlight, gradientMap: tGrad })
  const SHIRT = new THREE.MeshToonMaterial({ color: shirtColor, gradientMap: tGrad })
  const SHIRT_ACC = new THREE.MeshToonMaterial({ color: shirtAccent, gradientMap: tGrad })
  const SHIRT_DK = new THREE.MeshToonMaterial({ color: shirtDk, gradientMap: tGrad })
  const PANTS = new THREE.MeshToonMaterial({ color: pantsColor, gradientMap: tGrad })
  const PANTS_DK = new THREE.MeshToonMaterial({ color: pantsDk, gradientMap: tGrad })
  const SHOES = new THREE.MeshToonMaterial({ color: shoeColor, gradientMap: tGrad })
  const SHOE_SOLE = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: tGrad })
  const EYE_W = new THREE.MeshToonMaterial({ color: 0xffffff })
  const EYE_P = new THREE.MeshToonMaterial({ color: 0x111111 })
  const EYE_IRIS = new THREE.MeshToonMaterial({ color: eyeColor })
  const MOUTH = new THREE.MeshToonMaterial({ color: 0x8b4513 })
  const LIP_M = new THREE.MeshToonMaterial({ color: new THREE.Color(skinColor).multiplyScalar(0.92).getHex() })
  const NOSE_M = new THREE.MeshToonMaterial({ color: new THREE.Color(skinColor).multiplyScalar(0.95).getHex() })
  const EAR_INNER = new THREE.MeshToonMaterial({ color: new THREE.Color(skinColor).multiplyScalar(0.82).getHex() })
  const BELT = new THREE.MeshToonMaterial({ color: 0x222222 })
  const METALLIC = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8, roughness: 0.25 })
  const SILVER = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, metalness: 0.9, roughness: 0.2 })
  const OLED = new THREE.MeshBasicMaterial({ color: 0x00f0cc })
  const REFLECTIVE = new THREE.MeshBasicMaterial({ color: 0xe8e8e8 })

  function limb(rT, rB, h, mat, segs = 12) {
    return new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, segs, 1), mat)
  }
  function jointSphere(r, mat, segs = 12) {
    return new THREE.Mesh(new THREE.SphereGeometry(r, segs, segs), mat)
  }

  // ─── 1. HEAD & FACE ──────────────────────────────────────────────
  const headGroup = new THREE.Group()
  headGroup.position.y = 1.72 * sk

  // Sculpted skull & jaw
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.28 * sk, 20, 16), SKIN)
  skull.scale.set(1, 1.05, 0.96)
  headGroup.add(skull)

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.21 * sk, 16, 12), SKIN2)
  jaw.position.set(0, -0.17 * sk, 0.10 * sk)
  jaw.scale.set(0.86, 0.58, 0.78)
  headGroup.add(jaw)

  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.045 * sk, 10, 8), SKIN)
  chin.position.set(0, -0.24 * sk, 0.17 * sk)
  headGroup.add(chin)

  // Ears
  ;[-1, 1].forEach(s => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.045 * sk, 10, 8), SKIN2)
    ear.position.set(s * 0.28 * sk, 0.02 * sk, 0.0)
    ear.scale.set(0.5, 0.8, 0.4)
    headGroup.add(ear)

    const earIn = new THREE.Mesh(new THREE.SphereGeometry(0.022 * sk, 8, 6), EAR_INNER)
    earIn.position.set(s * 0.285 * sk, 0.02 * sk, 0.006 * sk)
    earIn.scale.set(0.4, 0.7, 0.3)
    headGroup.add(earIn)
  })

  // Eyes & Eyelids
  const _eyeLids = []
  ;[-1, 1].forEach(s => {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.048 * sk, 12, 10), EYE_W)
    ew.position.set(s * 0.105 * sk, 0.04 * sk, 0.235 * sk)
    ew.scale.set(1, 0.88, 0.6)
    headGroup.add(ew)

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.030 * sk, 10, 8), EYE_IRIS)
    iris.position.set(s * 0.105 * sk, 0.038 * sk, 0.260 * sk)
    headGroup.add(iris)

    const ep = new THREE.Mesh(new THREE.SphereGeometry(0.016 * sk, 8, 6), EYE_P)
    ep.position.set(s * 0.105 * sk, 0.038 * sk, 0.272 * sk)
    headGroup.add(ep)

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.007 * sk, 6, 4), EYE_W)
    hl.position.set(s * 0.095 * sk, 0.048 * sk, 0.276 * sk)
    headGroup.add(hl)

    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.054 * sk, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), SKIN)
    lid.position.set(s * 0.105 * sk, 0.068 * sk, 0.238 * sk)
    lid.scale.set(1, 0.7, 0.7)
    lid.rotation.x = -0.18
    headGroup.add(lid)
    _eyeLids.push(lid)

    // Eyebrow
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.11 * sk, 0.020 * sk, 0.028 * sk), HAIR)
    brow.position.set(s * 0.105 * sk, 0.115 * sk, 0.238 * sk)
    brow.rotation.z = s * 0.12
    headGroup.add(brow)
  })

  // Nose
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.020 * sk, 0.028 * sk, 0.085 * sk, 10), NOSE_M)
  nose.position.set(0, -0.03 * sk, 0.265 * sk)
  nose.rotation.x = Math.PI / 2 + 0.15
  headGroup.add(nose)

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.024 * sk, 10, 8), NOSE_M)
  noseTip.position.set(0, -0.065 * sk, 0.282 * sk)
  headGroup.add(noseTip)

  // Lips
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.075 * sk, 0.014 * sk, 0.020 * sk), MOUTH)
  mouth.position.set(0, -0.115 * sk, 0.255 * sk)
  headGroup.add(mouth)

  const lip = new THREE.Mesh(new THREE.SphereGeometry(0.028 * sk, 10, 6), LIP_M)
  lip.position.set(0, -0.13 * sk, 0.25 * sk)
  lip.scale.set(1.2, 0.45, 0.5)
  headGroup.add(lip)

  // Facial Hair
  const facialHair = app.facialHair || (isPlayer ? (app.facialHair || 'none') : 'none')
  if (facialHair === 'stubble') {
    const stubble = new THREE.Mesh(new THREE.SphereGeometry(0.22 * sk, 14, 10), HAIR)
    stubble.position.set(0, -0.18 * sk, 0.10 * sk)
    stubble.scale.set(0.88, 0.60, 0.80)
    headGroup.add(stubble)
  } else if (facialHair === 'beard') {
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.23 * sk, 16, 12), HAIR)
    beard.position.set(0, -0.19 * sk, 0.11 * sk)
    beard.scale.set(0.92, 0.68, 0.86)
    headGroup.add(beard)
  } else if (facialHair === 'mustache') {
    const stache = new THREE.Mesh(new THREE.TorusGeometry(0.06 * sk, 0.022 * sk, 8, 12, Math.PI * 0.8), HAIR)
    stache.position.set(0, -0.09 * sk, 0.26 * sk)
    stache.rotation.z = Math.PI * 0.1
    headGroup.add(stache)
  }

  // ─── 2. HAIRSTYLES (11 STYLES) ────────────────────────────────────
  const hairStyle = app.hairStyle || (isPlayer ? (app.hairStyle || 'quiff') : 'quiff')
  if (hairStyle !== 'bald') {
    if (hairStyle === 'buzz' || hairStyle === 'short') {
      const buzz = new THREE.Mesh(new THREE.SphereGeometry(0.29 * sk, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), HAIR)
      buzz.position.set(0, 0.09 * sk, -0.01 * sk)
      buzz.scale.set(1.02, 0.6, 1.02)
      headGroup.add(buzz)
    } else if (hairStyle === 'long_waves' || hairStyle === 'long') {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.30 * sk, 16, 12), HAIR)
      crown.position.set(0, 0.10 * sk, -0.02 * sk)
      crown.scale.set(1.02, 0.65, 1.0)
      headGroup.add(crown)
      ;[-1, 1].forEach(s => {
        const flow = limb(0.08 * sk, 0.045 * sk, 0.38 * sk, HAIR, 10)
        flow.position.set(s * 0.21 * sk, -0.20 * sk, -0.05 * sk)
        flow.rotation.z = s * 0.08
        headGroup.add(flow)
      })
      const backFlow = limb(0.18 * sk, 0.12 * sk, 0.36 * sk, HAIR, 12)
      backFlow.position.set(0, -0.16 * sk, -0.16 * sk)
      headGroup.add(backFlow)
    } else if (hairStyle === 'ponytail') {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.29 * sk, 16, 12), HAIR)
      crown.position.set(0, 0.10 * sk, -0.01 * sk)
      crown.scale.set(1.0, 0.58, 1.0)
      headGroup.add(crown)
      const tail = limb(0.06 * sk, 0.035 * sk, 0.32 * sk, HAIR, 10)
      tail.position.set(0, -0.10 * sk, -0.28 * sk)
      tail.rotation.x = 0.6
      headGroup.add(tail)
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.05 * sk, 0.014 * sk, 8, 12), SHIRT_ACC)
      tie.position.set(0, 0.04 * sk, -0.22 * sk)
      headGroup.add(tie)
    } else if (hairStyle === 'textured_fade') {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.29 * sk, 16, 12), HAIR)
      crown.position.set(0, 0.12 * sk, -0.01 * sk)
      crown.scale.set(0.95, 0.5, 0.95)
      headGroup.add(crown)
      for (let i = -2; i <= 2; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04 * sk, 0.10 * sk, 6), HAIR_HI)
        spike.position.set(i * 0.05 * sk, 0.24 * sk, 0.02 * sk)
        spike.rotation.x = 0.2
        headGroup.add(spike)
      }
    } else if (hairStyle === 'anime_spikes') {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.28 * sk, 14, 10), HAIR)
      crown.position.set(0, 0.10 * sk, -0.01 * sk)
      headGroup.add(crown)
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.055 * sk, 0.16 * sk, 5), HAIR)
        sp.position.set(Math.cos(ang) * 0.18 * sk, 0.20 * sk, Math.sin(ang) * 0.18 * sk)
        sp.rotation.set(Math.sin(ang) * 0.4, 0, -Math.cos(ang) * 0.4)
        headGroup.add(sp)
      }
    } else if (hairStyle === 'turban') {
      const turbanMain = new THREE.Mesh(new THREE.SphereGeometry(0.34 * sk, 16, 12), SHIRT_ACC)
      turbanMain.position.set(0, 0.14 * sk, 0)
      turbanMain.scale.set(1.08, 0.85, 1.15)
      headGroup.add(turbanMain)
      const crest = new THREE.Mesh(new THREE.SphereGeometry(0.035 * sk, 8, 8), METALLIC)
      crest.position.set(0, 0.22 * sk, 0.32 * sk)
      headGroup.add(crest)
    } else if (hairStyle === 'hijab') {
      const hijabWrap = new THREE.Mesh(new THREE.SphereGeometry(0.33 * sk, 18, 14), SHIRT_ACC)
      hijabWrap.position.set(0, 0.08 * sk, -0.02 * sk)
      hijabWrap.scale.set(1.05, 1.1, 1.05)
      headGroup.add(hijabWrap)
    } else {
      // Quiff / Classic modern pomp
      const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.30 * sk, 16, 12), HAIR)
      hairBack.position.set(0, 0.06 * sk, -0.04 * sk)
      hairBack.scale.set(1.0, 0.58, 1.0)
      headGroup.add(hairBack)

      const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.27 * sk, 14, 10), HAIR)
      quiff.position.set(0, 0.18 * sk, 0.06 * sk)
      quiff.scale.set(0.85, 0.42, 1.1)
      quiff.rotation.x = -0.25
      headGroup.add(quiff)
    }
  }

  // ─── 3. ACCESSORIES (HEADWEAR & EYEWEAR) ─────────────────────────
  if (isPlayer && app.accessories) {
    const acc = app.accessories
    // Cap
    if (acc.cap || acc.capBackwards) {
      const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.30 * sk, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), SHIRT)
      capTop.position.set(0, 0.12 * sk, -0.01 * sk)
      capTop.scale.set(1.04, 0.52, 1.04)
      headGroup.add(capTop)

      const brimDir = acc.capBackwards ? -0.16 : 0.16
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * sk, 0.31 * sk, 0.02 * sk, 14), SHIRT_DK)
      brim.position.set(0, 0.10 * sk, brimDir * sk)
      brim.scale.set(1, 1, 0.65)
      headGroup.add(brim)
    }

    // Beanie
    if (acc.beanie) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32 * sk, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), SHIRT)
      dome.position.set(0, 0.11 * sk, -0.02 * sk)
      headGroup.add(dome)
      const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.06 * sk, 10, 8), SHIRT_ACC)
      pompom.position.set(0, 0.28 * sk, -0.02 * sk)
      headGroup.add(pompom)
    }

    // Racing Helmet
    if (acc.helmet) {
      const hDome = new THREE.Mesh(new THREE.SphereGeometry(0.34 * sk, 18, 14), SHIRT)
      hDome.position.set(0, 0.08 * sk, -0.02 * sk)
      headGroup.add(hDome)
      const visor = new THREE.Mesh(new THREE.SphereGeometry(0.28 * sk, 12, 8, 0, Math.PI * 1.2, 0, Math.PI * 0.4), new THREE.MeshStandardMaterial({ color: 0x111122, metalness: 0.9, roughness: 0.1 }))
      visor.position.set(0, 0.06 * sk, 0.08 * sk)
      visor.scale.set(1.1, 0.55, 0.95)
      headGroup.add(visor)
    }

    // Glasses / Sunglasses / Cyber Visor
    if (acc.glasses || acc.sunglasses || acc.cyberVisor) {
      if (acc.cyberVisor) {
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36 * sk, 0.06 * sk, 0.12 * sk), OLED)
        visor.position.set(0, 0.04 * sk, 0.24 * sk)
        headGroup.add(visor)
      } else {
        const lensMat = acc.sunglasses ? new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.9, roughness: 0.1 }) : new THREE.MeshToonMaterial({ color: 0x88ccff, transparent: true, opacity: 0.4 })
        ;[-1, 1].forEach(s => {
          const lens = new THREE.Mesh(new THREE.SphereGeometry(0.075 * sk, 12, 10), lensMat)
          lens.position.set(s * 0.13 * sk, 0.02 * sk, 0.24 * sk)
          lens.scale.set(1, 0.75, 0.25)
          headGroup.add(lens)
          const frame = new THREE.Mesh(new THREE.TorusGeometry(0.072 * sk, 0.014 * sk, 8, 16), SILVER)
          frame.position.set(s * 0.13 * sk, 0.02 * sk, 0.24 * sk)
          headGroup.add(frame)
        })
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08 * sk, 0.018 * sk, 0.018 * sk), SILVER)
        bridge.position.set(0, 0.02 * sk, 0.24 * sk)
        headGroup.add(bridge)
      }
    }

    // Headphones around neck
    if (acc.headphones) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.24 * sk, 0.025 * sk, 8, 18, Math.PI * 1.1), SILVER)
      band.position.set(0, -0.16 * sk, 0.02 * sk)
      band.rotation.x = Math.PI / 2 + 0.3
      headGroup.add(band)
      ;[-1, 1].forEach(s => {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * sk, 0.07 * sk, 0.04 * sk, 12), SHIRT)
        cup.position.set(s * 0.24 * sk, -0.16 * sk, 0.04 * sk)
        cup.rotation.z = Math.PI / 2
        headGroup.add(cup)
      })
    }
  }

  // Neck
  const neck = limb(0.085 * sk, 0.105 * sk, 0.15 * sk, SKIN, 12)
  const neckGroup = new THREE.Group()
  neckGroup.position.y = 1.56 * sk
  neckGroup.add(neck)
  g.add(neckGroup)
  g.add(headGroup)

  // ─── 4. TORSO & LAYERED OUTFITS ──────────────────────────────────
  const tH = 0.66 * sk
  const torsoGroup = new THREE.Group()
  torsoGroup.position.y = 1.23 * sk

  const chest = limb(0.34 * sk, 0.30 * sk, tH * 0.54, SHIRT, 14)
  chest.position.y = tH * 0.15
  torsoGroup.add(chest)

  const outfit = app.outfit || (isPlayer ? (app.outfit || 'streetwear') : 'streetwear')
  if (outfit === 'kaali_peeli') {
    // Kaali-Peeli Taxi Hero Yellow Chest Stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.36 * sk, 0.09 * sk, 0.28 * sk), new THREE.MeshToonMaterial({ color: 0xf5b81e, gradientMap: tGrad }))
    stripe.position.set(0, tH * 0.16, 0.01 * sk)
    torsoGroup.add(stripe)
  } else if (outfit === 'safety_vest') {
    // High-Vis Neon Vest
    const vest = limb(0.36 * sk, 0.32 * sk, tH * 0.52, new THREE.MeshToonMaterial({ color: 0xccff00 }), 14)
    vest.position.y = tH * 0.15
    torsoGroup.add(vest)
    const refStripe = new THREE.Mesh(new THREE.BoxGeometry(0.38 * sk, 0.04 * sk, 0.30 * sk), REFLECTIVE)
    refStripe.position.set(0, tH * 0.16, 0.01 * sk)
    torsoGroup.add(refStripe)
  } else if (outfit === 'police') {
    // Police Badges & Pocket
    const badge = new THREE.Mesh(new THREE.SphereGeometry(0.025 * sk, 8, 8), METALLIC)
    badge.position.set(-0.12 * sk, tH * 0.22, 0.28 * sk)
    torsoGroup.add(badge)
    ;[-1, 1].forEach(s => {
      const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.08 * sk, 0.02 * sk, 0.12 * sk), SHIRT_DK)
      epaulette.position.set(s * 0.28 * sk, tH * 0.38, 0)
      torsoGroup.add(epaulette)
    })
  } else {
    // Streetwear Kangaroo Pocket & Drawstrings
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.24 * sk, 0.12 * sk, 0.06 * sk), SHIRT_DK)
    pocket.position.set(0, tH * 0.06, 0.25 * sk)
    torsoGroup.add(pocket)
    ;[-0.05, 0.05].forEach(x => {
      const string = limb(0.008 * sk, 0.008 * sk, 0.16 * sk, SHIRT_ACC, 6)
      string.position.set(x * sk, tH * 0.24, 0.28 * sk)
      torsoGroup.add(string)
    })
  }

  const waist = limb(0.30 * sk, 0.26 * sk, tH * 0.48, SHIRT_DK, 12)
  waist.position.y = -tH * 0.18
  torsoGroup.add(waist)

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.28 * sk, 0.025 * sk, 8, 18), BELT)
  belt.position.y = -tH * 0.40
  belt.rotation.x = Math.PI / 2
  torsoGroup.add(belt)

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06 * sk, 0.04 * sk, 0.02 * sk), SILVER)
  buckle.position.set(0, -tH * 0.40, 0.28 * sk)
  torsoGroup.add(buckle)

  g.add(torsoGroup)

  // ─── 5. ARMS & HANDS ─────────────────────────────────────────────
  const lArmP = new THREE.Group()
  lArmP.position.set(-0.38 * sk, 1.38 * sk, 0)
  const lUA = limb(0.085 * sk, 0.075 * sk, 0.32 * sk, SHIRT, 12)
  lUA.position.y = -0.16 * sk
  lArmP.add(lUA)
  const lElbow = jointSphere(0.055 * sk, SHIRT_DK)
  lElbow.position.set(0, -0.33 * sk, 0)
  lArmP.add(lElbow)
  const lFore = limb(0.070 * sk, 0.058 * sk, 0.28 * sk, SKIN, 12)
  lFore.position.set(0, -0.48 * sk, 0)
  lArmP.add(lFore)
  const lWrist = jointSphere(0.038 * sk, SKIN2)
  lWrist.position.set(0, -0.63 * sk, 0)
  lArmP.add(lWrist)

  // Smartwatch on left wrist
  if (isPlayer && (app.accessories?.smartwatch !== false)) {
    const watchBand = new THREE.Mesh(new THREE.TorusGeometry(0.052 * sk, 0.015 * sk, 8, 14), BELT)
    watchBand.position.set(0, -0.62 * sk, 0)
    watchBand.rotation.x = Math.PI / 2
    lArmP.add(watchBand)
    const watchScreen = new THREE.Mesh(new THREE.BoxGeometry(0.035 * sk, 0.045 * sk, 0.012 * sk), OLED)
    watchScreen.position.set(0, -0.62 * sk, 0.055 * sk)
    lArmP.add(watchScreen)
  }

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.048 * sk, 10, 8), SKIN2)
  lHand.position.set(0, -0.68 * sk, 0)
  lHand.scale.set(0.9, 1, 0.7)
  lArmP.add(lHand)
  g.add(lArmP)

  const rArmP = new THREE.Group()
  rArmP.position.set(0.38 * sk, 1.38 * sk, 0)
  const rUA = limb(0.085 * sk, 0.075 * sk, 0.32 * sk, SHIRT, 12)
  rUA.position.y = -0.16 * sk
  rArmP.add(rUA)
  const rElbow = jointSphere(0.055 * sk, SHIRT_DK)
  rElbow.position.set(0, -0.33 * sk, 0)
  rArmP.add(rElbow)
  const rFore = limb(0.070 * sk, 0.058 * sk, 0.28 * sk, SKIN, 12)
  rFore.position.set(0, -0.48 * sk, 0)
  rArmP.add(rFore)
  const rWrist = jointSphere(0.038 * sk, SKIN2)
  rWrist.position.set(0, -0.63 * sk, 0)
  rArmP.add(rWrist)
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.048 * sk, 10, 8), SKIN2)
  rHand.position.set(0, -0.68 * sk, 0)
  rHand.scale.set(0.9, 1, 0.7)
  rArmP.add(rHand)
  g.add(rArmP)

  // ─── 6. LEGS & DETAILED FOOTWEAR ─────────────────────────────────
  const lLegP = new THREE.Group()
  lLegP.position.set(-0.14 * sk, 0.82 * sk, 0)
  const lUL = limb(0.11 * sk, 0.095 * sk, 0.42 * sk, PANTS, 12)
  lUL.position.y = -0.21 * sk
  lLegP.add(lUL)
  const lKnee = jointSphere(0.065 * sk, PANTS_DK)
  lKnee.position.set(0, -0.43 * sk, 0)
  lLegP.add(lKnee)
  const lLL = limb(0.09 * sk, 0.075 * sk, 0.38 * sk, PANTS_DK, 12)
  lLL.position.y = -0.62 * sk
  lLegP.add(lLL)
  const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.12 * sk, 0.08 * sk, 0.22 * sk), SHOES)
  lShoe.position.set(0.01 * sk, -0.86 * sk, 0.04 * sk)
  lLegP.add(lShoe)
  const lSole = new THREE.Mesh(new THREE.BoxGeometry(0.125 * sk, 0.025 * sk, 0.23 * sk), SHOE_SOLE)
  lSole.position.set(0.01 * sk, -0.90 * sk, 0.04 * sk)
  lLegP.add(lSole)
  g.add(lLegP)

  const rLegP = new THREE.Group()
  rLegP.position.set(0.14 * sk, 0.82 * sk, 0)
  const rUL = limb(0.11 * sk, 0.095 * sk, 0.42 * sk, PANTS, 12)
  rUL.position.y = -0.21 * sk
  rLegP.add(rUL)
  const rKnee = jointSphere(0.065 * sk, PANTS_DK)
  rKnee.position.set(0, -0.43 * sk, 0)
  rLegP.add(rKnee)
  const rLL = limb(0.09 * sk, 0.075 * sk, 0.38 * sk, PANTS_DK, 12)
  rLL.position.y = -0.62 * sk
  rLegP.add(rLL)
  const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.12 * sk, 0.08 * sk, 0.22 * sk), SHOES)
  rShoe.position.set(-0.01 * sk, -0.86 * sk, 0.04 * sk)
  rLegP.add(rShoe)
  const rSole = new THREE.Mesh(new THREE.BoxGeometry(0.125 * sk, 0.025 * sk, 0.23 * sk), SHOE_SOLE)
  rSole.position.set(-0.01 * sk, -0.90 * sk, 0.04 * sk)
  rLegP.add(rSole)
  g.add(rLegP)

  // ─── 7. BACKPACK & SCARVES ───────────────────────────────────────
  if (isPlayer && app.accessories?.backpack) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32 * sk, 0.42 * sk, 0.18 * sk), SHIRT_DK)
    bag.position.set(0, 1.28 * sk, -0.24 * sk)
    g.add(bag)
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.24 * sk, 0.16 * sk, 0.06 * sk), SHIRT)
    pocket.position.set(0, 1.20 * sk, -0.34 * sk)
    g.add(pocket)
  }

  // ─── 8. CONTACT SHADOW & HITBOX ──────────────────────────────────
  const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.35 * sk, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }))
  shadowBlob.rotation.x = -Math.PI / 2
  shadowBlob.position.y = 0.01
  g.add(shadowBlob)

  const hb = new THREE.Mesh(new THREE.BoxGeometry(0.6 * sk, 1.8 * sk, 0.6 * sk), new THREE.MeshBasicMaterial({ visible: false }))
  hb.position.y = 0.9 * sk
  g.add(hb)

  // UserData Kinematics & Emote controller
  g.userData = {
    isStylizedHero: true,
    isPlayer,
    _sk: sk,
    headGroup,
    torsoGroup,
    lArm: lArmP,
    rArm: rArmP,
    lLeg: lLegP,
    rLeg: rLegP,
    eyeLids: _eyeLids,
    shadowBlob,
    pose: 'idle',
    animTime: 0,
    walkPhase: 0,
    blinkTimer: 3.0,
    update(dt, speed = 0) {
      this.animTime += dt
      const t = this.animTime

      // Blinking
      this.blinkTimer -= dt
      if (this.blinkTimer <= 0) {
        this.blinkTimer = 2.5 + Math.random() * 3.5
      }
      const isBlinking = this.blinkTimer < 0.15
      if (this.eyeLids) {
        this.eyeLids.forEach(lid => { lid.scale.y = isBlinking ? 0.1 : 0.7 })
      }

      if (this.pose === 'walk' || speed > 0.05) {
        const strideSpeed = Math.max(8, speed * 22)
        this.walkPhase += dt * strideSpeed
        const swing = Math.sin(this.walkPhase) * 0.65

        this.rArm.rotation.x = swing
        this.lArm.rotation.x = -swing
        this.rLeg.rotation.x = -swing
        this.lLeg.rotation.x = swing

        this.headGroup.position.y = (1.72 + Math.abs(Math.sin(this.walkPhase * 2)) * 0.04) * this._sk
        this.torsoGroup.position.y = (1.23 + Math.abs(Math.sin(this.walkPhase * 2)) * 0.03) * this._sk
      } else if (this.pose === 'wave') {
        this.rArm.rotation.x = 0
        this.rArm.rotation.z = 2.4 + Math.sin(t * 8) * 0.35
        this.lArm.rotation.set(0, 0, 0)
        this.rLeg.rotation.set(0, 0, 0)
        this.lLeg.rotation.set(0, 0, 0)
        this.headGroup.rotation.y = 0.2
      } else if (this.pose === 'thumbs_up') {
        this.rArm.rotation.x = -1.4
        this.rArm.rotation.z = -0.3
        this.lArm.rotation.set(0, 0, 0)
        this.rLeg.rotation.set(0, 0, 0)
        this.lLeg.rotation.set(0, 0, 0)
        this.headGroup.rotation.set(0.1, -0.2, 0)
      } else if (this.pose === 'victory') {
        this.rArm.rotation.set(0, 0, 2.6 + Math.sin(t * 4) * 0.15)
        this.lArm.rotation.set(0, 0, -2.6 - Math.sin(t * 4) * 0.15)
        this.rLeg.rotation.x = -0.15
        this.lLeg.rotation.x = 0.15
      } else {
        // Idle breathing
        const breathe = Math.sin(t * 2.5) * 0.005
        this.torsoGroup.position.y = (1.23 + breathe) * this._sk
        this.headGroup.position.y = (1.72 + breathe * 0.6) * this._sk
        this.rArm.rotation.x = Math.sin(t * 2.5) * 0.04
        this.lArm.rotation.x = -Math.sin(t * 2.5) * 0.04
        this.rLeg.rotation.set(0, 0, 0)
        this.lLeg.rotation.set(0, 0, 0)
      }
    }
  }

  return g
};

// Expose to window
window._buildHuman = _buildHuman;


function updateTrafficAuthUI() {
  let user = null
  if (window.colUser) {
    const uObj = window.colUser.user || window.colUser
    const meta = uObj.user_metadata || {}
    user = {
      name: window.colUser.name || meta.full_name || meta.name || 'Driver',
      email: uObj.email,
      avatar: window.colUser.picture || meta.avatar_url || meta.picture || meta.avatar
    }
  } else {
    try {
      const localData = localStorage.getItem('traffic_local_user')
      if (localData) user = JSON.parse(localData)
    } catch (e) {}
  }

  const profileDiv = document.getElementById('trafficUserProfile')
  const pfp = document.getElementById('trafficUserPfp')
  const initials = document.getElementById('trafficUserInitials')
  const userName = document.getElementById('trafficUserName')

  document.querySelectorAll('.dynamic-auth-btn').forEach((b) => {
    const chartSvg = window.TrafficIcons ? window.TrafficIcons.svg('chart', 15) : ''
    b.innerHTML = user ? (chartSvg + ' <span>Dashboard</span>') : 'Sign In'
    b.onclick = () => {
      if (user) {
        window.location.href = 'TrafficDashboard.html'
      } else {
        if (typeof window.openGlobalLogin === 'function') {
          window.openGlobalLogin()
        } else if (typeof window.openLogin === 'function') {
          window.openLogin()
        } else if (typeof window.openSettingsModal === 'function') {
          window.openSettingsModal('profile')
        }
      }
    }
  })

  const topProfBtn = document.getElementById('top-profile-btn')
  const topProfLbl = document.getElementById('top-profile-label')
  if (topProfBtn && topProfLbl) {
    if (user) {
      const displayName = user.name ? user.name.split(' ')[0] : 'Profile'
      topProfLbl.textContent = displayName
      topProfBtn.title = 'Driver Dashboard: ' + (user.name || 'Driver')
    } else {
      topProfLbl.textContent = 'Sign In'
      topProfBtn.title = 'Sign In'
    }
  }

  const getStartedBtn = document.getElementById('enter-academy-btn')
  if (getStartedBtn) {
    getStartedBtn.innerHTML = user ? 'Start Academy' : 'Get Started'
  }

  const navBtn = document.getElementById('academy-sign-in-btn')
  if (navBtn) {navBtn.style.display = user ? 'none' : 'block'}

  if (user) {
    if (profileDiv) {
      profileDiv.style.display = 'flex'
      profileDiv.onclick = () => (window.location.href = 'TrafficDashboard.html')
    }

    if (userName) {userName.textContent = user.name || 'Driver'}

    if (user.avatar && pfp) {
      pfp.src = user.avatar
      pfp.style.setProperty('display', 'block', 'important')
      if (initials) {initials.style.setProperty('display', 'none', 'important')}
    } else if (initials && user.name) {
      initials.textContent = user.name.charAt(0).toUpperCase()
      initials.style.setProperty('display', 'flex', 'important')
      if (pfp) {pfp.style.setProperty('display', 'none', 'important')}
    }
  } else {
    if (profileDiv) {profileDiv.style.display = 'none'}
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('col-auth-changed', function() {
    updateTrafficAuthUI()
    setTimeout(updateTrafficAuthUI, 200)
  })
}


updateTrafficAuthUI()

window.addEventListener('DOMContentLoaded', updateTrafficAuthUI)



function selectVehicle(vehicleId) {
  if (ui && typeof ui._selectVehicle === 'function') {
    ui._selectVehicle(vehicleId)
  } else {
    S.vehicle = vehicleId.charAt(0).toUpperCase() + vehicleId.slice(1)
    save()
    toast(` Vehicle set to ${vehicleId}`, '#34d399')
  }
}


const MYSTERY_REWARDS = [
  { type: 'xp', amount: 500, label: '+500 Bonus XP', desc: '+500 XP added to your profile!' },
  { type: 'wallet', amount: 5000, label: '₹5,000 Cash Bonus', desc: '₹5,000 added to your Career Wallet!' },
  { type: 'streak', amount: 1, label: 'Streak Shield', desc: 'Your next missed day won\'t break your streak!' },
  { type: 'badge', badgeId: 'lucky_driver', label: 'Lucky Driver Badge', desc: 'Rare badge unlocked on your profile!' },
  { type: 'double_xp', amount: 2, label: '2x XP Boost', desc: 'Your next completed lesson gives 2x XP!' }
]

function grantMysteryReward() {
  const reward = MYSTERY_REWARDS[Math.floor(Math.random() * MYSTERY_REWARDS.length)]
  if (reward.type === 'xp') {
    S.total = (S.total || 0) + reward.amount
  } else if (reward.type === 'wallet') {
    const curW = Number.isFinite(S.wallet) ? S.wallet : 50000
    S.wallet = Math.max(0, curW + reward.amount)
    S.walletUpdatedAt = new Date().toISOString()
    if (window.WalletHistory) window.WalletHistory.earn('mystery_reward', reward.amount, { label: reward.label })
    const hw = document.getElementById('hwallet')
    if (hw) hw.textContent = '₹' + S.wallet.toLocaleString('en-IN')
  } else if (reward.type === 'streak') {
    S.streakShield = (S.streakShield || 0) + reward.amount
  } else if (reward.type === 'double_xp') {
    S.doubleXp = true
  } else if (reward.type === 'badge') {
    if (!S.badges) {S.badges = []}
    if (!S.badges.includes(reward.badgeId)) {S.badges.push(reward.badgeId)}
  }
  save({ immediate: true })
  showMysteryRewardModal(reward)
}

function showMysteryRewardModal(reward) {
  const modal = document.createElement('div')
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;'
  const ico = window.TrafficIcons ? window.TrafficIcons.svg('sparkles', 38) : ''
  modal.innerHTML = `
    <div style="background:linear-gradient(135deg,var(--card),var(--void));border:2px solid var(--signal);border-radius:20px;padding:32px;max-width:360px;width:100%;text-align:center;position:relative;overflow:hidden;">
      <div style="display:inline-flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:16px;background:rgba(242,184,75,0.14);color:var(--signal);margin-bottom:16px;animation:bounce 0.6s ease;">${ico}</div>
      <h2 style="font-family:'Instrument Serif',serif;font-size:1.8rem;margin:0 0 8px;">MYSTERY REWARD</h2>
      <div style="font-size:1.4rem;font-weight:800;color:var(--signal);margin-bottom:8px;">${reward.label}</div>
      <p style="color:var(--muted);margin-bottom:24px;">${reward.desc}</p>
      <button type="button" class="btn" data-ui-action="close-modal" style="background:var(--signal);color:#000;font-weight:700;padding:12px 32px;border-radius:10px;">Claim</button>
    </div>
  `
  modal.className = 'modal'
  document.body.appendChild(modal)
  

  if (!document.getElementById('mystery-anim')) {
    const style = document.createElement('style')
    style.id = 'mystery-anim'
    style.textContent = '@keyframes bounce { 0%,100%{transform:scale(1)} 50%{transform:scale(1.2)} }'
    document.head.appendChild(style)
  }
}


function showConsequenceModal(violationType, severity = 'normal') {
  const stat = window.COURSE?.getMumbaiStat?.(violationType) || { stat: '—', unit: 'data unavailable', year: 2024, source: 'MTP' }
  const violationNames = {
    signal_jump: 'Signal Jump',
    sidewalk_bike: 'Sidewalk Riding',
    wrong_side: 'Wrong Side Driving',
    no_helmet: 'No Helmet',
    phone_driving: 'Phone While Driving',
    drunk_driving: 'Drunk Driving',
    zebra_violation: 'Zebra Crossing Violation',
    high_beam: 'High Beam Misuse',
    ambulance_block: 'Ambulance Blocking',
    school_zone: 'School Zone Speeding'
  }
  const name = violationNames[violationType] || violationType
  const fines = {
    signal_jump: '₹1,000–5,000',
    sidewalk_bike: '₹500–2,000',
    wrong_side: '₹500–5,000',
    no_helmet: '₹1,000 + license suspension',
    phone_driving: '₹5,000',
    drunk_driving: '₹10,000 + 6mo jail',
    zebra_violation: '₹500–2,000',
    high_beam: '₹500–2,000',
    ambulance_block: '₹10,000',
    school_zone: '₹2,000–10,000'
  }
  const fine = fines[violationType] || '₹500–10,000'
  const isMobile = window.innerWidth <= 768
  
  const modal = document.createElement('div')
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.9);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;'
  modal.innerHTML = `
    <div class="modal" style="background:linear-gradient(135deg,var(--card),var(--void));border:2px solid ${severity === 'critical' ? 'var(--red)' : 'var(--signal)'};border-radius:16px;padding:${isMobile ? '20px' : '28px'};max-width:${isMobile ? '95%' : '480px'};width:100%;position:relative;animation:modalIn 0.3s ease;">
      <div style="display:flex;align-items:flex-start;gap:12px;">
        <div style="font-size:${isMobile ? '2rem' : '2.5rem'};flex-shrink:0;">${severity === 'critical' ? '' : ''}</div>
        <div style="flex:1;">
          <h2 style="font-family:'Instrument Serif',serif;font-size:${isMobile ? '1.3rem' : '1.5rem'};margin:0 0 4px;">${name} Violation</h2>
          <p style="color:var(--signal);font-weight:700;font-size:0.85rem;margin:0 0 12px;">Fine: ${fine}</p>
        </div>
      </div>
      <div style="margin:16px 0;padding:12px;background:rgba(94,212,245,0.1);border:1px solid rgba(94,212,245,0.3);border-radius:8px;">
        <div style="font-size:0.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">Mumbai Traffic Police Data (${stat.year})</div>
        <div style="font-size:${isMobile ? '1.1rem' : '1.3rem'};font-weight:800;color:var(--signal);font-family:'Lora',serif;">${stat.stat}</div>
        <div style="font-size:0.8rem;color:var(--muted);">${stat.unit}</div>
        <div style="font-size:0.65rem;color:var(--muted);margin-top:4px;">Source: ${stat.source}</div>
      </div>
      ${severity === 'critical' ? `
        <div style="padding:10px;background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.4);border-radius:8px;margin-bottom:16px;">
          <div style="font-size:0.75rem;color:var(--red);font-weight:700;text-transform:uppercase;letter-spacing:0.05em;"> Critical Risk</div>
          <div style="font-size:0.8rem;color:var(--text);margin-top:4px;">This violation causes ${stat.unit.includes('fatal') ? 'fatalities' : 'serious injuries'} in Mumbai every year.</div>
        </div>
      ` : ''}
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn" data-ui-action="close-modal" style="flex:1;background:var(--signal);color:#000;font-weight:700;padding:12px;border-radius:10px;">Understood</button>
        <button type="button" class="btn btn-s" data-ui-action="practice-safe" style="flex:1;padding:12px;border-radius:10px;">Practice Safe</button>
      </div>
    </div>
  `
  modal.className = 'modal'
  document.body.appendChild(modal)
  

  if (!document.getElementById('modal-anim')) {
    const style = document.createElement('style')
    style.id = 'modal-anim'
    style.textContent = '@keyframes modalIn { from { opacity: 0; transform: scale(0.95) translateY(20px); } to { opacity: 1; transform: scale(1) translateY(0); } }'
    document.head.appendChild(style)
  }
}


(function() {
  const SKINS = [
    { hex: 0xffe0bd, name: 'Fair 1' }, { hex: 0xfce4c7, name: 'Fair 2' },
    { hex: 0xf1c27d, name: 'Warm Beige' }, { hex: 0xe0ac69, name: 'Wheatish' },
    { hex: 0xd4a574, name: 'Medium Mumbai' }, { hex: 0xc68642, name: 'Tan' },
    { hex: 0xb57838, name: 'Dusky' }, { hex: 0x995c2c, name: 'Deep Bronze' },
    { hex: 0x8d5524, name: 'Rich Brown' }, { hex: 0x6e3c16, name: 'Chestnut' },
    { hex: 0x5c3317, name: 'Dark' }, { hex: 0x3d200f, name: 'Deep Espresso' }
  ];
  const HAIRS = [
    { hex: 0x0a0a0a, name: 'Jet Black' }, { hex: 0x221a15, name: 'Espresso' },
    { hex: 0x3d2b1f, name: 'Dark Brown' }, { hex: 0x5c3a21, name: 'Mocha' },
    { hex: 0x8B4513, name: 'Chestnut' }, { hex: 0xb5651d, name: 'Auburn' },
    { hex: 0xd4a017, name: 'Dark Blonde' }, { hex: 0xe8c872, name: 'Golden' },
    { hex: 0xc0c0c0, name: 'Silver Gray' }, { hex: 0xffffff, name: 'Platinum' },
    { hex: 0xd32f2f, name: 'Crimson' }, { hex: 0xe91e63, name: 'Neon Pink' },
    { hex: 0x9c27b0, name: 'Purple' }, { hex: 0x00bcd4, name: 'Cyan Blue' },
    { hex: 0x4caf50, name: 'Emerald' }, { hex: 0xff9800, name: 'Orange Flame' }
  ];
  const HAIRSTYLES = [
    { id: 'quiff', name: 'Modern Quiff', icon: 'sparkles', desc: 'Pompadour fade' },
    { id: 'textured_fade', name: 'Textured Fade', icon: 'sparkles', desc: 'Spiky textured top' },
    { id: 'long_waves', name: 'Long Waves', icon: 'droplet', desc: 'Flowing locks' },
    { id: 'ponytail', name: 'High Ponytail', icon: 'sparkles', desc: 'Sleek tie & ribbon' },
    { id: 'side_part', name: 'Executive Part', icon: 'sparkles', desc: 'Classic side parting' },
    { id: 'curly_afro', name: 'Curly Afro', icon: 'sparkles', desc: 'Tight textured curls' },
    { id: 'anime_spikes', name: 'Anime Spikes', icon: 'zap', desc: 'Dynamic styled spikes' },
    { id: 'turban', name: 'Royal Pagri', icon: 'trophy', desc: 'Traditional turban & crest' },
    { id: 'hijab', name: 'Modern Hijab', icon: 'sparkles', desc: 'Elegant draped wrap' },
    { id: 'buzz', name: 'Buzz Cut', icon: 'sparkles', desc: 'Clean razor fade' },
    { id: 'bald', name: 'Sleek Bald', icon: 'sparkles', desc: 'Smooth aerodynamic' }
  ];
  const FACIAL_HAIR = [
    { id: 'none', name: 'Clean Shaved', icon: 'sparkles' },
    { id: 'stubble', name: "5 O'Clock Stubble", icon: 'sparkles' },
    { id: 'beard', name: 'Full Sculpted Beard', icon: 'sparkles' },
    { id: 'mustache', name: 'Mumbai Mustache', icon: 'sparkles' }
  ];
  const EYES = [
    { hex: 0x4a90d9, name: 'Sky Blue' }, { hex: 0x3d2b1f, name: 'Dark Brown' },
    { hex: 0x2e7d32, name: 'Emerald Green' }, { hex: 0x616161, name: 'Steel Gray' },
    { hex: 0x6d4c41, name: 'Warm Hazel' }, { hex: 0x00acc1, name: 'Bright Teal' },
    { hex: 0x8e24aa, name: 'Amethyst' }, { hex: 0xf59e0b, name: 'Amber Gold' },
    { hex: 0xef4444, name: 'Ruby Glow' }, { hex: 0x111827, name: 'Obsidian' }
  ];
  const OUTFIT_MODELS = [
    { id: 'streetwear', name: 'Urban Hoodie', icon: 'bike', desc: 'Layered streetwear hoodie' },
    { id: 'kaali_peeli', name: 'Kaali-Peeli Jacket', icon: 'car', desc: 'Yellow racing stripe pilot' },
    { id: 'kurta', name: 'Royal Kurta', icon: 'sparkles', desc: 'Traditional Nehru collar' },
    { id: 'police', name: 'Traffic Police', icon: 'shield', desc: 'Khaki duty uniform & badge' },
    { id: 'varsity', name: 'College Varsity', icon: 'grad', desc: 'Striped ribbed jacket' },
    { id: 'safety_vest', name: 'High-Vis Rider', icon: 'sparkles', desc: 'Reflective safety vest' },
    { id: 'suit', name: 'Executive Suit', icon: 'sparkles', desc: 'Tailored formal blazer' }
  ];
  const SHIRTS = [
    { hex: 0xe74c3c, name: 'Red' }, { hex: 0x3498db, name: 'Blue' },
    { hex: 0x2ecc71, name: 'Green' }, { hex: 0xf39c12, name: 'Orange' },
    { hex: 0x9b59b6, name: 'Purple' }, { hex: 0x1abc9c, name: 'Teal' },
    { hex: 0xe67e22, name: 'Amber' }, { hex: 0x34495e, name: 'Navy' },
    { hex: 0xffffff, name: 'White' }, { hex: 0x18181b, name: 'Black' },
    { hex: 0xf43f5e, name: 'Rose' }, { hex: 0x06b6d4, name: 'Cyan' },
    { hex: 0x84cc16, name: 'Lime' }, { hex: 0x6366f1, name: 'Indigo' },
    { hex: 0xd97706, name: 'Gold' }, { hex: 0x475569, name: 'Slate' }
  ];
  const PANTS_MODELS = [
    { id: 'jeans', name: 'Denim Jeans', icon: 'sparkles' },
    { id: 'cargo', name: 'Cargo Joggers', icon: 'sparkles' },
    { id: 'chinos', name: 'Slim Chinos', icon: 'sparkles' },
    { id: 'dhoti', name: 'Churidar / Dhoti', icon: 'sparkles' },
    { id: 'shorts', name: 'Urban Shorts', icon: 'sparkles' },
    { id: 'formal', name: 'Formal Slacks', icon: 'sparkles' }
  ];
  const SHOE_MODELS = [
    { id: 'hightops', name: 'High-Top Kicks', icon: 'sparkles' },
    { id: 'runners', name: 'Air Runners', icon: 'pedestrian' },
    { id: 'boots', name: 'Combat Boots', icon: 'sparkles' },
    { id: 'loafers', name: 'Casual Loafers', icon: 'sparkles' },
    { id: 'sandals', name: 'Kolhapuri Sandals', icon: 'sparkles' },
    { id: 'oxfords', name: 'Formal Oxfords', icon: 'sparkles' }
  ];
  const ACCESSORIES_LIST = [
    { id: 'cap', name: ' Baseball Cap (Front)' },
    { id: 'capBackwards', name: ' Snapback (Back)' },
    { id: 'beanie', name: ' Winter Beanie' },
    { id: 'helmet', name: ' Racing Full Helmet' },
    { id: 'sunglasses', name: ' Aviator Sunglasses' },
    { id: 'glasses', name: ' Clear Wire Glasses' },
    { id: 'cyberVisor', name: ' Cyberpunk Visor' },
    { id: 'backpack', name: ' Tech Backpack' },
    { id: 'smartwatch', name: '⌚ Glowing Smartwatch' },
    { id: 'headphones', name: ' DJ Headphones' }
  ];

  const OUTFIT_PRESETS = [
    {
      id: 'mumbai_street',
      name: 'Mumbai Streetwear',
      icon: 'bike',
      outfit: 'streetwear',
      shirt: 0xe74c3c,
      shirtAccent: 0xffffff,
      pants: 0x18181b,
      shoes: 0xffffff,
      hairStyle: 'quiff',
      accessories: { cap: true, smartwatch: true, backpack: true }
    },
    {
      id: 'kaali_peeli_driver',
      name: 'Kaali-Peeli Pilot',
      icon: 'car',
      outfit: 'kaali_peeli',
      shirt: 0x18181b,
      shirtAccent: 0xf5b81e,
      pants: 0x34495e,
      shoes: 0x18181b,
      hairStyle: 'side_part',
      facialHair: 'mustache',
      accessories: { sunglasses: true, smartwatch: true }
    },
    {
      id: 'traffic_warden',
      name: 'Mumbai Traffic Police',
      icon: 'shield',
      outfit: 'police',
      shirt: 0xd7b987,
      shirtAccent: 0x1e293b,
      pants: 0xd7b987,
      shoes: 0x18181b,
      hairStyle: 'buzz',
      facialHair: 'mustache',
      accessories: { cap: true }
    },
    {
      id: 'royal_kurta',
      name: 'Royal Nehru Kurta',
      icon: 'trophy',
      outfit: 'kurta',
      shirt: 0xffffff,
      shirtAccent: 0xd97706,
      pants: 0xf5f5f5,
      shoes: 0xb57838,
      hairStyle: 'turban',
      accessories: { glasses: true }
    },
    {
      id: 'varsity_casual',
      name: 'Varsity Student',
      icon: 'grad',
      outfit: 'varsity',
      shirt: 0x3498db,
      shirtAccent: 0xffffff,
      pants: 0x475569,
      shoes: 0xffffff,
      hairStyle: 'textured_fade',
      accessories: { headphones: true, backpack: true, smartwatch: true }
    },
    {
      id: 'night_rider',
      name: 'Cyberpunk Night Rider',
      icon: 'zap',
      outfit: 'kaali_peeli',
      shirt: 0x111827,
      shirtAccent: 0x00f0cc,
      pants: 0x111827,
      shoes: 0x00f0cc,
      hairStyle: 'anime_spikes',
      hair: 0x00bcd4,
      accessories: { cyberVisor: true, smartwatch: true }
    }
  ];

  let _current = {
    charType: 'stylized',
    gender: 'male',
    mcSkin: 'steve',
    mcSkinUrl: 'skins/steve.png',
    mcIsSlim: false,
    outfit: 'streetwear',
    skin: 0xd4a574,
    hair: 0x1a1a1a,
    hairStyle: 'quiff',
    hairHighlight: 0x3498db,
    facialHair: 'none',
    eyeColor: 0x4a90d9,
    shirt: 0xe74c3c,
    shirtAccent: 0xffffff,
    pants: 0x2c3e50,
    pantsStyle: 'jeans',
    shoes: 0x1a1a1a,
    shoeStyle: 'hightops',
    accessories: {
      cap: false,
      capBackwards: false,
      beanie: false,
      helmet: false,
      sunglasses: false,
      glasses: false,
      cyberVisor: false,
      backpack: true,
      smartwatch: true,
      headphones: false
    }
  };

  let _activeStudioTab = 'identity';
  let _activeMCTab = 'presets';
  let _studioPose = 'idle';
  let _studioLighting = 'studio';
  let _previewScene, _previewCamera, _previewRenderer, _previewChar, _previewRAF;
  let _keyLight, _fillLight, _rimLight;

  function _loadSaved() {
    try {
      const s = JSON.parse(localStorage.getItem('traffic_appearance'));
      if (s) {
        _current = Object.assign({}, _current, s);
      }
    } catch (e) {}
  }

  async function _syncAppearanceFromCloud() {
    if (!window.supabaseClient || !window.colUser?.id) {return;}
    try {
      const { data, error } = await window.supabaseClient
        .from('user_profiles')
        .select('appearance, appearance_updated_at')
        .eq('user_id', window.colUser.id)
        .maybeSingle();
      if (error || !data || !data.appearance) {return;}
      const localRaw = localStorage.getItem('traffic_appearance');
      if (localRaw) {
        try {
          const local = JSON.parse(localRaw);
          const cloudTime = data.appearance_updated_at ? new Date(data.appearance_updated_at).getTime() : 0;
          const localTime = local._updated || 0;
          if (cloudTime <= localTime) {return;}
        } catch (e) {}
      }
      localStorage.setItem('traffic_appearance', JSON.stringify(data.appearance));
      _loadSaved();
      _renderStudioUI();
      _updatePreviewModel();
    } catch (e) {
      console.warn('[customize] Cloud sync error:', e);
    }
  }

  async function _syncAppearanceToCloud() {
    if (!window.supabaseClient || !window.colUser?.id) {return;}
    try {
      await window.supabaseClient
        .from('user_profiles')
        .upsert({
          user_id: window.colUser.id,
          appearance: Object.assign({}, _current, { _updated: Date.now() }),
          appearance_updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' });
    } catch (e) {
      console.warn('[customize] Cloud save error:', e);
    }
  }

  function _swatchHTML(items, selected, group) {
    return items.map(function(it) {
      const isSel = it.hex === selected;
      const css = new THREE.Color(it.hex).getStyle();
      return '<button type="button" title="' + it.name + '" data-ui-action="pick-swatch" data-group="' + group + '" data-hex="' + it.hex + '" class="studio-swatch-btn ' + (isSel ? 'active' : '') + '" style="background:' + css + ';"></button>';
    }).join('');
  }

  function _renderStudioUI() {
    const mStylized = document.getElementById('mode-stylized');
    const mMC = document.getElementById('mode-minecraft');
    const stylTabs = document.getElementById('stylized-tabs-bar');
    const mcTabs = document.getElementById('mc-tabs-bar');
    const stylPanels = document.getElementById('stylized-panels-container');
    const mcPanels = document.getElementById('mc-panels-container');

    const isMC = _current.charType === 'minecraft';
    if (mStylized) {mStylized.className = 'studio-mode-btn ' + (!isMC ? 'active' : '');}
    if (mMC) {mMC.className = 'studio-mode-btn mc-mode ' + (isMC ? 'active' : '');}
    if (stylTabs) {stylTabs.style.display = isMC ? 'none' : 'flex';}
    if (mcTabs) {mcTabs.style.display = isMC ? 'flex' : 'none';}
    if (stylPanels) {stylPanels.style.display = isMC ? 'none' : 'flex';}
    if (mcPanels) {mcPanels.style.display = isMC ? 'flex' : 'none';}

    const gM = document.getElementById('gender-male');
    const gF = document.getElementById('gender-female');
    if (gM) {gM.className = 'studio-icon-btn ' + (_current.gender === 'male' ? 'active' : '');}
    if (gF) {gF.className = 'studio-icon-btn ' + (_current.gender === 'female' ? 'active' : '');}

    const smGrid = document.getElementById('sample-models-grid');
    if (smGrid) {
      smGrid.innerHTML = SAMPLE_MODELS.map(function(s) {
        const isCur = (_current.sampleModel || 'player_sample') === s.id;
        return '<button type="button" class="studio-card-btn ' + (isCur ? 'active' : '') + '" data-ui-action="pick-sample-model" data-id="' + s.id + '" style="' + (isCur ? 'border-color:#5ed4f5; box-shadow:0 0 12px rgba(94,212,245,0.35);' : '') + '">' +
          '<span class="studio-card-name">' + s.name + '</span>' +
          '<span class="studio-card-sub" style="color:' + (isCur ? '#5ed4f5' : 'inherit') + ';">' + (isCur ? 'Active Hero' : s.tag + ' • Select') + '</span>' +
        '</button>';
      }).join('');
    }

    const pGrid = document.getElementById('outfit-presets-grid');
    if (pGrid) {
      pGrid.innerHTML = OUTFIT_PRESETS.map(function(p) {
        const isCur = _current.outfit === p.outfit && _current.shirt === p.shirt;
        return '<button type="button" class="studio-card-btn ' + (isCur ? 'active' : '') + '" data-ui-action="pick-outfit-preset" data-id="' + p.id + '">' +
          '<span class="studio-card-name">' + p.name + '</span>' +
          '<span class="studio-card-sub">' + (isCur ? 'Equipped Outfit' : 'Apply') + '</span>' +
        '</button>';
      }).join('');
    }

    const ss = document.getElementById('skin-swatches');
    const hs = document.getElementById('hair-swatches');
    const es = document.getElementById('eye-swatches');
    const shs = document.getElementById('shirt-swatches');
    const shAcc = document.getElementById('shirt-accent-swatches');
    const ps = document.getElementById('pants-swatches');
    const shoes = document.getElementById('shoe-swatches');

    if (ss) {ss.innerHTML = _swatchHTML(SKINS, _current.skin, 'skin');}
    if (hs) {hs.innerHTML = _swatchHTML(HAIRS, _current.hair, 'hair');}
    if (es) {es.innerHTML = _swatchHTML(EYES, _current.eyeColor, 'eyeColor');}
    if (shs) {shs.innerHTML = _swatchHTML(SHIRTS, _current.shirt, 'shirt');}
    if (shAcc) {shAcc.innerHTML = _swatchHTML(SHIRTS, _current.shirtAccent, 'shirtAccent');}
    if (ps) {ps.innerHTML = _swatchHTML(SHIRTS, _current.pants, 'pants');}
    if (shoes) {shoes.innerHTML = _swatchHTML(SHIRTS, _current.shoes, 'shoes');}

    const hys = document.getElementById('hairstyle-options');
    if (hys) {
      hys.innerHTML = HAIRSTYLES.map(function(h) {
        return '<button type="button" class="studio-card-btn ' + (_current.hairStyle === h.id ? 'active' : '') + '" data-ui-action="pick-hairstyle" data-id="' + h.id + '">' +
          '<span class="studio-card-name">' + h.name + '</span>' +
          '<span class="studio-card-sub">' + h.desc + '</span>' +
        '</button>';
      }).join('');
    }

    const fhs = document.getElementById('facial-hair-options');
    if (fhs) {
      fhs.innerHTML = FACIAL_HAIR.map(function(f) {
        return '<button type="button" class="studio-card-btn ' + (_current.facialHair === f.id ? 'active' : '') + '" data-ui-action="pick-facial-hair" data-id="' + f.id + '">' +
          '<span class="studio-card-name">' + f.name + '</span>' +
        '</button>';
      }).join('');
    }

    const oms = document.getElementById('outfit-model-options');
    if (oms) {
      oms.innerHTML = OUTFIT_MODELS.map(function(o) {
        return '<button type="button" class="studio-card-btn ' + (_current.outfit === o.id ? 'active' : '') + '" data-ui-action="pick-outfit-model" data-id="' + o.id + '">' +
          '<span class="studio-card-name">' + o.name + '</span>' +
          '<span class="studio-card-sub">' + o.desc + '</span>' +
        '</button>';
      }).join('');
    }

    const pms = document.getElementById('pants-model-options');
    if (pms) {
      pms.innerHTML = PANTS_MODELS.map(function(p) {
        return '<button type="button" class="studio-card-btn ' + (_current.pantsStyle === p.id ? 'active' : '') + '" data-ui-action="pick-pants-model" data-id="' + p.id + '">' +
          '<span class="studio-card-name">' + p.name + '</span>' +
        '</button>';
      }).join('');
    }

    const sms = document.getElementById('shoe-model-options');
    if (sms) {
      sms.innerHTML = SHOE_MODELS.map(function(s) {
        return '<button type="button" class="studio-card-btn ' + (_current.shoeStyle === s.id ? 'active' : '') + '" data-ui-action="pick-shoe-model" data-id="' + s.id + '">' +
          '<span class="studio-card-name">' + s.name + '</span>' +
        '</button>';
      }).join('');
    }

    const aos = document.getElementById('accessory-options');
    if (aos) {
      aos.innerHTML = ACCESSORIES_LIST.map(function(a) {
        const on = !!_current.accessories[a.id];
        return '<button type="button" class="studio-card-btn ' + (on ? 'active' : '') + '" data-ui-action="toggle-accessory" data-id="' + a.id + '">' +
          '<span class="studio-card-name">' + a.name + '</span>' +
          '<span class="studio-card-sub">' + (on ? 'Equipped' : 'Unequipped') + '</span>' +
        '</button>';
      }).join('');
    }

    const mcGrid = document.getElementById('mc-presets-grid');
    if (mcGrid && window.MinecraftSkinManager) {
      const defSkins = window.MinecraftSkinManager.DEFAULT_SKINS;
      mcGrid.innerHTML = defSkins.map(function(s) {
        return '<button type="button" class="studio-card-btn ' + (_current.mcSkin === s.id && !_current.mcIsCustom ? 'active' : '') + '" data-ui-action="pick-mc-preset" data-id="' + s.id + '">' +
          '<span class="studio-card-name">' + s.name + '</span>' +
          '<span class="studio-card-sub">' + s.desc + '</span>' +
        '</button>';
      }).join('');
    }

    const libGrid = document.getElementById('mc-custom-library-grid');
    if (libGrid && window.MinecraftSkinManager) {
      const customs = window.MinecraftSkinManager.getCustomSkins();
      if (customs.length === 0) {
        libGrid.innerHTML = '<div style="color:rgba(255,255,255,0.5); font-size:0.85rem; padding:20px; text-align:center; grid-column:1/-1;">No custom skins uploaded yet. Use the Upload tab to add one!</div>';
      } else {
        libGrid.innerHTML = customs.map(function(c) {
          return '<div class="studio-card-btn ' + (_current.mcSkinUrl === c.dataUrl ? 'active' : '') + '" style="position:relative;">' +
            '<div data-ui-action="pick-mc-custom" data-id="' + c.id + '" style="cursor:pointer;">' +
              '<span class="studio-card-name">' + c.name + '</span>' +
            '</div>' +
            '<button type="button" data-ui-action="del-mc-custom" data-id="' + c.id + '" style="position:absolute; top:6px; right:6px; background:rgba(239,68,68,0.2); border:none; color:#ef4444; border-radius:6px; width:22px; height:22px; cursor:pointer;" title="Delete Skin">&times;</button>' +
          '</div>';
        }).join('');
      }
    }
  }

  function _initPreview() {
    const canvas = document.getElementById('customize-preview');
    if (!canvas || !window.THREE) {return;}

    if (!canvas.dataset.dragInit) {
      canvas.dataset.dragInit = "true";
      let isDragging = false;
      let prevX = 0;

      canvas.addEventListener('mousedown', function(e) {
        isDragging = true;
        window._autoRotatePreview = false;
        prevX = e.clientX;
      });
      window.addEventListener('mousemove', function(e) {
        if (isDragging && _previewChar) {
          const dx = e.clientX - prevX;
          _previewChar.rotation.y += dx * 0.012;
          prevX = e.clientX;
        }
      });
      window.addEventListener('mouseup', function() { isDragging = false; });

      canvas.addEventListener('touchstart', function(e) {
        isDragging = true;
        window._autoRotatePreview = false;
        prevX = e.touches[0].clientX;
      }, { passive: true });
      window.addEventListener('touchmove', function(e) {
        if (isDragging && _previewChar && e.touches[0]) {
          const dx = e.touches[0].clientX - prevX;
          _previewChar.rotation.y += dx * 0.012;
          prevX = e.touches[0].clientX;
        }
      }, { passive: true });
      window.addEventListener('touchend', function() { isDragging = false; });
    }

    if (_previewRenderer) {
      cancelAnimationFrame(_previewRAF);
      _previewRenderer.dispose();
    }

    _previewScene = new THREE.Scene();
    _previewScene.background = new THREE.Color(0x070a14);

    _previewCamera = new THREE.PerspectiveCamera(32, canvas.width / canvas.height, 0.1, 50);
    _previewCamera.position.set(0, 0.92, 3.4);
    _previewCamera.lookAt(0, 0.88, 0);

    _previewRenderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    _previewRenderer.setSize(canvas.width, canvas.height);
    _previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    _previewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    _previewRenderer.toneMappingExposure = 1.1;

    const amb = new THREE.AmbientLight(0x8899bb, 0.45);
    _previewScene.add(amb);

    _keyLight = new THREE.DirectionalLight(0xffeedd, 1.2);
    _keyLight.position.set(3, 4, 4);
    _previewScene.add(_keyLight);

    _fillLight = new THREE.DirectionalLight(0x88bbff, 0.5);
    _fillLight.position.set(-3, 2, 3);
    _previewScene.add(_fillLight);

    _rimLight = new THREE.DirectionalLight(0x5ed4f5, 0.8);
    _rimLight.position.set(0, 3, -4);
    _previewScene.add(_rimLight);

    const floorGeo = new THREE.CircleGeometry(2.2, 32);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x0e172a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.01;
    _previewScene.add(floor);

    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.73, 48),
      new THREE.MeshBasicMaterial({ color: 0x5ed4f5, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.001;
    _previewScene.add(floorRing);

    _updatePreviewModel();
  }

  function _updatePreviewModel() {
    if (!_previewScene) {return;}
    if (_previewChar) {_previewScene.remove(_previewChar);}
    _previewChar = _buildHuman(true, _current);
    _previewChar.position.set(0, 0, 0);
    if (_previewChar.userData) {_previewChar.userData.pose = _studioPose;}
    _previewScene.add(_previewChar);
  }

  function _animatePreview() {
    if (!_previewRenderer) {return;}
    _previewRAF = requestAnimationFrame(_animatePreview);
    if (_previewChar) {
      if (window._autoRotatePreview !== false) {
        _previewChar.rotation.y += 0.005;
      }
      if (_previewChar.userData && typeof _previewChar.userData.update === 'function') {
        _previewChar.userData.pose = _studioPose;
        _previewChar.userData.update(0.016, _studioPose === 'walk' ? 0.8 : 0);
      }
    }
    _previewRenderer.render(_previewScene, _previewCamera);
  }

  window._toggleAutoRotatePreview = function() {
    window._autoRotatePreview = !window._autoRotatePreview;
    const btn = document.getElementById('studio-autorotate-btn');
    if (btn) {btn.classList.toggle('active', !!window._autoRotatePreview);}
  };

  window._resetPreviewRotation = function() {
    if (_previewChar) {_previewChar.rotation.y = 0;}
    window._autoRotatePreview = false;
    const btn = document.getElementById('studio-autorotate-btn');
    if (btn) {btn.classList.remove('active');}
  };

  window._setCharMode = function(mode) {
    _current.charType = mode;
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._pickSampleModel = function(id) {
    _current.sampleModel = id;
    _current.charType = 'sample';
    _renderStudioUI();
    _updatePreviewModel();
    const s = SAMPLE_MODELS.find(function(x) { return x.id === id; });
    if (s && typeof toast === 'function') {toast(' Selected: ' + s.name, '#5ed4f5', 2000);}
  };

  window._switchStudioTab = function(tab) {
    _activeStudioTab = tab;
    document.querySelectorAll('#stylized-tabs-bar .studio-tab').forEach(function(b) {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    document.querySelectorAll('#stylized-panels-container .studio-panel').forEach(function(p) {
      p.style.display = p.id === 'panel-' + tab ? 'block' : 'none';
    });
  };

  window._switchMCTab = function(mctab) {
    _activeMCTab = mctab;
    document.querySelectorAll('#mc-tabs-bar .studio-tab').forEach(function(b) {
      b.classList.toggle('active', b.dataset.mctab === mctab);
    });
    document.querySelectorAll('#mc-panels-container .studio-panel').forEach(function(p) {
      p.style.display = p.id === 'mcpanel-' + mctab ? 'block' : 'none';
    });
  };

  window._pickOutfitPreset = function(presetId) {
    const p = OUTFIT_PRESETS.find(function(x) { return x.id === presetId; });
    if (p) {
      _current.outfit = p.outfit;
      _current.shirt = p.shirt;
      _current.shirtAccent = p.shirtAccent;
      _current.pants = p.pants;
      _current.shoes = p.shoes;
      if (p.hairStyle) {_current.hairStyle = p.hairStyle;}
      if (p.hair) {_current.hair = p.hair;}
      if (p.facialHair) {_current.facialHair = p.facialHair;}
      if (p.accessories) {_current.accessories = Object.assign({}, p.accessories);}
      _renderStudioUI();
      _updatePreviewModel();
    }
  };

  window._setGender = function(gender) {
    _current.gender = gender;
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._pickSwatch = function(group, hex) {
    _current[group] = hex;
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._pickHairstyle = function(id) {
    _current.hairStyle = id;
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._pickFacialHair = function(id) {
    _current.facialHair = id;
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._pickOutfitModel = function(id) {
    _current.outfit = id;
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._pickPantsModel = function(id) {
    _current.pantsStyle = id;
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._pickShoeModel = function(id) {
    _current.shoeStyle = id;
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._toggleAccessory = function(id) {
    _current.accessories[id] = !_current.accessories[id];
    if (id === 'cap' && _current.accessories.cap) { _current.accessories.capBackwards = false; _current.accessories.beanie = false; _current.accessories.helmet = false; }
    if (id === 'capBackwards' && _current.accessories.capBackwards) { _current.accessories.cap = false; _current.accessories.beanie = false; _current.accessories.helmet = false; }
    if (id === 'beanie' && _current.accessories.beanie) { _current.accessories.cap = false; _current.accessories.capBackwards = false; _current.accessories.helmet = false; }
    if (id === 'helmet' && _current.accessories.helmet) { _current.accessories.cap = false; _current.accessories.capBackwards = false; _current.accessories.beanie = false; }
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._pickMCPreset = function(id) {
    _current.mcSkin = id;
    _current.mcSkinUrl = 'skins/' + id + '.png';
    _current.mcIsCustom = false;
    const s = window.MinecraftSkinManager?.DEFAULT_SKINS?.find(function(x) { return x.id === id; });
    if (s && s.isSlim !== undefined) {_current.mcIsSlim = s.isSlim;}
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._setMCArm = function(isSlim) {
    _current.mcIsSlim = isSlim;
    const cArm = document.getElementById('mc-arm-classic');
    const sArm = document.getElementById('mc-arm-slim');
    if (cArm) {cArm.classList.toggle('active', !isSlim);}
    if (sArm) {sArm.classList.toggle('active', isSlim);}
    _updatePreviewModel();
  };

  window._handleSkinFileUpload = async function(event) {
    const file = event.target?.files?.[0];
    if (!file || !window.MinecraftSkinManager) {return;}
    try {
      const res = await window.MinecraftSkinManager.processSkinFile(file);
      const saved = window.MinecraftSkinManager.saveCustomSkin(res.name, res.dataUrl);
      _current.mcSkinUrl = saved.dataUrl;
      _current.mcSkin = saved.id;
      _current.mcIsCustom = true;
      _renderStudioUI();
      _updatePreviewModel();
      window._switchMCTab('library');
      toast(' Custom Minecraft Skin loaded!', '#2ecc71');
    } catch (e) {
      alert(e.message || 'Failed to upload skin');
    }
  };

  window._pickMCCustomSkin = function(id) {
    const customs = window.MinecraftSkinManager?.getCustomSkins() || [];
    const skin = customs.find(function(s) { return s.id === id; });
    if (skin) {
      _current.mcSkinUrl = skin.dataUrl;
      _current.mcSkin = skin.id;
      _current.mcIsCustom = true;
      _renderStudioUI();
      _updatePreviewModel();
    }
  };

  window._deleteCustomSkin = function(id) {
    if (window.MinecraftSkinManager) {
      window.MinecraftSkinManager.deleteCustomSkin(id);
      _renderStudioUI();
    }
  };

  window._setStudioCamera = function(view) {
    document.querySelectorAll('.studio-controls-row .studio-icon-btn').forEach(function(b) {
      if (b.id && b.id.startsWith('cam-')) {b.classList.toggle('active', b.id === 'cam-' + view);}
    });
    if (!_previewCamera) {return;}
    if (view === 'face') {
      _previewCamera.position.set(0, 1.56, 1.6);
      _previewCamera.lookAt(0, 1.50, 0);
    } else if (view === 'outfit') {
      _previewCamera.position.set(0, 1.15, 2.2);
      _previewCamera.lookAt(0, 1.05, 0);
    } else if (view === 'shoes') {
      _previewCamera.position.set(0, 0.40, 1.8);
      _previewCamera.lookAt(0, 0.20, 0);
    } else {
      _previewCamera.position.set(0, 0.92, 3.4);
      _previewCamera.lookAt(0, 0.88, 0);
    }
  };

  window._setStudioPose = function(pose) {
    _studioPose = pose;
    document.querySelectorAll('.studio-controls-row .studio-icon-btn').forEach(function(b) {
      if (b.id && b.id.startsWith('pose-')) {b.classList.toggle('active', b.id === 'pose-' + (pose === 'thumbs_up' ? 'thumbs' : pose));}
    });
    if (_previewChar && _previewChar.userData) {
      _previewChar.userData.pose = pose;
    }
  };

  window._setStudioLighting = function(light) {
    _studioLighting = light;
    document.querySelectorAll('.studio-controls-row .studio-icon-btn').forEach(function(b) {
      if (b.id && b.id.startsWith('light-')) {b.classList.toggle('active', b.id === 'light-' + light);}
    });
    if (!_keyLight || !_fillLight || !_rimLight) {return;}
    if (light === 'neon') {
      _keyLight.color.setHex(0x00f0cc); _keyLight.intensity = 1.4;
      _fillLight.color.setHex(0xff007f); _fillLight.intensity = 1.0;
      _rimLight.color.setHex(0x38bdf8); _rimLight.intensity = 1.2;
    } else if (light === 'sunset') {
      _keyLight.color.setHex(0xffaa44); _keyLight.intensity = 1.5;
      _fillLight.color.setHex(0x883399); _fillLight.intensity = 0.6;
      _rimLight.color.setHex(0xffdd66); _rimLight.intensity = 0.9;
    } else {
      _keyLight.color.setHex(0xffeedd); _keyLight.intensity = 1.2;
      _fillLight.color.setHex(0x88bbff); _fillLight.intensity = 0.5;
      _rimLight.color.setHex(0x5ed4f5); _rimLight.intensity = 0.8;
    }
  };

  window._randomizeCustomize = function() {
    if (_current.charType === 'minecraft') {
      const defs = window.MinecraftSkinManager?.DEFAULT_SKINS || [];
      const pick = defs[Math.floor(Math.random() * defs.length)];
      if (pick) {window._pickMCPreset(pick.id);}
    } else {
      _current.skin = SKINS[Math.floor(Math.random() * SKINS.length)].hex;
      _current.hair = HAIRS[Math.floor(Math.random() * HAIRS.length)].hex;
      _current.hairStyle = HAIRSTYLES[Math.floor(Math.random() * HAIRSTYLES.length)].id;
      _current.eyeColor = EYES[Math.floor(Math.random() * EYES.length)].hex;
      _current.shirt = SHIRTS[Math.floor(Math.random() * SHIRTS.length)].hex;
      _current.shirtAccent = SHIRTS[Math.floor(Math.random() * SHIRTS.length)].hex;
      _current.pants = SHIRTS[Math.floor(Math.random() * SHIRTS.length)].hex;
      _current.shoes = SHIRTS[Math.floor(Math.random() * SHIRTS.length)].hex;
      _current.outfit = OUTFIT_MODELS[Math.floor(Math.random() * OUTFIT_MODELS.length)].id;
      _renderStudioUI();
      _updatePreviewModel();
    }
  };

  window._resetCustomizeDefault = function() {
    _current = {
      charType: 'stylized',
      gender: 'male',
      mcSkin: 'steve',
      mcSkinUrl: 'skins/steve.png',
      mcIsSlim: false,
      outfit: 'streetwear',
      skin: 0xd4a574,
      hair: 0x1a1a1a,
      hairStyle: 'quiff',
      hairHighlight: 0x3498db,
      facialHair: 'none',
      eyeColor: 0x4a90d9,
      shirt: 0xe74c3c,
      shirtAccent: 0xffffff,
      pants: 0x2c3e50,
      pantsStyle: 'jeans',
      shoes: 0x1a1a1a,
      shoeStyle: 'hightops',
      accessories: { cap: false, capBackwards: false, beanie: false, helmet: false, sunglasses: false, glasses: false, cyberVisor: false, backpack: true, smartwatch: true, headphones: false }
    };
    _renderStudioUI();
    _updatePreviewModel();
  };

  window._saveCustomize = function() {
    _current._updated = Date.now();
    // _current is a character-appearance config (skin, hair, outfit, accessories). No credential.
    // codeql[js/clear-text-storage-of-sensitive-data]
    localStorage.setItem('traffic_appearance', JSON.stringify(_current));
    _syncAppearanceToCloud();

    const modal = document.getElementById('customize-modal');
    if (modal) {modal.style.display = 'none';}
    if (_previewRenderer) { cancelAnimationFrame(_previewRAF); _previewRenderer.dispose(); _previewRenderer = null; }

    if (window.game && window.game.player && window.game.playerCharacter) {
      const pos = window.game.playerCharacter.position.clone();
      const rot = window.game.playerCharacter.rotation.y;
      window.game.scene.remove(window.game.playerCharacter);
      window.game.playerCharacter = _buildHuman(true);
      window.game.playerCharacter.position.copy(pos);
      window.game.playerCharacter.rotation.y = rot;
      window.game.scene.add(window.game.playerCharacter);
      window.game.player = window.game.playerCharacter;
      toast(' Character & Outfit updated live!', '#34d399');
    } else {
      toast(' Appearance saved!', '#34d399');
    }
  };

  window.openCustomize = function() {
    _loadSaved();
    _syncAppearanceFromCloud();
    const modal = document.getElementById('customize-modal');
    if (modal) {
      modal.style.display = 'flex';
      _renderStudioUI();
      _initPreview();
      _animatePreview();
    }
  };
})();


  // ─── TOKEN SHOP SYSTEM ───
  const TOKEN_SHOP = {
    categories: {
      skins: {
        name: 'Vehicle Skins',
        icon: 'sparkles',
        items: [
          { id: 'skin_mumbai_taxi', name: 'Mumbai Taxi', desc: 'Classic black & yellow kaali-peeli', price: 500, preview: 'car', rarity: 'common' },
          { id: 'skin_police', name: 'Police Livery', desc: 'White with blue/red stripes', price: 800, preview: 'shield', rarity: 'rare' },
          { id: 'skin_ambulance', name: 'Ambulance', desc: 'White with red cross & sirens', price: 800, preview: 'ambulance', rarity: 'rare' },
          { id: 'skin_best_bus', name: 'BEST Bus Red', desc: 'Iconic Mumbai red double-decker', price: 1200, preview: 'bus', rarity: 'epic' },
          { id: 'skin_gold', name: 'Gold Chrome', desc: 'Shiny 24k gold finish', price: 2500, preview: 'sparkles', rarity: 'legendary', stars: 10 },
          { id: 'skin_carbon', name: 'Carbon Fiber', desc: 'Matte carbon fiber weave', price: 2000, preview: 'sparkles', rarity: 'epic' },
          { id: 'skin_neon', name: 'Neon Glow', desc: 'Cyberpunk neon underglow', price: 3000, preview: 'sparkles', rarity: 'legendary', stars: 15 },
          { id: 'skin_camouflage', name: 'Urban Camo', desc: 'Grey-green urban camouflage', price: 1500, preview: 'leaf', rarity: 'rare' },
        ]
      },
      horns: {
        name: 'Horn Sounds',
        icon: 'volume',
        items: [
          { id: 'horn_classic', name: 'Classic Beep', desc: 'Standard vehicle horn', price: 100, preview: 'volume', rarity: 'common' },
          { id: 'horn_mumbai', name: 'Mumbai Traffic', desc: 'Cacophony of horns & bells', price: 300, preview: 'alert', rarity: 'common' },
          { id: 'horn_bollywood', name: 'Bollywood Hit', desc: 'Famous movie theme snippet', price: 500, preview: 'music', rarity: 'rare' },
          { id: 'horn_siren', name: 'Police Siren', desc: 'Wailing police siren', price: 800, preview: 'shield', rarity: 'rare' },
          { id: 'horn_ambulance', name: 'Ambulance Siren', desc: 'Medical emergency siren', price: 800, preview: 'ambulance', rarity: 'rare' },
          { id: 'horn_train', name: 'Local Train', desc: 'Mumbai local train horn', price: 1000, preview: 'truck', rarity: 'epic' },
          { id: 'horn_custom', name: 'Custom Upload', desc: 'Upload your own 3s audio', price: 2000, preview: 'radio', rarity: 'legendary' },
        ]
      },
      accessories: {
        name: 'Dashboard Accessories',
        icon: 'sparkles',
        items: [
          { id: 'acc_ganesh', name: 'Dashboard Ganesha', desc: 'Blessed idol for safe journeys', price: 200, preview: 'leaf', rarity: 'common' },
          { id: 'acc_hamsa', name: 'Hamsa Hand', desc: 'Protection from evil eye', price: 200, preview: 'sparkles', rarity: 'common' },
          { id: 'acc_dreamcatcher', name: 'Dreamcatcher', desc: 'Catches bad driving vibes', price: 400, preview: 'sparkles', rarity: 'rare' },
          { id: 'acc_pendant', name: 'Om Pendant', desc: 'Sacred symbol hanging', price: 300, preview: 'sparkles', rarity: 'rare' },
          { id: 'acc_plush', name: 'Plush Toy', desc: 'Cute companion for the ride', price: 500, preview: 'sparkles', rarity: 'rare' },
          { id: 'acc_airfresh', name: 'Premium Air Fresh', desc: 'Sandalwood & jasmine scent', price: 600, preview: 'sparkles', rarity: 'epic' },
          { id: 'acc_hologram', name: 'Hologram AI', desc: 'Floating nav assistant', price: 2000, preview: 'bot', rarity: 'legendary' },
        ]
      },
      titles: {
        name: 'Title Prefixes',
        icon: 'wallet',
        items: [
          { id: 'title_learner', name: 'Learner', desc: 'Just starting out', price: 50, preview: 'sparkles', rarity: 'common' },
          { id: 'title_citizen', name: 'Smart Citizen', desc: 'Follows all rules', price: 300, preview: 'city', rarity: 'common' },
          { id: 'title_safe', name: 'Safe Driver', desc: 'Zero violations streak', price: 500, preview: 'shield', rarity: 'rare' },
          { id: 'title_speed', name: 'Speed Demon', desc: 'Loves the fast lane', price: 800, preview: 'car', rarity: 'rare' },
          { id: 'title_night', name: 'Night Owl', desc: 'Owns the night roads', price: 1000, preview: 'moon', rarity: 'epic' },
          { id: 'title_chaos', name: 'Chaos Walker', desc: 'Survived max difficulty', price: 1500, preview: 'alert', rarity: 'epic' },
          { id: 'title_legend', name: 'Mumbai Legend', desc: 'Completed all campaigns', price: 5000, preview: 'trophy', rarity: 'legendary', stars: 30 },
        ]
      }
    },

    getOwnedItems() {
      return S.shopOwned || {};
    },

    getEquippedItems() {
      return S.shopEquipped || { skin: null, horn: null, accessory: null, title: null };
    },

    isOwned(itemId) {
      return this.getOwnedItems()[itemId] === true;
    },

    isEquipped(itemId) {
      const equipped = this.getEquippedItems();
      return Object.values(equipped).includes(itemId);
    },

    canAfford(price) {
      return (S.missionTokens || 0) >= price;
    },

    // Total stars across completed levels (quiz completions count 1 w/o Driving stars)
    starTotal() {
      let total = 0;
      const comp = S.comp || {};
      for (const k of Object.keys(comp)) {
        const c = comp[k] || {};
        total += c.stars || (c.completed || c.finalQuiz || c.score > 0 ? 1 : 0);
      }
      return total;
    },

    starsMet(item) {
      return !item.stars || this.starTotal() >= item.stars;
    },

    purchase(itemId) {
      const item = this.findItem(itemId);
      if (!item) {return { success: false, reason: 'Item not found' };}

      if (this.isOwned(itemId)) {return { success: false, reason: 'Already owned' };}

      if (!this.starsMet(item)) {return { success: false, reason: `Needs ${item.stars} total (you have ${this.starTotal()}) — earn stars by finishing levels` };}

      if (!this.canAfford(item.price)) {return { success: false, reason: 'Insufficient tokens' };}

      // Deduct Mission Tokens (kept strictly separate from INR Career Wallet)
      S.missionTokens = Math.max(0, (Number.isFinite(S.missionTokens) ? S.missionTokens : 0) - item.price);
      S.tokensUpdatedAt = new Date().toISOString();

      // Mark as owned
      if (!S.shopOwned) {S.shopOwned = {};}
      S.shopOwned[itemId] = true;

      // Auto-equip if first in category
      const equipped = this.getEquippedItems();
      if (!equipped[item.category]) {
        equipped[item.category] = itemId;
        S.shopEquipped = equipped;
      }

      if (window.WalletHistory && typeof window.WalletHistory.spendTokens === 'function') {
        window.WalletHistory.spendTokens('shop_purchase', item.price, { itemId: itemId, itemName: item.name });
      }
      save({ immediate: true });

      // Update UI
      this.refreshUI();

      toast(`Purchased ${item.name} for ${item.price} tokens!`, '#34d399');
      return { success: true, item };
    },

    equip(itemId) {
      const item = this.findItem(itemId);
      if (!item || !this.isOwned(itemId)) {return { success: false, reason: 'Not owned' };}

      const equipped = this.getEquippedItems();
      equipped[item.category] = itemId;
      S.shopEquipped = equipped;
      save();

      toast(` Equipped ${item.name}`, '#b89bff');
      this.refreshUI();
      return { success: true };
    },

    unequip(category) {
      const equipped = this.getEquippedItems();
      delete equipped[category];
      S.shopEquipped = equipped;
      save();
      this.refreshUI();
    },

    findItem(itemId) {
      for (const [catKey, cat] of Object.entries(this.categories)) {
        const item = cat.items.find(i => i.id === itemId);
        if (item) {return { ...item, category: catKey };}
      }
      return null;
    },

    getCategoryItems(categoryKey) {
      return this.categories[categoryKey]?.items || [];
    },

    renderShop() {
      const owned = this.getOwnedItems();
      const equipped = this.getEquippedItems();
      const tokens = S.missionTokens || 0;

      let html = `
        <div style="padding: 8px; background: var(--card); border: 1px solid var(--border); border-radius: 12px; margin-bottom: 16px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
            <div style="font-size: 0.7rem; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em;"> MISSION TOKENS</div>
            <div style="font-size: 1.5rem; font-weight: 800; color: #b89bff; font-family: 'Bebas Neue', sans-serif; letter-spacing: 0.04em;" id="shop-token-display">${tokens.toLocaleString()}</div>
          </div>
        </div>
      `;

      for (const [catKey, cat] of Object.entries(this.categories)) {
        html += `
          <div style="margin-bottom: 24px;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
              <span style="display:inline-flex;align-items:center;">${window.TrafficIcons ? window.TrafficIcons.resolve(cat.icon, 20) : ""}</span>
              <span style="font-size: 0.7rem; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em;">${cat.name}</span>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px;">
        `;

        for (const item of cat.items) {
          const isOwned = owned[item.id];
          const isEquipped = equipped[catKey] === item.id;
          const canAfford = this.canAfford(item.price);
          const starsOk = this.starsMet(item);
          const buyable = canAfford && starsOk;

          const rarityColors = {
            common: 'var(--muted)',
            rare: 'var(--signal)',
            epic: 'var(--plasma)',
            legendary: '#ffd54a'
          };

          html += `
            <div style="background: var(--card); border: 1px solid ${isEquipped ? 'var(--signal)' : (isOwned ? 'var(--border)' : (buyable ? 'rgba(94,212,245,0.3)' : 'rgba(239,68,68,0.3)'))}; border-radius: 12px; padding: 16px; position: relative; transition: all 0.2s;">
              <div style="display:flex;justify-content:center;margin-bottom:8px;color:var(--signal);">${window.TrafficIcons ? window.TrafficIcons.resolve(item.preview, 32) : ""}</div>
              <div style="font-size: 0.8rem; font-weight: 700; color: var(--text); text-align: center; margin-bottom: 4px;">${item.name}</div>
              <div style="font-size: 0.65rem; color: var(--muted); text-align: center; margin-bottom: 8px; min-height: 2.5rem;">${item.desc}${item.stars ? `<br><span style="color:#ffd54a;font-weight:700;">Requires ${item.stars} Stars total</span>` : ''}</div>
              <div style="display: flex; align-items: center; justify-content: space-between; padding-top: 8px; border-top: 1px solid var(--border);">
                <span style="font-size: 0.7rem; font-weight: 700; color: ${rarityColors[item.rarity]}; text-transform: uppercase;">${item.rarity}</span>
                <span style="font-size: 0.85rem; font-weight: 800; color: #b89bff; font-family: 'Bebas Neue', sans-serif;">${item.price}</span>
              </div>
              <div style="margin-top: 12px; display: flex; gap: 8px;">
          `;

          if (!isOwned) {
            html += `
                <button type="button" class="btn ${buyable ? '' : 'btn-s'}" style="flex: 1; padding: 8px; font-size: 0.7rem; ${!buyable ? 'opacity: 0.5; cursor: not-allowed;' : ''}" 
                        data-ui-action="shop-buy" data-item-id="${item.id}" 
                        ${!buyable ? 'disabled' : ''}>
                  ${!starsOk ? 'Requires ' + item.stars + ' Stars' : (canAfford ? 'BUY' : 'TOKENS')}
                </button>
            `;
          } else if (!isEquipped) {
            html += `
                <button type="button" class="btn" style="flex: 1; padding: 8px; font-size: 0.7rem;" 
                        data-ui-action="shop-equip" data-item-id="${item.id}">
                  EQUIP
                </button>
            `;
          } else {
            html += `
                <button type="button" class="btn btn-s" style="flex: 1; padding: 8px; font-size: 0.7rem; background: var(--green); color: #000;" 
                        data-ui-action="shop-unequip" data-cat-key="${catKey}">
                  EQUIPPED
                </button>
            `;
          }

          html += `
              </div>
            </div>
          `;
        }

        html += `
            </div>
          </div>
        `;
      }

      return html;
    },

    refreshUI() {
      const container = document.getElementById('token-shop-container');
      if (container) {
        container.innerHTML = this.renderShop();
      }
      // Update token display in HUD
      const tokenEl = document.getElementById('mission-tokens');
      if (tokenEl) {tokenEl.textContent = (S.missionTokens || 0).toLocaleString();}
      const shopTokenEl = document.getElementById('shop-token-display');
      if (shopTokenEl) {shopTokenEl.textContent = (S.missionTokens || 0).toLocaleString();}
    },

    openShop() {
      const modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.9);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto;';
      modal.innerHTML = `
        <div style="background:var(--card);border:1px solid var(--border);border-radius:20px;padding:24px;max-width:900px;width:100%;max-height:90vh;overflow-y:auto;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid var(--border);">
            <div style="display:flex;align-items:center;gap:12px;">
              <span style="display:inline-flex;color:var(--signal);">${window.TrafficIcons ? window.TrafficIcons.svg("building", 30) : ""}</span>
              <div>
                <div style="font-size:1.5rem;font-weight:800;color:var(--text);font-family:'Bebas Neue',sans-serif;letter-spacing:0.02em;">TOKEN SHOP</div>
                <div style="font-size:0.75rem;color:var(--muted);">Spend Mission Tokens on cosmetics</div>
              </div>
            </div>
            <button type="button" data-ui-action="close-modal" style="background:none;border:none;color:var(--muted);font-size:1.5rem;cursor:pointer;padding:8px;">&times;</button>
          </div>
          <div id="token-shop-container">${this.renderShop()}</div>
        </div>
      `;
      modal.className = 'modal';
      document.body.appendChild(modal);
    }
  };

  window.TOKEN_SHOP = TOKEN_SHOP;

  // ─── SYLLABUS MODAL METHODS ───
  let _currentSyllabusLevel = null;
  let _syllabusProgress = { theory: false, rules: false, penalties: false, scenarios: false };

  ui.showSyllabus = function(levelId) {
    _currentSyllabusLevel = levelId;
    const level = window.COURSE?.getLevel?.(levelId);
    if (!level || !level.syllabus) {
      toast('Syllabus not available for this level yet', '#f2b84b');
      return;
    }

    const syllabus = level.syllabus;
    const modal = document.getElementById('syllabus-modal');
    if (!modal) {return;}

    // Update header
    document.getElementById('syl-title').textContent = level.name;
    document.getElementById('syl-subtitle').textContent = `Level ${level.id} — ${level.module?.name || 'Unknown Module'}`;
    document.getElementById('syl-icon').innerHTML = window.TrafficIcons ? window.TrafficIcons.forLevel(level) : '';
    document.getElementById('syl-icon').style.background = level.color ? `var(${level.color})` : 'var(--signal)';

    // Update theory tab
    document.getElementById('syl-overview').textContent = syllabus.theory?.overview || '';
    const learningPoints = syllabus.theory?.rules || [];
    document.getElementById('syl-learning-points').innerHTML = learningPoints.map(r => `<li>${r}</li>`).join('');

    // Update rules tab
    document.getElementById('syl-rules-list').innerHTML = learningPoints.map(r => `<li>${r}</li>`).join('');

    // Update penalties tab
    const penalties = syllabus.theory?.penalties || [];
    document.getElementById('syl-penalties-body').innerHTML = penalties.map(p => `
      <tr style="border-bottom: 1px solid var(--border);">
        <td style="padding: 12px 8px; color: var(--text);">${p.violation}</td>
        <td style="padding: 12px 8px; color: var(--red); font-weight: 700;">${p.fine}</td>
        <td style="padding: 12px 8px; color: var(--muted); font-size: 0.8rem;">${p.act}</td>
        <td style="padding: 12px 8px; color: var(--yellow); font-weight: 700;">${p.points}</td>
      </tr>
    `).join('');

    // Update scenarios tab
    const scenarios = syllabus.theory?.scenarios || [];
    document.getElementById('syl-scenarios-carousel').innerHTML = scenarios.map((s, i) => `
      <div style="background: var(--bg); border: 1px solid var(--border); border-radius: 12px; padding: 16px; position: relative; overflow: hidden;">
        <div style="position: absolute; top: 0; left: 0; width: 4px; height: 100%; background: linear-gradient(180deg, var(--signal), var(--accent));"></div>
        <div style="display: flex; align-items: flex-start; gap: 12px;">
          <div style="flex-shrink: 0; width: 32px; height: 32px; border-radius: 50%; background: linear-gradient(135deg, var(--signal), var(--accent)); color: #000; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 0.85rem;">${i + 1}</div>
          <div style="flex: 1; font-size: 0.9rem; line-height: 1.6; color: var(--text);">${s}</div>
        </div>
      </div>
    `).join('');

    // Reset progress
    _syllabusProgress = { theory: false, rules: false, penalties: false, scenarios: false };
    updateSyllabusProgress();

    // Show modal
    modal.style.display = 'flex';
    requestAnimationFrame(() => modal.classList.add('show'));
  };

  function updateSyllabusProgress() {
    const completed = Object.values(_syllabusProgress).filter(v => v).length;
    const total = 4;
    const pct = Math.round((completed / total) * 100);
    document.getElementById('syl-progress-pct').textContent = pct + '%';
    document.getElementById('syl-progress-fill').style.width = pct + '%';
  }

  function switchSyllabusTab(tab) {
    _syllabusProgress[tab] = true;
    updateSyllabusProgress();
    
    document.querySelectorAll('.syl-tab').forEach(btn => {
      const isActive = btn.dataset.tab === tab;
      btn.classList.toggle('active', isActive);
      btn.style.background = isActive ? 'var(--card)' : 'transparent';
      btn.style.color = isActive ? 'var(--text)' : 'var(--muted)';
    });
    document.querySelectorAll('.syl-tab-content').forEach(content => {
      content.style.display = content.id === 'syl-tab-' + tab ? 'block' : 'none';
    });
  }

  window.switchSyllabusTab = switchSyllabusTab;

  function closeSyllabusModal() {
    const modal = document.getElementById('syllabus-modal');
    if (modal) {
      modal.style.display = 'none';
    }
    _currentSyllabusLevel = null;
  }

  window.closeSyllabusModal = closeSyllabusModal;

  function startSyllabusDemo() {
    if (!_currentSyllabusLevel) {return;}
    const level = window.COURSE?.getLevel?.(_currentSyllabusLevel);
    const demo2dKey = level?.syllabus?.demo2d;
    if (!demo2dKey) {return;}

    closeSyllabusModal();
    
    // Show 2D scenario screen
    if (typeof ui !== 'undefined' && ui.show2D) {
      ui.show2D(demo2dKey);
    } else if (window.Scenario2D) {
      window.Scenario2D.play(_currentSyllabusLevel, () => {
        // Demo complete, return to levels
        ui.showLevels();
      });
    }
  }

  window.startSyllabusDemo = startSyllabusDemo;

  function launchSyllabusTest() {
    if (!_currentSyllabusLevel) {return;}
    const level = window.COURSE?.getLevel?.(_currentSyllabusLevel);
    if (!level) {return;}

    closeSyllabusModal();

    // Show loading overlay
    const overlay = document.getElementById('test-loading-overlay');
    if (overlay) {
      overlay.style.display = 'flex';
      document.getElementById('test-loading-level-name').textContent = level.name;
      document.getElementById('test-loading-mode').textContent = 'EXAM MODE';
      
      // Animate progress
      let progress = 0;
      const interval = setInterval(() => {
        progress += Math.random() * 15 + 5;
        if (progress >= 100) {
          progress = 100;
          clearInterval(interval);
          document.getElementById('test-loading-bar').style.width = '100%';
          document.getElementById('test-loading-pct').textContent = '100%';
          document.getElementById('test-loading-status').textContent = 'Launching...';
          
          setTimeout(() => {
            overlay.style.display = 'none';
            // Navigate to Driving.html with syllabus param
            window.location.href = `Driving.html?lv=${_currentSyllabusLevel}&mode=exam&syllabus=true`;
          }, 500);
        } else {
          document.getElementById('test-loading-bar').style.width = progress + '%';
          document.getElementById('test-loading-pct').textContent = Math.round(progress) + '%';
        }
      }, 200);
    }
  }

  window.launchSyllabusTest = launchSyllabusTest;

  // Add shop button to profile/briefing
  const originalShowProfile = ui.showProfile;
  ui.showProfile = function() {
    originalShowProfile.call(this);
    // Could add shop button here
  };

  // Add shop button to briefing screen
  // ─── ADAPTIVE QUIZ ENGINE ───
  class AdaptiveQuiz {
    constructor(levelId, userActions) {
      this.levelId = levelId;
      this.userActions = userActions || { violations: [], correctActions: [] };
      this.questionPool = this._buildPool();
    }
    
    _buildPool() {
      const level = window.COURSE?.getLevel?.(this.levelId);
      const syllabus = level?.syllabus;
      const questions = [];
      
      // Syllabus-based questions
      if (syllabus?.theory?.rules) {
        syllabus.theory.rules.forEach(rule => questions.push({
          type: 'rule',
          text: rule,
          source: 'syllabus',
          weight: 1.0
        }));
      }
      
      // Violation-based questions (learning from mistakes) - higher weight
      this.userActions.violations?.forEach(v => {
        const violationText = v.message || v.type || v;
        questions.push({
          type: 'corrective',
          text: `You ${violationText.toLowerCase().replace('violation', '')}. Why is this wrong?`,
          source: 'violation',
          weight: 2.0
        });
      });
      
      // Correct action reinforcement
      this.userActions.correctActions?.forEach(c => {
        const actionText = c.message || c.type || c;
        questions.push({
          type: 'reinforcement',
          text: `You correctly ${actionText.toLowerCase().replace('correct', '')}. What rule does this follow?`,
          source: 'correct',
          weight: 1.0
        });
      });
      
      return questions;
    }
    
    generateQuiz(count = 5) {
      // Weighted random selection
      const selected = [];
      const pool = [...this.questionPool];
      
      for (let i = 0; i < count && pool.length > 0; i++) {
        // Calculate total weight
        const totalWeight = pool.reduce((sum, q) => sum + (q.weight || 1), 0);
        let random = Math.random() * totalWeight;
        
        for (let j = 0; j < pool.length; j++) {
          random -= pool[j].weight || 1;
          if (random <= 0) {
            selected.push(this._formatQuestion(pool[j]));
            pool.splice(j, 1);
            break;
          }
        }
      }
      
      // Fallback if not enough questions
      while (selected.length < count) {
        selected.push(this._getFallbackQuestion(selected.length));
      }
      
      return selected;
    }
    
    _formatQuestion(q) {
      const baseQuestions = {
        'rule': (text) => ({
          q: `Which rule applies: "${text}"?`,
          o: [text, 'Speed up through intersections', 'Honk to clear the way', 'Ignore if no police'],
          a: 0
        }),
        'corrective': (text) => ({
          q: `Corrective Check: ${text}`,
          o: ['It endangers lives and violates traffic law', 'Only wrong if caught by police', 'Acceptable in emergencies', 'Only applies to new drivers'],
          a: 0
        }),
        'reinforcement': (text) => ({
          q: `Good job! ${text}. This demonstrates:`,
          o: ['Defensive driving and rule compliance', 'Luck and timing', 'Aggressive driving skills', 'Vehicle performance'],
          a: 0
        })
      };
      
      return baseQuestions[q.type] ? baseQuestions[q.type](q.text) : this._getFallbackQuestion(0);
    }
    
    _getFallbackQuestion(index) {
      const fallbacks = [
        { q: 'What does a red traffic signal mean?', o: ['Stop completely before the stop line', 'Slow down and proceed', 'Honk and proceed', 'Turn right immediately'], a: 0 },
        { q: 'What is the speed limit in a school zone?', o: ['30 km/h', '50 km/h', '40 km/h', 'No limit'], a: 0 },
        { q: 'When must you yield to pedestrians?', o: ['At all crosswalks and intersections', 'Only at marked crosswalks', 'Only when they signal', 'Never - vehicles have priority'], a: 0 },
        { q: 'What should you do when an ambulance approaches with sirens?', o: ['Pull over to the left and stop', 'Speed up to get out of the way', 'Continue driving normally', 'Honk to alert the ambulance'], a: 0 },
        { q: 'Using a mobile phone while driving is:', o: ['Prohibited and carries a ₹5,000 fine', 'Allowed with hands-free only', 'Only banned on highways', 'Permitted at red lights'], a: 0 }
      ];
      return fallbacks[index % fallbacks.length];
    }
  }
  
  // Make it globally accessible
  window.AdaptiveQuiz = AdaptiveQuiz;

  const originalShowBriefing = ui._updateBriefingForMode;
  ui._updateBriefingForMode = function(lv, mode) {
    originalShowBriefing.call(this, lv, mode);
    // Add shop access button to briefing content
    setTimeout(() => {
      const contentEl = document.getElementById('br-content');
      if (contentEl && !contentEl.querySelector('#shop-access-btn')) {
        const shopBtn = document.createElement('button');
        shopBtn.id = 'shop-access-btn';
        shopBtn.className = 'btn';
        shopBtn.style.marginTop = '16px';
        shopBtn.style.width = '100%';
        shopBtn.style.background = 'linear-gradient(90deg, var(--plasma), var(--signal))';
        shopBtn.style.color = '#000';
        shopBtn.innerHTML = ' Open Token Shop';
        shopBtn.onclick = () => TOKEN_SHOP.openShop();
        contentEl.appendChild(shopBtn);
      }
    }, 100);
  };

  // ═══════════════════════════════════════════════════════════════
  // DEVELOPER DIAGNOSTICS (console-only, deliberately unreachable from UI)
  // ═══════════════════════════════════════════════════════════════
  // There is intentionally NO click path, keybind, or persisted localStorage
  // flag that turns these on. A previous build shipped a 3-tap version-badge
  // cheat plus a hardcoded name list that granted all levels, all badges and
  // invulnerability; that is gone. State lives only in window._trafficGodMode
  // and dies on reload, so a student cannot inherit it from a shared machine.
  //
  // To use during development, from the browser console:
  //     colDev.godMode(true)     collisions cannot kill you
  //     colDev.telemetry(true)   fps / p95 ms / draw calls / NPC count
  //     colDev.unlockAll()       every level + every badge (local only)
  window._trafficGodMode = false;

  function colDevGodBadge(on) {
    var badge = document.getElementById('god-mode-hud-badge');
    if (!on) { if (badge) { badge.remove(); } return; }
    if (badge) { return; }
    badge = document.createElement('div');
    badge.id = 'god-mode-hud-badge';
    badge.style.cssText = 'position:fixed; top:14px; left:14px; z-index:999999; background:rgba(255,215,0,0.15); border:1.5px solid #ffd700; color:#ffd700; font-weight:800; font-size:0.75rem; padding:6px 12px; border-radius:20px; pointer-events:none; letter-spacing:0.5px;';
    badge.textContent = 'DEV: Invulnerable';
    document.body.appendChild(badge);
  }

  window.colDev = {
    godMode: function(on) {
      var next = typeof on === 'boolean' ? on : !window._trafficGodMode;
      window._trafficGodMode = next;
      colDevGodBadge(next);
      if (typeof toast === 'function') {
        toast(next ? 'Developer Mode: Invulnerability On' : 'Developer Mode: Invulnerability Off', '#ffd700', 2000);
      }
      return next;
    },
    telemetry: function(on) {
      var next = typeof on === 'boolean' ? on : !window._trafficTelemetry;
      window._trafficTelemetry = next;
      if (!next) {
        var el = document.getElementById('telemetry-overlay');
        if (el) { el.remove(); }
      }
      return next;
    },
    unlockAll: function() {
      if (ui.adminUnlock) { ui.adminUnlock(); }
      return true;
    }
  };

  // ui.toggleGodMode() stays as a thin alias for existing console users, but it
  // is no longer wired to any button, badge or keybind.
  window.toggleGodModeCheat = function(forceState) {
    return window.colDev.godMode(forceState);
  };

