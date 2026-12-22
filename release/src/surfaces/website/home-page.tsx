"use client";

import Link from "next/link";
import { MessageSquare, Zap, Brain, Code, ArrowRight } from "lucide-react";
import GradientText from "@/components/GradientText";
import BorderGlow from "@/components/BorderGlow";
import type { Locale } from "@/lib/i18n";
import { translatedText } from "@/lib/i18n";
import { PublicSiteShell } from "./public-site-shell";
import { usePublicLocale } from "./public-locale";

function createT(locale: Locale) {
  return (key: string) => translatedText(locale, key);
}

/* ───────── Page ───────── */
export default function HomePage() {
  return (
    <PublicSiteShell localeMode="bilingual" headerOffset={false}>
      <HomePageContent />
    </PublicSiteShell>
  );
}

function HomePageContent() {
  const { locale } = usePublicLocale();
  const t = createT(locale);

  const tagRow1 = [t("tag.smart_reply"), t("tag.auto_learn"), t("tag.escalation"), t("tag.multi_lang"), t("tag.context"), t("tag.analytics"), t("tag.knowledge_base"), t("tag.seo_articles")];
  const tagRow2 = [t("tag.email_alert"), t("tag.chat_widget"), t("tag.custom_theme"), t("tag.csv_import"), t("tag.url_crawl"), t("tag.multi_agent"), t("tag.doc_upload"), t("tag.weekly_report")];

  const features = [
    { span: "lg:col-span-2", title: t("feat.smart"), desc: t("feat.smart_desc"), preview: "tags" },
    { title: t("feat.chat"), desc: t("feat.chat_desc"), preview: "chat" },
    { title: t("feat.knowledge"), desc: t("feat.knowledge_desc"), preview: "knowledge" },
    { title: t("feat.models"), desc: t("feat.models_desc"), preview: "bars" },
    { title: t("feat.analytics"), desc: t("feat.analytics_desc"), preview: "analytics" },
    { title: t("feat.seo"), desc: t("feat.seo_desc"), preview: "seo" },
  ] as { span?: string; title: string; desc: string; preview: string }[];

  const steps = [
    { step: "01", title: t("step.1_title"), desc: t("step.1_desc"), icon: Code, code: locale === 'zh' ? '网站 → 创建工作区 → 设置目标' : 'website → workspace → goals' },
    { step: "02", title: t("step.2_title"), desc: t("step.2_desc"), icon: Brain, code: locale === "zh" ? "添加资料 → 核对 → 提交修订" : "add sources → review → submit" },
    { step: "03", title: t("step.3_title"), desc: t("step.3_desc"), icon: MessageSquare, code: locale === "zh" ? "测试回答 → 核对 → 再上线" : "test answers → verify → launch" },
    { step: "04", title: t("step.4_title"), desc: t("step.4_desc"), icon: Zap, code: locale === "zh" ? "核对 → 测试 → 批准 → 改进" : "review → test → approve → improve" },
  ];

  const faqItems = [
    { question: t("landing.faq_1_q"), answer: t("landing.faq_1_a") },
    { question: t("landing.faq_2_q"), answer: t("landing.faq_2_a") },
    { question: t("landing.faq_3_q"), answer: t("landing.faq_3_a") },
  ];

  const topics = locale === "zh"
    ? ["商品规格", "安装指南", "配送区域", "运费与时效", "退换货政策", "人工接管"]
    : ["Product details", "Setup guides", "Delivery regions", "Shipping fees and timing", "Returns policies", "Human handoff"];

  return (
    <main className="flex-1">
      {/* ───────── Hero ───────── */}
      <section className="relative pt-32 pb-24 px-6 overflow-hidden">
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[800px] h-[600px] bg-purple-600/15 rounded-full blur-[120px]" />
          <div className="absolute top-1/3 left-1/3 w-[400px] h-[400px] bg-violet-600/10 rounded-full blur-[100px]" />
          <div className="absolute bottom-0 right-1/4 w-[500px] h-[300px] bg-purple-800/10 rounded-full blur-[100px]" />
        </div>

        <div className="max-w-7xl mx-auto relative z-10">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <div className="inline-flex flex-wrap items-center gap-2 mb-8">
                <span className="shrink-0 whitespace-nowrap px-3 py-1 bg-[#191923] border border-[#343241] rounded-full text-xs font-mono text-green-400 uppercase tracking-wider">
                  {t("landing.new")}
                </span>
                <span className="text-sm text-[#b8b6c7] font-mono flex items-center gap-1">
                  {t("landing.multi_model")} <ArrowRight className="w-3 h-3 shrink-0" />
                </span>
              </div>

              <h1 className="text-4xl md:text-5xl lg:text-[3.5rem] font-bold leading-[1.1] tracking-tight mb-6">
                <GradientText
                  colors={["#c084fc", "#f0abfc", "#818cf8", "#c084fc"]}
                  animationSpeed={6}
                  className="inline"
                >
                  {t("landing.hero_line1")}
                </GradientText>
                <br />
                {t("landing.hero_line2")}
                <br />
                {t("landing.hero_line3_pre")}{" "}
                <GradientText
                  colors={["#c084fc", "#f0abfc", "#818cf8", "#c084fc"]}
                  animationSpeed={6}
                  className="inline"
                >
                  {t("landing.hero_line3")}
                </GradientText>
              </h1>

              <p className="text-lg text-[#b8b6c7] leading-relaxed mb-10 max-w-md">
                {t("landing.hero_desc")}
              </p>

              <Link
                href="/start"
                className="inline-flex items-center gap-2 px-7 py-3.5 bg-gradient-to-r from-purple-600 to-purple-500 text-white rounded-full font-medium text-base hover:from-purple-500 hover:to-purple-400 transition-all shadow-xl shadow-purple-500/25 focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
              >
                {t("landing.start_building")}
              </Link>
            </div>

            {/* Code Preview with BorderGlow */}
            <BorderGlow
              className="max-w-md"
              backgroundColor="#12121a"
              borderRadius={16}
              glowColor="270 70 65"
              colors={["#c084fc", "#f0abfc", "#818cf8"]}
              glowIntensity={0.8}
              animated
            >
              <div id="code">
                <div className="flex items-center justify-between px-5 py-3 border-b border-white/[0.06]">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-white/10" />
                    <div className="w-3 h-3 rounded-full bg-white/10" />
                    <div className="w-3 h-3 rounded-full bg-white/10" />
                  </div>
                  <span className="text-xs font-mono text-white/30">index.html</span>
                </div>
                <div className="p-6 font-mono text-sm leading-7">
                  <div className="text-white/30">{t("landing.code_comment")}</div>
                  <div>
                    <span className="text-purple-400">{'<'}</span>
                    <span className="text-purple-300">script</span>
                  </div>
                  <div className="pl-6">
                    <span className="text-green-400">src</span>
                    <span className="text-white/40">=</span>
                    <span className="text-amber-300">{'"https://ai-customer-service-neon.vercel.app/widget.js"'}</span>
                  </div>
                  <div className="pl-6">
                    <span className="text-green-400">data-api-key</span>
                    <span className="text-white/40">=</span>
                    <span className="text-amber-300">{'"YOUR_PUBLIC_WIDGET_KEY"'}</span>
                  </div>
                  <div className="pl-6">
                    <span className="text-green-400">data-position</span>
                    <span className="text-white/40">=</span>
                    <span className="text-amber-300">{'"bottom-right"'}</span>
                  </div>
                  <div className="pl-6">
                    <span className="text-green-400">data-theme</span>
                    <span className="text-white/40">=</span>
                    <span className="text-amber-300">{'"dark"'}</span>
                  </div>
                  <div>
                    <span className="text-purple-400">{'>'}</span>
                    <span className="text-purple-400">{'</'}</span>
                    <span className="text-purple-300">script</span>
                    <span className="text-purple-400">{'>'}</span>
                  </div>
                  <div className="mt-4 text-white/30">{t("landing.code_done")}</div>
                </div>
                <div className="px-5 py-3 border-t border-white/[0.06] text-right">
                  <span className="text-xs font-mono text-white/20">{t("landing.code_copy")}</span>
                </div>
              </div>
            </BorderGlow>
          </div>
        </div>
      </section>

      {/* ───────── Support topics ───────── */}
      <section className="py-12 border-t border-white/5">
        <div className="max-w-7xl mx-auto px-6 mb-6">
          <p className="text-xs font-mono text-white/20 uppercase tracking-widest">{t("landing.trusted_by")}</p>
        </div>
        <div className="relative mask-fade-x overflow-hidden">
          <div className="flex animate-marquee w-max">
            {[...topics, ...topics].map((topic, i) => (
              <div key={i} aria-hidden={i >= topics.length ? true : undefined} className="flex items-center justify-center px-10 shrink-0">
                <span className="text-lg font-semibold text-white/15 whitespace-nowrap tracking-wide">
                  {topic}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── What's Inside ───────── */}
      <section id="features" className="py-24 px-6 scroll-mt-24">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-16">
            {t("landing.whats_inside")}
          </h2>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f) => (
              <div
                key={f.title}
                className={`group bg-[#12121a] border border-white/[0.06] rounded-2xl p-6 hover:border-purple-500/20 transition-all duration-300 flex flex-col ${f.span || ""}`}
              >
                <div className="h-36 flex flex-col justify-end mb-6 overflow-hidden rounded-xl" aria-label={t("landing.preview_aria")}>
                  <FeaturePreview type={f.preview} tagRow1={tagRow1} tagRow2={tagRow2} t={t} />
                </div>

                <h3 className="font-semibold text-white text-base mb-2">{f.title}</h3>
                <p className="text-sm text-white/40 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── How It Works ───────── */}
      <section className="py-24 px-6 border-t border-white/5">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
            {t("landing.how_it_works")}
          </h2>
          <p className="text-lg text-[#b8b6c7] mb-16 max-w-lg">
            {t("landing.how_desc")}{" "}
            {locale === "zh" ? "查看" : "See the"}{" "}
            <Link href="/customer-service-chatbot" className="rounded text-purple-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400">
              {locale === "zh" ? "客服聊天机器人指南（英文）" : "customer service chatbot guide"}
            </Link>
            {locale === "zh" ? "，了解退换货如何转人工。批量采购可以试用" : " for return handoffs. For bulk orders, try the "}
            <Link href="/quote-request-form" className="rounded text-purple-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400">
              {locale === "zh" ? "询价表模板（英文）" : "quote request form template"}
            </Link>
            {locale === "zh" ? "。" : "."}
          </p>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {steps.map((s, i) => (
              <div key={s.step} className="relative">
                {i < steps.length - 1 && (
                  <div className="hidden lg:block absolute top-12 -right-2 z-10 text-white/10">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                )}
                <BorderGlow
                  backgroundColor="#12121a"
                  borderRadius={16}
                  glowColor="270 70 65"
                  colors={["#c084fc", "#f0abfc", "#818cf8"]}
                  glowIntensity={0.6}
                  className="h-full"
                >
                  <div className="p-6 h-full flex flex-col">
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
                        <s.icon className="w-5 h-5 text-purple-400" />
                      </div>
                      <span className="text-2xl font-bold text-white/[0.06] font-mono">{s.step}</span>
                    </div>
                    <h3 className="font-semibold text-white text-base mb-2">{s.title}</h3>
                    <p className="text-sm text-white/40 leading-relaxed mb-4 flex-1">{s.desc}</p>
                    <div className="px-3 py-2 bg-[#0a0a0f] border border-white/[0.06] rounded-lg">
                      <span className="text-xs font-mono text-purple-400/60">{s.code}</span>
                    </div>
                  </div>
                </BorderGlow>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── Common questions ───────── */}
      <section id="faq" className="py-24 px-6 border-t border-white/5 scroll-mt-24">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-12">
            {t("landing.loved_by")}
          </h2>

          <div className="grid md:grid-cols-3 gap-4">
            {faqItems.map((item) => (
              <FaqCard key={item.question} question={item.question} answer={item.answer} />
            ))}
          </div>
        </div>
      </section>

      {/* ───────── CTA ───────── */}
      <section className="py-24 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="relative bg-[#12121a] border border-white/[0.06] rounded-3xl p-12 md:p-20 overflow-hidden text-center">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[400px] h-[200px] bg-purple-600/10 rounded-full blur-[80px]" />
            <div className="relative z-10">
              <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-6">
                {t("landing.ready_title")}
                <br />
                {t("landing.ready_title2")}
              </h2>
              <p className="text-white/40 text-lg mb-10 max-w-md mx-auto">
                {t("landing.ready_desc")}
              </p>
              <Link
                href="/start"
                className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-purple-600 to-purple-500 text-white rounded-full font-medium hover:from-purple-500 hover:to-purple-400 transition-all shadow-xl shadow-purple-500/25"
              >
                {t("landing.get_started_free")}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

/* ───────── Sub-components ───────── */

function FeaturePreview({ type, tagRow1, tagRow2, t }: { type: string; tagRow1: string[]; tagRow2: string[]; t: (key: string) => string }) {
  if (type === "tags") {
    return (
      <div className="space-y-3 mask-fade-x">
        <div className="flex animate-scroll-left w-max">
          {[...tagRow1, ...tagRow1].map((tag, i) => (
            <span key={i} className="px-3 py-1.5 border border-white/10 rounded-full text-xs font-mono text-white/50 mr-2 shrink-0 whitespace-nowrap">
              {tag}
            </span>
          ))}
        </div>
        <div className="flex animate-scroll-right w-max">
          {[...tagRow2, ...tagRow2].map((tag, i) => (
            <span key={i} className="px-3 py-1.5 border border-white/10 rounded-full text-xs font-mono text-white/50 mr-2 shrink-0 whitespace-nowrap">
              {tag}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (type === "chat") {
    return (
      <div className="w-full space-y-2.5">
        <div className="flex justify-end">
          <div className="bg-purple-500/20 border border-purple-500/15 rounded-2xl rounded-br-md px-3 py-2 max-w-[75%]">
            <p className="text-[11px] text-white/50">{t("landing.preview_chat_q")}</p>
          </div>
        </div>
        <div className="flex justify-start">
          <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl rounded-bl-md px-3 py-2 max-w-[80%]">
            <p className="text-[11px] text-green-400/60 font-medium mb-0.5">AI</p>
            <p className="text-[11px] text-white/40">{t("landing.preview_chat_a")}</p>
          </div>
        </div>
        <div className="flex justify-start">
          <div className="bg-amber-500/10 border border-amber-500/15 rounded-lg px-2.5 py-1.5">
            <p className="text-[10px] text-amber-400/70 font-mono">{t("landing.preview_chat_escalate")}</p>
          </div>
        </div>
      </div>
    );
  }

  if (type === "knowledge") {
    const sources = [
      { icon: "📄", label: "CSV", color: "border-green-500/20 bg-green-500/5" },
      { icon: "🔗", label: "URL", color: "border-blue-500/20 bg-blue-500/5" },
      { icon: "📝", label: t("landing.preview_kb_doc"), color: "border-purple-500/20 bg-purple-500/5" },
      { icon: "📋", label: t("landing.preview_kb_text"), color: "border-amber-500/20 bg-amber-500/5" },
    ];
    return (
      <div className="w-full">
        <div className="grid grid-cols-4 gap-2 mb-3">
          {sources.map((s) => (
            <div key={s.label} className={`flex flex-col items-center gap-1 p-2 rounded-lg border ${s.color}`}>
              <span className="text-base" aria-hidden="true">{s.icon}</span>
              <span className="text-[10px] font-mono text-white/40">{s.label}</span>
            </div>
          ))}
        </div>
        <div className="bg-white/[0.03] border border-white/[0.06] rounded-lg p-2">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-green-400/60 animate-pulse" />
            <span className="text-[10px] font-mono text-white/30">{t("landing.preview_kb_extracting")}</span>
          </div>
          <div className="flex gap-1 mt-1.5">
            {[65, 80, 45, 90, 70].map((w, i) => (
              <div key={i} className="h-1 rounded-full bg-purple-500/15" style={{ width: `${w}%` }}>
                <div className="h-full rounded-full bg-purple-500/30 animate-pulse-width" style={{ animationDelay: `${i * 0.3}s` }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (type === "bars") {
    const models = [
      { name: "DeepSeek", color: "bg-purple-500/40", track: "bg-purple-500/10" },
      { name: "Claude", color: "bg-green-500/40", track: "bg-green-500/10" },
      { name: "GPT-4o", color: "bg-amber-500/40", track: "bg-amber-500/10" },
    ];
    return (
      <div className="space-y-3 w-full">
        {models.map((m, i) => (
          <div key={m.name} className={`flex items-center gap-2 px-3 py-2 rounded-lg ${i === 0 ? "bg-white/[0.03] border border-white/[0.06]" : ""}`}>
            <div className={`w-2 h-2 rounded-full ${m.color}`} />
            <span className="text-xs font-mono text-white/40 w-16 shrink-0">{m.name}</span>
            <div className={`flex-1 h-1 rounded-full ${m.track} overflow-hidden`}>
              <div className={`h-full rounded-full ${m.color} animate-pulse-width`} style={{ animationDelay: `${i * 0.5}s` }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (type === "analytics") {
    const sentiments = [
      { label: t("landing.preview_analytics_pos"), pct: 68, color: "bg-green-500/40" },
      { label: t("landing.preview_analytics_neu"), pct: 24, color: "bg-blue-500/30" },
      { label: t("landing.preview_analytics_neg"), pct: 8, color: "bg-red-500/30" },
    ];
    return (
      <div className="w-full">
        <div className="flex items-center gap-3 mb-3">
          <div className="text-2xl font-bold text-white/40">{t("landing.preview_analytics_sample")}</div>
          <div className="text-[10px] font-mono text-green-400/50 leading-tight">
            {t("landing.preview_analytics_caption_1")}<br />{t("landing.preview_analytics_caption_2")}
          </div>
        </div>
        <div className="space-y-2">
          {sentiments.map((s) => (
            <div key={s.label} className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-white/30 w-14 shrink-0">{s.label}</span>
              <div className="flex-1 h-1.5 rounded-full bg-white/[0.04] overflow-hidden">
                <div className={`h-full rounded-full ${s.color}`} style={{ width: `${s.pct}%` }} />
              </div>
              <span className="text-[10px] font-mono text-white/20 w-8 text-right">{s.pct}%</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === "seo") {
    return (
      <div className="w-full">
        <div className="bg-[#0a0a0f] border border-white/[0.06] rounded-lg p-3 mb-2">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="w-1.5 h-1.5 rounded-full bg-green-400/60" />
            <span className="text-[10px] font-mono text-white/30">{t("landing.preview_seo_badge")}</span>
          </div>
          <p className="text-[11px] text-white/50 font-medium leading-snug mb-1">{t("landing.preview_seo_title")}</p>
          <p className="text-[10px] text-white/30 leading-snug">{t("landing.preview_seo_note")}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1 rounded-full bg-purple-500/10 overflow-hidden">
            <div className="h-full w-3/4 rounded-full bg-purple-500/30 animate-pulse-width" />
          </div>
          <span className="text-[10px] font-mono text-white/30">{t("landing.preview_seo_footer")}</span>
        </div>
      </div>
    );
  }

  return null;
}

function FaqCard({ question, answer }: { question: string; answer: string }) {
  return (
    <article className="bg-[#12121a] border border-white/[0.06] rounded-2xl p-6 flex flex-col">
      <h3 className="text-base font-semibold text-white leading-snug mb-3">{question}</h3>
      <p className="text-sm text-white/60 leading-relaxed">{answer}</p>
    </article>
  );
}
