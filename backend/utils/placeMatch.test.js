const test = require('node:test');
const assert = require('node:assert');
const { findPlace, samePlace } = require('./placeMatch');

test('ignora maiuscole, accenti e punteggiatura', () => {
  assert.ok(samePlace({ name: "L'Antica  Pizzeria" }, { name: 'l antica pizzeria' }));
  assert.ok(samePlace({ name: 'Caffè Roma' }, { name: 'caffe roma' }));
});

test('stesso nome in città diverse non coincide', () => {
  assert.ok(!samePlace({ name: 'Da Mario', address: 'Bari' }, { name: 'Da Mario', address: 'Lecce' }));
});

test('collega per link di Google Maps', () => {
  const url = 'https://maps.google.com/?cid=1';
  assert.ok(samePlace({ name: 'A', googleMapsUrl: url }, { name: 'B', googleMapsUrl: url }));
});

test('non collega se i candidati sono più di uno', () => {
  const places = [{ name: 'Da Mario', address: 'Bari' }, { name: 'Da Mario', address: 'Lecce' }];
  assert.strictEqual(findPlace({ name: 'Da Mario' }, places), null);
  assert.strictEqual(findPlace({ name: 'Da Mario', address: 'Lecce' }, places), places[1]);
});
