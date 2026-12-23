/*!
 * K-Verify v2 — 2026 Korea Tourist Tax Refund calculator (offline, dependency-free)
 *
 * Source of the 80 price bands: Global Tax Free official refund table
 *   https://shop.gtfetrs.com/serviceGuide/refund_table (fetched 2026-12-23)
 *   Last band: 5,900,000–5,999,999 KRW → 480,000 KRW
 *   6,000,000 KRW and over: 90% of the VAT inside the price, rounded down to 100 KRW.
 *
 * 2026 rules (Presidential Decree No. 35947, in force 2026-01-02; VisitKorea/VisitSeoul):
 *   - Minimum purchase per receipt: 15,000 KRW (VAT included)
 *   - Immediate (in-store) refund: per transaction UNDER 1,000,000 KRW,
 *     cumulative immediate-refund purchases since entry 5,000,000 KRW or less
 *   - Downtown refund counter: per transaction up to 6,000,000 KRW
 *   - Airport / port refund: no upper limit
 *   - Goods must leave Korea within 3 months, unused, with passport
 *
 * Operator tables differ slightly (Global Blue, Easy Tax Refund, CubeRefund, ...).
 * The receipt/slip is final. This module is an estimate, not a tax ruling.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KVerifyTaxRefund = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // [minInclusive, maxInclusive, refundKRW] — Global Tax Free, 80 bands
  var REFUND_TABLE = [
    [15000, 29999, 1000],
    [30000, 49999, 2000],
    [50000, 74999, 3000],
    [75000, 99999, 5000],
    [100000, 124999, 7000],
    [125000, 149999, 8000],
    [150000, 174999, 9000],
    [175000, 199999, 10000],
    [200000, 224999, 12000],
    [225000, 249999, 13000],
    [250000, 274999, 15000],
    [275000, 299999, 17000],
    [300000, 324999, 19000],
    [325000, 349999, 21000],
    [350000, 374999, 23000],
    [375000, 399999, 25000],
    [400000, 424999, 27000],
    [425000, 449999, 28000],
    [450000, 474999, 30000],
    [475000, 499999, 32000],
    [500000, 549999, 35000],
    [550000, 599999, 37000],
    [600000, 649999, 41000],
    [650000, 699999, 45000],
    [700000, 749999, 50000],
    [750000, 799999, 53000],
    [800000, 849999, 57000],
    [850000, 899999, 60000],
    [900000, 949999, 65000],
    [950000, 999999, 68000],
    [1000000, 1099999, 75000],
    [1100000, 1199999, 80000],
    [1200000, 1299999, 90000],
    [1300000, 1399999, 95000],
    [1400000, 1499999, 105000],
    [1500000, 1599999, 110000],
    [1600000, 1699999, 115000],
    [1700000, 1799999, 127000],
    [1800000, 1899999, 135000],
    [1900000, 1999999, 140000],
    [2000000, 2099999, 150000],
    [2100000, 2199999, 155000],
    [2200000, 2299999, 160000],
    [2300000, 2399999, 170000],
    [2400000, 2499999, 177000],
    [2500000, 2599999, 185000],
    [2600000, 2699999, 190000],
    [2700000, 2799999, 200000],
    [2800000, 2899999, 210000],
    [2900000, 2999999, 215000],
    [3000000, 3099999, 225000],
    [3100000, 3199999, 230000],
    [3200000, 3299999, 235000],
    [3300000, 3399999, 240000],
    [3400000, 3499999, 250000],
    [3500000, 3599999, 260000],
    [3600000, 3699999, 270000],
    [3700000, 3799999, 280000],
    [3800000, 3899999, 285000],
    [3900000, 3999999, 290000],
    [4000000, 4099999, 300000],
    [4100000, 4199999, 310000],
    [4200000, 4299999, 315000],
    [4300000, 4399999, 320000],
    [4400000, 4499999, 333000],
    [4500000, 4599999, 340000],
    [4600000, 4699999, 350000],
    [4700000, 4799999, 360000],
    [4800000, 4899999, 370000],
    [4900000, 4999999, 380000],
    [5000000, 5099999, 390000],
    [5100000, 5199999, 400000],
    [5200000, 5299999, 410000],
    [5300000, 5399999, 420000],
    [5400000, 5499999, 430000],
    [5500000, 5599999, 440000],
    [5600000, 5699999, 450000],
    [5700000, 5799999, 460000],
    [5800000, 5899999, 470000],
    [5900000, 5999999, 480000]
  ];

  var RULES = {
    MIN_PURCHASE: 15000,
    IMMEDIATE_PER_RECEIPT_UNDER: 1000000, // must be strictly under 1,000,000
    IMMEDIATE_TRIP_CAP: 5000000,           // total immediate-refund purchases ≤ 5,000,000
    DOWNTOWN_MAX_PER_RECEIPT: 6000000,     // ≤ 6,000,000
    VAT_DIVISOR: 11,                       // VAT inside a tax-included price = price / 11
    LARGE_REFUND_VAT_SHARE: 0.9,           // ≥ 6,000,000 → 90% of VAT
    LARGE_REFUND_FROM: 6000000
  };

  function toWon(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return 0;
    return Math.floor(n);
  }

  // ≥ 6,000,000 KRW: 90% of the VAT inside the price, rounded down to 100 KRW.
  function largeRefund(amount) {
    var vat = amount / RULES.VAT_DIVISOR;
    return Math.floor((vat * RULES.LARGE_REFUND_VAT_SHARE) / 100) * 100;
  }

  function findBand(amount) {
    for (var i = 0; i < REFUND_TABLE.length; i++) {
      var b = REFUND_TABLE[i];
      if (amount >= b[0] && amount <= b[1]) return { index: i, min: b[0], max: b[1], refund: b[2] };
    }
    return null;
  }

  /**
   * calcTaxRefund(amountKRW, options?)
   * options.immediateUsedKRW: amount already taken as immediate refund this trip (optional)
   * Returns a fully explained object. Never throws.
   */
  function calcTaxRefund(amountKRW, options) {
    options = options || {};
    var amount = toWon(amountKRW);
    var used = toWon(options.immediateUsedKRW || 0);

    var base = {
      amount: amount,
      tableVersion: 'GTF-2026-12-23',
      minPurchase: RULES.MIN_PURCHASE,
      eligible: false,
      refund: 0,
      rate: 0,
      netPrice: amount,
      band: null,
      formula: null,
      shortfall: 0,
      modes: { immediate: false, downtown: false, airport: false },
      immediateTrip: {
        used: used,
        cap: RULES.IMMEDIATE_TRIP_CAP,
        remainingBefore: Math.max(0, RULES.IMMEDIATE_TRIP_CAP - used),
        fitsCap: false
      },
      immediateReason: 'below_minimum',
      nextBand: null
    };

    if (amount < RULES.MIN_PURCHASE) {
      base.shortfall = RULES.MIN_PURCHASE - amount;
      base.immediateReason = 'below_minimum';
      return base;
    }

    var band = findBand(amount);
    var refund;
    var formula = null;
    if (band) {
      refund = band.refund;
      base.band = { index: band.index, min: band.min, max: band.max, refund: band.refund };
    } else {
      refund = largeRefund(amount);
      formula = 'floor((amount / 11) * 0.9 / 100) * 100';
    }

    var immediateOk = amount < RULES.IMMEDIATE_PER_RECEIPT_UNDER;
    var downtownOk = amount <= RULES.DOWNTOWN_MAX_PER_RECEIPT;
    var fitsCap = used + amount <= RULES.IMMEDIATE_TRIP_CAP;

    base.eligible = true;
    base.refund = refund;
    base.rate = refund / amount;
    base.netPrice = amount - refund;
    base.formula = formula;
    base.modes = {
      immediate: immediateOk && fitsCap,
      downtown: downtownOk,
      airport: true
    };
    base.immediateTrip.fitsCap = fitsCap;

    if (!immediateOk) base.immediateReason = 'per_receipt_limit';
    else if (!fitsCap) base.immediateReason = 'trip_cap';
    else base.immediateReason = 'ok';

    // Next band hint (what the next bracket would pay)
    var nextIdx = band ? band.index + 1 : -1;
    if (nextIdx >= 0 && nextIdx < REFUND_TABLE.length) {
      var nb = REFUND_TABLE[nextIdx];
      base.nextBand = {
        min: nb[0],
        refund: nb[2],
        need: nb[0] - amount,
        delta: nb[2] - refund
      };
    }

    return base;
  }

  // Total immediate-refund usage for a list of receipts (each {amount, immediate:boolean}).
  function tripImmediateUsed(receipts) {
    var total = 0;
    for (var i = 0; i < (receipts || []).length; i++) {
      var r = receipts[i];
      if (!r || !r.immediate) continue;
      total += toWon(r.amount);
    }
    return total;
  }

  // Format KRW with thousands separators: 23000 → "₩23,000"
  function formatKRW(n) {
    var v = Math.round(Number(n) || 0);
    var neg = v < 0;
    var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '−₩' : '₩') + s;
  }

  return {
    REFUND_TABLE: REFUND_TABLE,
    RULES: RULES,
    calcTaxRefund: calcTaxRefund,
    tripImmediateUsed: tripImmediateUsed,
    formatKRW: formatKRW
  };
});
