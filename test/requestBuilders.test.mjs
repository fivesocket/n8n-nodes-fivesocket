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
	normalizeBaseUrl,
} from '../dist/nodes/FiveSocket/requestBuilders.js';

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
