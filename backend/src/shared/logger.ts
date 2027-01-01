import { AsyncLocalStorage } from 'node:async_hooks';
import { configure, getConsoleSink, type LogLevel } from '@logtape/logtape';

export async function configureLogging(level: LogLevel): Promise<void> {
  await configure({
    sinks: { console: getConsoleSink() },
    contextLocalStorage: new AsyncLocalStorage(),
    loggers: [
      { category: 'neurea', lowestLevel: level, sinks: ['console'] },
      { category: 'fedify', lowestLevel: 'warning', sinks: ['console'] },
      // Avisa de un 404 por cada petición que no es suya (toda la API).
      {
        category: ['fedify', 'federation', 'http'],
        lowestLevel: 'error',
        sinks: ['console'],
        parentSinks: 'override',
      },
      { category: ['logtape', 'meta'], lowestLevel: 'warning', sinks: ['console'] },
    ],
  });
}
