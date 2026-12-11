import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from '../../services/api';

/*
 * Admin → Banners: winter theme on or off.
 * On: customers see light falling snow and a soft morning mist at the
 * top of the screen. Switch it off when winter ends.
 */
export default function WinterThemeCard() {
  const [on, setOn] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getSettings()
      .then((res) => setOn(res.data?.winterTheme === true))
      .catch(() => setError('Could not load the theme setting.'));
  }, []);

  const toggle = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await api.saveSettings({ winterTheme: !on });
      setOn(res.data?.winterTheme === true);
    } catch (err) {
      setError(err.message || 'Could not update the theme.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`rounded-3xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        on ? 'border-sky-200 bg-sky-50' : 'border-gray-200 bg-white'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-2xl ${on ? 'bg-sky-100' : 'bg-gray-100'}`}>
          ❄️
        </div>
        <div>
          <p className="font-black text-lg">
            {on === null ? 'Winter theme…' : on ? '❄️ Winter theme is ON' : 'Winter theme is OFF'}
          </p>
          <p className="text-sm text-gray-600">
            {on
              ? 'Customers see a little falling snow and a soft morning mist. Switch it off when winter ends.'
              : 'Turn on for a little falling snow and a soft morning mist for customers.'}
          </p>
          {error && <p className="mt-1 text-xs font-bold text-red-600">{error}</p>}
        </div>
      </div>

      <button
        type="button"
        onClick={toggle}
        disabled={saving || on === null}
        className={`shrink-0 flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-black disabled:opacity-50 ${
          on ? 'bg-white border border-gray-200 text-gray-700' : 'bg-sky-600 text-white'
        }`}
      >
        {saving && <Loader2 size={16} className="animate-spin" />}
        {on ? 'Turn off' : 'Turn on ❄️'}
      </button>
    </div>
  );
}
