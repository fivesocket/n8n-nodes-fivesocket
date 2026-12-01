import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class FiveSocketApi implements ICredentialType {
	name = 'fiveSocketApi';

	displayName = 'FiveSocket API';

	icon: Icon = { light: 'file:../icons/fivesocket.svg', dark: 'file:../icons/fivesocket.dark.svg' };

	documentationUrl = 'https://docs.fivesocket.com';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'FiveSocket REST API key. Create one in the dashboard. Trading operations need the trading:execute scope.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.fivesocket.com',
			description: 'API origin without a trailing slash. Leave the default unless you use a private deployment.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/v1/accounts',
			method: 'GET',
		},
	};
}
