"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { ArrowRight, BookOpen, CheckCircle2, Globe, Terminal } from "lucide-react";
import BorderGlow from "@/components/BorderGlow";
import { brandAssetUrl, resolveBrandAsset } from "@/shared/brand-asset";
import { usePublicLocale } from "@/surfaces/website/public-locale";

const markAsset = resolveBrandAsset("website.mark");
const markSrc = brandAssetUrl(markAsset);

const onboardingPath = "/dashboard/onboarding";
const callback = { callbackUrl: onboardingPath };

interface StartStep {
  id: string;
  title: string;
  summary: string;
  deliverable: string;
  icon: typeof Globe;
}

const copyByLocale = {
  en: {
    eyebrow: "Self-service workspace",
    headingLead: "Set up your AI",
    headingAccent: "customer service",
    description:
      "Create a workspace, confirm your product and policy docs, and test real answers before adding the widget.",
    primaryAnon: "Create an account",
    secondaryAnon: "Sign in",
    primarySignedIn: "Continue setup",
    secondarySignedIn: "Open dashboard",
    signedInBanner: "Signed in",
    panelLabel: "Setup path",
    panelHeading: "From sign-in to live widget",
    panelSub: "Select a milestone to inspect what you configure next.",
    steps: [
      {
        id: "workspace",
        title: "Create a website workspace",
        summary:
          "Add your brand name and website domain, choose your target market, and pick your main support goal.",
        deliverable: "Workspace & support goal saved",
        icon: Globe,
      },
      {
        id: "knowledge",
        title: "Add approved product and policy docs",
        summary:
          "Import product specs, shipping timelines, and return policies. Review sources and test replies before activation.",
        deliverable: "Reviewed knowledge baseline",
        icon: BookOpen,
      },
      {
        id: "install",
        title: "Test and install your chat widget",
        summary:
          "Confirm answers and human handoff delivery in your workspace, then embed one script tag on your storefront.",
        deliverable: "Verified storefront widget",
        icon: Terminal,
      },
    ] satisfies readonly StartStep[],
  },
  zh: {
    eyebrow: "自助配置工作区",
    headingLead: "自助配置你的",
    headingAccent: "品牌 AI 客服",
    description:
      "创建品牌工作区，导入已核准的商品与政策资料，上线前先用真实问题测试回答效果。",
    primaryAnon: "创建账号",
    secondaryAnon: "登录",
    primarySignedIn: "继续配置",
    secondarySignedIn: "进入控制台",
    signedInBanner: "已登录账号",
    panelLabel: "配置路径",
    panelHeading: "从登录到上线挂件",
    panelSub: "点击下方环节，预览每一步的配置重点。",
    steps: [
      {
        id: "workspace",
        title: "创建品牌网站工作区",
        summary:
          "填写品牌名称和独立站域名，选择目标市场与主要客服目标，建立专属配置空间。",
        deliverable: "完成工作区与服务目标设定",
        icon: Globe,
      },
      {
        id: "knowledge",
        title: "导入已核准的商品与政策资料",
        summary:
          "整理商品规格、配送时效与退换货规则，逐项核对来源并用真实问题测试后再启用。",
        deliverable: "建立可审核的品牌知识基线",
        icon: BookOpen,
      },
      {
        id: "install",
        title: "测试回答并安装客服挂件",
        summary:
          "核验回答质量、对话记录与人工接管触达，确认无误后复制一行脚本嵌入网站。",
        deliverable: "完成验证并嵌入独立站挂件",
        icon: Terminal,
      },
    ] satisfies readonly StartStep[],
  },
} as const;

export function StartExperience({
  signedIn,
  accountLabel,
}: {
  signedIn: boolean;
  accountLabel?: string | null;
}) {
  const { locale } = usePublicLocale();
  const reduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  const copy = copyByLocale[locale];
  const activeStep = copy.steps[activeIndex] ?? copy.steps[0];

  const fadeUp = (delay = 0) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <main className="relative flex flex-1 items-center overflow-hidden">
      {/* Subtle brand-matched obsidian ambient light field */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-24 left-[18%] h-[460px] w-[620px] rounded-full bg-purple-600/12 blur-[120px]" />
        <div className="absolute bottom-[-120px] right-[10%] h-[380px] w-[480px] rounded-full bg-violet-700/10 blur-[110px]" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-6xl px-5 py-10 sm:px-6 lg:py-16">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Left column: Focal value proposition & clear CTA hierarchy */}
          <motion.section
            aria-labelledby="start-heading"
            className="lg:col-span-6"
            {...fadeUp(0)}
          >
            <p className="mb-5 font-mono text-xs uppercase tracking-[0.16em] text-[#c084fc]">
              {copy.eyebrow}
            </p>

            <h1
              id="start-heading"
              className="text-4xl font-bold leading-[1.08] tracking-tight text-[#fafafa] sm:text-5xl lg:text-[3.35rem]"
            >
              {copy.headingLead}{" "}
              <span className="block text-[#c084fc]">{copy.headingAccent}</span>
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-[#b8b6c7] sm:text-lg">
              {copy.description}
            </p>

            {signedIn && (
              <div className="mt-6 inline-flex max-w-full items-center gap-2 rounded-xl border border-white/10 bg-[#12121a] px-3.5 py-2 text-xs text-[#d4d2e0]">
                <CheckCircle2
                  className="size-4 shrink-0 text-[#4ade80]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="font-medium text-[#fafafa]">{copy.signedInBanner}</span>
                {accountLabel && (
                  <span className="truncate font-mono text-[#9290a4]">{accountLabel}</span>
                )}
              </div>
            )}

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              {signedIn ? (
                <>
                  <Link
                    href={onboardingPath}
                    className="group inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#7c3aed] to-[#9333ea] px-7 text-sm font-medium text-white shadow-[0_12px_32px_-8px_rgba(124,58,237,0.55)] transition-all duration-200 hover:from-[#8b5cf6] hover:to-[#a855f7] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc]"
                  >
                    <span>{copy.primarySignedIn}</span>
                    <ArrowRight
                      className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Link>
                  <Link
                    href="/dashboard"
                    className="inline-flex h-12 items-center justify-center whitespace-nowrap rounded-full border border-white/15 bg-white/[0.03] px-7 text-sm font-medium text-[#fafafa] transition-all duration-200 hover:border-white/25 hover:bg-white/[0.07] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc]"
                  >
                    {copy.secondarySignedIn}
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href={{ pathname: "/register", query: callback }}
                    className="group inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#7c3aed] to-[#9333ea] px-7 text-sm font-medium text-white shadow-[0_12px_32px_-8px_rgba(124,58,237,0.55)] transition-all duration-200 hover:from-[#8b5cf6] hover:to-[#a855f7] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc]"
                  >
                    <span>{copy.primaryAnon}</span>
                    <ArrowRight
                      className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Link>
                  <Link
                    href={{ pathname: "/login", query: callback }}
                    className="inline-flex h-12 items-center justify-center whitespace-nowrap rounded-full border border-white/15 bg-white/[0.03] px-7 text-sm font-medium text-[#fafafa] transition-all duration-200 hover:border-white/25 hover:bg-white/[0.07] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc]"
                  >
                    {copy.secondaryAnon}
                  </Link>
                </>
              )}
            </div>
          </motion.section>

          {/* Right column: Interactive setup blueprint framed with ReplyN brand mark */}
          <motion.aside
            aria-labelledby="setup-steps"
            className="lg:col-span-6"
            {...fadeUp(0.08)}
          >
            <BorderGlow
              className="w-full"
              backgroundColor="#12121a"
              borderRadius={20}
              glowColor="270 70 65"
              colors={["#c084fc", "#f0abfc", "#818cf8"]}
              glowIntensity={0.6}
              animated={!reduceMotion}
            >
              <div className="p-6 sm:p-7">
                {/* Brand visual header */}
                <div className="flex items-center gap-4 border-b border-white/[0.07] pb-5">
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#050509] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                    <Image
                      src={markSrc}
                      alt="ReplyN brand mark"
                      width={markAsset.width || 384}
                      height={markAsset.height || 384}
                      sizes="56px"
                      priority
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="setup-steps"
                      className="text-base font-semibold tracking-tight text-[#fafafa]"
                    >
                      {copy.panelHeading}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#9290a4]">
                      {copy.panelSub}
                    </p>
                  </div>
                </div>

                {/* Interactive milestone list */}
                <ol className="mt-5 grid gap-2.5" aria-label={copy.panelLabel}>
                  {copy.steps.map((step, index) => {
                    const Icon = step.icon;
                    const isActive = index === activeIndex;
                    return (
                      <li key={step.id} className="relative">
                        <button
                          type="button"
                          onClick={() => setActiveIndex(index)}
                          aria-pressed={isActive}
                          className={`relative flex w-full items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc] ${
                            isActive
                              ? "border-[#a855f7]/40 bg-[#191926] text-[#fafafa]"
                              : "border-white/[0.06] bg-white/[0.015] text-[#b8b6c7] hover:border-white/15 hover:bg-white/[0.035] hover:text-[#fafafa]"
                          }`}
                        >
                          {isActive && !reduceMotion && (
                            <motion.span
                              layoutId="start-active-rail"
                              className="pointer-events-none absolute inset-y-2.5 left-0 w-[3px] rounded-full bg-[#c084fc]"
                              transition={{ type: "spring", stiffness: 360, damping: 32 }}
                            />
                          )}
                          {isActive && reduceMotion && (
                            <span className="pointer-events-none absolute inset-y-2.5 left-0 w-[3px] rounded-full bg-[#c084fc]" />
                          )}

                          <span
                            className={`flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                              isActive
                                ? "border-[#a855f7]/40 bg-[#7c3aed]/20 text-[#c084fc]"
                                : "border-white/10 bg-white/[0.03] text-[#9290a4]"
                            }`}
                          >
                            <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className="text-sm font-medium leading-snug text-current">
                                {step.title}
                              </span>
                              <span className="font-mono text-[11px] text-[#9290a4]">
                                0{index + 1}
                              </span>
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>

                {/* Active milestone detail footer */}
                <div className="mt-4 min-h-[104px] rounded-xl border border-white/[0.07] bg-[#0b0b12] px-4 py-3.5">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={`${locale}-${activeStep.id}`}
                      initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <p className="text-sm leading-relaxed text-[#d4d2e0]">
                        {activeStep.summary}
                      </p>
                      <p className="mt-2.5 font-mono text-xs text-[#c084fc]">
                        {activeStep.deliverable}
                      </p>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </BorderGlow>
          </motion.aside>
        </div>
      </div>
    </main>
  );
}
