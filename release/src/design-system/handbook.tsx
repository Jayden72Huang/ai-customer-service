"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { ArrowRight, Check, Copy, Download, FileText, BookOpen, MessageSquare, Settings2, FlaskConical, Loader2, RotateCcw, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { designSystem, designVariables } from "./tokens";
import { brandAssetUrl, resolveBrandAsset } from "@/shared/brand-asset";
import { ModelSelect, Panel, StatusBadge, TextField } from "./components";
import { handbookStyles } from "./styles";

const mindAsset = resolveBrandAsset("console.identity");
const mindAssetSrc = brandAssetUrl(mindAsset);

type Section = "vi" | "design" | "components" | "interaction";
const sections: { id: Section; label: string }[] = [{ id: "vi", label: "品牌 VI" }, { id: "design", label: "设计参数" }, { id: "components", label: "组件样板" }, { id: "interaction", label: "交互流程" }];
const sampleRows = [{ title: "配送范围 · FAQ", state: "success", text: "已确认" }, { title: "产品兼容性 · 来源修订", state: "warning", text: "待审核" }, { title: "品牌模型连接", state: "neutral", text: "未连接" }] as const;

export default function DesignHandbook() {
  const [section, setSection] = useState<Section>("vi");
  const [density, setDensity] = useState<"compact" | "comfortable">("compact");
  const [model, setModel] = useState("deepseek");
  const [name, setName] = useState("");
  const [fieldError, setFieldError] = useState(false);
  const [note, setNote] = useState("");
  const [question, setQuestion] = useState("这个产品可以配送到哪些国家？");
  const [state, setState] = useState<"idle" | "busy" | "success" | "error" | "cancelled">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    function sync() { const hash = location.hash.slice(1); if (sections.some(s => s.id === hash)) { setSection(hash as Section); setNote(""); } }
    sync(); window.addEventListener("hashchange", sync);
    return () => { window.removeEventListener("hashchange", sync); if (timer.current) clearTimeout(timer.current); };
  }, []);
  function simulate(fail: boolean) {
    if (timer.current) clearTimeout(timer.current);
    setState("busy");
    timer.current = setTimeout(() => setState(fail ? "error" : "success"), 900);
  }
  function cancel() { if (timer.current) clearTimeout(timer.current); setState("cancelled"); }
  async function copyReport() {
    try { await navigator.clipboard.writeText("# AI Service · 运营周报样例\n\n数据：设计演示，无真实访客或服务连接。\n\n- 知识状态：待审核\n- 模型状态：未连接\n- 下一步：验证资料来源与人工接管。\n"); setNote("已复制 Markdown 演示样例，没有真实运营数据。"); }
    catch { setNote("浏览器未允许复制；本次未复制内容。"); }
  }
  const control = designSystem.density[density];
  return <div className="aics-ds ds-page" style={{ ...designVariables, "--ds-control": `${control.control}px`, "--ds-row": `${control.row}px` } as CSSProperties}>
    <style>{handbookStyles}</style>
    <a className="ds-skip" href="#handbook-main">跳到样板内容</a>
    <header className="ds-header"><div className="ds-brand"><Image src={mindAssetSrc} width={28} height={28} alt="MIND 细颗粒暗紫侧脸残影" style={{ borderRadius: 6, objectFit: "cover" }} /><strong>AI Service / Replynth</strong><span className="ds-subtle">Design system / 设计规范</span></div><span className="ds-status"><span className="ds-dot" />v0.2 · 暗紫与 MIND 方向已确认</span></header>
    <nav className="ds-nav" aria-label="设计手册分类"><div className="ds-nav-links">{sections.map(s => <a key={s.id} href={`#${s.id}`} aria-current={section === s.id ? "page" : undefined} onClick={() => { setSection(s.id); setNote(""); }}>{s.label}</a>)}</div><span className="ds-status">参考 Neon 结构 · 独立暗紫视觉</span></nav>
    <main id="handbook-main" className="ds-main">
      <div className="ds-hero"><div><div className="ds-eyebrow">Dark violet / Calm operations</div><h1>{({ vi: "把品牌，变成一套规则。", design: "参数统一，界面才会统一。", components: "同一套组件，完成每次操作。", interaction: "每一步，都有明确的反馈。" })[section]}</h1><p>为品牌后台、站内管理插件与客服工作流建立共同语言。暗紫色与 MIND 细颗粒残影已确认；以下尺寸与密度为建议值，业务数据均为演示。</p></div><div className="ds-version">AI Self-Evolution Customer Service<br />Design handbook · 23 Nov 2026<br />Token version {designSystem.version}</div></div>
      {section === "vi" && <div className="ds-grid">
        <Panel title="01 / 品牌识别" description="暗紫与 MIND 1:1 细颗粒侧脸残影已确认；官网保留 AI Service，Replynth 暂为工作名。"><div className="ds-stack"><div className="ds-logo-plate"><Image src={mindAssetSrc} alt="MIND 细颗粒暗紫侧脸残影 1:1 原图" width={48} height={48} style={{ borderRadius: 8, objectFit: "contain" }} /><span className="ds-brand-word">AI Service / Replynth</span></div><div className="ds-row"><Image src="/logo.svg" alt="遗留 16 像素旧标志" width={16} height={16} /><Image src="/logo.svg" alt="遗留 24 像素旧标志" width={24} height={24} /><Image src="/logo.svg" alt="遗留 32 像素旧标志" width={32} height={32} /><span className="ds-note">16 / 24 / 32 px · 遗留 SVG（MIND 透明小标记待单独验收）</span></div><p>可靠、可解释、持续改进。官网页头使用 MIND 紧凑裁切；正文、表格与控件不叠加像素抖动。</p><div className="ds-callout">状态：暗紫与 MIND 方向已确认；正式品牌名、独立透明小标记与 favicon 待用户决定。</div></div></Panel>
        <Panel title="02 / 主要操作" description="紫色用于主操作、选中与焦点；成功与错误使用独立语义色。"><div className="ds-stack"><TextField id="vi-brand" label="品牌名称" value={name} onChange={e => setName(e.target.value)} placeholder="输入你的品牌名称" hint="样例输入，仅在本页保留。" /><div className="ds-row"><Button onClick={() => setNote("演示：品牌资料可进入下一步，本页没有创建品牌。")}>继续配置<ArrowRight size={14} /></Button><Button variant="outline" onClick={() => setNote("演示已保留在当前页面，未保存到服务器。")}>稍后继续</Button></div><StatusBadge state="warning">知识内容待品牌审核</StatusBadge><div className="ds-action-note" role="status">{note}</div></div></Panel>
        <div className="ds-span"><Panel title="03 / 暗紫色与中性色" description="品牌紫保持 #A855F7；实心按钮采用更深的紫色，保证白色按钮文字易读。"><div className="ds-palette">{([['品牌强调', designSystem.colors.brand], ['主按钮', designSystem.colors.primary], ['页面背景', designSystem.colors.background], ['内容表面', designSystem.colors.surface], ['焦点 / 引用', designSystem.colors.focus]] as const).map(([label, color]) => <div key={label}><div className="ds-swatch" style={{ background: color }} /><div className="ds-color-name">{label}</div><code>{color}</code></div>)}</div></Panel></div>
        <Panel title="04 / 应用触点" description="插件与 Dashboard 共用组件；此处是应用示意，不是已完成的插件。"><div className="ds-stack"><div className="ds-demo-window"><div className="ds-window-bar"><MessageSquare size={14} />品牌站内管理插件 · 示意</div><div className="ds-chat"><div className="ds-spread"><strong>当前页面的客服</strong><StatusBadge state="neutral">未连接</StatusBadge></div><div className="ds-quote">从这个页面提问，检查回答引用了哪些品牌资料。</div><Button variant="outline" onClick={() => { setSection("interaction"); location.hash = "interaction"; }}>查看调试流程<ArrowRight size={14} /></Button></div></div></div></Panel>
        <Panel title="05 / 表达与图形" description="后台采用精简图标与真实状态，信息有据可查。"><div className="ds-stack"><div className="ds-icon-grid">{[[MessageSquare, "对话"], [BookOpen, "知识"], [FlaskConical, "评测"], [FileText, "报表"], [Settings2, "配置"]].map(([Icon, text]) => { const I = Icon as typeof MessageSquare; return <div key={text as string} className="ds-icon-label"><I size={20} strokeWidth={1.5} /><span>{text as string}</span></div>; })}</div><p>推荐：“测试完成，查看结果后再启用。”</p><p>避免：“AI 已全面进化，转化率必然提升。”</p><div className="ds-callout">界面截图与流程图优先。运营图表必须注明来源、期间和缺失项。</div></div></Panel>
      </div>}
      {section === "design" && <div className="ds-grid">
        <Panel title="字体与层级" description="沿用已安装的 Geist；中文用系统字体回退，不再让 Inter 覆盖主字体。"><div>{[['页面标题', '28 / 36', 28], ['区块标题', '20 / 28', 20], ['正文与表格', '14 / 22', 14], ['说明与标签', '12 / 18', 12]].map(([label, spec, size]) => <div className="ds-type-line" key={label}><span style={{ fontSize: Number(size) }}>{label}</span><code>{spec}</code></div>)}</div></Panel>
        <Panel title="间距、边界与动态" description="项目建议值，不包装为 Neon 或浏览器的强制规范。"><div className="ds-stack"><p>间距：4 / 8 / 12 / 16 / 24 / 32 / 48 px</p><p>控件圆角 8 px · 面板圆角 12 px · 描边 1 px</p><p>控件反馈 120–180 ms；没有装饰性自动入场动画。</p><p>焦点使用 2 px 淡紫色轮廓，向外偏移 3 px。</p><p>表格数字使用等宽数字；窄屏保留列标题并横向滚动。</p><div className="ds-callout">减少动态效果时保留内容与状态。本手册只做部分可用性检查，不声明完整 WCAG 合规。</div></div></Panel>
        <div className="ds-span"><Panel title="密度比较" description="同一内容切换密度：建议后台默认紧凑，首次配置与窄插件采用舒展。"><div className="ds-stack"><div className="ds-density-options"><button className="ds-density-option" aria-pressed={density === "compact"} onClick={() => setDensity("compact")}>紧凑 · 32 px 控件</button><button className="ds-density-option" aria-pressed={density === "comfortable"} onClick={() => setDensity("comfortable")}>舒展 · 40 px 控件</button></div><div className="ds-density-demo ds-stack"><div className="ds-row"><div style={{ flex: 1, minWidth: 160 }}><ModelSelect value={model} onChange={setModel} /></div><Button variant="outline" onClick={() => setNote("密度示例，不会连接模型。")}>测试配置</Button></div><SampleTable /></div></div></Panel></div>
      </div>}
      {section === "components" && <div className="ds-grid">
        <Panel title="按钮与操作" description="复用现有 shadcn / Base UI Button，主操作不使用发光渐变。"><div className="ds-row"><Button onClick={() => setNote("演示：草稿保存在本页，未连接服务器。")}>保存草稿</Button><Button variant="outline" onClick={() => setNote("已取消演示操作；输入内容保留。")}>取消</Button><Button variant="ghost" onClick={copyReport}><Copy size={14} />复制 MD</Button><Button disabled>尚不可启用</Button><Button variant="outline" aria-label="下载按钮演示" onClick={() => setNote("下载按钮样式演示，没有生成业务文件。 ")}><Download size={14} /></Button></div><div className="ds-action-note" role="status">{note}</div></Panel>
        <Panel title="输入与校验" description="错误与输入关联；取消和失败时保留用户输入。"><div className="ds-stack"><TextField id="component-brand" label="品牌名称" placeholder="输入品牌名称" value={name} onChange={e => { setName(e.target.value); setFieldError(false); }} error={fieldError ? "请输入品牌名称后再继续。" : undefined} /><Button variant="outline" onClick={() => { setFieldError(!name.trim()); setNote(name.trim() ? "样例校验通过，未创建品牌。" : "品牌名称为空，请检查输入。"); }}>校验输入</Button><TextField id="disabled-key" label="模型连接（脱敏样例）" value="品牌自带连接 · •••• demo" disabled /></div></Panel>
        <Panel title="模型选择器" description="Base UI Select：键盘选择、Escape 退出、焦点返回。仅切换样例状态。"><div className="ds-stack"><ModelSelect value={model} onChange={setModel} /><p className="ds-note">当前样例：{model}。未连接模型服务，不会产生费用。</p><ModelSelect value={model} onChange={setModel} disabled /></div></Panel>
        <Panel title="状态与反馈" description="文字＋图标共同表达，不依赖颜色识别结果。"><div className="ds-stack"><StatusBadge state="success">测试通过 · 示例</StatusBadge><StatusBadge state="warning">待品牌审核</StatusBadge><StatusBadge state="danger">连接失败，可重试</StatusBadge><StatusBadge state="neutral">尚未测量</StatusBadge><div className="ds-pending"><p>还没有知识来源</p><p className="ds-note">先添加一份品牌确认的产品说明，再开始回答测试。</p></div></div></Panel>
        <div className="ds-span"><Panel title="知识条目表" description="静态内容样例；真实列表后续统一使用分页、筛选和空/错/加载状态。"><SampleTable /></Panel></div>
      </div>}
      {section === "interaction" && <div className="ds-grid">
        <Panel title="回答调试 → 候选改进" description="本地交互演示，不访问数据库、不调用模型、不修改线上知识。"><div className="ds-stack"><div className="ds-progress">{['输入问题', '等待结果', '检查依据', '提交审核'].map((s,i) => <span className="ds-step" key={s} data-active={(state === 'busy' ? 1 : state === 'success' ? 2 : 0) === i}>{i+1}. {s}</span>)}</div><label htmlFor="sample-question">演示问题</label><textarea id="sample-question" className="ds-input ds-textarea" value={question} onChange={e => setQuestion(e.target.value)} /><ModelSelect value={model} onChange={setModel} disabled={state === 'busy'} /><div className="ds-row"><Button disabled={!question.trim() || state === 'busy'} onClick={() => simulate(false)}>{state === 'busy' ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />}{state === 'busy' ? '正在演示…' : '运行成功样例'}</Button><Button variant="outline" disabled={state === 'busy' || !question.trim()} onClick={() => simulate(true)}>模拟失败</Button>{state === 'busy' && <Button variant="ghost" onClick={cancel}>取消测试</Button>}</div><div className="ds-result" role="status" aria-live="polite">{state === 'idle' && <p>输入问题后运行样例，观察等待、结果、失败和重试。</p>}{state === 'busy' && <StatusBadge state="warning">正在模拟等待，约一秒</StatusBadge>}{state === 'success' && <div className="ds-stack"><StatusBadge state="success">演示测试完成</StatusBadge><p>此处展示依据明确的回答。真实配送范围必须来自品牌确认的政策，不能由演示编造。</p><div className="ds-quote"><BookOpen size={14} /> 来源样例：配送政策 · 候选版本 v2 · 尚未启用</div><Button variant="outline" onClick={() => setNote("演示：已进入待审核状态；未上传或启用任何内容。 ")}><Check size={14} />提交审核样例</Button></div>}{state === 'error' && <div className="ds-stack"><StatusBadge state="danger">演示连接失败</StatusBadge><p>问题与模型选择已保留，可以重试。</p><Button variant="outline" onClick={() => simulate(false)}><RotateCcw size={14} />重试样例</Button></div>}{state === 'cancelled' && <p>演示已取消，问题内容保留，可以重新测试。</p>}</div><div className="ds-action-note" role="status">{note}</div></div></Panel>
        <Panel title="交互约定" description="Dashboard、插件和后续内页都按这套顺序实现。"><div className="ds-stack"><h3>01 · 输入先保留</h3><p>失败、取消、切换视图不应悄悄清空草稿；离开有未保存修改的页面时明确提示。</p><h3>02 · 测试与生效分开</h3><p>点击测试只运行候选配置；模型、规则与知识的线上启用单独确认。</p><h3>03 · 结果要有来源</h3><p>展示来源文档、知识版本和测试条件。未连接、未测量、失败与零值分别表达。</p><h3>04 · 每个动作有恢复路径</h3><p>忙碌时阻止重复提交；支持取消和重试；有影响的变更提供版本记录与回滚。</p><div className="ds-callout">此页确认的是组件行为与视觉规范，不是品牌入驻或模型服务的实际验收。</div></div></Panel>
      </div>}
      <footer className="ds-footer"><span>品牌暗紫色已确认 · 控件与密度参数待样板确认</span><a href="https://ui.shadcn.com/docs" target="_blank" rel="noreferrer">组件基础：shadcn / Base UI <ExternalLink size={12} style={{ display: 'inline' }} /></a></footer>
    </main>
  </div>;
}
function SampleTable() {
  return <div className="ds-table-scroll"><table className="ds-rule-table"><caption className="sr-only">知识与模型状态的静态设计样例</caption><thead><tr><th scope="col">条目</th><th scope="col">版本</th><th scope="col">状态</th></tr></thead><tbody>{sampleRows.map((row,i) => <tr key={row.title}><td>{row.title}</td><td className="ds-mono">{i === 2 ? '—' : `v${i+1}`}</td><td><StatusBadge state={row.state}>{row.text}</StatusBadge></td></tr>)}</tbody></table></div>;
}
