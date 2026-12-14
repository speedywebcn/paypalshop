/** Round money to 2 decimal places. */
export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calcSampleTotalUsd(qty: number, unitPriceUsd: number): number {
  return roundMoney(qty * unitPriceUsd);
}

/** Convert USD amount to pay currency using locked FX rate (USD → currency). */
export function usdToPayCurrency(amountUsd: number, fxRate: number): number {
  return roundMoney(amountUsd * fxRate);
}
