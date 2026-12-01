import React, { useMemo, useState } from 'react';
import {
  ErrorCallout,
  Grid2,
  NumberField,
  Panel,
  SelectField,
  StatGrid,
  Toggle,
} from '../../components/ui/Controls';
import {
  bmi,
  breakEven,
  cagr,
  calories,
  commission,
  compoundInterest,
  conversionRate,
  cpc,
  cpm,
  ctr,
  discount,
  electricityCost,
  emi,
  freelanceRate,
  fuelCost,
  inflation,
  loanPayment,
  margin,
  markup,
  mortgage,
  pace,
  profitMargin,
  revenue,
  roas,
  roi,
  ruleOf72,
  salary,
  savingsGoal,
  simpleInterest,
  sip,
  splitBill,
  tip,
  unitPrice,
  vat,
  type ActivityLevel,
  type BiologicalSex,
  type WeightGoal,
} from '../../engines/finance';
import { formatNumber } from '../../engines/units';

export type FinanceCalcMode =
  | 'bmi-calculator'
  | 'cagr-calculator'
  | 'calorie-calculator'
  | 'compound-interest'
  | 'discount-calculator'
  | 'electricity-cost-calculator'
  | 'emi-calculator'
  | 'freelance-rate-calculator'
  | 'fuel-cost-calculator'
  | 'inflation-calculator'
  | 'loan-calculator'
  | 'mortgage-calculator'
  | 'pace-calculator'
  | 'roi-calculator'
  | 'rule-of-72'
  | 'salary-calculator'
  | 'savings-goal'
  | 'simple-interest'
  | 'sip-calculator'
  | 'split-bill'
  | 'tip-calculator'
  | 'unit-price'
  | 'vat-calculator'
  | 'break-even-calculator'
  | 'commission-calculator'
  | 'conversion-rate'
  | 'cpc-calculator'
  | 'cpm-calculator'
  | 'ctr-calculator'
  | 'invoice-hours'
  | 'markup-calculator'
  | 'profit-margin'
  | 'revenue-calculator'
  | 'roas-calculator';

export const FinanceCalculatorsSuite: React.FC<{ mode: FinanceCalcMode }> = ({ mode }) => {
  const [a, setA] = useState(10000);
  const [b, setB] = useState(8);
  const [c, setC] = useState(5);
  const [d, setD] = useState(0);
  const [eVal, setEVal] = useState(12);
  const [flag, setFlag] = useState(false);
  const [sex, setSex] = useState<BiologicalSex>('female');
  const [activity, setActivity] = useState<ActivityLevel>('moderate');
  const [goal, setGoal] = useState<WeightGoal>('maintain');

  // Initialize sensible defaults per mode
  React.useEffect(() => {
    switch (mode) {
      case 'bmi-calculator':
        setA(70);
        setB(175);
        break;
      case 'calorie-calculator':
        setA(68);
        setB(170);
        setC(28);
        break;
      case 'pace-calculator':
        setA(10);
        setB(50);
        break;
      case 'mortgage-calculator':
        setA(350000);
        setB(70000);
        setC(6.5);
        setD(30);
        break;
      case 'tip-calculator':
      case 'split-bill':
        setA(120);
        setB(15);
        setC(3);
        break;
      case 'discount-calculator':
      case 'vat-calculator':
        setA(250);
        setB(20);
        break;
      case 'unit-price':
        setA(12.99);
        setB(500);
        setC(18.5);
        setD(750);
        break;
      case 'electricity-cost-calculator':
        setA(1500);
        setB(6);
        setC(30);
        setD(0.15);
        break;
      case 'fuel-cost-calculator':
        setA(320);
        setB(7.2);
        setC(1.65);
        break;
      case 'salary-calculator':
        setA(96000);
        break;
      case 'freelance-rate-calculator':
        setA(100000);
        setB(30);
        setC(48);
        setD(15);
        setEVal(25);
        break;
      case 'invoice-hours':
        setA(42.5);
        setB(85);
        setC(10);
        break;
      case 'break-even-calculator':
        setA(12000);
        setB(60);
        setC(20);
        break;
      case 'markup-calculator':
      case 'profit-margin':
        setA(100);
        setB(40);
        setC(200);
        break;
      case 'ctr-calculator':
        setA(240);
        setB(12000);
        break;
      case 'conversion-rate':
        setA(85);
        setB(2500);
        break;
      case 'cpc-calculator':
      case 'cpm-calculator':
        setA(600);
        setB(400);
        setC(100000);
        break;
      case 'roas-calculator':
        setA(4500);
        setB(1000);
        break;
      case 'rule-of-72':
        setA(8);
        break;
      default:
        setA(10000);
        setB(8);
        setC(5);
        setD(200);
        setEVal(12);
    }
  }, [mode]);

  const computed = useMemo<{ items: { label: string; value: string }[]; error: string }>(() => {
    try {
      switch (mode) {
        case 'simple-interest': {
          const r = simpleInterest(a, b, c);
          return {
            items: [
              { label: 'Interest earned', value: formatNumber(r.interest) },
              { label: 'Final total', value: formatNumber(r.total) },
            ],
            error: '',
          };
        }
        case 'compound-interest': {
          const r = compoundInterest({ principal: a, annualRatePct: b, years: c, compoundsPerYear: Math.max(1, eVal), monthlyContribution: d });
          return {
            items: [
              { label: 'Final amount', value: formatNumber(r.finalAmount) },
              { label: 'Total contributions', value: formatNumber(r.totalContributions) },
              { label: 'Total interest', value: formatNumber(r.totalInterest) },
            ],
            error: '',
          };
        }
        case 'loan-calculator':
        case 'emi-calculator': {
          const r = mode === 'emi-calculator' ? emi({ principal: a, annualRatePct: b, years: c }) : loanPayment({ principal: a, annualRatePct: b, years: c });
          return {
            items: [
              { label: 'Monthly payment', value: formatNumber(r.monthlyPayment) },
              { label: 'Total interest', value: formatNumber(r.totalInterest) },
              { label: 'Total payment', value: formatNumber(r.totalPayment) },
            ],
            error: '',
          };
        }
        case 'mortgage-calculator': {
          const r = mortgage({ price: a, downPayment: b, annualRatePct: c, years: Math.max(1, d), propertyTaxYearly: 3600, insuranceYearly: 1200, hoaMonthly: 0 });
          return {
            items: [
              { label: 'Loan amount', value: formatNumber(r.loanAmount) },
              { label: 'Monthly P&I', value: formatNumber(r.monthlyPrincipalInterest) },
              { label: 'Total monthly (incl. tax/ins)', value: formatNumber(r.monthlyTotal) },
              { label: 'Total interest', value: formatNumber(r.totalInterest) },
            ],
            error: '',
          };
        }
        case 'roi-calculator': {
          const r = roi({ gain: a, cost: Math.max(1, b * 1000) });
          return {
            items: [
              { label: 'ROI %', value: `${r.roiPct}%` },
              { label: 'Net profit', value: formatNumber(r.profit) },
            ],
            error: '',
          };
        }
        case 'cagr-calculator': {
          const r = cagr({ startValue: Math.max(1, a), endValue: Math.max(0, a * (1 + b / 10)), years: Math.max(0.1, c) });
          return {
            items: [
              { label: 'CAGR', value: `${r.cagrPct}%` },
              { label: 'Multiple', value: `${r.multiple}×` },
            ],
            error: '',
          };
        }
        case 'rule-of-72': {
          const r = ruleOf72(a);
          return {
            items: [
              { label: 'Years to double', value: String(r.years) },
              { label: 'Doublings in 30 years', value: String(r.doublingsFor(30)) },
            ],
            error: '',
          };
        }
        case 'inflation-calculator': {
          const r = inflation({ amount: a, annualRatePct: b, years: c });
          return {
            items: [
              { label: 'Future equivalent cost', value: formatNumber(r.futureCost) },
              { label: 'Purchasing power today', value: formatNumber(r.futureValueOfMoney) },
              { label: 'Purchasing power loss', value: `${r.purchasingPowerLossPct}%` },
            ],
            error: '',
          };
        }
        case 'savings-goal': {
          const r = savingsGoal({ goal: a, currentSavings: d, annualRatePct: b, years: c });
          return {
            items: [
              { label: 'Required monthly saving', value: formatNumber(r.monthlyNeeded) },
              { label: 'Total deposits', value: formatNumber(r.totalContributions) },
              { label: 'Interest earned', value: formatNumber(r.interestEarned) },
            ],
            error: '',
          };
        }
        case 'sip-calculator': {
          const r = sip({ monthlyInvestment: Math.max(1, d || a / 20), annualReturnPct: b, years: c, annualStepUpPct: 0 });
          return {
            items: [
              { label: 'Future value', value: formatNumber(r.futureValue) },
              { label: 'Invested amount', value: formatNumber(r.invested) },
              { label: 'Wealth gain', value: formatNumber(r.gain) },
            ],
            error: '',
          };
        }
        case 'discount-calculator': {
          const r = discount({ price: a, discountPct: b });
          return {
            items: [
              { label: 'Final price', value: formatNumber(r.finalPrice) },
              { label: 'You save', value: formatNumber(r.saved) },
            ],
            error: '',
          };
        }
        case 'vat-calculator': {
          const r = vat({ amount: a, ratePct: b, inclusive: flag });
          return {
            items: [
              { label: 'Net amount', value: formatNumber(r.net) },
              { label: 'VAT / Tax', value: formatNumber(r.vat) },
              { label: 'Gross total', value: formatNumber(r.gross) },
            ],
            error: '',
          };
        }
        case 'tip-calculator': {
          const r = tip({ bill: a, tipPct: b, people: Math.max(1, Math.trunc(c)), roundUp: flag });
          return {
            items: [
              { label: 'Tip', value: formatNumber(r.tip) },
              { label: 'Total', value: formatNumber(r.total) },
              { label: 'Per person', value: formatNumber(r.perPerson) },
            ],
            error: '',
          };
        }
        case 'split-bill': {
          const r = splitBill({ total: a, tipPct: b, people: Math.max(1, Math.trunc(c)) });
          return {
            items: [
              { label: 'Per person', value: formatNumber(r.perPerson) },
              { label: 'Tip', value: formatNumber(r.tip) },
              { label: 'Grand total', value: formatNumber(r.total) },
            ],
            error: '',
          };
        }
        case 'unit-price': {
          const itemA = unitPrice({ price: a, quantity: b, unit: 'g' });
          const itemB = unitPrice({ price: c, quantity: d, unit: 'g' });
          const diff = itemA.pricePerUnit - itemB.pricePerUnit;
          const maxUnit = Math.max(itemA.pricePerUnit, itemB.pricePerUnit);
          const cheaperLabel =
            Math.abs(diff) < 1e-9 || maxUnit === 0
              ? 'Tie'
              : `${diff < 0 ? 'Option A' : 'Option B'} (${((Math.abs(diff) / maxUnit) * 100).toFixed(1)}% cheaper)`;
          return {
            items: [
              { label: 'Unit price A', value: itemA.comparison },
              { label: 'Unit price B', value: itemB.comparison },
              { label: 'Better deal', value: cheaperLabel },
            ],
            error: '',
          };
        }
        case 'electricity-cost-calculator': {
          const r = electricityCost({ watts: a, hoursPerDay: b, days: c, pricePerKwh: d });
          return {
            items: [
              { label: 'Energy used', value: `${r.kwh} kWh` },
              { label: 'Period cost', value: formatNumber(r.cost) },
              { label: '30-day estimate', value: formatNumber(r.monthlyCost) },
            ],
            error: '',
          };
        }
        case 'fuel-cost-calculator': {
          const r = fuelCost({ distanceKm: a, consumptionLPer100Km: b, pricePerLitre: c });
          return {
            items: [
              { label: 'Fuel needed', value: `${r.litres} L` },
              { label: 'Total cost', value: formatNumber(r.cost) },
              { label: 'Cost per km', value: formatNumber(r.costPerKm, 4) },
            ],
            error: '',
          };
        }
        case 'salary-calculator': {
          const r = salary({ annual: a });
          return {
            items: [
              { label: 'Annual', value: formatNumber(r.annual) },
              { label: 'Monthly', value: formatNumber(r.monthly) },
              { label: 'Biweekly', value: formatNumber(r.biweekly) },
              { label: 'Weekly', value: formatNumber(r.weekly) },
              { label: 'Daily', value: formatNumber(r.daily) },
              { label: 'Hourly (2080h)', value: formatNumber(r.hourly) },
            ],
            error: '',
          };
        }
        case 'freelance-rate-calculator': {
          const r = freelanceRate({ targetAnnual: a, billableHoursPerWeek: b, weeksPerYear: c, overheadPct: d, taxPct: eVal });
          return {
            items: [
              { label: 'Target hourly rate', value: formatNumber(r.hourlyRate) },
              { label: 'Day rate (8h)', value: formatNumber(r.dayRate) },
              { label: 'Weekly rate', value: formatNumber(r.weeklyRate) },
            ],
            error: '',
          };
        }
        case 'bmi-calculator': {
          const r = bmi({ weightKg: a, heightCm: b });
          return {
            items: [
              { label: 'BMI', value: String(r.bmi) },
              { label: 'Category', value: r.category },
            ],
            error: '',
          };
        }
        case 'calorie-calculator': {
          const r = calories({ weightKg: a, heightCm: b, age: c, sex, activity, goal });
          return {
            items: [
              { label: 'BMR (Basal)', value: `${r.bmr} kcal` },
              { label: 'TDEE (Maintenance)', value: `${r.tdee} kcal` },
              { label: 'Target daily intake', value: `${r.target} kcal` },
            ],
            error: '',
          };
        }
        case 'pace-calculator': {
          const r = pace({ distanceKm: a, minutes: b });
          return {
            items: [
              { label: 'Pace / km', value: `${r.pacePerKm} min/km` },
              { label: 'Pace / mile', value: `${r.pacePerMile} min/mi` },
              { label: 'Speed', value: `${r.speedKmh} km/h` },
            ],
            error: '',
          };
        }
        case 'break-even-calculator': {
          const r = breakEven({ fixedCosts: a, pricePerUnit: b, variableCostPerUnit: c });
          return {
            items: [
              { label: 'Break-even units', value: String(r.units) },
              { label: 'Break-even revenue', value: formatNumber(r.revenue) },
              { label: 'Contribution margin/unit', value: formatNumber(r.contributionMargin) },
            ],
            error: '',
          };
        }
        case 'commission-calculator': {
          const r = commission({ saleAmount: a, ratePct: b });
          return {
            items: [
              { label: 'Commission', value: formatNumber(r.commission) },
              { label: 'Effective rate', value: `${r.effectiveRatePct}%` },
            ],
            error: '',
          };
        }
        case 'markup-calculator': {
          const r = markup({ cost: a, markupPct: b });
          return {
            items: [
              { label: 'Selling price', value: formatNumber(r.price) },
              { label: 'Profit', value: formatNumber(r.profit) },
              { label: 'Resulting margin', value: `${r.marginPct}%` },
            ],
            error: '',
          };
        }
        case 'profit-margin': {
          const r = margin({ cost: a, price: Math.max(1, c) });
          const pm = profitMargin({ revenue: Math.max(1, c), cost: a });
          return {
            items: [
              { label: 'Gross profit', value: formatNumber(pm.profit) },
              { label: 'Profit margin', value: `${r.marginPct}%` },
              { label: 'Markup %', value: `${r.markupPct}%` },
            ],
            error: '',
          };
        }
        case 'conversion-rate': {
          const r = conversionRate({ conversions: a, visitors: b });
          return { items: [{ label: 'Conversion rate', value: `${r.ratePct}%` }], error: '' };
        }
        case 'ctr-calculator': {
          const r = ctr({ clicks: a, impressions: b });
          return { items: [{ label: 'CTR', value: `${r.value}%` }], error: '' };
        }
        case 'cpc-calculator': {
          const r = cpc({ spend: a, clicks: b });
          return { items: [{ label: 'Cost per click', value: formatNumber(r.value, 4) }], error: '' };
        }
        case 'cpm-calculator': {
          const r = cpm({ spend: a, impressions: c });
          return { items: [{ label: 'CPM (per 1,000 impr.)', value: formatNumber(r.value, 4) }], error: '' };
        }
        case 'roas-calculator': {
          const r = roas({ revenue: a, spend: b });
          return {
            items: [
              { label: 'ROAS', value: `${r.value}×` },
              { label: 'ROAS %', value: `${r.pct}%` },
            ],
            error: '',
          };
        }
        case 'revenue-calculator': {
          const r = revenue({ units: Math.max(0, a), price: b, refunds: c });
          return {
            items: [
              { label: 'Gross revenue', value: formatNumber(r.gross) },
              { label: 'Net revenue', value: formatNumber(r.net) },
            ],
            error: '',
          };
        }
        case 'invoice-hours': {
          const sub = a * b;
          const tax = (sub * c) / 100;
          return {
            items: [
              { label: 'Subtotal', value: formatNumber(sub) },
              { label: 'Tax', value: formatNumber(tax) },
              { label: 'Invoice total', value: formatNumber(sub + tax) },
            ],
            error: '',
          };
        }
      }
    } catch (err) {
      return { items: [], error: err instanceof Error ? err.message : 'Invalid inputs' };
    }
  }, [mode, a, b, c, d, eVal, flag, sex, activity, goal]);

  return (
    <div className="space-y-4">
      <Panel title="Calculator inputs">
        <Grid2>
          <NumberField
            label={
              mode === 'bmi-calculator' || mode === 'calorie-calculator'
                ? 'Weight (kg)'
                : mode === 'pace-calculator'
                  ? 'Distance (km)'
                  : mode === 'rule-of-72'
                    ? 'Annual rate (%)'
                    : mode === 'invoice-hours'
                      ? 'Billable hours'
                      : mode === 'ctr-calculator'
                        ? 'Clicks'
                        : mode === 'conversion-rate'
                          ? 'Conversions'
                          : 'Primary value / Principal / Cost'
            }
            value={a}
            onChange={setA}
            step="any"
          />
          {mode !== 'rule-of-72' && mode !== 'salary-calculator' && (
            <NumberField
              label={
                mode === 'bmi-calculator' || mode === 'calorie-calculator'
                  ? 'Height (cm)'
                  : mode === 'pace-calculator'
                    ? 'Time (minutes)'
                    : mode === 'invoice-hours'
                      ? 'Hourly rate'
                      : mode === 'ctr-calculator'
                        ? 'Impressions'
                        : mode === 'conversion-rate'
                          ? 'Visitors'
                          : 'Rate % / Second input'
              }
              value={b}
              onChange={setB}
              step="any"
            />
          )}
          {(mode === 'simple-interest' ||
            mode === 'compound-interest' ||
            mode === 'loan-calculator' ||
            mode === 'emi-calculator' ||
            mode === 'mortgage-calculator' ||
            mode === 'inflation-calculator' ||
            mode === 'savings-goal' ||
            mode === 'sip-calculator' ||
            mode === 'tip-calculator' ||
            mode === 'split-bill' ||
            mode === 'calorie-calculator' ||
            mode === 'break-even-calculator' ||
            mode === 'profit-margin' ||
            mode === 'invoice-hours' ||
            mode === 'cpm-calculator' ||
            mode === 'electricity-cost-calculator' ||
            mode === 'fuel-cost-calculator' ||
            mode === 'freelance-rate-calculator' ||
            mode === 'unit-price') && (
            <NumberField
              label={
                mode === 'calorie-calculator'
                  ? 'Age (years)'
                  : mode === 'tip-calculator' || mode === 'split-bill'
                    ? 'People'
                    : mode === 'profit-margin'
                      ? 'Selling price'
                      : mode === 'invoice-hours'
                        ? 'Tax %'
                        : 'Years / Third input'
              }
              value={c}
              onChange={setC}
              step="any"
            />
          )}
          {(mode === 'compound-interest' ||
            mode === 'mortgage-calculator' ||
            mode === 'savings-goal' ||
            mode === 'sip-calculator' ||
            mode === 'electricity-cost-calculator' ||
            mode === 'freelance-rate-calculator' ||
            mode === 'unit-price') && (
            <NumberField label="Fourth input (term/contribution/rate)" value={d} onChange={setD} step="any" />
          )}
          {(mode === 'vat-calculator' || mode === 'tip-calculator') && (
            <div className="flex items-end pb-1">
              <Toggle
                label={mode === 'vat-calculator' ? 'Amount already includes VAT' : 'Round total up'}
                checked={flag}
                onChange={setFlag}
              />
            </div>
          )}
          {mode === 'calorie-calculator' && (
            <>
              <SelectField
                label="Sex"
                value={sex}
                onChange={(v) => setSex(v as BiologicalSex)}
                options={[
                  { id: 'female', label: 'Female' },
                  { id: 'male', label: 'Male' },
                ]}
              />
              <SelectField
                label="Activity"
                value={activity}
                onChange={(v) => setActivity(v as ActivityLevel)}
                options={[
                  { id: 'sedentary', label: 'Sedentary' },
                  { id: 'light', label: 'Light' },
                  { id: 'moderate', label: 'Moderate' },
                  { id: 'active', label: 'Active' },
                  { id: 'very_active', label: 'Very active' },
                ]}
              />
              <SelectField
                label="Goal"
                value={goal}
                onChange={(v) => setGoal(v as WeightGoal)}
                options={[
                  { id: 'lose', label: 'Lose weight (-500 kcal)' },
                  { id: 'maintain', label: 'Maintain' },
                  { id: 'gain', label: 'Gain (+300 kcal)' },
                ]}
              />
            </>
          )}
        </Grid2>
      </Panel>

      {computed.error ? <ErrorCallout message={computed.error} /> : <StatGrid items={computed.items} />}
    </div>
  );
};
