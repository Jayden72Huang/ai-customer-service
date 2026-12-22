"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDown, CircleCheck, CircleAlert, Clock3, Unplug } from "lucide-react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { designVariables } from "./tokens";

export function StatusBadge({ state, children }: { state: "success" | "warning" | "danger" | "neutral"; children: ReactNode }) {
  const Icon = { success: CircleCheck, warning: Clock3, danger: CircleAlert, neutral: Unplug }[state];
  return <span className={`ds-badge ds-${state}`}><Icon size={13} aria-hidden="true" />{children}</span>;
}

export function TextField({ label, hint, error, id, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; id: string }) {
  return <div className="ds-field"><label htmlFor={id}>{label}</label>
    <input {...props} id={id} className="ds-input" aria-invalid={!!error} aria-describedby={(error || hint) ? `${id}-note` : undefined} />
    {(error || hint) && <p id={`${id}-note`} className={error ? "ds-error" : "ds-note"}>{error || hint}</p>}
  </div>;
}

export function ModelSelect({ value, onChange, disabled = false }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const models = [{ value: "deepseek", label: "DeepSeek · 品牌客服" }, { value: "claude", label: "Claude · 测试配置" }];
  return <Select.Root items={models} value={value} onValueChange={v => v && onChange(v)} disabled={disabled}>
    <Select.Trigger className="ds-input ds-select" aria-label="选择演示模型"><Select.Value /><Select.Icon><ChevronDown size={14} /></Select.Icon></Select.Trigger>
    <Select.Portal><Select.Positioner sideOffset={6} style={{ zIndex: 60 }}>
      <Select.Popup className="aics-ds ds-select-popup" style={designVariables}>
        <Select.List>{models.map(model => <Select.Item key={model.value} value={model.value} className="ds-select-item"><Select.ItemText>{model.label}</Select.ItemText><Select.ItemIndicator><Check size={14} /></Select.ItemIndicator></Select.Item>)}</Select.List>
      </Select.Popup>
    </Select.Positioner></Select.Portal>
  </Select.Root>;
}

export function Panel({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="ds-panel"><div className="ds-panel-heading"><h3>{title}</h3>{description && <p>{description}</p>}</div>{children}</section>;
}
