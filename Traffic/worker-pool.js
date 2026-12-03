/**
 * worker-pool.js — Full-CPU Multi-Core Web Worker Orchestrator
 * Uses up to all available logical cores (`hardwareConcurrency - 1`, or full `hardwareConcurrency`
 * via Engine Settings override) with clean main-thread synchronous/fallback support.
 */
(function (root) {
  'use strict';

  class TrafficWorkerPool {
    constructor(options = {}) {
      const navCores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : 4;
      this.hwCores = Math.max(1, navCores);
      this.maxThreads = options.maxThreads || (this.hwCores <= 2 ? 1 : Math.max(2, this.hwCores - 1));
      this.maxPending = options.maxPending || 128;

      this.worldWorkers = [];
      this.simWorkers = [];
      this._worldCursor = 0;
      this._simCursor = 0;
      this._jobSeq = 1;
      this._pending = new Map();
      this._workersEnabled = false;

      this.stats = {
        hwCores: this.hwCores,
        activeThreads: 0,
        worldThreads: 0,
        simThreads: 0,
        completedJobs: 0,
        fallbackJobs: 0,
        avgLatencyMs: 0,
        lastWorkerMs: 0
      };

      if (options.autoInit !== false) {
        this.init(this.maxThreads);
      }
    }

    init(threadCount) {
      this.terminateAll();
      const target = Math.max(1, Math.min(this.hwCores, threadCount || this.maxThreads));
      this.maxThreads = target;

      const canWorker = typeof Worker === 'function' &&
        (typeof window === 'undefined' || window.location.protocol !== 'file:');
      if (!canWorker) {
        this._workersEnabled = false;
        this.stats.activeThreads = 0;
        this.stats.worldThreads = 0;
        this.stats.simThreads = 0;
        return false;
      }

      // Distribute across all target cores: ~60% for world chunk generation, ~40% for traffic/prediction
      const worldCount = target === 1 ? 1 : Math.max(1, Math.round(target * 0.6));
      const simCount = target === 1 ? 1 : Math.max(1, target - worldCount);

      try {
        for (let i = 0; i < worldCount; i++) {
          const w = new Worker('worker-world.js');
          this._bindWorker(w);
          this.worldWorkers.push(w);
        }
        if (target > 1) {
          for (let i = 0; i < simCount; i++) {
            const w = new Worker('worker-sim.js');
            this._bindWorker(w);
            this.simWorkers.push(w);
          }
        } else {
          // Single-worker environment: also spin 1 sim worker if allowed, else fallback safely
          const sw = new Worker('worker-sim.js');
          this._bindWorker(sw);
          this.simWorkers.push(sw);
        }
        this._workersEnabled = true;
        this.stats.worldThreads = this.worldWorkers.length;
        this.stats.simThreads = this.simWorkers.length;
        this.stats.activeThreads = this.worldWorkers.length + this.simWorkers.length;
        return true;
      } catch (e) {
        this.terminateAll();
        this._workersEnabled = false;
        return false;
      }
    }

    _bindWorker(w) {
      w.onmessage = (ev) => {
        const msg = ev.data || {};
        const entry = this._pending.get(msg.id);
        if (!entry) return;
        this._pending.delete(msg.id);
        const dt = performance.now() - entry.t0;
        this.stats.lastWorkerMs = dt;
        this.stats.avgLatencyMs = this.stats.completedJobs === 0
          ? dt
          : this.stats.avgLatencyMs * 0.9 + dt * 0.1;
        this.stats.completedJobs++;
        if (msg.ok) entry.resolve(msg.result);
        else entry.reject(new Error(msg.error || 'Worker error'));
      };
      w.onerror = () => {
        // Silently degrade pending jobs if worker fails under restricted context
        this._workersEnabled = false;
      };
    }

    setThreadCount(count) {
      return this.init(count);
    }

    dispatchWorld(type, payload, transferables) {
      if (!this._workersEnabled || this.worldWorkers.length === 0 || this._pending.size >= this.maxPending) {
        return this._fallbackWorld(type, payload);
      }
      const worker = this.worldWorkers[this._worldCursor % this.worldWorkers.length];
      this._worldCursor++;
      return this._send(worker, type, payload, transferables);
    }

    dispatchSim(type, payload, transferables) {
      if (!this._workersEnabled || this.simWorkers.length === 0 || this._pending.size >= this.maxPending) {
        return this._fallbackSim(type, payload);
      }
      const worker = this.simWorkers[this._simCursor % this.simWorkers.length];
      this._simCursor++;
      return this._send(worker, type, payload, transferables);
    }

    _send(worker, type, payload, transferables) {
      const id = this._jobSeq++;
      return new Promise((resolve, reject) => {
        this._pending.set(id, { resolve, reject, t0: performance.now() });
        try {
          if (transferables && transferables.length) {
            worker.postMessage({ id, type, payload }, transferables);
          } else {
            worker.postMessage({ id, type, payload });
          }
        } catch (err) {
          this._pending.delete(id);
          reject(err);
        }
      });
    }

    _fallbackWorld(type, payload) {
      this.stats.fallbackJobs++;
      const math = root.TrafficWorldWorkerMath;
      if (!math) return Promise.resolve(null);
      if (type === 'generateChunk') {
        return Promise.resolve(math.generateChunkData(payload || {}));
      }
      if (type === 'generateBatch' && Array.isArray(payload)) {
        return Promise.resolve(payload.map(p => math.generateChunkData(p)));
      }
      return Promise.resolve(null);
    }

    _fallbackSim(type, payload) {
      this.stats.fallbackJobs++;
      const math = root.TrafficSimWorkerMath;
      if (!math) return Promise.resolve(null);
      if (type === 'scoreSpawns') {
        return Promise.resolve(math.scoreCorridorSpawns(payload || {}));
      }
      if (type === 'predictHazards') {
        return Promise.resolve(math.computePredictiveHazards(payload || {}));
      }
      return Promise.resolve(null);
    }

    getStats() {
      return { ...this.stats, pendingJobs: this._pending.size, workersActive: this._workersEnabled };
    }

    terminateAll() {
      this.worldWorkers.forEach(w => { try { w.terminate(); } catch (e) {} });
      this.simWorkers.forEach(w => { try { w.terminate(); } catch (e) {} });
      this.worldWorkers.length = 0;
      this.simWorkers.length = 0;
      this._pending.forEach(p => {
        try { p.reject(new Error('WorkerPool terminated')); } catch (e) {}
      });
      this._pending.clear();
      this.stats.activeThreads = 0;
      this.stats.worldThreads = 0;
      this.stats.simThreads = 0;
    }
  }

  root.TrafficWorkerPool = TrafficWorkerPool;
  root.getTrafficWorkerPool = function () {
    if (!root._trafficWorkerPool) {
      root._trafficWorkerPool = new TrafficWorkerPool({ autoInit: true });
    }
    return root._trafficWorkerPool;
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TrafficWorkerPool };
  }
})(typeof self !== 'undefined' ? self : globalThis);
