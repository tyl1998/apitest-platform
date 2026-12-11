import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { api } from "../api";
import { useAuthStore } from "../stores/authStore";
import { AuthStageShell, LoginCrew, type CrewFocusMode } from "./LoginCrew";

export function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const login = useAuthStore((state) => state.login);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [activeField, setActiveField] = useState<"none" | "email" | "password">("none");

  const focusMode: CrewFocusMode = showPassword && (activeField === "password" || password.length > 0)
    ? "peek"
    : activeField === "password"
      ? "password"
      : activeField === "email"
        ? "text"
        : "idle";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await login(email, password);
      if (useAuthStore.getState().mustChangePassword) {
        navigate("/change-password", { replace: true });
        return;
      }
      const preferences = await api.preferences();
      const returnTo = searchParams.get("returnTo") ?? localStorage.getItem("apitest.lastPage");
      navigate(preferences.restoreLastPage && returnTo?.startsWith("/") ? returnTo : "/dashboard", { replace: true });
    } catch {
      setError(t("login.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthStageShell
      crew={
        <LoginCrew
          focusMode={focusMode}
          textProgress={email.length}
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
        <h1>{t("login.title")}</h1>
        <label className="field">
          <span>{t("login.email")}</span>
          <input
            className="input"
            type="email"
            autoComplete="email"
            placeholder="name@company.com"
            required
            value={email}
            onFocus={() => setActiveField("email")}
            onBlur={() => setActiveField((cur) => (cur === "email" ? "none" : cur))}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(undefined);
            }}
          />
        </label>
        <label className="field">
          <span>{t("login.password")}</span>
          <div className="password-input-wrap">
            <input
              className="input"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••"
              required
              value={password}
              onFocus={() => setActiveField("password")}
              onBlur={() => setActiveField((cur) => (cur === "password" ? "none" : cur))}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(undefined);
              }}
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
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? t("action.loggingIn") : t("action.login")}
        </button>
        <p className="form-note">
          {t("login.inviteHint")} <Link to="/register">{t("login.toRegister")}</Link>
        </p>
      </form>
    </AuthStageShell>
  );
}
