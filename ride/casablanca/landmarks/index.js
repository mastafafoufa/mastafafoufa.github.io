// files: one model file each. replaces: [landmark, x, z] - the plain building standing on that point is not drawn, the model stands there instead.
// Its footprint stays solid, and is in ctx.world.buildings with .landmark set. Everyone may append to `replaces`; keep one line per landmark.
export const files = ['hassan2', 'mohammedv', 'cathedral', 'medina', 'unitednations', 'marche', 'casaport', 'twincenter'];
// landmarks you can ride through: their footprint is not solid, the model brings its own walls and gates
export const open = ['marche'];
// [x, z, radius]: gateways that sellers and their carts must leave free
export const keepClear = [[626.2, 67.4, 9], [638.9, 10.1, 9]];
export const replaces = [
  ['casaport', 567.2, -475.4],   // w306143892 5914 m2
  ['cathedral', -528.7, 444.4],   // w417111236 2400 m2
  ['cathedral', -545.4, 480.9],   // w417111217 688 m2
  ['hassan2', -1267.8, -1440.2],   // r6002963 32321 m2
  ['hassan2', -1247, -1115],   // library, west side of the esplanade
  ['hassan2', -1090, -1210],   // museum, east side of the esplanade
  ['marche', 630.9, 34.9],   // w272993158 7032 m2
  ['mohammedv', -10.3, 276.1],   // w396331113 774 m2
  ['mohammedv', -254.7, 328.6],   // r18678171 10807 m2
  ['mohammedv', 135.0, 494.6],   // r19137703 9652 m2
  ['twincenter', -1208.5, 966.1],   // w416499076 782 m2
  ['twincenter', -1231.6, 952.0],   // w75698627 855 m2
  ['twincenter', -1252.2, 1016.5],   // w416499077 1021 m2
  ['twincenter', -1277.8, 953.8],   // w97667268 718 m2
  ['twincenter', -1309.9, 962.9],   // w416499078 882 m2
  ['unitednations', 115.0, -30.0],   // the house with the screen
  ['unitednations', 208.0, -95.0],   // hotel, long wing
  ['unitednations', 158.0, -85.0],   // hotel and bank
  ['mohammedv', -20.0, 570.0],   // r19137841 the Wilaya
  ['mohammedv', 75.0, 240.0],   // r19138915 the bank
  ['mohammedv', -45.0, 325.0],   // w1391468019 the main post office
];
