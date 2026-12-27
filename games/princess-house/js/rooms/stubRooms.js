/* Extensible room stub registry hooks for Part 2 (Kitchen, Classroom), Part 3 (Living Room TV), and future rooms. */

export function registerUpcomingRooms(roomRegistry) {
  // Kitchen, Classroom & Living Room TV Theater are playable; keep future room slots reserved.
  const stubs = [
    { id: 'greenhouse', status: 'reserved', labelKey: 'greenhouse', summary: 'Garden flowers' },
    { id: 'pet_patio', status: 'reserved', labelKey: 'pet_patio', summary: 'Play patio' },
  ];
  stubs.forEach((stub) => {
    const existing = roomRegistry.getRoom(stub.id);
    if (existing) {
      roomRegistry.registerRoom({ ...existing, ...stub });
    } else {
      roomRegistry.registerRoom(stub);
    }
  });
  return roomRegistry.listRooms({ includeReserved: true });
}
