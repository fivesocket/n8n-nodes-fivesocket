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

export type HistoryPageResponse = {
	data?: unknown[];
	nextCursor?: string | null;
};

export async function collectHistoryPages(
	buildPageRequest: (query: {
		from?: string;
		to?: string;
		limit?: number;
		cursor?: string;
		requireSynced?: boolean;
	}) => BuiltRequest,
	fetchPage: (request: BuiltRequest) => Promise<HistoryPageResponse>,
	options: {
		from?: string;
		to?: string;
		returnAll: boolean;
		limit?: number;
		requireSynced?: boolean;
		pageSize?: number;
	},
): Promise<unknown[]> {
	const pageSize = options.pageSize ?? 1000;
	const targetLimit = options.returnAll ? undefined : Math.max(1, options.limit ?? 50);
	const initialLimit = targetLimit === undefined ? pageSize : Math.min(targetLimit, pageSize);
	const rows: unknown[] = [];
	const seenCursors = new Set<string>();

	let page = await fetchPage(
		buildPageRequest({
			from: options.from,
			to: options.to,
			limit: initialLimit,
			requireSynced: options.requireSynced,
		}),
	);

	while (true) {
		if (Array.isArray(page.data)) {
			rows.push(...page.data);
		}
		if (targetLimit !== undefined && rows.length >= targetLimit) {
			return rows.slice(0, targetLimit);
		}
		const nextCursor = typeof page.nextCursor === 'string' && page.nextCursor.length > 0
			? page.nextCursor
			: undefined;
		if (!nextCursor || seenCursors.has(nextCursor)) {
			return rows;
		}
		seenCursors.add(nextCursor);
		const nextLimit = targetLimit === undefined
			? pageSize
			: Math.min(targetLimit - rows.length, pageSize);
		page = await fetchPage(
			buildPageRequest({
				cursor: nextCursor,
				limit: nextLimit,
				requireSynced: options.requireSynced,
			}),
		);
	}
}

export function normalizeBaseUrl(baseUrl: string): string {
	return baseUrl.replace(/\/+$/, '');
}
