import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2, Mail, Send, Trash2, Eye, EyeOff } from 'lucide-react';
import { api } from '../../services/api';

/*
 * Admin → Email
 * The email account that sends "forgot password" codes to customers.
 * The app password is saved on the server (database) and never shown
 * again — leave it empty to keep the saved one.
 */
export default function EmailSettings() {
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState({ user: '', password: '', fromName: 'Bhook_Lgi' });
  const [showPassword, setShowPassword] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [busy, setBusy] = useState(''); // 'save' | 'test' | 'clear'
  const [notice, setNotice] = useState(null); // { type, text }

  const load = useCallback(async () => {
    try {
      const res = await api.getEmailSettings();
      setStatus(res.data);
      setForm((prev) => ({
        ...prev,
        user: res.data.user || '',
        fromName: res.data.fromName || prev.fromName,
        password: '',
      }));
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'Could not load email settings.' });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (e) => {
    e.preventDefault();
    setNotice(null);
    setBusy('save');
    try {
      const res = await api.saveEmailSettings({
        user: form.user,
        password: form.password,
        fromName: form.fromName,
      });
      setNotice({ type: 'success', text: res.message || 'Saved ✓' });
      await load();
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'Could not save.' });
    } finally {
      setBusy('');
    }
  };

  const sendTest = async () => {
    setNotice(null);
    setBusy('test');
    try {
      const res = await api.sendTestEmail(testTo.trim());
      setNotice({ type: 'success', text: res.message || 'Test email sent ✓' });
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'Could not send the test email.' });
    } finally {
      setBusy('');
    }
  };

  const clear = async () => {
    if (!window.confirm('Remove this email account? Customers won’t be able to reset their password by email until you add one again.')) return;
    setNotice(null);
    setBusy('clear');
    try {
      await api.clearEmailSettings();
      setNotice({ type: 'success', text: 'Email account removed.' });
      await load();
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'Could not remove it.' });
    } finally {
      setBusy('');
    }
  };

  const fromAdmin = status?.source === 'admin';

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-2xl font-black flex items-center gap-2">
          <Mail size={22} /> Email for password reset
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          When a customer forgets their password, a 6-digit code is emailed to them from this account.
        </p>
      </div>

      {/* STATUS */}
      {status && (
        <div
          className={`flex items-start gap-3 rounded-2xl border p-4 ${
            status.configured ? 'border-green-200 bg-green-50' : 'border-orange-200 bg-orange-50'
          }`}
        >
          {status.configured ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
          )}
          <div className="text-sm">
            {status.configured ? (
              <>
                <p className="font-black text-green-800">Working — codes are sent from {status.user}</p>
                <p className="text-green-700">
                  {fromAdmin ? 'Set here in the admin panel.' : 'Set in the server .env file (anything you save here is used instead).'}
                </p>
              </>
            ) : (
              <>
                <p className="font-black text-orange-800">Not set up yet</p>
                <p className="text-orange-700">Customers can’t reset a forgotten password until you add an email below.</p>
              </>
            )}
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`rounded-xl px-4 py-3 text-sm font-bold ${
            notice.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* FORM */}
      <form onSubmit={save} className="space-y-4 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
        <label className="block">
          <span className="mb-1 block text-sm font-black">Gmail address</span>
          <input
            type="email"
            required
            value={form.user}
            onChange={(e) => setForm({ ...form, user: e.target.value })}
            placeholder="bhooklgi@gmail.com"
            autoComplete="off"
            className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:ring-2 focus:ring-brand-yellow"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-black">App password (16 letters)</span>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={status?.hasPassword ? 'Saved ✓ — leave empty to keep it' : 'abcd efgh ijkl mnop'}
              autoComplete="new-password"
              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-12 outline-none focus:ring-2 focus:ring-brand-yellow"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-500"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <span className="mt-1 block text-xs text-gray-500">
            Not your normal Gmail password. It’s saved privately on the server and never shown again.
          </span>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-black">Sender name</span>
          <input
            value={form.fromName}
            maxLength={60}
            onChange={(e) => setForm({ ...form, fromName: e.target.value })}
            placeholder="Bhook_Lgi"
            className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:ring-2 focus:ring-brand-yellow"
          />
        </label>

        <button
          type="submit"
          disabled={busy === 'save'}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-black py-3 font-black text-white disabled:opacity-50"
        >
          {busy === 'save' ? <><Loader2 size={18} className="animate-spin" /> Checking with Gmail…</> : 'Save'}
        </button>
      </form>

      {/* TEST */}
      {status?.configured && (
        <div className="space-y-3 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-black">Send a test email</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="Your email (empty = your admin account’s email)"
              className="flex-1 rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
            />
            <button
              type="button"
              onClick={sendTest}
              disabled={busy === 'test'}
              className="flex items-center justify-center gap-2 rounded-xl bg-brand-yellow px-5 py-3 text-sm font-black disabled:opacity-50"
            >
              {busy === 'test' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              Send test
            </button>
          </div>
          {fromAdmin && (
            <button
              type="button"
              onClick={clear}
              disabled={busy === 'clear'}
              className="flex items-center gap-1.5 text-xs font-bold text-red-600 hover:underline disabled:opacity-50"
            >
              <Trash2 size={14} /> Remove this email account
            </button>
          )}
        </div>
      )}

      {/* HOW TO */}
      <div className="rounded-3xl bg-yellow-50 p-5 text-sm text-yellow-900">
        <p className="font-black mb-2">How to get a Gmail app password</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Use a Gmail account for Bhook_Lgi (a new one is best).</li>
          <li>Google Account → <b>Security</b> → turn on <b>2-Step Verification</b>.</li>
          <li>Open <b>myaccount.google.com/apppasswords</b>, create one named “Bhook_Lgi”.</li>
          <li>Copy the 16 letters here and press <b>Save</b>, then <b>Send test</b>.</li>
        </ol>
      </div>
    </div>
  );
}
