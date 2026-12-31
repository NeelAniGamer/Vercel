/**
 * worker-world.js — Multi-Core Procedural Chunk Layout & Transform Matrix Worker
 * Runs both inside dedicated same-origin Web Workers and synchronously on main thread / Node
 * as `globalThis.TrafficWorldWorkerMath`.
 */
(function (root) {
  'use strict';

  function mulberry32(seed) {
    let a = seed | 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function chunkHash(cx, cz, mapSeed) {
    const s = (mapSeed | 0) * 1664525;
    return ((cx * 73856093) ^ (cz * 19349663) ^ s) >>> 0;
  }

  function pointNearAnyRoad(wx, wz, pad, flatRoads) {
    if (!flatRoads || !flatRoads.length) return false;
    // flatRoads stride 7: [typeFlag(0=v,1=h), coord, minRange, maxRange, halfW, isTunnel, 0]
    for (let i = 0; i < flatRoads.length; i += 7) {
      const isH = flatRoads[i] > 0.5;
      const rc = flatRoads[i + 1];
      const rMin = flatRoads[i + 2];
      const rMax = flatRoads[i + 3];
      const hw = flatRoads[i + 4] + pad;
      if (isH) {
        if (Math.abs(wz - rc) < hw && wx >= rMin - pad && wx <= rMax + pad) return true;
      } else {
        if (Math.abs(wx - rc) < hw && wz >= rMin - pad && wz <= rMax + pad) return true;
      }
    }
    return false;
  }

  /**
   * Generates packed Float32Array transforms & variant metadata for one world chunk.
   * Output stride = 12 floats per placement:
   * [kind(0=bldg,1=foliage,2=prop,3=parked), variantId, wx, wy, wz, rotY, sx, sy, sz, colorHex, floors, flags]
   */
  function generateChunkData(params) {
    const cx = params.cx | 0;
    const cz = params.cz | 0;
    const chunkSize = params.chunkSize || 48;
    const mapSeed = params.mapSeed || 1337;
    const density = Math.max(0.2, Math.min(2.0, params.density || 1.0));
    const flatRoads = params.flatRoads || null; // Float32Array or Array
    const worldX = cx * chunkSize;
    const worldZ = cz * chunkSize;

    const rng = mulberry32(chunkHash(cx, cz, mapSeed));
    const distFromCenter = Math.hypot(cx, cz);
    const isCenterSpawn = Math.abs(cx) <= 0 && Math.abs(cz) <= 0;

    // Archetype distribution by distance zone:
    // 0: Bungalow, 1: Heritage Chawl G+2..G+5, 2: Corner Shopfront, 3: Civic/School, 4: Mixed Fin Tower, 5: Scaffold/Block
    const items = [];
    const pushItem = (kind, variantId, wx, wy, wz, rotY, sx, sy, sz, colorHex, floors, flags) => {
      items.push(kind, variantId, wx, wy, wz, rotY, sx, sy, sz, colorHex, floors, flags);
    };

    const BUILDING_PALETTE = [
      0xf2dfd3, 0xe8d0b3, 0xd8c3a5, 0xcbd5e1, 0xf1f5f9,
      0xe6b89c, 0xc7d9e8, 0xd9d2c5, 0xb8c4bb, 0xead2ac
    ];

    if (!isCenterSpawn) {
      // Grid cells inside the chunk (2x2 or 3x3 building plots)
      const subCells = distFromCenter < 6 ? 2 : 2;
      const cellStep = chunkSize / subCells;
      for (let gx = 0; gx < subCells; gx++) {
        for (let gz = 0; gz < subCells; gz++) {
          const jx = (rng() - 0.5) * (cellStep * 0.28);
          const jz = (rng() - 0.5) * (cellStep * 0.28);
          const wx = worldX + (gx + 0.5) * cellStep + jx;
          const wz = worldZ + (gz + 0.5) * cellStep + jz;

          if (pointNearAnyRoad(wx, wz, 10.5, flatRoads)) continue;

          if (rng() > Math.min(0.92, 0.58 * density + 0.25)) continue;

          let archetype = 0;
          let floors = 1;
          if (distFromCenter < 3) {
            // Core / Downtown + Commercial shopfronts
            const r = rng();
            archetype = r < 0.35 ? 2 : r < 0.72 ? 1 : r < 0.90 ? 4 : 3;
            floors = archetype === 4 ? (4 + Math.floor(rng() * 5)) : archetype === 1 ? (2 + Math.floor(rng() * 3)) : 1;
          } else if (distFromCenter < 8) {
            // Urban Residential & Colony
            const r = rng();
            archetype = r < 0.35 ? 0 : r < 0.70 ? 1 : r < 0.90 ? 2 : 5;
            floors = archetype === 0 ? (1 + (rng() > 0.65 ? 1 : 0)) : archetype === 1 ? (2 + Math.floor(rng() * 3)) : 1;
          } else {
            // Suburban outskirts
            archetype = rng() < 0.68 ? 0 : (rng() < 0.5 ? 2 : 1);
            floors = archetype === 1 ? 2 : 1;
          }

          const rotY = Math.floor(rng() * 4) * (Math.PI * 0.5);
          const baseW = 7.5 + rng() * 6.5;
          const baseD = 7.5 + rng() * 6.5;
          const floorH = archetype === 0 ? 3.8 : 3.4;
          const totalH = floors * floorH;
          const colorHex = BUILDING_PALETTE[Math.floor(rng() * BUILDING_PALETTE.length)];
          const flags = (rng() > 0.45 ? 1 : 0) | (rng() > 0.6 ? 2 : 0) | (rng() > 0.5 ? 4 : 0);

          pushItem(0, archetype, wx, 0, wz, rotY, baseW, totalH, baseD, colorHex, floors, flags);
        }
      }
    }

    // Foliage placements along clear margins / setbacks (variants: 0=banyan, 1=palm, 2=gulmohar, 3=shrub)
    const folCount = Math.floor((3 + rng() * 5) * Math.min(1.5, density));
    for (let i = 0; i < folCount; i++) {
      const fx = worldX + (0.1 + rng() * 0.8) * chunkSize;
      const fz = worldZ + (0.1 + rng() * 0.8) * chunkSize;
      if (pointNearAnyRoad(fx, fz, 2.2, flatRoads)) continue;
      // Verify it isn't overlapping an already placed building footprint
      let insideBldg = false;
      for (let j = 0; j < items.length; j += 12) {
        if (items[j] !== 0) continue;
        if (Math.abs(fx - items[j + 2]) < items[j + 6] * 0.65 && Math.abs(fz - items[j + 4]) < items[j + 8] * 0.65) {
          insideBldg = true;
          break;
        }
      }
      if (insideBldg) continue;

      const folVar = distFromCenter > 6 ? Math.floor(rng() * 4) : (rng() < 0.35 ? 1 : rng() < 0.7 ? 0 : rng() < 0.88 ? 2 : 3);
      const scale = folVar === 3 ? (0.8 + rng() * 0.6) : (0.85 + rng() * 0.55);
      pushItem(1, folVar, fx, 0, fz, rng() * Math.PI * 2, scale, scale, scale, 0x2e7d32, 1, 0);
    }

    // Streetscape props (0=bench, 1=bin, 2=bollard, 3=vendorStall)
    const propCount = Math.floor((1 + rng() * 3) * Math.min(1.4, density));
    for (let i = 0; i < propCount; i++) {
      const px = worldX + (0.15 + rng() * 0.7) * chunkSize;
      const pz = worldZ + (0.15 + rng() * 0.7) * chunkSize;
      if (pointNearAnyRoad(px, pz, 0.8, flatRoads)) continue;
      const propVar = Math.floor(rng() * 4);
      pushItem(2, propVar, px, 0, pz, Math.floor(rng() * 4) * (Math.PI * 0.5), 1, 1, 1, 0x64748b, 1, 0);
    }

    const buffer = new Float32Array(items);
    return {
      cx,
      cz,
      chunkKey: cx + ',' + cz,
      count: items.length / 12,
      stride: 12,
      data: buffer
    };
  }

  const API = { mulberry32, chunkHash, pointNearAnyRoad, generateChunkData };
  root.TrafficWorldWorkerMath = API;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }

  // Dedicated Web Worker RPC handler
  if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
    self.onmessage = function (ev) {
      if (ev.origin && self.location && ev.origin !== self.location.origin) return;
      const msg = ev.data || {};
      const id = msg.id;
      try {
        if (msg.type === 'generateChunk') {
          const out = generateChunkData(msg.payload || {});
          self.postMessage({ id, ok: true, result: out }, [out.data.buffer]);
          return;
        }
        if (msg.type === 'generateBatch') {
          const batch = Array.isArray(msg.payload) ? msg.payload : [];
          const results = [];
          const transfers = [];
          for (let i = 0; i < batch.length; i++) {
            const out = generateChunkData(batch[i]);
            results.push(out);
            transfers.push(out.data.buffer);
          }
          self.postMessage({ id, ok: true, result: results }, transfers);
          return;
        }
        self.postMessage({ id, ok: false, error: 'Unknown job type: ' + msg.type });
      } catch (err) {
        self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
      }
    };
  }
})(typeof self !== 'undefined' ? self : globalThis);
