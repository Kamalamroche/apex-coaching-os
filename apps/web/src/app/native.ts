import { notificationPath, type NativePermission, type NativePlatform } from "@apex/core";

/* True inside the App Store or Google Play app (the Capacitor shell in apps/mobile), which adds
   window.Capacitor. The web app itself doesn't import Capacitor, so the website is unchanged. */
export function isNativeApp(): boolean {
  const cap = typeof window === "undefined" ? undefined : (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

/* ---------- Native push (the @capacitor/push-notifications plugin in apps/mobile) ----------
   Reached through window.Capacitor at run time, so the website bundle stays free of Capacitor. */


interface Listener { remove: () => Promise<void> }
export interface PushPlugin {
  checkPermissions(): Promise<{ receive: NativePermission }>;
  requestPermissions(): Promise<{ receive: NativePermission }>;
  register(): Promise<void>;
  unregister?(): Promise<void>;
  addListener(event: "registration", fn: (t: { value: string }) => void): Promise<Listener>;
  addListener(event: "registrationError", fn: (e: { error: string }) => void): Promise<Listener>;
  addListener(event: "pushNotificationActionPerformed", fn: (a: { notification: { data?: Record<string, unknown> } }) => void): Promise<Listener>;
}

type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string; isPluginAvailable?: (n: string) => boolean; Plugins?: Record<string, unknown>; registerPlugin?: (n: string) => unknown };
const cap = (): Cap | undefined => (typeof window === "undefined" ? undefined : (window as Window & { Capacitor?: Cap }).Capacitor);

export function nativePlatform(): NativePlatform | null {
  const p = isNativeApp() ? cap()?.getPlatform?.() : null;
  return p === "ios" || p === "android" ? p : null;
}

/** The push plugin, or null on the website or in an older app build without it. */
export function pushPlugin(): PushPlugin | null {
  const c = cap();
  if (!isNativeApp() || !c) return null;
  if (c.isPluginAvailable && !c.isPluginAvailable("PushNotifications")) return null;
  const p = (c.Plugins?.PushNotifications ?? c.registerPlugin?.("PushNotifications")) as PushPlugin | undefined;
  return p ?? null;
}

/** The phone's permission, read once at start and after each change, so screens can ask synchronously. */
let permission: NativePermission | null = null;
export const nativePermission = () => (pushPlugin() ? permission ?? "prompt" : null);
export async function refreshNativePermission(): Promise<NativePermission | null> {
  const p = pushPlugin();
  if (!p) return null;
  try { permission = (await p.checkPermissions()).receive; } catch { permission = null; }
  return permission;
}
export const setNativePermission = (v: NativePermission) => { permission = v; };

/** A tapped notification opens the page it's about (a message thread, today's workout). */
export function listenForNotificationTaps(): void {
  const p = pushPlugin();
  if (!p) return;
  void refreshNativePermission();
  void p.addListener("pushNotificationActionPerformed", (a) => {
    const path = notificationPath(a.notification.data?.url, location.origin);
    if (path && path !== `${location.pathname}${location.search}`) location.assign(path);
  });
}
