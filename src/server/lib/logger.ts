import winston from 'winston';

const transports: winston.transport[] = [
  new winston.transports.Console({
    format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
  }),
];

if (process.env.LOG_TO_FILE === 'true' && process.env.NODE_ENV !== 'test') {
  transports.push(
    new winston.transports.File({
      filename: 'server.log',
      format: winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          const metaKeys = Object.keys(meta).filter((k) => k !== 'service');
          const metaStr = metaKeys.length > 0 ? ` ${JSON.stringify(meta)}` : '';
          return `[${timestamp}] [${level.toUpperCase()}]: ${message}${metaStr}`;
        })
      ),
    })
  );
}

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  defaultMeta: { service: 'ai-agy-backend' },
  transports,
});

// If we are in production or want pure JSON, we can configure a JSON transport
if (process.env.NODE_ENV === 'production' || process.env.JSON_LOG === 'true') {
  const prodTransports: winston.transport[] = [new winston.transports.Console()];
  if (process.env.LOG_TO_FILE === 'true') {
    prodTransports.push(new winston.transports.File({ filename: 'server.log' }));
  }
  logger.configure({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    transports: prodTransports,
  });
}

export default logger;
