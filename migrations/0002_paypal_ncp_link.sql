-- Public PayPal NCP link (customer can enter any amount on PayPal)
INSERT INTO settings (key, value, updated_at)
VALUES (
  'paypal_ncp_link',
  'https://www.paypal.com/ncp/payment/3A9X9NNSMGH6A',
  datetime('now')
)
ON CONFLICT(key) DO UPDATE SET
  value = excluded.value,
  updated_at = excluded.updated_at;
