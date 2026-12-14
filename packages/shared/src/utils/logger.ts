export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface StructuredLogger {
  info: (message: string, meta?: Record<string, unknown>) => void;
  warn: (message: string, meta?: Record<string, unknown>) => void;
  error: (message: string, meta?: Record<string, unknown>) => void;
}

function writeLog(
  level: LogLevel,
  service: string,
  message: string,
  meta?: Record<string, unknown>,
): void {
  const entry = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service,
    message,
    ...meta,
  });

  if (level === 'ERROR') {
    console.error(entry);
    return;
  }
  if (level === 'WARN') {
    console.warn(entry);
    return;
  }
  console.log(entry);
}

/** Create a lightweight JSON logger tagged with the emitting service name. */
export function createLogger(service: string): StructuredLogger {
  return {
    info: (message: string, meta?: Record<string, unknown>): void => {
      writeLog('INFO', service, message, meta);
    },
    warn: (message: string, meta?: Record<string, unknown>): void => {
      writeLog('WARN', service, message, meta);
    },
    error: (message: string, meta?: Record<string, unknown>): void => {
      writeLog('ERROR', service, message, meta);
    },
  };
}
