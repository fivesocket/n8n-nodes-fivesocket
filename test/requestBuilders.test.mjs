import assert from 'node:assert/strict';
import test from 'node:test';
import {
	buildCancelOrderRequest,
	buildClosePositionRequest,
	buildGetBalanceRequest,
	buildGetCandlesRequest,
	buildGetPropStatusRequest,
	buildGetSnapshotRequest,
	buildGetSymbolsRequest,
	buildListAccountsRequest,
	buildListDealsRequest,
	buildListPositionsRequest,
	buildListTradesRequest,
	buildModifyOrderRequest,
	buildPlaceOrderRequest,
	collectHistoryPages,
	normalizeBaseUrl,
} from '../dist/nodes/FiveSocket/requestBuilders.js';
import { fiveSocketProperties } from '../dist/nodes/FiveSocket/descriptions.js';
import { FiveSocket } from '../dist/nodes/FiveSocket/FiveSocket.node.js';

test('normalizeBaseUrl strips trailing slashes', () => {
	assert.equal(normalizeBaseUrl('https://api.fivesocket.com/'), 'https://api.fivesocket.com');
	assert.equal(normalizeBaseUrl('https://api.fivesocket.com'), 'https://api.fivesocket.com');
});

test('list accounts path', () => {
	assert.deepEqual(buildListAccountsRequest(), {
		method: 'GET',
		path: '/v1/accounts',
	});
});

test('balance and snapshot encode account id', () => {
	assert.deepEqual(buildGetBalanceRequest('acc/1'), {
		method: 'GET',
		path: '/v1/accounts/acc%2F1/balance',
	});
	assert.deepEqual(buildGetSnapshotRequest('acc 1'), {
		method: 'GET',
		path: '/v1/accounts/acc%201/snapshot',
	});
});

test('positions path', () => {
	assert.equal(buildListPositionsRequest('acc_1').path, '/v1/accounts/acc_1/positions');
});

test('candles count mode omits range fields', () => {
	assert.deepEqual(
		buildGetCandlesRequest('acc_1', {
			symbol: 'EURUSD',
			timeframe: 'H1',
			count: 50,
		}),
		{
			method: 'GET',
			path: '/v1/accounts/acc_1/candles',
			qs: {
				symbol: 'EURUSD',
				timeframe: 'H1',
				count: 50,
			},
		},
	);
});

test('candles range mode', () => {
	const request = buildGetCandlesRequest('acc_1', {
		symbol: 'XAUUSD',
		timeframe: 'M15',
		from: '2026-01-01T00:00:00.000Z',
		to: '2026-01-02T00:00:00.000Z',
		limit: 200,
	});
	assert.equal(request.method, 'GET');
	assert.deepEqual(request.qs, {
		symbol: 'XAUUSD',
		timeframe: 'M15',
		from: '2026-01-01T00:00:00.000Z',
		to: '2026-01-02T00:00:00.000Z',
		limit: 200,
	});
});

test('symbols query', () => {
	assert.deepEqual(buildGetSymbolsRequest('acc_1', 'EURUSD,XAUUSD').qs, {
		symbols: 'EURUSD,XAUUSD',
	});
});

test('history trades and deals omit empty query values', () => {
	assert.deepEqual(buildListTradesRequest('acc_1', { to: '2026-01-01T00:00:00.000Z', limit: 10 }).qs, {
		to: '2026-01-01T00:00:00.000Z',
		limit: 10,
	});
	assert.deepEqual(buildListDealsRequest('acc_1', { cursor: 'abc', requireSynced: true }).qs, {
		cursor: 'abc',
		requireSynced: true,
	});
});

test('prop status path', () => {
	assert.equal(buildGetPropStatusRequest('acc_1').path, '/v1/accounts/acc_1/prop-status');
});

test('place order sends idempotency header and body', () => {
	const request = buildPlaceOrderRequest('acc_1', 'idem-1', {
		clientOrderId: 'tv-1',
		symbol: 'EURUSD',
		side: 'buy',
		type: 'market',
		volume: '0.10',
	});
	assert.equal(request.method, 'POST');
	assert.equal(request.path, '/v1/accounts/acc_1/execution/orders');
	assert.equal(request.headers['Idempotency-Key'], 'idem-1');
	assert.equal(request.body.clientOrderId, 'tv-1');
});

test('modify and cancel order paths', () => {
	const modify = buildModifyOrderRequest('acc_1', '1001', 'idem-2', { stopLoss: '1.09' });
	assert.equal(modify.method, 'PATCH');
	assert.equal(modify.path, '/v1/accounts/acc_1/execution/orders/1001');
	assert.equal(modify.headers['Idempotency-Key'], 'idem-2');

	const cancel = buildCancelOrderRequest('acc_1', '1001', 'idem-3');
	assert.equal(cancel.method, 'DELETE');
	assert.equal(cancel.path, '/v1/accounts/acc_1/execution/orders/1001');
	assert.equal(cancel.headers['Idempotency-Key'], 'idem-3');
});

test('close position path and body', () => {
	const request = buildClosePositionRequest('acc_1', '55', 'idem-4', {
		clientOrderId: 'close-1',
		volume: '0.05',
	});
	assert.equal(request.method, 'POST');
	assert.equal(request.path, '/v1/accounts/acc_1/execution/positions/55/close');
	assert.equal(request.headers['Idempotency-Key'], 'idem-4');
	assert.equal(request.body.volume, '0.05');
});

test('collectHistoryPages fetches all pages and omits from/to on cursor pages', async () => {
	const requests = [];
	const pages = [
		{ data: [{ id: '1' }, { id: '2' }], nextCursor: 'cur_2' },
		{ data: [{ id: '3' }], nextCursor: null },
	];
	const rows = await collectHistoryPages(
		(query) => buildListTradesRequest('acc_1', query),
		async (req) => {
			requests.push(req);
			return pages.shift();
		},
		{
			from: '2026-01-01T00:00:00.000Z',
			to: '2026-01-31T00:00:00.000Z',
			returnAll: true,
			requireSynced: true,
			pageSize: 2,
		},
	);
	assert.deepEqual(rows, [{ id: '1' }, { id: '2' }, { id: '3' }]);
	assert.equal(requests.length, 2);
	assert.deepEqual(requests[0].qs, {
		from: '2026-01-01T00:00:00.000Z',
		to: '2026-01-31T00:00:00.000Z',
		limit: 2,
		requireSynced: true,
	});
	assert.deepEqual(requests[1].qs, {
		cursor: 'cur_2',
		limit: 2,
		requireSynced: true,
	});
});

test('collectHistoryPages respects limit across pages and stops on repeated cursor', async () => {
	const limitedRequests = [];
	const limitedPages = [
		{ data: [{ id: '1' }, { id: '2' }], nextCursor: 'cur_2' },
		{ data: [{ id: '3' }, { id: '4' }], nextCursor: 'cur_3' },
	];
	const limited = await collectHistoryPages(
		(query) => buildListDealsRequest('acc_1', query),
		async (req) => {
			limitedRequests.push(req);
			return limitedPages.shift();
		},
		{
			to: '2026-01-31T00:00:00.000Z',
			returnAll: false,
			limit: 3,
			pageSize: 2,
		},
	);
	assert.deepEqual(limited, [{ id: '1' }, { id: '2' }, { id: '3' }]);
	assert.equal(limitedRequests.length, 2);
	assert.equal(limitedRequests[0].qs.limit, 2);
	assert.equal(limitedRequests[1].qs.limit, 1);

	let calls = 0;
	const guarded = await collectHistoryPages(
		(query) => buildListDealsRequest('acc_1', query),
		async () => {
			calls += 1;
			return { data: [{ id: String(calls) }], nextCursor: 'same_cursor' };
		},
		{
			to: '2026-01-31T00:00:00.000Z',
			returnAll: true,
			pageSize: 1,
		},
	);
	assert.equal(calls, 2);
	assert.deepEqual(guarded, [{ id: '1' }, { id: '2' }]);
});

test('node properties satisfy n8n pagination, collection, and conditional-required guidelines', () => {
	assert.equal(
		fiveSocketProperties.some((p) => p.name === 'cursor'),
		false,
	);

	const returnAll = fiveSocketProperties.find(
		(p) => p.name === 'returnAll' && p.displayOptions?.show?.resource?.includes('history'),
	);
	assert.ok(returnAll);
	assert.equal(returnAll.type, 'boolean');

	const historyLimit = fiveSocketProperties.find(
		(p) => p.name === 'limit' && p.displayOptions?.show?.resource?.includes('history'),
	);
	assert.ok(historyLimit);
	assert.deepEqual(historyLimit.displayOptions?.show?.returnAll, [false]);

	const historyOptions = fiveSocketProperties.find(
		(p) => p.name === 'options' && p.displayOptions?.show?.resource?.includes('history'),
	);
	assert.equal(historyOptions?.type, 'collection');
	assert.deepEqual(
		historyOptions.options.map((o) => o.name),
		['from', 'requireSynced'],
	);

	for (const optionalTopLevel of [
		'stopLoss',
		'takeProfit',
		'deviationPoints',
		'magic',
		'fillPolicy',
		'closeVolume',
		'requireSynced',
	]) {
		assert.equal(
			fiveSocketProperties.some((p) => p.name === optionalTopLevel),
			false,
			`${optionalTopLevel} must be inside a collection`,
		);
	}

	const placeAdditional = fiveSocketProperties.find(
		(p) => p.name === 'additionalFields' && p.displayOptions?.show?.operation?.includes('place'),
	);
	assert.deepEqual(
		placeAdditional.options.map((o) => o.name),
		['deviationPoints', 'fillPolicy', 'magic', 'stopLoss', 'takeProfit'],
	);

	const modifyAdditional = fiveSocketProperties.find(
		(p) => p.name === 'additionalFields' && p.displayOptions?.show?.operation?.includes('modify'),
	);
	assert.deepEqual(
		modifyAdditional.options.map((o) => o.name),
		['price', 'stopLimitPrice', 'stopLoss', 'takeProfit'],
	);

	const closeAdditional = fiveSocketProperties.find(
		(p) =>
			p.name === 'additionalFields' && p.displayOptions?.show?.operation?.includes('closePosition'),
	);
	assert.deepEqual(
		closeAdditional.options.map((o) => o.name),
		['closeVolume', 'deviationPoints', 'fillPolicy'],
	);

	const placePrice = fiveSocketProperties.find((p) => p.name === 'price');
	assert.equal(placePrice?.required, true);
	assert.deepEqual(placePrice?.displayOptions?.show, {
		resource: ['order'],
		operation: ['place'],
		type: ['limit', 'stop', 'stop_limit'],
	});

	const placeStopLimitPrice = fiveSocketProperties.find((p) => p.name === 'stopLimitPrice');
	assert.equal(placeStopLimitPrice?.required, true);
	assert.deepEqual(placeStopLimitPrice?.displayOptions?.show, {
		resource: ['order'],
		operation: ['place'],
		type: ['stop_limit'],
	});

	const expiresAt = fiveSocketProperties.find((p) => p.name === 'expiresAt');
	assert.equal(expiresAt?.required, true);
	assert.deepEqual(expiresAt?.displayOptions?.show, {
		resource: ['order'],
		operation: ['place', 'modify'],
		timeInForce: ['specified', 'specified_day'],
	});

	const timeInForceFields = fiveSocketProperties.filter((p) => p.name === 'timeInForce');
	assert.equal(timeInForceFields.length, 2);
});

function createExecuteContext({ items, paramsByItem, continueOnFail, handler }) {
	return {
		getInputData: () => items,
		getNode: () => ({ id: 'node-1', name: 'FiveSocket', type: 'n8n-nodes-fivesocket.fiveSocket', typeVersion: 1, position: [0, 0], parameters: {} }),
		getCredentials: async () => ({ baseUrl: 'https://api.fivesocket.com' }),
		getNodeParameter: (name, itemIndex, fallback) => {
			const params = paramsByItem[itemIndex] ?? {};
			return name in params ? params[name] : fallback;
		},
		continueOnFail: () => continueOnFail,
		helpers: {
			httpRequestWithAuthentication: async (_credName, options) => handler(options),
			returnJsonArray: (data) => (Array.isArray(data) ? data : [data]).map((json) => ({ json })),
			constructExecutionMetaData: (itemsList, meta) =>
				itemsList.map((entry) => ({ ...entry, pairedItem: meta.itemData })),
		},
	};
}

test('execute continues batch and emits paired error item when continueOnFail is true', async () => {
	const node = new FiveSocket();
	const calls = [];
	const ctx = createExecuteContext({
		items: [{ json: { id: 1 } }, { json: { id: 2 } }],
		paramsByItem: [
			{ resource: 'account', operation: 'getBalance', accountId: 'acc_bad' },
			{ resource: 'account', operation: 'getBalance', accountId: 'acc_ok' },
		],
		continueOnFail: true,
		handler: async (options) => {
			calls.push(options.url);
			if (options.url.includes('acc_bad')) {
				const err = new Error('Account not found');
				err.response = {
					body: { error: { code: 'account_not_found', message: 'No such account', requestId: 'req-1' } },
				};
				throw err;
			}
			return { balance: 1000, currency: 'USD' };
		},
	});

	const [output] = await node.execute.call(ctx);
	assert.equal(calls.length, 2);
	assert.equal(output.length, 2);
	assert.deepEqual(output[0].pairedItem, { item: 0 });
	assert.match(output[0].json.error, /account_not_found/);
	assert.deepEqual(output[1], {
		json: { balance: 1000, currency: 'USD' },
		pairedItem: { item: 1 },
	});
});

test('execute throws and aborts batch when continueOnFail is false', async () => {
	const node = new FiveSocket();
	const calls = [];
	const ctx = createExecuteContext({
		items: [{ json: { id: 1 } }, { json: { id: 2 } }],
		paramsByItem: [
			{ resource: 'account', operation: 'getBalance', accountId: 'acc_bad' },
			{ resource: 'account', operation: 'getBalance', accountId: 'acc_ok' },
		],
		continueOnFail: false,
		handler: async (options) => {
			calls.push(options.url);
			throw new Error('boom');
		},
	});

	await assert.rejects(() => node.execute.call(ctx), /boom/);
	assert.equal(calls.length, 1);
});
