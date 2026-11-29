/**
 * Test Suite: Account-Card Auto-Linking & Income vs Expense (+/-) Classification
 */

if (typeof localStorage === 'undefined' || !global.localStorage) {
  global.localStorage = {
    _data: {},
    getItem(k) { return this._data[k] !== undefined ? this._data[k] : null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; },
    clear() { this._data = {}; }
  };
}

const assert = require('assert');
const { WebFallbackParser } = require('../sms_engine.js');
const { WalletAppStore } = require('../app.js');

console.log('====================================================');
console.log('🧪 Testing Account Auto-Linking & Income (+/-) Rules');
console.log('====================================================');

// -------------------------------------------------------------------
// Test 1: User adds Bank -> Adds Debit Card -> Adds Account
// The Debit Card must auto-link to the newly created Account!
// -------------------------------------------------------------------
console.log('\n--- Test 1: Auto-link Debit Card on Account Creation ---');
{
  const store = new WalletAppStore();
  store.banks = [];
  store.cards = [];
  store.accounts = [];
  store.transactions = [];

  const bank = store.addBank({ name: 'CIB', shortCode: 'CIB' });
  const debitCard = store.addCard({
    bankId: bank.id,
    name: 'Prime Debit',
    last4: '1234',
    cardType: 'debit',
    monthlyTarget: 10000
  });

  assert.strictEqual(debitCard.linkedAccountId, null, 'Debit card starts unlinked before account exists');

  const acc = store.addAccount({
    bankId: bank.id,
    name: 'Current Account',
    identifierDigits: '5678',
    balance: 25000,
    currency: 'EGP'
  });

  assert.strictEqual(debitCard.linkedAccountId, acc.id, 'Debit card must be automatically linked to newly created account');
  console.log('  ✅ [PASS] Unlinked debit card auto-linked to new account successfully');
}

// -------------------------------------------------------------------
// Test 2: Credit Card can also be linked and edited
// -------------------------------------------------------------------
console.log('\n--- Test 2: Credit Card Linking & Editing ---');
{
  const store = new WalletAppStore();
  const bank = store.addBank({ name: 'CIB', shortCode: 'CIB' });
  const acc = store.addAccount({
    bankId: bank.id,
    name: 'CIB Salary',
    identifierDigits: '9988',
    balance: 50000
  });

  const creditCard = store.addCard({
    bankId: bank.id,
    name: 'Titanium Credit',
    last4: '4321',
    cardType: 'credit',
    creditLimit: 30000,
    cycleStartDay: 1,
    cycleEndDay: 30,
    linkedAccountId: acc.id
  });

  assert.strictEqual(creditCard.linkedAccountId, acc.id, 'Credit card preserves linkedAccountId on creation');

  store.updateCard(creditCard.id, { linkedAccountId: null });
  assert.strictEqual(creditCard.linkedAccountId, null, 'Credit card unlinked on edit');

  store.updateCard(creditCard.id, { linkedAccountId: acc.id });
  assert.strictEqual(creditCard.linkedAccountId, acc.id, 'Credit card re-linked on edit');
  console.log('  ✅ [PASS] Credit card account linking and unlinking works cleanly');
}

// -------------------------------------------------------------------
// Test 3: SMS Income vs Expense Classification (+ vs -)
// -------------------------------------------------------------------
console.log('\n--- Test 3: Incoming Messages Parsed as Income (+) ---');
{
  const incomeMessages = [
    {
      msg: 'تمت عملية تحويل إلى: حسابك المنتهي بـ 1659 من منال مح بمبلغ 300.00 جم',
      expectedType: 'income',
      expectedAmount: 300
    },
    {
      msg: 'تمت عملية تحويل بمبلغ 500 جنيه إلى حسابك من أحمد',
      expectedType: 'income',
      expectedAmount: 500
    },
    {
      msg: 'تم إيداع مبلغ 1500 جنيه في حسابكم المنتهي بـ 1234',
      expectedType: 'income',
      expectedAmount: 1500
    },
    {
      msg: 'تمت عملية إيداع 2000 ج.م في حسابك 5678',
      expectedType: 'income',
      expectedAmount: 2000
    },
    {
      msg: 'إيداع نقدي بمبلغ 2500 ج.م في حسابك 5678',
      expectedType: 'income',
      expectedAmount: 2500
    },
    {
      msg: 'تم استلام مبلغ 750 جنيه على حسابكم 1659',
      expectedType: 'income',
      expectedAmount: 750
    },
    {
      msg: 'تحويل إلى: حسابك المنتهي بـ 1659 من منال 300.00 جنيه',
      expectedType: 'income',
      expectedAmount: 300
    }
  ];

  incomeMessages.forEach(item => {
    const c = WebFallbackParser.parse('CIB', item.msg);
    assert.ok(c !== null, `Parsed result must not be null for: ${item.msg}`);
    assert.strictEqual(c.type, item.expectedType, `Type must be ${item.expectedType} for: ${item.msg}`);
    assert.strictEqual(c.direction, 'income', `Direction must be income for: ${item.msg}`);
    assert.strictEqual(c.amount, item.expectedAmount, `Amount must be ${item.expectedAmount}`);
    console.log(`  ✅ [PASS] (+) Income recognized: ${c.amount} EGP (${item.msg.slice(0, 35)}...)`);
  });
}

// -------------------------------------------------------------------
// Test 4: Expenses Stay Expense (-)
// -------------------------------------------------------------------
console.log('\n--- Test 4: Purchases and Outgoing Transfers Stay Expense (-) ---');
{
  const expenseMessages = [
    {
      msg: 'تمت عملية شراء بمبلغ 250 جنيه في بطاقتك المنتهية بـ 1234 لدى AMAZON',
      expectedType: 'expense',
      expectedAmount: 250
    },
    {
      msg: 'تم سحب مبلغ 1000 جنيه من بطاقتك 1234',
      expectedType: 'expense',
      expectedAmount: 1000
    },
    {
      msg: 'خصم 100 جنيه في حسابك مصاريف إدارية',
      expectedType: 'expense',
      expectedAmount: 100
    },
    {
      msg: 'تم تحويل 500 جنيه من حسابك إلى منال',
      expectedType: 'expense',
      expectedAmount: 500
    }
  ];

  expenseMessages.forEach(item => {
    const c = WebFallbackParser.parse('CIB', item.msg);
    assert.ok(c !== null, `Parsed result must not be null for: ${item.msg}`);
    assert.strictEqual(c.type, item.expectedType, `Type must be ${item.expectedType} for: ${item.msg}`);
    assert.strictEqual(c.amount, item.expectedAmount, `Amount must be ${item.expectedAmount}`);
    console.log(`  ✅ [PASS] (-) Expense recognized: ${c.amount} EGP (${item.msg.slice(0, 35)}...)`);
  });
}

console.log('\n====================================================');
console.log('🎉 ALL Account Auto-Linking & Income (+/-) Tests Passed!');
console.log('====================================================\n');
