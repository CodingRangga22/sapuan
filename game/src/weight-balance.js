// All-up weight and what it does to the aircraft: stall speed, wing loading, turn radius and the
// climb she has left. The hopper drains every second the spreader is on, so these change continuously.

export const G = 9.81;
export const RHO = 1.225;

export function allUpMass(spec, hopperLitres, density, fuelLitres) {
  return spec.empty + spec.pilot + hopperLitres * density + fuelLitres * spec.fuelDensity;
}

export function stallSpeed(spec, mass, flapsDown = false, bank = 0) {
  const clmax = spec.CLmax + (flapsDown ? spec.flapCL : 0);
  const loadFactor = 1 / Math.max(0.2, Math.cos(bank));
  return Math.sqrt((2 * mass * G * loadFactor) / (RHO * spec.wingArea * clmax));
}

export function wingLoading(spec, mass) {
  return mass / spec.wingArea;
}

export function turnRadius(speed, bank) {
  return (speed * speed) / (G * Math.tan(bank));
}

// Steady climb rate (m/s) at full throttle and the given airspeed, from excess power.
export function climbRate(spec, mass, speed) {
  const q = 0.5 * RHO * speed * speed;
  const cl = (mass * G) / (q * spec.wingArea);
  const drag = q * spec.wingArea * (spec.Cd0 + spec.gearDrag + spec.k * cl * cl);
  const thrust = Math.min(spec.thrustStatic, (spec.eta * spec.power) / speed);
  return ((thrust - drag) * speed) / (mass * G);
}

// The angle of attack needed to hold level flight: lighter needs less, so the same nose attitude
// that holds a full hopper level will climb an empty one out of the band.
export function trimAlpha(spec, mass, speed) {
  const q = 0.5 * RHO * speed * speed;
  const cl = (mass * G) / (q * spec.wingArea);
  return (cl - spec.CL0) / spec.CLa;
}

export function handlingSummary(spec, mass, density, litres) {
  const vs = stallSpeed(spec, mass);
  const turnSpeed = Math.max(44, vs * 1.35);
  return {
    mass,
    stallKmh: vs * 3.6,
    loading: wingLoading(spec, mass),
    climb: climbRate(spec, mass, 45),
    radius: turnRadius(turnSpeed, (45 * Math.PI) / 180),
    payloadKg: litres * density,
  };
}
