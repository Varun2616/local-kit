import { describe, expect, it } from 'vitest';
import {
  bmi,
  breakEven,
  cagr,
  compoundInterest,
  discount,
  emi,
  loanPayment,
  margin,
  markup,
  mortgage,
  pace,
  profitMargin,
  roi,
  ruleOf72,
  savingsGoal,
  simpleInterest,
  sip,
  splitBill,
  tip,
  vat,
} from '../finance';

describe('Finance & calculator engine', () => {
  it('computes simple and compound interest accurately', () => {
    const simple = simpleInterest(1000, 5, 2);
    expect(simple.interest).toBe(100);
    expect(simple.total).toBe(1100);

    const comp = compoundInterest({
      principal: 1000,
      annualRatePct: 12,
      years: 1,
      compoundsPerYear: 12,
      monthlyContribution: 0,
    });
    expect(comp.finalAmount).toBeCloseTo(1126.83, 2);
  });

  it('computes loan/EMI and mortgage schedules', () => {
    const loan = loanPayment({ principal: 12000, annualRatePct: 0, years: 1 });
    expect(loan.monthlyPayment).toBe(1000);
    expect(loan.totalInterest).toBe(0);

    const e = emi({ principal: 100000, annualRatePct: 8, years: 10 });
    expect(e.monthlyPayment).toBeCloseTo(1213.28, 2);

    const m = mortgage({
      price: 400000,
      downPayment: 80000,
      annualRatePct: 6,
      years: 30,
      propertyTaxYearly: 3600,
      insuranceYearly: 1200,
      hoaMonthly: 100,
    });
    expect(m.loanAmount).toBe(320000);
    expect(m.monthlyTotal).toBeGreaterThan(m.monthlyPrincipalInterest);
  });

  it('computes ROI, CAGR, Rule of 72, SIP, and savings goals', () => {
    expect(roi({ gain: 1500, cost: 1000 }).roiPct).toBe(50);
    expect(cagr({ startValue: 1000, endValue: 2000, years: 5 }).cagrPct).toBeCloseTo(14.87, 2);
    expect(ruleOf72(8).years).toBe(9);
    expect(
      sip({ monthlyInvestment: 500, annualReturnPct: 12, years: 5, annualStepUpPct: 0 }).invested
    ).toBe(30000);
    expect(
      savingsGoal({ goal: 12000, currentSavings: 0, annualRatePct: 0, years: 1 }).monthlyNeeded
    ).toBe(1000);
  });

  it('computes margin, markup, break-even, VAT, discount, tip, and split bill', () => {
    expect(markup({ cost: 100, markupPct: 50 }).price).toBe(150);
    expect(margin({ cost: 100, price: 200 }).marginPct).toBe(50);
    expect(profitMargin({ revenue: 1000, cost: 750 }).profit).toBe(250);
    expect(breakEven({ fixedCosts: 5000, pricePerUnit: 50, variableCostPerUnit: 25 }).units).toBe(200);
    expect(vat({ amount: 100, ratePct: 20, inclusive: false }).gross).toBe(120);
    expect(discount({ price: 200, discountPct: 25 }).finalPrice).toBe(150);
    expect(tip({ bill: 100, tipPct: 15, people: 2, roundUp: false }).perPerson).toBe(57.5);
    expect(splitBill({ total: 100, people: 2, tipPct: 10 }).total).toBe(110);
  });

  it('computes BMI and running pace', () => {
    const b = bmi({ weightKg: 70, heightCm: 175 });
    expect(b.bmi).toBeCloseTo(22.9, 1);
    expect(b.category).toBe('Normal weight');

    const p = pace({ distanceKm: 10, minutes: 50 });
    expect(p.pacePerKm).toBe(5);
    expect(p.speedKmh).toBe(12);
  });
});
