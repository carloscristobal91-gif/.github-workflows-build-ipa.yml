"use client";
import { Preferences } from "@capacitor/preferences";
import { vaultOpen, vaultSeal } from "@/security/localVault";

/**
 * Almacén clave-valor persistente. En Android usa SharedPreferences (@capacitor/preferences),
 * que el sistema no purga como puede ocurrir con el almacenamiento del WebView.
 * Se mantiene un espejo en localStorage: si Preferences falla o está vacío, se lee de ahí
 * y se re-migra a Preferences.
 */
const MIRROR = "igas-kv:";

export async function kvGet(key: string): Promise<string | null> {
  try {
    const { value } = await Preferences.get({ key });
    const v = await vaultOpen(value); // descifra (los valores antiguos en claro se aceptan y se re-cifran al guardar)
    if (v != null) return v;
  } catch { /* cae al espejo */ }
  try {
    const m = localStorage.getItem(MIRROR + key) ?? localStorage.getItem(key);
    if (m != null) {
      vaultSeal(m).then((sv) => Preferences.set({ key, value: sv })).catch(() => {});
      return m;
    }
  } catch { /* sin localStorage */ }
  return null;
}

export async function kvSet(key: string, value: string): Promise<void> {
  try { localStorage.setItem(MIRROR + key, value); } catch { /* cuota o modo privado */ }
  try { await Preferences.set({ key, value: await vaultSeal(value) }); } catch { /* el espejo ya lo guarda */ }
}

export async function kvRemove(key: string): Promise<void> {
  try { localStorage.removeItem(MIRROR + key); } catch { /* */ }
  try { await Preferences.remove({ key }); } catch { /* */ }
}

export async function kvGetJSON<T>(key: string, fallback: T): Promise<T> {
  const raw = await kvGet(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

export const kvSetJSON = (key: string, v: unknown) => kvSet(key, JSON.stringify(v));
