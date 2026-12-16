import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { api, useData } from '../lib';
import { t } from '../i18n';
import { ErrorBox, Loading } from './ui';
import { signatureMaxLength } from '../../shared/signature';

const width = 600;
const height = 200;

/** The drawing without its empty margins, so it prints at a readable size. */
function trimmedPng(canvas: HTMLCanvasElement) {
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  let left = canvas.width, top = canvas.height, right = -1, bottom = -1;
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4;
      // Transparent and near-white pixels are background (uploaded photos of paper).
      if (data[i + 3] > 20 && data[i] + data[i + 1] + data[i + 2] < 690) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  if (right < 0) return '';
  const pad = 6;
  const out = document.createElement('canvas');
  out.width = right - left + 1 + pad * 2;
  out.height = bottom - top + 1 + pad * 2;
  out.getContext('2d')!.drawImage(canvas, left - pad, top - pad, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

/** The signed-in person draws or uploads their own signature. */
export function MySignature() {
  const { data, error: loadError, reload } = useData<{ signature: string }>('/salespeople/me/signature');
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const context = () => canvas.current!.getContext('2d')!;
  const clear = () => context().clearRect(0, 0, width, height);
  const show = (source: string) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(width / image.width, height / image.height, 1);
      clear();
      context().drawImage(image, (width - image.width * scale) / 2, (height - image.height * scale) / 2, image.width * scale, image.height * scale);
    };
    image.onerror = () => setError(t('Unable to read that image.'));
    image.src = source;
  };
  useEffect(() => {
    if (data?.signature && canvas.current) show(data.signature);
    // Draw the saved signature once it has loaded.
  }, [data]);
  if (loadError) return <ErrorBox message={loadError} />;
  if (!data) return <Loading />;
  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * width, ((e.clientY - box.top) / box.height) * height] as const;
  };
  const start = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const pen = context();
    pen.lineWidth = 3.5;
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    pen.strokeStyle = '#14213d';
    const [x, y] = point(e);
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + 0.1, y);
    pen.stroke();
    setDirty(true);
    setMessage('');
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const [x, y] = point(e);
    context().lineTo(x, y);
    context().stroke();
  };
  async function save(signature: string) {
    setError('');
    setMessage('');
    if (signature.length > signatureMaxLength) {
      setError(t('The signature image is too large.'));
      return;
    }
    setBusy(true);
    try {
      await api('/salespeople/me/signature', { method: 'PUT', body: JSON.stringify({ signature }) });
      setDirty(false);
      setMessage(t('Saved.'));
      reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel my-signature">
      <h2>{t('My signature')}</h2>
      <p className="muted">{t('Draw with a mouse or finger, or upload an image. It prints on the quotations and invoices you create.')}</p>
      {error && <ErrorBox message={error} />}
      {message && <p className="success-note">{message}</p>}
      <canvas
        ref={canvas}
        width={width}
        height={height}
        aria-label={t('My signature')}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={() => { drawing.current = false; }}
        onPointerCancel={() => { drawing.current = false; }}
      />
      <div className="button-row">
        <button type="button" className="primary" disabled={busy || !dirty} onClick={() => void save(trimmedPng(canvas.current!))}>
          {busy ? t('Saving…') : t('Save signature')}
        </button>
        <button type="button" disabled={busy} onClick={() => { clear(); setDirty(false); setMessage(''); }}>{t('Clear')}</button>
        <label className="button">
          {t('Upload image')}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              setError('');
              setMessage('');
              const reader = new FileReader();
              reader.onload = () => { show(String(reader.result)); setDirty(true); };
              reader.readAsDataURL(file);
            }}
          />
        </label>
        {data.signature && (
          <button type="button" className="danger" disabled={busy} onClick={() => { if (window.confirm(t('Remove your signature?'))) { clear(); void save(''); } }}>
            {t('Remove signature')}
          </button>
        )}
      </div>
    </section>
  );
}
