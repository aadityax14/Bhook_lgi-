import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, Eye, EyeOff, Loader2, Plus, RotateCcw, Save, Trash2, Upload,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../../services/api';
import { compressPhoto } from '../../utils/images';
import {
  DEFAULT_CATEGORY_CIRCLES,
  KNOWN_CATEGORIES,
  emojiFor,
  withCircleDefaults,
} from '../../data/categoryCircles';

const MAX_CIRCLES = 12;

/*
 * Admin → Banners → "Food circles"
 * The round photos under the search bar on the customer home screen.
 * Add / delete / reorder circles; for each: photo, name, which
 * products it shows, visible or hidden. Then Save.
 * No photo uploaded → a product photo from that category is used.
 */
export default function CategoryCirclesManager() {
  const [circles, setCircles] = useState(DEFAULT_CATEGORY_CIRCLES);
  const [productCategories, setProductCategories] = useState([]);
  const [message, setMessage] = useState('');
  const [uploadingId, setUploadingId] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRefs = useRef({});

  useEffect(() => {
    api.getCategoryCircles()
      .then((res) => setCircles(withCircleDefaults(res.data)))
      .catch(() => setMessage('Could not load the saved circles. Showing the defaults.'));

    // Categories already used by products can be chosen too
    api.getProducts('all', '')
      .then((res) => {
        const ids = (res.data || [])
          .map((p) => String(p.categoryId || '').toLowerCase())
          .filter((id) => id && id !== 'zuxu');
        setProductCategories([...new Set(ids)]);
      })
      .catch(() => {});
  }, []);

  const categoryOptions = useMemo(() => {
    const known = new Map(KNOWN_CATEGORIES.map((c) => [c.id, c.label]));
    for (const id of productCategories) {
      if (!known.has(id)) known.set(id, id.charAt(0).toUpperCase() + id.slice(1));
    }
    // Keep categories of saved circles selectable even if unusual
    for (const c of circles) {
      if (!known.has(c.category)) known.set(c.category, c.category);
    }
    return [...known.entries()].map(([id, label]) => ({ id, label }));
  }, [productCategories, circles]);

  const showMessage = (text) => {
    setMessage(text);
    window.setTimeout(() => setMessage(''), 3500);
  };

  const update = (id, fields) =>
    setCircles((list) => list.map((c) => (c.id === id ? { ...c, ...fields } : c)));

  const move = (index, to) =>
    setCircles((list) => {
      if (to < 0 || to >= list.length) return list;
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(to, 0, item);
      return next;
    });

  const addCircle = () => {
    if (circles.length >= MAX_CIRCLES) {
      showMessage(`You can have at most ${MAX_CIRCLES} circles.`);
      return;
    }
    const id = `circle-${Date.now().toString(36)}`;
    setCircles((list) => [
      ...list,
      { id, label: 'New', category: 'snacks', icon: emojiFor('snacks'), image: '', enabled: true },
    ]);
    showMessage('Circle added at the end. Pick its photo, name and products, then Save.');
  };

  const deleteCircle = (circle) => {
    if (circles.length <= 1) {
      showMessage('Keep at least one circle.');
      return;
    }
    if (!window.confirm(`Delete the "${circle.label}" circle?`)) return;
    setCircles((list) => list.filter((c) => c.id !== circle.id));
  };

  const uploadPhoto = async (id, event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setUploadingId(id);
      // A small photo is plenty for a circle
      const image = await compressPhoto(file, { maxDimension: 600, quality: 0.82 });
      const res = await api.uploadBannerImage(image);
      update(id, { image: res.data.url });
      showMessage('Photo added. Click Save to show it to customers.');
    } catch (error) {
      showMessage(error.message || 'Photo upload failed.');
    } finally {
      setUploadingId('');
    }
  };

  const save = async () => {
    if (circles.some((c) => !c.label.trim())) {
      showMessage('Every circle needs a name.');
      return;
    }
    try {
      setSaving(true);
      const res = await api.saveCategoryCircles(
        circles.map(({ id, label, category, icon, image, enabled }) => ({
          id, label: label.trim(), category, icon, image, enabled,
        }))
      );
      setCircles(withCircleDefaults(res.data));
      showMessage('Saved ✓ Customers now see these circles.');
    } catch (error) {
      showMessage(error.message || 'Could not save the circles.');
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    if (!window.confirm('Go back to the default circles (All, Bhel, Maggie, Snacks, Chaat) with automatic photos?')) return;
    try {
      await api.resetCategoryCircles();
      setCircles(DEFAULT_CATEGORY_CIRCLES);
      showMessage('Back to the defaults.');
    } catch (error) {
      showMessage(error.message || 'Could not reset.');
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">Food circles (home screen)</h2>
          <p className="mt-1 text-sm text-gray-500">
            The round photos under the search bar. Add, delete or reorder them. Without a photo, a
            product photo from that category is used.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={addCircle} disabled={circles.length >= MAX_CIRCLES}
            className="flex items-center gap-2 rounded-xl border-2 border-dashed border-gray-300 px-4 py-2 text-sm font-bold hover:border-yellow-500 disabled:opacity-40">
            <Plus size={16} /> Add circle
          </button>
          <button type="button" onClick={reset}
            className="flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold hover:bg-gray-50">
            <RotateCcw size={16} /> Reset
          </button>
          <button type="button" onClick={save} disabled={saving || Boolean(uploadingId)}
            className="flex items-center gap-2 rounded-xl bg-black px-4 py-2 text-sm font-bold text-white hover:bg-gray-800 disabled:opacity-50">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl bg-green-50 p-3 text-sm font-bold text-green-700">{message}</div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {circles.map((circle, index) => {
          const photo = circle.image ? resolveMediaUrl(circle.image) || circle.image : '';
          const busy = uploadingId === circle.id;

          return (
            <div
              key={circle.id}
              className={`rounded-2xl border bg-white p-4 flex gap-4 ${circle.enabled ? '' : 'opacity-60'}`}
            >
              {/* Preview + position */}
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <span className="flex h-[64px] w-[64px] items-center justify-center overflow-hidden rounded-full bg-brand-yellowLight shadow-soft">
                  {photo ? (
                    <img src={photo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-3xl">{circle.icon}</span>
                  )}
                </span>
                <span className="text-xs font-bold text-gray-700 max-w-[72px] truncate">{circle.label || '—'}</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0}
                    className="w-7 h-7 rounded-lg border flex items-center justify-center disabled:opacity-30"
                    aria-label={`Move ${circle.label} left`} title="Move left">
                    <ArrowUp size={13} className="-rotate-90" />
                  </button>
                  <button type="button" onClick={() => move(index, index + 1)} disabled={index === circles.length - 1}
                    className="w-7 h-7 rounded-lg border flex items-center justify-center disabled:opacity-30"
                    aria-label={`Move ${circle.label} right`} title="Move right">
                    <ArrowDown size={13} className="-rotate-90" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <input
                  value={circle.label}
                  maxLength={20}
                  onChange={(e) => update(circle.id, { label: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 text-sm font-bold outline-none focus:border-yellow-500"
                  placeholder="Name (e.g. Momos)"
                  aria-label="Circle name"
                />

                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold text-gray-500">Shows</span>
                  <select
                    value={circle.category}
                    onChange={(e) => update(circle.id, { category: e.target.value, icon: emojiFor(e.target.value) })}
                    className="w-full rounded-xl border bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-yellow-500"
                  >
                    {categoryOptions.map((option) => (
                      <option key={option.id} value={option.id}>{option.label}</option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-wrap gap-1.5">
                  <input
                    ref={(el) => { fileRefs.current[circle.id] = el; }}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => uploadPhoto(circle.id, e)}
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileRefs.current[circle.id]?.click()}
                    className="flex items-center gap-1.5 rounded-lg border bg-white px-2.5 py-1.5 text-xs font-bold hover:bg-gray-100 disabled:opacity-50"
                  >
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                    {busy ? 'Uploading…' : photo ? 'Change photo' : 'Upload photo'}
                  </button>

                  {photo && (
                    <button
                      type="button"
                      onClick={() => update(circle.id, { image: '' })}
                      className="rounded-lg border px-2.5 py-1.5 text-xs font-bold text-gray-600 hover:bg-gray-50"
                    >
                      Remove photo
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => update(circle.id, { enabled: !circle.enabled })}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                      circle.enabled ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {circle.enabled ? <Eye size={13} /> : <EyeOff size={13} />}
                    {circle.enabled ? 'Visible' : 'Hidden'}
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteCircle(circle)}
                    className="flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="rounded-xl bg-yellow-50 p-3 text-xs text-yellow-800">
        A circle shows the products whose category matches “Shows”. To fill a new circle (e.g. Momos),
        give products that category when you add them.
      </p>
    </section>
  );
}
