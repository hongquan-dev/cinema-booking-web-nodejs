export const ROOM_TYPES = {
  TWO_D: "2D",
  THREE_D: "3D",
  IMAX: "IMAX",
  SCREENX: "SCREENX",
  LASER: "LASER CINEMA",
  GOLD_CLASS: "GOLD CLASS",
};

export const ROOM_TYPE_CONFIG = {
  [ROOM_TYPES.TWO_D]: {
    label: "2D",
    style: "bg-blue-50 text-blue-600 border-blue-100",
  },
  [ROOM_TYPES.THREE_D]: {
    label: "3D",
    style: "bg-cyan-50 text-cyan-600 border-cyan-200",
  },
  [ROOM_TYPES.IMAX]: {
    label: "IMAX",
    style: "bg-emerald-50 text-emerald-600 border-emerald-200",
  },
  [ROOM_TYPES.SCREENX]: {
    label: "SCREENX",
    style: "bg-purple-50 text-purple-600 border-purple-200",
  },
  [ROOM_TYPES.LASER]: {
    label: "LASER CINEMA",
    style: "bg-rose-50 text-rose-600 border-rose-200",
  },
  [ROOM_TYPES.GOLD_CLASS]: {
    label: "GOLD CLASS",
    style: "bg-amber-50 text-amber-600 border-amber-200",
  },
};
