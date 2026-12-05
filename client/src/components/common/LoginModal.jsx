import { useEffect, useState } from "react";
import { X, User, KeyRound, ArrowLeft, MailCheck } from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

/*
 * Sign in / Create account / Forgot password.
 *
 *  login     → "Account not found" opens Create account by itself,
 *              with the phone or email they typed filled in.
 *  forgot    → enter phone or email → 6-digit code is emailed
 *  code      → enter the code (checked on the server)
 *  newpass   → choose a new password → signed in
 */

const inputClass =
  "w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-brand-yellow";

const looksLikeEmail = (value) => value.includes("@");

export default function LoginModal({ onClose, onSuccess }) {
  const { login } = useAuth();

  const [mode, setMode] = useState("login");

  // Login
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // Registration
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [hostel, setHostel] = useState("");
  const [roomNumber, setRoomNumber] = useState("");

  // Forgot password
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [resendIn, setResendIn] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // "Forgot password?" appears only after a wrong password.
  const [wrongPassword, setWrongPassword] = useState(false);

  // "Resend code in 42s"
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const goTo = (next) => {
    setMode(next);
    setError("");
    setNotice("");
  };

  const finishSignIn = (result) => {
    login(result.user, result.token);
    if (onSuccess) onSuccess(result.user);
    else onClose();
  };

  // No account yet → straight to Create account, details kept.
  const openCreateAccount = (typed) => {
    const value = (typed || "").trim();
    if (value) {
      if (looksLikeEmail(value)) setEmail(value);
      else setPhone(value);
    }
    setMode("register");
    setError("");
    setNotice(
      value
        ? `No account found for ${value}. Let's create one — it takes a minute 👇`
        : "Let's create your account 👇"
    );
  };

  // ================= SIGN IN / CREATE ACCOUNT =================

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result =
        mode === "login"
          ? await api.login({ identifier: identifier.trim(), password })
          : await api.createAccount({
              name: name.trim(),
              phone: phone.trim(),
              email: email.trim(),
              password,
              hostel: hostel.trim(),
              roomNumber: roomNumber.trim(),
            });

      if (!result.success) throw new Error(result.error || "Something went wrong.");

      finishSignIn(result);
    } catch (err) {
      if (mode === "login" && err?.code === "ACCOUNT_NOT_FOUND") {
        openCreateAccount(identifier);
        return;
      }
      if (mode === "login" && err?.code === "WRONG_PASSWORD") {
        setWrongPassword(true);
      }
      console.error("Authentication error:", err);
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ================= FORGOT PASSWORD =================

  const sendCode = async (e) => {
    e?.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const res = await api.forgotPassword(identifier.trim());
      setSentTo(res.sentTo || "your email");
      setResendIn(res.resendAfter || 60);
      setCode("");
      setMode("code");
      setNotice(`We sent a 6-digit code to ${res.sentTo || "your email"}. It works for ${res.expiresInMinutes || 10} minutes.`);
    } catch (err) {
      if (err?.code === "ACCOUNT_NOT_FOUND") {
        openCreateAccount(identifier);
        return;
      }
      if (err?.code === "TOO_SOON" && err?.data?.retryAfter) setResendIn(err.data.retryAfter);
      setError(err.message || "Could not send the code.");
    } finally {
      setLoading(false);
    }
  };

  const checkCode = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await api.verifyResetCode(identifier.trim(), code);
      setNewPassword("");
      setConfirmPassword("");
      goTo("newpass");
    } catch (err) {
      setError(err.message || "Could not check the code.");
    } finally {
      setLoading(false);
    }
  };

  const saveNewPassword = async (e) => {
    e.preventDefault();
    setError("");

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The two passwords don't match.");
      return;
    }

    setLoading(true);
    try {
      const result = await api.resetPassword(identifier.trim(), code, newPassword);
      finishSignIn(result);
    } catch (err) {
      // Code expired / used meanwhile → back to the code step.
      if (err?.code === "CODE_EXPIRED" || err?.code === "CODE_INVALID") {
        setMode("code");
      }
      setError(err.message || "Could not change the password.");
    } finally {
      setLoading(false);
    }
  };

  // ================= TEXT =================

  const heading = {
    login: "Welcome to Bhook_Lgi 🍴",
    register: "Create your Bhook_Lgi account",
    forgot: "Forgot your password?",
    code: "Check your email",
    newpass: "Choose a new password",
  }[mode];

  const subtitle = {
    login: "Sign in to order your favourite snacks",
    register: "Create an account to start ordering",
    forgot: "Enter your phone or email. We'll email you a code to prove it's you.",
    code: `Enter the 6-digit code sent to ${sentTo}`,
    newpass: "Code verified ✓ Now set your new password.",
  }[mode];

  const isResetFlow = ["forgot", "code", "newpass"].includes(mode);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 px-4 py-6 backdrop-blur-sm">
      <div className="relative my-auto max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">

        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full hover:bg-gray-100"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        {isResetFlow && (
          <button
            type="button"
            onClick={() => goTo(mode === "newpass" ? "code" : mode === "code" ? "forgot" : "login")}
            className="absolute left-4 top-4 flex h-9 items-center gap-1 rounded-full px-2 text-sm font-bold text-gray-600 hover:bg-gray-100"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
        )}

        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-yellow">
          {mode === "code" ? (
            <MailCheck className="h-8 w-8 text-brand-black" />
          ) : isResetFlow ? (
            <KeyRound className="h-8 w-8 text-brand-black" />
          ) : (
            <User className="h-8 w-8 text-brand-black" />
          )}
        </div>

        <h2 className="mt-4 text-center text-2xl font-bold text-brand-black">{heading}</h2>
        <p className="mt-1 text-center text-sm text-gray-500">{subtitle}</p>

        {notice && (
          <div className="mt-4 rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-700">
            {notice}
          </div>
        )}

        {/* ================= SIGN IN / CREATE ACCOUNT ================= */}
        {(mode === "login" || mode === "register") && (
          <form onSubmit={handleSubmit}>
            {mode === "register" && (
              <>
                {[
                  ["Full Name", "text", name, setName, "Enter your name", "name"],
                  ["Email", "email", email, setEmail, "Enter your email (for password reset)", "email"],
                  ["Phone Number", "tel", phone, setPhone, "Enter your phone number", "tel"],
                  ["Hostel", "text", hostel, setHostel, "Example: GH4", "off"],
                  ["Room Number", "text", roomNumber, setRoomNumber, "Example: 312", "off"],
                ].map(([label, type, value, setValue, placeholder, autoComplete], index) => (
                  <div key={label} className={index === 0 ? "mt-6" : "mt-4"}>
                    <label className="mb-1 block text-sm font-semibold">{label}</label>
                    <input
                      type={type}
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      placeholder={placeholder}
                      autoComplete={autoComplete}
                      required
                      className={inputClass}
                    />
                  </div>
                ))}
              </>
            )}

            {mode === "login" && (
              <div className="mt-6">
                <label className="mb-1 block text-sm font-semibold">Email or Phone</label>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    // Different account typed → hide "Forgot password?" again
                    setWrongPassword(false);
                  }}
                  placeholder="Enter your email or phone"
                  required
                  autoComplete="username"
                  className={inputClass}
                />
              </div>
            )}

            <div className="mt-4">
              <label className="mb-1 block text-sm font-semibold">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "login" ? "Enter your password" : "Choose a password (min 6)"}
                required
                minLength={6}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                className={inputClass}
              />
            </div>

            {error && (
              <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>
            )}

            {/* Only after a wrong password */}
            {mode === "login" && wrongPassword && (
              <button
                type="button"
                onClick={() => goTo("forgot")}
                className="mt-3 w-full rounded-xl border-2 border-brand-yellow bg-yellow-50 py-2.5 text-sm font-bold text-brand-black hover:bg-yellow-100"
              >
                🔑 Forgot password? Reset it with an email code
              </button>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-6 w-full rounded-xl bg-brand-yellow py-3 font-bold text-brand-black transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>
        )}

        {/* ================= FORGOT: ASK FOR PHONE / EMAIL ================= */}
        {mode === "forgot" && (
          <form onSubmit={sendCode}>
            <div className="mt-6">
              <label className="mb-1 block text-sm font-semibold">Email or Phone</label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="The one you signed up with"
                required
                autoComplete="username"
                className={inputClass}
              />
            </div>

            {error && (
              <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>
            )}

            <button
              type="submit"
              disabled={loading || resendIn > 0}
              className="mt-6 w-full rounded-xl bg-brand-yellow py-3 font-bold text-brand-black disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Sending..." : resendIn > 0 ? `Wait ${resendIn}s` : "Send code to my email"}
            </button>
          </form>
        )}

        {/* ================= FORGOT: ENTER CODE ================= */}
        {mode === "code" && (
          <form onSubmit={checkCode}>
            <div className="mt-6">
              <label className="mb-1 block text-sm font-semibold">6-digit code</label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••••"
                required
                autoFocus
                className={`${inputClass} text-center text-2xl font-black tracking-[0.5em]`}
              />
              <p className="mt-2 text-xs text-gray-500">Can't find it? Check your spam / promotions folder.</p>
            </div>

            {error && (
              <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>
            )}

            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="mt-6 w-full rounded-xl bg-brand-yellow py-3 font-bold text-brand-black disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Checking..." : "Verify code"}
            </button>

            <button
              type="button"
              onClick={sendCode}
              disabled={loading || resendIn > 0}
              className="mt-3 w-full text-sm font-bold text-gray-600 disabled:text-gray-400"
            >
              {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
            </button>
          </form>
        )}

        {/* ================= FORGOT: NEW PASSWORD ================= */}
        {mode === "newpass" && (
          <form onSubmit={saveNewPassword}>
            <div className="mt-6">
              <label className="mb-1 block text-sm font-semibold">New password</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                required
                minLength={6}
                autoComplete="new-password"
                autoFocus
                className={inputClass}
              />
            </div>
            <div className="mt-4">
              <label className="mb-1 block text-sm font-semibold">Confirm new password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Type it again"
                required
                minLength={6}
                autoComplete="new-password"
                className={inputClass}
              />
            </div>

            {error && (
              <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-6 w-full rounded-xl bg-brand-yellow py-3 font-bold text-brand-black disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Saving..." : "Save password & sign in"}
            </button>
          </form>
        )}

        {/* ================= SWITCH LOGIN / REGISTER ================= */}
        {(mode === "login" || mode === "register") && (
          <p className="mt-5 text-center text-sm text-gray-500">
            {mode === "login" ? (
              <>
                Don't have an account?{" "}
                <button
                  type="button"
                  onClick={() => openCreateAccount("")}
                  className="font-semibold text-brand-black hover:underline"
                >
                  Create Account
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => goTo("login")}
                  className="font-semibold text-brand-black hover:underline"
                >
                  Sign In
                </button>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
