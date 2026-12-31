/**
 * worker-sim.js — Multi-Core Traffic Spatial Hash, Corridor Spawn Scoring & TTC Prediction Worker
 * Dual-mode: runs inside Web Workers with zero-copy Transferable Float32Arrays and also exports
 * `globalThis.TrafficSimWorkerMath` for seamless main-thread fallback and unit tests.
 */
(function (root) {
  'use strict';

  /**
   * Builds a compact spatial hash table over active entities (`posStride >= 4`: [id, x, z, ...])
   * returning cellOffsets/indices or writing directly into caller logic.
   */
  function scoreCorridorSpawns(params) {
    const px = params.px || 0;
    const pz = params.pz || 0;
    const heading = params.heading || 0;
    const speedMs = params.speedMs || 0;
    const edges = params.edges || []; // flat [edgeIdx, x1, z1, x2, z2, laneCount, width, oneWay] (stride 8)
    const existing = params.existing || []; // flat [x, z] (stride 2)
    const minClearSq = (params.minClearance || 20) * (params.minClearance || 20);
    const maxCandidates = params.maxCandidates || 32;

    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const out = []; // stride 5: [edgeIdx, x, z, yaw, score]

    for (let i = 0; i < edges.length; i += 8) {
      const edgeIdx = edges[i];
      const x1 = edges[i + 1];
      const z1 = edges[i + 2];
      const x2 = edges[i + 3];
      const z2 = edges[i + 4];

      const dx = x2 - x1;
      const dz = z2 - z1;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 100) continue;
      const len = Math.sqrt(lenSq);
      const dirX = dx / len;
      const dirZ = dz / len;
      const yaw = Math.atan2(dirX, dirZ);

      // Sample up to 3 evenly spaced interior t points per edge
      for (let s = 0; s < 3; s++) {
        const t = 0.25 + s * 0.25;
        const sx = x1 + dx * t;
        const sz = z1 + dz * t;
        const rdx = sx - px;
        const rdz = sz - pz;
        const dSq = rdx * rdx + rdz * rdz;
        if (dSq < 1225 || dSq > 48400) continue; // Keep outside 35m spawn exclusion & within 220m visibility window

        const dist = Math.sqrt(dSq);
        const dot = (rdx * fwdX + rdz * fwdZ) / dist;

        // Priority weights:
        // Forward corridor (±65 deg, 55m-195m): highest score (60% bucket target)
        // Cross-traffic intersections (~45m-140m): strong medium score
        // Trailing traffic behind player (25m-70m): lower score
        let score = 0.2;
        if (dot > 0.42) {
          score = 1.6 - Math.abs(dist - Math.min(165, 95 + speedMs * 2.0)) * 0.006;
        } else if (dot > -0.25) {
          score = 0.95 - Math.abs(dist - 95) * 0.005;
        } else {
          score = 0.45 - Math.abs(dist - 50) * 0.006;
        }
        if (score <= 0.1) continue;

        let blocked = false;
        for (let k = 0; k < existing.length; k += 2) {
          const ex = existing[k] - sx;
          const ez = existing[k + 1] - sz;
          if (ex * ex + ez * ez < minClearSq) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          out.push(edgeIdx, sx, sz, yaw, score);
        }
      }
    }

    // Sort candidate slots descending by score (copy stride-5 tuples)
    const tuples = [];
    for (let i = 0; i < out.length; i += 5) {
      tuples.push([out[i], out[i + 1], out[i + 2], out[i + 3], out[i + 4]]);
    }
    tuples.sort((a, b) => b[4] - a[4]);
    const capped = tuples.slice(0, maxCandidates);
    const flat = new Float32Array(capped.length * 5);
    for (let i = 0; i < capped.length; i++) {
      const o = i * 5;
      flat[o] = capped[i][0];
      flat[o + 1] = capped[i][1];
      flat[o + 2] = capped[i][2];
      flat[o + 3] = capped[i][3];
      flat[o + 4] = capped[i][4];
    }
    return { count: capped.length, stride: 5, candidates: flat };
  }

  /**
   * Computes predictive hazards & braking margins across all vehicles and curb-seeking pedestrians.
   * Inputs:
   * - player: { x, z, vx, vz, speedMs, yaw, brakeDecel }
   * - npcs: Float32Array stride 7: [id, x, z, vx, vz, yaw, len]
   * - peds: Float32Array stride 6: [id, x, z, vx, vz, seekingCross]
   * - sigs: Float32Array stride 6: [id, jx, jz, axisFlag(0=v,1=h), stateCode(0=green,1=yellow,2=red), timeRemaining]
   */
  function computePredictiveHazards(params) {
    const p = params.player || {};
    const px = p.x || 0;
    const pz = p.z || 0;
    const yaw = p.yaw || 0;
    const speedMs = Math.max(0, p.speedMs || 0);
    const brakeDecel = Math.max(4.5, p.brakeDecel || 7.5);
    const reactionSec = p.reactionSec !== undefined ? p.reactionSec : 0.45;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);

    // Physics stopping distance: v * t_react + v^2 / (2 * a)
    const stopDist = speedMs * reactionSec + (speedMs * speedMs) / (2 * brakeDecel);

    let minTTC = Infinity;
    let hazardType = 0; // 0=none, 1=vehicle, 2=pedestrian, 3=red_signal
    let hazardDist = Infinity;
    let hazardId = -1;
    let urgency = 0; // 0..1

    const npcs = params.npcs || [];
    for (let i = 0; i < npcs.length; i += 7) {
      const id = npcs[i];
      const dx = npcs[i + 1] - px;
      const dz = npcs[i + 2] - pz;
      const longDist = dx * fwdX + dz * fwdZ - (npcs[i + 6] || 4) * 0.5;
      if (longDist <= 0.5 || longDist > 90) continue;
      const latDist = Math.abs(dx * fwdZ - dz * fwdX);
      if (latDist > 3.2) continue;

      const relClosing = speedMs - (npcs[i + 3] * fwdX + npcs[i + 4] * fwdZ);
      if (relClosing > 0.6) {
        const ttc = longDist / relClosing;
        if (ttc < minTTC && (ttc < 3.5 || longDist < stopDist * 1.15)) {
          minTTC = ttc;
          hazardType = 1;
          hazardDist = longDist;
          hazardId = id;
        }
      }
    }

    const peds = params.peds || [];
    for (let i = 0; i < peds.length; i += 6) {
      const id = peds[i];
      const dx = peds[i + 1] - px;
      const dz = peds[i + 2] - pz;
      const longDist = dx * fwdX + dz * fwdZ;
      if (longDist <= 0 || longDist > 75) continue;
      const latDist = Math.abs(dx * fwdZ - dz * fwdX);
      const predictedLat = Math.abs((peds[i + 1] + peds[i + 3] * 1.5 - px) * fwdZ - (peds[i + 2] + peds[i + 4] * 1.5 - pz) * fwdX);
      const curbThreat = peds[i + 5] > 0.5 && Math.min(latDist, predictedLat) < 4.5;
      if (latDist < 2.6 || curbThreat) {
        const ttc = speedMs > 0.8 ? longDist / speedMs : Infinity;
        if (ttc < minTTC && (ttc < 4.0 || longDist < stopDist * 1.25)) {
          minTTC = ttc;
          hazardType = 2;
          hazardDist = longDist;
          hazardId = id;
        }
      }
    }

    const sigs = params.sigs || [];
    const isVehVert = Math.abs(fwdZ) >= Math.abs(fwdX);
    for (let i = 0; i < sigs.length; i += 6) {
      const sigAxisVert = sigs[i + 3] < 0.5;
      if (sigAxisVert !== isVehVert) continue;
      const stateCode = sigs[i + 4];
      const rem = sigs[i + 5];
      if (stateCode === 0 && rem > 3.5) continue; // Safe green

      const dx = sigs[i + 1] - px;
      const dz = sigs[i + 2] - pz;
      const longDist = dx * fwdX + dz * fwdZ;
      if (longDist < 3 || longDist > 110) continue;
      const latDist = Math.abs(dx * fwdZ - dz * fwdX);
      if (latDist > 11) continue;

      const distToStopLine = Math.max(0.5, longDist - 8.5);
      // Red/yellow ahead inside braking horizon or yellow dilemma zone check
      if (speedMs > 2.5 && (stateCode === 2 || (stateCode === 1 && distToStopLine >= stopDist * 0.65))) {
        const ttc = distToStopLine / speedMs;
        if (distToStopLine < stopDist * 1.25 && ttc < minTTC) {
          minTTC = ttc;
          hazardType = 3;
          hazardDist = distToStopLine;
          hazardId = sigs[i];
        }
      }
    }

    if (hazardType !== 0 && isFinite(minTTC)) {
      urgency = Math.max(0, Math.min(1, 1 - (minTTC - 0.8) / 2.7));
      if (hazardDist < stopDist) urgency = Math.max(urgency, 0.72);
    }

    return {
      stopDist,
      minTTC: isFinite(minTTC) ? minTTC : -1,
      hazardType,
      hazardDist: isFinite(hazardDist) ? hazardDist : -1,
      hazardId,
      urgency
    };
  }

  const API = { scoreCorridorSpawns, computePredictiveHazards };
  root.TrafficSimWorkerMath = API;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }

  if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
    self.onmessage = function (ev) {
      if (ev.origin && self.location && ev.origin !== self.location.origin) return;
      const msg = ev.data || {};
      const id = msg.id;
      try {
        if (msg.type === 'scoreSpawns') {
          const res = scoreCorridorSpawns(msg.payload || {});
          self.postMessage({ id, ok: true, result: res }, [res.candidates.buffer]);
          return;
        }
        if (msg.type === 'predictHazards') {
          const res = computePredictiveHazards(msg.payload || {});
          self.postMessage({ id, ok: true, result: res });
          return;
        }
        self.postMessage({ id, ok: false, error: 'Unknown sim job: ' + msg.type });
      } catch (err) {
        self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
      }
    };
  }
})(typeof self !== 'undefined' ? self : globalThis);
