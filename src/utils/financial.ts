export interface FinancialBreakdownInput {
  monthlyRent: number
  advanceMonths: number
  commissionPercentage?: number
}

export interface FinancialBreakdown {
  monthlyRent: number
  advanceMonths: number
  grossAdvanceRent: number
  commissionPercentage: number
  commissionAmount: number
  netOwnerAmount: number
  studentTotalPayment: number
}

export function calculateFinancialBreakdown(input: FinancialBreakdownInput): FinancialBreakdown {
  const monthlyRent = Number(input.monthlyRent)
  const advanceMonths = Number(input.advanceMonths)
  const commissionPercentage = Number(input.commissionPercentage ?? 10)

  if (!Number.isFinite(monthlyRent) || monthlyRent < 0) throw new Error('Monthly rent must be a valid non-negative amount.')
  if (!Number.isInteger(advanceMonths) || advanceMonths < 1) throw new Error('Advance period must be at least 1 month.')
  if (!Number.isFinite(commissionPercentage) || commissionPercentage < 0 || commissionPercentage > 100) {
    throw new Error('Commission percentage must be between 0 and 100.')
  }
  const grossAdvanceRent = monthlyRent * advanceMonths
  const commissionAmount = monthlyRent * (commissionPercentage / 100)
  const netOwnerAmount = grossAdvanceRent - commissionAmount

  return {
    monthlyRent,
    advanceMonths,
    grossAdvanceRent,
    commissionPercentage,
    commissionAmount,
    netOwnerAmount,
    studentTotalPayment: grossAdvanceRent,
  }
}
