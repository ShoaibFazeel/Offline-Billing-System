/** An amount with thousands separators and always with the paisa, such as 12,500.00 */
export const formatAmount = (amount) =>
  Number(amount || 0).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const formatMoney = (amount) => `PKR ${formatAmount(amount)}`
