/** Patrón LIKE para «contiene»: los comodines del texto se buscan tal cual. */
export const contains = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
