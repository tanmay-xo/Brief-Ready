import type { Brief, ContradictionWarning } from "../types/brief";

export function detectContradictions(brief: Brief): ContradictionWarning[] {
  const warnings: ContradictionWarning[] = [];
  const fullText = [
    brief.original,
    ...brief.confirmed.map((c) => c.requirement),
    ...brief.unclear.map((u) => `${u.quote} ${u.clarification}`),
    ...brief.missing.map((m) => `${m.category} ${m.answer}`),
  ]
    .join(" ")
    .toLowerCase();

  // 1. Tight deadline vs heavy multi-vendor / complex app scope
  const hasTightTimeline =
    /\b(next week|tomorrow|today|asap|urgent|immediately|2 days|3 days|5 days|1 week|next week tak)\b/i.test(
      fullText
    );
  const hasHeavyScope =
    /\b(uber|amazon|multi-?vendor|live tracking|admin panel|payment gateway|ai features|ios and android|native mobile)\b/i.test(
      fullText
    );
  if (hasTightTimeline && hasHeavyScope) {
    warnings.push({
      id: "contra-timeline-scope",
      title: "Timeline vs. Scope Complexity Conflict",
      detail:
        "Message or answers pair a rapid turnaround (urgent / next week) with complex integrations or multi-user workflows.",
      severity: "high",
    });
  }

  // 2. Immediate start vs deferred / post-event payment
  const wantsImmediateStart = /\b(start immediately|start today|asap|right away|jaldi)\b/i.test(
    fullText
  );
  const hasDeferredPayment =
    /\b(pay after|after the fest|after launch|discuss kar lenge|later|on completion)\b/i.test(
      fullText
    );
  if (wantsImmediateStart && hasDeferredPayment) {
    warnings.push({
      id: "contra-start-payment",
      title: "Immediate Kickoff vs. Unconfirmed Payment Conflict",
      detail:
        "Client asks to begin work right away while deferring budget or payment terms until after delivery.",
      severity: "high",
    });
  }

  // 3. Minimalist wording ("simple" / "landing page") vs multi-step backend features
  const claimsSimple = /\b(simple|basic|small site|just a landing page|one page)\b/i.test(
    fullText
  );
  const wantsComplexBackend =
    /\b(payment gateway|food ordering|stalls|authentication|dashboard|ai features|inventory|analytics)\b/i.test(
      fullText
    );
  if (claimsSimple && wantsComplexBackend) {
    warnings.push({
      id: "contra-simple-complex",
      title: "\"Simple\" Framing vs. Functional Scope Conflict",
      detail:
        "Described as 'simple' or a single landing page, yet requires stateful workflows such as payments, ordering, or AI features.",
      severity: "medium",
    });
  }

  // 4. Platform mismatch check (e.g. mentions both web landing page & mobile app)
  const mentionsWeb = /\b(website|landing page|web app|browser)\b/i.test(fullText);
  const mentionsMobile = /\b(ios|android|play store|app store|mobile app|react native|flutter)\b/i.test(
    fullText
  );
  if (mentionsWeb && mentionsMobile) {
    warnings.push({
      id: "contra-platform-split",
      title: "Mixed Web & Mobile Platform References",
      detail:
        "Both web and native/mobile app terms appear—confirm whether v1 ships as responsive web, mobile, or both.",
      severity: "medium",
    });
  }

  // 5. Unverified quote warning acts as an evidence contradiction
  const unverifiedCount =
    brief.confirmed.filter((c) => !c.verified).length +
    brief.unclear.filter((u) => !u.verified).length;
  if (unverifiedCount > 0) {
    warnings.push({
      id: "contra-unverified-quotes",
      title: "Unverified AI Quote Detected",
      detail: `${unverifiedCount} extracted phrase(s) could not be matched character-for-character inside the locked evidence.`,
      severity: "high",
    });
  }

  return warnings;
}
