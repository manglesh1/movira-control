export function routeError(config, keys) {
  const { primary, fallback } = config;
  for (const item of [primary, fallback].filter(Boolean)) {
    const slot = item === primary ? "primary" : "fallback";
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/.test(item.model))
      return "Enter a valid " + slot + " model ID without spaces.";
    if (item.provider === "local" && (!Number.isInteger(item.port) || item.port < 1024 || item.port > 65535))
      return "Use a local port from 1024 to 65535.";
    const key = keys[item.provider];
    if (key && (!key.trim() || !/^[ -~]+$/.test(key))) return "Check the provider key for invalid characters.";
    if (item.provider !== "local" && !key && !config.configured?.includes(item.provider))
      return "Enter an API key for the " + slot + " provider.";
  }
  if (!primary) return "Choose a primary model.";
  if (fallback && primary.provider === fallback.provider && primary.model === fallback.model &&
    (primary.provider !== "local" || primary.port === fallback.port)) return "Choose a different fallback model.";
  return "";
}
