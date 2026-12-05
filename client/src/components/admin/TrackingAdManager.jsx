import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, CalendarDays, Eye, EyeOff, Loader2, Plus, RotateCcw, Save, Trash2, Upload,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../../services/api';
import { compressPhoto } from '../../utils/images';
import {
  DEFAULT_TRACKING_SLIDES,
  PROMO_ACTIONS,
  PROMO_THEMES,
  isSlideLive,
  normalizeTrackingSlides,
} from '../../data/trackingAd';

const MAX_SLIDES = 8;

/*
 * Admin → Banners → "Track Order Promos"
 * The promo carousel at the top of the customer's order-tracking page.
 * Add / delete / reorder slides. Each slide: theme, photo, badge,
 * title, text, button + what it opens, optional last day, visible.
 */
export default function TrackingAdManager() {
  const [slides, setSlides] = useState(DEFAULT_TRACKING_SLIDES);
  const [message, setMessage] = useState('');
  const [uploadingId, setUploadingId] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRefs = useRef({});

  useEffect(() => {
    api.getTrackingAd()
      .then((res) => setSlides(normalizeTrackingSlides(res.data)))
      .catch(() => setMessage('Could not load the saved slides. Showing the defaults.'));
  }, []);

  const showMessage = (text) => {
    setMessage(text);
    window.setTimeout(() => setMessage(''), 4000);
  };

  const update = (id, fields) =>
    setSlides((list) => list.map((s) => (s.id === id ? { ...s, ...fields } : s)));

  const move = (index, to) =>
    setSlides((list) => {
      if (to < 0 || to >= list.length) return list;
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(to, 0, item);
      return next;
    });

  const addSlide = () => {
    if (slides.length >= MAX_SLIDES) {
      showMessage(`At most ${MAX_SLIDES} slides.`);
      return;
    }
    setSlides((list) => [
      ...list,
      {
        id: `promo-${Date.now().toString(36)}`,
        theme: 'cream',
        layout: 'split',
        badge: '⏰ LIMITED TIME',
        title: 'New offer',
        subtitle: 'Write what the offer is and until when.',
        buttonText: 'Order Now',
        action: 'menu',
        link: '',
        image: '',
        emoji: '🎉',
        endsAt: '',
        enabled: true,
      },
    ]);
    showMessage('Slide added at the end. Edit it, then Save.');
  };

  const deleteSlide = (slide) => {
    if (slides.length <= 1) {
      showMessage('Keep at least one slide (or hide it).');
      return;
    }
    if (!window.confirm(`Delete the slide "${slide.title || 'untitled'}"?`)) return;
    setSlides((list) => list.filter((s) => s.id !== slide.id));
  };

  const uploadPhoto = async (id, event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setUploadingId(id);
      // Whole-banner pictures are wide → keep more detail
      const wide = slides.find((s) => s.id === id)?.layout === 'full';
      const image = await compressPhoto(file, { maxDimension: wide ? 1600 : 1000, quality: 0.82 });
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
    const bad = slides.find((s) => !s.title.trim());
    if (bad) {
      showMessage('Every slide needs a title.');
      return;
    }
    const badLink = slides.find((s) => s.action === 'link' && !s.link.startsWith('https://'));
    if (badLink) {
      showMessage(`"${badLink.title}": the website link must start with https://`);
      return;
    }
    try {
      setSaving(true);
      const res = await api.saveTrackingAd({ slides });
      setSlides(normalizeTrackingSlides(res.data));
      showMessage('Saved ✓ Customers see these on the order-tracking page.');
    } catch (error) {
      showMessage(error.message || 'Could not save the slides.');
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    if (!window.confirm('Go back to the default slides?')) return;
    try {
      await api.resetTrackingAd();
      setSlides(DEFAULT_TRACKING_SLIDES);
      showMessage('Default slides restored.');
    } catch (error) {
      showMessage(error.message || 'Could not reset.');
    }
  };

  const inputClass = 'w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-yellow-500';

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">Track Order Promos</h2>
          <p className="mt-1 text-sm text-gray-500">
            The sliding banners at the top of the customer's order-tracking page. They change every
            4–5 seconds. Slides past their last day hide automatically.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={addSlide} disabled={slides.length >= MAX_SLIDES}
            className="flex items-center gap-2 rounded-xl border-2 border-dashed border-gray-300 px-4 py-2 text-sm font-bold hover:border-yellow-500 disabled:opacity-40">
            <Plus size={16} /> Add slide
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

      <div className="space-y-4">
        {slides.map((slide, index) => {
          const theme = PROMO_THEMES[slide.theme] || PROMO_THEMES.yellow;
          const photo = slide.image ? resolveMediaUrl(slide.image) || slide.image : '';
          const live = isSlideLive(slide);
          const busy = uploadingId === slide.id;

          return (
            <div key={slide.id} className={`rounded-2xl border bg-white p-4 sm:p-5 ${slide.enabled ? '' : 'opacity-70'}`}>
              {/* Header row */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-gray-400">SLIDE {index + 1}</span>
                  {!slide.enabled ? (
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-black text-gray-500">HIDDEN</span>
                  ) : !live ? (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-black text-red-600">ENDED</span>
                  ) : (
                    <span className="rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-black text-green-700">LIVE</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0}
                    className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-30" aria-label="Move up" title="Move up">
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" onClick={() => move(index, index + 1)} disabled={index === slides.length - 1}
                    className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-30" aria-label="Move down" title="Move down">
                    <ArrowDown size={14} />
                  </button>
                  <button type="button" onClick={() => update(slide.id, { enabled: !slide.enabled })}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                      slide.enabled ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'
                    }`}>
                    {slide.enabled ? <Eye size={13} /> : <EyeOff size={13} />}
                    {slide.enabled ? 'Visible' : 'Hidden'}
                  </button>
                  <button type="button" onClick={() => deleteSlide(slide)}
                    className="flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50">
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                {/* Preview */}
                {slide.layout === 'full' ? (
                  <div className={`relative h-36 overflow-hidden rounded-2xl bg-gradient-to-br ${theme.card}`}>
                    {photo ? (
                      <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center p-4 text-center text-xs font-bold text-gray-700">
                        Upload your banner picture (wide, about 1200 × 500)
                      </div>
                    )}
                  </div>
                ) : (
                <div className={`relative flex h-36 items-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-br pl-4 pr-2 ${theme.card}`}>
                  <div className="min-w-0 flex-1">
                    {slide.badge && (
                      <span className={`mb-1.5 inline-block rounded-full px-2 py-0.5 text-[8px] font-black ${theme.badge}`}>{slide.badge}</span>
                    )}
                    <p className={`text-base font-black leading-tight ${theme.text}`}>{slide.title || 'Title'}</p>
                    <p className={`mt-1 text-[10px] font-semibold line-clamp-2 ${theme.sub}`}>{slide.subtitle}</p>
                    {slide.action !== 'none' && slide.buttonText && (
                      <span className={`mt-2 inline-block rounded-full px-3 py-1.5 text-[10px] font-black ${theme.button}`}>{slide.buttonText} →</span>
                    )}
                  </div>
                  <div className="flex w-[38%] items-center justify-center">
                    {photo ? (
                      <img src={photo} alt="" className={`max-h-28 w-full rounded-2xl ${slide.image === '/zuxu.png' ? 'object-contain' : 'aspect-square object-cover border-2 border-white/70'}`} />
                    ) : (
                      <span className="text-6xl">{slide.emoji}</span>
                    )}
                  </div>
                </div>
                )}

                {/* Fields */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[11px] font-bold text-gray-500">Layout</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        ['split', 'Text + picture'],
                        ['full', 'Whole banner picture'],
                      ].map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => update(slide.id, { layout: value })}
                          className={`rounded-xl border-2 px-3 py-2 text-xs font-black ${
                            slide.layout === value ? 'border-yellow-500 bg-yellow-50' : 'border-gray-200 bg-white text-gray-600'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {slide.layout === 'full' && (
                      <span className="mt-1 block text-[11px] text-gray-500">
                        Your picture fills the whole slide (best size about 1200 × 500). Tapping it does what the
                        button would do. The title is only used as the picture's name.
                      </span>
                    )}
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold text-gray-500">Colour</span>
                    <select value={slide.theme} onChange={(e) => update(slide.id, { theme: e.target.value })} className={`${inputClass} bg-white`}>
                      {Object.entries(PROMO_THEMES).map(([id, t]) => (
                        <option key={id} value={id}>{t.label}</option>
                      ))}
                    </select>
                  </label>

                  <div>
                    <span className="mb-1 block text-[11px] font-bold text-gray-500">Picture</span>
                    <div className="flex flex-wrap gap-1.5">
                      <input ref={(el) => { fileRefs.current[slide.id] = el; }} type="file" accept="image/*" className="hidden"
                        onChange={(e) => uploadPhoto(slide.id, e)} />
                      <button type="button" disabled={busy} onClick={() => fileRefs.current[slide.id]?.click()}
                        className="flex items-center gap-1.5 rounded-lg border bg-white px-2.5 py-2 text-xs font-bold hover:bg-gray-100 disabled:opacity-50">
                        {busy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                        {busy ? 'Uploading…' : photo ? 'Change' : 'Upload'}
                      </button>
                      {photo && (
                        <button type="button" onClick={() => update(slide.id, { image: '' })}
                          className="rounded-lg border px-2.5 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50">Remove</button>
                      )}
                      <input value={slide.emoji} maxLength={8} onChange={(e) => update(slide.id, { emoji: e.target.value })}
                        className="w-14 rounded-lg border px-2 py-2 text-center text-sm" title="Emoji shown when there is no picture" aria-label="Emoji" />
                    </div>
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold text-gray-500">Badge (optional)</span>
                    <input value={slide.badge} maxLength={40} onChange={(e) => update(slide.id, { badge: e.target.value })} className={inputClass} placeholder="🔥 STUDENT OFFER" />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold text-gray-500">Title</span>
                    <input value={slide.title} maxLength={60} onChange={(e) => update(slide.id, { title: e.target.value })} className={inputClass} placeholder="Combo of the week" />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[11px] font-bold text-gray-500">Text</span>
                    <input value={slide.subtitle} maxLength={160} onChange={(e) => update(slide.id, { subtitle: e.target.value })} className={inputClass} placeholder="Bhel + Maggie for ₹99 — tonight only" />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold text-gray-500">Button opens</span>
                    <select value={slide.action} onChange={(e) => update(slide.id, { action: e.target.value })} className={`${inputClass} bg-white`}>
                      {PROMO_ACTIONS.map((a) => (
                        <option key={a.id} value={a.id}>{a.label}</option>
                      ))}
                    </select>
                  </label>

                  {slide.action !== 'none' && (
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-bold text-gray-500">Button text</span>
                      <input value={slide.buttonText} maxLength={30} onChange={(e) => update(slide.id, { buttonText: e.target.value })} className={inputClass} placeholder="Shop Now" />
                    </label>
                  )}

                  {slide.action === 'link' && (
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-[11px] font-bold text-gray-500">Website link</span>
                      <input value={slide.link} onChange={(e) => update(slide.id, { link: e.target.value })} className={inputClass} placeholder="https://..." />
                    </label>
                  )}

                  <label className="block">
                    <span className="mb-1 flex items-center gap-1 text-[11px] font-bold text-gray-500">
                      <CalendarDays size={12} /> Last day shown (optional)
                    </span>
                    <div className="flex gap-1.5">
                      <input type="date" value={slide.endsAt} onChange={(e) => update(slide.id, { endsAt: e.target.value })} className={inputClass} />
                      {slide.endsAt && (
                        <button type="button" onClick={() => update(slide.id, { endsAt: '' })}
                          className="rounded-lg border px-2 text-xs font-bold text-gray-600">Clear</button>
                      )}
                    </div>
                  </label>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
