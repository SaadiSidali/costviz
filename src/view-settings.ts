export const defaultViewSettings = {
  provider: true,
  region: false,
  network: false,
  zone: false,
  details: true,
  connectionLabels: true,
  stackReplicas: true,
};
export type ViewSettings = typeof defaultViewSettings;
export const viewSettingsKey = "costviz:view-settings:v1";
export function parseViewSettings(value: unknown): ViewSettings {
  const settings = { ...defaultViewSettings };
  if (value && typeof value === "object")
    for (const key of Object.keys(settings) as (keyof ViewSettings)[])
      if (typeof (value as ViewSettings)[key] === "boolean")
        settings[key] = (value as ViewSettings)[key];
  return settings;
}
