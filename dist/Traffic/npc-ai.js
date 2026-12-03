// Module-level reusable scratch vectors to prevent per-frame allocations
const _SCRATCH_FWD = (typeof THREE !== 'undefined' && THREE.Vector3) ? new THREE.Vector3() : null;
const _SCRATCH_RIGHT = (typeof THREE !== 'undefined' && THREE.Vector3) ? new THREE.Vector3() : null;
const _SCRATCH_DIFF = (typeof THREE !== 'undefined' && THREE.Vector3) ? new THREE.Vector3() : null;
const _SCRATCH_UP = (typeof THREE !== 'undefined' && THREE.Vector3) ? new THREE.Vector3(0, 1, 0) : null;

const NPC_STATE = {
  IDLE: 'IDLE',
  FOLLOW_LANE: 'FOLLOW_LANE',
  OVERTAKE: 'OVERTAKE',
  WAIT_SIGNAL: 'WAIT_SIGNAL',
  SIDEWALK_DETOUR: 'SIDEWALK_DETOUR',
  PARK: 'PARK',
  COMPLETE: 'COMPLETE',
  CRASH: 'CRASH',
  PULL_OVER: 'PULL_OVER',
  EMERGENCY_BRAKE: 'EMERGENCY_BRAKE',
  DISTRACTED: 'DISTRACTED',
  ROAD_RAGE: 'ROAD_RAGE',
  BUS_STOP: 'BUS_STOP',
  YIELD: 'YIELD'
};

const VehicleClassProfiles = {
  car: { v0: 13.89, T: 1.8, s0: 3.6, aMax: 2.0, b: 2.2, bSafe: 3.5, p: 0.50, delta: 4, wheelbase: 2.7, length: 4.8, bMax: 8.0 },
  auto: { v0: 11.11, T: 1.4, s0: 2.6, aMax: 1.8, b: 2.4, bSafe: 4.0, p: 0.25, delta: 4, wheelbase: 2.0, length: 3.2, bMax: 8.0 },
  bike: { v0: 15.00, T: 1.1, s0: 2.0, aMax: 2.8, b: 2.8, bSafe: 4.5, p: 0.10, delta: 4, wheelbase: 1.4, length: 2.2, bMax: 8.0 },
  bus: { v0: 10.00, T: 2.4, s0: 5.5, aMax: 1.2, b: 1.8, bSafe: 3.0, p: 0.75, delta: 4, wheelbase: 6.0, length: 9.5, bMax: 6.0 },
  truck: { v0: 8.33, T: 2.5, s0: 6.0, aMax: 1.0, b: 1.6, bSafe: 2.5, p: 0.60, delta: 4, wheelbase: 7.5, length: 8.8, bMax: 6.0 }
};

/**
 * Computes IDM dynamic desired headway s*(v, Delta v)
 * s*(v, Delta v) = s0 + max(0, v * T + (v * Delta v) / (2 * sqrt(aMax * b)))
 */
function calcIDMDesiredGap(v, dv, s0, T, aMax, b) {
  const dynamicTerm = (v * dv) / (2 * Math.sqrt(Math.max(0.01, aMax * b)));
  return s0 + Math.max(0, v * T + dynamicTerm);
}

/**
 * Computes IDM continuous longitudinal acceleration
 * a(v, s, Delta v) = aMax * [ 1 - (v / v0)^delta - (s*(v, Delta v) / max(0.1, s))^2 ]
 */
function calcIDMAcceleration(v, v0, s, dv, s0, T, aMax, b, delta = 4, maxBraking = 8.0) {
  const sStar = calcIDMDesiredGap(v, dv, s0, T, aMax, b);
  const freeTerm = Math.pow(Math.max(0, v) / Math.max(0.1, v0), delta);
  const interactionTerm = Math.pow(sStar / Math.max(0.1, s), 2);
  const rawAccel = aMax * (1 - freeTerm - interactionTerm);
  return Math.max(-maxBraking, Math.min(aMax, rawAccel));
}

/**
 * Evaluates MOBIL lane change criteria
 * Safety Criterion: a_n_tilde >= -bSafe
 * Incentive Criterion: (a_c_tilde - a_c) + p * [ (a_n_tilde - a_n) + (a_o_tilde - a_o) ] > a_th +/- a_bias
 */
function evaluateMOBILDecision({
  a_c, a_c_tilde,
  a_n = 0, a_n_tilde = 0,
  a_o = 0, a_o_tilde = 0,
  p = 0.5,
  bSafe = 4.0,
  aTh = 0.2,
  aBias = 0.1,
  isRightLaneChange = false,
  lanesOnRoad = 2
}) {
  if (lanesOnRoad <= 1) {
    return { shouldChange: false, reason: 'SINGLE_LANE_ROAD' };
  }

  // Safety Criterion (Hard Gate)
  if (a_n_tilde < -bSafe) {
    return { shouldChange: false, reason: 'SAFETY_VIOLATION_FOLLOWER_BRAKING', targetFollowerDecel: a_n_tilde };
  }

  // Incentive Criterion
  const egoAdvantage = a_c_tilde - a_c;
  const otherAdvantage = (a_n_tilde - a_n) + (a_o_tilde - a_o);
  const totalIncentive = egoAdvantage + p * otherAdvantage;
  const threshold = aTh + (isRightLaneChange ? aBias : -aBias);

  if (totalIncentive > threshold) {
    return { shouldChange: true, totalIncentive, threshold, egoAdvantage, otherAdvantage };
  }

  return { shouldChange: false, reason: 'INSUFFICIENT_INCENTIVE', totalIncentive, threshold };
}

/**
 * Adaptive Pure Pursuit Lookahead
 * Ld(v) = clamp(kLook * v, Lmin, Lmax)
 */
function calcAdaptiveLookahead(v, kLook = 0.85, Lmin = 3.5, Lmax = 20.0) {
  return Math.max(Lmin, Math.min(Lmax, kLook * Math.max(0, v)));
}

/**
 * Pure Pursuit Steering Curvature & Yaw Rate
 */
function calcPurePursuit({ localX, localZ, Ld, wheelbase = 2.7, speed = 10.0 }) {
  const alpha = Math.atan2(localX, localZ);
  const kappa = (2 * Math.sin(alpha)) / Math.max(0.1, Ld);
  const steerAngle = Math.atan(kappa * wheelbase);
  const yawRate = (speed * Math.tan(steerAngle)) / wheelbase;
  return { alpha, kappa, steerAngle, yawRate };
}

/**
 * Pedestrian Time-To-Collision (TTC) & Gap Acceptance
 */
function calcPedestrianTTC(arg1, arg2, arg3, arg4) {
  let pedX = 0, pedZ = 0, vehX = 0, vehZ = 0, vehHeading = 0, vehSpeed = 0, laneWidth = 3.5;
  if (arg1 && typeof arg1 === 'object' && ('pedX' in arg1 || 'pedZ' in arg1)) {
    pedX = arg1.pedX || 0;
    pedZ = arg1.pedZ || 0;
    vehX = arg1.vehX || 0;
    vehZ = arg1.vehZ || 0;
    vehHeading = arg1.vehHeading || 0;
    vehSpeed = arg1.vehSpeed !== undefined ? arg1.vehSpeed : 0;
    if (arg1.laneWidth !== undefined) {laneWidth = arg1.laneWidth;}
  } else if (arg1 && arg2) {
    pedX = arg1.x || 0;
    pedZ = arg1.z || 0;
    vehX = arg2.x || 0;
    vehZ = arg2.z || 0;
    if (arg3 && typeof arg3 === 'object') {
      const vx = arg3.x || 0;
      const vz = arg3.z || 0;
      vehSpeed = Math.hypot(vx, vz);
      vehHeading = Math.atan2(vx, vz);
    } else if (typeof arg3 === 'number') {
      vehSpeed = arg3;
      vehHeading = typeof arg4 === 'number' ? arg4 : 0;
    }
    if (typeof arg4 === 'number' && typeof arg3 === 'object') {
      laneWidth = arg4;
    }
  } else {
    return { oncoming: false, ttc: Infinity, dLong: 0, dLat: 0 };
  }

  const dx = pedX - vehX;
  const dz = pedZ - vehZ;
  const forwardX = Math.sin(vehHeading);
  const forwardZ = Math.cos(vehHeading);
  const rightX = Math.cos(vehHeading);
  const rightZ = -Math.sin(vehHeading);

  const dLong = dx * forwardX + dz * forwardZ;
  const dLat = Math.abs(dx * rightX + dz * rightZ);

  if (dLong <= 0 || dLat > (laneWidth / 2 + 1.5)) {
    return { oncoming: false, ttc: Infinity, dLong, dLat };
  }

  const effectiveSpeed = Math.max(0.5, vehSpeed);
  const ttc = dLong / effectiveSpeed;
  return { oncoming: true, ttc, dLong, dLat };
}

function evaluatePedestrianGapAcceptance(options) {
  let minTTC = Infinity, roadWidth = 12.0, walkSpeed = 1.3, tMargin = 2.0;
  if (typeof options === 'number') {
    minTTC = options;
    if (arguments[1] !== undefined) {roadWidth = arguments[1];}
    if (arguments[2] !== undefined) {walkSpeed = arguments[2];}
    if (arguments[3] !== undefined) {tMargin = arguments[3];}
  } else if (options && typeof options === 'object') {
    minTTC = options.minTTC !== undefined ? options.minTTC : Infinity;
    if (options.roadWidth !== undefined) {roadWidth = options.roadWidth;}
    if (options.walkSpeed !== undefined) {walkSpeed = options.walkSpeed;}
    if (options.tMargin !== undefined) {tMargin = options.tMargin;}
  }
  const tSafe = (roadWidth / Math.max(0.5, walkSpeed)) + tMargin;
  return { safeToCross: minTTC >= tSafe, minTTC, tSafe };
}

function evaluatePedestrianFleeing(options) {
  let minTTC = Infinity, dLong = 100, currentSpeed = 1.3, walkSpeed = 1.3;
  if (options && typeof options === 'object') {
    if (options.minTTC !== undefined) {minTTC = options.minTTC;}
    if (options.dLong !== undefined) {dLong = options.dLong;}
    if (options.currentSpeed !== undefined) {currentSpeed = options.currentSpeed;}
    if (options.walkSpeed !== undefined) {walkSpeed = options.walkSpeed;}
  }
  const shouldFlee = (minTTC < 2.2 && dLong < 10.0) || (minTTC < 2.0 && dLong < 6.0);
  const fleeSpeed = shouldFlee ? walkSpeed * 1.8 : walkSpeed;
  return { shouldFlee, fleeSpeed };
}

/**
 * 2-Phase Anti-Deadlock Arbitration
 */
function arbitrateDeadlock(stalledVehicles, stuckDurationSec) {
  if (stuckDurationSec < 0.8) {
    return { resolved: false, phase: 0, reason: 'BELOW_WATCHDOG_THRESHOLD' };
  }

  if (stuckDurationSec >= 0.8 && stuckDurationSec < 8.0) {
    // Phase 1: Soft Token Arbitration
    const scored = (stalledVehicles || []).map(v => {
      const typeWeight = v.type === 'bus' ? 30 : (v.type === 'truck' ? 25 : (v.type === 'car' ? 20 : 15));
      const aggressionBias = (v.aggression || 0.5) * 10;
      const score = (v.arrivalTimeMs || 0) * 0.001 + typeWeight + aggressionBias;
      return { vehicle: v, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return {
      resolved: true,
      phase: 1,
      grantedVehicleId: scored.length > 0 ? scored[0].vehicle.id : null,
      priorityOverrides: scored.map(s => ({ id: s.vehicle.id, priority: s.score }))
    };
  }

  // Phase 2: Hard Recycling
  return { resolved: true, phase: 2, action: 'RECYCLE_OR_REROUTE' };
}

const NPC_PROFILES = {
  normal: {
    name: 'Normal Driver',
    weight: 55,
    aggression: 0.3,
    patience: 0.7,
    signalCompliance: 0.95,
    laneDiscipline: 0.95,
    speedVariance: 0.15,
    overtakeThreshold: 0.6,
    sidewalkProbability: 0.0,
    parkingSkill: 0.8
  },
  aggressive: {
    name: 'Aggressive Driver',
    weight: 15,
    aggression: 0.8,
    patience: 0.3,
    signalCompliance: 0.6,
    laneDiscipline: 0.7,
    speedVariance: 0.35,
    overtakeThreshold: 0.3,
    sidewalkProbability: 0.0,
    parkingSkill: 0.5
  },
  reckless_bike: {
    name: 'Reckless Biker',
    weight: 10,
    aggression: 0.9,
    patience: 0.1,
    signalCompliance: 0.3,
    laneDiscipline: 0.6,
    speedVariance: 0.5,
    overtakeThreshold: 0.15,
    sidewalkProbability: 0.0,
    parkingSkill: 0.2
  },
  rulebreaker: {
    name: 'Rule Breaker',
    weight: 12,
    aggression: 0.6,
    patience: 0.4,
    signalCompliance: 0.25,
    laneDiscipline: 0.65,
    speedVariance: 0.4,
    overtakeThreshold: 0.25,
    sidewalkProbability: 0.0,
    parkingSkill: 0.35
  },
  cautious: {
    name: 'Cautious Driver',
    weight: 8,
    aggression: 0.1,
    patience: 0.9,
    signalCompliance: 0.99,
    laneDiscipline: 0.98,
    speedVariance: 0.08,
    overtakeThreshold: 0.85,
    sidewalkProbability: 0.0,
    parkingSkill: 0.95
  },
  teen: {
    name: 'Teen Driver',
    weight: 6,
    aggression: 0.7,
    patience: 0.2,
    signalCompliance: 0.4,
    laneDiscipline: 0.7,
    speedVariance: 0.45,
    overtakeThreshold: 0.2,
    sidewalkProbability: 0.0,
    parkingSkill: 0.3
  },
  elderly: {
    name: 'Elderly Driver',
    weight: 5,
    aggression: 0.05,
    patience: 0.95,
    signalCompliance: 0.98,
    laneDiscipline: 0.92,
    speedVariance: 0.1,
    overtakeThreshold: 0.95,
    sidewalkProbability: 0.0,
    parkingSkill: 0.7
  },
  delivery: {
    name: 'Delivery Driver',
    weight: 6,
    aggression: 0.75,
    patience: 0.15,
    signalCompliance: 0.35,
    laneDiscipline: 0.7,
    speedVariance: 0.3,
    overtakeThreshold: 0.15,
    sidewalkProbability: 0.0,
    parkingSkill: 0.4
  },
  tourist: {
    name: 'Tourist Driver',
    weight: 4,
    aggression: 0.2,
    patience: 0.6,
    signalCompliance: 0.85,
    laneDiscipline: 0.8,
    speedVariance: 0.2,
    overtakeThreshold: 0.7,
    sidewalkProbability: 0.0,
    parkingSkill: 0.3
  },
  impatient_taxi: {
    name: 'Impatient Taxi Driver',
    weight: 7,
    aggression: 0.85,
    patience: 0.12,
    signalCompliance: 0.55,
    laneDiscipline: 0.6,
    speedVariance: 0.3,
    overtakeThreshold: 0.2,
    sidewalkProbability: 0.0,
    parkingSkill: 0.45,
    honkHappy: true
  },
  school_parent: {
    name: 'Cautious School Parent',
    weight: 6,
    aggression: 0.15,
    patience: 0.9,
    signalCompliance: 0.98,
    laneDiscipline: 0.95,
    speedVariance: 0.1,
    overtakeThreshold: 0.9,
    sidewalkProbability: 0.0,
    parkingSkill: 0.85,
    schoolCareful: true
  },
  school_bus: {
    name: 'School Bus Driver',
    weight: 4,
    aggression: 0.1,
    patience: 0.95,
    signalCompliance: 1.0,
    laneDiscipline: 0.97,
    speedVariance: 0.05,
    overtakeThreshold: 1.0,
    sidewalkProbability: 0.0,
    parkingSkill: 0.9,
    schoolCareful: true,
    neverHonks: true
  },

  // ===== Robot NPCs =====
  // weight: 0 => pickRandomProfile() NEVER selects these, so existing levels are
  // unchanged. A robot appears only when a level/variant names the profileKey
  // explicitly (see ROBOT_MODELS in robot-npcs.js for model + scale + clips).
  robot_delivery: {
    name: 'Delivery Robot',
    weight: 0,
    aggression: 0.05,
    patience: 0.98,
    signalCompliance: 1.0,
    laneDiscipline: 0.97,
    speedVariance: 0.02,
    overtakeThreshold: 1.0,
    sidewalkProbability: 0.0,
    parkingSkill: 0.95,
    robot: true,
    neverHonks: true,
    maxSpeed: 0.4
  },
  robot_crosser: {
    name: 'Crossing Guide Robot',
    weight: 0,
    aggression: 0.02,
    patience: 1.0,
    signalCompliance: 1.0,
    laneDiscipline: 1.0,
    speedVariance: 0.0,
    overtakeThreshold: 1.0,
    sidewalkProbability: 1.0,
    parkingSkill: 1.0,
    robot: true,
    neverHonks: true,
    guidesPedestrians: true,
    maxSpeed: 0.3
  }
};

const PROFILE_KEYS = Object.keys(NPC_PROFILES);
const PROFILE_WEIGHTS = PROFILE_KEYS.map(k => NPC_PROFILES[k].weight);
const TOTAL_WEIGHT = PROFILE_WEIGHTS.reduce((a, b) => a + b, 0);

function pickRandomProfile() {
  let r = Math.random() * TOTAL_WEIGHT;
  for (let i = 0; i < PROFILE_KEYS.length; i++) {
    r -= PROFILE_WEIGHTS[i];
    if (r <= 0) {return PROFILE_KEYS[i];}
  }
  return 'normal';
}

class NPCAI {
  constructor(vehicle, roadGraph, trafficManager) {
    this.vehicle = vehicle;
    this.roadGraph = roadGraph;
    this.trafficManager = trafficManager;
    this.profileKey = (vehicle.profileKey && NPC_PROFILES[vehicle.profileKey]) ? vehicle.profileKey : pickRandomProfile();
    this.profile = NPC_PROFILES[this.profileKey] || NPC_PROFILES.normal;
    this.state = NPC_STATE.IDLE;
    this.targetNode = null;
    this.currentEdge = null;
    this.currentLane = (typeof vehicle.currentLane === 'number' && vehicle.currentLane >= 0) ? vehicle.currentLane : 0;
    this.route = [];
    this.routeIndex = 0;
    this.waitTimer = 0;
    this.overtakeTimer = 0;
    this.overtakeTarget = null;
    this.overtakePhase = 0;
    this.sidewalkTimer = 0;
    this.parkingSpot = null;
    this.parkingPhase = 0;
    this.crashTimer = 0;
    this.lastSignalCheck = 0;
    this.signalViolation = false;
    this.laneChangeCooldown = 1.0 + Math.random() * 2.0;
    this.isChangingLane = false;
    this.laneChangeStartLane = 0;
    this.laneChangeTargetLane = 0;
    this.laneChangeProgress = 0;
    this.laneChangeDuration = 1.8;
    this.desiredSpeed = 0;
    this.currentSpeed = 0;
    this.currentAcceleration = 0;
    this.reactionDelay = 0.1 + Math.random() * 0.3;
    this.reactionTimer = 0;
    this.isRuleBreaker = ['reckless_bike', 'rulebreaker', 'aggressive'].includes(this.profileKey);
    const p = this.profile || NPC_PROFILES.normal;
    this.behaviorModifiers = {
      hornFrequency: p.aggression * 0.5,
      lightFlashFrequency: p.aggression * 0.3,
      tailgateDistance: (1 - p.patience) * 10 + 5
    };

    this.distractTimer = 0;
    this.distractChance = this.profileKey === 'normal' ? 0.0003 : this.profileKey === 'cautious' ? 0.0001 : this.profileKey === 'aggressive' ? 0.0008 : 0.0005;

    this.rageTimer = 0;
    this.rageLevel = 0;

    // IDM Parameters setup
    this._initIDMParameters();
    this.followDistance = this.idmParams.s0 + this.idmParams.v0 * this.idmParams.T;

    // Fixed speed variance per vehicle to eliminate per-frame speed jitter
    this._speedVarianceOffset = (Math.random() - 0.5) * 2 * (this.profile?.speedVariance || 0.15);

    // Mumbai Micro-Behaviors State Variables
    this._probePhase = Math.random() * Math.PI * 2;
    this._autoProbeOffset = 0;
    this._filterOffset = 0;
    this._isFiltering = false;

    // Cascading Horn Reactions State Variables
    this._hornAlertTimer = 0;
    this._hornAlertDecel = 0;
    this._hornYieldOffset = 0;
    this._hornCascadeCooldown = 0;
    this._queuedHornTimer = 0;

    // Stuck detection & Anti-Deadlock
    this._stuckCheckTimer = 0;
    this._stuckTimer = 0;
    this._stuckLastX = 0;
    this._stuckLastZ = 0;
    this._stallStartTime = null;
  }

  _initIDMParameters() {
    const vType = (this.vehicle?.type || this.vehicle?.userData?.npcType || 'car').toLowerCase();
    let baseKey = 'car';
    if (['bike', 'splendor', 'activa', 'ktm', 'cycle'].includes(vType)) {baseKey = 'bike';}
    else if (['auto', 'auto_yellow'].includes(vType)) {baseKey = 'auto';}
    else if (['bus'].includes(vType)) {baseKey = 'bus';}
    else if (['truck', 'ace'].includes(vType)) {baseKey = 'truck';}

    const base = VehicleClassProfiles[baseKey] || VehicleClassProfiles.car;

    // Driver personality modulation
    let aMod = 1.0;
    let TMod = 1.0;
    let s0Mod = 1.0;
    let pMod = 1.0;
    if (this.profileKey === 'aggressive') { aMod = 1.2; TMod = 0.8; s0Mod = 0.85; pMod = 0.3; }
    else if (this.profileKey === 'impatient_taxi') { aMod = 1.25; TMod = 0.75; s0Mod = 0.8; pMod = 0.25; }
    else if (this.profileKey === 'school_parent') { aMod = 0.85; TMod = 1.3; s0Mod = 1.25; pMod = 1.4; }
    else if (this.profileKey === 'school_bus') { aMod = 0.8; TMod = 1.5; s0Mod = 1.4; pMod = 1.6; }
    else if (this.profileKey === 'cautious') { aMod = 0.85; TMod = 1.25; s0Mod = 1.2; pMod = 1.4; }
    else if (this.profileKey === 'reckless_bike') { aMod = 1.3; TMod = 0.7; s0Mod = 0.75; pMod = 0.1; }
    else if (this.profileKey === 'elderly') { aMod = 0.8; TMod = 1.3; s0Mod = 1.25; pMod = 1.3; }
    else if (this.profileKey === 'teen') { aMod = 1.15; TMod = 0.85; s0Mod = 0.9; pMod = 0.4; }

    const effectiveP = Math.max(0.0, Math.min(1.0, base.p * pMod));

    this.idmParams = {
      v0: base.v0,
      T: Math.max(0.5, base.T * TMod),
      s0: Math.max(0.8, base.s0 * s0Mod),
      aMax: base.aMax * aMod,
      b: base.b,
      bSafe: base.bSafe,
      p: effectiveP,
      politeness: effectiveP,
      delta: base.delta || 4,
      bMax: base.bMax || 8.0,
      wheelbase: base.wheelbase,
      length: base.length
    };
  }

  /**
   * Calculates continuous IDM acceleration
   * @param {Object|null} leadVehicle - Detected lead vehicle or null
   * @param {number} distToLead - Bumper-to-bumper distance to lead (m)
   * @param {number} vLead - Lead vehicle speed (m/s)
   * @param {number} virtualObstacleDist - Distance to stationary virtual obstacle (m)
   * @returns {number} Acceleration in m/s^2 clamped in [-bMax, aMax]
   */
  calculateIDMAcceleration(leadVehicle = null, distToLead = Infinity, vLead = 0, virtualObstacleDist = Infinity) {
    const v = Math.max(0, this.currentSpeed);
    const targetV0 = this.desiredSpeed > 0 ? this.desiredSpeed : (this._getTargetSpeed ? this._getTargetSpeed() : this.idmParams.v0);
    const v0 = Math.max(0.5, targetV0);
    const { s0, T, aMax, b, delta, bMax } = this.idmParams;

    // 1. Acceleration with respect to lead vehicle (or free road if none)
    let aLead;
    if (leadVehicle && isFinite(distToLead) && distToLead > 0) {
      const dv = v - vLead;
      aLead = calcIDMAcceleration(v, v0, distToLead, dv, s0, T, aMax, b, delta, bMax);
    } else {
      const freeTerm = Math.pow(v / v0, delta);
      aLead = aMax * (1 - freeTerm);
      aLead = Math.max(-bMax, Math.min(aMax, aLead));
    }

    // 2. Acceleration with respect to virtual stationary obstacle (if present)
    let aVirtual = aLead;
    if (isFinite(virtualObstacleDist) && virtualObstacleDist > 0) {
      const dvObs = v - 0; // Virtual obstacle is stationary
      aVirtual = calcIDMAcceleration(v, v0, virtualObstacleDist, dvObs, s0, T, aMax, b, delta, bMax);
    }

    return Math.max(-bMax, Math.min(aLead, aVirtual));
  }

  /**
   * Evaluates candidate lanes using MOBIL game-theoretic algorithm
   * @param {number[]|null} candidateLanes - Array of candidate lane indices, or null to evaluate all adjacent lanes
   * @param {Object|null} trafficManager - Traffic manager instance
   * @returns {{ shouldChange: boolean, targetLane: number, totalIncentive?: number, reason?: string, details?: any }}
   */
  evaluateMOBIL(candidateLanes = null, trafficManager = null) {
    if (!this.currentEdge || !this.vehicle || !this.vehicle.position) {
      return { shouldChange: false, targetLane: this.currentLane, reason: 'NO_EDGE_OR_VEHICLE' };
    }

    const totalLanes = Math.max(1, this.currentEdge.lanes || 1);
    if (totalLanes <= 1) {
      return { shouldChange: false, targetLane: this.currentLane, reason: 'SINGLE_LANE_ROAD' };
    }

    let candidates = candidateLanes;
    if (!Array.isArray(candidates) || candidates.length === 0) {
      candidates = [];
      if (this.currentLane > 0) {candidates.push(this.currentLane - 1);}
      if (this.currentLane < totalLanes - 1) {candidates.push(this.currentLane + 1);}
    }
    // Filter valid candidate lane indices
    candidates = candidates.filter(l => typeof l === 'number' && l >= 0 && l < totalLanes && l !== this.currentLane);
    if (candidates.length === 0) {
      return { shouldChange: false, targetLane: this.currentLane, reason: 'NO_CANDIDATE_LANES' };
    }

    const tm = trafficManager || this.trafficManager;
    const myPos = this.vehicle.position;
    const forward = this.currentEdge.getForwardVector(this.vehicle.currentNode || this.targetNode);
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward).normalize();

    // Gather surrounding vehicles on current edge
    let edgeVehicles = [];
    if (tm && typeof tm.getVehiclesOnEdge === 'function') {
      edgeVehicles = tm.getVehiclesOnEdge(this.currentEdge.id) || [];
    }
    if (!edgeVehicles.length && tm && tm.vehicles) {
      edgeVehicles = tm.vehicles.filter(v => v && v.active && (v.currentEdge === this.currentEdge || (v.npcAI && v.npcAI.currentEdge === this.currentEdge)));
    }

    // Include player if nearby on same roadway
    const player = tm?.game?.playerVehicle || tm?.game?.player;
    const allVehicles = [...edgeVehicles];
    if (player && player.position && !allVehicles.includes(player) && player !== this.vehicle) {
      allVehicles.push(player);
    }

    // Classify surrounding vehicles by longitudinal position and lane
    const myLane = this.currentLane;
    const egoHalfD = (this.vehicle?.mesh?.userData?.halfD) || (this.idmParams.length / 2) || 2.2;
    const vEgo = Math.max(0, this.currentSpeed);
    const targetV0 = this.desiredSpeed > 0 ? this.desiredSpeed : (this._getTargetSpeed ? this._getTargetSpeed() : this.idmParams.v0);
    const v0Ego = Math.max(0.5, targetV0);
    const { s0: s0Ego, T: TEgo, aMax: aMaxEgo, b: bEgo, delta: deltaEgo, bMax: bMaxEgo, bSafe: bSafeEgo, p: pEgo } = this.idmParams;
    const politeness = (pEgo !== undefined) ? pEgo : 0.5;
    const bSafe = (bSafeEgo !== undefined) ? bSafeEgo : 4.0;

    // Helper to determine lane index of a vehicle
    const getVehicleLane = (v) => {
      if (typeof v.currentLane === 'number') {return v.currentLane;}
      if (v.npcAI && typeof v.npcAI.currentLane === 'number') {return v.npcAI.currentLane;}
      // Infer from lateral offset relative to road edge
      const toV = new THREE.Vector3().subVectors(v.position, myPos);
      const lat = toV.x * right.x + toV.z * right.z;
      const offsets = this.currentEdge.getLaneOffsets();
      let bestL = 0, bestDist = Infinity;
      for (let i = 0; i < totalLanes; i++) {
        const off = (offsets[i] !== undefined ? offsets[i] : 0) - (offsets[myLane] !== undefined ? offsets[myLane] : 0);
        const d = Math.abs(lat - off);
        if (d < bestDist) { bestDist = d; bestL = i; }
      }
      return bestL;
    };

    // Group vehicles into longitudinal records
    const laneVehicles = {};
    for (let i = 0; i < totalLanes; i++) {laneVehicles[i] = [];}

    for (let i = 0; i < allVehicles.length; i++) {
      const v = allVehicles[i];
      if (!v || v === this.vehicle || !v.position) {continue;}
      const dx = v.position.x - myPos.x;
      const dz = v.position.z - myPos.z;
      const dLong = dx * forward.x + dz * forward.z;
      if (Math.abs(dLong) > 80) {continue;} // outside MOBIL horizon

      const vLane = getVehicleLane(v);
      if (laneVehicles[vLane]) {
        const vSpeed = Math.max(0, v.npcAI?.currentSpeed || v.speed || 0);
        const vHalfD = v.mesh?.userData?.halfD || v.userData?.halfD || 2.2;
        const vParams = v.npcAI?.idmParams || this.idmParams;
        laneVehicles[vLane].push({ vehicle: v, dLong, speed: vSpeed, halfD: vHalfD, params: vParams });
      }
    }

    // Helper to find lead and follower in a specific lane
    const findLeadAndFollower = (laneIdx) => {
      const list = laneVehicles[laneIdx] || [];
      let lead = null, leadDist = Infinity;
      let fol = null, folDist = -Infinity; // closest behind ego (dLong < -0.5, largest negative)
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.dLong > 0.5 && item.dLong < leadDist) {
          leadDist = item.dLong;
          lead = item;
        } else if (item.dLong < -0.5 && item.dLong > folDist) {
          folDist = item.dLong;
          fol = item;
        }
      }
      return { lead, fol };
    };

    // Current lane surrounding vehicles
    const { lead: lead_o, fol: fol_o } = findLeadAndFollower(myLane);

    // 1. Compute ego acceleration in current lane (a_c)
    let a_c;
    if (lead_o) {
      const gap_c = Math.max(0.1, lead_o.dLong - (egoHalfD + lead_o.halfD));
      const dv_c = vEgo - lead_o.speed;
      a_c = calcIDMAcceleration(vEgo, v0Ego, gap_c, dv_c, s0Ego, TEgo, aMaxEgo, bEgo, deltaEgo || 4, bMaxEgo || 8.0);
    } else {
      a_c = aMaxEgo * (1 - Math.pow(vEgo / v0Ego, deltaEgo || 4));
      a_c = Math.max(-bMaxEgo, Math.min(aMaxEgo, a_c));
    }

    // 2. Compute old follower accelerations (a_o, a_o_tilde)
    let a_o = 0, a_o_tilde = 0;
    if (fol_o) {
      const pO = fol_o.params || this.idmParams;
      const vFolO = fol_o.speed;
      const v0FolO = pO.v0 || v0Ego;
      const gap_o = Math.max(0.1, -fol_o.dLong - (fol_o.halfD + egoHalfD));
      const dv_o = vFolO - vEgo;
      a_o = calcIDMAcceleration(vFolO, v0FolO, gap_o, dv_o, pO.s0, pO.T, pO.aMax, pO.b, pO.delta || 4, pO.bMax || 8.0);

      if (lead_o) {
        const gap_tilde_o = Math.max(0.1, (lead_o.dLong - fol_o.dLong) - (fol_o.halfD + lead_o.halfD));
        const dv_tilde_o = vFolO - lead_o.speed;
        a_o_tilde = calcIDMAcceleration(vFolO, v0FolO, gap_tilde_o, dv_tilde_o, pO.s0, pO.T, pO.aMax, pO.b, pO.delta || 4, pO.bMax || 8.0);
      } else {
        a_o_tilde = pO.aMax * (1 - Math.pow(vFolO / v0FolO, pO.delta || 4));
        a_o_tilde = Math.max(-pO.bMax, Math.min(pO.aMax, a_o_tilde));
      }
    }

    let bestDecision = null;
    let bestIncentive = -Infinity;
    let bestTargetLane = null;

    // Evaluate each candidate lane
    for (let c = 0; c < candidates.length; c++) {
      const targetLane = candidates[c];
      const { lead: lead_n, fol: fol_n } = findLeadAndFollower(targetLane);

      // Ego prospective acceleration in target lane (a_c_tilde)
      let a_c_tilde;
      if (lead_n) {
        const gap_tilde_c = Math.max(0.1, lead_n.dLong - (egoHalfD + lead_n.halfD));
        // Strict physical collision boundary check
        if (gap_tilde_c < s0Ego * 0.75) {continue;}
        const dv_tilde_c = vEgo - lead_n.speed;
        a_c_tilde = calcIDMAcceleration(vEgo, v0Ego, gap_tilde_c, dv_tilde_c, s0Ego, TEgo, aMaxEgo, bEgo, deltaEgo || 4, bMaxEgo || 8.0);
      } else {
        a_c_tilde = aMaxEgo * (1 - Math.pow(vEgo / v0Ego, deltaEgo || 4));
        a_c_tilde = Math.max(-bMaxEgo, Math.min(aMaxEgo, a_c_tilde));
      }

      // Target follower accelerations (a_n, a_n_tilde)
      let a_n = 0, a_n_tilde = 0;
      if (fol_n) {
        const pN = fol_n.params || this.idmParams;
        const vFolN = fol_n.speed;
        const v0FolN = pN.v0 || v0Ego;
        const gap_tilde_n = Math.max(0.1, -fol_n.dLong - (fol_n.halfD + egoHalfD));
        // Strict safety headway boundary check
        if (gap_tilde_n < pN.s0 * 0.75) {continue;}

        const dv_tilde_n = vFolN - vEgo;
        a_n_tilde = calcIDMAcceleration(vFolN, v0FolN, gap_tilde_n, dv_tilde_n, pN.s0, pN.T, pN.aMax, pN.b, pN.delta || 4, pN.bMax || 8.0);

        if (lead_n) {
          const gap_n = Math.max(0.1, (lead_n.dLong - fol_n.dLong) - (fol_n.halfD + lead_n.halfD));
          const dv_n = vFolN - lead_n.speed;
          a_n = calcIDMAcceleration(vFolN, v0FolN, gap_n, dv_n, pN.s0, pN.T, pN.aMax, pN.b, pN.delta || 4, pN.bMax || 8.0);
        } else {
          a_n = pN.aMax * (1 - Math.pow(vFolN / v0FolN, pN.delta || 4));
          a_n = Math.max(-pN.bMax, Math.min(pN.aMax, a_n));
        }
      }

      const isRightLaneChange = targetLane > myLane;
      const decision = evaluateMOBILDecision({
        a_c,
        a_c_tilde,
        a_n,
        a_n_tilde,
        a_o,
        a_o_tilde,
        p: politeness,
        bSafe,
        aTh: 0.2,
        aBias: 0.25,
        isRightLaneChange,
        lanesOnRoad: totalLanes
      });

      if (decision.shouldChange && decision.totalIncentive > bestIncentive) {
        bestIncentive = decision.totalIncentive;
        bestTargetLane = targetLane;
        bestDecision = decision;
      }
    }

    if (bestTargetLane !== null && bestDecision && bestDecision.shouldChange) {
      return {
        shouldChange: true,
        targetLane: bestTargetLane,
        totalIncentive: bestIncentive,
        details: bestDecision
      };
    }

    return {
      shouldChange: false,
      targetLane: this.currentLane,
      reason: bestDecision ? bestDecision.reason : 'INSUFFICIENT_INCENTIVE'
    };
  }

  _startLaneChange(targetLane) {
    if (this.isChangingLane || targetLane === this.currentLane || !this.currentEdge) {return;}
    this.isChangingLane = true;
    this.laneChangeStartLane = this.currentLane;
    this.laneChangeTargetLane = targetLane;
    this.laneChangeProgress = 0.0;
    this.laneChangeDuration = 1.6 + Math.random() * 0.4; // 1.6 - 2.0s
    this.laneChangeCooldown = 3.0 + Math.random() * 1.0; // 3.0 - 4.0s
    if (this.vehicle) {
      this.vehicle.targetLane = targetLane;
    }
  }


  _getPedestrianObstacleAhead() {
    const peds = this.trafficManager?.game?.peds || [];
    if (!peds.length || !this.vehicle || !this.vehicle.position) {return Infinity;}
    const myPos = this.vehicle.position;
    const forward = new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y));
    const right = new THREE.Vector3(Math.cos(this.vehicle.rotation.y), 0, -Math.sin(this.vehicle.rotation.y));
    let minPedDist = Infinity;

    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      const pPos = p.position || p.ped?.position;
      if (!pPos) {continue;}
      const dx = pPos.x - myPos.x;
      const dz = pPos.z - myPos.z;
      const dLong = dx * forward.x + dz * forward.z;
      const dLat = Math.abs(dx * right.x + dz * right.z);

      if (dLong > 0.5 && dLong < 25.0 && dLat < 2.2) {
        const pState = p.state || (p.pedAI && p.pedAI.state);
        if (pState === 'CROSSING' || pState === 'JAYWALKING' || dLat < 1.4) {
          if (dLong < minPedDist) {
            minPedDist = dLong;
          }
        }
      }
    }
    return minPedDist < Infinity ? Math.max(0.1, minPedDist - 2.0) : Infinity;
  }

  init() {}

  setRoute(route) {
    this.route = route || [];
    this.routeIndex = 0;
    this.state = NPC_STATE.FOLLOW_LANE;
    this._pickNextTarget();
    if (!this.currentSpeed || this.currentSpeed < 1.0) {
      const targetSpd = this._getTargetSpeed ? this._getTargetSpeed() : 8.0;
      this.currentSpeed = targetSpd * (0.65 + Math.random() * 0.35);
      this.desiredSpeed = targetSpd;
      this.currentAcceleration = 1.0;
    }
  }

  _pickNextTarget() {
    // If vehicle has an explicit mission escort or fixed path, follow it; otherwise allow random grid navigation
    if (!this.isRandomWanderer && this.route && this.route.length > 0 && this.routeIndex < this.route.length) {
      this.targetNode = this.route[this.routeIndex];
      let edge = null;
      if (this.vehicle.currentNode && this.roadGraph) {
        edge = this.roadGraph.getEdgeTo(this.vehicle.currentNode, this.targetNode);
      }
      if (edge) {
        this.currentEdge = edge;
        this.currentLane = this._pickInitialLane(edge);
        this.vehicle.routeProgress = 0;
        return;
      }
    }

    // ── Multi-Branch Weighted Random Turn Navigation (Straight 40%, Left 30%, Right 30%) ──
    if (this.vehicle.currentNode && this.vehicle.currentNode.neighbors && this.vehicle.currentNode.neighbors.length > 0) {
      const neighbors = this.vehicle.currentNode.neighbors;
      const prev = this._prevNode;
      // Exclude immediate 180° reverse U-turn unless dead-end (only 1 neighbor)
      const forwardNeighbors = (neighbors.length > 1 && prev) ? neighbors.filter(n => n !== prev) : neighbors;

      const curPos = this.vehicle.currentNode.position;
      const inForward = prev ? new THREE.Vector3().subVectors(curPos, prev.position).normalize() : new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y));
      const inRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), inForward).normalize();

      const candidates = forwardNeighbors.map(nb => {
        const outDir = new THREE.Vector3().subVectors(nb.position, curPos).normalize();
        const sideDot = inRight.dot(outDir);  // > 0.3 = right turn, < -0.3 = left turn
        let turnType = 'straight';
        let weight = 0.40;
        if (sideDot > 0.35) {
          turnType = 'right';
          weight = 0.30;
        } else if (sideDot < -0.35) {
          turnType = 'left';
          weight = 0.30;
        }
        return { node: nb, turnType, weight };
      });

      const totalWeight = candidates.reduce((sum, c) => sum + c.weight, 0);
      let rand = Math.random() * totalWeight;
      let chosen = candidates[0];
      for (const c of candidates) {
        if (rand < c.weight) {
          chosen = c;
          break;
        }
        rand -= c.weight;
      }

      const nb = chosen ? chosen.node : forwardNeighbors[Math.floor(Math.random() * forwardNeighbors.length)];
      const edge = this.roadGraph ? this.roadGraph.getEdgeTo(this.vehicle.currentNode, nb) : null;
      if (edge) {
        this._prevNode = this.vehicle.currentNode;
        this.targetNode = nb;
        this.currentEdge = edge;
        this.currentLane = this._pickInitialLane(edge);
        this.vehicle.routeProgress = 0;
        this.state = NPC_STATE.FOLLOW_LANE;
        return;
      }
    }

    if (this.trafficManager && this.trafficManager._assignRoute) {
      if (this.trafficManager._assignRoute(this.vehicle)) {
        return;
      }
    }

    this.state = NPC_STATE.COMPLETE;
  }

  _advanceRoute() {
    this.routeIndex++;
    if (this.targetNode) {
      this.vehicle.currentNode = this.targetNode;
    }
    // Keep the vehicle's edge in step with the AI's. The traffic manager
    // indexes vehicles per edge for the MOBIL grouping and the lane-clear
    // checks, and it read `vehicle.currentEdge` - which was written ONCE at
    // spawn and never updated, so every vehicle stayed filed under the edge
    // it was born on and the lead/follower relationships were computed
    // against cars that were elsewhere.
    if (this.vehicle && this.currentEdge) {
      this.vehicle.currentEdge = this.currentEdge;
    }
    this._pickNextTarget();
  }

  _getVehicleAhead() {
    if (!this.trafficManager || !this.vehicle) {return null;}
    const myPos = this.vehicle.position;
    if (!myPos) {return null;}
    const rotY = this.vehicle.rotation ? (typeof this.vehicle.rotation.y === 'number' ? this.vehicle.rotation.y : this.vehicle.rotation) : 0;
    const sinY = Math.sin(rotY);
    const cosY = Math.cos(rotY);
    let closestVeh = null;
    let closestDist = Infinity;
    const maxCheckDist = 45;
    const maxCheckDistSq = maxCheckDist * maxCheckDist;

    // Check other NPC vehicles
    const vehicles = this.trafficManager.vehicles || [];
    const vLen = vehicles.length;
    for (let i = 0; i < vLen; i++) {
      const v = vehicles[i];
      if (!v || v === this.vehicle || !v.position || !v.active) {continue;}
      const dx = v.position.x - myPos.x;
      const dz = v.position.z - myPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxCheckDistSq || dSq >= closestDist * closestDist) {continue;}

      const dist = Math.sqrt(dSq);
      const forwardDot = (dx * sinY + dz * cosY) / (dist || 1);
      const lateral = Math.abs(dx * cosY - dz * sinY);

      // Heading alignment check
      const vRot = v.rotation ? (typeof v.rotation.y === 'number' ? v.rotation.y : v.rotation) : (v.mesh ? v.mesh.rotation.y : 0);
      const vForwardX = Math.sin(vRot), vForwardZ = Math.cos(vRot);
      const headingDot = sinY * vForwardX + cosY * vForwardZ;

      // 1. Same-direction / same-lane trailing vehicle or curve leader
      if (forwardDot > 0.30 && headingDot > 0.35 && lateral < 1.9) {
        closestDist = dist;
        closestVeh = v;
      }
      // 2. Cross-traffic at intersection: only react if directly in front within narrow path (< 4.5m, lateral < 1.1m) and not clearing
      else if (forwardDot > 0.50 && dist < 4.5 && lateral < 1.1 && !this._clearingIntersection) {
        const vSpeed = Math.abs(v.speed !== undefined ? v.speed : (v.npcAI?.currentSpeed || 0));
        if (vSpeed > 0.8) {
          closestDist = dist;
          closestVeh = v;
        }
      }
    }

    // Check player vehicle (only track if player is driving and directly in our forward lane corridor)
    const p = this.trafficManager.game?.playerVehicle || this.trafficManager.game?.player;
    if (p && p.position && p !== this.vehicle) {
      const dx = p.position.x - myPos.x;
      const dz = p.position.z - myPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= maxCheckDistSq && dSq < closestDist * closestDist) {
        const dist = Math.sqrt(dSq);
        const forwardDot = (dx * sinY + dz * cosY) / (dist || 1);
        const lateral = Math.abs(dx * cosY - dz * sinY);
        // Only track if player is ahead in our direct lane corridor (not on the sidewalk or garage bay)
        if (forwardDot > 0.35 && lateral < 1.65) {
          closestDist = dist;
          closestVeh = p;
        }
      }
    }

    return closestVeh;
  }

  _getSignalAhead(signals) {
    if (!signals || !signals.length || !this.vehicle || !this.vehicle.position) {return null;}

    // If currently stopped in WAIT_SIGNAL, keep tracking the locked active signal until it turns green or is passed
    if (this.state === NPC_STATE.WAIT_SIGNAL && this._activeSignal) {
      if (signals.includes(this._activeSignal)) {
        const jx = (this._activeSignal.userData?.junctionX !== undefined) ? this._activeSignal.userData.junctionX : this._activeSignal.position.x;
        const jz = (this._activeSignal.userData?.junctionZ !== undefined) ? this._activeSignal.userData.junctionZ : this._activeSignal.position.z;
        const distToJunctionSq = (jx - this.vehicle.position.x) * (jx - this.vehicle.position.x) + (jz - this.vehicle.position.z) * (jz - this.vehicle.position.z);
        if (distToJunctionSq < 1225.0) { // 35.0m squared
          return this._activeSignal;
        }
      }
    }

    const myPos = this.vehicle.position;
    const rotY = this.vehicle.rotation ? (typeof this.vehicle.rotation.y === 'number' ? this.vehicle.rotation.y : this.vehicle.rotation) : 0;
    const sinY = Math.sin(rotY);
    const cosY = Math.cos(rotY);
    let nearestSignal = null;
    let nearestDist = Infinity;
    const maxSigDistSq = 45 * 45;

    for (let i = 0; i < signals.length; i++) {
      const sig = signals[i];
      const pos = sig.pos || sig.position || sig.mesh?.position;
      if (!pos) {continue;}

      const jx = (sig.userData?.junctionX !== undefined) ? sig.userData.junctionX : pos.x;
      const jz = (sig.userData?.junctionZ !== undefined) ? sig.userData.junctionZ : pos.z;

      const dx = jx - myPos.x;
      const dz = jz - myPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxSigDistSq || dSq >= nearestDist * nearestDist) {continue;}

      const dist = Math.sqrt(dSq);
      const forwardDot = (dx * sinY + dz * cosY) / (dist || 1);
      // Junction center must be ahead of us along road direction
      if (forwardDot > 0.25) {
        const lateral = Math.abs(dx * cosY - dz * sinY);
        const roadW = sig.userData?.roadWidth || 12;
        if (lateral > (roadW / 2 + 6.0)) {continue;}

        // Axis Matching: Match vehicle heading axis ('v' vs 'h') with signal control axis
        const isVehicleVertical = Math.abs(cosY) > Math.abs(sinY);
        if (sig.userData && sig.userData.axis) {
          if (isVehicleVertical && sig.userData.axis !== 'v') {continue;}
          if (!isVehicleVertical && sig.userData.axis !== 'h') {continue;}
        }

        nearestDist = dist;
        nearestSignal = sig;
      }
    }

    if (nearestSignal) {
      this._activeSignal = nearestSignal;
    }
    return nearestSignal;
  }

  _distanceToSignal(signal) {
    if (!signal || !this.vehicle || !this.vehicle.position) {return Infinity;}
    const pos = signal.pos || signal.position || signal.mesh?.position;
    if (!pos) {return Infinity;}
    const jx = (signal.userData?.junctionX !== undefined) ? signal.userData.junctionX : pos.x;
    const jz = (signal.userData?.junctionZ !== undefined) ? signal.userData.junctionZ : pos.z;
    const dx = jx - this.vehicle.position.x;
    const dz = jz - this.vehicle.position.z;
    return Math.sqrt(dx * dx + dz * dz);
  }

  _pickInitialLane(edge) {
    const lanes = edge.lanes || 1;
    if (lanes <= 1) {return 0;}
    // Preserve current lane if valid to prevent sudden lateral teleport/jump
    if (this.currentLane !== undefined && this.currentLane < lanes) {
      return this.currentLane;
    }
    if (this.profile.laneDiscipline > 0.8) {return 0;}
    return Math.min(this.currentLane || 0, lanes - 1);
  }

  update(dt, playerVehicle, signals) {
    this.reactionTimer -= dt;
    this.laneChangeCooldown = Math.max(0, this.laneChangeCooldown - dt);

    // Cascading horn reactions & cascade cooldown timers
    if (this._hornAlertTimer > 0) {this._hornAlertTimer = Math.max(0, this._hornAlertTimer - dt);}
    if (this._hornCascadeCooldown > 0) {this._hornCascadeCooldown = Math.max(0, this._hornCascadeCooldown - dt);}
    if (this._queuedHornTimer > 0) {
      this._queuedHornTimer -= dt;
      if (this._queuedHornTimer <= 0) {
        this.triggerHorn('CASCADE_REACTION');
      }
    }

    switch (this.state) {
      case NPC_STATE.IDLE:
        this._updateIdle(dt);
        break;
      case NPC_STATE.FOLLOW_LANE:
        this._updateFollowLane(dt, playerVehicle, signals);
        break;
      case NPC_STATE.OVERTAKE:
        this._updateOvertake(dt, playerVehicle);
        break;
      case NPC_STATE.WAIT_SIGNAL:
        this._updateWaitSignal(dt, signals);
        break;
      case NPC_STATE.SIDEWALK_DETOUR:
        this._updateSidewalkDetour(dt);
        break;
      case NPC_STATE.PARK:
        this._updatePark(dt);
        break;
      case NPC_STATE.COMPLETE:
        this._updateComplete(dt);
        break;
      case NPC_STATE.CRASH:
        this._updateCrash(dt);
        break;
      case NPC_STATE.PULL_OVER:
        this._updatePullOver(dt);
        break;
      case NPC_STATE.EMERGENCY_BRAKE:
        this._updateEmergencyBrake(dt);
        break;
      case NPC_STATE.DISTRACTED:
        this._updateDistracted(dt);
        break;
      case NPC_STATE.ROAD_RAGE:
        this._updateRoadRage(dt);
        break;
      case NPC_STATE.BUS_STOP:
        this._updateBusStop(dt);
        break;
      case NPC_STATE.YIELD:
        this._updateYield(dt, playerVehicle);
        break;
    }

    // Impatient / honk-happy drivers let the queue know they exist while held
    // at a red. `honkHappy` was declared on impatient_taxi and never read, so
    // Ansh's "HORN HORN" was only ever a subtitle.
    if (this.profile && this.profile.honkHappy && this.state === NPC_STATE.WAIT_SIGNAL) {
      this._honkHappyTimer = (this._honkHappyTimer || 0) + dt;
      if (this._honkHappyTimer >= 2.5) {
        this._honkHappyTimer = 0;
        this.triggerHorn('HONK_HAPPY');
      }
    } else {
      this._honkHappyTimer = 0;
    }

    // Bus-type vehicles check for approaching bus stops
    if (this.state === NPC_STATE.FOLLOW_LANE && this.vehicle?.userData?.type === 'bus') {
      this._checkBusStop();
    }

    this._applyPhysics(dt);
    this._checkTransitions(playerVehicle, signals, dt);
    this._checkEmergencyAvoidance(playerVehicle);

    // ── High-Reliability Anti-Deadlock & Stuck Detection ──
    // Never allow an NPC to remain permanently frozen at intersections or signals
    const isExempt = (this.state === NPC_STATE.PARK || this.state === NPC_STATE.CRASH || this.state === NPC_STATE.COMPLETE);
    // A full signal cycle is ~17 s; the watchdog in _updateWaitSignal gives up at 22 s,
    // so the shove below must not fire before that or every queued car runs the red.
    const isWaitingValidSignal = (this.state === NPC_STATE.WAIT_SIGNAL && this.waitTimer < 22.0);
    // Waiting for a reason (queue / player / red head ahead) is not being stuck.
    let hasReasonToWait = false;
    if (!isExempt && !isWaitingValidSignal && this.vehicle && this.vehicle.position) {
      try {
        const leadV = (typeof this._getVehicleAhead === 'function') ? this._getVehicleAhead() : null;
        if (leadV && leadV.position && this.vehicle.position.distanceTo(leadV.position) < 14.0) { hasReasonToWait = true; }
        const pp = this.trafficManager?.game?.player?.position;
        if (!hasReasonToWait && pp) {
          const fx = Math.sin(this.vehicle.rotation ? this.vehicle.rotation.y : 0);
          const fz = Math.cos(this.vehicle.rotation ? this.vehicle.rotation.y : 0);
          const dxp = pp.x - this.vehicle.position.x, dzp = pp.z - this.vehicle.position.z;
          const along = dxp * fx + dzp * fz;
          const lateral = Math.abs(dxp * fz - dzp * fx);
          if (along > 0 && along < 10.0 && lateral < 3.0) { hasReasonToWait = true; }
        }
        if (!hasReasonToWait && typeof this._getSignalAhead === 'function') {
          const sigAhead = this._getSignalAhead(signals);
          if (sigAhead) {
            const st = sigAhead.state || sigAhead.userData?.st || 'green';
            if (st !== 'green' && this._distanceToSignal(sigAhead) < 40.0) { hasReasonToWait = true; }
          }
        }
      } catch (eWait) { hasReasonToWait = false; }
    }

    if (hasReasonToWait || isWaitingValidSignal) { this._stuckTimer = 0; this._stuckCheckTimer = 0; }

    if (!isExempt && !isWaitingValidSignal && !hasReasonToWait && this.vehicle && this.vehicle.position) {
      this._stuckCheckTimer += dt;
      if (this._stuckCheckTimer >= 1.0) {
        this._stuckCheckTimer = 0;
        const vx = this.vehicle.position.x, vz = this.vehicle.position.z;
        const moved = Math.hypot(vx - (this._stuckLastX || vx), vz - (this._stuckLastZ || vz));
        if (moved < 0.6) {
          this._stuckTimer = (this._stuckTimer || 0) + 1.0;
        } else {
          this._stuckTimer = 0;
        }
        this._stuckLastX = vx;
        this._stuckLastZ = vz;

        const playerPos = this.trafficManager?.game?.player?.position;
        const distToPlayer = playerPos ? Math.hypot(vx - playerPos.x, vz - playerPos.z) : 100;
        const aheadVeh = (typeof this._getVehicleAhead === 'function') ? this._getVehicleAhead() : null;
        const frontBlocked = aheadVeh && aheadVeh.position && (this.vehicle.position.distanceTo(aheadVeh.position) < 5.0);

        // Phase 1: Rapid un-stuck recovery (at 2.0s) — advance forward if path in front is clear
        if (this._stuckTimer >= 2.0 && this._stuckTimer < 5.0) {
          if (!frontBlocked && this.state !== NPC_STATE.WAIT_SIGNAL) {
            this.state = NPC_STATE.FOLLOW_LANE;
            this.waitTimer = 0;
            this.signalViolation = false;
            this._committedToIntersection = true;
            this._clearingIntersection = true;
            if (this.route && this.route.length > 0 && this.routeIndex < this.route.length - 1 && this.vehicle.routeProgress >= 0.9) {
              this.routeIndex++;
              this._pickNextTarget();
            }
            this.desiredSpeed = Math.max(5.0, this._getTargetSpeed ? this._getTargetSpeed() : 7.0);
            this.currentSpeed = Math.max(this.currentSpeed, 3.0);
            this.currentAcceleration = (this.idmParams.aMax || 2.0) * 0.9;
          }
        } else if (this._stuckTimer >= 5.0) {
          // Phase 2: If stuck beyond 5s and far from player, quietly recycle. If near player and clear, force clear.
          if (distToPlayer > 60) {
            this._stuckTimer = 0;
            this._respawn();
          } else if (!frontBlocked) {
            this._stuckTimer = 0;
            this.state = NPC_STATE.FOLLOW_LANE;
            this._committedToIntersection = true;
            this._clearingIntersection = true;
            this.desiredSpeed = 6.0;
            this.currentSpeed = Math.max(this.currentSpeed, 3.5);
            this.currentAcceleration = (this.idmParams.aMax || 2.0);
          }
        }
      }
    }
  }

  _updateIdle(dt) {
    if (this.route.length > 0) {
      this.state = NPC_STATE.FOLLOW_LANE;
      this._pickNextTarget();
    }
  }

  _updateFollowLane(dt, playerVehicle, signals) {
    if (!this.currentEdge || !this.targetNode) {
      this._advanceRoute();
      return;
    }

    this.desiredSpeed = this._getTargetSpeed();
    const aheadVehicle = (typeof this._getVehicleAhead === 'function') ? this._getVehicleAhead() : null;
    const signalAhead = (typeof this._getSignalAhead === 'function') ? this._getSignalAhead(signals) : null;

    let virtualObstacleDist = Infinity;

    // 1. Red Signal Detection & Virtual Obstacle (stop-line aware)
    if (signalAhead && (signalAhead.state === 'red' || signalAhead.state === 'yellow')) {
      const distToJunction = this._distanceToSignal(signalAhead);
      const roadW = signalAhead.userData?.roadWidth || 12;
      const rwHalf = roadW / 2;
      const egoHalfD = (this.vehicle?.mesh?.userData?.halfD) || (this.idmParams?.length / 2) || 2.2;
      const distToStopLine = Math.max(0.1, distToJunction - (rwHalf + egoHalfD + 0.8));

      // If already entered junction or committed to clearing, continue clearing through
      if (this._committedToIntersection || this._clearingIntersection || distToJunction < (rwHalf + 2.0)) {
        this._committedToIntersection = true;
        this._clearingIntersection = true;
        // Check if fully cleared the other side of the junction
        if (distToJunction > (rwHalf + 4.0)) {
          this._committedToIntersection = false;
          this._clearingIntersection = false;
          this._activeSignal = null;
        }
      } else if (distToJunction < 45.0) {
        if (this.forceSignalViolation || (this.profile.signalCompliance < Math.random() && this.isRuleBreaker)) {
          this.signalViolation = true;
          this._committedToIntersection = true;
          this._clearingIntersection = true;
        } else {
          virtualObstacleDist = distToStopLine;
          if (distToStopLine < 3.0 && this.currentSpeed < 1.2) {
            this.state = NPC_STATE.WAIT_SIGNAL;
            this.waitTimer = 0;
            this._activeSignal = signalAhead;
            this._committedToIntersection = false;
            this._clearingIntersection = false;
          }
        }
      }
    } else {
      // Anti-gridlock box-blocking check: if entering on green but exit lane is stopped inside junction bounds, hold before stop line
      if (signalAhead && signalAhead.state === 'green' && aheadVehicle && aheadVehicle.position && !this._committedToIntersection) {
        const distToJunction = this._distanceToSignal(signalAhead);
        const rwHalf = (signalAhead.userData?.roadWidth || 12) / 2;
        const aheadSpd = aheadVehicle.npcAI ? (aheadVehicle.npcAI.currentSpeed || 0) : 5;
        if (distToJunction < rwHalf + 18.0 && distToJunction > rwHalf + 1.5 && aheadSpd < 0.8 && this.vehicle.position.distanceTo(aheadVehicle.position) < rwHalf * 2 + 8.0) {
          virtualObstacleDist = Math.min(virtualObstacleDist, Math.max(0.5, distToJunction - rwHalf - 2.6));
        }
      }
      if (this._committedToIntersection || this._clearingIntersection) {
        const distToJunction = signalAhead ? this._distanceToSignal(signalAhead) : 25;
        const roadW = signalAhead?.userData?.roadWidth || 12;
        if (distToJunction > (roadW / 2 + 4.0)) {
          this._committedToIntersection = false;
          this._clearingIntersection = false;
          this._activeSignal = null;
        }
      }
    }

    // 2. Pedestrian Crosswalk & Jaywalking Obstacle Detection
    const pedDist = this._getPedestrianObstacleAhead();
    if (pedDist < Infinity) {
      virtualObstacleDist = Math.min(virtualObstacleDist, pedDist);
    }

    // 3. Lead Vehicle Bumper-to-Bumper Distance and Speed
    let distToLead = Infinity;
    let vLead = 0;
    const vType = (this.vehicle?.type || this.vehicle?.userData?.npcType || 'car').toLowerCase();
    const isAuto = ['auto', 'auto_yellow'].includes(vType);
    const isBike = ['bike', 'splendor', 'activa', 'ktm', 'cycle'].includes(vType);

    if (aheadVehicle && aheadVehicle.position) {
      const centerDist = this.vehicle.position.distanceTo(aheadVehicle.position);
      const egoHalfD = (this.vehicle?.mesh?.userData?.halfD) || (this.idmParams.length / 2);
      const leadHalfD = (aheadVehicle.mesh?.userData?.halfD || aheadVehicle.userData?.halfD) || 2.2;
      distToLead = Math.max(0.1, centerDist - (egoHalfD + leadHalfD));
      if (aheadVehicle.npcAI && typeof aheadVehicle.npcAI.currentSpeed === 'number') {
        vLead = aheadVehicle.npcAI.currentSpeed;
      } else {
        const rawPlayerSpd = aheadVehicle.speed || 0;
        vLead = window.TrafficUnits ? window.TrafficUnits.playerSpeedToMs(rawPlayerSpd) : rawPlayerSpd * 30;
      }

      // ── Mumbai Micro-Behavior 1: Auto-Rickshaw Gap Probing ──
      // When auto following slow lead (s < 12m), add subtle lateral sinusoidal probing offset (+/- 0.8m)
      if (isAuto && distToLead < 12.0) {
        this._probePhase = (this._probePhase || Math.random() * Math.PI * 2) + dt * 2.0;
        this._autoProbeOffset = Math.sin(this._probePhase) * 0.8;
      } else {
        this._autoProbeOffset = (this._autoProbeOffset || 0) * Math.exp(-dt * 3.0);
      }

      // ── Mumbai Micro-Behavior 2: Two-Wheeler / Bike Lane Filtering ──
      // When bike behind slow/stopped traffic (vLead < 3.0 m/s or s < 12m), allow sub-lane filtering (+/- 1.2m)
      if (isBike && (vLead < 3.0 || distToLead < 12.0)) {
        if (!this._isFiltering) {
          this._isFiltering = true;
          this._filterOffset = (this.currentLane === 0 ? -1.2 : 1.2);
        }
        // Sub-lane filtering allows maintaining crawl speed (3.5 - 5.0 m/s) when corridor is clear
        this.desiredSpeed = Math.max(3.5, Math.min(5.0, this.desiredSpeed));
        // Effective perceived distance to lead is expanded as bike slips past the side
        distToLead = Math.max(distToLead, 8.0);
      } else if (isBike) {
        this._isFiltering = false;
        this._filterOffset = (this._filterOffset || 0) * Math.exp(-dt * 3.5);
      }

      // If queued/crawling behind slow lead vehicle and road has multiple lanes, evaluate overtake
      if (distToLead < this.followDistance * 0.75 && this.laneChangeCooldown <= 0 && !this.isChangingLane && this.profile.overtakeThreshold > 0.15) {
        this._attemptOvertake(aheadVehicle);
      }
    } else {
      this._autoProbeOffset = (this._autoProbeOffset || 0) * Math.exp(-dt * 3.0);
      this._filterOffset = (this._filterOffset || 0) * Math.exp(-dt * 3.5);
      this._isFiltering = false;

      // Keep-left return evaluation on multi-lane road when cruising in right lane with no lead
      if (this.currentLane > 0 && this.laneChangeCooldown <= 0 && !this.isChangingLane && this.currentEdge && (this.currentEdge.lanes || 1) > 1) {
        const returnMobil = this.evaluateMOBIL([this.currentLane - 1], this.trafficManager);
        if (returnMobil && returnMobil.shouldChange) {
          this._startLaneChange(returnMobil.targetLane);
        }
      }
    }

    // 4. Calculate continuous IDM acceleration
    let rawAccel = this.calculateIDMAcceleration(aheadVehicle, distToLead, vLead, virtualObstacleDist);

    // Apply cascading horn reaction defensive deceleration
    if (this._hornAlertTimer > 0) {
      rawAccel += (this._hornAlertDecel || -0.5) * (this._hornAlertTimer / 1.5);
    }

    // Never stop inside active intersection box: keep positive clearing momentum unless immediate lead vehicle ahead
    if (this._clearingIntersection || this._committedToIntersection) {
      if (!aheadVehicle || distToLead > 3.8) {
        rawAccel = Math.max(0.6, rawAccel);
      }
    }

    this.currentAcceleration = Math.max(-(this.idmParams.bMax || 8.0), Math.min(this.idmParams.aMax, rawAccel));

    this._steerTowardsTarget(dt);
    this._maintainLane(dt);
  }

  _updateOvertake(dt, playerVehicle) {
    this.overtakeTimer += dt;

    if (this.overtakePhase === 0) {
      if (!this.isChangingLane) {
        this.overtakePhase = 1;
      }
      this._maintainLane(dt);
    } else if (this.overtakePhase === 1) {
      this.desiredSpeed = this._getTargetSpeed() * 1.25;
      this._maintainLane(dt);
      if (this._overtakeComplete() && !this.isChangingLane && this.laneChangeCooldown <= 0) {
        this.overtakePhase = 2;
      }
    } else if (this.overtakePhase === 2) {
      const returnLane = Math.max(0, this.currentLane - 1);
      if (returnLane !== this.currentLane && !this.isChangingLane) {
        this._startLaneChange(returnLane);
      }
      this._maintainLane(dt);
      if (!this.isChangingLane) {
        this.state = NPC_STATE.FOLLOW_LANE;
        this.overtakeTarget = null;
        this.overtakePhase = 0;
        this.laneChangeCooldown = 3.0 + Math.random() * 2.0;
      }
    }

    if (this.overtakeTimer > 12.0) {
      this._abortOvertake();
    }
  }

  _updateWaitSignal(dt, signals) {
    this.waitTimer += dt;
    this.desiredSpeed = 0;
    const signal = (typeof this._getSignalAhead === 'function') ? this._getSignalAhead(signals) : null;
    const distToJunction = signal ? this._distanceToSignal(signal) : 5.0;
    const roadW = signal?.userData?.roadWidth || 12;
    const rwHalf = roadW / 2;
    const egoHalfD = (this.vehicle?.mesh?.userData?.halfD) || (this.idmParams?.length / 2) || 2.2;
    const stopDist = Math.max(0.1, distToJunction - (rwHalf + egoHalfD + 0.8));

    // Smooth braking to hold stop line
    // Green phase clearance, signal absence, or watchdog timeout
    const sigState = signal ? (signal.state || signal.userData?.st || 'green') : 'green';
    const isGreen = sigState === 'green';
    const noSignal = !signal;
    // Watchdog only for a genuine deadlock: one full cycle is ~17 s (red 7.5 s),
    // so anything under that makes ordinary cars run the red (it used to be 4.5 s).
    const timeout = this.waitTimer > 22.0;

    if (isGreen || noSignal || timeout) {
      this.state = NPC_STATE.FOLLOW_LANE;
      this.waitTimer = 0;
      this.signalViolation = false;
      this._committedToIntersection = true;
      this._clearingIntersection = true;
      this._activeSignal = null;
      this.desiredSpeed = Math.max(6.0, this._getTargetSpeed ? this._getTargetSpeed() : 8.0);
      this.currentSpeed = Math.max(this.currentSpeed, 3.5);
      this.currentAcceleration = (this.idmParams?.aMax || 2.0) * 0.9;
    } else if (this.waitTimer > 3.0 && (this.forceSignalViolation || (this.profile.patience < 0.40 && this.isRuleBreaker))) {
      this.signalViolation = true;
      this.state = NPC_STATE.FOLLOW_LANE;
      this._committedToIntersection = true;
      this._clearingIntersection = true;
      this._activeSignal = null;
      this.desiredSpeed = 5.5;
      this.currentSpeed = Math.max(this.currentSpeed, 3.0);
      this.currentAcceleration = (this.idmParams?.aMax || 2.0) * 0.8;
    }
  }

  _updateSidewalkDetour(dt) {
    this.state = NPC_STATE.FOLLOW_LANE;
    this.sidewalkTimer = 0;
  }

  _updatePark(dt) {
    this.desiredSpeed = 0;
    this.currentAcceleration = -(this.idmParams?.b || 2.0);
  }

  _updateComplete(dt) {
    this.desiredSpeed = 0;
    this.currentAcceleration = -(this.idmParams?.b || 2.0);
    // Seamlessly re-assign new route if road graph is active
    if (this.trafficManager && typeof this.trafficManager._assignRoute === 'function') {
      if (this.trafficManager._assignRoute(this.vehicle)) {
        this.state = NPC_STATE.FOLLOW_LANE;
        return;
      }
    }
    this._respawn();
  }

  _updateCrash(dt) {
    this.desiredSpeed = 0;
    this.currentAcceleration = -(this.idmParams?.bMax || 8.0);
    if (!this.crashTimer) {this.crashTimer = 0;}
    this.crashTimer += dt;
    if (this.crashTimer > 6) {
      this.crashTimer = 0;
      this._respawn();
    }
  }

  _updateYield(dt, playerVehicle) {
    this.desiredSpeed = 0;
    this.currentAcceleration = -(this.idmParams?.b || 2.0);
    const p = playerVehicle || (this.trafficManager?.game?.playerVehicle || this.trafficManager?.game?.player);
    if (!p || !p.position || this.vehicle.position.distanceTo(p.position) > 16) {
      this.state = NPC_STATE.FOLLOW_LANE;
      this.desiredSpeed = this._getTargetSpeed ? this._getTargetSpeed() : 6;
    }
    this._steerTowardsTarget(dt);
    this._maintainLane(dt);
  }

  _checkTransitions(playerVehicle, signals, dt) {
    if (playerVehicle) {
      this._reactToPlayer(playerVehicle);
    }
    if (this.state === NPC_STATE.FOLLOW_LANE && this._isAmbulanceNearby()) {
      this.state = NPC_STATE.PULL_OVER;
    }
  }

  /**
   * Calculates dynamic speed-dependent lookahead distance
   * @param {number|null} speed 
   * @returns {number}
   */
  calculateLookaheadDistance(speed = null) {
    const v = Math.max(0, speed !== null ? speed : this.currentSpeed);
    const kLook = 0.85;
    const Lmin = 3.5;
    const Lmax = 20.0;
    return calcAdaptiveLookahead(v, kLook, Lmin, Lmax);
  }

  /**
   * Computes Adaptive Pure Pursuit trajectory steering towards lookahead point on road spline
   * @param {number} dt 
   * @param {number|null} lookaheadDist 
   * @returns {{ alpha: number, kappa: number, steerAngle: number, yawRate: number, lookPoint: any, lookaheadDist: number }}
   */
  computePurePursuitSteering(dt, lookaheadDist = null) {
    if (!this.targetNode || !this.vehicle || !this.vehicle.position) {
      return { alpha: 0, kappa: 0, steerAngle: 0, yawRate: 0, lookPoint: null, lookaheadDist: 0 };
    }

    const v = Math.max(0, this.currentSpeed);
    const Ld = lookaheadDist !== null ? lookaheadDist : this.calculateLookaheadDistance(v);
    const wheelbase = this.idmParams?.wheelbase || 2.7;

    let lookPoint = null;

    if (this.currentEdge) {
      const edgeLen = Math.max(1.0, this.currentEdge.length || 100.0);
      const progress = Math.max(0, Math.min(1.0, this.vehicle.routeProgress || 0));
      const lookProgress = progress + (Ld / edgeLen);

      if (lookProgress <= 1.0) {
        lookPoint = this.currentEdge.getLaneCenter(this.currentLane, lookProgress);
      } else {
        // Lookahead extends into the next junction edge / route segment
        let nextEdge = null;
        if (this.route && this.route.length > 0 && this.routeIndex + 1 < this.route.length) {
          const nextNode = this.route[this.routeIndex + 1];
          if (this.roadGraph) {
            nextEdge = this.roadGraph.getEdgeTo(this.targetNode, nextNode);
          }
        }

        if (nextEdge) {
          const excessDist = (lookProgress - 1.0) * edgeLen;
          const nextEdgeLen = Math.max(1.0, nextEdge.length || 100.0);
          const nextProgress = Math.min(1.0, excessDist / nextEdgeLen);
          const nextLane = Math.min(this.currentLane, (nextEdge.lanes || 1) - 1);
          lookPoint = nextEdge.getLaneCenter(nextLane, nextProgress);
        } else {
          lookPoint = this.targetNode.position ? this.targetNode.position.clone() : null;
        }
      }
    }

    if (!lookPoint) {
      lookPoint = this.targetNode.position ? this.targetNode.position.clone() : this.vehicle.position.clone();
    }
    lookPoint.y = this.vehicle.position.y;

    const dx = lookPoint.x - this.vehicle.position.x;
    const dz = lookPoint.z - this.vehicle.position.z;
    const distToLook = Math.hypot(dx, dz);

    if (distToLook < 0.05) {
      return { alpha: 0, kappa: 0, steerAngle: 0, yawRate: 0, lookPoint, lookaheadDist: Ld };
    }

    const cosR = Math.cos(this.vehicle.rotation.y);
    const sinR = Math.sin(this.vehicle.rotation.y);
    const localX = dx * cosR - dz * sinR;
    const localZ = dx * sinR + dz * cosR;

    const effectiveSpeed = Math.max(v, 1.5);
    const pp = calcPurePursuit({ localX, localZ, Ld, wheelbase, speed: effectiveSpeed });

    const vType = (this.vehicle?.type || this.vehicle?.userData?.npcType || 'car').toLowerCase();
    let maxOmega = 1.8; // Car default: 1.8 rad/s
    if (['bike', 'splendor', 'activa', 'ktm', 'cycle', 'auto', 'auto_yellow'].includes(vType)) {
      maxOmega = 2.2;
    } else if (['bus', 'truck', 'ace'].includes(vType)) {
      maxOmega = 1.2;
    }

    const clampedYawRate = THREE.MathUtils.clamp(pp.yawRate, -maxOmega, maxOmega);

    return {
      alpha: pp.alpha,
      kappa: pp.kappa,
      steerAngle: pp.steerAngle,
      yawRate: clampedYawRate,
      lookPoint,
      lookaheadDist: Ld
    };
  }

  _steerTowardsTarget(dt) {
    if (!this.targetNode) {return;}
    const toTarget = new THREE.Vector3().subVectors(this.targetNode.position, this.vehicle.position);
    toTarget.y = 0;
    const dist = toTarget.length();
    if (dist < 4.5 || ((this.vehicle.routeProgress || 0) >= 0.98 && dist < 8.0)) {
      this._advanceRoute();
      if (!this.targetNode) {return;}
    }

    const steering = this.computePurePursuitSteering(dt);
    this.vehicle.rotation.y += steering.yawRate * dt;
    while (this.vehicle.rotation.y > Math.PI) {this.vehicle.rotation.y -= Math.PI * 2;}
    while (this.vehicle.rotation.y < -Math.PI) {this.vehicle.rotation.y += Math.PI * 2;}

    // Predictive pre-turn amber indicator ~25m (~1.8s) before intersection turns
    this._upcomingTurnSide = null;
    if (dist < 28 && this.vehicle.route && this.vehicle.route.length > 0) {
      const nextIdx = (this.vehicle.routeIndex || 0) + 1;
      const nextNode = this.vehicle.route[nextIdx];
      if (nextNode && nextNode.position) {
        const curDx = this.targetNode.position.x - this.vehicle.position.x;
        const curDz = this.targetNode.position.z - this.vehicle.position.z;
        const nxtDx = nextNode.position.x - this.targetNode.position.x;
        const nxtDz = nextNode.position.z - this.targetNode.position.z;
        const cLen = Math.hypot(curDx, curDz) || 1;
        const nLen = Math.hypot(nxtDx, nxtDz) || 1;
        const dot = (curDx * nxtDx + curDz * nxtDz) / (cLen * nLen);
        if (dot < 0.86) {
          const crossY = curDz * nxtDx - curDx * nxtDz;
          this._upcomingTurnSide = crossY > 0 ? 'R' : 'L';
        }
      }
    }
  }

  _maintainLane(dt) {
    if (!this.currentEdge) {return;}
    const progress = Math.max(0, Math.min(1, this.vehicle.routeProgress || 0));

    // Dynamic lateral offset combining auto probing, bike filtering, and defensive yielding
    let subLaneOffset = (this._autoProbeOffset || 0) + (this._filterOffset || 0);
    if (this._hornAlertTimer > 0 && this._hornYieldOffset) {
      subLaneOffset += this._hornYieldOffset * (this._hornAlertTimer / 1.5);
    }

    const forward = this.currentEdge.getForwardVector ? this.currentEdge.getForwardVector(this.vehicle.currentNode || this.targetNode) : new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y));
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward).normalize();

    if (this.isChangingLane) {
      this.laneChangeProgress += dt / Math.max(0.1, this.laneChangeDuration);
      const u = Math.max(0, Math.min(1, this.laneChangeProgress));
      // Smooth sinusoidal transition curve: 0.5 * (1 - cos(pi * u))
      const blend = 0.5 * (1 - Math.cos(Math.PI * u));

      const startCenter = this.currentEdge.getLaneCenter(this.laneChangeStartLane, progress);
      const targetCenter = this.currentEdge.getLaneCenter(this.laneChangeTargetLane, progress);
      if (startCenter && targetCenter) {
        const laneCenter = new THREE.Vector3().lerpVectors(startCenter, targetCenter, blend);
        if (Math.abs(subLaneOffset) > 0.01) {
          laneCenter.addScaledVector(right, subLaneOffset);
        }
        const toCenter = new THREE.Vector3().subVectors(laneCenter, this.vehicle.position);
        toCenter.y = 0;
        const latError = toCenter.dot(right);
        if (Math.abs(latError) > 0.005) {
          const convergence = 1.0 - Math.exp(-dt * 5.0);
          this.vehicle.position.addScaledVector(right, latError * convergence);
        }
      }

      if (this.laneChangeProgress >= 1.0) {
        this.currentLane = this.laneChangeTargetLane;
        if (this.vehicle) {
          this.vehicle.currentLane = this.currentLane;
          this.vehicle.targetLane = this.currentLane;
        }
        this.isChangingLane = false;
        this.laneChangeProgress = 0;
      }
    } else {
      const laneCenter = this.currentEdge.getLaneCenter(this.currentLane, progress);
      if (!laneCenter) {return;}

      if (Math.abs(subLaneOffset) > 0.01) {
        laneCenter.addScaledVector(right, subLaneOffset);
      }

      // Strict lateral projection onto road normal (zero longitudinal interference with physics)
      const toCenter = new THREE.Vector3().subVectors(laneCenter, this.vehicle.position);
      toCenter.y = 0;
      const latError = toCenter.dot(right);
      if (Math.abs(latError) > 0.005) {
        const blend = 1.0 - Math.exp(-dt * 4.5);
        this.vehicle.position.addScaledVector(right, latError * blend);
      }
    }
  }

  _attemptOvertake(vehicle) {
    if (!this.currentEdge || this.currentEdge.lanes < 2 || this.isChangingLane || this.laneChangeCooldown > 0) {return;}
    const mobil = this.evaluateMOBIL(null, this.trafficManager);
    if (mobil && mobil.shouldChange && mobil.targetLane !== this.currentLane) {
      this.state = NPC_STATE.OVERTAKE;
      this.overtakeTarget = vehicle;
      this.overtakeTimer = 0;
      this.overtakePhase = 0;
      this._startLaneChange(mobil.targetLane);
    }
  }

  _isLaneClear(lane, ignoreVehicle) {
    if (!this.currentEdge) {return false;}
    const forward = this.currentEdge.getForwardVector(this.vehicle.currentNode || this.targetNode);
    let vehicles = [];
    if (this.trafficManager && typeof this.trafficManager.getVehiclesOnEdge === 'function') {
      vehicles = this.trafficManager.getVehiclesOnEdge(this.currentEdge.id) || [];
    }
    if (!vehicles.length && this.trafficManager && this.trafficManager.vehicles) {
      vehicles = this.trafficManager.vehicles.filter(v => v && v.active && v.currentEdge === this.currentEdge);
    }
    return !vehicles.some(v => {
      if (v === this.vehicle || v === ignoreVehicle || !v.position) {return false;}
      const vLane = typeof v.currentLane === 'number' ? v.currentLane : (v.npcAI?.currentLane || 0);
      if (vLane !== lane) {return false;}
      const toV = new THREE.Vector3().subVectors(v.position, this.vehicle.position);
      const dLong = toV.dot(forward);
      return dLong > -8 && dLong < 25;
    });
  }

  _initiateOvertake() {
    if (!this.isChangingLane && this.currentEdge) {
      const target = this.currentLane < (this.currentEdge.lanes || 1) - 1 ? this.currentLane + 1 : (this.currentLane > 0 ? this.currentLane - 1 : 0);
      this._startLaneChange(target);
    }
  }

  _executeOvertake(dt) {
    this.desiredSpeed = this._getTargetSpeed() * 1.25;
    this._maintainLane(dt);
  }

  _overtakeComplete() {
    if (!this.overtakeTarget || !this.overtakeTarget.position) {return true;}
    const toTarget = new THREE.Vector3().subVectors(this.overtakeTarget.position, this.vehicle.position);
    const forward = new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y));
    return toTarget.dot(forward) < -6;
  }

  _returnToLane(dt) {
    this.desiredSpeed = this._getTargetSpeed();
    this._maintainLane(dt);
  }

  _laneReturnComplete() {
    if (!this.currentEdge) {return true;}
    const laneCenter = this.currentEdge.getLaneCenter(this.currentLane, this.vehicle.routeProgress || 0);
    if (!laneCenter) {return true;}
    return this.vehicle.position.distanceTo(laneCenter) < 1.0;
  }

  _abortOvertake() {
    this.state = NPC_STATE.FOLLOW_LANE;
    this.overtakeTimer = 0;
    this.overtakeTarget = null;
    this.overtakePhase = 0;
    this.laneChangeCooldown = 4.0;
  }

  _findParkingSpot() {
    const spots = this.trafficManager.getAvailableParkingSpots(this.vehicle.position, 50);
    if (spots.length > 0) {
      this.parkingSpot = spots[0];
    } else {
      this.state = NPC_STATE.COMPLETE;
    }
  }

  _steerTowardsSpot(dt) {
    if (!this.parkingSpot) {return;}
    const toSpot = new THREE.Vector3().subVectors(this.parkingSpot.position, this.vehicle.position);
    toSpot.y = 0;
    const desiredDir = toSpot.normalize();
    const currentDir = new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y));
    let angle = Math.atan2(desiredDir.x, desiredDir.z) - Math.atan2(currentDir.x, currentDir.z);
    while (angle > Math.PI) {angle -= Math.PI * 2;}
    while (angle < -Math.PI) {angle += Math.PI * 2;}
    const maxTurn = (this.vehicle.stats?.turn || 0.05) * dt * 60 * 0.5;
    this.vehicle.rotation.y += THREE.MathUtils.clamp(angle, -maxTurn, maxTurn);
  }

  _alignForParking(dt) {
    if (!this.parkingSpot) {return;}
    const targetRot = this.parkingSpot.rotation;
    let diff = targetRot - this.vehicle.rotation.y;
    while (diff > Math.PI) {diff -= Math.PI * 2;}
    while (diff < -Math.PI) {diff += Math.PI * 2;}
    const maxTurn = (this.vehicle.stats?.turn || 0.05) * dt * 60 * 0.3;
    this.vehicle.rotation.y += THREE.MathUtils.clamp(diff, -maxTurn, maxTurn);
  }

  _isNearPlayer(player) {
    return this.vehicle.position.distanceTo(player.position) < 30;
  }

  triggerHorn(reason = 'HORN_ALERT') {
    // Silence-zone law: no honking near schools/hospitals (MV Act). Flash lights instead.
    try {
      const cfg = this.trafficManager?.game?.mapCfg || this.trafficManager?.levelConfig;
      if (cfg && (cfg.isSilenceZone || cfg.hasSchool) && this.vehicle?.position) {
        const sz = cfg.schoolZ !== undefined ? cfg.schoolZ : 0;
        if (Math.abs(this.vehicle.position.z - sz) < 150) {
          if (typeof this._flashLights === 'function') {this._flashLights();}
          return;
        }
      }
    } catch (e) {}
    if (this.profile?.neverHonks) {return;}
    if (this.trafficManager?.audio) {
      // TrafficAudio maps a horn-voice name to pitch and defaults when none is
      // set. The old guard required `vehicle.hornSound`, which is never
      // assigned, so every NPC horn fell through to the thin UI beep.
      this.trafficManager.audio.playHorn(this.vehicle?.hornSound);
    } else if (typeof window !== 'undefined' && window.sfx && window.sfx.play) {
      window.sfx.play('horn');
    }
    if (this.trafficManager && typeof this.trafficManager.propagateHornReaction === 'function' && this.vehicle && this.vehicle.position) {
      this.trafficManager.propagateHornReaction(this.vehicle.position, this.vehicle, 15.0);
    }
  }

  _honk() {
    this.triggerHorn('HONK');
  }

  receiveHornAlert(sourcePos, sourceVehicle) {
    this._hornAlertTimer = 1.5;
    this._hornAlertDecel = -0.5;
    // Calculate defensive lateral nudge away from horn source (towards road curb / edge)
    this._hornYieldOffset = (Math.random() > 0.5 ? 0.3 : -0.3);

    // Cascading horn reaction with cooldown
    if (!this._hornCascadeCooldown || this._hornCascadeCooldown <= 0) {
      this._hornCascadeCooldown = 5.0;
      const agg = this.profile?.aggression || 0.5;
      const cascadeProb = agg * 0.65;
      if (Math.random() < cascadeProb) {
        this._queuedHornTimer = 0.3 + Math.random() * 0.3; // 0.3-0.6s delayed horn
      }
    }
  }

  _flashLights() {
    this.vehicle.flashHighBeams = true;
    setTimeout(() => { this.vehicle.flashHighBeams = false; }, 200);
  }


  _updatePullOver(dt) {
    this.pullOverTimer = (this.pullOverTimer || 0) + dt;

    if (this.currentEdge) {
      const curbPos = this.currentEdge.getLaneCenter(0, this.vehicle.routeProgress);
      const right = new THREE.Vector3().crossVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y))
      );
      const targetPos = curbPos.clone().addScaledVector(right, -3);
      const toTarget = new THREE.Vector3().subVectors(targetPos, this.vehicle.position);
      toTarget.y = 0;
      if (toTarget.length() > 0.5) {
        const desiredDir = toTarget.normalize();
        const currentDir = new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y));
        let angle = Math.atan2(desiredDir.x, desiredDir.z) - Math.atan2(currentDir.x, currentDir.z);
        while (angle > Math.PI) {angle -= Math.PI * 2;}
        while (angle < -Math.PI) {angle += Math.PI * 2;}
        this.vehicle.rotation.y += THREE.MathUtils.clamp(angle, -this.vehicle.stats.turn * dt * 60 * 0.5, this.vehicle.stats.turn * dt * 60 * 0.5);
      }
    }
    this.desiredSpeed = 0;
    this.currentAcceleration = -(this.idmParams?.b || 2.0) * 0.8;

    if (this.pullOverTimer > 8 || !this._isAmbulanceNearby()) {
      this.state = NPC_STATE.FOLLOW_LANE;
      this.pullOverTimer = 0;
      this.desiredSpeed = this._getTargetSpeed();
    }
  }


  _updateDistracted(dt) {
    this.distractTimer += dt;

    this.vehicle.rotation.y += (Math.random() - 0.5) * 0.003;

    this.desiredSpeed = this._getTargetSpeed() * 0.5;
    this.currentAcceleration = this.calculateIDMAcceleration(null, Infinity, 0, Infinity);

    if (this.distractTimer > 2 + Math.random() * 3) {
      this.state = NPC_STATE.FOLLOW_LANE;
      this.distractTimer = 0;
      this.desiredSpeed = this._getTargetSpeed();
    }
  }


  _updateRoadRage(dt) {
    this.rageTimer += dt;

    this.desiredSpeed = this._getTargetSpeed() * 1.2;

    if (this.rageTimer % 1.5 < dt) {this._honk();}

    if (this.rageTimer % 2 < dt) {this._flashLights();}

    this.followDistance = 5;
    this.currentAcceleration = this.calculateIDMAcceleration(null, Infinity, 0, Infinity);

    if (this.rageTimer > 6) {
      this.state = NPC_STATE.FOLLOW_LANE;
      this.rageTimer = 0;
      this.rageLevel = 0;
      this.followDistance = this.idmParams.s0 + this.idmParams.v0 * this.idmParams.T;
      this.desiredSpeed = this._getTargetSpeed();
    }
  }

  // ── BUS STOP LOGIC ──────────────────────────────────────────────────────────

  _checkBusStop() {
    if (!this.vehicle || !this.vehicle.position) {return;}
    const stops = this.trafficManager?.game?.busStops;
    if (!stops || !stops.length) {return;}
    if (this._busStopCooldowns == null) {this._busStopCooldowns = {};}

    const myPos = this.vehicle.position;
    const myFwd = new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y));

    for (let i = 0; i < stops.length; i++) {
      const bs = stops[i];
      if (this._busStopCooldowns[i]) {continue;} // already visited this stop recently
      const dx = bs.x - myPos.x, dz = bs.z - myPos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > 18) {continue;}
      const fwd = (dx * myFwd.x + dz * myFwd.z) / (dist || 1);
      if (fwd < 0.3) {continue;} // stop is behind us

      // Approaching bus stop — begin docking
      this._currentBusStopIdx = i;
      this._busStopTimer = 0;
      this._busStopDuration = 5 + Math.random() * 4; // 5-9 seconds
      this._busStopCooldowns[i] = true;
      setTimeout(() => { if (this._busStopCooldowns) {this._busStopCooldowns[i] = false;} }, 90000); // re-enable after 90s
      this.state = NPC_STATE.BUS_STOP;
      this._busPassengers = [];
      this._passengerSpawned = false;
      return;
    }
  }

  _updateBusStop(dt) {
    this._busStopTimer += dt;
    this.desiredSpeed = 0;
    this.currentAcceleration = -(this.idmParams?.b || 2.0) * 1.5;

    // Spawn passengers at 1.5s mark
    if (!this._passengerSpawned && this._busStopTimer >= 1.5) {
      this._passengerSpawned = true;
      this._spawnBusPassengers();
    }

    // Clear passengers at 75% of dwell time
    if (this._passengerSpawned && this._busStopTimer >= this._busStopDuration * 0.75) {
      this._despawnBusPassengers();
    }

    // Resume after full dwell time
    if (this._busStopTimer >= this._busStopDuration) {
      this.state = NPC_STATE.FOLLOW_LANE;
      this.desiredSpeed = this._getTargetSpeed ? this._getTargetSpeed() : 6;
    }
  }

  _spawnBusPassengers() {
    if (!this.vehicle || !this.vehicle.position) {return;}
    const scene = this.trafficManager?.game?.scene;
    if (!scene) {return;}

    const THREE_local = window.THREE || (typeof THREE !== 'undefined' ? THREE : null);
    if (!THREE_local) {return;}

    const boardCount   = 2 + Math.floor(Math.random() * 3); // 2–4 boarding
    const alightCount  = 1 + Math.floor(Math.random() * 3); // 1–3 alighting
    const skinColors   = [0xf5cba7, 0xe0a96d, 0xc68642, 0x8d5524, 0x603813];
    const clothColors  = [0x3498db, 0xe74c3c, 0x2ecc71, 0x9b59b6, 0xf39c12, 0x1abc9c, 0xe67e22];

    const toonGrad = window._toonGrad;

    const makePassenger = (x, z, standing) => {
      const g = new THREE_local.Group();
      const skin = skinColors[Math.floor(Math.random() * skinColors.length)];
      const cloth = clothColors[Math.floor(Math.random() * clothColors.length)];
      const clothMat = new THREE_local.MeshToonMaterial({ color: cloth, gradientMap: toonGrad });
      const skinMat  = new THREE_local.MeshToonMaterial({ color: skin,  gradientMap: toonGrad });

      // Torso
      const torso = new THREE_local.Mesh(new THREE_local.BoxGeometry(0.5, 0.65, 0.3), clothMat);
      torso.position.y = 0.9;
      g.add(torso);
      // Head
      const head = new THREE_local.Mesh(new THREE_local.SphereGeometry(0.22, 8, 6), skinMat);
      head.position.y = 1.45;
      g.add(head);
      // Legs
      [-0.13, 0.13].forEach(lx => {
        const leg = new THREE_local.Mesh(new THREE_local.BoxGeometry(0.2, 0.55, 0.25), clothMat);
        leg.position.set(lx, 0.35, 0);
        g.add(leg);
      });
      // Arms
      [-0.32, 0.32].forEach(ax => {
        const arm = new THREE_local.Mesh(new THREE_local.BoxGeometry(0.18, 0.52, 0.2), clothMat);
        arm.position.set(ax, 0.88, 0);
        g.add(arm);
      });

      g.position.set(x, 0, z);
      g.rotation.y = Math.random() * Math.PI * 2;
      g.userData = { isBusPassenger: true };
      scene.add(g);
      this._busPassengers.push(g);

      // Animate: walk toward/away from bus
      const busX = this.vehicle.position.x, busZ = this.vehicle.position.z;
      const targetX = standing ? busX + (Math.random()-0.5)*2 : x + (Math.random()-0.5)*4 + 4;
      const targetZ = standing ? busZ + (Math.random()-0.5)*2 : z + (Math.random()-0.5)*4 + 4;
      const walkDist = Math.hypot(targetX - x, targetZ - z);
      const walkDur  = 1.5 + walkDist / 3;
      const startTime = performance.now();

      const animate = () => {
        if (!g.parent) {return;}
        const elapsed = (performance.now() - startTime) / 1000;
        const t = Math.min(elapsed / walkDur, 1);
        g.position.x = x + (targetX - x) * t;
        g.position.z = z + (targetZ - z) * t;
        // Bob
        g.position.y = Math.abs(Math.sin(elapsed * 4)) * 0.06;
        if (t < 1) {requestAnimationFrame(animate);}
        else if (standing) {
          // Boarding passenger disappears into bus
          if (g.parent) {scene.remove(g);}
        }
      };
      requestAnimationFrame(animate);
    };

    const vpos = this.vehicle.position;
    const side = 4; // passengers appear beside the bus
    // Alighting passengers come from bus door
    for (let i = 0; i < alightCount; i++) {
      makePassenger(vpos.x + (Math.random()-0.5)*2, vpos.z + side + i*1.2, false);
    }
    // Boarding passengers come from sidewalk
    for (let i = 0; i < boardCount; i++) {
      makePassenger(vpos.x + (Math.random()-0.5)*3, vpos.z + side + 3 + i*1.2, true);
    }
  }

  _despawnBusPassengers() {
    const scene = this.trafficManager?.game?.scene;
    if (!scene) {return;}
    (this._busPassengers || []).forEach(p => {
      if (p.parent) {scene.remove(p);}
    });
    this._busPassengers = [];
  }

  // ── END BUS STOP LOGIC ──────────────────────────────────────────────────────

  _isAmbulanceNearby() {
    if (!this.trafficManager || !this.trafficManager.vehicles) {return false;}
    const myPos = this.vehicle.position;
    for (const v of this.trafficManager.vehicles) {
      if (v === this.vehicle) {continue;}
      // The vehicle record has no userData of its own - the type lives on the
      // mesh. The old `v.userData.isAmb` was therefore undefined for every
      // vehicle, so the pull-over for an ambulance never happened and the
      // "yield to the ambulance" behaviour was dead code.
      const vType = (v.type) || (v.mesh && v.mesh.userData && v.mesh.userData.npcType);
      const isAmb = vType === 'ambulance' || (v.mesh && v.mesh.userData && v.mesh.userData.isAmb);
      if (isAmb && v.position.distanceTo(myPos) < 80) {

        const forward = new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y));
        const toAmb = new THREE.Vector3().subVectors(v.position, myPos);
        if (toAmb.dot(forward) < 0) {return true;}
      }
    }
    return false;
  }


  _updateEmergencyBrake(dt) {
    this.emergencyBrakeTimer = (this.emergencyBrakeTimer || 0) + dt;
    this.desiredSpeed = 0;
    this.currentAcceleration = -(this.idmParams?.bMax || 8.0);
    if (this.vehicle.brakeLights) {this.vehicle.brakeLights.intensity = 3;}

    if (this.currentSpeed < 0.1 || this.emergencyBrakeTimer > 3) {
      this.state = NPC_STATE.FOLLOW_LANE;
      this.emergencyBrakeTimer = 0;
      this.desiredSpeed = this._getTargetSpeed();
    }
  }


  _checkEmergencyAvoidance(playerVehicle) {
    if (this.state === NPC_STATE.CRASH || this.state === NPC_STATE.EMERGENCY_BRAKE) {return;}
    if (this.currentSpeed < 0.8) {return;}
    const myPos = this.vehicle.position;
    if (!myPos) {return;}
    const rotY = this.vehicle.rotation.y;
    const fx = Math.sin(rotY), fz = Math.cos(rotY);
    const checkRadiusSq = 16 * 16;

    const p = playerVehicle || (this.trafficManager?.game?.playerVehicle || this.trafficManager?.game?.player);
    if (p && p.position) {
      const dx = p.position.x - myPos.x, dz = p.position.z - myPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < checkRadiusSq) {
        const proj = dx * fx + dz * fz;
        const lateralOffset = Math.abs(dx * fz - dz * fx);
        if (proj > 0 && proj < 9.0 && distSq < 56.25 && lateralOffset < 1.4) {
          this.state = NPC_STATE.EMERGENCY_BRAKE;
          this.emergencyBrakeTimer = 0;
          this.currentAcceleration = -Math.max(6.0, this.idmParams.bMax || 8.0);
          return;
        }
      }
    }

    const vehicles = this.trafficManager && this.trafficManager.vehicles;
    if (!vehicles) {return;}
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v || v === this.vehicle || !v.position || !v.active) {continue;}
      const dx = v.position.x - myPos.x, dz = v.position.z - myPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > checkRadiusSq) {continue;}

      const proj = dx * fx + dz * fz;
      if (proj <= 0 || proj >= 9.0 || distSq >= 56.25) {continue;}

      const lateralOffset = Math.abs(dx * fz - dz * fx);
      if (lateralOffset >= 1.8) {continue;}

      const vSpeed = Math.abs(v.speed !== undefined ? v.speed : (v.npcAI?.currentSpeed || 0));
      const vState = v.npcAI?.state;
      if ((vSpeed < 0.5 || vState === 'WAIT_SIGNAL' || vState === 'PARK') && (lateralOffset > 1.05 || distSq > 20.25)) {
        continue;
      }

      const vRot = v.rotation ? (typeof v.rotation.y === 'number' ? v.rotation.y : v.rotation) : (v.mesh ? v.mesh.rotation.y : 0);
      const headingDot = fx * Math.sin(vRot) + fz * Math.cos(vRot);
      if (headingDot < 0.30 && lateralOffset > 1.15) {continue;}

      this.state = NPC_STATE.EMERGENCY_BRAKE;
      this.emergencyBrakeTimer = 0;
      this.currentAcceleration = -Math.max(6.0, this.idmParams.bMax || 8.0);
      this._honk();
      return;
    }
  }


  _reactToPlayer(player) {
    const dist = this.vehicle.position.distanceTo(player.position);
    const aggression = this.profile.aggression;


    if (aggression > 0.5 && dist < 15 && Math.random() < 0.02) {
      this._honk();
    }


    if (dist < 20) {
      const forward = new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y));
      const toPlayer = new THREE.Vector3().subVectors(player.position, this.vehicle.position);
      const proj = toPlayer.dot(forward);
      if (proj > 0 && proj < 16) {
        this.desiredSpeed = Math.min(this.desiredSpeed, Math.max(0, (proj - 4) * 0.7));
        if (proj < 7) {
          this.state = (window.NPC_STATE && window.NPC_STATE.YIELD) || 'YIELD';
        }
      }
    }


    if (aggression > 0.6 && dist < 20 && this.currentSpeed > 3) {
      const right = new THREE.Vector3().crossVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(Math.sin(this.vehicle.rotation.y), 0, Math.cos(this.vehicle.rotation.y))
      );
      const toPlayer = new THREE.Vector3().subVectors(player.position, this.vehicle.position);
      const lateral = right.dot(toPlayer);
      if (Math.abs(lateral) < 3 && Math.random() < 0.005) {
        this.vehicle.rotation.y += (lateral > 0 ? -1 : 1) * 0.02;
      }
    }


    if (aggression < 0.2 && dist < 25 && Math.random() < 0.01) {
      this.desiredSpeed *= 0.8;
    }



    if (this.profileKey === 'teen' && this.state === NPC_STATE.FOLLOW_LANE) {
      if (Math.random() < this.distractChance * 2) {
        this.state = NPC_STATE.DISTRACTED;
        this.distractTimer = 0;
      }
    }

    if (this.profileKey === 'elderly' && this.reactionTimer <= 0) {
      this.reactionTimer = 0.3 + Math.random() * 0.6;
    }

    if (this.profileKey === 'delivery' && this.routeIndex >= this.route.length - 1) {
      if (this.state === NPC_STATE.FOLLOW_LANE && Math.random() < 0.005) {
        this.desiredSpeed = 0;
        this.currentAcceleration = -(this.idmParams?.b || 2.0);
        this._honk();
      }
    }

    if (this.profileKey === 'tourist' && this.state === NPC_STATE.FOLLOW_LANE) {
      if (Math.random() < 0.002) {
        this.vehicle.rotation.y += (Math.random() - 0.5) * 0.08;
      }
    }
  }


  _getTargetSpeed() {
    const baseSpeed = this.currentEdge ? this.currentEdge.speedLimit / 3.6 : 10;
    const offset = this._speedVarianceOffset !== undefined ? this._speedVarianceOffset : 0;
    let speed = Math.max(2, baseSpeed * (1 + offset));

    const tm = this.trafficManager;
    if (tm && tm.game) {
      const cfg = tm.game.mapCfg;
      if (cfg) {
        if (cfg.hasRain || cfg.hasPuddles) {speed *= 0.75;}
        if (cfg.isNight) {speed *= 0.85;}
        // School-zone caution: every NPC slows near the school gate (MV Act Sec 183).
        // schoolCareful profiles (parents, buses) slow earlier and harder.
        if ((cfg.hasSchool || cfg.isSilenceZone) && cfg.schoolZ !== undefined && this.vehicle?.position) {
          const dz = Math.abs(this.vehicle.position.z - cfg.schoolZ);
          const limit = (cfg.schoolSpeedLimit || 20) / 3.6;
          const careful = this.profile?.schoolCareful ? 1.6 : 1.0;
          if (dz < 130 * careful) {speed = Math.min(speed, limit * (this.profile?.schoolCareful ? 0.9 : 1.0));}
        }
      }
    }
    const vType = (this.vehicle?.type || this.vehicle?.userData?.npcType || 'car').toLowerCase();
    const classProfile = (typeof VehicleClassProfiles !== 'undefined' && VehicleClassProfiles[vType]) ? VehicleClassProfiles[vType] : null;
    if (classProfile && typeof classProfile.v0 === 'number') {
      speed = Math.min(speed, classProfile.v0 * 1.15);
    }
    return speed;
  }

  _applyPhysics(dt) {
    const a = this.currentAcceleration !== undefined ? this.currentAcceleration : 0;
    this.currentSpeed = Math.max(0, this.currentSpeed + a * dt);
    if (this.currentSpeed < 0.01 && a <= 0) {
      this.currentSpeed = 0;
    }
    this.vehicle.speed = this.currentSpeed;

    const forward = new THREE.Vector3(
      Math.sin(this.vehicle.rotation.y),
      0,
      Math.cos(this.vehicle.rotation.y)
    );
    this.vehicle.velocity.copy(forward).multiplyScalar(this.currentSpeed);
    this.vehicle.position.addScaledVector(this.vehicle.velocity, dt);
    this.vehicle.routeProgress += this.currentSpeed * dt / (this.currentEdge?.length || 100);
  }

  _respawn() {
    this.vehicle.velocity.set(0, 0, 0);
    this.currentSpeed = 0;
    this.state = NPC_STATE.IDLE;
    this.routeIndex = 0;
    this.crashTimer = 0;
    if (this.trafficManager && this.trafficManager._despawnVehicle) {
      this.trafficManager._despawnVehicle(this.vehicle);
    }
  }

  getDebugInfo() {
    return {
      state: this.state,
      profile: this.profileKey,
      speed: this.currentSpeed.toFixed(1),
      targetSpeed: this.desiredSpeed.toFixed(1),
      lane: this.currentLane,
      routeProgress: this.routeIndex + '/' + this.route.length,
      violations: this.signalViolation ? 'Signal Jump' : 'None'
    };
  }
}


const PED_STATE = {
  IDLE: 'IDLE',
  WALKING: 'WALKING',
  WAITING: 'WAITING',
  CROSSING: 'CROSSING',
  JAYWALKING: 'JAYWALKING',
  FLEEING: 'FLEEING',
  FROZEN: 'FROZEN',
  WAITING_FOR_BUS: 'WAITING_FOR_BUS',
  QUEUING: 'QUEUING',
  BOARDING: 'BOARDING',
  IN_TRANSIT: 'IN_TRANSIT',
  ALIGHTING: 'ALIGHTING',
  WALKING_SIDEWALK: 'WALKING_SIDEWALK'
};

const PED_PROFILES = {
  normal: { speed: 2.5, jaywalkChance: 0.15, waitPatience: 0.8, groupBehavior: 0.3, ttcThreshold: 4.0 },
  rusher: { speed: 4.0, jaywalkChance: 0.50, waitPatience: 0.2, groupBehavior: 0.1, ttcThreshold: 3.0 },
  aggressive: { speed: 3.5, jaywalkChance: 0.45, waitPatience: 0.25, groupBehavior: 0.1, ttcThreshold: 3.0 },
  cautious: { speed: 1.8, jaywalkChance: 0.02, waitPatience: 0.95, groupBehavior: 0.5, ttcThreshold: 5.5 },
  child: { speed: 2.0, jaywalkChance: 0.30, waitPatience: 0.4, groupBehavior: 0.7, ttcThreshold: 4.5 },
  elderly_ped: { speed: 1.2, jaywalkChance: 0.05, waitPatience: 0.9, groupBehavior: 0.4, ttcThreshold: 5.5 },
  phone_user: { speed: 1.5, jaywalkChance: 0.35, waitPatience: 0.3, groupBehavior: 0.1, ttcThreshold: 3.5 },
  kid_dasher: { speed: 4.5, jaywalkChance: 0.75, waitPatience: 0.1, groupBehavior: 0.2, ttcThreshold: 2.5 }
};

const PED_PROFILE_KEYS = Object.keys(PED_PROFILES);

function pickRandomPedProfile() {
  return PED_PROFILE_KEYS[Math.floor(Math.random() * PED_PROFILE_KEYS.length)];
}

// Level-driven pedestrian mix, e.g. pedMix: { child: 50, kid_dasher: 10, normal: 30 }
function pickLevelPedProfile(mix) {
  if (!mix) {return null;}
  const entries = Object.entries(mix).filter(([k, w]) => PED_PROFILES[k] && w > 0);
  if (!entries.length) {return null;}
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of entries) { r -= w; if (r <= 0) {return k;} }
  return entries[0][0];
}

class PedestrianAI {
  constructor(pedMesh, trafficManager) {
    this.ped = pedMesh;
    this.tm = trafficManager;
    const forced = pedMesh?.profileKey || (pedMesh?.userData && pedMesh.userData.profileKey);
    const mixed = (!forced && trafficManager) ? pickLevelPedProfile(trafficManager.levelConfig?.pedMix || trafficManager.game?.mapCfg?.pedMix) : null;
    this.profileKey = forced || mixed || pickRandomPedProfile();
    this.profile = PED_PROFILES[this.profileKey] || PED_PROFILES.normal;
    this.state = PED_STATE.WALKING;
    this.target = null;
    this.waitTimer = 0;
    this.crossingTimer = 0;
    this.fleeTimer = 0;
    this.stuckTimer = 0;
    this.facing = Math.random() * Math.PI * 2;
    this.lookTimer = 0;
    this.onCrosswalk = false;
    this.currentBusStop = null;
    this.assignedBus = null;
    this.transitTimer = 0;
    this._syncMeshState();
  }

  _syncMeshState() {
    if (!this.ped) {return;}
    this.ped.state = this.state;
    if (!this.ped.userData) {this.ped.userData = {};}
    this.ped.userData.aiState = this.state.toLowerCase();
    this.ped.userData.state = this.state.toLowerCase();
  }

  evaluateTTC(oncomingVehicles) {
    if (!this.ped || !this.ped.position) {return { safeToCross: true, minTTC: Infinity, minDLong: Infinity, oncomingCount: 0 };}
    const pedPos = this.ped.position;
    let minTTC = Infinity;
    let minDLong = Infinity;
    let oncomingCount = 0;

    const vehicles = Array.isArray(oncomingVehicles) ? oncomingVehicles : [];
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v) {continue;}
      const vPos = v.position || (v.mesh && v.mesh.position);
      if (!vPos) {continue;}

      let vSpeed = 0;
      let vHeading = 0;

      if (v.velocity && (v.velocity.x !== undefined || v.velocity.z !== undefined)) {
        vSpeed = Math.hypot(v.velocity.x || 0, v.velocity.z || 0);
        vHeading = Math.atan2(v.velocity.x || 0, v.velocity.z || 0);
      } else {
        vSpeed = Math.abs(v.speed !== undefined ? v.speed : (v.userData?.spd ? v.userData.spd * 35 : 0));
        const rotY = v.rotation ? (typeof v.rotation.y === 'number' ? v.rotation.y : v.rotation) : (v.mesh?.rotation?.y || 0);
        vHeading = rotY;
      }

      const ttcRes = calcPedestrianTTC({
        pedX: pedPos.x,
        pedZ: pedPos.z,
        vehX: vPos.x,
        vehZ: vPos.z,
        vehHeading: vHeading,
        vehSpeed: vSpeed,
        laneWidth: 3.5
      });

      if (ttcRes.oncoming) {
        oncomingCount++;
        if (ttcRes.ttc < minTTC) {
          minTTC = ttcRes.ttc;
          minDLong = ttcRes.dLong;
        }
      }
    }

    const threshold = this.profile.ttcThreshold || 4.0;
    const safeToCross = minTTC >= threshold;
    return { safeToCross, minTTC, minDLong, oncomingCount };
  }

  triggerFlee(threatPosition, threatDir) {
    if (!this.ped || !this.ped.position) {return;}
    this.state = PED_STATE.FLEEING;
    this.fleeTimer = 0;
    this._syncMeshState();

    const myPos = this.ped.position;
    let away;
    if (threatPosition) {
      away = new THREE.Vector3().subVectors(myPos, threatPosition);
      away.y = 0;
      if (away.lengthSq() < 0.01) {away.set(Math.random() - 0.5, 0, Math.random() - 0.5);}
      away.normalize();
    } else if (threatDir) {
      away = threatDir.clone().normalize();
      away.y = 0;
    } else {
      away = new THREE.Vector3(Math.sin(this.facing + Math.PI), 0, Math.cos(this.facing + Math.PI));
    }

    const roadC = this.ped.userData?.roadC || 0;
    const isV = this.ped.userData?.isV !== false;
    const lateralDir = isV ? (myPos.x >= roadC ? 1 : -1) : (myPos.z >= roadC ? 1 : -1);
    if (isV) {
      away.x += lateralDir * 0.8;
    } else {
      away.z += lateralDir * 0.8;
    }
    away.normalize();

    this.target = myPos.clone().addScaledVector(away, 12);
    this.facing = Math.atan2(away.x, away.z);
    this.ped.rotation.y = this.facing;
  }

  handleBusStopLifecycle(busStop, dt) {
    if (!busStop || !this.ped || !this.ped.position) {return;}
    this.currentBusStop = busStop;
    this.transitTimer = (this.transitTimer || 0) + dt;

    const myPos = this.ped.position;
    const stopX = busStop.x || 0;
    const stopZ = busStop.z || 0;

    switch (this.state) {
      case PED_STATE.WAITING_FOR_BUS:
      case PED_STATE.WAITING: {
        const shelterX = stopX + (this.ped.userData?.shelterOffset?.x || 0);
        const shelterZ = stopZ + (this.ped.userData?.shelterOffset?.z || 0);
        const distToShelter = Math.hypot(myPos.x - shelterX, myPos.z - shelterZ);
        if (distToShelter > 1.0) {
          const dirX = (shelterX - myPos.x) / distToShelter;
          const dirZ = (shelterZ - myPos.z) / distToShelter;
          myPos.x += dirX * this.profile.speed * dt;
          myPos.z += dirZ * this.profile.speed * dt;
          this._smoothFacing({ x: dirX, z: dirZ }, dt);
        }

        const npcs = this.tm?.vehicles || this.tm?.game?.npcs || [];
        for (let i = 0; i < npcs.length; i++) {
          const npc = npcs[i];
          const nPos = npc.position || npc.mesh?.position;
          if (!nPos) {continue;}
          // The type lives on the mesh for traffic-manager vehicles, and on
          // userData for the scene NPC meshes. The old check only looked at
          // `npc.userData.npcType`, so a bus was never detected and the
          // pedestrian never queued for it.
          const npcType = npc.type || npc.userData?.npcType || npc.userData?.type || npc.mesh?.userData?.npcType;
          const isBus = npcType === 'bus';
          const distToBus = Math.hypot(nPos.x - stopX, nPos.z - stopZ);
          if (isBus && distToBus < 15.0) {
            this.state = PED_STATE.QUEUING;
            this.assignedBus = npc;
            this.transitTimer = 0;
            this._syncMeshState();
            break;
          }
        }
        break;
      }

      case PED_STATE.QUEUING: {
        const curbX = stopX + (this.ped.userData?.curbOffset?.x || 2.5);
        const curbZ = stopZ + (this.ped.userData?.curbOffset?.z || 0);
        const distToCurb = Math.hypot(myPos.x - curbX, myPos.z - curbZ);
        if (distToCurb > 0.5) {
          const dirX = (curbX - myPos.x) / distToCurb;
          const dirZ = (curbZ - myPos.z) / distToCurb;
          myPos.x += dirX * this.profile.speed * dt;
          myPos.z += dirZ * this.profile.speed * dt;
          this._smoothFacing({ x: dirX, z: dirZ }, dt);
        }

        const bus = this.assignedBus;
        const busSpeed = bus ? (bus.speed !== undefined ? bus.speed : (bus.userData?.spd || 0)) : 1;
        const busState = bus?.npcAI?.state;
        if (bus && (Math.abs(busSpeed) < 0.2 || busState === 'BUS_STOP') && this.transitTimer > 0.5) {
          this.state = PED_STATE.BOARDING;
          this.transitTimer = 0;
          this._syncMeshState();
        }
        break;
      }

      case PED_STATE.BOARDING: {
        const bus = this.assignedBus;
        const busPos = bus ? (bus.position || bus.mesh?.position) : null;
        if (busPos) {
          const doorX = busPos.x;
          const doorZ = busPos.z;
          const distToDoor = Math.hypot(myPos.x - doorX, myPos.z - doorZ);
          if (distToDoor > 0.8) {
            const dirX = (doorX - myPos.x) / distToDoor;
            const dirZ = (doorZ - myPos.z) / distToDoor;
            myPos.x += dirX * this.profile.speed * 0.9 * dt;
            myPos.z += dirZ * this.profile.speed * 0.9 * dt;
            this._smoothFacing({ x: dirX, z: dirZ }, dt);
          } else {
            this.state = PED_STATE.IN_TRANSIT;
            this.ped.visible = false;
            this._syncMeshState();
          }
        } else {
          this.state = PED_STATE.WALKING;
          this._syncMeshState();
        }
        break;
      }

      case PED_STATE.ALIGHTING: {
        const sidewalkX = stopX + (this.ped.userData?.side > 0 ? 5.0 : -5.0);
        const sidewalkZ = stopZ;
        const distToSidewalk = Math.hypot(myPos.x - sidewalkX, myPos.z - sidewalkZ);
        if (distToSidewalk > 1.0) {
          const dirX = (sidewalkX - myPos.x) / distToSidewalk;
          const dirZ = (sidewalkZ - myPos.z) / distToSidewalk;
          myPos.x += dirX * this.profile.speed * dt;
          myPos.z += dirZ * this.profile.speed * dt;
          this._smoothFacing({ x: dirX, z: dirZ }, dt);
        } else {
          this.state = PED_STATE.WALKING;
          this._syncMeshState();
        }
        break;
      }
    }
  }

  update(dt, npcs, playerVehicle) {
    if (!this.ped || !this.ped.position) {return;}
    this.lookTimer += dt;

    if (this.state !== PED_STATE.FLEEING && this.state !== PED_STATE.IN_TRANSIT && this.state !== PED_STATE.FROZEN) {
      this._checkVehicleProximity(playerVehicle, npcs);
    }

    if (this.currentBusStop && (this.state === PED_STATE.WAITING_FOR_BUS || this.state === PED_STATE.QUEUING || this.state === PED_STATE.BOARDING || this.state === PED_STATE.ALIGHTING)) {
      this.handleBusStopLifecycle(this.currentBusStop, dt);
    } else {
      // Lazy vehicle array creation: only allocated if state actually requires vehicle-gap evaluation
      let allVehicles = null;
      if (this.state === PED_STATE.WAITING || this.state === PED_STATE.CROSSING || this.state === PED_STATE.JAYWALKING) {
        if (!PedestrianAI._scratchVehicles) { PedestrianAI._scratchVehicles = []; }
        allVehicles = PedestrianAI._scratchVehicles;
        allVehicles.length = 0;
        if (playerVehicle && playerVehicle.position) { allVehicles.push(playerVehicle); }
        if (npcs && Array.isArray(npcs)) {
          for (let i = 0; i < npcs.length; i++) {
            if (npcs[i]) { allVehicles.push(npcs[i]); }
          }
        }
      }

      switch (this.state) {
        case PED_STATE.WALKING:
        case PED_STATE.WALKING_SIDEWALK:
          this._updateWalking(dt);
          break;
        case PED_STATE.WAITING:
          this._updateWaiting(dt, allVehicles);
          break;
        case PED_STATE.CROSSING:
          this._updateCrossing(dt, allVehicles);
          break;
        case PED_STATE.JAYWALKING:
          this._updateJaywalking(dt, allVehicles);
          break;
        case PED_STATE.FLEEING:
          this._updateFleeing(dt);
          break;
        case PED_STATE.FROZEN:
          break;
        default:
          this._updateWalking(dt);
          break;
      }
    }

    this._updateLegAnimation(dt);
    this._keepOnGround(dt);
    this._syncMeshState();
  }

  _smoothFacing(dir, dt) {
    if (!dir || (dir.x === 0 && dir.z === 0)) {return;}
    const targetFacing = Math.atan2(dir.x, dir.z);
    let diff = targetFacing - (this.facing || 0);
    while (diff > Math.PI) {diff -= Math.PI * 2;}
    while (diff < -Math.PI) {diff += Math.PI * 2;}
    this.facing = (this.facing || 0) + diff * Math.min(1, dt * 10);
    this.ped.rotation.y = this.facing;
  }

  _updateWalking(dt, allVehicles) {
    const ud = this.ped.userData || {};
    const isV = ud.isV !== undefined ? ud.isV : true;
    const roadC = ud.roadC || 0;
    const side = ud.side || 1;
    const targetDist = ud.targetDist || (18 / 2 + 1.25);
    const sidewalkCenter = roadC + side * targetDist;
    const dir = ud.dir || 1;

    // Introduce natural randomness: each pedestrian has an individual lateral offset across sidewalk width
    if (ud.lateralOffset === undefined) {
      ud.lateralOffset = (Math.random() - 0.5) * 1.0; // -0.5m to +0.5m: stays on the footpath strip
    }
    if (ud.speedFactor === undefined) {
      ud.speedFactor = 0.85 + Math.random() * 0.45; // 0.85x to 1.30x speed diversity
    }
    if (ud.wanderPhase === undefined) {
      ud.wanderPhase = Math.random() * Math.PI * 2;
    }

    const baseSpeed = (this.profile?.speed || 1.2) * 1.8;
    const speed = baseSpeed * ud.speedFactor;
    const moveAmt = speed * dt;

    // Gentle natural sway across sidewalk
    const wander = 0.15 * Math.sin(ud.wanderPhase + (ud.distTraveled || 0) * 0.3);
    const targetLateral = sidewalkCenter + ud.lateralOffset + wander;

    // Track personal lateral line smoothly rather than snapping to exact centerline
    if (isV) {
      this.ped.position.x += (targetLateral - this.ped.position.x) * Math.min(1.0, dt * 3.5);
      this.ped.position.z += dir * moveAmt;
      this.facing = dir > 0 ? 0 : Math.PI;
    } else {
      this.ped.position.z += (targetLateral - this.ped.position.z) * Math.min(1.0, dt * 3.5);
      this.ped.position.x += dir * moveAmt;
      this.facing = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    this.ped.rotation.y = this.facing;
    ud.distTraveled = (ud.distTraveled || 0) + moveAmt;

    // Crossing: only ever AT a crosswalk. A pedestrian that has decided to cross
    // (ud.seekCrossAt set) keeps walking its footpath until it reaches that mark.
    if (typeof ud.seekCrossAt === 'number') {
      const along = isV ? this.ped.position.z : this.ped.position.x;
      const reached = (dir > 0) ? (along >= ud.seekCrossAt) : (along <= ud.seekCrossAt);
      if (reached) {
        ud.seekCrossAt = undefined;
        this.state = PED_STATE.WAITING;
        this.waitTimer = 0;
        this._waitThreshold = 1.0 + Math.random() * 2.0;
        this._syncMeshState();
        return;
      }
    }

    // Destination trigger
    if (ud.distTraveled >= (ud.destDist || 25)) {
      ud.distTraveled = 0;
      ud.destDist = 18 + Math.random() * 30;

      // ~35% chance to want the other side — but only via a real crossing.
      if (Math.random() < 0.35 && typeof ud.seekCrossAt !== 'number') {
        const here = isV ? this.ped.position.z : this.ped.position.x;
        const marks = this._crossingMarks();
        let best = null;
        for (let i = 0; i < marks.length; i++) {
          const d = (marks[i] - here) * dir; // positive = ahead of us
          if (d > 1.0 && d < 70 && (best === null || d < best.d)) { best = { d: d, at: marks[i] }; }
        }
        if (best) {
          ud.seekCrossAt = best.at;
        } else {
          ud.dir = -dir; // nowhere to cross ahead: head back, never jaywalk
        }
      } else {
        ud.dir = -dir;
      }
    }
  }

  /**
   * Along-road coordinates where this pedestrian's road may be crossed: just
   * beside every junction with a perpendicular road, plus authored zebras.
   * Cached per (road, map) because it is queried only on a crossing decision.
   */
  _crossingMarks() {
    const ud = this.ped.userData || {};
    const isV = ud.isV !== false;
    const roadC = ud.roadC || 0;
    const g = (this.tm && this.tm.game) || (typeof window !== 'undefined' ? window.game : null);
    const cfg = g && g.mapCfg;
    if (!cfg) { return []; }
    const key = (isV ? 'v' : 'h') + ':' + roadC;
    this._markCache = this._markCache || {};
    if (this._markCache.cfg === cfg && this._markCache[key]) { return this._markCache[key]; }
    if (this._markCache.cfg !== cfg) { this._markCache = { cfg: cfg }; }
    const out = [];
    const roads = cfg.roads || [];
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if ((r.type === 'v') === isV) { continue; } // only perpendicular roads form junctions
      const w = (r.width || 12) / 2;
      const rc = (r.type === 'h') ? r.z : r.x;
      // The perpendicular road must actually span our road's coordinate.
      const lo = (r.type === 'h') ? Math.min(r.x1, r.x2) : Math.min(r.z1, r.z2);
      const hi = (r.type === 'h') ? Math.max(r.x1, r.x2) : Math.max(r.z1, r.z2);
      if (roadC < lo - 1 || roadC > hi + 1) { continue; }
      out.push(rc - w - 2.0, rc + w + 2.0);
    }
    const probs = cfg.roadProblems || [];
    for (let i = 0; i < probs.length; i++) {
      const p = probs[i];
      if (p.kind !== 'zebra') { continue; }
      if (isV && Math.abs(p.x - roadC) < 12) { out.push(p.z); }
      else if (!isV && Math.abs(p.z - roadC) < 12) { out.push(p.x); }
    }
    this._markCache[key] = out;
    return out;
  }

  _updateWaiting(dt, allVehicles) {
    this.waitTimer += dt;
    if (!this._waitThreshold) {this._waitThreshold = 1.5;}

    if (this.waitTimer >= this._waitThreshold) {
      const ttcEval = this.evaluateTTC(allVehicles);
      if (ttcEval.safeToCross && this._crossingSignalAllows()) {
        this.state = PED_STATE.CROSSING;
        this.crossingTimer = 0;
        this._pickCrossingTarget();
        this._syncMeshState();
      } else {
        this.waitTimer = 0.5; // Continue waiting safely
      }
    }
  }

  /**
   * True when the traffic signal governing the road this pedestrian is about
   * to cross is red (or there is no signal). Pedestrians used to cross on TTC
   * gap acceptance alone, so at a signalised junction they would step out
   * during the green phase — the exact behaviour Lesson 1 teaches against.
   *
   * `userData.isV` is the orientation of the road being crossed, so the
   * governing heads are the ones whose `axis` matches it.
   */
  _crossingSignalAllows() {
    const ud = this.ped.userData || {};
    const isV = ud.isV !== undefined ? ud.isV : true;
    const g = (this.tm && this.tm.game) || (typeof window !== 'undefined' ? window.game : null);
    const sigs = g && g.sigs;
    if (!sigs || !sigs.length) {return true;}
    const axis = isV ? 'v' : 'h';
    const px = this.ped.position.x, pz = this.ped.position.z;
    for (let i = 0; i < sigs.length; i++) {
      const sg = sigs[i];
      if (!sg || !sg.userData || sg.userData.axis !== axis) {continue;}
      const jx = sg.userData.junctionX !== undefined ? sg.userData.junctionX : (sg.position ? sg.position.x : 0);
      const jz = sg.userData.junctionZ !== undefined ? sg.userData.junctionZ : (sg.position ? sg.position.z : 0);
      if (Math.hypot(px - jx, pz - jz) > 30) {continue;}
      if (sg.pedState || sg.userData.pedState) {
        return (sg.pedState || sg.userData.pedState) === 'WALK';
      }
      const st = sg.state || sg.userData.st || 'green';
      if (st === 'green' || st === 'yellow') {return false;}
    }
    return true;
  }

  _updateCrossing(dt, allVehicles) {
    this.crossingTimer += dt;
    if (!this.target) {
      this._pickCrossingTarget();
    }
    if (this.target) {
      const toTarget = new THREE.Vector3().subVectors(this.target, this.ped.position);
      toTarget.y = 0;
      const dist = toTarget.length();
      if (dist < 1.0 || this.crossingTimer > 10.0) {
        this.state = PED_STATE.WALKING;
        this.target = null;
        if (this.ped.userData) {
          this.ped.userData.side = -(this.ped.userData.side || 1);
          this.ped.userData.distTraveled = 0;
          this.ped.userData.destDist = 20 + Math.random() * 25;
        }
        this._syncMeshState();
        return;
      }
      const moveDir = toTarget.normalize();
      const speed = (this.profile?.speed || 1.2) * 2.2;
      this.ped.position.x += moveDir.x * speed * dt;
      this.ped.position.z += moveDir.z * speed * dt;
      this._smoothFacing(moveDir, dt);
    }
  }

  _updateJaywalking(dt, allVehicles) {
    this._updateCrossing(dt, allVehicles);
  }

  _updateFleeing(dt) {
    this.fleeTimer += dt;
    const sprintSpeed = (this.profile?.speed || 1.2) * 3.5;
    if (this.target) {
      const toTarget = new THREE.Vector3().subVectors(this.target, this.ped.position);
      toTarget.y = 0;
      const dist = toTarget.length();
      if (dist < 1.0 || this.fleeTimer > 2.5) {
        this.state = PED_STATE.WALKING;
        this.target = null;
        this._syncMeshState();
        return;
      }
      const dir = toTarget.normalize();
      this.ped.position.x += dir.x * sprintSpeed * dt;
      this.ped.position.z += dir.z * sprintSpeed * dt;
      this._smoothFacing(dir, dt);
    } else {
      if (this.fleeTimer > 2.0) {
        this.state = PED_STATE.WALKING;
        this._syncMeshState();
      }
    }
  }

  _checkVehicleProximity(playerVehicle, npcs) {
    if (this.state === PED_STATE.FLEEING || this.state === PED_STATE.FROZEN) {return;}
    const myPos = this.ped.position;

    // Pavement safety: someone walking on the footpath is not endangered by
    // traffic that is staying on the carriageway. Without this every passing car
    // inside 4 m made the pedestrian sprint 12 m — straight into the road.
    const pud = this.ped.userData || {};
    const pRoadHalf = (typeof pud.targetDist === 'number' && pud.targetDist > 2) ? (pud.targetDist - 1.8) : 6;
    const pIsV = pud.isV !== false;
    const pRoadC = pud.roadC || 0;
    const walkingOnPavement = (this.state === PED_STATE.WALKING || this.state === PED_STATE.WALKING_SIDEWALK || this.state === PED_STATE.WAITING) &&
      Math.abs((pIsV ? myPos.x : myPos.z) - pRoadC) >= pRoadHalf + 0.2;
    const vehicleOnRoadway = (vp) => walkingOnPavement && vp &&
      Math.abs((pIsV ? vp.x : vp.z) - pRoadC) < pRoadHalf + 0.3;

    if (playerVehicle && playerVehicle.position && !vehicleOnRoadway(playerVehicle.position)) {
      const pdx = myPos.x - playerVehicle.position.x;
      const pdz = myPos.z - playerVehicle.position.z;
      const pDistSq = pdx * pdx + pdz * pdz;
      if (pDistSq < 225.0) { // 15.0m squared
        const dist = Math.sqrt(pDistSq);
        let pSpeed = Math.abs(playerVehicle.speed || 0);
        let pHeading = playerVehicle.rotation?.y || 0;
        if (playerVehicle.velocity) {
          pSpeed = Math.hypot(playerVehicle.velocity.x || 0, playerVehicle.velocity.z || 0);
          pHeading = Math.atan2(playerVehicle.velocity.x || 0, playerVehicle.velocity.z || 0);
        }
        const ttcRes = calcPedestrianTTC({
          pedX: myPos.x,
          pedZ: myPos.z,
          vehX: playerVehicle.position.x,
          vehZ: playerVehicle.position.z,
          vehHeading: pHeading,
          vehSpeed: pSpeed,
          laneWidth: 3.5
        });
        const fleeCheck = evaluatePedestrianFleeing({
          minTTC: ttcRes.ttc,
          dLong: ttcRes.dLong,
          currentSpeed: this.profile.speed,
          walkSpeed: this.profile.speed
        });
        if (fleeCheck.shouldFlee || (dist < 6.0 && ttcRes.oncoming && ttcRes.ttc < 2.0) || dist < 4.0) {
          this.triggerFlee(playerVehicle.position);
          return;
        }
      }
    }

    if (npcs && Array.isArray(npcs)) {
      const nLen = npcs.length;
      for (let i = 0; i < nLen; i++) {
        const npc = npcs[i];
        if (!npc) {continue;}
        const nPos = npc.position || npc.mesh?.position;
        if (!nPos) {continue;}
        if (vehicleOnRoadway(nPos)) {continue;}
        const ndx = myPos.x - nPos.x;
        const ndz = myPos.z - nPos.z;
        const nDistSq = ndx * ndx + ndz * ndz;
        if (nDistSq >= 225.0) {continue;} // 15.0m squared
        const dist = Math.sqrt(nDistSq);
        let nSpeed = Math.abs(npc.speed !== undefined ? npc.speed : (npc.userData?.spd ? npc.userData.spd * 35 : 0));
        let nHeading = npc.rotation ? (typeof npc.rotation.y === 'number' ? npc.rotation.y : npc.rotation) : (npc.mesh?.rotation?.y || 0);
        if (npc.velocity) {
          nSpeed = Math.hypot(npc.velocity.x || 0, npc.velocity.z || 0);
          nHeading = Math.atan2(npc.velocity.x || 0, npc.velocity.z || 0);
        }
        const ttcRes = calcPedestrianTTC({
          pedX: myPos.x,
          pedZ: myPos.z,
          vehX: nPos.x,
          vehZ: nPos.z,
          vehHeading: nHeading,
          vehSpeed: nSpeed,
          laneWidth: 3.5
        });
        const fleeCheck = evaluatePedestrianFleeing({
          minTTC: ttcRes.ttc,
          dLong: ttcRes.dLong,
          currentSpeed: this.profile.speed,
          walkSpeed: this.profile.speed
        });
        if (fleeCheck.shouldFlee || (dist < 6.0 && ttcRes.oncoming && ttcRes.ttc < 2.0) || dist < 4.0) {
          this.triggerFlee(nPos);
          return;
        }
      }
    }
  }

  _pickCrossingTarget() {
    const isV = this.ped.userData?.isV;
    const roadC = this.ped.userData?.roadC || 0;
    const curSide = this.ped.userData?.side || 1;
    const otherSide = -curSide;
    const targetDist = this.ped.userData?.targetDist || (18 / 2 + 1.25);
    const crossOffset = otherSide * targetDist;

    if (isV !== undefined) {
      this.target = new THREE.Vector3(
        isV ? roadC + crossOffset : this.ped.position.x,
        0,
        isV ? this.ped.position.z : roadC + crossOffset
      );
    } else {
      const crossAngle = this.facing + Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      const crossDist = 12 + Math.random() * 8;
      this.target = new THREE.Vector3(
        this.ped.position.x + Math.sin(crossAngle) * crossDist,
        0,
        this.ped.position.z + Math.cos(crossAngle) * crossDist
      );
    }
  }

  _updateLegAnimation(dt) {
    if (!this.ped) {return;}
    const isFleeing = this.state === PED_STATE.FLEEING;
    const isMoving = this.state === PED_STATE.WALKING || this.state === PED_STATE.CROSSING || this.state === PED_STATE.JAYWALKING || isFleeing || this.state === PED_STATE.BOARDING || this.state === PED_STATE.ALIGHTING;

    if (!this._animT) {this._animT = 0;}
    const animSpeed = isFleeing ? 20.0 : (isMoving ? 10.0 : 0.5);
    this._animT += dt * animSpeed;

    const lLeg = this.ped.children && this.ped.children.find(c => c.name === 'lLeg');
    const rLeg = this.ped.children && this.ped.children.find(c => c.name === 'rLeg');
    if (lLeg && rLeg) {
      if (isMoving) {
        const amp = isFleeing ? 0.75 : 0.45;
        lLeg.rotation.x = Math.sin(this._animT) * amp;
        rLeg.rotation.x = -Math.sin(this._animT) * amp;
      } else {
        lLeg.rotation.x = 0;
        rLeg.rotation.x = 0;
      }
    }

    if (this.ped.userData && this.ped.userData.isFBXAnimated && this.ped.userData.mixer) {
      const targetIdle = isMoving ? 0 : 1;
      const targetRun = isMoving ? 1 : 0;
      if (this.ped.userData.idleAction && this.ped.userData.runAction) {
        const curIdle = this.ped.userData.idleAction.getEffectiveWeight();
        const curRun = this.ped.userData.runAction.getEffectiveWeight();
        this.ped.userData.idleAction.setEffectiveWeight(curIdle + (targetIdle - curIdle) * 0.1);
        this.ped.userData.runAction.setEffectiveWeight(curRun + (targetRun - curRun) * 0.1);
      }
      this.ped.userData.mixer.update(dt);
    }
  }

  _keepOnGround(dt) {
    this.ped.position.y = 0;
    this.ped.rotation.x = 0;
    this.ped.rotation.z = 0;
    if (this.ped.userData && typeof this.ped.userData.update === 'function') {
      const isMoving = this.state === PED_STATE.WALKING || this.state === PED_STATE.CROSSING || this.state === PED_STATE.JAYWALKING || this.state === PED_STATE.FLEEING;
      this.ped.userData.update(dt || 1/60, isMoving ? (this.state === PED_STATE.FLEEING ? 1.4 : 0.8) : 0);
    }
  }
}

const _globalObj = typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : globalThis);
_globalObj.NPC_STATE = NPC_STATE;
_globalObj.NPC_PROFILES = NPC_PROFILES;
_globalObj.VehicleClassProfiles = VehicleClassProfiles;
_globalObj.calcIDMDesiredGap = calcIDMDesiredGap;
_globalObj.calcIDMAcceleration = calcIDMAcceleration;
_globalObj.evaluateMOBILDecision = evaluateMOBILDecision;
_globalObj.calcAdaptiveLookahead = calcAdaptiveLookahead;
_globalObj.calcPurePursuit = calcPurePursuit;
_globalObj.calcPedestrianTTC = calcPedestrianTTC;
_globalObj.evaluatePedestrianGapAcceptance = evaluatePedestrianGapAcceptance;
_globalObj.evaluatePedestrianFleeing = evaluatePedestrianFleeing;
_globalObj.arbitrateDeadlock = arbitrateDeadlock;
_globalObj.NPCAI = NPCAI;
_globalObj.pickRandomProfile = pickRandomProfile;
_globalObj.PED_STATE = PED_STATE;
_globalObj.PED_PROFILES = PED_PROFILES;
_globalObj.PedestrianAI = PedestrianAI;
_globalObj.pickRandomPedProfile = pickRandomPedProfile;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    NPC_STATE,
    NPC_PROFILES,
    VehicleClassProfiles,
    calcIDMDesiredGap,
    calcIDMAcceleration,
    evaluateMOBILDecision,
    calcAdaptiveLookahead,
    calcPurePursuit,
    calcPedestrianTTC,
    evaluatePedestrianGapAcceptance,
    evaluatePedestrianFleeing,
    arbitrateDeadlock,
    NPCAI,
    pickRandomProfile,
    PED_STATE,
    PED_PROFILES,
    PedestrianAI,
    pickRandomPedProfile
  };
}