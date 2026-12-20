// The fields of the valley, as data: shape, crop, row colours and hazards. The swath lines run
// north-south (along z); the strip lies east of the fields.

export const STRIP = {
  name: 'BATU STRIP',
  x: 230, width: 20, z0: -320, z1: 320,
  heading: 0, // land and take off northbound
  threshold: -300,
  pad: { x: 252, z: -300 },
};

export const FIELDS = [
  {
    id: 'long-acre',
    name: 'LONG ACRE',
    crop: 'wheat',
    x0: -60, x1: 60, z0: -210, z1: 210,
    swath: 20,
    colors: { base: '#d8b64a', row: '#c29d38', wet: '#6f8433' },
    wires: [
      { poles: [[-400, 40], [-260, 40], [-120, 40], [120, 40], [170, 40]], h: 10.5, gap: 0.7, sag: 1.6 },
    ],
    windbreaks: [
      { ax: -112, az: 330, bx: 112, bz: 330, h: 12.5, spacing: 10 },
    ],
    towers: [{ x: -96, z: -256, h: 16 }],
    orchard: { x0: -152, x1: -82, z0: -180, z1: 160 },
    ditch: { x0: 64, x1: 69, z0: -262, z1: 262 },
    spots: [[-34, -150], [22, -70], [-8, 30], [38, 120], [-40, 170]],
  },
];

export function fieldById(id) {
  return FIELDS.find((f) => f.id === id) ?? FIELDS[0];
}

export function fieldArea(field) {
  return (field.x1 - field.x0) * (field.z1 - field.z0);
}

export function inField(field, x, z) {
  return x >= field.x0 && x <= field.x1 && z >= field.z0 && z <= field.z1;
}
