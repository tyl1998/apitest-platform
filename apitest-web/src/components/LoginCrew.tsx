import { useEffect, useRef, useState, type ReactNode } from "react";
import { ThemeQuickSwitch } from "../ui";

export type CrewFocusMode = "idle" | "text" | "password" | "peek";

export interface LoginCrewProps {
  focusMode: CrewFocusMode;
  /** Current length of typed text in active text/email field (0..40) for reading-along gaze */
  textProgress?: number;
  busy?: boolean;
  hasError?: boolean;
}

interface Vec2 {
  x: number;
  y: number;
}

/**
 * Interactive Cartoon Crew ("ApiTrack 质检小分队")
 * - Eyes & bodies smoothly track mouse pointer across the viewport
 * - Lean in & read along when typing email/account info
 * - Shyly close eyes & look away when typing hidden password ("绝不偷看")
 * - Cheekily peek with one eye when password visibility is toggled on
 * - React to errors (worried shake) & submit (eager cheer)
 */
export function LoginCrew({ focusMode, textProgress = 0, busy = false, hasError = false }: LoginCrewProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pointerRef = useRef<Vec2>({ x: typeof window !== "undefined" ? window.innerWidth * 0.65 : 640, y: typeof window !== "undefined" ? window.innerHeight * 0.45 : 360 });
  const smoothRef = useRef<Vec2>({ x: 0, y: 0 });
  const [gaze, setGaze] = useState<Vec2>({ x: 0.25, y: 0 });
  const [blinking, setBlinking] = useState<[boolean, boolean, boolean, boolean]>([false, false, false, false]);
  const [boopIndex, setBoopIndex] = useState<number | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onMove = (e: PointerEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    let raf = 0;
    const tick = () => {
      const svg = svgRef.current;
      let targetX = 0.25;
      let targetY = 0;

      if (focusMode === "password") {
        // Turn away to the left shyly
        targetX = -0.85;
        targetY = -0.2;
      } else if (focusMode === "peek") {
        // Peek toward the password input on the right!
        targetX = 0.88;
        targetY = 0.08;
      } else if (focusMode === "text") {
        // Look right toward the input and scan slightly with typing progress
        const scan = Math.min(1, textProgress / 28);
        targetX = 0.55 + scan * 0.35;
        targetY = -0.08 + scan * 0.14;
      } else if (svg) {
        const rect = svg.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.52;
        const dx = (pointerRef.current.x - cx) / Math.max(220, window.innerWidth * 0.42);
        const dy = (pointerRef.current.y - cy) / Math.max(180, window.innerHeight * 0.38);
        const dist = Math.hypot(dx, dy);
        const scale = dist > 1 ? 1 / dist : 1;
        targetX = dx * scale;
        targetY = dy * scale;
      }

      if (reduced) {
        setGaze({ x: targetX, y: targetY });
      } else {
        const factor = 0.14;
        const nx = smoothRef.current.x + (targetX - smoothRef.current.x) * factor;
        const ny = smoothRef.current.y + (targetY - smoothRef.current.y) * factor;
        smoothRef.current = { x: nx, y: ny };
        setGaze({ x: nx, y: ny });
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [focusMode, textProgress]);

  // Natural staggered blinking for the 4 characters
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers: number[] = [];
    let alive = true;

    const scheduleBlink = (idx: 0 | 1 | 2 | 3) => {
      const wait = 2000 + Math.random() * 4200 + idx * 500;
      const t1 = window.setTimeout(() => {
        if (!alive) return;
        setBlinking((prev) => {
          const next = [...prev] as [boolean, boolean, boolean, boolean];
          next[idx] = true;
          return next;
        });
        const t2 = window.setTimeout(() => {
          if (!alive) return;
          setBlinking((prev) => {
            const next = [...prev] as [boolean, boolean, boolean, boolean];
            next[idx] = false;
            return next;
          });
          scheduleBlink(idx);
        }, 130);
        timers.push(t2);
      }, wait);
      timers.push(t1);
    };

    scheduleBlink(0);
    scheduleBlink(1);
    scheduleBlink(2);
    scheduleBlink(3);
    return () => {
      alive = false;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const handleBoop = (idx: number) => {
    setBoopIndex(idx);
    window.setTimeout(() => {
      setBoopIndex((cur) => (cur === idx ? null : cur));
    }, 520);
  };

  const isShy = focusMode === "password";
  const isPeeking = focusMode === "peek";

  // Subtle body lean based on horizontal gaze
  const leanTall = gaze.x * 8;
  const leanMid = gaze.x * 6;
  const leanFront = gaze.x * 4.5;

  // Eye offset helpers
  const eyeShift = (maxX: number, maxY: number) => ({
    x: gaze.x * maxX,
    y: gaze.y * maxY,
  });

  const statusBadgeText = hasError
    ? "401 Unauthorized"
    : busy
      ? "POST /auth/login…"
      : isShy
        ? "••• 密码保护中"
        : isPeeking
          ? "👀 偷偷看一眼"
          : focusMode === "text"
            ? "GET /user/profile"
            : "200 OK · Ready";

  return (
    <div className={`crew-stage${hasError ? " is-error" : ""}${busy ? " is-busy" : ""}`}>
      <div className="crew-badge mono" data-state={hasError ? "error" : busy ? "busy" : isShy ? "shy" : "ok"}>
        <span className="crew-badge-dot" />
        {statusBadgeText}
      </div>

      <svg
        ref={svgRef}
        className="crew-svg"
        viewBox="0 0 380 300"
        role="img"
        aria-label="ApiTrack 互动卡通角色"
      >
        {/* Ground shadow */}
        <ellipse cx="192" cy="276" rx="154" ry="11" className="crew-floor-shadow" />

        {/* ── Character 1 (Back-Left): Tall Indigo Inspector ── */}
        <g
          className={`crew-char${boopIndex === 0 ? " is-booped" : ""}`}
          transform={`translate(${leanTall * 0.55}, ${busy ? -5 : 0})`}
          onClick={() => handleBoop(0)}
        >
          {/* Antenna */}
          <line
            x1={116 + leanTall * 0.5}
            y1={48}
            x2={116 + leanTall * 0.85}
            y2={28}
            stroke="#3a5f8a"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx={116 + leanTall * 0.9} cy={25} r="5.5" fill={hasError ? "#e2705d" : "#52b788"} />

          {/* Tall rounded body */}
          <path
            d={`M ${68 + leanTall * 0.35} 82
                C ${68 + leanTall * 0.4} 54, ${164 + leanTall * 0.4} 54, ${164 + leanTall * 0.35} 82
                L 166 274 L 66 274 Z`}
            fill="#3a5f8a"
          />
          {/* Subtle highlight */}
          <path
            d={`M ${78 + leanTall * 0.35} 84
                C ${78 + leanTall * 0.4} 64, ${102 + leanTall * 0.4} 62, ${116 + leanTall * 0.4} 62`}
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />

          {/* Face group */}
          <g transform={`translate(${118 + eyeShift(11, 7).x}, ${106 + eyeShift(11, 7).y})`}>
            {/* Eyes */}
            {isShy || blinking[0] ? (
              <>
                <path d="M -25 0 Q -17 -7 -9 0" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" fill="none" />
                <path d="M 9 0 Q 17 -7 25 0" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" fill="none" />
              </>
            ) : isPeeking ? (
              <>
                {/* Left eye shut, right eye peeking wide! */}
                <path d="M -25 1 Q -17 -6 -9 1" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" fill="none" />
                <circle cx="17" cy="0" r="10.5" fill="#ffffff" />
                <circle cx={17 + eyeShift(4.5, 3.5).x} cy={eyeShift(4.5, 3.5).y} r="5.2" fill="#18202c" />
                <circle cx={19 + eyeShift(4.5, 3.5).x} cy={-2 + eyeShift(4.5, 3.5).y} r="1.8" fill="#ffffff" />
              </>
            ) : (
              <>
                <circle cx="-17" cy="0" r="10.5" fill="#ffffff" />
                <circle cx="17" cy="0" r="10.5" fill="#ffffff" />
                <circle cx={-17 + eyeShift(4.5, 3.8).x} cy={eyeShift(4.5, 3.8).y} r="5.2" fill="#18202c" />
                <circle cx={17 + eyeShift(4.5, 3.8).x} cy={eyeShift(4.5, 3.8).y} r="5.2" fill="#18202c" />
                <circle cx={-15 + eyeShift(4.5, 3.8).x} cy={-2 + eyeShift(4.5, 3.8).y} r="1.8" fill="#ffffff" />
                <circle cx={19 + eyeShift(4.5, 3.8).x} cy={-2 + eyeShift(4.5, 3.8).y} r="1.8" fill="#ffffff" />
              </>
            )}

            {/* Eyebrows on error */}
            {hasError && (
              <>
                <line x1="-26" y1="-15" x2="-10" y2="-11" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
                <line x1="26" y1="-15" x2="10" y2="-11" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
              </>
            )}

            {/* Mouth */}
            {hasError ? (
              <path d="M -9 24 Q 0 17 9 24" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            ) : isPeeking || boopIndex === 0 ? (
              <circle cx="3" cy="22" r="4.5" fill="#18202c" />
            ) : busy ? (
              <path d="M -9 19 Q 0 29 9 19 Z" fill="#ffffff" />
            ) : (
              <path d="M -8 20 Q 0 26 8 20" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            )}
          </g>

          {/* Shy hands covering face when password hidden */}
          {isShy && (
            <g transform="translate(118, 110)">
              <circle cx="-18" cy="2" r="12" fill="#2c496b" stroke="#ffffff" strokeWidth="1.5" strokeOpacity="0.25" />
              <circle cx="18" cy="2" r="12" fill="#2c496b" stroke="#ffffff" strokeWidth="1.5" strokeOpacity="0.25" />
            </g>
          )}
        </g>

        {/* ── Character 2 (Back-Right): Charcoal Runner Pill ── */}
        <g
          className={`crew-char${boopIndex === 1 ? " is-booped" : ""}`}
          transform={`translate(${leanMid * 0.5}, ${busy ? -3 : 0})`}
          onClick={() => handleBoop(1)}
        >
          <path
            d={`M ${186 + leanMid * 0.35} 112
                C ${186 + leanMid * 0.4} 84, ${266 + leanMid * 0.4} 84, ${266 + leanMid * 0.35} 112
                L 268 274 L 184 274 Z`}
            fill="#2b303c"
          />
          <g transform={`translate(${226 + eyeShift(10, 6).x}, ${132 + eyeShift(10, 6).y})`}>
            {isShy || isPeeking || blinking[1] ? (
              <>
                <path d="M -21 0 Q -14 -6 -7 0" stroke="#e4e6e9" strokeWidth="3" strokeLinecap="round" fill="none" />
                <path d="M 7 0 Q 14 -6 21 0" stroke="#e4e6e9" strokeWidth="3" strokeLinecap="round" fill="none" />
              </>
            ) : (
              <>
                <circle cx="-14" cy="0" r="9" fill="#ffffff" />
                <circle cx="14" cy="0" r="9" fill="#ffffff" />
                <circle cx={-14 + eyeShift(3.8, 3.2).x} cy={eyeShift(3.8, 3.2).y} r="4.5" fill="#121419" />
                <circle cx={14 + eyeShift(3.8, 3.2).x} cy={eyeShift(3.8, 3.2).y} r="4.5" fill="#121419" />
                <circle cx={-12.5 + eyeShift(3.8, 3.2).x} cy={-1.8 + eyeShift(3.8, 3.2).y} r="1.5" fill="#ffffff" />
                <circle cx={15.5 + eyeShift(3.8, 3.2).x} cy={-1.8 + eyeShift(3.8, 3.2).y} r="1.5" fill="#ffffff" />
              </>
            )}
            {hasError ? (
              <line x1="-8" y1="20" x2="8" y2="18" stroke="#e2705d" strokeWidth="2.8" strokeLinecap="round" />
            ) : boopIndex === 1 ? (
              <circle cx="0" cy="19" r="4" fill="#e07a5f" />
            ) : (
              <path d="M -6 18 Q 0 23 6 18" stroke="#e4e6e9" strokeWidth="2.5" strokeLinecap="round" fill="none" />
            )}
          </g>
        </g>

        {/* ── Character 3 (Front-Left): Plump Coral-Amber Dome Buddy ── */}
        <g
          className={`crew-char${boopIndex === 2 ? " is-booped" : ""}`}
          transform={`translate(${leanFront * 0.45}, ${busy ? -4 : 0})`}
          onClick={() => handleBoop(2)}
        >
          <path
            d={`M 34 274
                C 34 172, ${178 + leanFront * 0.5} 172, 178 274 Z`}
            fill="#e07a5f"
          />
          <g transform={`translate(${107 + eyeShift(9, 5.5).x}, ${218 + eyeShift(9, 5.5).y})`}>
            {/* Rosy cheeks */}
            <ellipse cx="-29" cy="10" rx="6" ry="3.6" fill="#c24934" opacity="0.45" />
            <ellipse cx="29" cy="10" rx="6" ry="3.6" fill="#c24934" opacity="0.45" />

            {isShy || isPeeking || blinking[2] ? (
              <>
                <path d="M -22 0 Q -15 6 -8 0" stroke="#1c1c1a" strokeWidth="3" strokeLinecap="round" fill="none" />
                <path d="M 8 0 Q 15 6 22 0" stroke="#1c1c1a" strokeWidth="3" strokeLinecap="round" fill="none" />
              </>
            ) : (
              <>
                <circle cx="-15" cy="0" r="8.5" fill="#ffffff" />
                <circle cx="15" cy="0" r="8.5" fill="#ffffff" />
                <circle cx={-15 + eyeShift(3.6, 3).x} cy={eyeShift(3.6, 3).y} r="4.3" fill="#1c1c1a" />
                <circle cx={15 + eyeShift(3.6, 3).x} cy={eyeShift(3.6, 3).y} r="4.3" fill="#1c1c1a" />
                <circle cx={-13.5 + eyeShift(3.6, 3).x} cy={-1.5 + eyeShift(3.6, 3).y} r="1.5" fill="#ffffff" />
                <circle cx={16.5 + eyeShift(3.6, 3).x} cy={-1.5 + eyeShift(3.6, 3).y} r="1.5" fill="#ffffff" />
              </>
            )}

            {hasError ? (
              <path d="M -8 18 Q 0 12 8 18" stroke="#1c1c1a" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            ) : busy || boopIndex === 2 ? (
              <path d="M -10 14 Q 0 26 10 14 Z" fill="#1c1c1a" />
            ) : (
              <path d="M -9 14 Q 0 22 9 14" stroke="#1c1c1a" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            )}
          </g>
        </g>

        {/* ── Character 4 (Front-Right): Mint-Sage Assert Bot ── */}
        <g
          className={`crew-char${boopIndex === 3 ? " is-booped" : ""}`}
          transform={`translate(${leanFront * 0.55}, ${busy ? -6 : 0})`}
          onClick={() => handleBoop(3)}
        >
          <rect
            x={236 + leanFront * 0.25}
            y="168"
            width="102"
            height="106"
            rx="28"
            fill="#469d75"
          />
          {/* Little top ear/tab */}
          <rect x={277 + leanFront * 0.35} y="156" width="20" height="14" rx="6" fill="#357f5d" />

          <g transform={`translate(${287 + eyeShift(8.5, 5).x}, ${206 + eyeShift(8.5, 5).y})`}>
            {isShy || blinking[3] ? (
              <>
                <path d="M -21 0 Q -14 -6 -7 0" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" />
                <path d="M 7 0 Q 14 -6 21 0" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" />
              </>
            ) : isPeeking ? (
              <>
                <circle cx="-14" cy="0" r="8.2" fill="#ffffff" />
                <circle cx={-14 + eyeShift(3.5, 2.8).x} cy={eyeShift(3.5, 2.8).y} r="4.1" fill="#16241d" />
                <path d="M 7 0 Q 14 -5 21 0" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" />
              </>
            ) : (
              <>
                <circle cx="-14" cy="0" r="8.5" fill="#ffffff" />
                <circle cx="14" cy="0" r="8.5" fill="#ffffff" />
                <circle cx={-14 + eyeShift(3.6, 3).x} cy={eyeShift(3.6, 3).y} r="4.3" fill="#16241d" />
                <circle cx={14 + eyeShift(3.6, 3).x} cy={eyeShift(3.6, 3).y} r="4.3" fill="#16241d" />
                <circle cx={-12.5 + eyeShift(3.6, 3).x} cy={-1.5 + eyeShift(3.6, 3).y} r="1.5" fill="#ffffff" />
                <circle cx={15.5 + eyeShift(3.6, 3).x} cy={-1.5 + eyeShift(3.6, 3).y} r="1.5" fill="#ffffff" />
              </>
            )}

            {hasError ? (
              <circle cx="0" cy="18" r="4" fill="#ffffff" />
            ) : isPeeking ? (
              <path d="M -5 18 L 6 15" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
            ) : (
              <path d="M -7 15 Q 0 21 7 15" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            )}
          </g>
        </g>
      </svg>

      <p className="crew-caption">
        {isShy
          ? "放心输入密码，我们绝不偷看"
          : isPeeking
            ? "明文已开启，注意周围视线哦"
            : hasError
              ? "校验没通过，再核对一下账号或密码吧"
              : "全链路接口编排 · 自动化回归 · 实时质量观测"}
      </p>
    </div>
  );
}

/**
 * Shared split-stage shell for Login, Register, and ChangePassword
 */
export function AuthStageShell({
  crew,
  children,
}: {
  crew: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="login">
      <div className="auth-showcase">
        <section className="auth-stage-pane" aria-hidden="false">
          <div className="auth-stage-brand">
            <div className="lockup">
              <span className="lockup-mark mono">AT</span>
              <span className="lockup-name">ApiTrack</span>
            </div>
            <ThemeQuickSwitch persist={false} />
          </div>
          {crew}
        </section>
        <section className="auth-form-pane">{children}</section>
      </div>
    </main>
  );
}
