export const defaultViewSettings = {
  minimap: false,
  snap: false,
  provider: true,
  region: false,
  network: false,
  zone: false,
  details: true,
  connectionLabels: true,
  stackReplicas: true,
};
export type ViewSettings = typeof defaultViewSettings;
export function parseViewSettings(value: unknown): ViewSettings {
  const settings = { ...defaultViewSettings };
  if (value && typeof value === "object")
    for (const key of Object.keys(settings) as (keyof ViewSettings)[])
      if (typeof (value as ViewSettings)[key] === "boolean")
        settings[key] = (value as ViewSettings)[key];
  return settings;
}

export function costShade(monthly = 0, total = 0) {
  if (!monthly || !total) return "#a1aab7";
  const share = monthly / total;
  return share >= 0.25 ? "#173672" : share >= 0.1 ? "#327ac1" : "#86c5f4";
}

export const viewOptions = [
  ["minimap", "Cost minimap · darker blue means higher monthly cost"],
  ["snap", "Snap dragged nodes to the 24 px grid"],
  ["provider", "Provider boundaries"],
  ["region", "Region boundaries"],
  ["network", "VPC / network boundaries"],
  ["zone", "Availability-zone boundaries"],
  ["details", "Service plan and management details"],
  ["connectionLabels", "Connection labels"],
  ["stackReplicas", "Stack database replicas with their primary"],
] as const satisfies ReadonlyArray<readonly [keyof ViewSettings, string]>;
