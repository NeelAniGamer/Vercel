/**
 * asset-pool-registry.js — Reference-Counted Geometry/Material/Texture Registry & Adaptive RAM Budget
 * Ensures shared GPU buffers & procedural facade atlases are reused across chunks and cleanly disposed
 * only when reference counts hit zero and RAM ceilings trigger LRU eviction.
 */
(function (root) {
  'use strict';

  const MEMORY_TIERS = {
    LOW:   { maxActiveChunks: 25, maxWarmCache: 12, softHeapMb: 220, dprCap: 1.0,  npcCap: 48 },
    MED:   { maxActiveChunks: 49, maxWarmCache: 32, softHeapMb: 480, dprCap: 1.5,  npcCap: 85 },
    HIGH:  { maxActiveChunks: 81, maxWarmCache: 56, softHeapMb: 850, dprCap: 1.75, npcCap: 110 },
    ULTRA: { maxActiveChunks: 121, maxWarmCache: 84, softHeapMb: 1280, dprCap: 2.0, npcCap: 130 }
  };

  class AssetPoolRegistry {
    constructor() {
      this.assets = new Map(); // key -> { resource, refs, byteEst, kind, lastUsed }
      this.warmChunks = new Map(); // chunkKey -> { chunkData, lastUsed }
      this._atlasDiffuse = null;
      this._atlasEmissive = null;
      this.tier = this.detectMemoryTier();
    }

    detectMemoryTier() {
      const memGb = (typeof navigator !== 'undefined' && navigator.deviceMemory) ? navigator.deviceMemory : 8;
      const isMob = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      let saved = null;
      try { saved = localStorage.getItem('traffic_quality'); } catch (e) {}
      if (saved && MEMORY_TIERS[saved]) return saved;
      if (isMob || memGb <= 4) return 'LOW';
      if (memGb <= 6) return 'MED';
      if (memGb <= 12) return 'HIGH';
      return 'ULTRA';
    }

    setTier(tierKey) {
      if (MEMORY_TIERS[tierKey]) {
        this.tier = tierKey;
      }
      return this.getBudget();
    }

    getBudget() {
      return MEMORY_TIERS[this.tier] || MEMORY_TIERS.MED;
    }

    getHeapUsageMb() {
      try {
        if (typeof performance !== 'undefined' && performance.memory && performance.memory.usedJSHeapSize) {
          return Math.round(performance.memory.usedJSHeapSize / (1024 * 1024));
        }
      } catch (e) {}
      return 0;
    }

    /**
     * Acquire or build a ref-counted GPU resource (`geometry`, `material`, `texture`).
     */
    acquire(key, kind, factory, byteEst = 4096) {
      let entry = this.assets.get(key);
      if (!entry) {
        const res = factory();
        if (!res) return null;
        entry = { resource: res, refs: 0, kind, byteEst, persistent: false, lastUsed: Date.now() };
        this.assets.set(key, entry);
      }
      entry.refs++;
      entry.lastUsed = Date.now();
      return entry.resource;
    }

    acquirePersistent(key, kind, factory, byteEst = 4096) {
      let entry = this.assets.get(key);
      if (!entry) {
        const res = factory();
        if (!res) return null;
        entry = { resource: res, refs: 1, kind, byteEst, persistent: true, lastUsed: Date.now() };
        this.assets.set(key, entry);
      } else {
        entry.persistent = true;
        entry.lastUsed = Date.now();
      }
      return entry.resource;
    }

    release(key) {
      const entry = this.assets.get(key);
      if (!entry || entry.persistent) return false;
      entry.refs = Math.max(0, entry.refs - 1);
      entry.lastUsed = Date.now();
      return entry.refs === 0;
    }

    pruneUnused(force = false) {
      const heapMb = this.getHeapUsageMb();
      const budget = this.getBudget();
      const underPressure = force || (heapMb > 0 && heapMb > budget.softHeapMb * 0.85);
      let disposedCount = 0;

      for (const [key, entry] of this.assets.entries()) {
        if (entry.persistent || entry.refs > 0) continue;
        if (!underPressure && Date.now() - entry.lastUsed < 20000) continue;
        try {
          if (entry.resource && typeof entry.resource.dispose === 'function') {
            entry.resource.dispose();
          }
        } catch (e) {}
        this.assets.delete(key);
        disposedCount++;
      }

      // Trim warm dehydrated chunk cache under LRU budget
      const maxWarm = underPressure ? Math.floor(budget.maxWarmCache * 0.5) : budget.maxWarmCache;
      if (this.warmChunks.size > maxWarm) {
        const oldest = Array.from(this.warmChunks.entries()).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
        const dropCount = this.warmChunks.size - maxWarm;
        for (let i = 0; i < dropCount; i++) {
          this.warmChunks.delete(oldest[i][0]);
        }
      }
      return disposedCount;
    }

    cacheWarmChunk(chunkKey, payload) {
      const budget = this.getBudget();
      if (budget.maxWarmCache <= 0) return;
      this.warmChunks.set(chunkKey, { payload, lastUsed: Date.now() });
      if (this.warmChunks.size > budget.maxWarmCache) {
        this.pruneUnused(false);
      }
    }

    takeWarmChunk(chunkKey) {
      const rec = this.warmChunks.get(chunkKey);
      if (!rec) return null;
      rec.lastUsed = Date.now();
      return rec.payload;
    }

    clearWarmCache() {
      this.warmChunks.clear();
    }

    /**
     * Generates a single shared 1024x1024 (4x4 grid of 256x256 architectural tiles) CanvasTexture
     * diffuse & night-emissive mask atlas used across all procedural Mumbai buildings and props.
     */
    getSharedFacadeAtlas(THREE) {
      if (this._atlasDiffuse && this._atlasEmissive) {
        return { map: this._atlasDiffuse, emissiveMap: this._atlasEmissive };
      }
      if (typeof document === 'undefined' || !THREE) return null;

      const size = 1024;
      const tile = 256;
      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = size;
      diffCanvas.height = size;
      const dCtx = diffCanvas.getContext('2d');

      const emitCanvas = document.createElement('canvas');
      emitCanvas.width = size;
      emitCanvas.height = size;
      const eCtx = emitCanvas.getContext('2d');
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, size, size);

      const drawTile = (idx, fn) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        dCtx.save();
        dCtx.translate(col * tile, row * tile);
        eCtx.save();
        eCtx.translate(col * tile, row * tile);
        fn(dCtx, eCtx, tile);
        eCtx.restore();
        dCtx.restore();
      };

      // Tile 0: Cream Plaster + Louvered Apartment Windows
      drawTile(0, (c, e, s) => {
        c.fillStyle = '#e7dfd3'; c.fillRect(0, 0, s, s);
        for (let r = 0; r < 2; r++) {
          for (let col = 0; col < 2; col++) {
            const wx = 26 + col * 116; const wy = 28 + r * 116;
            c.fillStyle = '#b9ad9e'; c.fillRect(wx - 6, wy - 6, 92, 82);
            c.fillStyle = '#1e293b'; c.fillRect(wx, wy, 80, 68);
            c.fillStyle = '#38bdf8'; c.globalAlpha = 0.22; c.fillRect(wx + 4, wy + 4, 34, 60); c.globalAlpha = 1;
            c.fillStyle = '#cbd5e1'; c.fillRect(wx - 8, wy + 68, 96, 8);
            if ((r + col) % 2 === 0) { e.fillStyle = '#fbbf24'; e.fillRect(wx + 3, wy + 3, 74, 62); }
          }
        }
      });

      // Tile 1: Mumbai Brick & Heritage Window Frames
      drawTile(1, (c, e, s) => {
        c.fillStyle = '#a85a44'; c.fillRect(0, 0, s, s);
        c.fillStyle = 'rgba(0,0,0,0.08)';
        for (let y = 0; y < s; y += 16) { c.fillRect(0, y, s, 2); }
        for (let col = 0; col < 2; col++) {
          const wx = 30 + col * 114; const wy = 40;
          c.fillStyle = '#f5f0e6'; c.fillRect(wx - 5, wy - 5, 84, 118);
          c.fillStyle = '#1f2937'; c.fillRect(wx, wy, 74, 108);
          e.fillStyle = '#fde68a'; e.fillRect(wx + 4, wy + 4, 66, 98);
        }
      });

      // Tile 2: Mangalore Clay Roof Tiles
      drawTile(2, (c, _e, s) => {
        c.fillStyle = '#9b3c28'; c.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 24) {
          c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, y + 20, s, 4);
          for (let x = 0; x < s; x += 28) {
            c.fillStyle = 'rgba(255,255,255,0.09)'; c.fillRect(x + ((y / 24) % 2) * 14, y, 12, 20);
          }
        }
      });

      // Tile 3: Striped Bazaar Shop Awning + Shutter
      drawTile(3, (c, _e, s) => {
        for (let x = 0; x < s; x += 32) {
          c.fillStyle = ((x / 32) % 2 === 0) ? '#d97706' : '#fef3c7';
          c.fillRect(x, 0, 32, 86);
        }
        c.fillStyle = '#475569'; c.fillRect(0, 86, s, s - 86);
        c.fillStyle = '#334155';
        for (let y = 96; y < s; y += 16) { c.fillRect(8, y, s - 16, 4); }
      });

      // Tile 4: Art Deco Ribbed Facade with Green/Cream Trim
      drawTile(4, (c, e, s) => {
        c.fillStyle = '#dce6dc'; c.fillRect(0, 0, s, s);
        c.fillStyle = '#4a7c66'; c.fillRect(0, 0, 22, s); c.fillRect(s - 22, 0, 22, s);
        c.fillStyle = '#1e293b'; c.fillRect(48, 36, 160, 82);
        c.fillStyle = '#f5f5f4'; c.fillRect(124, 36, 8, 82);
        e.fillStyle = '#fef08a'; e.fillRect(52, 40, 68, 74);
      });

      // Tile 5: Modern Glass / Aluminium Fin Curtain Wall
      drawTile(5, (c, e, s) => {
        c.fillStyle = '#1e3a5f'; c.fillRect(0, 0, s, s);
        for (let x = 0; x < s; x += 64) {
          c.fillStyle = '#64748b'; c.fillRect(x, 0, 8, s);
          c.fillStyle = '#38bdf8'; c.globalAlpha = 0.25; c.fillRect(x + 12, 12, 44, 108); c.globalAlpha = 1;
          e.fillStyle = '#bae6fd'; e.fillRect(x + 14, 16, 40, 96);
        }
        c.fillStyle = '#475569'; c.fillRect(0, 124, s, 12);
      });

      // Tile 6: Stone Compound Wall / Plinth
      drawTile(6, (c, _e, s) => {
        c.fillStyle = '#78716c'; c.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 32) {
          c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(0, y, s, 3);
        }
        c.fillStyle = '#d6d3d1'; c.fillRect(0, 0, s, 18);
      });

      // Tile 7: Marquee Shop Signboard (Kirana / Cafe / Pharmacy)
      drawTile(7, (c, e, s) => {
        c.fillStyle = '#0f172a'; c.fillRect(0, 0, s, s);
        c.fillStyle = '#f59e0b'; c.fillRect(12, 16, s - 24, s - 32);
        c.fillStyle = '#1e293b'; c.fillRect(20, 24, s - 40, s - 48);
        c.fillStyle = '#fef3c7'; c.fillRect(36, 70, s - 72, 24);
        c.fillRect(56, 118, s - 112, 18);
        e.fillStyle = '#fef3c7'; e.fillRect(28, 32, s - 56, s - 64);
      });

      this._atlasDiffuse = new THREE.CanvasTexture(diffCanvas);
      this._atlasDiffuse.colorSpace = THREE.SRGBColorSpace;
      this._atlasDiffuse.wrapS = THREE.ClampToEdgeWrapping;
      this._atlasDiffuse.wrapT = THREE.ClampToEdgeWrapping;
      this._atlasDiffuse.generateMipmaps = true;
      this._atlasDiffuse.needsUpdate = true;

      this._atlasEmissive = new THREE.CanvasTexture(emitCanvas);
      this._atlasEmissive.wrapS = THREE.ClampToEdgeWrapping;
      this._atlasEmissive.wrapT = THREE.ClampToEdgeWrapping;
      this._atlasEmissive.needsUpdate = true;

      this.acquirePersistent('facade_atlas_diffuse', 'texture', () => this._atlasDiffuse, size * size * 4);
      this.acquirePersistent('facade_atlas_emissive', 'texture', () => this._atlasEmissive, size * size * 4);

      return { map: this._atlasDiffuse, emissiveMap: this._atlasEmissive };
    }

    getStats() {
      let totalBytes = 0;
      let activeRefs = 0;
      for (const e of this.assets.values()) {
        totalBytes += e.byteEst || 0;
        if (e.refs > 0) activeRefs++;
      }
      return {
        tier: this.tier,
        budget: this.getBudget(),
        heapMb: this.getHeapUsageMb(),
        cachedResources: this.assets.size,
        activeRefs,
        warmChunks: this.warmChunks.size,
        estGpuMb: Math.round(totalBytes / (1024 * 1024) * 10) / 10
      };
    }
  }

  root.AssetPoolRegistry = AssetPoolRegistry;
  root.MEMORY_TIERS = MEMORY_TIERS;
  root.getAssetPoolRegistry = function () {
    if (!root._assetPoolRegistry) root._assetPoolRegistry = new AssetPoolRegistry();
    return root._assetPoolRegistry;
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { AssetPoolRegistry, MEMORY_TIERS };
  }
})(typeof self !== 'undefined' ? self : globalThis);
