// src/lib/subdominio.ts mira `location` (solo en localhost, nunca en el Worker): que compile con los tipos de Workers.
declare const location: { search: string } | undefined;
