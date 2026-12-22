// Setup guidance and excerpts from replies produced by the ReplyN production chat using public policy fixtures on 2026-12-05.
export const replayCases = [
  {
    "id": "start",
    "question": "How do I set up ReplyN for my website?",
    "response": "Create a ReplyN account and enter your website in the setup wizard. Add your approved product and policy information, configure a model and human handoff, and test the chat widget before installing it on your site.",
    "needsHuman": false,
    "sourceLabel": "Self-service setup",
    "sourceHref": "/start",
    "nextStep": "Create an account or sign in to open workspace setup.",
    "outcome": "Workspace setup"
  },
  {
    "id": "install",
    "question": "Where do I put the ReplyN website chat script, and how can I tell it works?",
    "response": "Great question — this is the fun part where it comes alive! 🎉 Copy the site-specific `widget.js` script from your ReplyN workspace Settings, then paste it once in your shared footer just before the closing `</body>` tag (or use the site-wide custom code field if your platform has one).\n\nTo confirm it's working: open the widget, ask a question you know is covered by your approved FAQs, then check your workspace for the saved conversation — and test the human handoff while you're there. That three-point check catches almost every setup snag. 👍",
    "needsHuman": false,
    "sourceLabel": "Installation and verification",
    "sourceHref": "/how-it-works#step-integration",
    "nextStep": "Copy your site-specific snippet, then run a test conversation.",
    "outcome": "Installation guidance"
  },
  {
    "id": "handoff",
    "question": "Can you check the status of my order and issue a refund in this chat?",
    "response": "Great question — and I want to be straight with you: this chat can answer policy questions from approved docs, but it can't look up an order or issue a refund without a separate authorised system integration. For anything order- or payment-specific, the human support team needs to verify the details.",
    "needsHuman": true,
    "sourceLabel": "Policy and handoff walkthrough",
    "sourceHref": "/how-it-works#policy-demo",
    "nextStep": "Contact support for order verification. Share details through an authorized support channel.",
    "outcome": "Human review needed"
  }
] as const;
