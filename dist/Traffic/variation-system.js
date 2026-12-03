/**
 * variation-system.js — Seeded Architectural, Foliage, Streetscape & Pedestrian Variation Kit
 * Replaces plain untextured rectangular slabs & cloned NPCs with deterministic Mumbai motifs
 * backed by AssetPoolRegistry's shared 1024px facade atlas & ref-counted InstancedMesh buffers.
 */
(function (root) {
  'use strict';

  const BUILDING_PALETTES = [
    { wall: 0xf4e4d7, trim: 0x6b705c, roof: 0x9b3c28, accent: 0xd97706 }, // Colony Peach & Terracotta
    { wall: 0xd9e4dd, trim: 0x3d5a58, roof: 0x7c2d12, accent: 0x15803d }, // Heritage Art Deco Mint
    { wall: 0xe6ccb2, trim: 0x5c4033, roof: 0x8b4513, accent: 0xb45309 }, // Sandstone Colonial
    { wall: 0xe2e8f0, trim: 0x334155, roof: 0x475569, accent: 0x0284c7 }, // Modern Marine Slate
    { wall: 0xfef3c7, trim: 0x78350f, roof: 0x991b1b, accent: 0xca8a04 }, // Bandra Cream & Rust
    { wall: 0xdbeafe, trim: 0x1e3a8a, roof: 0x475569, accent: 0x2563eb }  // Coastal Pastel Blue
  ];

  const PED_OUTFITS = [
    { shirt: 0x2563eb, pants: 0x1e293b, skin: 0xd49a6a, style: 'commuter' },
    { shirt: 0xec4899, pants: 0x312e81, skin: 0xc68652, style: 'casual' },
    { shirt: 0xf59e0b, pants: 0x334155, skin: 0xb97848, style: 'kurta' },
    { shirt: 0x0d9488, pants: 0x1f2937, skin: 0xdfb184, style: 'student' },
    { shirt: 0xef4444, pants: 0x3f3f46, skin: 0xc58c58, style: 'vendor' },
    { shirt: 0xf8fafc, pants: 0x1e3a8a, skin: 0xd29763, style: 'office' },
    { shirt: 0x7c3aed, pants: 0x18181b, skin: 0xb07244, style: 'evening' },
    { shirt: 0x0284c7, pants: 0x475569, skin: 0xe0b48a, style: 'shopper' }
  ];

  function seededRand(seed) {
    let a = (seed | 0) ^ 0x9e3779b9;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mapTileUVs(geo, tileIndex) {
    if (!geo || !geo.attributes || !geo.attributes.uv) return geo;
    const col = tileIndex % 4;
    const row = Math.floor(tileIndex / 4);
    const u0 = col * 0.25 + 0.004;
    const u1 = (col + 1) * 0.25 - 0.004;
    const vTop = 1.0 - row * 0.25 - 0.004;
    const vBot = 1.0 - (row + 1) * 0.25 + 0.004;
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      uv.setXY(i, u0 + u * (u1 - u0), vBot + v * (vTop - vBot));
    }
    uv.needsUpdate = true;
    return geo;
  }

  class VariationKit {
    static pickPalette(seed) {
      const idx = Math.abs(seed | 0) % BUILDING_PALETTES.length;
      return BUILDING_PALETTES[idx];
    }

    static pickPedAppearance(seed, requestedVariant) {
      const rng = seededRand((seed | 0) || 1);
      const idx = Math.floor(rng() * PED_OUTFITS.length);
      const base = PED_OUTFITS[idx];
      const maleKeys = ['char_m_a', 'char_m_b', 'char_m_c', 'char_m_d', 'char_m_e', 'char_m_f'];
      const femaleKeys = ['char_f_a', 'char_f_b', 'char_f_c', 'char_f_d', 'char_f_e', 'char_f_f'];
      const isFemale = rng() < 0.48;
      const pool = isFemale ? femaleKeys : maleKeys;
      return {
        gender: isFemale ? 'female' : 'male',
        modelKey: pool[Math.floor(rng() * pool.length)],
        shirt: base.shirt,
        pants: base.pants,
        skin: base.skin,
        style: base.style,
        scale: requestedVariant === 'child' ? 0.58 : (0.70 + rng() * 0.14),
        speedFactor: 0.85 + rng() * 0.42
      };
    }

    /**
     * Returns shared cached atlas-mapped BoxGeometry/ConeGeometry & MeshLambertMaterial
     * backed by AssetPoolRegistry (never re-allocates CanvasTextures per house).
     */
    static getSharedKit(THREE, registry, isNight = false) {
      const reg = registry || (typeof root.getAssetPoolRegistry === 'function' ? root.getAssetPoolRegistry() : null);
      const atlas = reg ? reg.getSharedFacadeAtlas(THREE) : null;

      const matKey = isNight ? 'vk_atlas_mat_night' : 'vk_atlas_mat_day';
      const acquireMat = () => {
        if (atlas && atlas.map) {
          return new THREE.MeshLambertMaterial({
            map: atlas.map,
            emissive: isNight ? new THREE.Color(0xffdfa8) : new THREE.Color(0x000000),
            emissiveMap: isNight ? atlas.emissiveMap : null,
            emissiveIntensity: isNight ? 0.78 : 0.0
          });
        }
        return new THREE.MeshLambertMaterial({ color: 0xe7dfd3 });
      };

      const atlasMat = reg ? reg.acquirePersistent(matKey, 'material', acquireMat, 8192) : acquireMat();

      const getBoxGeo = (tileIdx) => {
        const key = 'vk_box_tile_' + tileIdx;
        const make = () => mapTileUVs(new THREE.BoxGeometry(1, 1, 1), tileIdx);
        return reg ? reg.acquirePersistent(key, 'geometry', make, 2048) : make();
      };

      const getRoofGeo = () => {
        const key = 'vk_roof_cone_tile_2';
        const make = () => mapTileUVs(new THREE.ConeGeometry(0.76, 1, 4), 2);
        return reg ? reg.acquirePersistent(key, 'geometry', make, 2048) : make();
      };

      return {
        atlasMat,
        unitPlaster: getBoxGeo(0),
        unitBrick: getBoxGeo(1),
        unitAwning: getBoxGeo(3),
        unitDeco: getBoxGeo(4),
        unitGlass: getBoxGeo(5),
        unitStone: getBoxGeo(6),
        unitSign: getBoxGeo(7),
        unitRoof: getRoofGeo()
      };
    }

    /**
     * Builds a rich multi-part detailed plot building (Colony Bungalow, Heritage Chawl, Shopfront, Apartment)
     * replacing flat rectangular boxes in `_buildPlotBuildings` and hero lots.
     */
    static buildDetailedBuilding(THREE, opts, registry, isNight = false) {
      const kit = this.getSharedKit(THREE, registry, isNight);
      const w = opts.w || 12;
      const d = opts.d || 10;
      const kind = opts.kind || 'house';
      const seed = Math.round((opts.x || 0) * 13 + (opts.z || 0) * 31);
      const pal = this.pickPalette(seed);

      const g = new THREE.Group();
      const wallCol = opts.color !== undefined ? opts.color : pal.wall;
      const acq = (k, fn) => registry ? registry.acquirePersistent(k, 'material', fn, 512) : fn();
      const mWallSolid = acq('vk_wall_' + wallCol.toString(16), () => new THREE.MeshLambertMaterial({ color: wallCol }));
      const mTrim = acq('vk_trim_' + pal.trim.toString(16), () => new THREE.MeshLambertMaterial({ color: pal.trim }));
      const mTank = acq('vk_tank_blue', () => new THREE.MeshLambertMaterial({ color: 0x1d4ed8 }));
      const mMetal = acq('vk_metal_rail', () => new THREE.MeshLambertMaterial({ color: 0x334155 }));

      // 1. Stone Compound Plinth (lifts ground floor cleanly off terrain, stops floating edges)
      const plinth = new THREE.Mesh(kit.unitStone, kit.atlasMat);
      plinth.scale.set(w + 0.8, 0.45, d + 0.8);
      plinth.position.y = 0.225;
      plinth.receiveShadow = true;
      g.add(plinth);

      if (kind === 'house') {
        const h = opts.h || 4.8;
        // Main textured bungalow core
        const tileGeo = (seed % 2 === 0) ? kit.unitPlaster : kit.unitBrick;
        const body = new THREE.Mesh(tileGeo, kit.atlasMat);
        body.scale.set(w, h, d);
        body.position.y = 0.45 + h / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // Front veranda porch & flanking entry columns
        const porch = new THREE.Mesh(kit.unitStone, mTrim);
        porch.scale.set(w * 0.44, 0.22, 2.0);
        porch.position.set(0, 0.45 + 2.75, d / 2 + 0.9);
        g.add(porch);

        const colGeo = registry
          ? registry.acquirePersistent('vk_porch_col', 'geometry', () => new THREE.CylinderGeometry(0.14, 0.16, 2.75, 8), 512)
          : new THREE.CylinderGeometry(0.14, 0.16, 2.75, 8);
        [-w * 0.19, w * 0.19].forEach(cx => {
          const pillar = new THREE.Mesh(colGeo, mTrim);
          pillar.position.set(cx, 0.45 + 1.375, d / 2 + 1.7);
          g.add(pillar);
        });

        // Stepped eaves cornice + Mangalore tile pitched roof
        const eave = new THREE.Mesh(kit.unitStone, mTrim);
        eave.scale.set(w + 0.9, 0.24, d + 0.9);
        eave.position.y = 0.45 + h + 0.1;
        g.add(eave);

        const roof = new THREE.Mesh(kit.unitRoof, kit.atlasMat);
        const rRad = Math.max(w, d) * 1.12;
        roof.scale.set(rRad, 2.6, rRad);
        roof.position.y = 0.45 + h + 1.45;
        roof.rotation.y = Math.PI * 0.25;
        roof.castShadow = true;
        g.add(roof);

        // Perimeter dwarf compound wall + gate pillars
        const fenceH = 0.95;
        const fLeft = new THREE.Mesh(kit.unitStone, kit.atlasMat);
        fLeft.scale.set(w * 0.34, fenceH, 0.28);
        fLeft.position.set(-w * 0.36, fenceH / 2, d / 2 + 2.5);
        const fRight = new THREE.Mesh(kit.unitStone, kit.atlasMat);
        fRight.scale.set(w * 0.34, fenceH, 0.28);
        fRight.position.set(w * 0.36, fenceH / 2, d / 2 + 2.5);
        g.add(fLeft, fRight);
      } else if (kind === 'shop') {
        const h = opts.h || 5.4;
        const body = new THREE.Mesh(kit.unitDeco, kit.atlasMat);
        body.scale.set(w, h, d);
        body.position.y = 0.45 + h / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // Striped bazaar awning projecting over footpath
        const awn = new THREE.Mesh(kit.unitAwning, kit.atlasMat);
        awn.scale.set(w * 0.94, 0.22, 2.3);
        awn.position.set(0, 3.65, d / 2 + 1.05);
        awn.rotation.x = 0.22;
        awn.castShadow = true;
        g.add(awn);

        // Parapet crown & marquee signboard
        const parapet = new THREE.Mesh(kit.unitStone, mTrim);
        parapet.scale.set(w + 0.5, 0.55, d + 0.5);
        parapet.position.y = 0.45 + h + 0.25;
        g.add(parapet);

        if (!opts.text) {
          const sign = new THREE.Mesh(kit.unitSign, kit.atlasMat);
          sign.scale.set(w * 0.72, 1.35, 0.24);
          sign.position.set(0, 4.95, d / 2 + 0.16);
          g.add(sign);
        }
      } else {
        // Multi-storey Heritage Chawl / Art Deco / Modern Tower
        const h = opts.h || 18;
        const floors = Math.max(2, Math.floor(h / 3.4));
        const bodyGeo = (seed % 3 === 0) ? kit.unitGlass : (seed % 3 === 1 ? kit.unitDeco : kit.unitPlaster);
        const body = new THREE.Mesh(bodyGeo, kit.atlasMat);
        body.scale.set(w, h, d);
        body.position.y = 0.45 + h / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // Ground-floor awning / arcade band
        const skirt = new THREE.Mesh(kit.unitStone, mTrim);
        skirt.scale.set(w + 0.5, 0.35, d + 0.5);
        skirt.position.y = 3.75;
        g.add(skirt);

        // Staggered cantilevered balconies & rain-shield chajjas on upper floors
        const bCols = Math.max(1, Math.floor(w / 4.2));
        for (let f = 1; f < floors; f++) {
          const by = 0.45 + f * 3.35 + 0.6;
          for (let c = 0; c < bCols; c++) {
            if ((f + c + seed) % 2 !== 0) continue;
            const bx = -w * 0.32 + c * ((w * 0.64) / Math.max(1, bCols - 1));
            const slab = new THREE.Mesh(kit.unitStone, mWallSolid);
            slab.scale.set(2.4, 0.18, 0.95);
            slab.position.set(bCols === 1 ? 0 : bx, by, d / 2 + 0.45);
            const rail = new THREE.Mesh(kit.unitStone, mMetal);
            rail.scale.set(2.4, 0.62, 0.06);
            rail.position.set(bCols === 1 ? 0 : bx, by + 0.36, d / 2 + 0.89);
            g.add(slab, rail);
          }
        }

        // Parapet roof + water tank + stairwell bulkhead
        const roof = new THREE.Mesh(kit.unitStone, mTrim);
        roof.scale.set(w + 0.6, 0.5, d + 0.6);
        roof.position.y = 0.45 + h + 0.25;
        g.add(roof);

        const tankGeo = registry
          ? registry.acquirePersistent('vk_water_tank', 'geometry', () => new THREE.CylinderGeometry(0.7, 0.7, 1.25, 10), 512)
          : new THREE.CylinderGeometry(0.7, 0.7, 1.25, 10);
        const tank = new THREE.Mesh(tankGeo, mTank);
        tank.position.set(-w * 0.25, 0.45 + h + 1.05, -d * 0.2);
        const penthouse = new THREE.Mesh(kit.unitPlaster, mWallSolid);
        penthouse.scale.set(Math.min(4.2, w * 0.35), 2.1, Math.min(4.0, d * 0.35));
        penthouse.position.set(w * 0.2, 0.45 + h + 1.5, 0);
        g.add(tank, penthouse);
      }

      return g;
    }

    /**
     * Pooled multi-variant instanced city foliage + building geometries for WorldStreamer.
     */
    static createFoliagePrototypes(THREE, registry) {
      const reg = registry || (typeof root.getAssetPoolRegistry === 'function' ? root.getAssetPoolRegistry() : null);
      const acG = (k, fn) => reg ? reg.acquirePersistent(k, 'geometry', fn, 1024) : fn();
      const acM = (k, fn) => reg ? reg.acquirePersistent(k, 'material', fn, 512) : fn();

      return {
        canopyBanyan: acG('fol_banyan_geo', () => new THREE.DodecahedronGeometry(2.2, 1)),
        canopyPalm: acG('fol_palm_geo', () => new THREE.ConeGeometry(2.0, 1.6, 6)),
        canopyGulmohar: acG('fol_gulmohar_geo', () => new THREE.IcosahedronGeometry(1.9, 1)),
        canopyShrub: acG('fol_shrub_geo', () => new THREE.DodecahedronGeometry(0.85, 0)),
        trunkGeo: acG('fol_trunk_geo', () => new THREE.CylinderGeometry(0.22, 0.34, 3.6, 7)),
        mBanyan: acM('fol_mat_banyan', () => new THREE.MeshLambertMaterial({ color: 0x2d6a4f })),
        mPalm: acM('fol_mat_palm', () => new THREE.MeshLambertMaterial({ color: 0x40916c })),
        mGulmohar: acM('fol_mat_gulmohar', () => new THREE.MeshLambertMaterial({ color: 0x52b788 })),
        mTrunk: acM('fol_mat_trunk', () => new THREE.MeshLambertMaterial({ color: 0x5c4033 }))
      };
    }
  }

  root.VariationKit = VariationKit;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { VariationKit, BUILDING_PALETTES, PED_OUTFITS };
  }
})(typeof self !== 'undefined' ? self : globalThis);
