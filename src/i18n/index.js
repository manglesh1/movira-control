import aero from "./locales/en/aero.json";

export const dateLocale = undefined;

export function t(key, values = {}) {
  const name = key.split(":").at(-1);
  const plural = values.count === undefined ? "" : values.count === 1 ? "_one" : "_other";
  return (aero[name + plural] || aero[name] || name).replace(/\{\{(\w+)\}\}/g, (_, field) => values[field] ?? "");
}
