/**
 * Shared finance and calculator engine.
 *
 * Every function here is pure, synchronous and currency-agnostic: results are
 * plain numbers, so the same function backs a rupee EMI page, a dollar mortgage
 * page and a euro invoice. Money is rounded to cents at the boundary; the
 * intermediate maths stays at full double precision. Inputs are validated up
 * front so a tool never renders `NaN` into an invoice.
 */

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

function requireFinite(value: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a number.`);
  }
  return value;
}

function requireNonNegative(value: number, label: string): number {
  requireFinite(value, label);
  if (value < 0) throw new Error(`${label} cannot be negative.`);
  return value;
}

function requirePositive(value: number, label: string): number {
  requireFinite(value, label);
  if (value <= 0) throw new Error(`${label} must be greater than zero.`);
  return value;
}

/** Rates may be negative (deflation, fee-only loans) but never at or below -100%. */
function requireRate(value: number, label: string): number {
  requireFinite(value, label);
  if (value <= -100) throw new Error(`${label} must be greater than -100%.`);
  return value;
}

function requireWhole(value: number, label: string, minimum: number): number {
  requireFinite(value, label);
  if (!Number.isInteger(value)) throw new Error(`${label} must be a whole number.`);
  if (value < minimum) throw new Error(`${label} must be at least ${minimum}.`);
  return value;
}

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/* ------------------------------------------------------------------ */
/* Interest                                                            */
/* ------------------------------------------------------------------ */

export interface CompoundInterestInputs {
  principal: number;
  annualRatePct: number;
  years: number;
  /** Nominal compoundings per year (1 = annually, 12 = monthly, 365 = daily). */
  compoundsPerYear: number;
  /** Deposited at the end of every month, after that month's interest. */
  monthlyContribution: number;
}

export interface CompoundScheduleRow {
  year: number;
  balance: number;
  contributed: number;
  interest: number;
}

export interface CompoundInterestResult {
  finalAmount: number;
  totalContributions: number;
  totalInterest: number;
  schedule: CompoundScheduleRow[];
}

/**
 * Compound growth with optional deposits, simulated monthly.
 *
 * The nominal rate is converted to its effective annual rate at
 * `compoundsPerYear`, then back down to a monthly rate so deposits land on a
 * monthly grid whatever the compounding frequency.
 */
export function compoundInterest(inputs: CompoundInterestInputs): CompoundInterestResult {
  const { principal, annualRatePct, years, compoundsPerYear, monthlyContribution } = inputs;
  requireNonNegative(principal, 'Starting principal');
  requireRate(annualRatePct, 'Annual interest rate');
  requirePositive(years, 'Number of years');
  requireWhole(compoundsPerYear, 'Compounding frequency', 1);
  if (compoundsPerYear > 365) {
    throw new Error('Compounding frequency must be 365 periods per year or fewer.');
  }
  requireNonNegative(monthlyContribution, 'Monthly contribution');

  const months = Math.round(years * 12);
  if (months < 1) throw new Error('Years must cover at least one month of growth.');

  const effectiveAnnual = (1 + annualRatePct / 100 / compoundsPerYear) ** compoundsPerYear - 1;
  const monthlyRate = (1 + effectiveAnnual) ** (1 / 12) - 1;

  let balance = principal;
  let contributed = principal;
  const schedule: CompoundScheduleRow[] = [];

  for (let month = 1; month <= months; month++) {
    balance += balance * monthlyRate;
    balance += monthlyContribution;
    contributed += monthlyContribution;
    if (month % 12 === 0 || month === months) {
      schedule.push({
        year: round(month / 12, 2),
        balance: round(balance),
        contributed: round(contributed),
        interest: round(balance - contributed),
      });
    }
  }

  const finalAmount = round(balance);
  const totalContributions = round(contributed);
  return {
    finalAmount,
    totalContributions,
    totalInterest: round(finalAmount - totalContributions),
    schedule,
  };
}

export interface SimpleInterestResult {
  interest: number;
  total: number;
}

export function simpleInterest(principal: number, annualRatePct: number, years: number): SimpleInterestResult {
  requireNonNegative(principal, 'Principal');
  requireRate(annualRatePct, 'Annual interest rate');
  requirePositive(years, 'Number of years');
  const interest = principal * (annualRatePct / 100) * years;
  return { interest: round(interest), total: round(principal + interest) };
}

export interface LoanPaymentInputs {
  principal: number;
  annualRatePct: number;
  years: number;
}

export interface AmortisationRow {
  month: number;
  payment: number;
  principal: number;
  interest: number;
  balance: number;
}

export interface LoanPaymentResult {
  monthlyPayment: number;
  totalPayment: number;
  totalInterest: number;
  schedule: AmortisationRow[];
}

/** Monthly payment for a fixed-rate loan: P·i / (1 − (1+i)^−n). */
export function loanPayment(inputs: LoanPaymentInputs): LoanPaymentResult {
  const { principal, annualRatePct, years } = inputs;
  requirePositive(principal, 'Loan amount');
  requireRate(annualRatePct, 'Annual interest rate');
  requirePositive(years, 'Loan term');

  const months = Math.round(years * 12);
  if (months < 1) throw new Error('Loan term must cover at least one month.');
  if (months > 600) throw new Error('Loan term must be 50 years or fewer.');

  const periodRate = annualRatePct / 100 / 12;
  const monthlyPayment =
    periodRate === 0
      ? principal / months
      : (principal * periodRate) / (1 - (1 + periodRate) ** -months);

  const schedule: AmortisationRow[] = [];
  let balance = principal;
  for (let month = 1; month <= months; month++) {
    const interest = balance * periodRate;
    const isLast = month === months;
    const principalPart = isLast ? balance : monthlyPayment - interest;
    const payment = isLast ? balance + interest : monthlyPayment;
    balance = Math.abs(balance - principalPart) < 0.005 ? 0 : balance - principalPart;
    schedule.push({
      month,
      payment: round(payment),
      principal: round(principalPart),
      interest: round(interest),
      balance: round(balance),
    });
    // A 40-year loan is the longest term any tool exposes; longer schedules stop at 480 rows.
    if (schedule.length >= 480) break;
  }

  const roundedPayment = round(monthlyPayment);
  const totalPayment = round(roundedPayment * months);
  return {
    monthlyPayment: roundedPayment,
    totalPayment,
    totalInterest: round(totalPayment - principal),
    schedule,
  };
}

/** The EMI tool's name for {@link loanPayment}; identical maths and shape. */
export function emi(inputs: LoanPaymentInputs): LoanPaymentResult {
  return loanPayment(inputs);
}

/* ------------------------------------------------------------------ */
/* Mortgages                                                           */
/* ------------------------------------------------------------------ */

export interface MortgageInputs {
  price: number;
  downPayment: number;
  annualRatePct: number;
  years: number;
  propertyTaxYearly: number;
  insuranceYearly: number;
  hoaMonthly: number;
}

export interface MortgageBreakdownItem {
  label: string;
  monthly: number;
  yearly: number;
}

export interface MortgageResult {
  loanAmount: number;
  monthlyPrincipalInterest: number;
  monthlyTotal: number;
  totalInterest: number;
  breakdown: MortgageBreakdownItem[];
}

export function mortgage(inputs: MortgageInputs): MortgageResult {
  const { price, downPayment, annualRatePct, years, propertyTaxYearly, insuranceYearly, hoaMonthly } = inputs;
  requirePositive(price, 'Purchase price');
  requireNonNegative(downPayment, 'Down payment');
  requireRate(annualRatePct, 'Annual interest rate');
  requirePositive(years, 'Loan term');
  requireNonNegative(propertyTaxYearly, 'Yearly property tax');
  requireNonNegative(insuranceYearly, 'Yearly insurance');
  requireNonNegative(hoaMonthly, 'Monthly HOA fee');
  if (downPayment >= price) {
    throw new Error('Down payment must be smaller than the purchase price — a mortgage needs a loan.');
  }

  const loanAmount = round(price - downPayment);
  const loan = loanPayment({ principal: loanAmount, annualRatePct, years });
  const monthlyPrincipalInterest = loan.monthlyPayment;
  const monthlyTotal = round(
    monthlyPrincipalInterest + propertyTaxYearly / 12 + insuranceYearly / 12 + hoaMonthly
  );

  return {
    loanAmount,
    monthlyPrincipalInterest,
    monthlyTotal,
    totalInterest: loan.totalInterest,
    breakdown: [
      {
        label: 'Principal & interest',
        monthly: monthlyPrincipalInterest,
        yearly: round(monthlyPrincipalInterest * 12),
      },
      { label: 'Property tax', monthly: round(propertyTaxYearly / 12), yearly: round(propertyTaxYearly) },
      { label: 'Home insurance', monthly: round(insuranceYearly / 12), yearly: round(insuranceYearly) },
      { label: 'HOA fees', monthly: round(hoaMonthly), yearly: round(hoaMonthly * 12) },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Returns and growth                                                  */
/* ------------------------------------------------------------------ */

export interface RoiInputs {
  gain: number;
  cost: number;
}

export interface RoiResult {
  roiPct: number;
  profit: number;
}

export function roi(inputs: RoiInputs): RoiResult {
  const { gain, cost } = inputs;
  requireNonNegative(gain, 'Return');
  requirePositive(cost, 'Cost');
  const profit = gain - cost;
  return { roiPct: round((profit / cost) * 100), profit: round(profit) };
}

export interface CagrInputs {
  startValue: number;
  endValue: number;
  years: number;
}

export interface CagrResult {
  cagrPct: number;
  multiple: number;
}

export function cagr(inputs: CagrInputs): CagrResult {
  const { startValue, endValue, years } = inputs;
  requirePositive(startValue, 'Starting value');
  requireNonNegative(endValue, 'Ending value');
  requirePositive(years, 'Number of years');
  const multiple = endValue / startValue;
  return { cagrPct: round((multiple ** (1 / years) - 1) * 100), multiple: round(multiple, 4) };
}

export interface RuleOf72Result {
  years: number;
  doublingsFor: (years: number) => number;
}

export function ruleOf72(annualRatePct: number): RuleOf72Result {
  requireRate(annualRatePct, 'Annual return');
  if (annualRatePct <= 0) throw new Error('Annual return must be greater than 0% for the rule of 72.');
  return {
    years: round(72 / annualRatePct),
    doublingsFor: (years: number): number => {
      requireNonNegative(years, 'Years');
      return round((years * annualRatePct) / 72);
    },
  };
}

export interface InflationInputs {
  amount: number;
  annualRatePct: number;
  years: number;
}

export interface InflationResult {
  futureCost: number;
  futureValueOfMoney: number;
  purchasingPowerLossPct: number;
}

export function inflation(inputs: InflationInputs): InflationResult {
  const { amount, annualRatePct, years } = inputs;
  requireNonNegative(amount, 'Amount');
  requireRate(annualRatePct, 'Annual inflation rate');
  requirePositive(years, 'Number of years');
  const factor = (1 + annualRatePct / 100) ** years;
  return {
    futureCost: round(amount * factor),
    futureValueOfMoney: round(amount / factor),
    purchasingPowerLossPct: round((1 - 1 / factor) * 100),
  };
}

export interface SavingsGoalInputs {
  goal: number;
  currentSavings: number;
  annualRatePct: number;
  years: number;
}

export interface SavingsGoalResult {
  monthlyNeeded: number;
  totalContributions: number;
  interestEarned: number;
}

export function savingsGoal(inputs: SavingsGoalInputs): SavingsGoalResult {
  const { goal, currentSavings, annualRatePct, years } = inputs;
  requirePositive(goal, 'Savings goal');
  requireNonNegative(currentSavings, 'Current savings');
  requireRate(annualRatePct, 'Annual return');
  requirePositive(years, 'Number of years');

  const months = Math.round(years * 12);
  if (months < 1) throw new Error('Years must cover at least one monthly deposit.');

  const monthlyRate = annualRatePct / 100 / 12;
  const growth = (1 + monthlyRate) ** months;
  const shortfall = goal - currentSavings * growth;
  const monthlyNeeded =
    shortfall <= 0
      ? 0
      : monthlyRate === 0
        ? shortfall / months
        : (shortfall * monthlyRate) / (growth - 1);

  const totalContributions = round(monthlyNeeded * months);
  return {
    monthlyNeeded: round(monthlyNeeded),
    totalContributions,
    interestEarned: round(goal - currentSavings - totalContributions),
  };
}

export interface SipInputs {
  monthlyInvestment: number;
  annualReturnPct: number;
  years: number;
  /** The deposit is raised by this percentage at the start of every 12 months. */
  annualStepUpPct: number;
}

export interface SipScheduleRow {
  year: number;
  invested: number;
  value: number;
}

export interface SipResult {
  invested: number;
  futureValue: number;
  gain: number;
  schedule: SipScheduleRow[];
}

export function sip(inputs: SipInputs): SipResult {
  const { monthlyInvestment, annualReturnPct, years, annualStepUpPct } = inputs;
  requirePositive(monthlyInvestment, 'Monthly investment');
  requireRate(annualReturnPct, 'Expected annual return');
  requirePositive(years, 'Number of years');
  requireRate(annualStepUpPct, 'Annual step-up');

  const months = Math.round(years * 12);
  if (months < 1) throw new Error('Years must cover at least one monthly investment.');

  const monthlyRate = (1 + annualReturnPct / 100) ** (1 / 12) - 1;
  const stepFactor = 1 + annualStepUpPct / 100;
  const schedule: SipScheduleRow[] = [];
  let value = 0;
  let invested = 0;
  let deposit = monthlyInvestment;

  for (let month = 1; month <= months; month++) {
    value = value * (1 + monthlyRate) + deposit;
    invested += deposit;
    if (month % 12 === 0 || month === months) {
      schedule.push({ year: round(month / 12, 2), invested: round(invested), value: round(value) });
      deposit *= stepFactor;
    }
  }

  const futureValue = round(value);
  const roundedInvested = round(invested);
  return { invested: roundedInvested, futureValue, gain: round(futureValue - roundedInvested), schedule };
}

/* ------------------------------------------------------------------ */
/* Pricing and margin                                                  */
/* ------------------------------------------------------------------ */

export interface MarkupInputs {
  cost: number;
  markupPct: number;
}

export interface MarkupResult {
  price: number;
  profit: number;
  marginPct: number;
}

export function markup(inputs: MarkupInputs): MarkupResult {
  const { cost, markupPct } = inputs;
  requirePositive(cost, 'Cost');
  requireRate(markupPct, 'Markup');
  const price = cost * (1 + markupPct / 100);
  if (price <= 0) throw new Error('That markup drives the price to zero or below — use a markup above -100%.');
  const profit = price - cost;
  return { price: round(price), profit: round(profit), marginPct: round((profit / price) * 100) };
}

export interface MarginInputs {
  cost: number;
  price: number;
}

export interface MarginResult {
  profit: number;
  marginPct: number;
  markupPct: number;
}

export function margin(inputs: MarginInputs): MarginResult {
  const { cost, price } = inputs;
  requirePositive(cost, 'Cost');
  requirePositive(price, 'Selling price');
  const profit = price - cost;
  return {
    profit: round(profit),
    marginPct: round((profit / price) * 100),
    markupPct: round((profit / cost) * 100),
  };
}

export interface ProfitMarginInputs {
  revenue: number;
  cost: number;
}

export interface ProfitMarginResult {
  profit: number;
  marginPct: number;
}

export function profitMargin(inputs: ProfitMarginInputs): ProfitMarginResult {
  const { revenue, cost } = inputs;
  requirePositive(revenue, 'Revenue');
  requireNonNegative(cost, 'Cost');
  const profit = revenue - cost;
  return { profit: round(profit), marginPct: round((profit / revenue) * 100) };
}

/** Price that yields `marginPct` of margin on a given cost: cost / (1 − m). */
export function priceFromMargin(cost: number, marginPct: number): number {
  requirePositive(cost, 'Cost');
  requireRate(marginPct, 'Margin');
  if (marginPct >= 100) throw new Error('Margin must be below 100% — at 100% no price can cover the cost.');
  return round(cost / (1 - marginPct / 100));
}

/** Cost that leaves `marginPct` of margin at a given price: price × (1 − m). */
export function costFromPrice(price: number, marginPct: number): number {
  requireNonNegative(price, 'Price');
  requireRate(marginPct, 'Margin');
  if (marginPct > 100) throw new Error('Margin cannot be above 100%.');
  return round(price * (1 - marginPct / 100));
}

export interface BreakEvenInputs {
  fixedCosts: number;
  pricePerUnit: number;
  variableCostPerUnit: number;
}

export interface BreakEvenResult {
  units: number;
  revenue: number;
  contributionMargin: number;
}

export function breakEven(inputs: BreakEvenInputs): BreakEvenResult {
  const { fixedCosts, pricePerUnit, variableCostPerUnit } = inputs;
  requireNonNegative(fixedCosts, 'Fixed costs');
  requirePositive(pricePerUnit, 'Price per unit');
  requireNonNegative(variableCostPerUnit, 'Variable cost per unit');
  const contributionMargin = pricePerUnit - variableCostPerUnit;
  if (contributionMargin <= 0) {
    throw new Error('Price per unit must be higher than the variable cost per unit, otherwise no sale reduces the loss.');
  }
  const units = fixedCosts / contributionMargin;
  return { units: round(units), revenue: round(units * pricePerUnit), contributionMargin: round(contributionMargin) };
}

/* ------------------------------------------------------------------ */
/* Commission and marketing rates                                      */
/* ------------------------------------------------------------------ */

export interface CommissionTier {
  /** Upper bound of this bracket, in sales currency. */
  upTo: number;
  ratePct: number;
}

export interface CommissionInputs {
  saleAmount: number;
  /** Flat rate used when no tiers are supplied. */
  ratePct: number;
  /** Marginal brackets; the last bracket's rate also covers sales above its `upTo`. */
  tiers?: CommissionTier[];
}

export interface CommissionResult {
  commission: number;
  effectiveRatePct: number;
}

export function commission(inputs: CommissionInputs): CommissionResult {
  const { saleAmount, ratePct, tiers } = inputs;
  requireNonNegative(saleAmount, 'Sale amount');
  requireNonNegative(ratePct, 'Commission rate');

  let total: number;
  if (tiers && tiers.length > 0) {
    for (const tier of tiers) {
      requireFinite(tier.upTo, 'Tier threshold');
      if (tier.upTo <= 0) throw new Error('Every commission tier needs a positive sales threshold.');
      requireNonNegative(tier.ratePct, 'Tier commission rate');
    }
    const ordered = [...tiers].sort((a, b) => a.upTo - b.upTo);
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i].upTo === ordered[i - 1].upTo) {
        throw new Error('Two commission tiers share the same threshold — every threshold must be unique.');
      }
    }
    total = 0;
    let floor = 0;
    let remaining = saleAmount;
    for (const tier of ordered) {
      if (remaining <= 0) break;
      const slice = Math.min(remaining, tier.upTo - floor);
      if (slice > 0) {
        total += (slice * tier.ratePct) / 100;
        remaining -= slice;
      }
      floor = tier.upTo;
    }
    if (remaining > 0) total += (remaining * ordered[ordered.length - 1].ratePct) / 100;
  } else {
    total = (saleAmount * ratePct) / 100;
  }

  return {
    commission: round(total),
    effectiveRatePct: saleAmount === 0 ? 0 : round((total / saleAmount) * 100),
  };
}

export interface ConversionRateInputs {
  conversions: number;
  visitors: number;
}

export interface ConversionRateResult {
  ratePct: number;
  perThousand: number;
}

export function conversionRate(inputs: ConversionRateInputs): ConversionRateResult {
  const { conversions, visitors } = inputs;
  requireNonNegative(conversions, 'Conversions');
  requirePositive(visitors, 'Visitors');
  if (conversions > visitors) throw new Error('Conversions cannot exceed visitors.');
  return {
    ratePct: round((conversions / visitors) * 100),
    perThousand: round((conversions / visitors) * 1000),
  };
}

export interface CtrInputs {
  clicks: number;
  impressions: number;
}

export interface CtrResult {
  /** Click-through rate as a percentage. */
  value: number;
  /** The same figure as a 0..1 ratio. */
  ratio: number;
}

export function ctr(inputs: CtrInputs): CtrResult {
  const { clicks, impressions } = inputs;
  requireNonNegative(clicks, 'Clicks');
  requirePositive(impressions, 'Impressions');
  if (clicks > impressions) throw new Error('Clicks cannot exceed impressions.');
  return { value: round((clicks / impressions) * 100), ratio: round(clicks / impressions, 4) };
}

export interface CpcInputs {
  spend: number;
  clicks: number;
}

export interface CpcResult {
  /** Cost per click, in the spend currency. */
  value: number;
  costPerMille: number;
}

export function cpc(inputs: CpcInputs): CpcResult {
  const { spend, clicks } = inputs;
  requireNonNegative(spend, 'Ad spend');
  requirePositive(clicks, 'Clicks');
  return { value: round(spend / clicks), costPerMille: round((spend / clicks) * 1000) };
}

export interface CpmInputs {
  spend: number;
  impressions: number;
}

export interface CpmResult {
  /** Cost per thousand impressions, in the spend currency. */
  value: number;
  costPerClick: number;
}

export function cpm(inputs: CpmInputs): CpmResult {
  const { spend, impressions } = inputs;
  requireNonNegative(spend, 'Ad spend');
  requirePositive(impressions, 'Impressions');
  return {
    value: round((spend / impressions) * 1000),
    costPerClick: round((spend / impressions) * 1000) / 1000,
  };
}

export interface RoasInputs {
  revenue: number;
  spend: number;
}

export interface RoasResult {
  /** Revenue per unit of spend, as a multiple. */
  value: number;
  pct: number;
}

export function roas(inputs: RoasInputs): RoasResult {
  const { revenue, spend } = inputs;
  requireNonNegative(revenue, 'Revenue');
  requirePositive(spend, 'Ad spend');
  return { value: round(revenue / spend, 4), pct: round((revenue / spend) * 100) };
}

/* ------------------------------------------------------------------ */
/* Revenue, tax and billing                                            */
/* ------------------------------------------------------------------ */

export interface RevenueInputs {
  units: number;
  price: number;
  refunds: number;
}

export interface RevenueResult {
  gross: number;
  refunds: number;
  net: number;
}

export function revenue(inputs: RevenueInputs): RevenueResult {
  const { units, price, refunds: refunded } = inputs;
  requireNonNegative(units, 'Units sold');
  requireNonNegative(price, 'Price per unit');
  requireNonNegative(refunded, 'Refunds');
  const gross = units * price;
  if (refunded > gross) throw new Error('Refunds cannot exceed the gross revenue.');
  return { gross: round(gross), refunds: round(refunded), net: round(gross - refunded) };
}

export interface VatInputs {
  amount: number;
  ratePct: number;
  /** true when `amount` already includes VAT. */
  inclusive: boolean;
}

export interface VatResult {
  net: number;
  vat: number;
  gross: number;
}

export function vat(inputs: VatInputs): VatResult {
  const { amount, ratePct, inclusive } = inputs;
  requireNonNegative(amount, 'Amount');
  requireNonNegative(ratePct, 'VAT rate');
  const rate = ratePct / 100;
  if (inclusive) {
    const net = amount / (1 + rate);
    return { net: round(net), vat: round(amount - net), gross: round(amount) };
  }
  return { net: round(amount), vat: round(amount * rate), gross: round(amount * (1 + rate)) };
}

export interface DiscountInputs {
  price: number;
  discountPct: number;
}

export interface DiscountResult {
  finalPrice: number;
  saved: number;
}

export function discount(inputs: DiscountInputs): DiscountResult {
  const { price, discountPct } = inputs;
  requireNonNegative(price, 'Price');
  requireFinite(discountPct, 'Discount');
  if (discountPct < 0 || discountPct > 100) throw new Error('Discount must be between 0% and 100%.');
  const saved = (price * discountPct) / 100;
  return { finalPrice: round(price - saved), saved: round(saved) };
}

/* ------------------------------------------------------------------ */
/* Bills and day-to-day costs                                          */
/* ------------------------------------------------------------------ */

export interface TipInputs {
  bill: number;
  tipPct: number;
  people: number;
  /** Round the grand total up to the next whole currency unit. */
  roundUp: boolean;
}

export interface TipResult {
  tip: number;
  total: number;
  perPerson: number;
}

export function tip(inputs: TipInputs): TipResult {
  const { bill, tipPct, people, roundUp } = inputs;
  requireNonNegative(bill, 'Bill');
  requireNonNegative(tipPct, 'Tip percentage');
  requireWhole(people, 'Number of people', 1);

  const rawTotal = bill * (1 + tipPct / 100);
  const total = roundUp ? Math.ceil(rawTotal) : round(rawTotal);
  return { tip: round(total - bill), total: round(total), perPerson: round(total / people) };
}

export interface SplitBillInputs {
  total: number;
  people: number;
  tipPct: number;
}

export interface SplitBillResult {
  perPerson: number;
  tip: number;
  /** The bill plus tip. */
  total: number;
}

export function splitBill(inputs: SplitBillInputs): SplitBillResult {
  const { total, people, tipPct } = inputs;
  requireNonNegative(total, 'Bill total');
  requireWhole(people, 'Number of people', 1);
  requireNonNegative(tipPct, 'Tip percentage');
  const tipAmount = (total * tipPct) / 100;
  const grandTotal = round(total + tipAmount);
  return { perPerson: round(grandTotal / people), tip: round(tipAmount), total: grandTotal };
}

export interface UnitPriceInputs {
  price: number;
  quantity: number;
  /** Unit label the price is normalised to, such as "kg" or "litre". */
  unit: string;
}

export interface UnitPriceResult {
  pricePerUnit: number;
  /** Display-ready price label, e.g. "0.25 per kg". */
  comparison: string;
}

export function unitPrice(inputs: UnitPriceInputs): UnitPriceResult {
  const { price, quantity, unit } = inputs;
  requireNonNegative(price, 'Price');
  requirePositive(quantity, 'Quantity');
  if (typeof unit !== 'string' || unit.trim() === '') {
    throw new Error('Unit label is required — for example "kg", "litre" or "100 g".');
  }
  const perUnit = price / quantity;
  const digits = Math.abs(perUnit) > 0 && Math.abs(perUnit) < 1 ? 4 : 2;
  return { pricePerUnit: round(perUnit, digits), comparison: `${perUnit.toFixed(digits)} per ${unit.trim()}` };
}

export interface FuelCostInputs {
  distanceKm: number;
  consumptionLPer100Km: number;
  pricePerLitre: number;
}

export interface FuelCostResult {
  litres: number;
  cost: number;
  costPerKm: number;
}

export function fuelCost(inputs: FuelCostInputs): FuelCostResult {
  const { distanceKm, consumptionLPer100Km, pricePerLitre } = inputs;
  requirePositive(distanceKm, 'Distance');
  requireNonNegative(consumptionLPer100Km, 'Fuel consumption');
  requireNonNegative(pricePerLitre, 'Fuel price');
  const litres = (distanceKm * consumptionLPer100Km) / 100;
  const cost = litres * pricePerLitre;
  return { litres: round(litres, 3), cost: round(cost), costPerKm: round(cost / distanceKm, 3) };
}

export interface ElectricityCostInputs {
  watts: number;
  hoursPerDay: number;
  days: number;
  pricePerKwh: number;
}

export interface ElectricityCostResult {
  kwh: number;
  cost: number;
  /** Cost for a 30-day month at the same daily usage. */
  monthlyCost: number;
}

export function electricityCost(inputs: ElectricityCostInputs): ElectricityCostResult {
  const { watts, hoursPerDay, days, pricePerKwh } = inputs;
  requireNonNegative(watts, 'Power rating');
  requireNonNegative(hoursPerDay, 'Hours per day');
  if (hoursPerDay > 24) throw new Error('Hours per day cannot exceed 24.');
  requirePositive(days, 'Number of days');
  requireNonNegative(pricePerKwh, 'Price per kWh');
  const kwh = (watts / 1000) * hoursPerDay * days;
  return {
    kwh: round(kwh, 3),
    cost: round(kwh * pricePerKwh),
    monthlyCost: round((watts / 1000) * hoursPerDay * 30 * pricePerKwh),
  };
}

/* ------------------------------------------------------------------ */
/* Income                                                              */
/* ------------------------------------------------------------------ */

export type SalaryInput = { annual: number } | { hourly: number; hoursPerWeek: number } | { monthly: number };

export interface SalaryBreakdown {
  annual: number;
  monthly: number;
  biweekly: number;
  weekly: number;
  daily: number;
  hourly: number;
}

/** 2080 working hours and 52 weeks per year, the standard full-time basis. */
export function salary(input: SalaryInput): SalaryBreakdown {
  let annual: number;
  let hourly: number;

  if ('annual' in input) {
    requirePositive(input.annual, 'Annual salary');
    annual = input.annual;
    hourly = annual / 2080;
  } else if ('monthly' in input) {
    requirePositive(input.monthly, 'Monthly salary');
    annual = input.monthly * 12;
    hourly = annual / 2080;
  } else {
    requirePositive(input.hourly, 'Hourly rate');
    requirePositive(input.hoursPerWeek, 'Hours per week');
    if (input.hoursPerWeek > 168) throw new Error('Hours per week cannot exceed 168.');
    annual = input.hourly * input.hoursPerWeek * 52;
    hourly = input.hourly;
  }

  const weekly = annual / 52;
  return {
    annual: round(annual),
    monthly: round(annual / 12),
    biweekly: round(annual / 26),
    weekly: round(weekly),
    daily: round(weekly / 5),
    hourly: round(hourly),
  };
}

export interface FreelanceRateInputs {
  targetAnnual: number;
  billableHoursPerWeek: number;
  weeksPerYear: number;
  overheadPct: number;
  taxPct: number;
}

export interface FreelanceRateResult {
  hourlyRate: number;
  dayRate: number;
  weeklyRate: number;
  effectiveBillableHours: number;
}

export function freelanceRate(inputs: FreelanceRateInputs): FreelanceRateResult {
  const { targetAnnual, billableHoursPerWeek, weeksPerYear, overheadPct, taxPct } = inputs;
  requirePositive(targetAnnual, 'Target annual income');
  requirePositive(billableHoursPerWeek, 'Billable hours per week');
  if (billableHoursPerWeek > 168) throw new Error('Billable hours per week cannot exceed 168.');
  requirePositive(weeksPerYear, 'Weeks per year');
  if (weeksPerYear > 52) throw new Error('Weeks per year cannot exceed 52.');
  requireFinite(overheadPct, 'Overhead');
  requireFinite(taxPct, 'Tax rate');
  if (overheadPct < 0 || overheadPct >= 100) throw new Error('Overhead must be between 0% and 99%.');
  if (taxPct < 0 || taxPct >= 100) throw new Error('Tax rate must be between 0% and 99%.');

  const billableHours = billableHoursPerWeek * weeksPerYear;
  const grossNeeded = targetAnnual / (1 - taxPct / 100);
  const revenueNeeded = grossNeeded / (1 - overheadPct / 100);
  const hourlyRate = revenueNeeded / billableHours;

  return {
    hourlyRate: round(hourlyRate),
    dayRate: round(hourlyRate * 8),
    weeklyRate: round(hourlyRate * billableHoursPerWeek),
    effectiveBillableHours: round(billableHours),
  };
}

/* ------------------------------------------------------------------ */
/* Statistics                                                          */
/* ------------------------------------------------------------------ */

export interface WeightedValue {
  value: number;
  weight: number;
}

export interface WeightedAverageResult {
  average: number;
  totalWeight: number;
}

export function weightedAverage(values: WeightedValue[]): WeightedAverageResult {
  if (values.length === 0) throw new Error('Add at least one value with a weight.');
  let weightedSum = 0;
  let totalWeight = 0;
  for (const entry of values) {
    requireFinite(entry.value, 'Each value');
    requireNonNegative(entry.weight, 'Each weight');
    weightedSum += entry.value * entry.weight;
    totalWeight += entry.weight;
  }
  if (totalWeight <= 0) throw new Error('At least one weight must be greater than zero.');
  return { average: round(weightedSum / totalWeight, 4), totalWeight: round(totalWeight, 4) };
}

export function average(values: number[]): number {
  if (values.length === 0) throw new Error('Add at least one number — the average of an empty list is undefined.');
  let sum = 0;
  for (const value of values) sum += requireFinite(value, 'Every value');
  return sum / values.length;
}

export function medianOf(values: number[]): number {
  if (values.length === 0) throw new Error('Add at least one number — the median of an empty list is undefined.');
  const sorted = [...values].map((value) => requireFinite(value, 'Every value')).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

/** Linear interpolation between closest ranks, matching the CSV profiler. */
export function percentileOf(values: number[], p: number): number {
  if (values.length === 0) throw new Error('Add at least one number — a percentile of an empty list is undefined.');
  requireFinite(p, 'Percentile');
  if (p < 0 || p > 100) throw new Error('Percentile must be between 0 and 100.');
  const sorted = [...values].map((value) => requireFinite(value, 'Every value')).sort((a, b) => a - b);
  const index = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

/* ------------------------------------------------------------------ */
/* Health and fitness                                                  */
/* ------------------------------------------------------------------ */

export type BmiCategory = 'Underweight' | 'Normal weight' | 'Overweight' | 'Obese';

export interface BmiInputs {
  weightKg: number;
  heightCm: number;
}

export interface BmiResult {
  bmi: number;
  category: BmiCategory;
}

/** WHO adult cut-offs: 18.5, 25 and 30 kg/m². */
export function bmi(inputs: BmiInputs): BmiResult {
  const { weightKg, heightCm } = inputs;
  requirePositive(weightKg, 'Weight');
  requirePositive(heightCm, 'Height');
  if (heightCm > 300) throw new Error('Height must be 300 cm or less — check the unit.');
  const metres = heightCm / 100;
  const value = weightKg / metres ** 2;
  const category: BmiCategory =
    value < 18.5 ? 'Underweight' : value < 25 ? 'Normal weight' : value < 30 ? 'Overweight' : 'Obese';
  return { bmi: round(value), category };
}

export type BiologicalSex = 'male' | 'female';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';

export type WeightGoal = 'lose' | 'maintain' | 'gain';

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  veryActive: 1.9,
};

/** A 500 kcal daily swing is the standard half-kilogram-per-week target. */
export const GOAL_ADJUSTMENTS: Record<WeightGoal, number> = { lose: -500, maintain: 0, gain: 500 };

export interface CaloriesInputs {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: BiologicalSex;
  activity: ActivityLevel;
  goal: WeightGoal;
}

export interface CaloriesResult {
  bmr: number;
  tdee: number;
  target: number;
}

/** Mifflin-St Jeor BMR, activity multiplier, then the goal adjustment. */
export function calories(inputs: CaloriesInputs): CaloriesResult {
  const { weightKg, heightCm, age, sex, activity, goal } = inputs;
  requirePositive(weightKg, 'Weight');
  requirePositive(heightCm, 'Height');
  requirePositive(age, 'Age');
  if (age > 120) throw new Error('Age must be 120 or younger.');
  if (sex !== 'male' && sex !== 'female') throw new Error('Sex must be "male" or "female" for the Mifflin-St Jeor equation.');
  if (!(activity in ACTIVITY_MULTIPLIERS)) {
    throw new Error('Activity must be one of: sedentary, light, moderate, active, veryActive.');
  }
  if (!(goal in GOAL_ADJUSTMENTS)) throw new Error('Goal must be one of: lose, maintain, gain.');

  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
  const tdee = bmr * ACTIVITY_MULTIPLIERS[activity];
  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    target: Math.round(tdee + GOAL_ADJUSTMENTS[goal]),
  };
}

export interface PaceInputs {
  distanceKm: number;
  minutes: number;
}

export interface PaceResult {
  /** Decimal minutes per kilometre. */
  pacePerKm: number;
  /** Decimal minutes per mile. */
  pacePerMile: number;
  speedKmh: number;
}

const KM_PER_MILE = 1.609344;

export function pace(inputs: PaceInputs): PaceResult {
  const { distanceKm, minutes } = inputs;
  requirePositive(distanceKm, 'Distance');
  requirePositive(minutes, 'Time');
  const pacePerKm = minutes / distanceKm;
  return {
    pacePerKm: round(pacePerKm),
    pacePerMile: round(pacePerKm * KM_PER_MILE),
    speedKmh: round(distanceKm / (minutes / 60)),
  };
}

export interface DurationResult {
  seconds: number;
  minutes: number;
  /** Display form, e.g. "1 h 05 min 30 s". */
  label: string;
}

export function durationFromPace(distanceKm: number, paceSecondsPerKm: number): DurationResult {
  requirePositive(distanceKm, 'Distance');
  requirePositive(paceSecondsPerKm, 'Pace');
  const seconds = Math.round(distanceKm * paceSecondsPerKm);
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} h`);
  if (mins > 0) parts.push(`${mins} min`);
  if (secs > 0 || parts.length === 0) parts.push(`${secs} s`);
  return { seconds, minutes: round(seconds / 60), label: parts.join(' ') };
}
