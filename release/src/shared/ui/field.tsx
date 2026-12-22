"use client";
import { useId, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const controlClass =
  "w-full min-w-0 rounded-xl border border-white/12 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-[#fafafa] outline-none transition-colors duration-150 placeholder:text-[#7c7a90] hover:border-white/20 focus-visible:border-[#a855f7] focus-visible:ring-2 focus-visible:ring-[#a855f7]/25 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

type FieldProps = { label: string; hint?: string; error?: string; className?: string };

export function TextField({ label, hint, error, className, id: providedId, ...props }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const generatedId = useId();
  const id = providedId || generatedId;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-[#e4e4e7]">
        {label}
      </label>
      <input
        {...props}
        id={id}
        className={controlClass}
        aria-invalid={!!error}
        aria-describedby={error || hint ? `${id}-description` : undefined}
      />
      {(error || hint) && (
        <p id={`${id}-description`} className={cn("text-xs leading-relaxed", error ? "text-destructive" : "text-muted-foreground")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function SelectField({ label, hint, error, className, id: providedId, children, ...props }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const generatedId = useId();
  const id = providedId || generatedId;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-[#e4e4e7]">
        {label}
      </label>
      <select
        {...props}
        id={id}
        className={controlClass}
        aria-invalid={!!error}
        aria-describedby={error || hint ? `${id}-description` : undefined}
      >
        {children}
      </select>
      {(error || hint) && (
        <p id={`${id}-description`} className={cn("text-xs leading-relaxed", error ? "text-destructive" : "text-muted-foreground")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function TextAreaField({ label, hint, error, className, id: providedId, ...props }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const generatedId = useId();
  const id = providedId || generatedId;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-[#e4e4e7]">
        {label}
      </label>
      <textarea
        {...props}
        id={id}
        className={cn(controlClass, "min-h-28 resize-y")}
        aria-invalid={!!error}
        aria-describedby={error || hint ? `${id}-description` : undefined}
      />
      {(error || hint) && (
        <p id={`${id}-description`} className={cn("text-xs leading-relaxed", error ? "text-destructive" : "text-muted-foreground")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
