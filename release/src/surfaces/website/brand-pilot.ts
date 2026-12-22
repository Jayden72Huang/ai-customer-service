export const brandPilot = {
  id: "brand-pilot-30-day",
  name: "Brand Pilot",
  priceUsd: 29,
  days: 30,
  aiReplyAllowance: 300,
  initialFaqLimit: 20,
  refundDays: 7,
  supportEmail: "jayden@inflowx.ai",
} as const;

export const brandPilotPrice = `US$${brandPilot.priceUsd}`;
export const brandPilotSupportLink = `mailto:${brandPilot.supportEmail}`;
