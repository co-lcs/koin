import type { RequestEvent } from '@sveltejs/kit';
import { trustedProxies } from './config.js';

/**
 * The client address. `CF-Connecting-IP` is honoured only when the TCP peer is one of the
 * configured proxies (the tunnel host); otherwise anyone on the LAN could forge it.
 */
export function clientIp(event: Pick<RequestEvent, 'getClientAddress' | 'request'>): string {
	const peer = event.getClientAddress().replace(/^::ffff:/, '');
	if (trustedProxies.has(peer)) {
		const forwarded = event.request.headers.get('cf-connecting-ip');
		if (forwarded) return forwarded.trim();
	}
	return peer;
}
