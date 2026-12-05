'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

function makeProduct(id, stock, reserved) {
  return {
    id,
    sku: `SKU-${id}`,
    name: `Product ${id}`,
    hsn: '1006',
    price: 10,
    stock,
    reserved
  };
}

// Match the fields that routes/orders.js copies into saved order line items.
function makeOrderLine(product, qty) {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    hsn: product.hsn,
    price: product.price,
    qty
  };
}

test('inventory.check allows qty 1 when sellable stock is 1', () => {
  const product = makeProduct(1, 1, 0);

  assert.deepEqual(inventory.check([product], [makeOrderLine(product, 1)]), { ok: true });
});

test('CURRENT BEHAVIOUR: inventory.check rejects qty 2 when sellable stock is 1', () => {
  const product = makeProduct(1, 1, 0);

  assert.deepEqual(inventory.check([product], [makeOrderLine(product, 2)]), {
    ok: false,
    msg: 'Product 1 is out of stock (1 sellable available)'
  });
});

test('inventory.check rejects repeated lines whose combined qty exceeds sellable stock', () => {
  const product = makeProduct(1, 1, 0);
  const line = makeOrderLine(product, 1);

  assert.deepEqual(inventory.check([product], [line, { ...line }]), {
    ok: false,
    msg: 'Product 1 is out of stock (1 sellable available)'
  });
});

test('CURRENT BEHAVIOUR: inventory.check accepts qty 0 when sellable stock is 1', () => {
  const product = makeProduct(1, 1, 0);

  assert.deepEqual(inventory.check([product], [makeOrderLine(product, 0)]), { ok: true });
});

test('inventory.check allows qty 1 when stock is 4 and reserved is 3', () => {
  const product = makeProduct(1, 4, 3);

  assert.deepEqual(inventory.check([product], [makeOrderLine(product, 1)]), { ok: true });
});

test('orders.cancel restores a pending order stock exactly once', () => {
  const product = makeProduct(1, 10, 2);
  const line = makeOrderLine(product, 3);
  const db = {
    products: [product],
    orders: [{
      id: 1001,
      status: 'pending',
      paymentMode: 'cash',
      customerId: null,
      items: [line]
    }],
    customers: []
  };
  const before = { stock: product.stock, reserved: product.reserved };

  inventory.reserve(db.products, [line]);
  const afterReserve = { stock: product.stock, reserved: product.reserved };
  const cancelled = orders.cancel(db, 1001, 'characterization test');
  const afterCancel = { stock: product.stock, reserved: product.reserved };
  const secondCancel = orders.cancel(db, 1001, 'second cancellation');
  const afterSecondCancel = { stock: product.stock, reserved: product.reserved };

  assert.equal(cancelled.ok, true);
  assert.equal(secondCancel.ok, false);
  assert.deepEqual({ before, afterReserve, afterCancel, afterSecondCancel }, {
    before: { stock: 10, reserved: 2 },
    afterReserve: { stock: 7, reserved: 2 },
    afterCancel: { stock: 10, reserved: 2 },
    afterSecondCancel: { stock: 10, reserved: 2 }
  });
});
