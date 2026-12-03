/**
 * pause-controller.js — Unified Simulation, Audio, Timer & Animation Freeze Controller
 * Ensures toggling pause or backgrounding the tab halts EVERY subsystem cleanly with zero drift.
 */
(function (root) {
  'use strict';

  class PauseController {
    constructor() {
      this.isPaused = false;
      this._pauseStartedAt = 0;
      this._pausedDurationMs = 0;
      this._intervalHooks = new Set();
      this._listeners = new Set();
      this._speechWasSpeaking = false;
      this._visibilityBound = false;
    }

    attachGame(game) {
      this.game = game;
      if (!this._visibilityBound && typeof document !== 'undefined') {
        this._visibilityBound = true;
        document.addEventListener('visibilitychange', () => {
          if (document.hidden && this.game && this.game.playing && !this.isPaused) {
            if (typeof this.game.togglePause === 'function') {
              this.game.togglePause(true);
            } else {
              this.setPaused(true, 'tab_hidden');
            }
          }
        });
      }
    }

    registerInterval(fn, ms) {
      const rec = { fn, ms, lastRun: performance.now() };
      this._intervalHooks.add(rec);
      return rec;
    }

    unregisterInterval(rec) {
      this._intervalHooks.delete(rec);
    }

    stepRegisteredIntervals(now) {
      if (this.isPaused) return;
      for (const rec of this._intervalHooks) {
        if (now - rec.lastRun >= rec.ms) {
          rec.lastRun = now;
          try { rec.fn(); } catch (e) {}
        }
      }
    }

    onPauseChange(cb) {
      if (typeof cb === 'function') this._listeners.add(cb);
    }

    setPaused(paused, reason = 'manual') {
      const next = !!paused;
      if (next === this.isPaused) return this.isPaused;
      this.isPaused = next;

      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.classList.toggle('game-paused', next);
      }

      if (next) {
        this._pauseStartedAt = performance.now();
        this._freezeAudio();
        this._clearHeldInputs();
      } else {
        if (this._pauseStartedAt > 0) {
          this._pausedDurationMs += Math.max(0, performance.now() - this._pauseStartedAt);
          this._pauseStartedAt = 0;
        }
        // Reset simulation clock cleanly so first unpaused frame sees dt = 0
        if (this.game) {
          this.game.last = performance.now();
          if (this.game.clock && typeof this.game.clock.getDelta === 'function') {
            try { this.game.clock.getDelta(); } catch (e) {}
          }
        }
        this._resumeAudio();
      }

      this._listeners.forEach(cb => {
        try { cb(next, reason); } catch (e) {}
      });
      return this.isPaused;
    }

    _clearHeldInputs() {
      const g = this.game;
      if (!g) return;
      if (g.keys && typeof g.keys === 'object') {
        Object.keys(g.keys).forEach(k => { g.keys[k] = false; });
      }
      if (g._mouseDrag) {
        g._mouseDrag.active = false;
      }
      if (g._mouseSteer) {
        g._mouseSteer.active = false;
      }
    }

    _freezeAudio() {
      // 1. TrafficAudio Web Audio graph (engine, turbo, wind, bird ambient timers)
      try {
        if (root.TrafficAudio && typeof root.TrafficAudio.pauseAll === 'function') {
          root.TrafficAudio.pauseAll();
        }
      } catch (e) {}

      // 2. Legacy window.sfx AudioContext
      try {
        if (root.sfx && root.sfx._c && root.sfx._c.state === 'running') {
          root.sfx._c.suspend().catch(() => {});
        }
      } catch (e) {}

      // 3. Recorded HTMLAudioElement loops & one-shots (SampleBank)
      try {
        if (root.SampleBank && typeof root.SampleBank.pauseAll === 'function') {
          root.SampleBank.pauseAll();
        }
      } catch (e) {}

      // 4. Cutscene synth AudioContext (StoryAudio)
      try {
        if (root.StoryAudio && typeof root.StoryAudio.pauseAll === 'function') {
          root.StoryAudio.pauseAll();
        }
      } catch (e) {}

      // 5. Web Speech API synthesis
      try {
        if (typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking) {
          this._speechWasSpeaking = true;
          speechSynthesis.pause();
        }
      } catch (e) {}
    }

    _resumeAudio() {
      const g = this.game;
      if (g && g._readyToPlay === false) return; // Loading gate still locked

      try {
        if (root.TrafficAudio && typeof root.TrafficAudio.resumeAll === 'function') {
          root.TrafficAudio.resumeAll();
        }
      } catch (e) {}

      try {
        if (root.sfx && root.sfx._c && root.sfx._c.state === 'suspended') {
          root.sfx._c.resume().catch(() => {});
        }
      } catch (e) {}

      try {
        if (root.SampleBank && typeof root.SampleBank.resumeAll === 'function') {
          root.SampleBank.resumeAll();
        }
      } catch (e) {}

      try {
        if (root.StoryAudio && typeof root.StoryAudio.resumeAll === 'function') {
          root.StoryAudio.resumeAll();
        }
      } catch (e) {}

      try {
        if (this._speechWasSpeaking && typeof speechSynthesis !== 'undefined' && speechSynthesis.paused) {
          speechSynthesis.resume();
        }
      } catch (e) {}
      this._speechWasSpeaking = false;
    }
  }

  root.PauseController = PauseController;
  root.getPauseController = function () {
    if (!root._pauseController) root._pauseController = new PauseController();
    return root._pauseController;
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PauseController };
  }
})(typeof self !== 'undefined' ? self : globalThis);
