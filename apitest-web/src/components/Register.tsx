import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuthStore } from "../stores/authStore";
import { AuthStageShell, LoginCrew, type CrewFocusMode } from "./LoginCrew";

export function Register() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const register = useAuthStore((state) => state.register);
  const [invite, setInvite] = useState(searchParams.get("invite") ?? "");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [activeField, setActiveField] = useState<"none" | "text" | "password">("none");
  const [textLen, setTextLen] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const focusMode: CrewFocusMode = showPassword && (activeField === "password" || password.length > 0)
    ? "peek"
    : activeField === "password"
      ? "password"
      : activeField === "text"
        ? "text"
        : "idle";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    if (password !== confirm) {
      setError(t("register.passwordMismatch"));
      setBusy(false);
      return;
    }
    try {
      await register(invite.trim(), email.trim(), name.trim(), password);
      navigate("/dashboard", { replace: true });
    } catch (cause) {
      const body = (cause as { response?: { data?: { message?: string } } })?.response?.data;
      setError(body?.message || t("register.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthStageShell
      crew={
        <LoginCrew
          focusMode={focusMode}
          textProgress={textLen}
          busy={busy}
          hasError={Boolean(error)}
        />
      }
    >
      <form className="login-card" onSubmit={submit}>
        <div className="lockup login-mobile-lockup">
          <span className="lockup-mark mono">AT</span>
          <span className="lockup-name">ApiTrack</span>
        </div>
        <h1>{t("register.title")}</h1>
        <label className="field">
          <span>{t("register.invite")}</span>
          <input
            className="input mono"
            required
            value={invite}
            placeholder="apiinv_…"
            onFocus={(e) => { setActiveField("text"); setTextLen(e.target.value.length); }}
            onBlur={() => setActiveField((cur) => (cur === "text" ? "none" : cur))}
            onChange={(e) => { setInvite(e.target.value); setTextLen(e.target.value.length); }}
          />
        </label>
        <label className="field">
          <span>{t("register.email")}</span>
          <input
            className="input"
            type="email"
            autoComplete="email"
            required
            value={email}
            onFocus={(e) => { setActiveField("text"); setTextLen(e.target.value.length); }}
            onBlur={() => setActiveField((cur) => (cur === "text" ? "none" : cur))}
            onChange={(e) => { setEmail(e.target.value); setTextLen(e.target.value.length); }}
          />
        </label>
        <label className="field">
          <span>{t("register.name")}</span>
          <input
            className="input"
            autoComplete="name"
            required
            value={name}
            onFocus={(e) => { setActiveField("text"); setTextLen(e.target.value.length); }}
            onBlur={() => setActiveField((cur) => (cur === "text" ? "none" : cur))}
            onChange={(e) => { setName(e.target.value); setTextLen(e.target.value.length); }}
          />
        </label>
        <label className="field">
          <span>{t("register.password")}</span>
          <div className="password-input-wrap">
            <input
              className="input"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onFocus={() => setActiveField("password")}
              onBlur={() => setActiveField((cur) => (cur === "password" ? "none" : cur))}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="password-eye-btn"
              aria-label={showPassword ? "隐藏密码" : "显示密码"}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </label>
        <label className="field">
          <span>{t("register.confirm")}</span>
          <input
            className="input"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={confirm}
            onFocus={() => setActiveField("password")}
            onBlur={() => setActiveField((cur) => (cur === "password" ? "none" : cur))}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "…" : t("register.submit")}
        </button>
        <p className="form-note">
          {t("register.haveAccount")} <Link to="/login">{t("register.toLogin")}</Link>
        </p>
      </form>
    </AuthStageShell>
  );
}
