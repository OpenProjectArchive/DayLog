export type DeviceCalendar = { id: string; title: string; color: string };

export const deviceCalendarAvailable = false;
export async function askCalendarAccess(): Promise<boolean> {
  return false;
}
export async function listDeviceCalendars(): Promise<DeviceCalendar[]> {
  return [];
}
export async function refreshDeviceEvents() {}
