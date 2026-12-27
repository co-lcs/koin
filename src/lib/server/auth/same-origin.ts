import { origin } from './config.js';

/** JSON endpoints are not covered by SvelteKit's form check: require our own origin explicitly. */
export const fromOurOrigin = (request: Request) => request.headers.get('origin') === origin;
