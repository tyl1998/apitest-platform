import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { api } from "../api";
import { useAuthStore } from "../stores/authStore";
import { AuthStageShell, LoginCrew, type CrewFocusMode } from "./LoginCrew";

export function ChangePassword() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const renewSession = useAuthStore((state) => state.renewSession);
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const focusMode: CrewFocusMode = showPassword
    ? "peek"
    : focused
      ? "password"
      : "idle";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    if (newPassword !== confirm) {
      setError(t("changePassword.mismatch"));
      setBusy(false);
      return;
    }
    try {
      const result = await api.changePassword(currentPassword, newPassword);
      renewSession(result);
      navigate("/dashboard", { replace: true });
    } catch (cause) {
      const body = (cause as { response?: { data?: { message?: string } } })?.response?.data;
      setError(body?.message || t("changePassword.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthStageShell
      crew={
        <LoginCrew
          focusMode={focusMode}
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
        <h1>{t("changePassword.title")}</h1>
        <p>{t("changePassword.subtitle")}</p>
        <label className="field">
          <span>{t("changePassword.current")}</span>
          <input
            className="input"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={currentPassword}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </label>
        <label className="field">
          <span>{t("changePassword.next")}</span>
          <div className="password-input-wrap">
            <input
              className="input"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={newPassword}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => setNext(e.target.value)}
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
          <span>{t("changePassword.confirm")}</span>
          <input
            className="input"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={confirm}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "…" : t("changePassword.submit")}
        </button>
      </form>
    </AuthStageShell>
  );
}
