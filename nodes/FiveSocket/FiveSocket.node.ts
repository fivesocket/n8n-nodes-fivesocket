import {
	NodeApiError,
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
	collectHistoryPages,
	type BuiltRequest,
	type HistoryPageResponse,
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
			try {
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
						count:
							candleMode === 'count' ? (this.getNodeParameter('count', i) as number) : undefined,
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
					const accountId = this.getNodeParameter('accountId', i) as string;
					const returnAll = this.getNodeParameter('returnAll', i) as boolean;
					const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);
					const options = this.getNodeParameter('options', i, {}) as IDataObject;
					const buildPageRequest =
						operation === 'listTrades'
							? (query: {
									from?: string;
									to?: string;
									limit?: number;
									cursor?: string;
									requireSynced?: boolean;
								}) => buildListTradesRequest(accountId, query)
							: (query: {
									from?: string;
									to?: string;
									limit?: number;
									cursor?: string;
									requireSynced?: boolean;
								}) => buildListDealsRequest(accountId, query);
					const rows = await collectHistoryPages(
						buildPageRequest,
						async (pageRequest) =>
							(await fiveSocketApiRequest.call(this, pageRequest)) as HistoryPageResponse,
						{
							from: optionalString(options.from),
							to: optionalString(this.getNodeParameter('to', i)),
							returnAll,
							limit,
							requireSynced: Boolean(options.requireSynced),
						},
					);
					const executionData = this.helpers.constructExecutionMetaData(
						this.helpers.returnJsonArray(rows as IDataObject[]),
						{ itemData: { item: i } },
					);
					returnData.push(...executionData);
					continue;
				} else if (resource === 'propStatus' && operation === 'get') {
					request = buildGetPropStatusRequest(this.getNodeParameter('accountId', i) as string);
				} else if (resource === 'order' && operation === 'place') {
					const orderType = this.getNodeParameter('type', i) as string;
					const timeInForce = this.getNodeParameter('timeInForce', i) as string;
					const additionalFields = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
					const needsPrice =
						orderType === 'limit' || orderType === 'stop' || orderType === 'stop_limit';
					const needsExpiresAt = timeInForce === 'specified' || timeInForce === 'specified_day';
					request = buildPlaceOrderRequest(
						this.getNodeParameter('accountId', i) as string,
						this.getNodeParameter('idempotencyKey', i) as string,
						buildOrderBody({
							clientOrderId: this.getNodeParameter('clientOrderId', i) as string,
							symbol: this.getNodeParameter('symbol', i) as string,
							side: this.getNodeParameter('side', i) as string,
							type: orderType,
							volume: this.getNodeParameter('volume', i) as string,
							price: needsPrice ? optionalString(this.getNodeParameter('price', i, '')) : undefined,
							stopLimitPrice:
								orderType === 'stop_limit'
									? optionalString(this.getNodeParameter('stopLimitPrice', i, ''))
									: undefined,
							stopLoss: optionalString(additionalFields.stopLoss),
							takeProfit: optionalString(additionalFields.takeProfit),
							deviationPoints:
								typeof additionalFields.deviationPoints === 'number'
									? additionalFields.deviationPoints
									: 20,
							magic: optionalString(additionalFields.magic) ?? '0',
							fillPolicy: optionalString(additionalFields.fillPolicy) ?? 'auto',
							timeInForce,
							expiresAt: needsExpiresAt
								? optionalString(this.getNodeParameter('expiresAt', i, ''))
								: undefined,
						}),
					);
				} else if (resource === 'order' && operation === 'modify') {
					const timeInForce = optionalString(this.getNodeParameter('timeInForce', i, ''));
					const needsExpiresAt = timeInForce === 'specified' || timeInForce === 'specified_day';
					const expiresAt = needsExpiresAt
						? optionalString(this.getNodeParameter('expiresAt', i, ''))
						: undefined;
					const additionalFields = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
					request = buildModifyOrderRequest(
						this.getNodeParameter('accountId', i) as string,
						this.getNodeParameter('orderId', i) as string,
						this.getNodeParameter('idempotencyKey', i) as string,
						buildModifyBody({
							price: optionalString(additionalFields.price),
							stopLimitPrice: optionalString(additionalFields.stopLimitPrice),
							stopLoss: optionalString(additionalFields.stopLoss),
							takeProfit: optionalString(additionalFields.takeProfit),
							timeInForce,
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
					const additionalFields = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
					const fillPolicy = optionalString(additionalFields.fillPolicy) ?? 'auto';
					const closeBody: Record<string, unknown> = {
						clientOrderId: this.getNodeParameter('clientOrderId', i) as string,
						deviationPoints:
							typeof additionalFields.deviationPoints === 'number'
								? additionalFields.deviationPoints
								: 20,
						fillPolicy: fillPolicy === 'boc' ? 'auto' : fillPolicy,
					};
					const closeVolume = optionalString(additionalFields.closeVolume);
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
			} catch (error) {
				if (this.continueOnFail()) {
					const message = error instanceof Error ? error.message : String(error);
					returnData.push({
						json: { error: message },
						pairedItem: { item: i },
					});
					continue;
				}
				const description =
					error instanceof NodeApiError || error instanceof NodeOperationError
						? (error.description ?? undefined)
						: undefined;
				throw new NodeOperationError(this.getNode(), error as Error, {
					itemIndex: i,
					description,
				});
			}
		}

		return [returnData];
	}
}
