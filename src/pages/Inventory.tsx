import { t, localized } from '../i18n';
import { UsdPrice, ExchangeRateNote } from '../components/UsdPrice';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  Search,
  Upload,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Pencil,
  Star,
  Trash2,
  Copy,
  ExternalLink,
} from 'lucide-react';
import type {
  Product,
  ProductDetail,
  ProductInput,
  Settings,
  Customer,
  Descriptions,
} from '../../shared/schemas';
import { productStatuses } from '../../shared/schemas';
import {
  api,
  ApiError,
  useData,
  useDebounce,
  money,
  date,
  label,
  toISO,
} from '../lib';
import {
  ActivityList,
  AddLink,
  Badge,
  Empty,
  ErrorBox,
  Field,
  Header,
  Loading,
  Photo,
} from '../components/ui';
export function InventoryPage() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const [filters, setFilters] = useState({
    brand: '',
    category: params.get('category') ?? '',
    status: params.get('status') ?? '',
    condition: '',
    targetBodyPart: '',
    sort: 'newest',
  });
  const { data, error, reload } = useData<Product[]>(
    `/products?${new URLSearchParams({ q, ...filters })}`,
  );
  const { data: all, reload: reloadAll } = useData<Product[]>('/products');
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [importing, setImporting] = useState(false);
  async function importProducts(file: File | undefined) {
    if (!file) return;
    setImportError('');
    setImportNotice('');
    setImporting(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const result = await api<{ created: number }>('/products/import', {
        method: 'POST',
        body: form,
      });
      setImportNotice(
        localized(
          `${result.created} products imported from Excel.`,
          `นำเข้าสินค้าจาก Excel แล้ว ${result.created} รายการ`,
        ),
      );
      reload();
      reloadAll();
    } catch (error) {
      setImportError((error as Error).message);
    } finally {
      setImporting(false);
    }
  }
  return (
    <>
      <Header
        title={t('Equipment inventory')}
        subtitle={t('Everything on hand. Every detail in one place.')}
        action={
          <div className="header-actions">
            <a
              className="button"
              href="/downloads/Corevity-Product-Import-Example.xlsx"
              download
            >
              {t('Download Excel example')}
            </a>
            <label className={`button${importing ? ' disabled' : ''}`}>
              <Upload size={17} />
              {importing ? t('Importing…') : t('Import Excel')}
              <input
                hidden
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={importing}
                onChange={(event) => {
                  void importProducts(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </label>
            <AddLink to="/inventory/new">{t('Add equipment')}</AddLink>
          </div>
        }
      />
      {importNotice && (
        <div className="success" role="status">
          {importNotice}
        </div>
      )}
      <ErrorBox message={importError} />
      <ExchangeRateNote />
      <div className="toolbar panel">
        <label className="search">
          <Search size={18} />
          <input
            aria-label={t('Search equipment')}
            placeholder={t('Search brand, model, SKU, serial…')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="filters">
          {(['brand', 'category', 'status', 'condition', 'targetBodyPart'] as const).map((k) => (
            <select
              key={k}
              aria-label={t(
                {
                  brand: 'All brands',
                  category: 'All categories',
                  status: 'All statuses',
                  condition: 'All conditions',
                  targetBodyPart: 'All specifications',
                }[k],
              )}
              value={filters[k]}
              onChange={(e) => setFilters({ ...filters, [k]: e.target.value })}
            >
              <option value="">
                {t(
                  {
                    brand: 'All brands',
                    category: 'All categories',
                    status: 'All statuses',
                    condition: 'All conditions',
                    targetBodyPart: 'All specifications',
                  }[k],
                )}
              </option>
              {(k === 'status'
                ? [...productStatuses]
                : [...new Set(all?.map((p) => p[k]).filter(Boolean))].sort()
              ).map((v) => (
                <option key={v} value={v}>
                  {k === 'status' ? label(v) : t(v)}
                </option>
              ))}
            </select>
          ))}
          <select
            aria-label={t('Sort inventory')}
            value={filters.sort}
            onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
          >
            <option value="newest">{t('Newest first')}</option>
            <option value="brand">{t('Brand A–Z')}</option>
            <option value="price-asc">{t('Price: low to high')}</option>
            <option value="price-desc">{t('Price: high to low')}</option>
          </select>
        </div>
      </div>
      <ErrorBox message={error} />
      {!data && !error ? (
        <Loading />
      ) : data?.length ? (
        <>
          <div className="result-count">
            {localized(
              `${data.length} equipment items`,
              `สินค้า ${data.length} รายการ`,
            )}
          </div>
          <div className="panel table-wrap inventory-table">
            <table>
              <thead>
                <tr>
                  {[
                    t('Equipment'),
                    t('Specification'),
                    t('Category / Condition'),
                    t('Cost'),
                    t('Selling price'),
                    t('Status'),
                    t('Internal notes'),
                    '',
                  ].map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link
                        className="equipment-cell"
                        to={`/inventory/${p.id}`}
                      >
                        <Photo product={p} />
                        <div>
                          <strong>{p.brand}</strong>
                          <span>{p.model}</span>
                          <small>{p.sku}</small>
                        </div>
                      </Link>
                    </td>
                    <td>{p.targetBodyPart || '—'}</td>
                    <td>
                      {p.category || '—'}
                      <small>{t(p.condition) || t('Not specified')}</small>
                    </td>
                    <td>
                      {money(p.purchaseCost)}
                      <UsdPrice amount={p.purchaseCost} />
                    </td>
                    <td>
                      <strong>{money(p.sellingPrice)}</strong>
                      <UsdPrice amount={p.sellingPrice} />
                    </td>
                    <td>
                      <Badge value={p.status} />
                      {p.reservedCustomerName && (
                        <small>{p.reservedCustomerName}</small>
                      )}
                    </td>
                    <td className="inventory-note-cell">
                      <span title={p.notes}>{p.notes || '—'}</span>
                    </td>
                    <td>
                      <Link
                        className="icon-button"
                        aria-label={localized(
                          `Edit ${p.model}`,
                          `แก้ไข ${p.model}`,
                        )}
                        to={`/inventory/${p.id}`}
                      >
                        <Pencil size={18} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="inventory-cards">
            {data.map((p) => (
              <Link
                className="inventory-card"
                to={`/inventory/${p.id}`}
                key={p.id}
              >
                <Photo product={p} />
                <div>
                  <small>{p.sku}</small>
                  <h3>{p.brand}</h3>
                  <p>{p.model}</p>
                  <small>
                    {t('Specification')}: {p.targetBodyPart || '—'}
                  </small>
                  <strong>{money(p.sellingPrice)}</strong>
                  <UsdPrice amount={p.sellingPrice} />
                  <Badge value={p.status} />
                  {p.reservedCustomerName && (
                    <small>
                      {t('Reserved for')}
                      {p.reservedCustomerName}
                    </small>
                  )}
                  {p.notes && (
                    <small className="inventory-note-preview">
                      {t('Internal notes')}: {p.notes}
                    </small>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </>
      ) : (
        <Empty title={t('No equipment found')}>
          <p>
            {q
              ? t('Try a different search or filter.')
              : t('Add your first equipment item.')}
          </p>
        </Empty>
      )}
    </>
  );
}
type ProductFormValues = Omit<ProductInput, 'purchaseCost' | 'sellingPrice'> & {
  purchaseCost: string | number;
  sellingPrice: string | number;
};
const maxProductPhotoDimension = 1920;
async function compressProductPhoto(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // Some browsers cannot decode an otherwise valid image for compression.
    // Let the server validate its actual bytes and accept the original file.
    return file;
  }
  try {
    const scale = Math.min(
      1,
      maxProductPhotoDimension / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.82),
    );
    if (!compressed || (compressed.size >= file.size && scale === 1))
      return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'product-photo';
    return new File([compressed], `${baseName}.webp`, {
      type: 'image/webp',
      lastModified: file.lastModified,
    });
  } finally {
    bitmap.close();
  }
}
const blank: ProductFormValues = {
  brand: '',
  model: '',
  targetBodyPart: '',
  status: 'AVAILABLE',
  sku: '',
  category: '',
  condition: 'Good',
  serialNumber: '',
  purchaseCost: '',
  sellingPrice: '',
  location: '',
  catalogDetail: '',
  descriptionTh: '',
  descriptionEn: '',
  shortDescription: '',
  facebookCaption: '',
  notes: '',
};
const textFields = [
  ['brand', 'Brand *'],
  ['model', 'Model *'],
  ['targetBodyPart', 'Specification'],
  ['sku', 'SKU'],
  ['category', 'Category *'],
  ['serialNumber', 'Serial number'],
  ['location', 'Location'],
] as const;
const descriptions = [
  ['descriptionTh', 'Thai description'],
  ['descriptionEn', 'English description'],
  ['shortDescription', 'Short description'],
  ['facebookCaption', 'Facebook caption'],
] as const;
const ratings = [
  ['priceRating', 'Price'],
  ['designRating', 'Design'],
  ['qualityPerformanceRating', 'Quality & performance'],
] as const;
const analysisLists = [
  ['features', 'Verified features & functions'],
  ['strengths', 'Strengths'],
  ['weaknesses', 'Weaknesses / considerations'],
] as const;
type RatingValues = Partial<Record<(typeof ratings)[number][0], number | null>>;
type AnalysisValues = Partial<
  Record<(typeof analysisLists)[number][0], string[]>
>;
type RatingReasons = Partial<
  Record<'price' | 'design' | 'qualityPerformance', string>
>;
function RatingCards({
  values,
  reasons,
}: {
  values: RatingValues;
  reasons?: RatingReasons;
}) {
  return (
    <div className="rating-grid">
      {ratings.map(([key, title]) => {
        const score = values[key];
        const value =
          typeof score === 'number' && Number.isFinite(score)
            ? Math.min(10, Math.max(0, score))
            : null;
        return (
          <div className="rating-card" key={key}>
            <span>{t(title)}</span>
            <strong>{value == null ? '—' : value.toFixed(1)}</strong>
            <small>{t('out of 10')}</small>
            {reasons?.[
              key === 'priceRating'
                ? 'price'
                : key === 'designRating'
                  ? 'design'
                  : 'qualityPerformance'
            ] && (
              <p className="muted rating-reason">
                {
                  reasons[
                    key === 'priceRating'
                      ? 'price'
                      : key === 'designRating'
                        ? 'design'
                        : 'qualityPerformance'
                  ]
                }
              </p>
            )}
            <div
              className="rating-track"
              {...(value == null
                ? {}
                : {
                    role: 'meter',
                    'aria-label': t(title),
                    'aria-valuemin': 0,
                    'aria-valuemax': 10,
                    'aria-valuenow': value,
                  })}
            >
              <span style={{ width: `${(value ?? 0) * 10}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
function AnalysisLists({ values }: { values: AnalysisValues }) {
  return (
    <div className="analysis-grid">
      {analysisLists.map(([key, title]) => (
        <div className="analysis-card" key={key}>
          <h4>{t(title)}</h4>
          {values[key]?.length ? (
            <ul>
              {values[key]!.map((item, index) => (
                <li key={`${key}-${index}`}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">{t('No supported points yet.')}</p>
          )}
        </div>
      ))}
    </div>
  );
}
function AnalysisSources({
  values,
}: {
  values?: { title: string; url: string }[];
}) {
  if (!values?.length) return null;
  return (
    <div className="analysis-sources">
      <h4>{t('Sources used')}</h4>
      <ul>
        {values.map((source, index) => (
          <li key={`${source.url}-${index}`}>
            <a href={source.url} target="_blank" rel="noreferrer">
              {source.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
export function ProductForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const duplicateId = params.get('duplicate');
  const { data: nextSku, error: skuError } = useData<{ sku: string }>(
    id ? null : '/products/next-sku',
  );
  const nav = useNavigate();
  const { data: detail, error: loadError } = useData<ProductDetail>(
    id ? `/products/${id}` : null,
  );
  const {
    data: duplicateDetail,
    error: duplicateError,
  } = useData<ProductDetail>(
    !id && duplicateId ? `/products/${duplicateId}` : null,
  );
  const { data: settings } = useData<Settings>('/settings');
  const [form, setForm] = useState<ProductFormValues>(blank);
  const [categorySuggestionsOpen, setCategorySuggestionsOpen] = useState(false);
  const [activeCategorySuggestion, setActiveCategorySuggestion] = useState(-1);
  const [brandSuggestionsOpen, setBrandSuggestionsOpen] = useState(false);
  const [activeBrandSuggestion, setActiveBrandSuggestion] = useState(-1);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const categorySuggestions = (settings?.categories ?? []).filter((category) =>
    category.toLocaleLowerCase().includes(form.category.trim().toLocaleLowerCase()),
  );
  const brandSuggestions = (settings?.brands ?? []).filter((brand) =>
    brand.toLocaleLowerCase().includes(form.brand.trim().toLocaleLowerCase()),
  );
  function selectCategory(category: string) {
    setForm((current) => ({ ...current, category }));
    setCategorySuggestionsOpen(false);
    setActiveCategorySuggestion(-1);
  }
  function selectBrand(brand: string) {
    setForm((current) => ({ ...current, brand }));
    setBrandSuggestionsOpen(false);
    setActiveBrandSuggestion(-1);
  }
  useEffect(() => {
    if (id && detail) setForm(detail.product);
  }, [id, detail]);
  useEffect(() => {
    if (!id && duplicateDetail) {
      setForm({
        ...duplicateDetail.product,
        sku: '',
        serialNumber: '',
        status: 'AVAILABLE',
        notes: '',
      });
    }
  }, [id, duplicateDetail]);
  async function save(e: FormEvent, stay: boolean) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFields({});
    try {
      const p = await api<Product>(id ? `/products/${id}` : '/products', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify({
          ...form,
          sku: id ? form.sku : undefined,
          purchaseCost: Number(form.purchaseCost),
          sellingPrice: Number(form.sellingPrice),
        }),
      });
      nav(`/inventory/${p.id}${stay ? '/edit' : ''}`);
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError) setFields(e.fields);
    } finally {
      setBusy(false);
    }
  }
  if ((id && !detail) || (!id && duplicateId && !duplicateDetail))
    return (
      <>
        <ErrorBox message={loadError || duplicateError} />
        {!loadError && !duplicateError && <Loading />}
      </>
    );
  return (
    <>
      <Header
        title={
          id
            ? t('Edit equipment')
            : duplicateId
              ? t('Duplicate equipment')
              : t('Add equipment')
        }
        subtitle={t('Start with a brand and model. Add photos after saving.')}
      />
      <form onSubmit={(e) => void save(e, false)}>
        <ErrorBox message={error} />
        {duplicateId && (
          <div className="success" role="status">
            {t(
              'This copy is not saved until you save this form. Internal notes are blank.',
            )}
          </div>
        )}
        <section className="panel">
          <h2>{t('Equipment details')}</h2>
          <div className="form-grid">
            {textFields.map(([k, title]) => (
              <Field key={k} label={title} error={fields[k]}>
                {k === 'sku' && !id ? (
                  <>
                    <input
                      readOnly
                      value={nextSku?.sku ?? ''}
                      placeholder={t('Generated automatically when saved')}
                    />
                    <small>
                      {t(
                        'SKU is assigned when saved. The final number may change if another user adds a product first.',
                      )}
                    </small>
                    {skuError && (
                      <small>{t('Generated automatically when saved')}</small>
                    )}
                  </>
                ) : k === 'brand' ? (
                  <>
                    <div className="product-brand-autocomplete">
                      <input
                        id="product-brand-input"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-expanded={brandSuggestionsOpen}
                        aria-controls="product-brand-suggestions"
                        aria-activedescendant={
                          activeBrandSuggestion >= 0
                            ? `product-brand-option-${activeBrandSuggestion}`
                            : undefined
                        }
                        autoComplete="off"
                        required
                        value={form.brand}
                        placeholder={t('Search or type a brand')}
                        onFocus={() => setBrandSuggestionsOpen(true)}
                        onBlur={() => setBrandSuggestionsOpen(false)}
                        onChange={(e) => {
                          setForm({ ...form, brand: e.target.value });
                          setBrandSuggestionsOpen(true);
                          setActiveBrandSuggestion(-1);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setBrandSuggestionsOpen(false);
                            setActiveBrandSuggestion(-1);
                          } else if (e.key === 'ArrowDown' && brandSuggestions.length) {
                            e.preventDefault();
                            setBrandSuggestionsOpen(true);
                            setActiveBrandSuggestion((current) =>
                              Math.min(current + 1, brandSuggestions.length - 1),
                            );
                          } else if (e.key === 'ArrowUp' && brandSuggestions.length) {
                            e.preventDefault();
                            setActiveBrandSuggestion((current) => Math.max(current - 1, 0));
                          } else if (
                            e.key === 'Enter' &&
                            brandSuggestionsOpen &&
                            activeBrandSuggestion >= 0
                          ) {
                            e.preventDefault();
                            selectBrand(brandSuggestions[activeBrandSuggestion]);
                          }
                        }}
                      />
                      {brandSuggestionsOpen && (
                        <div
                          id="product-brand-suggestions"
                          className="product-brand-suggestions"
                          role="listbox"
                          aria-label={t('Available brands')}
                        >
                          {brandSuggestions.length ? (
                            brandSuggestions.map((brand, index) => (
                              <button
                                id={`product-brand-option-${index}`}
                                key={brand}
                                type="button"
                                role="option"
                                aria-selected={activeBrandSuggestion === index}
                                className={activeBrandSuggestion === index ? 'active' : ''}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => selectBrand(brand)}
                              >
                                {brand}
                              </button>
                            ))
                          ) : (
                            <p>{t('No matching brands')}</p>
                          )}
                        </div>
                      )}
                    </div>
                    <small>
                      <Link to="/settings">
                        {t('Manage brands in Settings')}
                      </Link>
                    </small>
                  </>
                ) : k === 'category' ? (
                  <>
                    <div className="product-category-autocomplete">
                      <input
                        id="product-category-input"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-expanded={categorySuggestionsOpen}
                        aria-controls="product-category-suggestions"
                        aria-activedescendant={
                          activeCategorySuggestion >= 0
                            ? `product-category-option-${activeCategorySuggestion}`
                            : undefined
                        }
                        autoComplete="off"
                        required
                        value={form.category}
                        placeholder={t('Search or type a category')}
                        onFocus={() => setCategorySuggestionsOpen(true)}
                        onChange={(e) => {
                          setForm({ ...form, category: e.target.value });
                          setCategorySuggestionsOpen(true);
                          setActiveCategorySuggestion(-1);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setCategorySuggestionsOpen(false);
                            setActiveCategorySuggestion(-1);
                          } else if (e.key === 'ArrowDown' && categorySuggestions.length) {
                            e.preventDefault();
                            setCategorySuggestionsOpen(true);
                            setActiveCategorySuggestion((current) =>
                              Math.min(current + 1, categorySuggestions.length - 1),
                            );
                          } else if (e.key === 'ArrowUp' && categorySuggestions.length) {
                            e.preventDefault();
                            setActiveCategorySuggestion((current) => Math.max(current - 1, 0));
                          } else if (
                            e.key === 'Enter' &&
                            categorySuggestionsOpen &&
                            activeCategorySuggestion >= 0
                          ) {
                            e.preventDefault();
                            selectCategory(categorySuggestions[activeCategorySuggestion]);
                          }
                        }}
                      />
                      {categorySuggestionsOpen && (
                        <div
                          id="product-category-suggestions"
                          className="product-category-suggestions"
                          role="listbox"
                          aria-label={t('Available categories')}
                        >
                          {categorySuggestions.length ? (
                            categorySuggestions.map((category, index) => (
                              <button
                                id={`product-category-option-${index}`}
                                key={category}
                                type="button"
                                role="option"
                                aria-selected={activeCategorySuggestion === index}
                                className={activeCategorySuggestion === index ? 'active' : ''}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => selectCategory(category)}
                              >
                                {category}
                              </button>
                            ))
                          ) : (
                            <p>{t('No matching categories')}</p>
                          )}
                        </div>
                      )}
                    </div>
                    <small>
                      <Link to="/settings">
                        {t('Manage categories in Settings')}
                      </Link>
                    </small>
                  </>
                ) : (
                  <input
                    required={k === 'model'}
                    placeholder={k === 'targetBodyPart' ? t('e.g. Bicep') : undefined}
                    value={form[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  />
                )}
              </Field>
            ))}
            <Field label={t('Condition')} error={fields.condition}>
              <select
                value={form.condition}
                onChange={(e) =>
                  setForm({ ...form, condition: e.target.value })
                }
              >
                <option value="">{t('Not specified')}</option>
                {[
                  ...new Set(
                    [
                      ...(settings?.conditions ?? [
                        'Excellent',
                        'Good',
                        'Fair',
                        'Needs Repair',
                      ]),
                      form.condition,
                    ].filter(Boolean),
                  ),
                ].map((v) => (
                  <option key={v} value={v}>
                    {t(v)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('Status *')} error={fields.status}>
              <select
                disabled={
                  !!id &&
                  !['AVAILABLE', 'NOT_AVAILABLE'].includes(
                    detail?.product.status ?? '',
                  )
                }
                value={form.status}
                onChange={(e) =>
                  setForm({
                    ...form,
                    status: e.target.value as ProductInput['status'],
                  })
                }
              >
                {(id
                  ? ['AVAILABLE', 'NOT_AVAILABLE'].includes(
                      detail?.product.status ?? '',
                    )
                    ? ['AVAILABLE', 'NOT_AVAILABLE']
                    : [form.status]
                  : ['AVAILABLE', 'NOT_AVAILABLE', 'SOLD']
                ).map((v) => (
                  <option key={v} value={v}>
                    {label(v)}
                  </option>
                ))}
              </select>
              <small>
                {t(
                  'Use the equipment detail page to reserve or sell an existing item.',
                )}
              </small>
            </Field>
            {(['purchaseCost', 'sellingPrice'] as const).map((k) => (
              <Field
                key={k}
                label={
                  k === 'purchaseCost'
                    ? t('Purchase cost (THB)')
                    : t('Selling price (THB)')
                }
                error={fields[k]}
              >
                <input
                  disabled={k === 'sellingPrice' && form.status === 'SOLD' && !!id}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                />
              </Field>
            ))}
          </div>
          <Field label={t('Internal notes')} error={fields.notes}>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </section>
        <section className="panel">
          <h2>Catalog Detail</h2>
          <p className="muted">{t('Enter catalog details manually. AI will never overwrite this text.')}</p>
          <Field label="Catalog Detail" error={fields.catalogDetail}>
            <textarea
              rows={8}
              maxLength={10000}
              value={form.catalogDetail || ''}
              disabled={busy}
              onChange={(e) => setForm({ ...form, catalogDetail: e.target.value })}
            />
          </Field>
        </section>
        <section className="panel">
          <h2>{t('Descriptions & sales copy')}</h2>
          <p className="muted">
            {t(
              'AI draft generation is available from the equipment detail page after saving.',
            )}
          </p>
          {descriptions.map(([k, title]) => (
            <Field key={k} label={title} error={fields[k]}>
              <textarea
                rows={3}
                value={form[k]}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              />
            </Field>
          ))}
        </section>
        <div className="form-actions">
          <Link className="button" to={id ? `/inventory/${id}` : '/inventory'}>
            {t('Cancel')}
          </Link>
          <button
            disabled={busy}
            type="button"
            onClick={(e) => {
              const f = e.currentTarget.form;
              if (f?.reportValidity()) void save(e, true);
            }}
          >
            {t('Save & continue editing')}
          </button>
          <button disabled={busy} className="primary">
            {busy ? t('Saving…') : t('Save equipment')}
          </button>
        </div>
      </form>
    </>
  );
}
export function ProductPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const {
    data: d,
    error: loadError,
    reload,
  } = useData<ProductDetail>(`/products/${id}`);
  const { data: financeCost } = useData<{ purchaseCost: number; allocatedProductCosts: number; totalCost: number; estimatedGrossProfit: number; estimatedGrossMargin: number | null; realizedSellingPrice: number | null; realizedGrossProfit: number | null }>(id ? `/finance/products/${id}/cost` : null);
  const { data: customers } = useData<Customer[]>('/customers');
  const { data: catalogConfig } = useData<{ publicBaseUrl: string }>(
    '/catalogs/config',
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reserve, setReserve] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [expires, setExpires] = useState('');
  const [reserveNotes, setReserveNotes] = useState('');
  const [draft, setDraft] = useState<Partial<Descriptions> | null>(null);
  const [notice, setNotice] = useState('');
  async function action(path: string, body?: unknown, method = 'POST') {
    setBusy(true);
    setError('');
    try {
      await api(path, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      reload();
      setReserve(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function generate(target: string) {
    setBusy(true);
    setGenerating(true);
    setError('');
    try {
      setDraft(
        await api(`/products/${id}/generate-description`, {
          method: 'POST',
          body: JSON.stringify({ target }),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerating(false);
      setBusy(false);
    }
  }
  async function publishProduct() {
    setBusy(true);
    setError('');
    try {
      await api(`/products/${id}/publish`, {
        method: 'POST',
        body: JSON.stringify({ showPrice: false }),
      });
      reload();
      setNotice(t('Product published to the public catalog.'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copyPublicLink() {
    if (!p.publicSlug || !catalogConfig?.publicBaseUrl) return;
    try {
      await navigator.clipboard.writeText(
        `${catalogConfig.publicBaseUrl.replace(/\/$/, '')}/catalog/products/${p.publicSlug}`,
      );
      setNotice(t('Public product link copied.'));
    } catch {
      setError(t('Could not copy the link.'));
    }
  }
  async function duplicateProduct() {
    if (!d?.product) return;
    nav(`/inventory/new?duplicate=${encodeURIComponent(d.product.id)}`);
  }
  if (!d)
    return (
      <>
        <ErrorBox message={loadError} />
        {!loadError && <Loading />}
      </>
    );
  const p = d.product;
  const hasRating = ratings.some(
    ([key]) => typeof p[key] === 'number' && Number.isFinite(p[key]),
  );
  const main = d.images.find((i) => i.isPrimary) ?? d.images[0];
  const profit = financeCost?.estimatedGrossProfit ?? p.sellingPrice - p.purchaseCost;
  async function order(imageIds: string[], primaryId: string) {
    await action(`/products/${id}/images`, { imageIds, primaryId }, 'PATCH');
  }
  return (
    <>
      <Link className="back" to="/inventory">
        <ArrowLeft size={16} /> {t('Inventory')}
      </Link>
      <Header
        eyebrow={p.sku}
        title={`${p.brand} ${p.model}`}
        subtitle={`${p.category || t('Equipment')} · ${t(p.condition) || t('Condition not specified')}`}
        action={
          <div className="header-actions">
            <Link className="button" to={`/inventory/${id}/edit`}>
              {t('Edit equipment')}
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => void duplicateProduct()}
            >
              <Copy size={15} /> {t('Duplicate equipment')}
            </button>
            <Link className="button" to={`/quotations/new?productId=${id}`}>
              {t('Create quotation')}
            </Link>
          </div>
        }
      />
      <ErrorBox message={error || loadError} />
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      <div className="detail-grid">
        <section className="panel">
          <div className="main-photo">
            {main ? (
              <a
                href={`/api/images/${main.id}`}
                target="_blank"
                rel="noreferrer"
              >
                <img
                  src={`/api/images/${main.id}`}
                  alt={`${p.brand} ${p.model}`}
                />
              </a>
            ) : (
              <Empty title={t('Add a first look')}>
                <p>
                  {t('Upload equipment photos from your phone or computer.')}
                </p>
              </Empty>
            )}
          </div>
          <div className="gallery">
            {d.images.map((img, index) => (
              <div className="gallery-item" key={img.id}>
                <a
                  href={`/api/images/${img.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <img src={`/api/images/${img.id}`} alt={img.fileName} />
                </a>
                <div>
                  <button
                    disabled={busy || index === 0}
                    aria-label={t('Move image earlier')}
                    onClick={() => {
                      const ids = d.images.map((i) => i.id);
                      [ids[index - 1], ids[index]] = [
                        ids[index],
                        ids[index - 1],
                      ];
                      void order(ids, main.id);
                    }}
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    disabled={busy || img.isPrimary}
                    title={t('Set primary photo')}
                    aria-label={t('Set primary photo')}
                    onClick={() =>
                      void order(
                        d.images.map((i) => i.id),
                        img.id,
                      )
                    }
                  >
                    <Star
                      size={14}
                      fill={img.isPrimary ? 'currentColor' : 'none'}
                    />
                  </button>
                  <button
                    disabled={busy || index === d.images.length - 1}
                    aria-label={t('Move image later')}
                    onClick={() => {
                      const ids = d.images.map((i) => i.id);
                      [ids[index + 1], ids[index]] = [
                        ids[index],
                        ids[index + 1],
                      ];
                      void order(ids, main.id);
                    }}
                  >
                    <ArrowRight size={14} />
                  </button>
                  <button
                    disabled={busy}
                    aria-label={t('Delete photo')}
                    onClick={() => {
                      if (confirm(t('Permanently delete this photo?')))
                        void action(
                          `/products/${id}/images/${img.id}`,
                          undefined,
                          'DELETE',
                        );
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <label className={`button upload-button ${busy ? 'disabled' : ''}`}>
            <Upload size={17} />
            {busy ? t('Working…') : t('Upload photos')}
            <input
              disabled={busy}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []);
                if (!files.length) return;
                setBusy(true);
                setError('');
                const form = new FormData();
                try {
                  for (const file of files)
                    form.append('files', await compressProductPhoto(file));
                  await api(`/products/${id}/images`, {
                    method: 'POST',
                    body: form,
                  });
                  reload();
                } catch (err) {
                  setError((err as Error).message);
                } finally {
                  setBusy(false);
                  e.target.value = '';
                }
              }}
            />
          </label>
          <small className="muted">
            {t('Photos are compressed automatically · up to 5 per upload')}
          </small>
        </section>
        <section className="product-summary-panel">
          <div className="product-status-row">
            <Badge value={p.status} />
          </div>
          <div className="product-price-summary">
            <span>{t('Selling price')}</span>
            <strong className="detail-price">{money(p.sellingPrice)}</strong>
            <UsdPrice amount={p.sellingPrice} />
          </div>
          <details className="product-fx-details">
            <summary>{t('Exchange rate details')}</summary>
            <ExchangeRateNote />
          </details>
          <div className="product-info-group">
            <h3>{t('Cost and profitability')}</h3>
            <div className="facts facts-financial">
              <div>
                <span>{t('Purchase cost')}</span>
                <div className="fact-value">
                  <strong>{money(p.purchaseCost)}</strong>
                  <UsdPrice amount={p.purchaseCost} />
                </div>
              </div>
              {financeCost && <>
                <div>
                  <span>{t('Allocated product costs')}</span>
                  <strong>{money(financeCost.allocatedProductCosts)}</strong>
                </div>
                <div>
                  <span>{t('Total product cost')}</span>
                  <strong>{money(financeCost.totalCost)}</strong>
                </div>
              </>}
              <div>
                <span>{t('Estimated gross profit')}</span>
                <div className="fact-value">
                  <strong>{money(profit)}</strong>
                  <UsdPrice amount={profit} />
                </div>
              </div>
              <div>
                <span>{t('Estimated margin')}</span>
                <strong>
                  {financeCost?.estimatedGrossMargin != null
                    ? `${financeCost.estimatedGrossMargin.toFixed(1)}%`
                    : p.sellingPrice
                      ? `${((profit / p.sellingPrice) * 100).toFixed(1)}%`
                      : '—'}
                </strong>
              </div>
              {financeCost?.realizedGrossProfit != null && <div>
                <span>{t('Realized gross profit')}</span>
                <strong>{money(financeCost.realizedGrossProfit)}</strong>
              </div>}
            </div>
          </div>
          <div className="product-info-group">
            <h3>{t('Equipment details')}</h3>
            <div className="facts facts-details">
              <div>
                <span>{t('Specification')}</span>
                <strong>{p.targetBodyPart || t('Not set')}</strong>
              </div>
              <div>
                <span>{t('Location')}</span>
                <strong>{p.location || t('Not set')}</strong>
              </div>
              <div>
                <span>{t('Serial number')}</span>
                <strong>{p.serialNumber || t('Not set')}</strong>
              </div>
            </div>
          </div>
          <div className="product-actions">
            <h3>{t('Inventory actions')}</h3>
            {d.reservation && (
            <div className="reservation">
              <strong>
                {t('Reserved for')}
                {d.reservation.customerName}
              </strong>
              <small>
                {t('Since')}
                {date(d.reservation.reservedAt)}
              </small>
              <small>
                {t('Expires:')}
                {date(d.reservation.expiresAt)}
              </small>
              {d.reservation.notes && <p>{d.reservation.notes}</p>}
            </div>
          )}
            <div className="stack">
              {p.status === 'AVAILABLE' && (
                <button disabled={busy} onClick={() => setReserve(!reserve)}>
                  {t('Reserve for a customer')}
                </button>
              )}
              {p.status === 'RESERVED' && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          'Release this reservation and make the equipment available?',
                        ),
                      )
                    )
                      void action(`/products/${id}/release-reservation`);
                  }}
                >
                  {t('Release reservation')}
                </button>
              )}
              {(p.status === 'AVAILABLE' || p.status === 'RESERVED') && (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          'Mark this equipment as sold? This cannot be undone in the app.',
                        ),
                      )
                    )
                      void action(`/products/${id}/mark-sold`);
                  }}
                >
                  {t('Mark as sold')}
                </button>
              )}
            </div>
          {reserve && (
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                void action(`/products/${id}/reserve`, {
                  customerId,
                  expiresAt: toISO(expires),
                  notes: reserveNotes,
                });
              }}
            >
              <Field label={t('Customer')}>
                <select
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  <option value="">{t('Choose customer')}</option>
                  {customers?.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('Expires (optional)')}>
                <input
                  type="datetime-local"
                  value={expires}
                  onChange={(e) => setExpires(e.target.value)}
                />
              </Field>
              <Field label={t('Reservation notes')}>
                <textarea
                  value={reserveNotes}
                  onChange={(e) => setReserveNotes(e.target.value)}
                />
              </Field>
              <button className="primary" disabled={busy}>
                {t('Confirm reservation')}
              </button>
            </form>
          )}
          </div>
        </section>
      </div>
      <section className="panel catalog-publish-panel">
        <div className="section-heading">
          <div>
            <h2>{t('Public catalog')}</h2>
            <p className="muted">
              {t('All non-archived products appear publicly by category. Prices are hidden.')}
            </p>
          </div>
        </div>
        <div className="catalog-publish-controls">
          {p.isPublished && p.publicSlug ? (
            <div className="catalog-publish-status">
              <span className="catalog-status-dot" />
              <span>{t('Published')}</span>
              <a
                className="text-link"
                href={`${catalogConfig?.publicBaseUrl.replace(/\/$/, '')}/catalog/products/${p.publicSlug}`}
                target="_blank"
                rel="noreferrer"
              >
                {t('Preview')}
                <ExternalLink size={14} />
              </a>
            </div>
          ) : (
            <span className="muted">{t('This product is private.')}</span>
          )}
          <div className="catalog-publish-actions">
          <div className="button-row">
          <button className="primary" type="button" disabled={busy} onClick={() => void publishProduct()}>
            {busy ? t('Working…') : p.isPublished ? t('Save catalog settings') : t('Publish to catalog')}
          </button>
          {p.isPublished && (
            <>
              <button type="button" disabled={!catalogConfig?.publicBaseUrl} onClick={() => void copyPublicLink()}>
                <Copy size={15} /> {t('Copy public link')}
              </button>
              <button type="button" disabled={busy} onClick={() => void action(`/products/${id}/unpublish`)}>
                {t('Unpublish')}
              </button>
            </>
          )}
          </div>
          </div>
        </div>
      </section>
      <section className="panel">
        <div className="section-heading">
          <h2>Catalog Detail</h2>
          <Link className="button" to={`/inventory/${id}/edit`}>{t('Edit equipment')}</Link>
        </div>
        <p className="description" style={{ whiteSpace: 'pre-wrap' }}>{p.catalogDetail || t('No catalog detail yet.')}</p>
      </section>
      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>{t('Descriptions & sales copy')}</h2>
            <p className="muted">
              {t("Generate a draft, review it, and save when you're ready.")}
            </p>
          </div>
          <Sparkles size={22} />
        </div>
        <div className="button-row">
          <button disabled={busy} onClick={() => void generate('all')}>
            <Sparkles size={16} />
            {t('Generate all')}
          </button>
          {descriptions.map(([key, title]) => (
            <button
              disabled={busy}
              key={key}
              onClick={() => void generate(key)}
            >
              {t('Generate')}
              {t(title)}
            </button>
          ))}
        </div>
        {generating && (
          <div className="ai-generating" role="status" aria-live="polite">
            <span className="ai-generating-spinner" aria-hidden="true" />
            <span>{t('Generating product description…')}</span>
            <span className="ai-generating-dots" aria-hidden="true">
              …
            </span>
          </div>
        )}
        {draft && (
          <div className="ai-draft">
            <h3>{t('Review AI draft')}</h3>
            <p>
              {t(
                'Check accuracy before saving. Existing saved text is unchanged.',
              )}
            </p>
            <h4>{t('AI rating')}</h4>
            <RatingCards values={draft} reasons={draft.ratingReasons} />
            {analysisLists.map(([key, title]) => (
              <Field label={title} key={key}>
                <textarea
                  rows={4}
                  value={(draft[key] ?? []).join('\n')}
                  placeholder={t('One point per line')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      [key]: e.target.value
                        .split('\n')
                        .map((item) => item.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </Field>
            ))}
            <AnalysisSources values={draft.analysisSources} />
            {descriptions
              .filter(([key]) => draft[key] !== undefined)
              .map(([key, title]) => (
                <Field label={title} key={key}>
                  <textarea
                    rows={4}
                    value={draft[key] ?? ''}
                    onChange={(e) =>
                      setDraft({ ...draft, [key]: e.target.value })
                    }
                  />
                </Field>
              ))}
            <div className="button-row">
              <button
                disabled={busy}
                className="primary"
                onClick={async () => {
                  if (
                    !confirm(
                      t(
                        'Save this draft? It will replace the matching saved descriptions.',
                      ),
                    )
                  )
                    return;
                  setBusy(true);
                  try {
                    await api(`/products/${id}`, {
                      method: 'PATCH',
                      body: JSON.stringify(draft),
                    });
                    setDraft(null);
                    setNotice(t('Descriptions saved.'));
                    reload();
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t('Save reviewed draft')}
              </button>
              <button disabled={busy} onClick={() => void generate('all')}>
                {t('Regenerate')}
              </button>
              <button onClick={() => setDraft(null)}>
                {t('Discard draft')}
              </button>
            </div>
          </div>
        )}
        <div className="product-ratings">
          <div className="section-heading">
            <div className="product-ai-title">
              <span className="product-ai-icon"><Sparkles size={18} /></span>
              <div>
              <h3>{t('AI rating')}</h3>
              <p className="muted">
                {t(
                  hasRating
                    ? 'AI scores are estimates based on the saved product details.'
                    : 'No AI rating yet. Generate a description to create scores.',
                )}
              </p>
              </div>
            </div>
          </div>
          <RatingCards values={p} reasons={p.ratingReasons} />
          <AnalysisLists values={p} />
          <AnalysisSources values={p.analysisSources} />
        </div>
        {descriptions.map(([key, title]) => (
          <div className="description" key={key}>
            <div className="section-heading">
              <h3>{t(title)}</h3>
              {p[key] && (
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(p[key]);
                      setNotice(
                        localized(`${title} copied.`, `คัดลอก${t(title)}แล้ว`),
                      );
                    } catch {
                      setError(
                        t(
                          'Copy is unavailable. Select and copy the text manually.',
                        ),
                      );
                    }
                  }}
                >
                  {t('Copy')}
                </button>
              )}
            </div>
            <p>{p[key] || t('No description yet.')}</p>
          </div>
        ))}
      </section>
      <section className="panel">
        <h2>{t('Internal notes')}</h2>
        <p className="preserve">{p.notes || t('No notes yet.')}</p>
      </section>
      <ActivityList items={d.activities} />
      <button
        className="danger"
        disabled={busy}
        onClick={async () => {
          if (
            !confirm(
              t(
                'Archive this equipment? It will be hidden from inventory, with its history retained.',
              ),
            )
          )
            return;
          setBusy(true);
          try {
            await api(`/products/${id}`, { method: 'DELETE' });
            nav('/inventory');
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {t('Archive equipment')}
      </button>
    </>
  );
}
