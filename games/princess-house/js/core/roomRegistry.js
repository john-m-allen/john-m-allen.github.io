/* Modular room registry so future rooms (Greenhouse, Pet Patio, Kitchen, Classroom, Living) plug in cleanly. */

const DEFAULT_ROOMS = [
  {
    id: 'overview',
    name: 'House',
    icon: 'house',
    status: 'playable',
    floor: -1,
    color: '#ffd6e7',
    accent: '#f06292',
    order: 0,
    camera: { pos: [0, 5.1, 17.8], target: [0, 3.85, 0] },
  },
  {
    id: 'bedroom',
    name: 'Dress-Up',
    icon: 'bedroom',
    status: 'playable',
    floor: 1,
    color: '#fce4ec',
    accent: '#ec407a',
    order: 1,
    bounds: { x: -3.2, y: 2.35, z: 0.2, w: 5.4, h: 2.8, d: 3.6 },
    camera: { pos: [-2.4, 3.85, 5.4], target: [-2.4, 3.35, 0.2] },
  },
  {
    id: 'dining',
    name: 'Tea Party',
    icon: 'dining',
    status: 'playable',
    floor: 0,
    color: '#fff3e0',
    accent: '#f59268',
    order: 2,
    bounds: { x: -3.2, y: 0, z: 0.2, w: 5.4, h: 2.35, d: 3.6 },
    camera: { pos: [-2.6, 2.35, 5.6], target: [-2.6, 1.05, 0.2] },
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    icon: 'kitchen',
    status: 'playable',
    floor: 0,
    color: '#e8f5e9',
    accent: '#76c48c',
    order: 3,
    bounds: { x: 2.8, y: 0, z: 0.2, w: 4.8, h: 2.35, d: 3.6 },
    camera: { pos: [2.8, 2.15, 5.7], target: [2.8, 1.0, 0.2] },
  },
  {
    id: 'classroom',
    name: 'Classroom',
    icon: 'classroom',
    status: 'playable',
    floor: 1,
    color: '#e3f2fd',
    accent: '#6faee8',
    order: 4,
    bounds: { x: 2.8, y: 2.35, z: 0.2, w: 4.8, h: 2.8, d: 3.6 },
    camera: { pos: [2.8, 4.05, 5.9], target: [2.8, 3.35, 0.2] },
  },
  {
    id: 'living',
    name: 'TV Room',
    icon: 'living',
    status: 'playable',
    floor: 2,
    color: '#f3e5f5',
    accent: '#b482e0',
    order: 5,
    bounds: { x: 0.0, y: 5.26, z: 0.2, w: 6.2, h: 2.35, d: 3.4 },
    camera: { pos: [0.0, 6.45, 5.55], target: [0.0, 6.12, -0.35] },
  },
  {
    id: 'greenhouse',
    name: 'Greenhouse',
    icon: 'greenhouse',
    status: 'reserved',
    floor: 0,
    color: '#e8f8ee',
    accent: '#6ec490',
    order: 6,
    plannedIn: 'Future',
  },
  {
    id: 'pet_patio',
    name: 'Pet Patio',
    icon: 'pet_patio',
    status: 'reserved',
    floor: 0,
    color: '#fff8e1',
    accent: '#f0b84d',
    order: 7,
    plannedIn: 'Future',
  },
];

export function createRoomRegistry(initialRooms = DEFAULT_ROOMS) {
  const map = new Map();
  initialRooms.forEach((room) => {
    map.set(room.id, Object.freeze({ ...room }));
  });

  return {
    registerRoom(descriptor) {
      if (!descriptor || !descriptor.id) {
        throw new Error('Room descriptor must include an id.');
      }
      const prev = map.get(descriptor.id) || {};
      const next = Object.freeze({
        order: prev.order ?? map.size,
        status: 'playable',
        ...prev,
        ...descriptor,
      });
      map.set(next.id, next);
      return next;
    },
    getRoom(id) {
      return map.get(id) || null;
    },
    listRooms(filter = {}) {
      let arr = Array.from(map.values()).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
      if (filter.status) arr = arr.filter((r) => r.status === filter.status);
      if (!filter.includeReserved) arr = arr.filter((r) => r.status !== 'reserved');
      return arr;
    },
    isPlayable(id) {
      const r = map.get(id);
      return Boolean(r && r.status === 'playable');
    },
    hasRoom(id) {
      return map.has(id);
    },
  };
}

export const defaultRoomRegistry = createRoomRegistry();
