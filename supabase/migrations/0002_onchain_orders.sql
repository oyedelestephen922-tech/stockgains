-- On-chain order references (Stock Gains order book on Robinhood Chain).
alter table public.gain_orders add column if not exists on_chain_order_id bigint;
alter table public.gain_orders add column if not exists on_chain_contract text;
alter table public.gain_orders add column if not exists tx_hash text;
