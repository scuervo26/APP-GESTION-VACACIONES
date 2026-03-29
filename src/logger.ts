type LogLevel = 'debug' | 'info' | 'warn' | 'error';
type LogContext = Record<string, unknown> | undefined;

const isDev = import.meta.env?.DEV ?? false;

const shouldLog = (level: LogLevel) => level === 'error' || level === 'warn' || isDev;

const normalizeContext = (context?: LogContext) => {
  if (!context) return undefined;
  const keys = Object.keys(context);
  return keys.length ? context : undefined;
};

const log = (level: LogLevel, message: string, context?: LogContext) => {
  if (!shouldLog(level)) return;
  const payload = normalizeContext(context);
  if (payload) {
    console[level](message, payload);
    return;
  }
  console[level](message);
};

export const logger = {
  debug: (message: string, context?: LogContext) => log('debug', message, context),
  info: (message: string, context?: LogContext) => log('info', message, context),
  warn: (message: string, context?: LogContext) => log('warn', message, context),
  error: (message: string, context?: LogContext) => log('error', message, context),
};

