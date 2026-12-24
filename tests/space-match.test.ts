import { describe, expect, it } from 'vitest';
import { equipment } from '../shared/space-equipment';
import { fitsOf, gapOf, matchStock, needsStock, stockIndex, summarise, type MatchGoal, type MatchItem, type StockProduct } from '../shared/space-match';

const product = (id: string, category: string, model: string, sellingPrice: number, extra: Partial<StockProduct> = {}): StockProduct =>
  ({ id, brand: 'Brand', model, category, targetBodyPart: '', catalogDetail: '', sellingPrice, status: 'AVAILABLE', archivedAt: null, ...extra });
const place = (...types: string[]): MatchItem[] => types.map((type, i) => ({ id: `m${i}`, type }));
const match = (items: MatchItem[], products: StockProduct[], budget: number, goal: MatchGoal = 'lowest') => Object.fromEntries(matchStock(items, stockIndex(products), budget, goal));
const fits = (category: string, model: string, targetBodyPart = '') => Object.fromEntries(fitsOf({ category, model, targetBodyPart, catalogDetail: '' }));

describe('which machine a product in stock is', () => {
  it('reads the movement from the model or body part, not only the category', () => {
    expect(fits('Machine Pin', 'Insignia', 'Leg extension')).toEqual({ 'Leg Extension': 2, 'Machine Pin': 2 });
    expect(fits('Machine Pin', 'Insignia', 'Seated Leg Press')).toEqual({ 'Seated Leg Press': 2, 'Leg Press': 1, 'Machine Pin': 2 });
    expect(fits('Plate Load', 'Plate Loaded', 'Leg Press')).toEqual({ 'Leg Press': 2, 'Seated Leg Press': 1, 'Plate Load': 2 });
    expect(fits('Station/Cable/Smith', 'Signature Smith Machine')['Smith Machine']).toBe(2);
    expect(fits('Bench', 'HD Elite iD Power Rack')).toEqual({ Rack: 2, 'Half Rack': 1 });
  });
  it('treats a Skillrun as a treadmill and a Skillmill as a curved one', () => {
    expect(fits('Skill Mill', 'Skill Run 5000')).toEqual({ Treadmills: 2, 'Skill Mill': 1 });
    expect(fits('Skill Mill', 'Skillmill')).toEqual({ 'Skill Mill': 2 });
  });
  it('marks a leg curl of unknown kind as something to check', () => {
    expect(fits('Machine Pin', 'Insignia', 'Leg curl')).toMatchObject({ 'Leg Curl Seated': 1, 'Leg Curl Prone': 1 });
  });
  it('finds other equipment only when it is named', () => {
    expect(fits('Accessories', 'Battle rope 15 m')).toEqual({ 'Battle Rope': 2 });
    expect(fits('Accessories', 'Foam roller')).toEqual({});
  });
  it('only names machines that exist in the designer', () => {
    const keys = new Set(equipment.map((entry) => entry.key));
    for (const category of ['Treadmills', 'Skill Mill', 'Elliptical', 'Rowing', 'Rowwing', 'Bench', 'Rack', 'Station/Cable/Smith', 'Pilatis', 'Machine Pin', 'Plate Load'])
      for (const model of ['x', 'smith', 'crossover', '4 stack', 'dap', 'ercolina', 'half', 'stand', 'scott', 'decline', 'flat', 'adjustable', 'arc', 'step', 'water', 'chair', 'leg press', 'row', 'high row', 'dip', 'calf', 'glute', 'pec', 'crunch', 'torso'])
        for (const key of fitsOf({ category, model, targetBodyPart: '', catalogDetail: '' }).keys()) expect(keys.has(key), key).toBe(true);
  });
});

describe('matching stock within a budget', () => {
  const treadmills = [product('a', 'Treadmills', 'A', 90000), product('b', 'Treadmills', 'B', 150000), product('c', 'Treadmills', 'C', 400000)];
  it('never spends more than the budget and fills as many machines as it can', () => {
    expect(match(place('Treadmills', 'Treadmills', 'Treadmills'), treadmills, 250000)).toEqual({ m0: expect.any(String), m1: expect.any(String) });
    for (const goal of ['best', 'lowest'] as const) for (let budget = 0; budget <= 700000; budget += 35000) {
      const chosen = matchStock(place('Treadmills', 'Treadmills'), stockIndex(treadmills), budget, goal);
      const total = [...chosen.values()].reduce((sum, id) => sum + treadmills.find((entry) => entry.id === id)!.sellingPrice, 0);
      expect(total).toBeLessThanOrEqual(budget);
      expect(new Set(chosen.values()).size).toBe(chosen.size);
      expect(chosen.size).toBe(budget >= 240000 ? 2 : budget >= 90000 ? 1 : 0);
    }
  });
  it('uses the exact budget, including satang', () => {
    expect(match(place('Treadmills'), [product('a', 'Treadmills', 'A', 100.1)], 100.1)).toEqual({ m0: 'a' });
    expect(match(place('Treadmills'), [product('a', 'Treadmills', 'A', 100.1)], 100.09)).toEqual({});
  });
  it('upgrades within the budget only when asked for the best', () => {
    expect(match(place('Treadmills'), treadmills, 200000, 'best')).toEqual({ m0: 'b' });
    expect(match(place('Treadmills'), treadmills, 200000, 'lowest')).toEqual({ m0: 'a' });
  });
  it('leaves out sold, reserved, archived and unpriced products', () => {
    const stock = [
      product('sold', 'Treadmills', 'A', 10, { status: 'SOLD' }), product('held', 'Treadmills', 'A', 10, { status: 'RESERVED' }), product('off', 'Treadmills', 'A', 10, { status: 'NOT_AVAILABLE' }),
      product('gone', 'Treadmills', 'A', 10, { archivedAt: '2026-01-01' }), product('free', 'Treadmills', 'A', 0),
    ];
    expect(match(place('Treadmills'), stock, 1000000)).toEqual({});
    expect(gapOf('Treadmills', stockIndex(stock), new Set())).toEqual({ reason: 'unpriced', count: 1 });
  });
  it('prefers the exact machine, and moves an alternative when that fills one more', () => {
    const upright = product('u', 'Upright Bike', 'U', 50000), recumbent = product('r', 'Recumbent Bike', 'R', 60000);
    expect(match(place('Recumbent Bike', 'Upright Bike'), [upright, recumbent], 200000)).toEqual({ m0: 'r', m1: 'u' });
    expect(match(place('Recumbent Bike'), [upright, recumbent], 200000)).toEqual({ m0: 'r' });
    expect(match(place('Recumbent Bike'), [upright, recumbent], 55000)).toEqual({ m0: 'u' });
  });
  it('keeps hand-picked products, pays for them first and never uses them twice', () => {
    const items = place('Treadmills', 'Treadmills');
    items[0] = { ...items[0], productId: 'c', productLocked: true };
    expect(match(items, treadmills, 500000)).toEqual({ m0: 'c', m1: 'a' });
    expect(match(items, treadmills, 100000)).toEqual({ m0: 'c' });
  });
  it('ignores fixtures and says why a machine stays empty', () => {
    expect(needsStock({ id: 'x', type: 'Mirror' })).toBe(false);
    const stock = stockIndex(treadmills);
    expect(gapOf('Treadmills', stock, new Set(['a']))).toEqual({ reason: 'budget', from: 150000 });
    expect(gapOf('Treadmills', stock, new Set(['a', 'b', 'c']))).toEqual({ reason: 'used' });
    expect(gapOf('Yoga Mat', stock, new Set())).toEqual({ reason: 'none' });
  });
  it('counts each product once and leaves out products that were sold since', () => {
    const items: MatchItem[] = [{ id: '1', type: 'Treadmills', productId: 'a' }, { id: '2', type: 'Treadmills', productId: 'a' }, { id: '3', type: 'Treadmills', productId: 'c' }, { id: '4', type: 'Mirror' }];
    const now = treadmills.map((entry) => (entry.id === 'c' ? { ...entry, status: 'SOLD' } : entry));
    const summary = summarise(items, now, stockIndex(now));
    expect(summary).toMatchObject({ total: 90000, matched: 1 });
    expect(summary.picks.map((pick) => pick.problem)).toEqual([undefined, 'repeated', 'gone']);
  });
});
