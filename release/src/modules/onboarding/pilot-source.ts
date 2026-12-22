const pilotSources = ["home", "ecommerce", "direct", "demo", "guide", "pricing", "how-it-works"] as const;

export type PilotSource = typeof pilotSources[number];

export function resolvePilotSource(value: unknown): PilotSource {
  return pilotSources.find(source => source === value) ?? "direct";
}
