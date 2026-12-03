export type LogLevel = "info" | "warn" | "error";

export function logEvent(
  level: LogLevel,
  event: string,
  meta: Record<string, unknown> = {}
) {
  const sanitized = { ...meta };
  for (const sensitiveKey of ["password", "token", "secret", "serviceKey"]) {
    if (sensitiveKey in sanitized) {
      sanitized[sensitiveKey] = "[REDACTED]";
    }
  }
  const record = {
    ts: new Date().toISOString(),
    level,
    event,
    ...sanitized,
  };
  if (level === "error") {
    console.error(JSON.stringify(record));
  } else {
    console.log(JSON.stringify(record));
  }
}
