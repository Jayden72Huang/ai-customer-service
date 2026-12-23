"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { InlineFeedback } from "@/shared/ui/feedback";
import { TextAreaField, TextField } from "@/shared/ui/field";
import { Panel } from "@/shared/ui/panel";

const fields = [
  { name: "company", label: "Company", type: "text", limit: 120, required: true },
  { name: "contact", label: "Work email", type: "email", limit: 254, required: true },
  { name: "product", label: "Product or service", type: "textarea", limit: 600, required: true },
  { name: "quantity", label: "Quantity and units", type: "text", limit: 80, required: true },
  { name: "destination", label: "Delivery destination", type: "text", limit: 160, required: true },
  { name: "delivery", label: "Required by", type: "date", limit: 10, required: false },
  { name: "notes", label: "Additional requirements", type: "textarea", limit: 1000, required: false },
] as const;

const templateFields = fields.map(({ name, label, type, limit, required }) => {
  const attributes = `id="quote-${name}" name="${name}"${type === "date" ? "" : ` maxlength="${limit}"`}${required ? " required" : ""}`;
  const input = type === "textarea" ? `<textarea ${attributes}></textarea>` : `<input type="${type}" ${attributes}>`;
  return `  <p><label for="quote-${name}">${label}</label><br>${input}</p>`;
}).join("\n");

const htmlTemplate = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Quote request form</title>
<main><h1>Quote request form</h1>
<p>Ask for a quote by sharing the product, quantity, and delivery requirements.</p>
<!-- Replace the action with your own submission endpoint and remove disabled after testing. -->
<form action="/your-quote-endpoint" method="post">
${templateFields}
  <button type="submit" disabled>Request a quote</button>
</form></main></html>
`;

export function QuoteRequestForm() {
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");

  useEffect(() => setReady(true), []);

  function previewRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const answers = fields.map(field => ({ ...field, value: String(data.get(field.name) ?? "").trim() }));
    const missing = answers.find(field => field.required && !field.value);

    if (missing) {
      setError(`Enter ${missing.label.toLowerCase()} before previewing.`);
      (form.elements.namedItem(missing.name) as HTMLElement | null)?.focus();
      return;
    }

    setError("");
    if (!preview) window.dispatchEvent(new Event("replyn:quote-preview"));
    setPreview(answers.filter(field => field.value).map(({ label, value }) => `${label}: ${value}`).join("\n"));
  }

  return (
    <Panel aria-label="Quote request form builder">
      <form method="post" onSubmit={previewRequest} onInput={() => {
        setPreview("");
        setError("");
      }} aria-describedby="quote-description">
        <fieldset disabled={!ready} className="grid min-w-0 gap-4 sm:grid-cols-2">
          {fields.map(({ name, label, type, limit, required }) => type === "textarea" ? (
            <TextAreaField key={name} label={label} name={name} maxLength={limit} required={required} className="sm:col-span-2" />
          ) : (
            <TextField key={name} label={label} name={name} type={type} maxLength={type === "date" ? undefined : limit} required={required} />
          ))}
          <Button type="submit" className="h-10 justify-self-start">Preview request</Button>
        </fieldset>
        {error && <div className="mt-4"><InlineFeedback tone="danger">{error}</InlineFeedback></div>}
      </form>

      {preview && (
        <section aria-label="Quote request preview" className="mt-5 rounded-lg border border-border bg-background p-4">
          <h2 className="text-base font-semibold">Request preview</h2>
          <pre aria-live="polite" className="mt-2 whitespace-pre-wrap wrap-anywhere font-sans text-sm leading-7 text-muted-foreground">{preview}</pre>
        </section>
      )}

      <a href={`data:text/html;charset=utf-8,${encodeURIComponent(htmlTemplate)}`} download="quote-request-form.html" className="mt-4 inline-block rounded text-sm text-ring underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
        Download HTML template
      </a>
    </Panel>
  );
}
