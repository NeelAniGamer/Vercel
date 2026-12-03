

const VEHICLE_VARIETY_WEIGHTS = {
  car: 0.10,
  wagonr: 0.06,
  sedan: 0.06,
  sedan_sports: 0.05,
  hatchback_sports: 0.05,
  suv: 0.07,
  suv_luxury: 0.04,
  creta: 0.04,
  innova: 0.04,
  taxi: 0.08,
  auto: 0.12,
  auto_yellow: 0.04,
  bike: 0.08,
  splendor: 0.06,
  activa: 0.06,
  cycle: 0.03,
  bus: 0.04,
  truck: 0.03,
  delivery: 0.02,
  van: 0.02,
  police: 0.01,
  ambulance: 0.01
};

const VEHICLE_CLASS_LANE_ACCESS = {
  car: ['car', 'bus'],
  wagonr: ['car', 'bus'],
  sedan: ['car', 'bus'],
  sedan_sports: ['car', 'bus'],
  hatchback_sports: ['car', 'bus'],
  city: ['car', 'bus'],
  suv: ['car', 'bus'],
  suv_luxury: ['car', 'bus'],
  creta: ['car', 'bus'],
  innova: ['car', 'bus'],
  taxi: ['car', 'bus'],
  auto: ['car', 'bus'],
  auto_yellow: ['car', 'bus'],
  bike: ['bike', 'car', 'bus'],
  splendor: ['bike', 'car', 'bus'],
  activa: ['bike', 'car', 'bus'],
  ktm: ['bike', 'car', 'bus'],
  cycle: ['bike', 'car'],
  bus: ['bus'],
  truck: ['bus', 'car'],
  delivery: ['car', 'bus'],
  van: ['car', 'bus'],
  ace: ['car', 'bus'],
  police: ['car', 'bus'],
  ambulance: ['bus', 'car']
};

const RULE_BREAKER_PROBABILITY = 0.20;
const PLATOON_SIZE = 3;
const PLATOON_GAP = 8;
const BASE_NPC_COUNT = 85;
const MAX_NPC_COUNT = 125;
const MOBILE_NPC_COUNT = 48;
const SPAWN_RADIUS = 225;
const SPAWN_MIN_GAP = 10;
const SPAWN_MAX_GAP = 35;
const DENSITY_INCREASE_PER_MIN = 0.08;
const SIGNAL_ACCUMULATION_RATE = 5;
const MAX_SIGNAL_ACCUMULATION = 12;

function isMobile() {
  return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth <= 768;
}

function getMaxNPCCount() {
  return isMobile() ? MOBILE_NPC_COUNT : MAX_NPC_COUNT;
}

function getBaseNPCCount() {
  return isMobile() ? MOBILE_NPC_COUNT : BASE_NPC_COUNT;
}

class TrafficManager {
  constructor(game) {
    this.game = game;
    this.vehicles = [];
    this.vehiclePools = new Map();
    this.edgeVehicles = new Map();
    this.parkingSpots = [];
    this.densityMultiplier = 1.0;
    this.timeAtSignal = 0;
    this.signalAccumulation = 0;
    this.lastDensityUpdate = 0;
    this.platoons = [];
    this.ruleBreakerCount = 0;
    this.totalSpawned = 0;
    this.audio = null;
    this._initPools();
  }

  _initPools() {
    const types = Object.keys(VEHICLE_VARIETY_WEIGHTS);
    types.forEach(type => {
      this.vehiclePools.set(type, []);
    });
  }

  update(dt, playerVehicle, signals) {
    // Drain the staggered spawn queue first (keeps frame time flat at level start)
    if (this._spawnQueue > 0) {
      const n = Math.min(this._spawnQueue, 8);
      for (let i = 0; i < n; i++) {this._spawnSingleVehicle();}
      this._spawnQueue -= n;
    }
    this._updateDensity(dt);
    this._updatePlatoons(dt);
    this._updateSignalAccumulation(dt, signals);
    this._manageVehicleLifecycle(playerVehicle, dt, signals);
    this._updateEdgeIndex();
    this._checkDeadlocks(dt, playerVehicle);

    const COMPLETE = (window.NPC_STATE && window.NPC_STATE.COMPLETE) || 'COMPLETE';
    const isMobile = this.game?._isMobile;
    const playerPos = playerVehicle?.position;
    const rDist = (this.game?.renderDistance || (isMobile ? 120 : 180));
    const rDistSq = (rDist + 35) * (rDist + 35);
    const midDistSq = isMobile ? (75 * 75) : (130 * 130);

    // Iterate a reused scratch array instead of vehicles.slice(). The copy exists
    // so that despawning mid-loop cannot disturb the iteration; a persistent
    // buffer gives the same safety without allocating every frame.
    const frameVehicles = this._frameVehicles || (this._frameVehicles = []);
    frameVehicles.length = 0;
    for (let i = 0; i < this.vehicles.length; i++) { frameVehicles.push(this.vehicles[i]); }

    frameVehicles.forEach(vehicle => {
      if (!vehicle.active || !vehicle.npcAI) {return;}

      if (vehicle.npcAI.state === COMPLETE) {
        // F2 rival loops its scripted route forever (never wanders off / despawns).
        // First completion is latched: finishing ahead of it beats it.
        if (vehicle.isRival && vehicle._rivalRoute && vehicle._rivalRoute.length >= 2) {
          vehicle._rivalFinished = true;
          vehicle.npcAI.setRoute(vehicle._rivalRoute.slice());
        } else if (!this._assignRoute(vehicle)) {
          this._despawnVehicle(vehicle);
          return;
        }
      }

      // ── Simulation LOD & GPU Mesh Culling ──
      if (playerPos && vehicle.position) {
        const dx = vehicle.position.x - playerPos.x;
        const dz = vehicle.position.z - playerPos.z;
        const distSq = dx * dx + dz * dz;

        if (distSq > rDistSq) {
          // Out of render distance: hide mesh to save draw calls
          if (vehicle.mesh && vehicle.mesh.visible) {vehicle.mesh.visible = false;}
          // Throttle AI calculation to every 4th frame
          vehicle._simTick = ((vehicle._simTick || 0) + 1) % 4;
          if (vehicle._simTick !== 0) {
            // Bank the skipped time. The AI used to be advanced with the full
            // frame dt whenever it DID run, so far traffic integrated a
            // quarter of the elapsed time and crawled at half speed.
            vehicle._simAccum = (vehicle._simAccum || 0) + dt;
            return;
          }
        } else if (distSq > midDistSq) {
          // Mid-range: show mesh, update AI every 2nd frame
          if (vehicle.mesh && !vehicle.mesh.visible) {vehicle.mesh.visible = true;}
          vehicle._simTick = ((vehicle._simTick || 0) + 1) % 2;
          if (vehicle._simTick !== 0) {
            vehicle._simAccum = (vehicle._simAccum || 0) + dt;
            return;
          }
        } else {
          // Close range: full 60Hz update
          if (vehicle.mesh && !vehicle.mesh.visible) {vehicle.mesh.visible = true;}
        }
      }

      // Advance the AI by the time that actually elapsed for this vehicle.
      const _simDt = vehicle._simAccum !== undefined ? vehicle._simAccum : dt;
      vehicle._simAccum = 0;
      vehicle.npcAI.update(_simDt, playerVehicle, signals);

      // Brake lights and indicators. Skip if vehicle mesh is culled/invisible.
      if (window.IndianVehicles && vehicle.mesh && vehicle.mesh.visible) {
        const acc = (vehicle.npcAI && vehicle.npcAI.currentAcceleration) || 0;
        window.IndianVehicles.setBraking(vehicle.mesh, acc < -0.15);
        let side = null;
        const ai = vehicle.npcAI;
        if (ai && ai.isChangingLane && typeof ai.currentLane === 'number' && typeof ai.laneChangeTargetLane === 'number' && ai.laneChangeTargetLane !== ai.currentLane) {
          // A higher lane index is to the right of the EDGE direction; if the
          // vehicle is travelling against that direction, it is its left.
          const edge = ai.currentEdge;
          let sameWay = true;
          try {
            const fwd = edge && edge.getForwardVector ? edge.getForwardVector(ai.currentNode) : null;
            if (fwd && vehicle.rotation !== undefined) {
              const vfx = Math.sin(vehicle.rotation.y), vfz = Math.cos(vehicle.rotation.y);
              sameWay = (fwd.x * vfx + fwd.z * vfz) > 0;
            }
          } catch {}
          const rightward = (ai.laneChangeTargetLane > ai.currentLane) === sameWay;
          side = rightward ? 'R' : 'L';
        }
        window.IndianVehicles.setIndicator(vehicle.mesh, side || (ai && ai._upcomingTurnSide) || null);
      }
      if (vehicle.mesh) {
        vehicle.mesh.position.copy(vehicle.position);
        vehicle.mesh.rotation.y = vehicle.rotation.y;
        vehicle.mesh.rotation.x = 0;
        vehicle.mesh.rotation.z = 0;
      }
    });
  }

  _updateDensity(dt) {
    this.lastDensityUpdate += dt;
    if (this.lastDensityUpdate >= 4) {
      this.lastDensityUpdate = 0;
      // The multiplier is a MULTIPLIER of the base count. The old expression
      // (base * (1 + m * 1.5)) was above the cap for every reachable value of
      // m, so the ramp never happened and every level jumped straight to the
      // maximum vehicle count.
      const targetDensity = Math.min(getBaseNPCCount() * this.densityMultiplier, getMaxNPCCount());
      const currentCount = this.vehicles.filter(v => v.active).length;
      
      if (currentCount < targetDensity) {
        this.densityMultiplier = Math.min(2.0, this.densityMultiplier + DENSITY_INCREASE_PER_MIN);
        this._spawnQueue = (this._spawnQueue || 0) + Math.ceil((targetDensity - currentCount) * 0.6);
      } else if (currentCount > targetDensity * 1.2) {
        this.densityMultiplier = Math.max(0.5, this.densityMultiplier - DENSITY_INCREASE_PER_MIN);
      }
    }
  }

  _updateSignalAccumulation(dt, signals) {
    const redSignals = signals ? signals.filter(s => s.state === 'red').length : 0;
    if (redSignals > 0) {
      this.timeAtSignal += dt;
      this.signalAccumulation = Math.min(MAX_SIGNAL_ACCUMULATION, this.signalAccumulation + SIGNAL_ACCUMULATION_RATE * dt / 60);
    } else {
      this.timeAtSignal = 0;
      this.signalAccumulation = Math.max(0, this.signalAccumulation - dt / 10);
    }
  }

  _updatePlatoons(dt) {
    this.platoons.forEach(platoon => {
      platoon.update(dt, this);
    });
    this.platoons = this.platoons.filter(p => p.active && p.followers && p.followers.length > 0);
  }

  _manageVehicleLifecycle(playerVehicle, dt = 0.016, signals = null) {
    const despawnDist = 235;
    const despawnDistSq = despawnDist * despawnDist;
    const px = playerVehicle?.position ? playerVehicle.position.x : 0;
    const pz = playerVehicle?.position ? playerVehicle.position.z : 0;
    
    this.vehicles.forEach((vehicle, index) => {
      if (!vehicle.active || !vehicle.position) {return;}
      
      const dx = vehicle.position.x - px;
      const dz = vehicle.position.z - pz;
      const distSq = dx * dx + dz * dz;
      if (distSq > despawnDistSq) {
        this._despawnVehicle(vehicle);
        return;
      }

      // Anti-gridlock watchdog: track prolonged stops and smoothly un-jam without visible despawning
      if (vehicle.npcAI) {
        const curSpd = vehicle.npcAI.currentSpeed || vehicle.speed || 0;
        if (curSpd < 0.25 && vehicle.npcAI.state !== 'PARK') {
          // Accumulate real elapsed time. This was a hardcoded 0.05, so the 3s
          // nudge and 12s recycle thresholds only held true on a 20fps machine
          // — on a 60fps device they fired after 1s and 4s, recycling traffic
          // roughly 3x too aggressively.
          vehicle._stoppedSeconds = (vehicle._stoppedSeconds || 0) + dt;
          // A vehicle held by a red is queuing, not gridlocked. Shoving it
          // forward every 3s made queued cars creep into the junction and
          // read as traffic that would not move on green.
          let _waitingRed = false;
          try {
            const _sig = typeof vehicle.npcAI._getSignalAhead === 'function' ? vehicle.npcAI._getSignalAhead(signals) : null;
            if (_sig && (_sig.state === 'red' || _sig.state === 'yellow')) {_waitingRed = true;}
          } catch (e) {}
          if (_waitingRed) {
            vehicle._stoppedSeconds = 0;
            return;
          }
          // If far away from player (>90m) and stuck for >12s, quietly recycle
          if (distSq > 8100 && vehicle._stoppedSeconds > 12.0) { // 90m squared
            vehicle._stoppedSeconds = 0;
            this._despawnVehicle(vehicle);
          } else if (vehicle._stoppedSeconds > 3.0) {
            // Check if blocked immediately ahead before nudging speed
            const ahead = vehicle.npcAI._getVehicleAhead ? vehicle.npcAI._getVehicleAhead() : null;
            let isBlocked = false;
            if (ahead && ahead.position) {
              const adx = vehicle.position.x - ahead.position.x;
              const adz = vehicle.position.z - ahead.position.z;
              isBlocked = (adx * adx + adz * adz) < 17.64; // 4.2m squared
            }
            if (!isBlocked) {
              vehicle.npcAI.state = 'FOLLOW_LANE';
              vehicle.npcAI.waitTimer = 0;
              vehicle.npcAI._committedToIntersection = true;
              vehicle.npcAI._clearingIntersection = true;
              vehicle.npcAI.desiredSpeed = Math.max(vehicle.npcAI.desiredSpeed || 0, 5.0);
              vehicle.npcAI.currentSpeed = Math.max(vehicle.npcAI.currentSpeed || 0, 3.0);
              vehicle.npcAI.currentAcceleration = (vehicle.npcAI.idmParams?.aMax || 2.0) * 0.8;
            }
            if (vehicle._stoppedSeconds > 6.0) {
              vehicle._stoppedSeconds = 0;
            }
          }
        } else {
          vehicle._stoppedSeconds = 0;
        }
      }
    });
  }

  _updateEdgeIndex() {
    // Reuse the per-edge arrays rather than clearing the Map and reallocating a
    // fresh array for every occupied edge, 60 times a second. `length = 0`
    // truncates in place, so steady-state traffic performs no allocation here.
    this.edgeVehicles.forEach((arr) => { arr.length = 0; });

    this.vehicles.forEach(v => {
      if (!v.active || !v.currentEdge) {return;}
      let arr = this.edgeVehicles.get(v.currentEdge.id);
      if (!arr) {
        arr = [];
        this.edgeVehicles.set(v.currentEdge.id, arr);
      }
      arr.push(v);
    });

    // Drop edges that no longer carry a vehicle, via one reused scratch array.
    const dead = this._deadEdgeIds || (this._deadEdgeIds = []);
    dead.length = 0;
    this.edgeVehicles.forEach((arr, id) => { if (arr.length === 0) { dead.push(id); } });
    for (let i = 0; i < dead.length; i++) { this.edgeVehicles.delete(dead[i]); }
  }

  spawnInitialTraffic(roadGraph, route, count = BASE_NPC_COUNT, levelConfig = {}) {
    // The TrafficManager instance is created ONCE and reused for every level
    // and every retry, while _buildScene() wipes the scene and resets
    // game.npcs. The previous level's vehicles were left in this.vehicles:
    // still simulated every frame, still counted against the new level's
    // spawn budget, and still collision-tested against the player at the OLD
    // map's coordinates - invisible phantom cars.
    this.clearAllVehicles();
    this.roadGraph = roadGraph;
    this.mainRoute = this._resolveRouteNodes(route);
    this.levelConfig = levelConfig;
    this.levelNpcTypes = levelConfig.npcTypes || [];
    this.levelNpcs = levelConfig.npcs || [];
    this.levelNpcIndex = 0;
    this.densityMultiplier = 1;
    this._rival = null;
    // AAA-style staggered spawn: queue instead of bursting `count` NPCs in one
    // frame (each build + NPCAI-init hitches). update() drains a few per frame.
    this._spawnQueue = (this._spawnQueue || 0) + count;
  }

  // Despawn every live vehicle. Used at the start of a level so no traffic
  // survives from the previous one.
  clearAllVehicles() {
    if (!this.vehicles || !this.vehicles.length) {
      this.vehicles = [];
      this.platoons = [];
      this.edgeVehicles = this.edgeVehicles || new Map();
      return;
    }
    this.vehicles.slice().forEach(v => {
      try {this._despawnVehicle(v);} catch {}
    });
    this.vehicles = [];
    if (this.platoons) {this.platoons.length = 0;}
    if (this.edgeVehicles) {this.edgeVehicles.clear();}
    this._rival = null;
  }



  _resolveRouteNodes(route) {
    if (!Array.isArray(route) || !this.roadGraph || typeof this.roadGraph.getNearestNode !== 'function') {return [];}
    const out = [];
    route.forEach(p => {
      if (!p) {return;}
      if (p.edges && p.position) { if (out[out.length - 1] !== p) {out.push(p);} return; }
      if (typeof p.x !== 'number' || typeof p.z !== 'number') {return;}
      const node = this.roadGraph.getNearestNode(p.x, p.z);
      if (node && out[out.length - 1] !== node) {out.push(node);}
    });
    return out;
  }

  _spawnBatch(count) {
    for (let i = 0; i < count; i++) {
      this._spawnSingleVehicle();
    }
  }

  _spawnSingleVehicle() {

    let type, isRuleBreaker, profileKey, color, route;
    // Hoisted: the F2-rival branch below reads npcConfig, and it used to be
    // a block-scoped `const` inside the scripted-NPC branch, so the rival
    // check was permanently false and no rival was ever created - no speed
    // boost, no nametag, and no "RIVAL BEATEN" bonus.
    let npcConfig = null;
    const rulesCompliantLevel = !!(this.levelConfig && this.levelConfig.npcRulesCompliant);

    if (this.levelNpcs.length > 0 && this.levelNpcIndex < this.levelNpcs.length) {

      npcConfig = this.levelNpcs[this.levelNpcIndex];
      type = npcConfig.type;
      route = npcConfig.route;
      color = npcConfig.color;

      const forcedProfile = npcConfig.profileKey || '';
      isRuleBreaker = !rulesCompliantLevel && (['reckless_bike', 'rulebreaker', 'aggressive'].includes(forcedProfile) || Math.random() < RULE_BREAKER_PROBABILITY);
      // Scripted NPCs may force an exact driver personality (e.g. the impatient taxi in Lesson 1)
      profileKey = (npcConfig.profileKey && (window.NPC_PROFILES || {})[npcConfig.profileKey])
        ? npcConfig.profileKey
        : (isRuleBreaker
          ? this._pickProfileKey('reckless_bike', 'rulebreaker', 'aggressive')
          : this._pickProfileKey('normal', 'cautious', 'delivery', 'elderly'));
      this.levelNpcIndex++;
    } else {

      if (this.levelNpcTypes && this.levelNpcTypes.length > 0 && Math.random() < 0.5) {
        type = this.levelNpcTypes[Math.floor(Math.random() * this.levelNpcTypes.length)];
      } else {
        type = this._pickVehicleType();
      }
      isRuleBreaker = !rulesCompliantLevel && Math.random() < RULE_BREAKER_PROBABILITY && this.ruleBreakerCount / Math.max(1, this.totalSpawned) < RULE_BREAKER_PROBABILITY;
      const mixed = this._pickMixedProfile();
      if (mixed) {
        profileKey = mixed;
        if (['reckless_bike', 'rulebreaker', 'aggressive'].includes(mixed)) {isRuleBreaker = true;}
      } else {
        profileKey = isRuleBreaker
          ? this._pickProfileKey('reckless_bike', 'rulebreaker', 'aggressive')
          : this._pickProfileKey('normal', 'cautious', 'delivery', 'elderly');
      }
      color = this._pickColorForType(type);
    }

    const vehicle = this._createVehicle(type, color, profileKey, isRuleBreaker);

    if (!vehicle) {return null;}

    const spawnPoint = this._findSpawnPoint();
    if (!spawnPoint) {
      this._returnToPool(vehicle);
      return null;
    }

    vehicle.position.copy(spawnPoint.position);
    vehicle.rotation.y = spawnPoint.rotation;
    vehicle.currentNode = spawnPoint.node;
    vehicle.currentEdge = spawnPoint.edge;
    vehicle.currentLane = spawnPoint.lane;
    vehicle.routeProgress = 0;
    vehicle.targetNode = spawnPoint.edge ? spawnPoint.edge.getOther(spawnPoint.node) : this._getNextRouteNode(vehicle.currentNode);
    vehicle.active = true;
    vehicle.mesh.position.copy(vehicle.position);
    vehicle.mesh.rotation.y = vehicle.rotation.y;
    vehicle.mesh.visible = true;

    vehicle.npcAI = new window.NPCAI(vehicle, this.roadGraph, this);
    vehicle.npcAI.trafficManager = this;
    vehicle.profile = vehicle.npcAI.profile;
    vehicle.isRuleBreaker = isRuleBreaker;
    // F2 rival: scripted `rival: true` in level npcs[] — faster cruise, never
    // despawns into random traffic, taunts via the level's story dialogue.
    // (npcConfig only exists on the scripted branch — guard with typeof.)
    if (npcConfig && npcConfig.rival) {
      vehicle.isRival = true;
      vehicle.rivalName = npcConfig.name || 'Rival Driver';
      if (vehicle.npcAI && vehicle.npcAI.idmParams) {
        vehicle.npcAI.idmParams.v0 *= 1.3;
        vehicle.npcAI.idmParams.T = Math.max(0.5, vehicle.npcAI.idmParams.T * 0.7);
      }
      this._rival = vehicle;
      // Floating rival nametag (Title Case per house rules)
      try {
        if (this.game && typeof this.game._makeNametag === 'function' && typeof this.game._titleCase === 'function') {
          const tag = this.game._makeNametag(' ' + this.game._titleCase(vehicle.rivalName), { border: 'rgba(239,68,68,0.65)' });
          if (tag && vehicle.mesh) {
            tag.position.set(0, 3.6, 0);
            vehicle.mesh.add(tag);
          }
        }
      } catch (e) {}
    }
    if (npcConfig && npcConfig.forceSignalViolation && vehicle.npcAI) {
      vehicle.npcAI.forceSignalViolation = true;
    }
    if (this.levelConfig && (this.levelConfig.id === 5 || this.levelConfig.isSuburbanNeighborhood)) {
      vehicle.npcAI.isRandomWanderer = true;
    }

    if (route) {
      const resolvedRoute = this._resolveRouteNodes(route);
      if (resolvedRoute.length >= 2) {
        vehicle.npcAI.setRoute(resolvedRoute.slice(1));
        if (vehicle.isRival) {vehicle._rivalRoute = resolvedRoute.slice(1);}
      } else {
        this._assignRoute(vehicle);
      }
    } else {
      this._assignRoute(vehicle);
    }

    if (isRuleBreaker) {this.ruleBreakerCount++;}
    this.totalSpawned++;

    this.vehicles.push(vehicle);
    this.game.scene.add(vehicle.mesh);
    if (this.game.npcs) {this.game.npcs.push(vehicle.mesh);}
    if (this.game.obstacles && !this.game.obstacles.includes(vehicle.mesh)) {
      // Marked so the chase-cam raycast can skip moving traffic (see
      // game_core `_ucam`): raycasting against cars made the camera snap.
      vehicle.mesh.userData = vehicle.mesh.userData || {};
      vehicle.mesh.userData.isTrafficNpc = true;
      this.game.obstacles.push(vehicle.mesh);
    }

    this._maybeFormPlatoon(vehicle);

    return vehicle;
  }


  _assignRoute(vehicle) {
    if (!this.roadGraph || !vehicle.npcAI || !vehicle.currentNode) {return false;}
    // Try several random destinations until A* finds a valid path
    for (let attempt = 0; attempt < 6; attempt++) {
      const dest = this._pickDestinationNode(vehicle.currentNode);
      if (!dest) {break;}
      const path = this.roadGraph.findPath(vehicle.currentNode, dest);
      if (path && path.length >= 2) {
        vehicle.npcAI.setRoute(path.slice(1));
        return true;
      }
    }
    // Fallback: drive to any direct neighbor so vehicle always has a valid route
    const neighbors = vehicle.currentNode.neighbors || [];
    if (!neighbors.length) {return false;}
    const nb = neighbors[Math.floor(Math.random() * neighbors.length)];
    vehicle.npcAI.setRoute([nb]);
    return true;
  }

  _pickDestinationNode(fromNode) {
    if (!this.roadGraph || !this.roadGraph.nodes) {return null;}
    const nodes = Array.from(this.roadGraph.nodes.values());
    if (nodes.length < 2) {return null;}
    let best = null, bestDist = -1;

    for (let i = 0; i < 6; i++) {
      const n = nodes[Math.floor(Math.random() * nodes.length)];
      if (n === fromNode) {continue;}
      const d = n.position.distanceTo(fromNode.position);
      if (d > bestDist) { bestDist = d; best = n; }
    }
    return best;
  }

  _pickProfileKey(...allowedKeys) {
    const profiles = window.NPC_PROFILES || {};
    const keys = (allowedKeys.length ? allowedKeys : Object.keys(profiles)).filter(k => profiles[k]);
    if (!keys.length) {return 'normal';}
    return keys[Math.floor(Math.random() * keys.length)];
  }

  // Level-driven profile mix, e.g. npcMix: { school_parent: 40, cautious: 25, school_bus: 10 }
  _pickMixedProfile() {
    const mix = this.levelConfig && this.levelConfig.npcMix;
    if (!mix) {return null;}
    const profiles = window.NPC_PROFILES || {};
    const entries = Object.entries(mix).filter(([k, w]) => profiles[k] && w > 0);
    if (!entries.length) {return null;}
    const total = entries.reduce((a, [, w]) => a + w, 0);
    let r = Math.random() * total;
    for (const [k, w] of entries) { r -= w; if (r <= 0) {return k;} }
    return entries[0][0];
  }

  _pickVehicleType() {
    const rand = Math.random();
    let cumulative = 0;
    for (const [type, weight] of Object.entries(VEHICLE_VARIETY_WEIGHTS)) {
      cumulative += weight;
      if (rand < cumulative) {return type;}
    }
    return 'car';
  }

  _pickColorForType(type) {
    const colors = {
      car: [0x224488, 0x882222, 0x228833, 0x888888, 0x443366, 0x995522, 0x226688, 0x882266],
      wagonr: [0x3a6073, 0x8e9eab, 0x5d4157, 0xa8c0ff, 0x3f2b96, 0xe0eafc],
      sedan: [0x1e3c72, 0x2a5298, 0x2c3e50, 0x4ca1af, 0xb20a2c, 0x525252],
      city: [0x1e3c72, 0x2a5298, 0x2c3e50, 0x4ca1af, 0xb20a2c],
      suv: [0x1f4037, 0x990000, 0x232526, 0x414345, 0x3a6073, 0x141e30],
      creta: [0x990000, 0x232526, 0x414345, 0x1f4037, 0x3a6073],
      innova: [0xd4d3dd, 0x525252, 0x24243e, 0x3f2b96, 0x4b6cb7],
      bike: [0x111111, 0xcc0000, 0x0000cc, 0xcc8800, 0x222222, 0xcccccc],
      splendor: [0x111111, 0x8b0000, 0x00008b, 0x222222],
      activa: [0xcc2222, 0xeeeeee, 0x333333, 0x224488, 0x888888, 0x995522],
      ktm: [0xff6600, 0x111111, 0xeeeeee],
      cycle: [0x00aa00, 0xcc0000, 0x0088cc, 0xffaa00],
      auto: [0x2e8b57, 0x228b22, 0x3cb371, 0x20b2aa, 0x1b4d3e],
      auto_yellow: [0xffd700, 0xffaa00, 0x222222],
      bus: [0xcc2222, 0x0044aa, 0xcc8800, 0x0066cc, 0x2e7d32],
      truck: [0x884400, 0x556633, 0x333333, 0x664422, 0xbf360c],
      ace: [0xeeeeee, 0x2980b9, 0xd35400, 0x27ae60],
      taxi: [0xffcc00, 0xffaa00, 0xffff00],
      police: [0x1a237e, 0xffffff],
      ambulance: [0xffffff]
    };
    const palette = colors[type] || colors.car;
    return palette[Math.floor(Math.random() * palette.length)];
  }

  _createVehicle(type, color, profileKey, isRuleBreaker) {

    let vehicle = null;
    if (this.vehiclePools.has(type)) {
      const pool = this.vehiclePools.get(type);
      if (pool.length > 0) {
        vehicle = pool.pop();
        this._resetVehicle(vehicle, color, profileKey);
        return vehicle;
      }
    }

    const mesh = this._createVehicleMesh(type, color);
    if (!mesh) {return null;}


    vehicle = {
      id: `npc_${type}_${Math.random().toString(36).substr(2, 9)}`,
      type: type,
      active: false,
      position: new THREE.Vector3(),
      rotation: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      speed: 0,
      mesh: mesh,
      stats: (window.VEHICLE_STATS && (window.VEHICLE_STATS[type] || window.VEHICLE_STATS.car)) || { accel: 0.045, fric: 0.945, maxSpd: 1.1 },
      profileKey: profileKey
    };

    return vehicle;
  }

  _createVehicleMesh(type, color) {
    let mesh = null;
    const colHex = (typeof color === 'number') ? color : 0x3498db;
    try {
      if (typeof window._buildVehicle === 'function') {
        mesh = window._buildVehicle(type, colHex);
      }
      if (!mesh && typeof window.IndianVehicles !== 'undefined' && typeof window.IndianVehicles.buildVehicle === 'function') {
        mesh = window.IndianVehicles.buildVehicle(type, colHex);
      }
      if (!mesh && this.game && typeof this.game._makeNPC === 'function') {
        mesh = this.game._makeNPC(type, colHex);
      }
      if (!mesh && typeof window.IndianVehicles !== 'undefined' && typeof window.IndianVehicles.buildVehicle === 'function') {
        mesh = window.IndianVehicles.buildVehicle('car', colHex);
      }
    } catch (e) {
      console.warn('[TrafficManager] vehicle mesh factory failed for "' + type + '"', e);
    }

    if (!mesh) {
      mesh = new THREE.Group();
      const bMat = new THREE.MeshLambertMaterial({ color: (type === 'taxi') ? 0x111111 : colHex });
      const gMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
      const wMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
      const chromeMat = new THREE.MeshLambertMaterial({ color: 0xdcdde1 });

      if (type === 'innova' || type === 'suv_7seater') {
        // ── 7-Seater MUV (Innova Crysta Style) ──
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 4.6), bMat);
        body.position.y = 0.52;
        mesh.add(body);

        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 3.1), gMat);
        cabin.position.set(0, 1.05, 0.2);
        mesh.add(cabin);

        // Roof rails
        [-0.65, 0.65].forEach(rx => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.6), chromeMat);
          rail.position.set(rx, 1.42, 0.2);
          mesh.add(rail);
        });

        // Wheels
        [-0.9, 0.9].forEach(x => {
          [-1.4, 1.4].forEach(z => {
            const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), wMat);
            wh.rotation.z = Math.PI / 2;
            wh.position.set(x, 0.36, z);
            mesh.add(wh);
          });
        });
      } else if (type === 'taxi') {
        // ── Mumbai Kaali-Peeli Premier Padmini Taxi ──
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 3.7), bMat);
        body.position.y = 0.45;
        mesh.add(body);

        const yMat = new THREE.MeshLambertMaterial({ color: 0xf1c40f }); // Bright yellow roof
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.5, 1.9), gMat);
        cabin.position.set(0, 0.88, -0.05);
        mesh.add(cabin);

        const roofTop = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 1.94), yMat);
        roofTop.position.set(0, 1.15, -0.05);
        mesh.add(roofTop);

        // TAXI roof carrier / signboard
        const taxiSign = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.25), yMat);
        taxiSign.position.set(0, 1.28, -0.05);
        mesh.add(taxiSign);

        [-0.82, 0.82].forEach(x => {
          [-1.1, 1.1].forEach(z => {
            const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), wMat);
            wh.rotation.z = Math.PI / 2;
            wh.position.set(x, 0.32, z);
            mesh.add(wh);
          });
        });
      } else if (type === 'cycle' || type === 'bicycle') {
        // ── Bicycle with Spoked Wheels & Frame ──
        const frameMat = new THREE.MeshLambertMaterial({ color: colHex });
        // Wheels
        [-0.7, 0.7].forEach(z => {
          const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 12), wMat);
          rim.rotation.z = Math.PI / 2;
          rim.position.set(0, 0.34, z);
          mesh.add(rim);
        });
        // Diamond frame bar
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 1.1), frameMat);
        frame.position.set(0, 0.52, 0);
        mesh.add(frame);
        // Handlebar
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.05), chromeMat);
        bar.position.set(0, 0.78, -0.45);
        mesh.add(bar);
        // Rider torso & head
        const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.65, 8), bMat);
        rider.position.set(0, 0.95, 0.05);
        mesh.add(rider);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), chromeMat);
        head.position.set(0, 1.38, 0.05);
        mesh.add(head);
      } else {
        // Standard 4-seater Sedan / Car
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 3.8), bMat);
        body.position.y = 0.45;
        mesh.add(body);

        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.48, 1.9), gMat);
        cabin.position.set(0, 0.88, -0.05);
        mesh.add(cabin);

        [-0.82, 0.82].forEach(x => {
          [-1.15, 1.15].forEach(z => {
            const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), wMat);
            wh.rotation.z = Math.PI / 2;
            wh.position.set(x, 0.32, z);
            mesh.add(wh);
          });
        });
      }
    }

    const isHeavy = type === 'bus' || type === 'truck';
    const isTwoWheeler = type === 'bike' || type === 'activa' || type === 'splendor' || type === 'ktm' || type === 'cycle';
    mesh.userData = mesh.userData || {};
    mesh.userData.npcType = type;
    mesh.userData.isTrafficManagerVehicle = true;
    mesh.userData.isObstacle = true;
    mesh.userData.isVehicle = true;

    // Collider: only fill in if the mesh factory did NOT already provide one.
    //
    // This line used to be an unconditional overwrite:
    //     mesh.userData.halfW = isHeavy ? 1.5 : (isTwoWheeler ? 0.6 : 1.15);
    //     mesh.userData.halfD = isHeavy ? 4.5 : (isTwoWheeler ? 1.1 : 2.2);
    // which silently discarded the value measured from the actual mesh by
    // IndianVehicles.normalise() / ui.js _buildVehicle, and replaced it with a
    // guess that disagreed with the visible body by up to +0.70 m wide and
    // -0.20 m long (the 7-seater's collider was SHORTER than its own bodywork).
    // It also made vehicles.js:930 and ui.js:4624 dead code.
    // Read the shared dimension table ONCE, at the top of the method.
    //
    // It used to be declared inside the `if (!mesh.userData.halfW || ...)` block
    // and read again three lines later, OUTSIDE that block:
    //
    //     if (!mesh.userData.halfW || !mesh.userData.halfD) {
    //       const VD = window.VehicleDims;      // block-scoped
    //       ...
    //     }
    //     if (VD && VD.key) mesh.userData.dimKey = VD.key(type);   // ReferenceError
    //
    // `const` is block-scoped, so the second reference threw
    // "VD is not defined" on EVERY vehicle this method built. It was silent
    // because the throw happened after the mesh was already positioned and the
    // caller had already stored what it needed — the visible symptom was only
    // that no NPC vehicle ever got a `dimKey`, which the collision code reads for
    // its footprint. Every traffic vehicle in the game was therefore colliding
    // with whatever default the fallback produced, and traffic spawned at odd
    // places. Hoisting the lookup is the whole fix.
    const VD = (typeof window !== 'undefined' && window.VehicleDims) ? window.VehicleDims : null;

    if (!mesh.userData.halfW || !mesh.userData.halfD) {
      if (VD && VD.halves) {
        const h = VD.halves(type);
        mesh.userData.halfW = h.halfW;
        mesh.userData.halfD = h.halfD;
      } else {
        mesh.userData.halfW = isHeavy ? 1.35 : (isTwoWheeler ? 0.40 : 0.70);
        mesh.userData.halfD = isHeavy ? 4.80 : (isTwoWheeler ? 0.95 : 1.35);
      }
    }
    if (VD && VD.key) mesh.userData.dimKey = VD.key(type);

    if (!mesh.userData.materials) {
      let body = null;
      mesh.traverse(c => { if (!body && c.isMesh && c.material && c.material.color) {body = c.material;} });
      mesh.userData.materials = { body: body };
    }

    return mesh;
  }

  _resetVehicle(vehicle, color, profileKey) {
    // Drop the vehicle from the light-update registry before it returns to the
    // pool. Without this a pooled mesh keeps its brake/indicator state, and a
    // later respawn can light up before it is even in view.
    if (typeof window !== 'undefined' && window.IndianVehicles && vehicle.mesh) {
      window.IndianVehicles.unregisterLights(vehicle.mesh);
    }
    vehicle.active = false;
    vehicle.speed = 0;
    vehicle.velocity.set(0, 0, 0);
    vehicle.profileKey = profileKey;
    vehicle.health = 100;
    vehicle.npcAI = null;
    vehicle._justHit = false;
    vehicle._justHitUntil = 0;


    if (vehicle.mesh && vehicle.mesh.userData.materials) {
      const mats = vehicle.mesh.userData.materials;
      if (mats.body) {mats.body.color.setHex(color);}
    }
  }

  _returnToPool(vehicle) {
    vehicle.active = false;
    this.game.scene.remove(vehicle.mesh);
    if (this.game.npcs) {
      this.game.npcs = this.game.npcs.filter(n => n !== vehicle.mesh);
    }
    if (this.game.obstacles) {
      this.game.obstacles = this.game.obstacles.filter(o => o !== vehicle.mesh);
    }
    
    if (this.vehiclePools.has(vehicle.type)) {
      this.vehiclePools.get(vehicle.type).push(vehicle);
    }
    
    this.vehicles = this.vehicles.filter(v => v !== vehicle);
  }

  _despawnVehicle(vehicle) {
    if (!vehicle.active) {return;}
    vehicle.active = false;
    this.game.scene.remove(vehicle.mesh);
    if (this.game.npcs) {
      const idx = this.game.npcs.indexOf(vehicle.mesh);
      if (idx > -1) {this.game.npcs.splice(idx, 1);}
    }
    if (this.game.obstacles) {
      const oIdx = this.game.obstacles.indexOf(vehicle.mesh);
      if (oIdx > -1) {this.game.obstacles.splice(oIdx, 1);}
    }
    if (vehicle.isRuleBreaker) {this.ruleBreakerCount--;}
    this._returnToPool(vehicle);
    this.vehicles = this.vehicles.filter(v => v !== vehicle);
  }

  _findSpawnPoint() {
    if (!this.roadGraph) {return null;}

    let edge = null;
    let startNode = null;
    const player = this.game && this.game.player && this.game.player.position;

    const candidates = this._spawnCandidateEdges();
    if (candidates.length > 0) {
      // Corridor-weighted spawn selection: prioritize roads ahead in player's visible cone (65%),
      // perpendicular intersection approaches (25%), and nearby trailing traffic (10%).
      const g = this.game;
      const pYaw = (g && g.player && g.player.rotation) ? g.player.rotation.y : 0;
      const fwdX = Math.sin(pYaw), fwdZ = Math.cos(pYaw);
      const gx = g ? g._garageX : undefined;
      const gz = g ? g._garageZ : undefined;
      const maxRadius = typeof SPAWN_RADIUS !== 'undefined' ? SPAWN_RADIUS : 225;

      const forwardPool = [];
      const crossPool = [];
      const rearPool = [];

      if (player) {
        for (let i = 0; i < candidates.length; i++) {
          const e = candidates[i];
          const d = this._distanceToEdge(e, player);
          if (d < 42 || d > maxRadius) continue;
          const dGarage = (gx !== undefined && gz !== undefined)
            ? Math.hypot(e.nodes[0].position.x - gx, e.nodes[0].position.z - gz)
            : Infinity;
          if (dGarage < 36) continue;

          const midX = (e.nodes[0].position.x + e.nodes[1].position.x) * 0.5;
          const midZ = (e.nodes[0].position.z + e.nodes[1].position.z) * 0.5;
          const vx = midX - player.x, vz = midZ - player.z;
          const vLen = Math.hypot(vx, vz) || 1;
          const dot = (vx * fwdX + vz * fwdZ) / vLen;

          if (dot > 0.35 && d <= 205) {
            forwardPool.push(e);
          } else if (dot > -0.25 && d <= 160) {
            crossPool.push(e);
          } else if (d <= 85) {
            rearPool.push(e);
          } else {
            crossPool.push(e);
          }
        }
      }

      const roll = Math.random();
      let pool = candidates;
      if (roll < 0.65 && forwardPool.length) pool = forwardPool;
      else if (roll < 0.90 && crossPool.length) pool = crossPool;
      else if (rearPool.length) pool = rearPool;
      else if (forwardPool.length) pool = forwardPool;
      else if (crossPool.length) pool = crossPool;

      edge = pool[Math.floor(Math.random() * pool.length)];
      startNode = Math.random() < 0.5 ? edge.startNode : edge.endNode;
    }

    if (!edge || !startNode) {return null;}



    const tOnEdge = this._spawnTOnEdge(edge);
    const forward = edge.getForwardVector(startNode);

    // Vehicles always drive IN LANES on the road (even in pedestrian levels —
    // road traffic is exactly what pedestrians must be taught to navigate around)
    const laneCount = Math.max(1, edge.lanes || 1);
    const lane = Math.floor(Math.random() * laneCount);

    // Spawn on the SAME lane the AI will drive. The old code applied the
    // edge-absolute lane offset along a TRAVEL-relative vector, so a vehicle
    // spawned against the far end of the edge landed on the mirror image of
    // its lane - a 3.5m sideways jump the moment the AI took over.
    const pos = edge.getLaneCenter(lane, tOnEdge, 0);
    if (!pos) {return null;}
    // The vehicle mesh is re-grounded by IndianVehicles.normalise() (its
    // origin is the tyre contact), so the group belongs at y = 0 - the road
    // surface is at 0.05 and the player's car sits at 0. The old 0.5 left
    // every NPC hovering half a metre above the tarmac.
    pos.y = 0;

    // Reject spawn if position is within 16m of any active vehicle or 22m of player
    const isOccupied = this.vehicles.some(v => v.active && v.position && v.position.distanceTo(pos) < 16.0);
    const isNearPlayer = player && Math.hypot(pos.x - player.x, pos.z - player.z) < 22.0;
    if (isOccupied || isNearPlayer) {return null;}

    return {
      position: pos,
      rotation: Math.atan2(forward.x, forward.z),
      node: startNode,
      edge: edge,
      lane: lane
    };
  }





  _spawnCandidateEdges() {
    const all = typeof this.roadGraph.getEdgeList === 'function'
      ? this.roadGraph.getEdgeList()
      : Array.from(this.roadGraph.edges.values ? this.roadGraph.edges.values() : []);
    const player = this.game && this.game.player && this.game.player.position;
    if (!player || all.length === 0) {return all;}

    const near = all.filter(e => this._distanceToEdge(e, player) < SPAWN_RADIUS);
    return near.length ? near : all;
  }


  _distanceToEdge(edge, p) {
    const a = edge.nodes[0].position, b = edge.nodes[1].position;
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    let t = len2 ? ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(a.x + abx * t - p.x, a.z + abz * t - p.z);
  }




  _spawnTOnEdge(edge) {
    const player = this.game && this.game.player && this.game.player.position;
    if (!player || !edge.length) {return 0.25 + Math.random() * 0.5;}
    const a = edge.nodes[0].position, b = edge.nodes[1].position;
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    if (!len2) {return 0.5;}
    let t = ((player.x - a.x) * abx + (player.z - a.z) * abz) / len2;
    t = Math.max(0, Math.min(1, t));
    const span = (SPAWN_MIN_GAP + Math.random() * (SPAWN_MAX_GAP - SPAWN_MIN_GAP)) / edge.length;
    t += Math.random() < 0.5 ? -span : span;
    // Strictly mid-block: [0.18, 0.82] guarantees spawning well clear of intersection boxes
    return Math.max(0.18, Math.min(0.82, t));
  }

  _getNextRouteNode(currentNode) {
    if (this.mainRoute && Array.isArray(this.mainRoute) && this.mainRoute.length >= 2) {
      const idx = this.mainRoute.indexOf(currentNode);
      if (idx >= 0 && idx < this.mainRoute.length - 1) {
        return this.mainRoute[idx + 1];
      }
      return this.mainRoute[0];
    }
    

    if (currentNode && currentNode.edges && currentNode.edges.length > 0) {
        const randomEdge = currentNode.edges[Math.floor(Math.random() * currentNode.edges.length)];
        return randomEdge.endNode === currentNode ? randomEdge.startNode : randomEdge.endNode;
    }
    return null;
  }

  _maybeFormPlatoon(vehicle) {
    if (this.platoons.length > 5) {return;}
    if (Math.random() > 0.3) {return;}

    const sameTypeVehicles = this.vehicles.filter(v => 
      v.active && v.type === vehicle.type && v !== vehicle && v.currentEdge === vehicle.currentEdge
    );

    if (sameTypeVehicles.length >= PLATOON_SIZE - 1) {
      const platoon = new Platoon(vehicle, sameTypeVehicles.slice(0, PLATOON_SIZE - 1));
      this.platoons.push(platoon);
    }
  }

  getVehiclesOnEdge(edgeId) {
    return this.edgeVehicles.get(edgeId) || [];
  }

  getVehiclesInRadius(pos, radius) {
    if (!pos) {return [];}
    const rSq = radius * radius;
    return this.vehicles.filter(v => {
      if (!v.active) {return false;}
      const vPos = v.position || (v.mesh && v.mesh.position);
      if (!vPos) {return false;}
      const dx = vPos.x - pos.x;
      const dz = vPos.z - pos.z;
      return (dx * dx + dz * dz) <= rSq;
    });
  }

  getAvailableParkingSpots(position, radius) {
    return this.parkingSpots
      .filter(s => !s.occupied && s.position.distanceTo(position) < radius)
      .sort((a, b) => a.position.distanceTo(position) - b.position.distanceTo(position));
  }

  registerParkingSpot(spot) {
    this.parkingSpots.push(spot);
  }

  getActiveVehicleCount() {
    return this.vehicles.filter(v => v.active).length;
  }

  getRuleBreakerRatio() {
    const total = this.getActiveVehicleCount();
    return total > 0 ? this.ruleBreakerCount / total : 0;
  }

  getDensityMultiplier() {
    return this.densityMultiplier;
  }

  getSignalPressure() {
    return this.signalAccumulation / MAX_SIGNAL_ACCUMULATION;
  }

  setAudio(audio) {
    this.audio = audio;
  }

  propagateHornReaction(sourcePos, sourceVehicle, radius = 15.0) {
    if (!sourcePos) {return;}
    const nearby = this.getVehiclesInRadius(sourcePos, radius);
    nearby.forEach(v => {
      if (v !== sourceVehicle && v.active && v.npcAI && typeof v.npcAI.receiveHornAlert === 'function') {
        v.npcAI.receiveHornAlert(sourcePos, sourceVehicle);
      }
    });
  }

  handleDeadlockResolution(stalledVehicle) {
    if (!stalledVehicle || !stalledVehicle.active || !stalledVehicle.npcAI) {return;}
    const pos = stalledVehicle.position || (stalledVehicle.mesh && stalledVehicle.mesh.position);
    if (!pos) {return;}
    const stalledGroup = this.getVehiclesInRadius(pos, 25.0).filter(v => {
      if (!v.active || !v.npcAI) {return false;}
      const spd = v.npcAI.currentSpeed || v.speed || 0;
      return spd < 0.15;
    });

    if (stalledGroup.length === 0) {stalledGroup.push(stalledVehicle);}

    const maxStuckTime = stalledGroup.reduce((max, v) => Math.max(max, v._stuckTimer || 0), stalledVehicle._stuckTimer || 3.5);
    const arbitrateFn = typeof arbitrateDeadlock === 'function' ? arbitrateDeadlock : (typeof window !== 'undefined' && window.arbitrateDeadlock ? window.arbitrateDeadlock : null);
    
    if (!arbitrateFn) {return;}

    const arbitration = arbitrateFn(stalledGroup.map(v => ({
      id: v.id || v.type || 'veh',
      type: v.type || v.userData?.npcType || 'car',
      aggression: v.npcAI?.profile?.aggression || 0.5,
      arrivalTimeMs: v._stallStartTime || Date.now()
    })), maxStuckTime);

    if (arbitration.resolved && arbitration.phase === 1) {
      const winner = stalledGroup.find(v => (v.id || v.type || 'veh') === arbitration.grantedVehicleId) || stalledVehicle;
      if (winner && winner.npcAI) {
        const ahead = winner.npcAI._getVehicleAhead ? winner.npcAI._getVehicleAhead() : null;
        const isBlocked = ahead && ahead.position && winner.position.distanceTo(ahead.position) < 4.2;
        if (!isBlocked) {
          winner.npcAI._committedToIntersection = true;
          winner.npcAI._clearingIntersection = true;
          winner.npcAI.state = (typeof window !== 'undefined' && window.NPC_STATE && window.NPC_STATE.FOLLOW_LANE) || 'FOLLOW_LANE';
          winner.npcAI.desiredSpeed = Math.max(5.0, winner.npcAI._getTargetSpeed ? winner.npcAI._getTargetSpeed() : 7.0);
          winner.npcAI.currentSpeed = Math.max(winner.npcAI.currentSpeed, 3.0);
          winner.npcAI.currentAcceleration = (winner.npcAI.idmParams?.aMax || 2.0) * 0.9;
          winner.npcAI.waitTimer = 0;
          winner.npcAI.signalViolation = false;
        }
        winner._stuckTimer = 0;
      }
      stalledGroup.forEach(v => {
        if (v !== winner && v.npcAI) {
          v.npcAI.state = (typeof window !== 'undefined' && window.NPC_STATE && window.NPC_STATE.YIELD) || 'YIELD';
          v.npcAI.currentAcceleration = -(v.npcAI.idmParams?.b || 2.2);
        }
      });
    } else if (arbitration.resolved && arbitration.phase === 2) {
      const playerPos = this.game?.playerVehicle?.position || this.game?.player?.position;
      stalledGroup.forEach(v => {
        const dist = playerPos && v.position ? v.position.distanceTo(playerPos) : 100;
        if (dist > 75) {
          this._despawnVehicle(v);
          this._spawnSingleVehicle();
        } else if (v.npcAI) {
          v._stuckTimer = 0;
          v.npcAI.state = (typeof window !== 'undefined' && window.NPC_STATE && window.NPC_STATE.FOLLOW_LANE) || 'FOLLOW_LANE';
          v.npcAI._committedToIntersection = true;
          v.npcAI._clearingIntersection = true;
          v.npcAI.desiredSpeed = 5.5;
          v.npcAI.currentSpeed = Math.max(v.npcAI.currentSpeed || 0, 3.0);
          v.npcAI.currentAcceleration = (v.npcAI.idmParams?.aMax || 2.0) * 0.8;
        }
      });
    }
  }

  _checkDeadlocks(dt, playerVehicle) {
    if (!this.vehicles || this.vehicles.length === 0) {return;}
    // Throttle deadlock evaluations to 4Hz (every 0.25s) to conserve frame time
    this._deadlockAccum = (this._deadlockAccum || 0) + dt;
    if (this._deadlockAccum < 0.25) {return;}
    const stepDt = this._deadlockAccum;
    this._deadlockAccum = 0;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.active || !v.npcAI) {continue;}
      const st = v.npcAI.state;
      if (st === 'PARK' || st === 'CRASH' || st === 'COMPLETE') {continue;}

      const spd = v.npcAI.currentSpeed || v.speed || 0;
      if (spd < 0.20 && (st !== 'WAIT_SIGNAL' || v.npcAI.waitTimer > 6.0)) {
        if (!v._stallStartTime) {v._stallStartTime = Date.now();}
        v._stuckTimer = (v._stuckTimer || 0) + stepDt;
        if (v._stuckTimer >= 0.8) {
          this.handleDeadlockResolution(v);
        }
      } else {
        v._stuckTimer = 0;
        v._stallStartTime = null;
      }
    }
  }

  getDebugInfo() {
    return {
      activeVehicles: this.getActiveVehicleCount(),
      ruleBreakers: this.ruleBreakerCount,
      ruleBreakerRatio: (this.getRuleBreakerRatio() * 100).toFixed(1) + '%',
      densityMultiplier: this.densityMultiplier.toFixed(2),
      signalPressure: (this.getSignalPressure() * 100).toFixed(1) + '%',
      platoons: this.platoons.length,
      pooledVehicles: Array.from(this.vehiclePools.values()).reduce((a, p) => a + p.length, 0)
    };
  }
}

class Platoon {
  constructor(leader, followers) {
    this.leader = leader;
    this.followers = followers;
    this.gap = PLATOON_GAP;
    this.active = true;
    this.formation = 'line';
    this.targetSpeed = 0;
  }

  update(dt, trafficManager) {
    if (!this.leader || !this.leader.active) {
      this.active = false;
      return;
    }

    this.targetSpeed = this.leader.npcAI?.desiredSpeed || 10;
    this.followers = this.followers.filter(f => f.active);
    
    if (this.followers.length === 0) {
      this.active = false;
      return;
    }

    this.followers.forEach((follower, idx) => {
      if (!follower.npcAI) {return;}
      
      const targetPos = this._getFollowerPosition(idx);
      const toTarget = new THREE.Vector3().subVectors(targetPos, follower.position);
      const dist = toTarget.length();
      
      if (dist > this.gap * 1.5) {
        follower.npcAI.desiredSpeed = this.targetSpeed * 1.2;
      } else if (dist < this.gap * 0.5) {
        follower.npcAI.desiredSpeed = this.targetSpeed * 0.5;
      } else {
        follower.npcAI.desiredSpeed = this.targetSpeed;
      }
    });
  }

  _getFollowerPosition(index) {
    const leaderPos = this.leader.position.clone();
    const leaderRot = this.leader.rotation.y;
    const forward = new THREE.Vector3(
      Math.sin(leaderRot), 0, Math.cos(leaderRot)
    );
    
    const offset = (index + 1) * this.gap;
    return leaderPos.addScaledVector(forward, -offset);
  }

  addFollower(vehicle) {
    if (this.followers.length < PLATOON_SIZE) {
      this.followers.push(vehicle);
    }
  }
}




window.TrafficManager = TrafficManager;
window.Platoon = Platoon;
window.VEHICLE_VARIETY_WEIGHTS = VEHICLE_VARIETY_WEIGHTS;
window.RULE_BREAKER_PROBABILITY = RULE_BREAKER_PROBABILITY;
window.BASE_NPC_COUNT = BASE_NPC_COUNT;
window.MAX_NPC_COUNT = MAX_NPC_COUNT;
window.DENSITY_INCREASE_PER_MIN = DENSITY_INCREASE_PER_MIN;
