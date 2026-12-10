import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import type { BuiltRequest } from './requestBuilders';
import { normalizeBaseUrl } from './requestBuilders';

function extractApiError(error: unknown): { code?: string; message?: string; requestId?: string } {
	const asObject = error as {
		message?: string;
		description?: string;
		httpCode?: string | number;
		response?: { body?: IDataObject | string; statusCode?: number };
		cause?: { response?: { body?: IDataObject | string }; message?: string };
	};

	let body: IDataObject | undefined;
	const rawBody = asObject.response?.body ?? asObject.cause?.response?.body;
	if (typeof rawBody === 'string') {
		try {
			body = JSON.parse(rawBody) as IDataObject;
		} catch {
			body = undefined;
		}
	} else if (rawBody && typeof rawBody === 'object') {
		body = rawBody as IDataObject;
	}

	const errorEnvelope =
		body?.error && typeof body.error === 'object' ? (body.error as IDataObject) : body;
	const code = typeof errorEnvelope?.code === 'string' ? errorEnvelope.code : undefined;
	const message =
		typeof errorEnvelope?.message === 'string' ? errorEnvelope.message : asObject.message;
	const requestId =
		typeof errorEnvelope?.requestId === 'string' ? errorEnvelope.requestId : undefined;
	return { code, message, requestId };
}

export async function fiveSocketApiRequest(
	this: IExecuteFunctions,
	request: BuiltRequest,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('fiveSocketApi');
	const baseUrl = normalizeBaseUrl(String(credentials.baseUrl || 'https://api.fivesocket.com'));

	const options: IHttpRequestOptions = {
		method: request.method as IHttpRequestMethods,
		url: `${baseUrl}${request.path}`,
		qs: request.qs,
		body: request.body,
		headers: {
			Accept: 'application/json',
			'Content-Type': 'application/json',
			...(request.headers ?? {}),
		},
		json: true,
	};

	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			'fiveSocketApi',
			options,
		)) as IDataObject;
	} catch (error) {
		const apiError = extractApiError(error);
		const messageParts = [
			apiError.code ? `FiveSocket error ${apiError.code}` : 'FiveSocket request failed',
			apiError.message,
			apiError.requestId ? `requestId=${apiError.requestId}` : undefined,
		].filter(Boolean);

		throw new NodeApiError(this.getNode(), error as JsonObject, {
			message: messageParts.join(': '),
			description: apiError.code
				? `code=${apiError.code}${apiError.requestId ? ` requestId=${apiError.requestId}` : ''}`
				: apiError.requestId
					? `requestId=${apiError.requestId}`
					: undefined,
		});
	}
}
