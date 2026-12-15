"use client";
import { installRuntimeFirewall } from "@/security/runtimeFirewall";

// Se ejecuta al EVALUAR el módulo (antes de que React hidrate o monte nada): fetch, XHR, sendBeacon, WebSocket, CapacitorHttp y consola quedan envueltos y bloqueados.
installRuntimeFirewall();
export default function FirewallBoot() { return null; }
