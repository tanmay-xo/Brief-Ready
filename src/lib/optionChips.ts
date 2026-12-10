export function inferOptionChipsForUnclear(quote: string, reason: string): string[] {
  const combined = `${quote} ${reason}`.toLowerCase();

  if (/\b(modern|premium|clean|good|best|sleek|cool|simple)\b/i.test(combined)) {
    return [
      "Minimalist editorial layout",
      "Bold high-contrast UI",
      "Clean corporate SaaS style",
      "Reference link to follow",
    ];
  }
  if (/\b(quick|quickly|asap|urgent|next week|tomorrow|immediately|tak|jaldi)\b/i.test(combined)) {
    return [
      "Strict launch date within 14 days",
      "3–4 week phased delivery",
      "Flexible timeline, quality first",
    ];
  }
  if (/\b(uber|amazon|airbnb|instagram|clone|like |jaisa|jaise)\b/i.test(combined)) {
    return [
      "MVP catalog & order flow only",
      "Include payments & notifications",
      "Full multi-role marketplace",
    ];
  }
  if (/\b(budget|pay|price|cost|discuss|kar lenge|fest|after)\b/i.test(combined)) {
    return [
      "50% upfront, 50% on launch",
      "30% deposit + milestone splits",
      "Fixed range: $500 – $1,500",
      "Fixed range: $1,500 – $4,000",
    ];
  }
  if (/\b(ai|smart|auto|bot)\b/i.test(combined)) {
    return [
      "Single AI summary/audit feature",
      "Interactive Q&A assistant",
      "Defer AI to v2",
    ];
  }
  if (/\b(app|platform|site|web)\b/i.test(combined)) {
    return [
      "Responsive Web App (desktop + mobile browser)",
      "iOS & Android Mobile App",
      "Web App + Admin Portal",
    ];
  }

  return [
    "Include core v1 functionality only",
    "Custom spec to share separately",
    "Exclude from v1 scope",
  ];
}

export function inferOptionChipsForMissing(category: string): string[] {
  const c = category.toLowerCase();
  if (c.includes("platform") || c.includes("device")) {
    return [
      "Responsive Web App",
      "Mobile App (iOS + Android)",
      "Desktop & Mobile Web + Admin",
    ];
  }
  if (c.includes("page") || c.includes("screen")) {
    return [
      "1 Landing Page",
      "3–5 Core Screens",
      "6–10 Screens + Dashboard",
    ];
  }
  if (c.includes("core") || c.includes("role") || c.includes("feature")) {
    return [
      "Single User Role (Public / Customer)",
      "Customer + Admin Dashboard",
      "Multi-Role (Client, Vendor, Admin)",
    ];
  }
  if (c.includes("content") || c.includes("asset")) {
    return [
      "Client provides all copy & logos",
      "Freelancer drafts copy + stock assets",
      "Shared brand kit before kickoff",
    ];
  }
  if (c.includes("deadline") || c.includes("timeline")) {
    return [
      "2 Weeks from kickoff",
      "1 Month with weekly demos",
      "Flexible target date",
    ];
  }
  if (c.includes("budget") || c.includes("payment")) {
    return [
      "$500 – $1,500 (50/50 split)",
      "$1,500 – $3,500 (milestone split)",
      "$3,500+ (3 milestone payments)",
    ];
  }
  if (c.includes("acceptance") || c.includes("definition")) {
    return [
      "Staging link review + 2 revision rounds",
      "Checklist QA + live deployment sign-off",
      "Milestone sign-off per deliverable",
    ];
  }
  return ["Standard v1 scope", "Need kickoff call to decide"];
}
