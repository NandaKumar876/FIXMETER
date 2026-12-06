export function comparison(attempts: number, accepted: number, unitPrice: number) {
  return { attemptCost: attempts * unitPrice, outcomeCost: accepted * unitPrice, savings: (attempts - accepted) * unitPrice };
}
export function money(amount: number, currency = 'inr') {
  const format = new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: new Intl.NumberFormat('en-IN', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits });
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
}
