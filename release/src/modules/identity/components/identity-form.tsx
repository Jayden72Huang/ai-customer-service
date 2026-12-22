"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Eye,
  EyeOff,
  GitBranch,
  Globe,
  Layers,
  Loader2,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";
import { AuthShell, type AuthHighlight } from "@/surfaces/identity/auth-shell";
import { TextField, controlClass } from "@/shared/ui/field";
import { InlineFeedback } from "@/shared/ui/feedback";
import { requestJson } from "@/shared/http/client";
import { safeReturnPath } from "@/shared/security/redirect";
import { translatedText, type Locale } from "@/shared/i18n";
import { usePublicLocale } from "@/surfaces/website/public-locale";
import { validateRegistration, type IdentityCapabilities } from "../contracts";

function getHighlights(mode: "login" | "register", locale: Locale): readonly AuthHighlight[] {
  if (mode === "register") {
    return locale === "zh"
      ? [
          {
            icon: <Globe className="size-4" strokeWidth={1.75} aria-hidden="true" />,
            title: "注册后直接进入工作区配置",
            description: "完成后自动跳转品牌向导，添加你的网站域名与客服目标。",
          },
          {
            icon: <ShieldCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />,
            title: "仅依据已核准资料回答",
            description: "商品规格、配送与退换货政策均由你确认后才对访客生效。",
          },
          {
            icon: <MessageSquare className="size-4" strokeWidth={1.75} aria-hidden="true" />,
            title: "内置人工接管通道",
            description: "遇到资料外或例外请求时，明确转交团队跟进而不编造政策。",
          },
        ]
      : [
          {
            icon: <Globe className="size-4" strokeWidth={1.75} aria-hidden="true" />,
            title: "Straight to workspace setup",
            description: "Redirects directly to brand onboarding as soon as your account is ready.",
          },
          {
            icon: <ShieldCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />,
            title: "Grounded in approved policies",
            description: "Product specs, shipping timelines, and return rules stay under your review.",
          },
          {
            icon: <MessageSquare className="size-4" strokeWidth={1.75} aria-hidden="true" />,
            title: "Built-in human handoff",
            description: "Exceptions and account-specific requests route to your team cleanly.",
          },
        ];
  }

  return locale === "zh"
    ? [
        {
          icon: <Layers className="size-4" strokeWidth={1.75} aria-hidden="true" />,
          title: "接续上次配置进度",
          description: "回到已创建的品牌工作区，继续完善知识库或安装挂件。",
        },
        {
          icon: <BookOpen className="size-4" strokeWidth={1.75} aria-hidden="true" />,
          title: "统一管理多站点知识",
          description: "在一个后台切换不同独立站，核对来源并测试回答效果。",
        },
        {
          icon: <BarChart3 className="size-4" strokeWidth={1.75} aria-hidden="true" />,
          title: "复盘高频咨询与 FAQ 草稿",
          description: "查看对话记录与知识缺口，把重复问题整理为待审 FAQ。",
        },
      ]
    : [
        {
          icon: <Layers className="size-4" strokeWidth={1.75} aria-hidden="true" />,
          title: "Pick up where you left off",
          description: "Return directly to your brand workspace, knowledge base, or setup steps.",
        },
        {
          icon: <BookOpen className="size-4" strokeWidth={1.75} aria-hidden="true" />,
          title: "Manage multiple storefronts",
          description: "Switch websites from one console and review approved answer sources.",
        },
        {
          icon: <BarChart3 className="size-4" strokeWidth={1.75} aria-hidden="true" />,
          title: "Review recurring questions",
          description: "Inspect conversations, spot missing policies, and refine FAQ drafts.",
        },
      ];
}

export function IdentityForm({ mode }: { mode: "login" | "register" }) {
  const registering = mode === "register";
  const router = useRouter();
  const { locale } = usePublicLocale();
  const passwordId = useId();
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [capabilities, setCapabilities] = useState<IdentityCapabilities | null>(null);
  const [destination, setDestination] = useState("/dashboard");

  const t = (key: string) => translatedText(locale, key);
  const prefix = registering ? "register" : "login";

  useEffect(() => {
    setDestination(safeReturnPath(new URLSearchParams(window.location.search).get("callbackUrl")));
    const controller = new AbortController();
    requestJson<IdentityCapabilities>("/api/identity/capabilities", { signal: controller.signal })
      .then(setCapabilities)
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Account service is unavailable");
        }
      });
    return () => controller.abort();
  }, []);

  const callbackQuery = `?callbackUrl=${encodeURIComponent(destination)}`;
  const registerHref = `/register${callbackQuery}`;
  const loginHref = `/login${callbackQuery}`;
  const switchHref = registering ? loginHref : registerHref;

  const isOnboardingReturn = destination.startsWith("/dashboard/onboarding");
  const nextStepLabel = isOnboardingReturn
    ? locale === "zh"
      ? "完成后自动进入品牌工作区配置"
      : "Next up: Brand workspace setup"
    : undefined;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!capabilities?.email || (registering && !capabilities.registration)) return;
    setBusy(true);
    try {
      if (registering) {
        const parsed = validateRegistration(values);
        if (parsed.error) {
          setError(parsed.error);
          return;
        }
        await requestJson("/api/auth/register", {
          method: "POST",
          body: JSON.stringify(parsed.value),
        });
      }
      const result = await signIn("credentials", {
        email: values.email.trim().toLowerCase(),
        password: values.password,
        redirect: false,
        redirectTo: destination,
      });
      if (!result || result.error) {
        setError(t(registering ? "register.sign_in_failed" : "login.error"));
        return;
      }
      router.replace(destination);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account service is unavailable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title={t(`${prefix}.title`)}
      description={t(`${prefix}.subtitle`)}
      nextStepLabel={nextStepLabel}
      highlights={getHighlights(mode, locale)}
    >
      <form
        onSubmit={submit}
        className="rounded-2xl border border-white/[0.09] bg-[#12121a]/95 p-6 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.06)] sm:p-8"
      >
        {/* Mode switcher preserving callbackUrl */}
        <div
          role="tablist"
          aria-label={locale === "zh" ? "账号方式" : "Account mode"}
          className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-[#0b0b12] p-1"
        >
          <Link
            href={registerHref}
            role="tab"
            aria-selected={registering}
            className={`flex h-9 items-center justify-center rounded-lg text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc] sm:text-sm ${
              registering
                ? "bg-[#1c1c2a] text-[#fafafa] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                : "text-[#9290a4] hover:text-[#fafafa]"
            }`}
          >
            {locale === "zh" ? "创建账号" : "Create account"}
          </Link>
          <Link
            href={loginHref}
            role="tab"
            aria-selected={!registering}
            className={`flex h-9 items-center justify-center rounded-lg text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc] sm:text-sm ${
              !registering
                ? "bg-[#1c1c2a] text-[#fafafa] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                : "text-[#9290a4] hover:text-[#fafafa]"
            }`}
          >
            {locale === "zh" ? "登录" : "Sign in"}
          </Link>
        </div>

        {(error || (capabilities && !capabilities.configured)) && (
          <div className="mb-5 space-y-3" aria-live="polite">
            {error && <InlineFeedback tone="danger">{error}</InlineFeedback>}
            {capabilities && !capabilities.configured && (
              <InlineFeedback>
                {locale === "zh"
                  ? "账号服务尚未配置，登录和注册暂不可用。"
                  : "Account service is not configured. Sign-in and registration are unavailable."}
              </InlineFeedback>
            )}
          </div>
        )}

        <div className="space-y-4">
          {registering && (
            <TextField
              label={t("register.name")}
              autoComplete="name"
              required
              maxLength={80}
              value={values.name}
              onChange={(e) => setValues({ ...values, name: e.target.value })}
              placeholder={t("register.name_placeholder")}
            />
          )}

          <TextField
            label={t(`${prefix}.email`)}
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={values.email}
            onChange={(e) => setValues({ ...values, email: e.target.value })}
            placeholder="you@example.com"
          />

          <div className="grid gap-1.5">
            <label htmlFor={passwordId} className="text-sm font-medium text-[#e4e4e7]">
              {t(`${prefix}.password`)}
            </label>
            <div className="relative">
              <input
                id={passwordId}
                type={showPassword ? "text" : "password"}
                autoComplete={registering ? "new-password" : "current-password"}
                required
                minLength={registering ? 6 : undefined}
                value={values.password}
                onChange={(e) => setValues({ ...values, password: e.target.value })}
                placeholder="••••••••"
                aria-describedby={registering ? `${passwordId}-hint` : undefined}
                className={`${controlClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? locale === "zh"
                      ? "隐藏密码"
                      : "Hide password"
                    : locale === "zh"
                      ? "显示密码"
                      : "Show password"
                }
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-xl text-[#9290a4] transition-colors hover:text-[#fafafa] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#c084fc]"
              >
                {showPassword ? (
                  <EyeOff className="size-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>
            {registering && (
              <p id={`${passwordId}-hint`} className="text-xs text-[#9290a4]">
                {t("register.password_placeholder")}
              </p>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={busy || !capabilities?.email}
          className="group mt-6 inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#7c3aed] to-[#9333ea] px-6 text-sm font-medium text-white shadow-[0_12px_28px_-8px_rgba(124,58,237,0.5)] transition-all duration-200 hover:from-[#8b5cf6] hover:to-[#a855f7] active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc]"
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : null}
          <span>{busy ? t(`${prefix}.loading`) : t(`${prefix}.submit`)}</span>
          {!busy && (
            <ArrowRight
              className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
        </button>

        <div className="relative my-5 text-center">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-white/[0.08]" />
          </div>
          <span className="relative bg-[#12121a] px-3 text-xs text-[#9290a4]">
            {t(`${prefix}.or`)}
          </span>
        </div>

        <button
          type="button"
          disabled={busy || !capabilities?.github}
          onClick={() => {
            setBusy(true);
            signIn("github", { callbackUrl: destination }).catch(() => {
              setBusy(false);
              setError("GitHub sign-in is unavailable");
            });
          }}
          className="inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/12 bg-white/[0.03] px-5 text-sm font-medium text-[#fafafa] transition-all duration-200 hover:border-white/22 hover:bg-white/[0.07] active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc]"
        >
          <GitBranch className="size-4 text-[#b8b6c7]" strokeWidth={1.75} aria-hidden="true" />
          <span>{t(`${prefix}.github`)}</span>
        </button>

        <p className="mt-5 text-center text-sm text-[#9290a4]">
          {t(registering ? "register.has_account" : "login.no_account")}{" "}
          <Link
            className="font-medium text-[#c084fc] transition-colors hover:text-[#d8b4fe] hover:underline underline-offset-4"
            href={switchHref}
          >
            {t(registering ? "register.sign_in" : "login.create")}
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
