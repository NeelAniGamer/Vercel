// ════════════════════════════════════════════════════════════════════════════════
// OPTIMIZED WORLD STREAMER — Instanced Rendering, Frustum Culling, LOD
// ════════════════════════════════════════════════════════════════════════════════

function mulberry32(seed) {
  return function() {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function chunkHash(cx, cz) {
  return cx * 73856093 ^ cz * 19349663;
}

class OptimizedCityChunk {
  constructor(cx, cz, size, game, options = {}) {
    this.cx = cx;
    this.cz = cz;
    this.size = size;
    this.game = game;
    this.worldX = cx * size;
    this.worldZ = cz * size;
    this.group = new THREE.Group();
    this.group.name = `chunk_${cx}_${cz}`;
    this.group.position.set(this.worldX, 0, this.worldZ);
    this.disposed = false;
    this.rng = mulberry32(Math.abs(chunkHash(cx, cz)));
    
    // Instanced mesh caches
    this.instancedMeshes = new Map(); // key -> { mesh, count, matrices, dummy }
    this.instanceData = new Map();    // key -> { positions, rotations, scales }
    
    // Bounding sphere for frustum culling
    this.bounds = new THREE.Sphere(
      new THREE.Vector3(this.worldX + size/2, 0, this.worldZ + size/2),
      size * 0.75
    );
  }

  generate() {
    if (this.disposed) return;
    // 1. Prefer pre-placed deterministic blueprint chunk if available
    const lvId = this.game && this.game.mapCfg ? String(this.game.mapCfg.id) : null;
    const bp = lvId && window.PRECOMPILED_MAPS ? window.PRECOMPILED_MAPS[lvId] : null;
    const chunkKey = `${this.cx},${this.cz}`;
    if (bp && bp.chunks && bp.chunks[chunkKey]) {
      this._generateFromBlueprint(bp.chunks[chunkKey]);
      return;
    }

    const rng = this.rng;
    const distFromCenter = Math.hypot(this.cx, this.cz);
    const maxDist = 40;
    const density = Math.max(0.15, 1 - distFromCenter / maxDist);

    if (Math.abs(this.cx) <= 1 && Math.abs(this.cz) <= 1) {
      this.generateEmpty();
      return;
    }

    if (distFromCenter > maxDist * 0.8) {
      this.generateOutskirts(density);
      return;
    }

    if (distFromCenter < maxDist * 0.3) {
      this.generateDowntown(density);
      return;
    }

    this.generateSuburb(density);
  }

  _generateFromBlueprint(chunkData) {
    // Hydrate pre-placed, collision-checked trees & streetlights via InstancedMesh
    if (Array.isArray(chunkData.trees) && chunkData.trees.length) {
      const foliageKeys = WorldStreamer.ASSETS.foliage;
      if (foliageKeys.length) {
        chunkData.trees.forEach((t, idx) => {
          const folKey = foliageKeys[idx % foliageKeys.length];
          const lx = t.x - this.worldX;
          const lz = t.z - this.worldZ;
          const fol = this._spawnAsset(folKey, lx, lz, 0, t.scale || 1.0);
          if (fol) this._addToInstanced(fol, 'foliage');
        });
      }
    }
    if (Array.isArray(chunkData.streetlights) && chunkData.streetlights.length) {
      const propKeys = WorldStreamer.ASSETS.props;
      if (propKeys.length) {
        const lightKey = propKeys.find(k => k.includes('spotlight')) || propKeys[0];
        chunkData.streetlights.forEach(l => {
          const lx = l.x - this.worldX;
          const lz = l.z - this.worldZ;
          const prop = this._spawnAsset(lightKey, lx, lz, l.rotY || 0, 1.0);
          if (prop) this._addToInstanced(prop, 'prop');
        });
      }
    }
    this.game.scene.add(this.group);
  }

  generateEmpty() {
    this._generateTiles();
    this.game.scene.add(this.group);
  }

  generateDowntown(density) {
    this._generateTiles();
    this._generateBuildings(density, 0.3, true);
    this._generateProps(density, 0.4);
    this._generateFoliage(density, 0.6);
    this.game.scene.add(this.group);
  }

  generateSuburb(density) {
    this._generateTiles();
    this._generateBuildings(density, 0.6, false);
    this._generateProps(density, 0.6);
    this._generateFoliage(density, 0.4);
    this._generateParkedCars(density, 0.6);
    this._generateExtraFoliage(density, 0.7);
    this.game.scene.add(this.group);
  }

  generateOutskirts(density) {
    this._generateFoliage(density, 0.7);
    this._generateProps(density, 0.85);
    this.game.scene.add(this.group);
  }

  _generateTiles() {
    const tileKeys = WorldStreamer.ASSETS.tiles;
    if (tileKeys.length === 0 || !window.PRELOADED_MODELS) return;
    
    const key = tileKeys[Math.floor(this.rng() * tileKeys.length)];
    const model = window.PRELOADED_MODELS[key];
    if (!model) return;
    
    const tile = model.clone();
    tile.position.set(0, 0, 0);
    tile.rotation.y = Math.floor(this.rng() * 4) * (Math.PI / 2);
    this._optimizeMesh(tile);
    this.group.add(tile);
  }

  _generateBuildings(density, buildingProb, isDowntown) {
    const buildingKeys = WorldStreamer.ASSETS.buildings;
    if (buildingKeys.length === 0) return;
    
    if (this.rng() > buildingProb) return;
    
    const bldgKey = buildingKeys[Math.floor(this.rng() * buildingKeys.length)];
    const bldg = this._spawnAsset(bldgKey, 0, 0, Math.floor(this.rng() * 4) * (Math.PI / 2), 1.2);
    if (bldg) {
      this.game.obstacles.push(bldg);
      // Add to instanced buildings if suitable
      this._addToInstanced(bldg, 'building');
    }
  }

  _generateProps(density, propProb) {
    const propKeys = WorldStreamer.ASSETS.props;
    if (propKeys.length === 0 || this.rng() > propProb) return;
    
    const propKey = propKeys[Math.floor(this.rng() * propKeys.length)];
    const px = (this.rng() - 0.5) * 20;
    const pz = (this.rng() - 0.5) * 20;
    const prop = this._spawnAsset(propKey, px, pz, this.rng() * Math.PI, 1.0);
    if (prop) this._addToInstanced(prop, 'prop');
  }

  _generateFoliage(density, foliageProb) {
    const foliageKeys = WorldStreamer.ASSETS.foliage;
    if (foliageKeys.length === 0 || this.rng() > foliageProb) return;
    
    const folKey = foliageKeys[Math.floor(this.rng() * foliageKeys.length)];
    const fx = (this.rng() - 0.5) * 25;
    const fz = (this.rng() - 0.5) * 25;
    const fol = this._spawnAsset(folKey, fx, fz, 0, 1.0);
    if (fol) this._addToInstanced(fol, 'foliage');
  }

  _generateParkedCars(density, carProb) {
    const carKeys = WorldStreamer.ASSETS.cars;
    if (carKeys.length === 0 || this.rng() > carProb) return;
    
    const carKey = carKeys[Math.floor(this.rng() * carKeys.length)];
    const car = this._spawnAsset(carKey, 0, 0, Math.floor(this.rng() * 4) * (Math.PI / 2), 1.0);
    if (car) this._addToInstanced(car, 'prop');
  }

  _generateExtraFoliage(density, foliageProb) {
    const foliageKeys = WorldStreamer.ASSETS.foliage;
    if (foliageKeys.length === 0 || this.rng() > foliageProb) return;
    
    const folKey = foliageKeys[Math.floor(this.rng() * foliageKeys.length)];
    const fol = this._spawnAsset(folKey, 0, 0, 0, 1.0);
    if (fol) this._addToInstanced(fol, 'foliage');
  }

  _spawnAsset(key, x, z, ry, scale) {
    if (!window.PRELOADED_MODELS || !window.PRELOADED_MODELS[key]) return null;
    const source = window.PRELOADED_MODELS[key];
    const asset = source.clone();
    asset.position.set(x, 0, z);
    asset.rotation.y = ry;
    const s = scale * 4.5;
    asset.scale.set(s, s, s);
    
    this._optimizeMesh(asset);
    this.group.add(asset);
    return asset;
  }

  _optimizeMesh(object) {
    object.traverse(c => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
        c.frustumCulled = true;
        if (c.material) {
          // Use shared material instances
          c.material.metalness = 0.1;
          c.material.roughness = 0.8;
        }
      }
    });
  }

  _addToInstanced(object, type) {
    // For instanced rendering, we collect transform data
    // and create InstancedMesh at chunk finalization
    if (!this.instanceData.has(type)) {
      this.instanceData.set(type, { positions: [], rotations: [], scales: [], keys: [] });
    }
    const data = this.instanceData.get(type);
    data.positions.push(object.position.x, object.position.y, object.position.z);
    data.rotations.push(object.rotation.y);
    data.scales.push(object.scale.x);
    data.keys.push(object.uuid);
    
    // Remove individual mesh, will be rendered via InstancedMesh
    this.group.remove(object);
  }

  finalizeInstanced() {
    if (this._workerHydrated) return;
    // Group per (type + assetKey) instead of collapsing every asset to index 0,
    // and never mutate/dispose shared PRELOADED_MODELS geometries or materials.
    for (const [type, data] of this.instanceData) {
      if (data.positions.length === 0) continue;

      const byKey = new Map();
      const total = data.positions.length / 3;
      const list = WorldStreamer.ASSETS[type === 'building' ? 'buildings' : type === 'foliage' ? 'foliage' : 'props'] || [];
      const fallbackKey = list[0];

      for (let i = 0; i < total; i++) {
        const assetKey = data.assetKeys?.[i] || fallbackKey;
        if (!assetKey) continue;
        if (!byKey.has(assetKey)) byKey.set(assetKey, []);
        byKey.get(assetKey).push(i);
      }

      for (const [assetKey, indices] of byKey) {
        const sample = window.PRELOADED_MODELS?.[assetKey];
        if (!sample || !sample.geometry) continue;

        const count = indices.length;
        const geometry = sample.geometry;
        const material = sample.material;

        const instancedMesh = new THREE.InstancedMesh(geometry, material, count);
        instancedMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
        instancedMesh.frustumCulled = true;
        instancedMesh.castShadow = type === 'building';
        instancedMesh.receiveShadow = true;

        const dummy = new THREE.Object3D();
        for (let j = 0; j < count; j++) {
          const i = indices[j];
          dummy.position.set(data.positions[i * 3], data.positions[i * 3 + 1], data.positions[i * 3 + 2]);
          dummy.rotation.y = data.rotations[i];
          dummy.scale.setScalar(data.scales[i]);
          dummy.updateMatrix();
          instancedMesh.setMatrixAt(j, dummy.matrix);
        }
        instancedMesh.instanceMatrix.needsUpdate = true;

        this.group.add(instancedMesh);
        this.instancedMeshes.set(type + ':' + assetKey, { mesh: instancedMesh, count, shared: true });
      }
    }

    this.instanceData.clear();
  }

  hydrateFromWorkerPayload(payload) {
    if (this.disposed || !payload || !payload.data || !payload.count) return;
    this._workerHydrated = true;
    this._payload = payload;
    const isNight = !!(this.game && this.game.mapCfg && this.game.mapCfg.isNight);
    const reg = this.game && this.game.assetRegistry;
    const kit = (typeof window.VariationKit !== 'undefined')
      ? window.VariationKit.getSharedKit(THREE, reg, isNight)
      : null;
    const folKit = (typeof window.VariationKit !== 'undefined')
      ? window.VariationKit.createFoliagePrototypes(THREE, reg)
      : null;

    if (!kit || !folKit) return;

    const stride = payload.stride || 12;
    const buf = payload.data;
    const buckets = new Map();
    const pushBucket = (key, geo, mat, matrix, colorHex, castShadow) => {
      let b = buckets.get(key);
      if (!b) {
        b = { geo, mat, matrices: [], colors: [], castShadow };
        buckets.set(key, b);
      }
      b.matrices.push(matrix);
      b.colors.push(colorHex);
    };

    const dummy = new THREE.Object3D();
    for (let i = 0; i < payload.count; i++) {
      const o = i * stride;
      const kind = buf[o];
      const variant = Math.round(buf[o + 1]);
      const lx = buf[o + 2] - this.worldX;
      const ly = buf[o + 3];
      const lz = buf[o + 4] - this.worldZ;
      const rotY = buf[o + 5];
      const sx = buf[o + 6];
      const sy = buf[o + 7];
      const sz = buf[o + 8];
      const colorHex = buf[o + 9];

      if (kind === 0) {
        // Buildings mapped to varied shared UV-atlas geometries
        const geoMap = [kit.unitPlaster, kit.unitBrick, kit.unitDeco, kit.unitGlass, kit.unitDeco, kit.unitBrick];
        const bGeo = geoMap[variant % geoMap.length] || kit.unitPlaster;
        dummy.position.set(lx, ly + sy * 0.5 + 0.35, lz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        pushBucket('bldg_' + variant, bGeo, kit.atlasMat, dummy.matrix.clone(), colorHex, false);

        // Pitched terracotta roofs on bungalow/civic plots (variant 0, 2) vs parapet on towers
        if (variant === 0 || variant === 3) {
          dummy.position.set(lx, ly + sy + 1.55, lz);
          dummy.rotation.set(0, rotY + Math.PI * 0.25, 0);
          dummy.scale.set(Math.max(sx, sz) * 1.08, 2.4, Math.max(sx, sz) * 1.08);
          dummy.updateMatrix();
          pushBucket('roof_clay', kit.unitRoof, kit.atlasMat, dummy.matrix.clone(), 0xffffff, false);
        } else {
          dummy.position.set(lx, ly + sy + 0.52, lz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(sx + 0.5, 0.38, sz + 0.5);
          dummy.updateMatrix();
          pushBucket('parapet', kit.unitStone, kit.atlasMat, dummy.matrix.clone(), 0x94a3b8, false);
        }
      } else if (kind === 1) {
        // Diverse urban trees & shrubs
        const treeH = variant === 3 ? 0.6 * sy : 3.2 * sy;
        if (variant !== 3) {
          dummy.position.set(lx, 1.8 * sy, lz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(sx * 0.9, sy, sz * 0.9);
          dummy.updateMatrix();
          pushBucket('trunk', folKit.trunkGeo, folKit.mTrunk, dummy.matrix.clone(), 0x5c4033, false);
        }
        const canGeo = variant === 1 ? folKit.canopyPalm : variant === 2 ? folKit.canopyGulmohar : variant === 3 ? folKit.canopyShrub : folKit.canopyBanyan;
        const canMat = variant === 1 ? folKit.mPalm : variant === 2 ? folKit.mGulmohar : folKit.mBanyan;
        dummy.position.set(lx, treeH + 0.8 * sy, lz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sx, sy * (variant === 1 ? 0.75 : 1.0), sz);
        dummy.updateMatrix();
        pushBucket('fol_' + variant, canGeo, canMat, dummy.matrix.clone(), 0xffffff, false);
      } else if (kind === 2) {
        // Sidewalk street props (benches/bollards/bins)
        dummy.position.set(lx, 0.45, lz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(variant === 0 ? 1.8 : 0.65, variant === 2 ? 0.9 : 0.6, 0.7);
        dummy.updateMatrix();
        pushBucket('prop_' + variant, kit.unitStone, kit.atlasMat, dummy.matrix.clone(), colorHex, false);
      }
    }

    for (const [bKey, b] of buckets) {
      const cnt = b.matrices.length;
      if (!cnt) continue;
      const im = new THREE.InstancedMesh(b.geo, b.mat, cnt);
      im.frustumCulled = true;
      im.castShadow = !!b.castShadow;
      im.receiveShadow = true;
      for (let i = 0; i < cnt; i++) {
        im.setMatrixAt(i, b.matrices[i]);
      }
      im.instanceMatrix.needsUpdate = true;
      this.group.add(im);
      this.instancedMeshes.set(bKey, { mesh: im, count: cnt, shared: true });
    }

    if (this.game && this.game.scene && !this.group.parent) {
      this.game.scene.add(this.group);
    }
  }

  updateVisibility(camera) {
    if (this.disposed) return;
    
    // Frustum culling at chunk level
    if (window.Optimization && window.Optimization.config.enableFrustumCulling) {
      const frustum = window.Optimization.frustum;
      if (!frustum.intersectsSphere(this.bounds)) {
        this.group.visible = false;
        return;
      }
    }
    this.group.visible = true;
    
    // Update instanced mesh visibility per instance if needed
    for (const [type, inst] of this.instancedMeshes) {
      // Could implement per-instance culling here
      inst.mesh.visible = true;
    }
  }

  dispose() {
    this.disposed = true;
    if (this.game && this.game.scene) {
      this.game.scene.remove(this.group);
    }

    // Preserve compact layout in warm LRU cache & NEVER dispose shared pooled geometries/materials
    if (this._payload && this.game && this.game.assetRegistry) {
      this.game.assetRegistry.cacheWarmChunk(this.cx + ',' + this.cz, this._payload);
    }

    for (const [, inst] of this.instancedMeshes) {
      if (typeof inst.mesh.dispose === 'function') {
        inst.mesh.dispose();
      }
      if (!inst.shared) {
        if (inst.mesh.geometry && typeof inst.mesh.geometry.dispose === 'function') inst.mesh.geometry.dispose();
        if (inst.mesh.material && typeof inst.mesh.material.dispose === 'function') inst.mesh.material.dispose();
      }
    }
    this.instancedMeshes.clear();
    this.instanceData.clear();
  }
}

class OptimizedWorldStreamer {
  constructor(game, options = {}) {
    this.game = game;
    this.chunkSize = options.chunkSize || 48;
    this.renderDistance = options.renderDistance || 4;
    this.bufferDistance = options.bufferDistance || 6;
    this.loadedChunks = new Map(); // chunkKey -> OptimizedCityChunk
    this._inFlight = new Set();
    this.lastCenterX = null;
    this.lastCenterZ = null;
    this.updateInterval = 0.25;
    this.timeSinceUpdate = 0;
    this.maxChunksPerFrame = options.maxChunksPerFrame || 2;
    this.flatRoads = options.flatRoads || null;
    this.mapSeed = options.mapSeed || 1337;
    this.density = options.density || 1.0;
    this.useVariationKit = options.useVariationKit !== false;
    this._enabled = true;
  }

  update(playerPos, dt) {
    if (!this._enabled || !playerPos) return;
    if (!this.useVariationKit && !window.PRELOADED_MODELS) return;

    this.timeSinceUpdate += dt;
    if (this.timeSinceUpdate < this.updateInterval) return;
    this.timeSinceUpdate = 0;

    // Predictive trajectory focus (velocity + turn rate lookahead)
    let predX = playerPos.x;
    let predZ = playerPos.z;
    if (this.game && this.game.player) {
      const yaw = this.game.player.rotation ? this.game.player.rotation.y : 0;
      const yawRate = this.game._yawRate || 0;
      const speedMs = window.TrafficUnits
        ? window.TrafficUnits.playerSpeedToMs(this.game.speed || 0)
        : (this.game.speed || 0) * 30;
      if (window.PredictionSystem && typeof window.PredictionSystem.predictStreamingFocus === 'function') {
        const pred = window.PredictionSystem.predictStreamingFocus(playerPos, yaw, yawRate, speedMs);
        predX = pred.x;
        predZ = pred.z;
      }
    }

    const cx = Math.floor(predX / this.chunkSize);
    const cz = Math.floor(predZ / this.chunkSize);
    const curCx = Math.floor(playerPos.x / this.chunkSize);
    const curCz = Math.floor(playerPos.z / this.chunkSize);

    const reg = this.game && this.game.assetRegistry;
    const budget = reg ? reg.getBudget() : { maxActiveChunks: 49 };
    const maxChunks = budget.maxActiveChunks || 49;
    const rDist = Math.min(this.renderDistance, maxChunks <= 25 ? 2 : maxChunks <= 49 ? 3 : 4);

    const needed = new Set();
    const toLoad = [];
    const rDistSq = rDist * rDist;
    for (let dx = -rDist; dx <= rDist; dx++) {
      for (let dz = -rDist; dz <= rDist; dz++) {
        if (dx * dx + dz * dz > rDistSq) continue;
        const tx = cx + dx;
        const tz = cz + dz;
        const key = `${tx},${tz}`;
        needed.add(key);
        if (!this.loadedChunks.has(key) && !this._inFlight.has(key)) {
          toLoad.push([tx, tz]);
        }
      }
    }

    this.lastCenterX = cx;
    this.lastCenterZ = cz;

    // Sort closest to prediction anchor first
    toLoad.sort((a, b) => {
      const da = (a[0] - cx) * (a[0] - cx) + (a[1] - cz) * (a[1] - cz);
      const db = (b[0] - cx) * (b[0] - cx) + (b[1] - cz) * (b[1] - cz);
      return da - db;
    });

    let queued = 0;
    for (const [lx, lz] of toLoad) {
      if (queued >= this.maxChunksPerFrame) break;
      this._loadChunk(lx, lz);
      queued++;
    }

    // Evict chunks outside bufferDistance OR enforce strict LRU ceiling on RAM
    for (const [key] of this.loadedChunks) {
      if (!needed.has(key)) {
        const [kx, kz] = key.split(',').map(Number);
        const dCur = Math.max(Math.abs(kx - curCx), Math.abs(kz - curCz));
        if (dCur > this.bufferDistance) {
          this._unloadChunk(key);
        }
      }
    }

    if (this.loadedChunks.size > maxChunks) {
      const entries = Array.from(this.loadedChunks.entries()).sort((a, b) => {
        const da = Math.hypot(a[1].cx - curCx, a[1].cz - curCz);
        const db = Math.hypot(b[1].cx - curCx, b[1].cz - curCz);
        return db - da; // Furthest behind/away first
      });
      const excess = this.loadedChunks.size - maxChunks;
      for (let i = 0; i < excess; i++) {
        this._unloadChunk(entries[i][0]);
      }
    }
  }

  _loadChunk(cx, cz) {
    const key = `${cx},${cz}`;
    if (this.loadedChunks.has(key) || this._inFlight.has(key)) return;

    if (this.useVariationKit && typeof window.VariationKit !== 'undefined') {
      const reg = this.game && this.game.assetRegistry;
      const warm = reg ? reg.takeWarmChunk(key) : null;
      if (warm) {
        const chunk = new OptimizedCityChunk(cx, cz, this.chunkSize, this.game);
        chunk.hydrateFromWorkerPayload(warm);
        this.loadedChunks.set(key, chunk);
        return;
      }

      const pool = this.game && this.game.workerPool;
      const req = { cx, cz, chunkSize: this.chunkSize, mapSeed: this.mapSeed, density: this.density, flatRoads: this.flatRoads };
      if (pool && pool.dispatchWorld) {
        this._inFlight.add(key);
        pool.dispatchWorld('generateChunk', req)
          .then(payload => {
            this._inFlight.delete(key);
            if (!this._enabled || this.loadedChunks.has(key)) return;
            const chunk = new OptimizedCityChunk(cx, cz, this.chunkSize, this.game);
            chunk.hydrateFromWorkerPayload(payload);
            this.loadedChunks.set(key, chunk);
          })
          .catch(() => { this._inFlight.delete(key); });
        return;
      }
    }

    // Legacy GLB fallback (useLowPolyCity)
    const chunk = new OptimizedCityChunk(cx, cz, this.chunkSize, this.game);
    chunk.generate();
    chunk.finalizeInstanced();
    this.loadedChunks.set(key, chunk);
  }

  _unloadChunk(key) {
    const chunk = this.loadedChunks.get(key);
    if (!chunk) return;
    chunk.dispose();
    this.loadedChunks.delete(key);
  }

  updateVisibility(camera) {
    for (const [, chunk] of this.loadedChunks) {
      chunk.updateVisibility(camera);
    }
  }

  reset() {
    for (const [, chunk] of this.loadedChunks) {
      chunk.dispose();
    }
    this.loadedChunks.clear();
    this.lastCenterX = null;
    this.lastCenterZ = null;
    this.timeSinceUpdate = 0;
  }

  getStats() {
    let objects = 0, buildings = 0, instances = 0;
    for (const [, chunk] of this.loadedChunks) {
      for (const [, inst] of chunk.instancedMeshes) {
        instances += inst.count;
      }
    }
    return {
      chunks: this.loadedChunks.size,
      objects,
      buildings,
      instances,
      renderDistance: this.renderDistance,
      bufferDistance: this.bufferDistance,
    };
  }
}

// Backward compatibility
window.WorldStreamer = OptimizedWorldStreamer;
window.CityChunk = OptimizedCityChunk;