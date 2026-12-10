# n8n-nodes-fivesocket

n8n community node for the [FiveSocket MetaTrader 5 REST API](https://fivesocket.com/mt5-rest-api) (`https://api.fivesocket.com`). See the [n8n to MT5 setup guide](https://fivesocket.com/n8n-to-mt5) for workflow examples and TradingView webhook routing.

FiveSocket runs the MT5 terminal on its side. You link a login once, then read live account data or place orders from n8n without a Windows PC, a VPS, or an open terminal.

## Installation

Self-hosted n8n only (community nodes are not available on n8n Cloud until verified).

1. Open **Settings > Community Nodes**
2. Select **Install**
3. Enter `n8n-nodes-fivesocket`
4. Agree to the risks and install
5. Restart n8n if prompted

You can also install from the npm package name on the command line for instances that do not use the GUI installer. See the [n8n community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

Create a **FiveSocket API** credential:

| Field | Value |
| --- | --- |
| API Key | REST key from [app.fivesocket.com](https://app.fivesocket.com). Password field. |
| Base URL | Defaults to `https://api.fivesocket.com`. Change only for a private deployment. |

The credential test calls `GET /v1/accounts` (cheap control-plane read).

Scopes:

- Reads use `accounts:read` and/or `data:read`
- Order place, modify, cancel, and close need `trading:execute`
- Execution must also be enabled once per account with a symbol allowlist and per-symbol `maxVolume` caps (`PUT /v1/accounts/{accountId}/execution`)

Accounts linked with an investor (read-only) password reject every trading mutation with `read_only_credentials`.

## Operations

### Account

- **List** - `GET /v1/accounts`
- **Get Balance** - `GET /v1/accounts/{accountId}/balance`
- **Get Snapshot** - `GET /v1/accounts/{accountId}/snapshot`

### Position

- **List Open** - `GET /v1/accounts/{accountId}/positions`

### Market Data

- **Get Candles** - `GET /v1/accounts/{accountId}/candles` (count mode or from/to range)
- **Get Symbol Specifications** - `GET /v1/accounts/{accountId}/symbols`

### History

- **List Closed Trades** - `GET /v1/accounts/{accountId}/trades` (initial page needs `to`)
- **List Deals** - `GET /v1/accounts/{accountId}/deals` (initial page needs `to`)

### Prop Status

- **Get** - `GET /v1/accounts/{accountId}/prop-status`

### Order

All write operations require an **Idempotency Key**. Reusing a key with the same body replays the stored result. Reusing it with different input returns `conflict`.

- **Place** - `POST /v1/accounts/{accountId}/execution/orders`
- **Modify** - `PATCH /v1/accounts/{accountId}/execution/orders/{orderId}`
- **Cancel** - `DELETE /v1/accounts/{accountId}/execution/orders/{orderId}`
- **Close Position** - `POST /v1/accounts/{accountId}/execution/positions/{positionId}/close`

Order place and modify are limited by:

1. The `trading:execute` scope on the API key
2. Per-symbol `maxVolume` caps on the account execution policy (exposure-increasing submits only)
3. The prop-firm order guard when a program is set on the account (stop loss required; refuses orders that would breach daily or max loss room)

If the API returns HTTP 202 with `outcome: "commit_unknown"`, poll `GET /v1/accounts/{accountId}/execution/commands/{commandId}` until the broker confirms. Do not submit a second order.

On failure the node surfaces the API `message` and `code` (and `requestId` when present).

## Example: TradingView webhook to place order

Import [`examples/tradingview-webhook-place-order.json`](examples/tradingview-webhook-place-order.json).

Flow:

1. TradingView posts alert JSON to an n8n Webhook
2. The workflow checks a shared secret token
3. The FiveSocket node places a market order with `Idempotency-Key` and `clientOrderId` derived from the alert id

Before activating:

1. Link an MT5 account and copy its account ID
2. Create an API key with `trading:execute`
3. Enable execution with a narrow symbol allowlist and max volumes
4. Set the alert token and account ID in the workflow
5. Test on a demo account first. An order on a live account is a real trade.

## Compatibility

Built with the official `@n8n/node-cli` community node tooling (`n8nNodesApiVersion: 1`). Test against a current self-hosted n8n release before production use.

## Resources

- [FiveSocket docs](https://docs.fivesocket.com)
- [n8n recipe](https://docs.fivesocket.com/n8n)
- [TradingView + n8n guide](https://fivesocket.com/n8n-to-mt5)
- [API reference](https://docs.fivesocket.com)
- [n8n community nodes](https://docs.n8n.io/integrations/#community-nodes)
- Related: [tradingview-mt5-webhook](https://github.com/fivesocket/tradingview-mt5-webhook), [fivesocket-python](https://github.com/fivesocket/fivesocket-python)

## License

MIT. Copyright (c) 2026 FiveSocket / Lalian Limited.
