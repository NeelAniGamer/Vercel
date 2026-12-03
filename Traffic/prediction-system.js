/**
 * prediction-system.js — Unified Predictive Streaming, Safety & Green-Wave Signal System
 * Connects TrafficWorkerPool ('worker-sim.js') with HUD hazard alerts, signal progression,
 * and forward chunk loading without per-frame allocations.
 */
(function (root) {
  'use strict';

  const HAZARD_LABELS = {
    1: 'BRAKE — SLOW TRAFFIC AHEAD',
    2: 'YIELD — PEDESTRIAN CROSSING',
    3: 'PREPARE TO STOP — SIGNAL AHEAD'
  };

  class PredictionSystem {
    constructor(game) {
      this.game = game;
      this._tickAccum = 0;
      this._inFlight = false;
      this.lastHazard = { stopDist: 0, minTTC: -1, hazardType: 0, hazardDist: -1, hazardId: -1, urgency: 0 };
      this._npcBuf = new Float32Array(128 * 7);
      this._pedBuf = new Float32Array(96 * 6);
      this._sigBuf = new Float32Array(64 * 6);
      this._lastHudShown = false;
    }

    /**
     * Projects player trajectory 2.5-3.2s ahead along velocity + angular turn rate + GPS turn,
     * keeping chunk preloading focused cleanly along upcoming curves and intersections.
     */
    static predictStreamingFocus(playerPos, heading, yawRate, speedMs) {
      const clampedSpd = Math.max(-10, Math.min(40, speedMs || 0));
      const lookSec = Math.max(0.8, Math.min(3.2, 1.0 + Math.abs(clampedSpd) * 0.08));
      const leadYaw = heading + Math.max(-0.55, Math.min(0.55, (yawRate || 0) * 0.6));
      const leadDist = clampedSpd * lookSec * 0.55;
      return {
        x: (playerPos ? playerPos.x : 0) + Math.sin(leadYaw) * leadDist,
        z: (playerPos ? playerPos.z : 0) + Math.cos(leadYaw) * leadDist,
        heading: leadYaw,
        lookSec
      };
    }

    /**
     * Computes green-wave offset (seconds) along major avenues for smoother corridor progression.
     */
    static greenWavePhaseOffset(jx, jz, cycleSec = 15.0, waveSpeedMs = 11.1) {
      if (cycleSec <= 0 || waveSpeedMs <= 0) return 0;
      const corridorDist = Math.abs(jx || 0) + Math.abs(jz || 0);
      return (corridorDist / waveSpeedMs) % cycleSec;
    }

    update(dt) {
      const g = this.game;
      if (!g || !g.player || g.isPedestrian || g.pause || !g._readyToPlay) {
        this._setHudState(0, -1, 0);
        return;
      }
      this._tickAccum += dt;
      if (this._tickAccum < 0.1 || this._inFlight) return;
      this._tickAccum = 0;

      const speedMs = root.TrafficUnits
        ? Math.abs(root.TrafficUnits.playerSpeedToMs(g.speed || 0))
        : Math.abs((g.speed || 0) * 30);

      if (speedMs < 2.2) {
        this.lastHazard.hazardType = 0;
        this.lastHazard.urgency = 0;
        this._setHudState(0, -1, 0);
        return;
      }

      const yaw = g.player.rotation ? g.player.rotation.y : 0;
      const vx = g.vx !== undefined ? g.vx * 30 : Math.sin(yaw) * speedMs;
      const vz = g.vz !== undefined ? g.vz * 30 : Math.cos(yaw) * speedMs;

      // Pack NPCs (stride 7)
      const npcs = (g.trafficManager && g.trafficManager.vehicles && g.trafficManager.vehicles.length)
        ? g.trafficManager.vehicles : (g.npcs || []);
      let nCount = 0;
      const maxN = 128;
      for (let i = 0; i < npcs.length && nCount < maxN; i++) {
        const v = npcs[i];
        const pos = v && (v.position || (v.mesh && v.mesh.position));
        if (!pos) continue;
        const rot = v.rotation ? (v.rotation.y || 0) : (v.mesh?.rotation?.y || 0);
        const spd = v.speed !== undefined ? Math.abs(v.speed) : Math.abs((v.userData?.spd || 0) * 30);
        const off = nCount * 7;
        this._npcBuf[off] = i;
        this._npcBuf[off + 1] = pos.x;
        this._npcBuf[off + 2] = pos.z;
        this._npcBuf[off + 3] = Math.sin(rot) * spd;
        this._npcBuf[off + 4] = Math.cos(rot) * spd;
        this._npcBuf[off + 5] = rot;
        this._npcBuf[off + 6] = 4.2;
        nCount++;
      }

      // Pack Pedestrians (stride 6)
      const peds = g.peds || [];
      let pCount = 0;
      const maxP = 96;
      for (let i = 0; i < peds.length && pCount < maxP; i++) {
        const p = peds[i];
        if (!p || !p.position || !p.visible) continue;
        const ai = p._pedAI;
        const st = ai ? ai.state : (p.userData?.state || '');
        const seeking = (typeof p.userData?.seekCrossAt === 'number' || st === 'WAITING' || st === 'CROSSING') ? 1 : 0;
        const spd = p.userData?.spd ? Math.abs(p.userData.spd) : 1.5;
        const fac = p.rotation ? (p.rotation.y || 0) : 0;
        const off = pCount * 6;
        this._pedBuf[off] = i;
        this._pedBuf[off + 1] = p.position.x;
        this._pedBuf[off + 2] = p.position.z;
        this._pedBuf[off + 3] = Math.sin(fac) * spd;
        this._pedBuf[off + 4] = Math.cos(fac) * spd;
        this._pedBuf[off + 5] = seeking;
        pCount++;
      }

      // Pack Signals (stride 6)
      const sigs = g.sigs || [];
      let sCount = 0;
      const maxS = 64;
      for (let i = 0; i < sigs.length && sCount < maxS; i++) {
        const sg = sigs[i];
        if (!sg || !sg.userData) continue;
        const st = sg.state || sg.userData.st || 'green';
        const code = st === 'red' ? 2 : st === 'yellow' ? 1 : 0;
        const ud = sg.userData;
        const dur = st === 'green' ? (ud.gd || 6) : st === 'yellow' ? (ud.yd || 2.5) : (ud.rd || 7.5);
        const rem = Math.max(0, dur - (ud.t || 0));
        const off = sCount * 6;
        this._sigBuf[off] = i;
        this._sigBuf[off + 1] = ud.junctionX !== undefined ? ud.junctionX : sg.position.x;
        this._sigBuf[off + 2] = ud.junctionZ !== undefined ? ud.junctionZ : sg.position.z;
        this._sigBuf[off + 3] = ud.axis === 'h' ? 1 : 0;
        this._sigBuf[off + 4] = code;
        this._sigBuf[off + 5] = rem;
        sCount++;
      }

      const payload = {
        player: { x: g.player.position.x, z: g.player.position.z, vx, vz, speedMs, yaw, brakeDecel: 7.5 },
        npcs: this._npcBuf.slice(0, nCount * 7),
        peds: this._pedBuf.slice(0, pCount * 6),
        sigs: this._sigBuf.slice(0, sCount * 6)
      };

      const pool = g.workerPool || (typeof root.getTrafficWorkerPool === 'function' ? root.getTrafficWorkerPool() : null);
      if (pool && pool.dispatchSim) {
        this._inFlight = true;
        pool.dispatchSim('predictHazards', payload, [payload.npcs.buffer, payload.peds.buffer, payload.sigs.buffer])
          .then(res => {
            this._inFlight = false;
            if (res) {
              this.lastHazard = res;
              this._setHudState(res.hazardType, res.hazardDist, res.urgency);
            }
          })
          .catch(() => { this._inFlight = false; });
      } else if (root.TrafficSimWorkerMath) {
        const res = root.TrafficSimWorkerMath.computePredictiveHazards(payload);
        this.lastHazard = res;
        this._setHudState(res.hazardType, res.hazardDist, res.urgency);
      }
    }

    _setHudState(type, dist, urgency) {
      if (typeof document === 'undefined') return;
      const el = document.getElementById('hud-hazard-pill');
      if (!el) return;
      if (!type || urgency < 0.42) {
        if (this._lastHudShown) {
          el.classList.remove('is-on', 'is-critical');
          this._lastHudShown = false;
        }
        return;
      }
      const label = HAZARD_LABELS[type] || 'HAZARD AHEAD';
      const distStr = (dist > 0 && isFinite(dist)) ? (' • ' + Math.round(dist) + 'm') : '';
      el.textContent = label + distStr;
      el.classList.add('is-on');
      el.classList.toggle('is-critical', urgency >= 0.75);
      this._lastHudShown = true;
    }
  }

  root.PredictionSystem = PredictionSystem;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PredictionSystem };
  }
})(typeof self !== 'undefined' ? self : globalThis);
