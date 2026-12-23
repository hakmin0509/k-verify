/*!
 * K-Verify v2 — "Buy in Korea now vs buy online back home" price-gap logic (offline)
 *
 * FX defaults are the 2026-12-23 Korea Financial Telecommunications & Clearings Institute
 * (KOFTC / 서울외국환중개) base rates, per 1 unit:
 *   USD 1,337.60 · JPY 8.2762 (100 JPY = 827.62) · EUR 1,431.37 · CNH 199.41
 * Users can edit the rate; real card/FX fees are extra.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KVerifyPriceGap = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FX_DEFAULTS = { USD: 1337.60, JPY: 8.2762, EUR: 1431.37, CNY: 199.41 };
  var CURRENCIES = [
    { code: 'USD', symbol: '$', label: 'USD $' },
    { code: 'JPY', symbol: '¥', label: 'JPY ¥' },
    { code: 'EUR', symbol: '€', label: 'EUR €' },
    { code: 'CNY', symbol: 'CN¥', label: 'CNY ¥' }
  ];

  function num(v) {
    var n = Number(v);
    return (isFinite(n) && n > 0) ? n : 0;
  }

  /**
   * comparePrices(input)
   * input = {
   *   storeKrw,          // in-store price, tax included (KRW)
   *   refundKrw,         // official tax refund (KRW) from KVerifyTaxRefund
   *   refundEligible,    // boolean
   *   immediate,         // boolean — can take the refund at the till right now
   *   homePrice,         // overseas site price in `currency`
   *   currency,          // USD | JPY | EUR | CNY
   *   fxRate,            // KRW per 1 unit of currency
   *   shipping,          // overseas shipping in `currency` (0 if free/unknown)
   *   dutyPct,           // import duty + VAT % applied to (homePrice + shipping), e.g. 10
   *   koreaOnlineKrw,    // optional: Korean online lowest price (no tourist refund)
   *   volumeMl           // optional: bottle volume in ml
   * }
   */
  function comparePrices(input) {
    input = input || {};
    var fx = num(input.fxRate) || FX_DEFAULTS[input.currency] || FX_DEFAULTS.USD;
    var store = num(input.storeKrw);
    var refund = num(input.refundKrw);
    var refundEligible = !!input.refundEligible && refund > 0;
    var koreaNet = Math.max(0, store - (refundEligible ? refund : 0));

    var homePrice = num(input.homePrice);
    var shipping = num(input.shipping);
    var dutyPct = num(input.dutyPct);
    var homeGoodsKrw = Math.round(homePrice * fx);
    var homeShippingKrw = Math.round(shipping * fx);
    var homeDutyKrw = Math.round((homePrice + shipping) * (dutyPct / 100) * fx);
    var homeTotalKrw = homeGoodsKrw + homeShippingKrw + homeDutyKrw;

    var koreaOnline = num(input.koreaOnlineKrw);
    var volumeMl = num(input.volumeMl);

    var hasHome = homePrice > 0;
    var hasStore = store > 0;
    var savingsKrw = 0;
    var savingsPct = 0;
    var winner = 'unknown';

    if (hasHome && hasStore) {
      savingsKrw = homeTotalKrw - koreaNet; // positive → Korea is cheaper
      savingsPct = homeTotalKrw > 0 ? savingsKrw / homeTotalKrw : 0;
      if (Math.abs(savingsKrw) <= Math.max(1000, homeTotalKrw * 0.02)) winner = 'tie';
      else winner = savingsKrw > 0 ? 'korea' : 'home';
    }

    // Suitcase reality: transparent heuristics, not a rule
    var usdKrw = num(input.usdKrw) || FX_DEFAULTS.USD;
    var savingsUsd = savingsKrw / usdKrw;
    var carry = {
      volumeMl: volumeMl,
      savingsUsd: Math.round(savingsUsd * 100) / 100,
      per100mlKrw: volumeMl > 0 ? Math.round((savingsKrw / volumeMl) * 100) : null,
      lowValue: hasHome && hasStore && savingsKrw > 0 && savingsUsd < 5,
      liquidOver100ml: volumeMl > 100,
      liquidOver300ml: volumeMl > 300,
      heavy: volumeMl > 300,
      refundNeedsAirport: refundEligible && !input.immediate,
      messages: []
    };
    if (carry.lowValue) carry.messages.push('low_value');
    if (carry.liquidOver100ml) carry.messages.push('liquid_over_100ml');
    if (carry.refundNeedsAirport) carry.messages.push('refund_airport');
    if (koreaOnline > 0 && koreaOnline < koreaNet) carry.messages.push('korea_online_cheaper');

    return {
      fxRate: fx,
      currency: input.currency || 'USD',
      storeKrw: store,
      refundKrw: refundEligible ? refund : 0,
      koreaNetKrw: koreaNet,
      koreaOnlineKrw: koreaOnline,
      homeGoodsKrw: homeGoodsKrw,
      homeShippingKrw: homeShippingKrw,
      homeDutyKrw: homeDutyKrw,
      homeTotalKrw: homeTotalKrw,
      savingsKrw: savingsKrw,
      savingsPct: savingsPct,
      winner: winner,
      hasHome: hasHome,
      hasStore: hasStore,
      carry: carry
    };
  }

  // Outbound search / deep links (never fetches; just opens the site's own search).
  function buildLinks(query) {
    var q = String(query || '').trim();
    var e = encodeURIComponent(q);
    return {
      naver: 'https://search.shopping.naver.com/search/all?query=' + e,
      coupang: 'https://www.coupang.com/np/search?q=' + e,
      oliveyoung: 'https://global.oliveyoung.com/search?query=' + e,
      yesstyle: 'https://www.yesstyle.com/en/search?q=' + e,
      stylekorean: 'https://www.stylekorean.com/search/?keyword=' + e,
      amazon: 'https://www.amazon.com/s?k=' + e,
      rakuten: 'https://search.rakuten.co.jp/search/mall/' + e
    };
  }

  return {
    FX_DEFAULTS: FX_DEFAULTS,
    CURRENCIES: CURRENCIES,
    comparePrices: comparePrices,
    buildLinks: buildLinks
  };
});
