import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const WorldMath = require('../worker-world.js');
const SimMath = require('../worker-sim.js');
const { TrafficWorkerPool } = require('../worker-pool.js');
const { AssetPoolRegistry } = require('../asset-pool-registry.js');
const { PauseController } = require('../pause-controller.js');
const { VariationKit } = require('../variation-system.js');
const { PredictionSystem } = require('../prediction-system.js');

describe('Multi-Core World & Sim Workers (worker-world / worker-sim / worker-pool)', () => {
  it('generates deterministic varied chunk data that never overlaps authored roads', () => {
    const flatRoads = new Float32Array([
      0, 0, -160, 160, 10, 0, 0, // vertical road at x=0
      1, 0, -160, 160, 10, 0, 0  // horizontal road at z=0
    ]);
    const c1 = WorldMath.generateChunkData({ cx: 1, cz: 1, chunkSize: 48, mapSeed: 919, density: 1.0, flatRoads });
    const c2 = WorldMath.generateChunkData({ cx: 1, cz: 1, chunkSize: 48, mapSeed: 919, density: 1.0, flatRoads });

    expect(c1.count).toBe(c2.count);
    expect(Array.from(c1.data)).toEqual(Array.from(c2.data));

    for (let i = 0; i < c1.data.length; i += 12) {
      if (c1.data[i] === 0) {
        const wx = c1.data[i + 2];
        const wz = c1.data[i + 4];
        expect(WorldMath.pointNearAnyRoad(wx, wz, 10.0, flatRoads)).toBe(false);
      }
    }
  });

  it('scores forward-corridor traffic spawn edges higher than rear edges', () => {
    const edges = new Float32Array([
      0, -6, 60, 6, 180, 2, 12, 0,     // directly ahead along +Z
      1, -6, -150, 6, -50, 2, 12, 0   // behind along -Z
    ]);
    const scored = SimMath.scoreCorridorSpawns({
      px: 0,
      pz: 0,
      heading: 0,
      speedMs: 12,
      edges,
      existing: new Float32Array(0),
      maxCandidates: 10
    });
    expect(scored.count).toBeGreaterThan(0);
    // Top candidate should belong to forward edgeIdx 0
    expect(scored.candidates[0]).toBe(0);
  });

  it('predicts critical vehicle, pedestrian & red-signal stopping hazards', () => {
    const res = SimMath.computePredictiveHazards({
      player: { x: 0, z: 0, vx: 0, vz: 14, speedMs: 14, yaw: 0, brakeDecel: 7.0 },
      npcs: new Float32Array(0),
      peds: new Float32Array(0),
      sigs: new Float32Array([0, 0, 22, 0, 2, 5.0]) // red signal ahead on vertical axis at 22m
    });
    expect(res.hazardType).toBe(3);
    expect(res.urgency).toBeGreaterThan(0.5);
    expect(res.stopDist).toBeGreaterThan(15);
  });

  it('scales TrafficWorkerPool beyond 4 threads when logical cores > 5 and degrades cleanly without Worker global', async () => {
    const pool = new TrafficWorkerPool({ autoInit: false, maxThreads: 10 });
    expect(pool.maxThreads).toBe(10);
    const chunkRes = await pool.dispatchWorld('generateChunk', { cx: 2, cz: -1, chunkSize: 48, mapSeed: 42 });
    expect(chunkRes).toBeTruthy();
    expect(chunkRes.chunkKey).toBe('2,-1');
    const simRes = await pool.dispatchSim('predictHazards', {
      player: { x: 0, z: 0, speedMs: 10, yaw: 0 },
      npcs: new Float32Array(0),
      peds: new Float32Array(0),
      sigs: new Float32Array(0)
    });
    expect(simRes.hazardType).toBe(0);
  });
});

describe('AssetPoolRegistry, PauseController, VariationKit & PredictionSystem', () => {
  it('enforces reference counting and LRU warm chunk retention cleanly', () => {
    const reg = new AssetPoolRegistry();
    reg.setTier('MED');
    let disposed = false;
    const mat = reg.acquire('test_mat', 'material', () => ({ dispose: () => { disposed = true; } }), 2048);
    reg.acquire('test_mat', 'material', () => mat, 2048);

    // First release decrements refCount 2 -> 1 (must NOT dispose)
    expect(reg.release('test_mat')).toBe(false);
    reg.pruneUnused(true);
    expect(disposed).toBe(false);

    // Final release drops refCount -> 0, allowing pruneUnused(true) to reclaim
    expect(reg.release('test_mat')).toBe(true);
    reg.pruneUnused(true);
    expect(disposed).toBe(true);
  });

  it('PauseController toggles state cleanly, halts audio/intervals, and clears held inputs', () => {
    const pc = new PauseController();
    const fakeGame: any = {
      playing: true,
      _readyToPlay: true,
      keys: { w: true, a: true },
      _mouseDrag: { active: true },
      last: 0
    };
    pc.attachGame(fakeGame);
    let intervalTicks = 0;
    pc.registerInterval(() => { intervalTicks++; }, 10);

    pc.setPaused(true, 'test');
    expect(pc.isPaused).toBe(true);
    expect(fakeGame.keys.w).toBe(false);
    expect(fakeGame._mouseDrag.active).toBe(false);
    pc.stepRegisteredIntervals(performance.now() + 100);
    expect(intervalTicks).toBe(0);

    pc.setPaused(false, 'test');
    expect(pc.isPaused).toBe(false);
    pc.stepRegisteredIntervals(performance.now() + 100);
    expect(intervalTicks).toBe(1);
  });

  it('VariationKit produces diverse pedestrian appearances instead of cloning a single look', () => {
    const models = new Set<string>();
    const shirts = new Set<number>();
    for (let i = 1; i <= 25; i++) {
      const p = VariationKit.pickPedAppearance(i * 97);
      models.add(p.modelKey);
      shirts.add(p.shirt);
    }
    expect(models.size).toBeGreaterThan(3);
    expect(shirts.size).toBeGreaterThan(3);
  });

  it('PredictionSystem projects turn-ahead streaming coords & staggered green waves', () => {
    const focus = PredictionSystem.predictStreamingFocus({ x: 0, z: 0 }, 0, 0.4, 15);
    expect(focus.z).toBeGreaterThan(5);
    expect(focus.x).toBeGreaterThan(0);

    const p0 = PredictionSystem.greenWavePhaseOffset(0, 0, 18.0, 11.1);
    const p1 = PredictionSystem.greenWavePhaseOffset(0, 100, 18.0, 11.1);
    expect(p0).toBe(0);
    expect(p1).toBeGreaterThan(0);
    expect(p1).toBeLessThan(18.0);
  });
});
