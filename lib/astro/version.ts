/**
 * Engine version. Bump it whenever any calculation output can change for the same
 * input and options (a formula fix, a new default, a changed convention), so cached
 * results keyed by {@link chartId} are not reused across incompatible versions.
 *
 * - MAJOR: a breaking change to the shape of the output types.
 * - MINOR: a calculation result changes, or a field is added.
 * - PATCH: no output change (refactor, performance, documentation).
 *
 * Client-safe: no imports.
 */
export const ENGINE_VERSION = "1.8.0"
