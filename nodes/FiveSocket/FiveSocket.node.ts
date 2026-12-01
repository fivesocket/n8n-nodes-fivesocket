import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { fiveSocketProperties } from './descriptions';
import { fiveSocketApiRequest } from './GenericFunctions';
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
	type BuiltRequest,
} from './requestBuilders';

function optionalString(value: unknown): string | undefined {
	if (typeof value !== 'string') {
		return undefined;
	}
	const trimmed = value.trim();
	return trimmed === '' ? undefined : trimmed;
}

function buildOrderBody(parameters: {
	clientOrderId: string;
	symbol: string;
	side: string;
	type: string;
	volume: string;
	price?: string;
	stopLimitPrice?: string;
	stopLoss?: string;
	takeProfit?: string;
	deviationPoints: number;
	magic: string;
	fillPolicy: string;
	timeInForce: string;
	expiresAt?: string;
}): Record<string, unknown> {
	const body: Record<string, unknown> = {
		clientOrderId: parameters.clientOrderId,
		symbol: parameters.symbol,
		side: parameters.side,
		type: parameters.type,
		volume: parameters.volume,
		deviationPoints: parameters.deviationPoints,
		magic: parameters.magic,
		fillPolicy: parameters.fillPolicy,
		timeInForce: parameters.timeInForce,
	};
	if (parameters.price) body.price = parameters.price;
	if (parameters.stopLimitPrice) body.stopLimitPrice = parameters.stopLimitPrice;
	if (parameters.stopLoss) body.stopLoss = parameters.stopLoss;
	if (parameters.takeProfit) body.takeProfit = parameters.takeProfit;
	if (parameters.expiresAt) body.expiresAt = parameters.expiresAt;
	return body;
}

function buildModifyBody(parameters: {
	price?: string;
	stopLimitPrice?: string;
	stopLoss?: string;
	takeProfit?: string;
	timeInForce?: string;
	expiresAt?: string;
}): Record<string, unknown> {
	const body: Record<string, unknown> = {};
	if (parameters.price) body.price = parameters.price;
	if (parameters.stopLimitPrice) body.stopLimitPrice = parameters.stopLimitPrice;
	if (parameters.stopLoss) body.stopLoss = parameters.stopLoss;
	if (parameters.takeProfit) body.takeProfit = parameters.takeProfit;
	if (parameters.timeInForce) body.timeInForce = parameters.timeInForce;
	if (parameters.expiresAt) body.expiresAt = parameters.expiresAt;
	return body;
}

export class FiveSocket implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FiveSocket',
		name: 'fiveSocket',
		icon: { light: 'file:fivesocket.svg', dark: 'file:fivesocket.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Hosted MetaTrader 5 REST API. Orders need trading:execute, per-symbol maxVolume caps, and the prop-firm order guard. Investor-password links are read-only.',
		defaults: {
			name: 'FiveSocket',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'fiveSocketApi',
				required: true,
			},
		],
		properties: fiveSocketProperties,
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			const resource = this.getNodeParameter('resource', i) as string;
			const operation = this.getNodeParameter('operation', i) as string;
			let request: BuiltRequest;

			if (resource === 'account' && operation === 'list') {
				request = buildListAccountsRequest();
			} else if (resource === 'account' && operation === 'getBalance') {
				request = buildGetBalanceRequest(this.getNodeParameter('accountId', i) as string);
			} else if (resource === 'account' && operation === 'getSnapshot') {
				request = buildGetSnapshotRequest(this.getNodeParameter('accountId', i) as string);
			} else if (resource === 'position' && operation === 'listOpen') {
				request = buildListPositionsRequest(this.getNodeParameter('accountId', i) as string);
			} else if (resource === 'marketData' && operation === 'getCandles') {
				const candleMode = this.getNodeParameter('candleMode', i) as string;
				request = buildGetCandlesRequest(this.getNodeParameter('accountId', i) as string, {
					symbol: this.getNodeParameter('symbol', i) as string,
					timeframe: this.getNodeParameter('timeframe', i) as string,
					count: candleMode === 'count' ? (this.getNodeParameter('count', i) as number) : undefined,
					from:
						candleMode === 'range'
							? optionalString(this.getNodeParameter('from', i))
							: undefined,
					to:
						candleMode === 'range' ? optionalString(this.getNodeParameter('to', i)) : undefined,
					limit:
						candleMode === 'range' ? (this.getNodeParameter('limit', i) as number) : undefined,
				});
			} else if (resource === 'marketData' && operation === 'getSymbols') {
				request = buildGetSymbolsRequest(
					this.getNodeParameter('accountId', i) as string,
					this.getNodeParameter('symbols', i) as string,
				);
			} else if (resource === 'history' && (operation === 'listTrades' || operation === 'listDeals')) {
				const query = {
					from: optionalString(this.getNodeParameter('from', i)),
					to: optionalString(this.getNodeParameter('to', i)),
					limit: this.getNodeParameter('limit', i) as number,
					cursor: optionalString(this.getNodeParameter('cursor', i)),
					requireSynced: this.getNodeParameter('requireSynced', i) as boolean,
				};
				request =
					operation === 'listTrades'
						? buildListTradesRequest(this.getNodeParameter('accountId', i) as string, query)
						: buildListDealsRequest(this.getNodeParameter('accountId', i) as string, query);
			} else if (resource === 'propStatus' && operation === 'get') {
				request = buildGetPropStatusRequest(this.getNodeParameter('accountId', i) as string);
			} else if (resource === 'order' && operation === 'place') {
				request = buildPlaceOrderRequest(
					this.getNodeParameter('accountId', i) as string,
					this.getNodeParameter('idempotencyKey', i) as string,
					buildOrderBody({
						clientOrderId: this.getNodeParameter('clientOrderId', i) as string,
						symbol: this.getNodeParameter('symbol', i) as string,
						side: this.getNodeParameter('side', i) as string,
						type: this.getNodeParameter('type', i) as string,
						volume: this.getNodeParameter('volume', i) as string,
						price: optionalString(this.getNodeParameter('price', i)),
						stopLimitPrice: optionalString(this.getNodeParameter('stopLimitPrice', i)),
						stopLoss: optionalString(this.getNodeParameter('stopLoss', i)),
						takeProfit: optionalString(this.getNodeParameter('takeProfit', i)),
						deviationPoints: this.getNodeParameter('deviationPoints', i) as number,
						magic: this.getNodeParameter('magic', i) as string,
						fillPolicy: this.getNodeParameter('fillPolicy', i) as string,
						timeInForce: this.getNodeParameter('timeInForce', i) as string,
						expiresAt: optionalString(this.getNodeParameter('expiresAt', i)),
					}),
				);
			} else if (resource === 'order' && operation === 'modify') {
				const expiresAt = optionalString(this.getNodeParameter('expiresAt', i));
				request = buildModifyOrderRequest(
					this.getNodeParameter('accountId', i) as string,
					this.getNodeParameter('orderId', i) as string,
					this.getNodeParameter('idempotencyKey', i) as string,
					buildModifyBody({
						price: optionalString(this.getNodeParameter('price', i)),
						stopLimitPrice: optionalString(this.getNodeParameter('stopLimitPrice', i)),
						stopLoss: optionalString(this.getNodeParameter('stopLoss', i)),
						takeProfit: optionalString(this.getNodeParameter('takeProfit', i)),
						timeInForce: expiresAt
							? (this.getNodeParameter('timeInForce', i) as string)
							: undefined,
						expiresAt,
					}),
				);
			} else if (resource === 'order' && operation === 'cancel') {
				request = buildCancelOrderRequest(
					this.getNodeParameter('accountId', i) as string,
					this.getNodeParameter('orderId', i) as string,
					this.getNodeParameter('idempotencyKey', i) as string,
				);
			} else if (resource === 'order' && operation === 'closePosition') {
				const fillPolicy = this.getNodeParameter('fillPolicy', i) as string;
				const closeBody: Record<string, unknown> = {
					clientOrderId: this.getNodeParameter('clientOrderId', i) as string,
					deviationPoints: this.getNodeParameter('deviationPoints', i) as number,
					fillPolicy: fillPolicy === 'boc' ? 'auto' : fillPolicy,
				};
				const closeVolume = optionalString(this.getNodeParameter('closeVolume', i));
				if (closeVolume) closeBody.volume = closeVolume;
				request = buildClosePositionRequest(
					this.getNodeParameter('accountId', i) as string,
					this.getNodeParameter('positionId', i) as string,
					this.getNodeParameter('idempotencyKey', i) as string,
					closeBody,
				);
			} else {
				throw new NodeOperationError(
					this.getNode(),
					`Unsupported resource/operation: ${resource}/${operation}`,
					{ itemIndex: i },
				);
			}

			const response = await fiveSocketApiRequest.call(this, request);
			const executionData = this.helpers.constructExecutionMetaData(
				this.helpers.returnJsonArray(response as IDataObject),
				{ itemData: { item: i } },
			);
			returnData.push(...executionData);
		}

		return [returnData];
	}
}
