import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { displayName } from './names';
import type { GardenPlant } from '../types';

// recordatorios de riego de "Mi jardín". Son notificaciones LOCALES: las programa el
// propio celular, sin servidor de push (funcionan en Expo Go). Hay una sola programada
// por planta, con identificador "riego-<id>", y se reprograman cada vez que cambia el jardín.

const CHANNEL_ID = 'riego';
const ID_PREFIX = 'riego-';
const DAY_MS = 24 * 60 * 60 * 1000;

// con la app abierta, mostrar el aviso igual (por defecto no se muestra nada).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

// día (a las 00:00) en el que toca el próximo riego.
export function nextWateringDay(plant: GardenPlant): Date {
  const day = startOfDay(new Date(plant.lastWateredAt));
  day.setDate(day.getDate() + plant.intervalDays);
  return day;
}

// días que faltan para regar: 0 = hoy, negativo = atrasada.
export function daysUntilWatering(
  plant: GardenPlant,
  now = new Date(),
): number {
  const diff = nextWateringDay(plant).getTime() - startOfDay(now).getTime();
  return Math.round(diff / DAY_MS);
}

export function wateringLabel(plant: GardenPlant): string {
  const days = daysUntilWatering(plant);
  if (days < 0) return 'Toca regar';
  if (days === 0) return 'Toca regar hoy';
  if (days === 1) return 'Mañana';
  return `En ${days} días`;
}

export function isDue(plant: GardenPlant): boolean {
  return daysUntilWatering(plant) <= 0;
}

export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

// cuándo avisar: el día que toca a la hora elegida. Si eso ya pasó (atrasada, o hoy
// después de la hora), al siguiente horario elegido: así avisa una vez por día hasta regarla.
export function nextReminderDate(plant: GardenPlant, now = new Date()): Date {
  const at = nextWateringDay(plant);
  at.setHours(plant.reminderHour, plant.reminderMinute, 0, 0);
  if (at > now) return at;

  const next = new Date(now);
  next.setHours(plant.reminderHour, plant.reminderMinute, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next;
}

// en Android 8+ toda notificación va en un canal (y en Android 13+ el pedido de permiso
// no aparece hasta que exista uno). Devuelve el canal a usar, o undefined para el canal
// por defecto de Expo: en Expo Go crear canales propios falla (falta esa parte nativa).
async function ensureChannel(): Promise<string | undefined> {
  if (Platform.OS !== 'android') return undefined;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Recordatorios de riego',
      importance: Notifications.AndroidImportance.HIGH,
    });
    return CHANNEL_ID;
  } catch {
    return undefined;
  }
}

// pide permiso para notificar (solo pregunta la primera vez). true si quedó permitido.
export async function requestReminderPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function cancelGardenReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith(ID_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

// deja programado exactamente un aviso por planta del jardín. Sin permiso no hace nada.
export async function syncReminders(plants: GardenPlant[]): Promise<void> {
  if (Platform.OS === 'web') return;
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;

  const channelId = await ensureChannel();
  await cancelGardenReminders();

  await Promise.all(
    plants.map((plant) => {
      const nombre = plant.identification
        ? displayName(plant.identification)
        : 'Tu planta';
      return Notifications.scheduleNotificationAsync({
        identifier: `${ID_PREFIX}${plant.id}`,
        content: {
          title: 'Toca regar',
          body: `${nombre}: hoy le toca agua.`,
          data: { identificationId: plant.identificationId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: nextReminderDate(plant),
          channelId,
        },
      });
    }),
  );
}

// al cerrar sesión: que no lleguen avisos de un jardín que ya no es de este usuario.
export async function clearReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  await cancelGardenReminders();
}
