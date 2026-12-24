import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, PackageSearch, X } from 'lucide-react';
import { api, money } from '../lib';
import { localized } from '../i18n';
import type { Product } from '../../shared/schemas';
import type { SpaceLayout, SpaceLayoutItem } from '../../shared/space-layouts';
import { fitsOf, gapOf, inStock, matchStock, stockIndex, summarise, type MatchGoal, type Choice } from '../../shared/space-match';

const productName = (product: Choice['product']) =>
  product ? [product.brand, product.model, product.targetBodyPart].filter((part) => part && part !== '.').join(' ') : '';
const readBudget = (text: string) => {
  const value = Math.round(Number(text.replace(/[^\d.]/g, '')) * 100) / 100;
  return Number.isFinite(value) && value > 0 ? Math.min(value, 1_000_000_000) : null;
};

function withProduct({ productId: _product, productLocked: _locked, ...item }: SpaceLayoutItem, productId?: string, locked = false): SpaceLayoutItem {
  return { ...item, ...(productId ? { productId } : {}), ...(productId && locked ? { productLocked: true as const } : {}) };
}

/** Budget of a design, and the products in stock offered for its machines. */
export function SpaceBudgetPanel({ design, products, typeName, selectedId, onBudget, onItems, onStock, onShow }: {
  design: SpaceLayout;
  products?: Product[];
  typeName: (key: string) => string;
  selectedId: string | null;
  onBudget: (budget: number | null) => void;
  /** Changes every machine on every floor. */
  onItems: (change: (item: SpaceLayoutItem, floorId: string) => SpaceLayoutItem) => void;
  /** Reads the stock list again. */
  onStock: () => void;
  onShow: (floorId: string, itemId: string) => void;
}) {
  const [goal, setGoal] = useState<MatchGoal>('best');
  /** What is being typed; when the field is left it shows the saved budget again. */
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const stock = useMemo(() => stockIndex(products ?? []), [products]);
  // Machine ids are only unique on their own floor.
  const machines = useMemo(() => design.floors.flatMap((floor) => floor.items.map((item) => ({ ...item, id: `${floor.id}/${item.id}`, floor, itemId: item.id }))), [design.floors]);
  const machineById = useMemo(() => new Map(machines.map((machine) => [machine.id, machine])), [machines]);
  const { picks, used, matched, unpriced, total } = useMemo(() => summarise(machines, products ?? [], stock), [machines, products, stock]);
  const groups = useMemo(() => {
    const byType = new Map<string, Choice[]>();
    picks.forEach((pick) => byType.set(pick.item.type, [...(byType.get(pick.item.type) ?? []), pick]));
    return [...byType];
  }, [picks]);

  const { budget } = design;
  const left = (budget ?? 0) - total;
  const over = budget !== null && left < 0;
  const chosen = picks.some((pick) => pick.item.productId);


  const run = async () => {
    if (!budget) return;
    setBusy(true); setError(''); setEditing(null);
    try {
      // Always match against the stock as it is now.
      const fresh = stockIndex(await api<Product[]>('/products'));
      const choices = matchStock(machines, fresh, budget, goal);
      onItems((item, floorId) => {
        const productId = choices.get(`${floorId}/${item.id}`);
        return withProduct(item, productId, Boolean(item.productLocked) && item.productId === productId);
      });
      onStock();
    } catch (reason) { setError((reason as Error).message); }
    setBusy(false);
  };
  const choose = (id: string, productId: string) => {
    onItems((item, floorId) => (`${floorId}/${item.id}` === id ? withProduct(item, productId || undefined, true) : item));
    setEditing(null);
  };
  const clear = () => { onItems((item) => withProduct(item)); setEditing(null); };

  const gapText = (type: string) => {
    const gap = gapOf(type, stock, used);
    if (gap.reason === 'budget') return localized(`Not in the plan yet · in stock from ${money(gap.from)}`, `ยังไม่ได้เลือก · ในสต็อกเริ่มที่ ${money(gap.from)}`);
    if (gap.reason === 'unpriced') return localized(`${gap.count} in stock without a price`, `มีในสต็อก ${gap.count} เครื่อง แต่ยังไม่ตั้งราคา`);
    if (gap.reason === 'used') return localized('All units in stock are already used in this design', 'ของในสต็อกถูกใช้ในแบบนี้ครบแล้ว');
    return localized('Nothing like this in stock', 'ไม่มีเครื่องแบบนี้ในสต็อก');
  };
  /** Free products for one machine: what fits first, then the rest of the stock. */
  const options = (pick: Choice) => {
    const free = (products ?? []).filter((product) => inStock(product) && (!used.has(product.id) || product.id === pick.item.productId));
    const fitting = free.flatMap((product) => { const fit = fitsOf(product).get(pick.item.type); return fit ? [{ product, fit }] : []; })
      .sort((a, b) => b.fit - a.fit || a.product.sellingPrice - b.product.sellingPrice);
    const known = new Set(fitting.map(({ product }) => product.id));
    return { fitting: fitting.map(({ product }) => product), rest: free.filter((product) => !known.has(product.id)) };
  };
  const option = (product: Product) => (
    <option key={product.id} value={product.id}>
      {productName(product)} · {product.sellingPrice > 0 ? money(product.sellingPrice) : localized('no price', 'ยังไม่ตั้งราคา')} · {product.sku}
    </option>
  );

  return (
    <section className="panel space-card space-budget">
      <h2>{localized('Budget and stock', 'งบประมาณและสินค้าในสต็อก')}</h2>
      <div className="space-budget-form">
        <label className="field"><span>{localized('Equipment budget (THB)', 'งบค่าเครื่อง (บาท)')}</span>
          <input inputMode="decimal" autoComplete="off" placeholder={localized('e.g. 1,500,000', 'เช่น 1,500,000')}
            value={typed ?? (budget === null ? '' : budget.toLocaleString('en-US', { maximumFractionDigits: 2 }))}
            onChange={(event) => { setTyped(event.target.value); onBudget(readBudget(event.target.value)); }}
            onBlur={() => setTyped(null)}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
        <div className="space-budget-goal" role="group" aria-label={localized('Choose by', 'วิธีเลือก')}>
          {([['best', localized('Best within budget', 'ดีที่สุดในงบ')], ['lowest', localized('Lowest price', 'ประหยัดที่สุด')]] as const).map(([key, text]) => (
            <button key={key} type="button" aria-pressed={goal === key} onClick={() => setGoal(key)}>{text}</button>
          ))}
        </div>
        <button type="button" className="primary" disabled={busy || !budget || !products || !picks.length} onClick={() => void run()}>
          <PackageSearch size={16} />{busy ? localized('Matching…', 'กำลังจับคู่…') : localized('Match with stock', 'จับคู่สินค้าในสต็อก')}
        </button>
      </div>
      {error && <p className="space-warning overlap" role="alert">{error}</p>}
      {!budget && <p className="space-muted">{localized('Enter a budget, then match the machines on the plan with products in stock.', 'กรอกงบ แล้วกดจับคู่เพื่อเลือกสินค้าในสต็อกให้เครื่องที่วางไว้ในแบบ')}</p>}

      {(budget !== null || chosen) && picks.length > 0 && (
        <>
          <dl className="space-budget-totals">
            <div className="key"><dt>{localized('Selected products', 'รวมสินค้าที่เลือก')}</dt><dd>{money(total)}</dd></div>
            {budget !== null && <div className={over ? 'over' : ''}><dt>{over ? localized('Over budget', 'เกินงบ') : localized('Left', 'งบคงเหลือ')}</dt><dd>{money(Math.abs(left))}</dd></div>}
            <div><dt>{localized('Machines matched', 'จับคู่ได้')}</dt><dd>{matched}/{picks.length}</dd></div>
          </dl>
          {budget !== null && (
            <div className={`space-budget-bar${over ? ' over' : ''}`} role="img" aria-label={localized(`${Math.round((total / budget) * 100)}% of the budget`, `ใช้ไป ${Math.round((total / budget) * 100)}% ของงบ`)}>
              <i style={{ width: `${Math.min(100, (total / budget) * 100)}%` }} />
            </div>
          )}
          {unpriced > 0 && <p className="space-warning cramped">{localized(`${unpriced} chosen product(s) have no price yet, so the total is not complete.`, `สินค้าที่เลือก ${unpriced} รายการยังไม่ตั้งราคา ยอดรวมจึงยังไม่ครบ`)}</p>}
        </>
      )}

      {chosen && (
        <>
          <div className="space-budget-list">
            {groups.map(([type, list]) => (
              <div key={type} className="space-budget-group">
                <h3>{typeName(type)} <small>{list.filter((pick) => pick.product && !pick.problem).length}/{list.length}</small></h3>
                {list.map((pick) => {
                  const machine = machineById.get(pick.item.id)!;
                  const product = pick.product as Product | undefined;
                  const good = product && !pick.problem;
                  const choices = editing === pick.item.id ? options(pick) : null;
                  return (
                    <article key={pick.item.id} className={`space-budget-row${machine.itemId === selectedId ? ' selected' : ''}`}>
                      <button type="button" className="space-budget-main" title={localized('Show on the plan', 'ดูตำแหน่งบนผัง')} onClick={() => onShow(machine.floor.id, machine.itemId)}>
                        {good && product.primaryImageId ? <img src={`/api/images/${product.primaryImageId}`} alt="" loading="lazy" /> : <i aria-hidden="true" />}
                        <span>
                          <strong>{product ? productName(product) : localized('No product', 'ยังไม่มีสินค้า')}</strong>
                          <small>
                            {pick.problem === 'gone' ? localized('No longer available. Match again.', 'ไม่พร้อมขายแล้ว กดจับคู่ใหม่')
                              : pick.problem === 'repeated' ? localized('Already used for another machine', 'ถูกใช้กับเครื่องอื่นในแบบแล้ว')
                                : product ? product.sku : gapText(type)}
                            {design.floors.length > 1 && ` · ${machine.floor.name}`}
                          </small>
                        </span>
                      </button>
                      <span className="space-budget-side">
                        {pick.problem && <b className="tag bad">{localized('Not counted', 'ไม่นับราคา')}</b>}
                        {good && pick.fit !== 2 && <b className="tag near">{localized('Close, please check', 'ใกล้เคียง ควรเช็ก')}</b>}
                        {good && pick.item.productLocked && <b className="tag" title={localized('Picked by hand: matching again keeps it', 'เลือกเอง จับคู่ใหม่จะไม่เปลี่ยน')}><Lock size={11} />{localized('Picked', 'เลือกเอง')}</b>}
                        {good && <strong>{product.sellingPrice > 0 ? money(product.sellingPrice) : localized('No price', 'ยังไม่ตั้งราคา')}</strong>}
                        <button type="button" onClick={() => setEditing(choices ? null : pick.item.id)}>{choices ? localized('Close', 'ปิด') : product ? localized('Change', 'เปลี่ยน') : localized('Pick', 'เลือกเอง')}</button>
                      </span>
                      {choices && (
                        <div className="space-budget-pick">
                          <select autoFocus aria-label={localized('Product', 'สินค้า')} value={good ? product.id : ''} onChange={(event) => choose(pick.item.id, event.target.value)}>
                            <option value="">{localized('No product', 'ไม่เลือกสินค้า')}</option>
                            {choices.fitting.length > 0 && <optgroup label={localized('Fits this machine', 'ตรงหรือใกล้เคียง')}>{choices.fitting.map(option)}</optgroup>}
                            {choices.rest.length > 0 && <optgroup label={localized('Other stock', 'สินค้าอื่นในสต็อก')}>{choices.rest.map(option)}</optgroup>}
                          </select>
                          {product && <Link to={`/inventory/${product.id}`}>{localized('Open product', 'เปิดหน้าสินค้า')}</Link>}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="space-budget-foot">
            <small className="space-muted">{localized('Prices are the current selling prices, without delivery or installation. Products are not reserved.', 'ใช้ราคาขายปัจจุบันในสต็อก ยังไม่รวมค่าขนส่งและติดตั้ง และยังไม่ได้จองสินค้า')}</small>
            <button type="button" onClick={clear}><X size={15} />{localized('Clear products', 'ล้างสินค้าที่เลือก')}</button>
          </div>
        </>
      )}
    </section>
  );
}
