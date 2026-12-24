import { equipment } from './space-equipment';

/**
 * Finds equipment in stock for the machines placed in a gym design, within a budget.
 * Stock categories are broad ("Machine Pin"), so the model name and body part decide
 * which machine a product really is.
 */
export type StockProduct = {
  id: string; brand: string; model: string; category: string; targetBodyPart: string; catalogDetail: string;
  sellingPrice: number; status: string; archivedAt: string | null;
};
export type MatchItem = { id: string; type: string; productId?: string; productLocked?: boolean };
/** 2 = the machine that was placed, 1 = a close alternative that someone should look at. */
export type Fit = 1 | 2;
/** `best` spends the budget on better machines, `lowest` keeps the total down. */
export type MatchGoal = 'best' | 'lowest';

type Fits = [type: string, fit: Fit][];
/** The first rule that matches decides, so the more specific ones come first. */
type Rule = [RegExp, Fits];
const both = (type: string, near: string): Fits => [[type, 2], [near, 1]];

const barbellBenches: Rule[] = [
  [/olympic.*incline|incline bench/, both('Incline Bench Press', 'Bench Press')],
  [/olympic.*decline/, [['Decline Bench Press', 2]]],
  [/military/, []],
  [/olympic.*flat|flat bench press|olympic bench/, [['Bench Press', 2]]],
];
/** Single-station machines, by the movement in the model name or body part. */
const movements = (loaded: boolean): Rule[] => [
  ...barbellBenches,
  [/seated leg press|horizontal leg press/, both('Seated Leg Press', 'Leg Press')],
  [/leg press/, loaded ? both('Leg Press', 'Seated Leg Press') : both('Seated Leg Press', 'Leg Press')],
  [/pendulum/, [['Pendulum Squat', 2]]],
  [/belt squat/, [['Belt Squat', 2]]],
  [/\bv[ -]?squat/, both('V Squat', 'Hack Squat')],
  [/hack squat/, both('Hack Squat', 'V Squat')],
  [/leg ext/, [['Leg Extension', 2]]],
  [/(prone|lying).*curl/, both('Leg Curl Prone', 'Leg Curl Seated')],
  [/seated leg curl/, both('Leg Curl Seated', 'Leg Curl Prone')],
  [/leg curl|hamstring/, [['Leg Curl Seated', 1], ['Leg Curl Prone', 1]]],
  [/seated calf/, both('Seated Calf', 'Calf Raise')],
  [/standing calf/, both('Calf Raise', 'Seated Calf')],
  [/calf/, [['Calf Raise', 1], ['Seated Calf', 1]]],
  [/hip thrust|glute (bridge|drive)/, [['Hip Thrust', 2]]],
  [/abduct|adduct|inner thigh|outer thigh/, [['Hip Abductor', 2]]],
  [/glute|kick ?back/, [['Glute Kickback', 2]]],
  [/pec|fly|rear delt/, [['Pec Deck', 2]]],
  [/incline (chest|press)|incline/, both('Incline Press', 'Chest Press')],
  [/decline/, [['Chest Press', 1]]],
  [/chest press|bench press|\bchest\b/, both('Chest Press', 'Incline Press')],
  [/pull ?over/, [['Pullover', 2]]],
  [/pull ?down/, [['Lat Pulldown', 2]]],
  [/chin|assist.*dip/, [['Assisted Chin Dip', 2]]],
  [/t[ -]?bar/, both('T-Bar Row', 'Row Machine')],
  [/high row/, [['Row Machine', 1], ['Lat Pulldown', 1]]],
  [/seated row|low row/, both('Seated Row', 'Row Machine')],
  [/\brow\b/, both('Row Machine', 'Seated Row')],
  [/shoulder press|overhead press/, [['Shoulder Press', 2]]],
  [/lateral raise/, [['Lateral Raise', 2]]],
  [/bicep|arm curl/, both('Biceps Curl', 'Preacher Curl')],
  [/dip/, [['Seated Dip', 2]]],
  [/tricep/, both('Triceps Extension', 'Seated Dip')],
  [/rotary|torso|twist/, [['Rotary Torso', 2]]],
  [/back ext|lower back/, [['Back Extension', 2]]],
  [/abdom|crunch|\babs?\b/, [['Ab Crunch', 2]]],
];
const cables: Rule[] = [
  [/half rack/, both('Half Rack', 'Rack')],
  [/power rack/, both('Rack', 'Half Rack')],
  [/smith/, [['Smith Machine', 2], ['Station/Cable/Smith', 2]]],
  [/crossover/, [['Cable Crossover', 2], ['Station/Cable/Smith', 2], ['Functional Trainer', 1]]],
  [/\bdap\b|functional|dual (stack|adjust)/, [['Functional Trainer', 2], ['Station/Cable/Smith', 2], ['Cable Crossover', 1]]],
  [/\d+[ -]?stack|multi[ -]?(station|gym)|jungle/, [['Multi Station', 2], ['Station/Cable/Smith', 1]]],
  [/ercolina|single|pulley/, [['Single Pulley', 2], ['Station/Cable/Smith', 1]]],
  [/./, [['Station/Cable/Smith', 1]]],
];
const byCategory: Record<string, Rule[]> = {
  treadmills: [[/./, [['Treadmills', 2]]]],
  // Skillrun is a motorised treadmill that is kept in the Skill Mill category.
  'skill mill': [[/skill ?run/, both('Treadmills', 'Skill Mill')], [/./, [['Skill Mill', 2]]]],
  climbmill: [[/./, [['ClimbMill', 2]]]],
  elliptical: [
    [/\barc\b/, both('Cross Trainer Arc', 'Elliptical')],
    [/\bstep\b|stepper/, [['Stepper', 2]]],
    [/./, both('Elliptical', 'Cross Trainer Arc')],
  ],
  'recumbent bike': [[/./, both('Recumbent Bike', 'Upright Bike')]],
  'upright bike': [[/./, both('Upright Bike', 'Recumbent Bike')]],
  'spinning bike': [[/./, [['Spinning Bike', 2]]]],
  'air bike': [[/./, [['Air Bike', 2]]]],
  'arm bike': [[/./, [['Arm Bike', 2]]]],
  rowing: [[/water/, both('Water Rower', 'Rowwing')], [/./, both('Rowwing', 'Water Rower')]],
  ski: [[/./, [['Ski', 2]]]],
  stepper: [[/./, [['Stepper', 2]]]],
  pilatis: [[/chair/, [['Pilates Chair', 2]]], [/cadillac|trapeze/, [['Pilates Cadillac', 2]]], [/barrel/, [['Ladder Barrel', 2]]], [/./, [['Pilatis', 2]]]],
  'dumbbell+rack': [[/plate/, []], [/./, [['Dumbbell+Rack', 2]]]],
  dumbbell: [[/./, [['Dumbbell+Rack', 1]]]],
  'barbell+rack': [[/./, [['Barbell+Rack', 2]]]],
  plate: [[/tree|rack/, [['Plate Tree', 2]]]],
  rack: [[/half/, both('Half Rack', 'Rack')], [/stand/, [['Squat Stand', 2]]], [/./, both('Rack', 'Half Rack')]],
  bench: [
    [/half rack/, both('Half Rack', 'Rack')],
    [/rack/, both('Rack', 'Half Rack')],
    [/scott|preacher/, [['Preacher Curl', 2]]],
    ...barbellBenches,
    [/roman|hyper/, [['Roman Chair', 2]]],
    [/decline|sit[ -]?up|\bab\b/, [['Ab Bench', 2]]],
    [/adjust|multi/, both('Bench', 'Flat Bench')],
    [/flat/, [['Flat Bench', 2]]],
    [/./, [['Bench', 1], ['Flat Bench', 1]]],
  ],
  'station/cable/smith': cables,
  'machine pin': [...movements(false), ...cables.slice(0, -1)],
  'plate load': [...movements(true), [/smith/, [['Smith Machine', 2]]]],
};
byCategory.rowwing = byCategory.rowing;
/** These two are placed as "any machine of this kind". */
const general: Record<string, string> = { 'machine pin': 'Machine Pin', 'plate load': 'Plate Load' };
const facility = new Set(equipment.filter((entry) => entry.group === 'facility').map((entry) => entry.key));
const named = equipment.filter((entry) => entry.group !== 'facility').map((entry) => ({ key: entry.key, words: [entry.key.toLowerCase(), entry.en.toLowerCase()] }));

/** Which placed machines a product can stand for. */
export function fitsOf(product: Pick<StockProduct, 'model' | 'category' | 'targetBodyPart' | 'catalogDetail'>): Map<string, Fit> {
  const category = product.category.trim().toLowerCase();
  const rules = byCategory[category];
  const fits = new Map<string, Fit>();
  if (rules) {
    // The body part names the movement on ranges such as "Insignia"; the free-text detail is only a last resort.
    const texts = [`${product.model} ${product.targetBodyPart}`, product.catalogDetail].map((text) => text.toLowerCase().trim());
    const rule = rules.find(([pattern]) => pattern.test(texts[0])) ?? rules.find(([pattern]) => pattern.test(texts[1]));
    rule?.[1].forEach(([type, fit]) => fits.set(type, fit));
    if (general[category]) fits.set(general[category], 2);
    return fits;
  }
  // Accessories, Other and custom categories: only when the equipment is named outright.
  const text = `${product.category} ${product.model}`.toLowerCase();
  for (const { key, words } of named) if (words.some((word) => text.includes(word))) fits.set(key, 2);
  return fits;
}

export const inStock = (product: StockProduct) => product.status === 'AVAILABLE' && !product.archivedAt;
/** Fixtures such as mirrors and sofas are not sold from stock. */
export const needsStock = (item: MatchItem) => Boolean(item.productId) || !facility.has(item.type);

export type StockIndex = { units: Map<string, { product: StockProduct; fits: Map<string, Fit> }> };
export const stockIndex = (products: StockProduct[]): StockIndex =>
  ({ units: new Map(products.filter(inStock).map((product) => [product.id, { product, fits: fitsOf(product) }])) });

/**
 * Chooses a product for each machine. In order of importance: stay within the budget,
 * fill as many machines as possible, use the machine that was asked for, then follow
 * the goal. Hand-picked products are kept and paid for first.
 */
export function matchStock(items: MatchItem[], stock: StockIndex, budget: number, goal: MatchGoal): Map<string, string> {
  const satang = (value: number) => Math.round(value * 100);
  const chosen = new Map<string, string>();
  const used = new Set<string>();
  let left = satang(budget);
  for (const item of items) {
    const unit = item.productLocked && item.productId && !used.has(item.productId) ? stock.units.get(item.productId) : undefined;
    if (!unit) continue;
    chosen.set(item.id, unit.product.id);
    used.add(unit.product.id);
    left -= satang(unit.product.sellingPrice);
  }
  const open = items.filter((item) => !chosen.has(item.id) && needsStock(item));
  const units = [...stock.units.values()]
    .filter(({ product }) => product.sellingPrice > 0 && !used.has(product.id))
    .map(({ product, fits }) => ({ id: product.id, price: satang(product.sellingPrice), fits }))
    .sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1));

  const itemOf = new Array<number>(units.length).fill(-1);
  const unitOf = new Array<number>(open.length).fill(-1);
  const fit = (item: number, unit: number) => units[unit].fits.get(open[item].type) ?? 0;
  /** Makes room for a unit by moving already placed units to other machines they also fit. */
  const place = (unit: number, seen: Set<number>): boolean => {
    for (const wanted of [2, 1]) for (let item = 0; item < open.length; item++) {
      if (fit(item, unit) !== wanted || seen.has(item)) continue;
      seen.add(item);
      if (unitOf[item] === -1 || place(unitOf[item], seen)) { unitOf[item] = unit; itemOf[unit] = item; return true; }
    }
    return false;
  };
  // Taking the cheapest unit that can still be placed fills the most machines for the least money.
  for (let unit = 0; unit < units.length && units[unit].price <= left; unit++)
    if (place(unit, new Set())) left -= units[unit].price;

  const move = (item: number, unit: number) => {
    const before = unitOf[item];
    itemOf[before] = -1;
    itemOf[unit] = item;
    unitOf[item] = unit;
    left += units[before].price - units[unit].price;
  };
  /** Replaces alternatives by the exact machine; with `lowest`, also anything that is dearer than needed. */
  const improve = () => {
    for (let changed = true; changed;) {
      changed = false;
      for (let item = 0; item < open.length; item++) {
        const now = unitOf[item];
        if (now === -1) continue;
        const better = units.findIndex((unit, index) => itemOf[index] === -1 && unit.price - units[now].price <= left
          && (fit(item, index) > fit(item, now) || (goal === 'lowest' && fit(item, index) === fit(item, now) && unit.price < units[now].price)));
        if (better !== -1) { move(item, better); changed = true; continue; }
        for (let other = item + 1; other < open.length; other++) {
          const theirs = unitOf[other];
          if (theirs === -1 || !fit(item, theirs) || !fit(other, now)) continue;
          if (fit(item, theirs) + fit(other, now) <= fit(item, now) + fit(other, theirs)) continue;
          unitOf[item] = theirs; unitOf[other] = now; itemOf[theirs] = item; itemOf[now] = other;
          changed = true;
          break;
        }
      }
    }
  };
  improve();
  if (goal === 'best') {
    // Raise the machine that is furthest below the usual price of its kind, one step at a time,
    // so that the money is spread instead of going into a single top model.
    const usual = new Map<string, number>();
    for (const { type } of open) if (!usual.has(type)) {
      const prices = units.filter((unit) => unit.fits.get(type)).map((unit) => unit.price);
      usual.set(type, prices[Math.floor(prices.length / 2)] ?? 1);
    }
    for (let step = 0; step < 5000; step++) {
      const order = open.map((_, item) => item).filter((item) => unitOf[item] !== -1)
        .sort((a, b) => units[unitOf[a]].price / usual.get(open[a].type)! - units[unitOf[b]].price / usual.get(open[b].type)! || a - b);
      const upgraded = order.some((item) => {
        const now = unitOf[item];
        const next = units.findIndex((unit, index) => itemOf[index] === -1 && unit.price > units[now].price
          && unit.price - units[now].price <= left && fit(item, index) >= fit(item, now));
        if (next === -1) return false;
        move(item, next);
        return true;
      });
      if (!upgraded) break;
    }
  }
  open.forEach((item, index) => { if (unitOf[index] !== -1) chosen.set(item.id, units[unitOf[index]].id); });
  return chosen;
}

/** Why a machine has no product: nothing like it, not priced yet, all in use here, or too dear. */
export type Gap = { reason: 'none' | 'used' } | { reason: 'unpriced'; count: number } | { reason: 'budget'; from: number };
export function gapOf(type: string, stock: StockIndex, used: Set<string>): Gap {
  const fitting = [...stock.units.values()].filter(({ fits }) => fits.has(type)).map(({ product }) => product);
  const free = fitting.filter((product) => product.sellingPrice > 0 && !used.has(product.id));
  if (free.length) return { reason: 'budget', from: Math.min(...free.map((product) => product.sellingPrice)) };
  const unpriced = fitting.filter((product) => !(product.sellingPrice > 0) && !used.has(product.id)).length;
  if (unpriced) return { reason: 'unpriced', count: unpriced };
  return { reason: fitting.length ? 'used' : 'none' };
}

export type Choice = { item: MatchItem; product?: StockProduct; fit?: Fit; problem?: 'gone' | 'repeated' };
/** The products chosen in a design as they stand in stock now. Only usable ones count towards the total. */
export function summarise(items: MatchItem[], products: StockProduct[], stock: StockIndex) {
  const byId = new Map(products.map((product) => [product.id, product]));
  const used = new Set<string>();
  let total = 0, matched = 0, unpriced = 0;
  const picks = items.filter(needsStock).map((item): Choice => {
    if (!item.productId) return { item };
    const product = byId.get(item.productId);
    const unit = stock.units.get(item.productId);
    if (!product || !unit) return { item, product, problem: 'gone' };
    if (used.has(product.id)) return { item, product, problem: 'repeated' };
    used.add(product.id);
    matched++;
    total += Math.round(product.sellingPrice * 100);
    if (!(product.sellingPrice > 0)) unpriced++;
    return { item, product, fit: unit.fits.get(item.type) };
  });
  return { picks, used, matched, unpriced, total: total / 100 };
}
