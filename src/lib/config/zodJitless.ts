import { config } from "zod";

/**
 * Zod probes `new Function("")` when the first object schema is created. Our CSP
 * forbids eval, so in a browser that is a (harmless) violation report per visitor.
 * Import this before building a schema in any module that reaches the browser.
 */
if (typeof window !== "undefined") config({ jitless: true });
