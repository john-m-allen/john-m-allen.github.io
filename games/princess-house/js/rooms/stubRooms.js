/* All 8 dollhouse rooms are now active; keep registerUpcomingRooms exported for import compatibility. */

export function registerUpcomingRooms(roomRegistry) {
  if (!roomRegistry) return [];
  return roomRegistry.listRooms({ includeReserved: true });
}
