// The hopper and the fuel tank: what is aboard, what flows out of the spreader each second, and what
// that leaves for the next pass. Every litre that leaves the spreader is weight the wing no longer carries.

export function createHopper(spec, kind, loadLitres, flow) {
  return {
    capacity: spec.hopper,
    litres: Math.min(spec.hopper, Math.max(0, loadLitres)),
    loaded: Math.min(spec.hopper, Math.max(0, loadLitres)),
    density: kind.density,
    flow,
    spreaderOn: false,
    dropped: 0,
    lastOut: 0,
  };
}

// Litres leaving the spreader this step, split left and right by the health of each half.
export function drainHopper(hopper, dt, leftHalf, rightHalf) {
  hopper.lastOut = 0;
  if (!hopper.spreaderOn || hopper.litres <= 0) return { left: 0, right: 0, total: 0 };
  const share = (leftHalf + rightHalf) / 2;
  const want = hopper.flow * dt * share;
  const out = Math.min(hopper.litres, want);
  hopper.litres -= out;
  hopper.dropped += out;
  hopper.lastOut = out;
  const sum = leftHalf + rightHalf || 1;
  return { left: (out * leftHalf) / sum, right: (out * rightHalf) / sum, total: out };
}

export function refillHopper(hopper, litres) {
  hopper.litres = Math.min(hopper.capacity, litres);
  hopper.loaded += hopper.litres;
}

export function hopperFraction(hopper) {
  return hopper.capacity > 0 ? hopper.litres / hopper.capacity : 0;
}

// Seconds of spreading left at the current flow.
export function dropTimeLeft(hopper) {
  return hopper.flow > 0 ? hopper.litres / hopper.flow : 0;
}

export function createFuel(spec) {
  return { litres: spec.fuel, capacity: spec.fuel };
}

export function burnFuel(fuel, spec, throttle, dt) {
  fuel.litres = Math.max(0, fuel.litres - (0.004 + spec.burn * throttle) * dt);
  return fuel.litres;
}
