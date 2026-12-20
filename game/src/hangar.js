// The aircraft in the hangar. Masses in kg, hopper and fuel in litres, wing area in m2,
// power in W, roll rate in rad/s at the reference mass.

export const AIRCRAFT = [
  {
    id: 'tern',
    name: 'TERN 400',
    role: 'strut-braced low-wing duster',
    empty: 1600,
    pilot: 90,
    hopper: 1000,
    fuel: 280,
    fuelDensity: 0.72,
    wingArea: 30,
    span: 15.2,
    CL0: 0.3,
    CLa: 5.0,
    CLmax: 1.5,
    flapCL: 0.4,
    flapDrag: 0.022,
    Cd0: 0.042,
    k: 0.05,
    gearDrag: 0.008,
    power: 500000,
    eta: 0.78,
    thrustStatic: 11500,
    rollRate: 1.45,
    refMass: 2000,
    pitchRate: 0.55,
    burn: 0.028,
    colors: { body: '#1f4fa0', trim: '#f6f1e4', dark: '#2b2d33', hopper: '#f2c230', stripe: '#e8442a' },
  },
];

export function aircraftById(id) {
  return AIRCRAFT.find((a) => a.id === id) ?? AIRCRAFT[0];
}
