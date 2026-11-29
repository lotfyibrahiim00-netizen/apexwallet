// tests/test_v1415a_incoming_tighten.js
// Regression test suite for v1.4.15a incoming-money rules tightening.
// Tests WebFallbackParser on the 26 canonical SMS cases specified in the prompt.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Load sms_engine.js into isolated sandbox
const enginePath = path.join(__dirname, '..', 'sms_engine.js');
const engineCode = fs.readFileSync(enginePath, 'utf8');

const sandbox = {
  console,
  module: { exports: {} },
  exports: {}
};
vm.createContext(sandbox);
vm.runInContext(engineCode, sandbox);

const WebFallbackParser = sandbox.WebFallbackParser ||
  (sandbox.module && sandbox.module.exports && sandbox.module.exports.WebFallbackParser);

if (!WebFallbackParser || typeof WebFallbackParser.parse !== 'function') {
  console.error('FAIL: WebFallbackParser.parse not found in sms_engine.js');
  process.exit(1);
}

const testCases = [
  // Incoming must stay INCOME with the right amount:
  { id: 1, text: "تم تنفيذ تحويل إلى حسابك 5678 بمبلغ 3000 جنيه من شركة ABC", expectedType: 'income', expectedAmount: 3000 },
  { id: 2, text: "تمت عملية تحويل إلى: حسابك المنتهي بـ 1659 من منال مح بمبلغ 300.00 جم", expectedType: 'income', expectedAmount: 300 },
  { id: 3, text: "تم استلام تحويل بمبلغ 300 جنيه من منال محمد عبر انستاباي", expectedType: 'income', expectedAmount: 300 },
  { id: 4, text: "تم استلام مبلغ 900 جنيه في حسابك 5678", expectedType: 'income', expectedAmount: 900 },
  { id: 5, text: "تحويل وارد بمبلغ 1500 جنيه إلى حسابكم 5678", expectedType: 'income', expectedAmount: 1500 },
  { id: 6, text: "تم إيداع مبلغ 5000 جنيه في حسابك 5678", expectedType: 'income', expectedAmount: 5000 },
  { id: 7, text: "إيداع نقدي 2000 جم في حسابكم 5678", expectedType: 'income', expectedAmount: 2000 },
  { id: 8, text: "أودع العميل مبلغ 800 جنيه في حسابكم 5678", expectedType: 'income', expectedAmount: 800 },
  { id: 9, text: "تمت إضافة 600 جنيه إلى حسابك 5678", expectedType: 'income', expectedAmount: 600 },
  { id: 10, text: "You have received EGP 1,200.00 into your account 5678 from MANAL", expectedType: 'income', expectedAmount: 1200 },

  // Expenses must stay EXPENSE with the right amount (FIX-1 family and outgoing):
  { id: 11, text: "تم شراء 250.00 جنيه على بطاقتك الائتمانية رقم 1234 لدى CARREFOUR", expectedType: 'expense', expectedAmount: 250 },
  { id: 12, text: "Purchase of EGP 250.00 on your card 1234 at CARREFOUR", expectedType: 'expense', expectedAmount: 250 },
  { id: 13, text: "تمت عملية شراء بمبلغ 500 جم على بطاقتك 1234", expectedType: 'expense', expectedAmount: 500 },
  { id: 14, text: "تم سحب مبلغ 1000 جنيه من حسابك 5678", expectedType: 'expense', expectedAmount: 1000 },
  { id: 15, text: "تم ارسال 300 جنيه إلى منال عبر انستاباي من حسابك 5678", expectedType: 'expense', expectedAmount: 300 },
  { id: 16, text: "تم تنفيذ تحويل مبلغ 3000 جنيه إلى منال محمد من حسابك 5678", expectedType: 'expense', expectedAmount: 3000 },
  { id: 17, text: "تم شحن رصيد بمبلغ 100 جنيه من بطاقتك 1234", expectedType: 'expense', expectedAmount: 100 },
  { id: 18, text: "تمت عملية التحويل بمبلغ 500 جنيه من حسابك 5678 إلى منال محمد", expectedType: 'expense', expectedAmount: 500 },
  { id: 19, text: "تم تنفيذ تحويل 750 جنيه إلى بطاقتك الائتمانية 1234", expectedType: 'expense', expectedAmount: 750 },
  { id: 20, text: "تمت عملية دفع فاتورة كهرباء 300 جنيه من حسابك 5678", expectedType: 'expense', expectedAmount: 300 },
  { id: 21, text: "تم استلام دفعة بمبلغ 1000 جنيه لبطاقتك الائتمانية 1234", expectedType: 'expense', expectedAmount: 1000 },

  // Must parse NULL (no candidate):
  { id: 22, text: "تحويل مبلغ 500 جنيه إلى بطاقتك الائتمانية 1234", expectedType: null, expectedAmount: null },
  { id: 23, text: "تم استلام 5000 جنيه نقداً من ماكينة الصراف", expectedType: null, expectedAmount: null },
  { id: 24, text: "تم استلام 450 جنيه قيمة الطلب", expectedType: null, expectedAmount: null },
  { id: 25, text: "تم استلام بطاقتك الائتمانية الجديدة من الفرع بنجاح", expectedType: null, expectedAmount: null },
  { id: 26, text: "عرض خاص: شهادة إيداع بعائد سنوي لفترة محدودة", expectedType: null, expectedAmount: null }
];

let passed = 0;
let failed = 0;

console.log("Running v1.4.15a incoming tighten test suite (26 cases)...");

testCases.forEach(tc => {
  const result = WebFallbackParser.parse("CIB", tc.text);

  if (tc.expectedType === null) {
    if (result === null) {
      console.log(`Case ${tc.id}: NULL (pass) -> "${tc.text}"`);
      passed++;
    } else {
      console.error(`FAIL Case ${tc.id}: expected null, got type=${result.type}, amount=${result.amount}, text="${tc.text}"`);
      failed++;
    }
  } else {
    if (result && result.type === tc.expectedType && Math.abs(result.amount - tc.expectedAmount) < 0.001) {
      console.log(`Case ${tc.id}: ${result.type.toUpperCase()} ${result.amount} (pass) -> "${tc.text}"`);
      passed++;
    } else {
      console.error(`FAIL Case ${tc.id}: expected ${tc.expectedType} ${tc.expectedAmount}, got ${result ? `${result.type} ${result.amount}` : 'null'}, text="${tc.text}"`);
      failed++;
    }
  }
});

console.log(`\nResults: ${passed} passed, ${failed} failed out of ${testCases.length} tests.`);

if (failed > 0) {
  process.exit(1);
} else {
  console.log("All 26 cases PASSED successfully.");
}
