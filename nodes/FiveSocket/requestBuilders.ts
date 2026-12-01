export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export type BuiltRequest = {
	method: HttpMethod;
	path: string;
	qs?: Record<string, string | number | boolean>;
	body?: Record<string, unknown>;
	headers?: Record<string, string>;
};

function encodePathSegment(value: string): string {
	return encodeURIComponent(value);
}

function omitEmpty(qs: Record<string, string | number | boolean | undefined>): Record<string, string | number | boolean> {
	const out: Record<string, string | number | boolean> = {};
	for (const [key, value] of Object.entries(qs)) {
		if (value === undefined || value === '') {
			continue;
		}
		out[key] = value;
	}
	return out;
}

function withIdempotency(idempotencyKey: string, headers: Record<string, string> = {}): Record<string, string> {
	return {
		...headers,
		'Idempotency-Key': idempotencyKey,
	};
}

export function buildListAccountsRequest(): BuiltRequest {
	return {
		method: 'GET',
		path: '/v1/accounts',
	};
}

export function buildGetBalanceRequest(accountId: string): BuiltRequest {
	return {
		method: 'GET',
		path: `/v1/accounts/${encodePathSegment(accountId)}/balance`,
	};
}

export function buildGetSnapshotRequest(accountId: string): BuiltRequest {
	return {
		method: 'GET',
		path: `/v1/accounts/${encodePathSegment(accountId)}/snapshot`,
	};
}

export function buildListPositionsRequest(accountId: string): BuiltRequest {
	return {
		method: 'GET',
		path: `/v1/accounts/${encodePathSegment(accountId)}/positions`,
	};
}

export function buildGetCandlesRequest(
	accountId: string,
	query: {
		symbol: string;
		timeframe: string;
		count?: number;
		from?: string;
		to?: string;
		limit?: number;
	},
): BuiltRequest {
	return {
		method: 'GET',
		path: `/v1/accounts/${encodePathSegment(accountId)}/candles`,
		qs: omitEmpty({
			symbol: query.symbol,
			timeframe: query.timeframe,
			count: query.count,
			from: query.from,
			to: query.to,
			limit: query.limit,
		}),
	};
}

export function buildGetSymbolsRequest(accountId: string, symbols: string): BuiltRequest {
	return {
		method: 'GET',
		path: `/v1/accounts/${encodePathSegment(accountId)}/symbols`,
		qs: omitEmpty({ symbols }),
	};
}

export function buildListTradesRequest(
	accountId: string,
	query: {
		from?: string;
		to?: string;
		limit?: number;
		cursor?: string;
		requireSynced?: boolean;
	},
): BuiltRequest {
	return {
		method: 'GET',
		path: `/v1/accounts/${encodePathSegment(accountId)}/trades`,
		qs: omitEmpty({
			from: query.from,
			to: query.to,
			limit: query.limit,
			cursor: query.cursor,
			requireSynced: query.requireSynced,
		}),
	};
}

export function buildListDealsRequest(
	accountId: string,
	query: {
		from?: string;
		to?: string;
		limit?: number;
		cursor?: string;
		requireSynced?: boolean;
	},
): BuiltRequest {
	return {
		method: 'GET',
		path: `/v1/accounts/${encodePathSegment(accountId)}/deals`,
		qs: omitEmpty({
			from: query.from,
			to: query.to,
			limit: query.limit,
			cursor: query.cursor,
			requireSynced: query.requireSynced,
		}),
	};
}

export function buildGetPropStatusRequest(accountId: string): BuiltRequest {
	return {
		method: 'GET',
		path: `/v1/accounts/${encodePathSegment(accountId)}/prop-status`,
	};
}

export function buildPlaceOrderRequest(
	accountId: string,
	idempotencyKey: string,
	body: Record<string, unknown>,
): BuiltRequest {
	return {
		method: 'POST',
		path: `/v1/accounts/${encodePathSegment(accountId)}/execution/orders`,
		body,
		headers: withIdempotency(idempotencyKey),
	};
}

export function buildModifyOrderRequest(
	accountId: string,
	orderId: string,
	idempotencyKey: string,
	body: Record<string, unknown>,
): BuiltRequest {
	return {
		method: 'PATCH',
		path: `/v1/accounts/${encodePathSegment(accountId)}/execution/orders/${encodePathSegment(orderId)}`,
		body,
		headers: withIdempotency(idempotencyKey),
	};
}

export function buildCancelOrderRequest(
	accountId: string,
	orderId: string,
	idempotencyKey: string,
): BuiltRequest {
	return {
		method: 'DELETE',
		path: `/v1/accounts/${encodePathSegment(accountId)}/execution/orders/${encodePathSegment(orderId)}`,
		headers: withIdempotency(idempotencyKey),
	};
}

export function buildClosePositionRequest(
	accountId: string,
	positionId: string,
	idempotencyKey: string,
	body: Record<string, unknown>,
): BuiltRequest {
	return {
		method: 'POST',
		path: `/v1/accounts/${encodePathSegment(accountId)}/execution/positions/${encodePathSegment(positionId)}/close`,
		body,
		headers: withIdempotency(idempotencyKey),
	};
}

export function normalizeBaseUrl(baseUrl: string): string {
	return baseUrl.replace(/\/+$/, '');
}
