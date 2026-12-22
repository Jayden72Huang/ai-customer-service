"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { brandAssetUrl, resolveBrandAsset } from "@/shared/brand-asset";

const markAsset = resolveBrandAsset("website.mark");
const markSrc = brandAssetUrl(markAsset);

export interface AuthHighlight {
  icon: ReactNode;
  title: string;
  description: string;
}

export function AuthShell({
  title,
  description,
  nextStepLabel,
  highlights,
  children,
}: {
  title: string;
  description: string;
  nextStepLabel?: string;
  highlights?: readonly AuthHighlight[];
  languageLabel?: string;
  onLanguageChange?: () => void;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();

  const reveal = (delay = 0) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.4, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <main className="relative flex flex-1 items-center overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-28 left-[14%] h-[420px] w-[540px] rounded-full bg-purple-600/12 blur-[120px]" />
        <div className="absolute bottom-[-140px] right-[12%] h-[360px] w-[460px] rounded-full bg-violet-700/10 blur-[110px]" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-5xl px-5 py-8 sm:px-6 lg:py-14">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-14">
          {/* Context column */}
          <motion.section className="lg:col-span-5" {...reveal(0)}>
            <div className="flex items-center gap-3.5 lg:block">
              <div className="relative size-11 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#050509] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] lg:mb-6 lg:size-12">
                <Image
                  src={markSrc}
                  alt="ReplyN"
                  width={markAsset.width || 384}
                  height={markAsset.height || 384}
                  sizes="48px"
                  priority
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-[#fafafa] sm:text-3xl lg:text-[2.25rem] lg:leading-[1.12]">
                  {title}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-[#b8b6c7] lg:mt-3 lg:text-base">
                  {description}
                </p>
              </div>
            </div>

            {nextStepLabel && (
              <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[#a855f7]/25 bg-[#191926]/80 px-3.5 py-2 text-xs text-[#d4d2e0] lg:mt-6">
                <ArrowRight
                  className="size-3.5 shrink-0 text-[#c084fc]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{nextStepLabel}</span>
              </div>
            )}

            {highlights && highlights.length > 0 && (
              <ul className="mt-8 hidden divide-y divide-white/[0.07] border-t border-white/[0.07] lg:block">
                {highlights.map((item) => (
                  <li key={item.title} className="flex items-start gap-3.5 py-4">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#12121a] text-[#c084fc]">
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#fafafa]">{item.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#9290a4]">
                        {item.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </motion.section>

          {/* Form surface column */}
          <motion.div className="lg:col-span-7" {...reveal(0.06)}>
            <div className="mx-auto w-full max-w-[440px] lg:ml-auto lg:mr-0">
              {children}
            </div>
          </motion.div>
        </div>
      </div>
    </main>
  );
}
