import type { Brief, ProjectStage } from "../types/brief";

export type BriefProjectType = "website" | "app" | "logo";

export type BriefDeliveryStatus = "Sent" | "Viewed" | "Accepted" | "Declined";

export interface DemoFreelancer {
  id: string;
  name: string;
  pronoun: "her" | "him" | "them";
  skills: string[];
  briefTypes: BriefProjectType[];
  budgetRange: string;
  availability: string;
}

export interface RankedDemoFreelancer {
  freelancer: DemoFreelancer;
  isGoodMatch: boolean;
  matchedTypes: BriefProjectType[];
}

export interface LocalSentBrief {
  id: string;
  title: string;
  clientName: string;
  freelancerId: string;
  freelancerName: string;
  freelancerPronoun: "her" | "him" | "them";
  status: BriefDeliveryStatus;
  stage: ProjectStage;
  brief: Brief;
  sentAt: string;
  viewedAt?: string;
  decidedAt?: string;
  updatedAt: string;
  freelancerQuestions: Array<{ id: string; text: string; createdAt: string }>;
}

export const DEMO_FREELANCERS: DemoFreelancer[] = [
  {
    id: "fl-riya",
    name: "Riya Sharma",
    pronoun: "her",
    skills: ["Websites", "Ecommerce"],
    briefTypes: ["website"],
    budgetRange: "Rs 15,000 – 80,000",
    availability: "Available this week",
  },
  {
    id: "fl-arjun",
    name: "Arjun Mehta",
    pronoun: "him",
    skills: ["Mobile Apps", "Android & iOS"],
    briefTypes: ["app"],
    budgetRange: "Rs 35,000 – 1,50,000",
    availability: "Available from Monday",
  },
  {
    id: "fl-neha",
    name: "Neha Kulkarni",
    pronoun: "her",
    skills: ["Logos", "Branding"],
    briefTypes: ["logo"],
    budgetRange: "Rs 5,000 – 30,000",
    availability: "Available immediately",
  },
  {
    id: "fl-sam",
    name: "Sam Dsouza",
    pronoun: "him",
    skills: ["Websites", "Landing Pages"],
    briefTypes: ["website"],
    budgetRange: "Rs 10,000 – 50,000",
    availability: "Available in 2 days",
  },
];

const LOCAL_SENT_BRIEFS_KEY = "briefready_local_sent_briefs_v1";

/**
 * Infers the brief's project type(s) (website / app / logo) from the original text,
 * confirmed phrases, and any client-confirmed answers.
 */
export function detectBriefTypes(brief: Brief): BriefProjectType[] {
  const combined = [
    brief.original,
    ...brief.confirmed.map((c) => c.quote),
    ...brief.unclear.map((u) => u.clarification),
    ...brief.missing.map((m) => m.answer),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const types: BriefProjectType[] = [];

  if (/\b(logo|logos|branding|brand\s+identity|brand\s+kit)\b/.test(combined)) {
    types.push("logo");
  }

  // Treat "web app" / "webapp" as website; standalone "app", "mobile app", "android", "ios" as app
  const withoutWebApp = combined.replace(/\bweb[\s\-]*app(?:lication)?\b/g, " ");
  if (/\b(mobile\s+app|android|ios|flutter|react\s+native|app)\b/.test(withoutWebApp)) {
    types.push("app");
  }

  if (
    /\b(website|websites|web[\s\-]*app(?:lication)?|landing\s+page|e[\-\s]?commerce|online\s+store|shopify|wordpress|web\s+portal|saas)\b/.test(
      combined
    )
  ) {
    types.push("website");
  }

  return types;
}

/**
 * Returns the 4 demo freelancers marked with `isGoodMatch` when their skills
 * match the brief type, with Good Matches sorted first.
 */
export function rankDemoFreelancersForBrief(brief: Brief): RankedDemoFreelancer[] {
  const detected = detectBriefTypes(brief);
  const detectedSet = new Set<BriefProjectType>(detected);

  return DEMO_FREELANCERS.map((freelancer, originalIndex) => {
    const matchedTypes = freelancer.briefTypes.filter((t) => detectedSet.has(t));
    return {
      freelancer,
      isGoodMatch: matchedTypes.length > 0,
      matchedTypes,
      originalIndex,
    };
  })
    .sort((a, b) => {
      if (a.isGoodMatch !== b.isGoodMatch) return a.isGoodMatch ? -1 : 1;
      if (b.matchedTypes.length !== a.matchedTypes.length) {
        return b.matchedTypes.length - a.matchedTypes.length;
      }
      return a.originalIndex - b.originalIndex;
    })
    .map(({ freelancer, isGoodMatch, matchedTypes }) => ({
      freelancer,
      isGoodMatch,
      matchedTypes,
    }));
}

export function findDemoFreelancerById(id: string | null | undefined): DemoFreelancer | null {
  if (!id) return null;
  return DEMO_FREELANCERS.find((f) => f.id === id) ?? null;
}

export function matchDemoFreelancerFromAccount(
  name?: string | null,
  email?: string | null
): DemoFreelancer | null {
  const hay = `${name ?? ""} ${email ?? ""}`.toLowerCase().trim();
  if (!hay) return null;
  for (const f of DEMO_FREELANCERS) {
    const firstName = f.name.split(" ")[0].toLowerCase();
    if (hay.includes(f.name.toLowerCase()) || hay.includes(firstName)) {
      return f;
    }
  }
  return null;
}

export function loadLocalSentBriefs(): LocalSentBrief[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_SENT_BRIEFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as LocalSentBrief[];
  } catch {
    return [];
  }
}

export function saveLocalSentBriefs(items: LocalSentBrief[]): void {
  try {
    window.localStorage.setItem(LOCAL_SENT_BRIEFS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function createLocalSentBrief(params: {
  brief: Brief;
  freelancer: DemoFreelancer;
  clientName: string;
}): { record: LocalSentBrief; all: LocalSentBrief[] } {
  const now = new Date().toISOString();
  const cleanOriginal = params.brief.original.trim();
  const title =
    cleanOriginal.length > 56
      ? `${cleanOriginal.slice(0, 56).trim()}…`
      : cleanOriginal || "Client Project Brief";

  const record: LocalSentBrief = {
    id: `local-brf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    clientName: params.clientName || "Client",
    freelancerId: params.freelancer.id,
    freelancerName: params.freelancer.name,
    freelancerPronoun: params.freelancer.pronoun,
    status: "Sent",
    stage: "MATCHED",
    brief: params.brief,
    sentAt: now,
    updatedAt: now,
    freelancerQuestions: [],
  };

  const existing = loadLocalSentBriefs();
  const all = [record, ...existing];
  saveLocalSentBriefs(all);
  return { record, all };
}

export function updateLocalSentBriefStatus(
  id: string,
  nextStatus: BriefDeliveryStatus
): LocalSentBrief[] {
  const now = new Date().toISOString();
  const existing = loadLocalSentBriefs();
  const updated = existing.map((item) => {
    if (item.id !== id) return item;
    // Never downgrade Accepted/Declined back to Viewed
    if (
      nextStatus === "Viewed" &&
      (item.status === "Accepted" || item.status === "Declined" || item.status === "Viewed")
    ) {
      return item;
    }

    const nextStage: ProjectStage =
      nextStatus === "Accepted"
        ? "IN_PROGRESS"
        : nextStatus === "Declined"
        ? "DRAFT"
        : item.stage;

    return {
      ...item,
      status: nextStatus,
      stage: nextStage,
      viewedAt: nextStatus === "Viewed" || item.viewedAt ? item.viewedAt ?? now : undefined,
      decidedAt:
        nextStatus === "Accepted" || nextStatus === "Declined" ? now : item.decidedAt,
      updatedAt: now,
    };
  });

  saveLocalSentBriefs(updated);
  return updated;
}

export function markLocalSentBriefCompleted(id: string): LocalSentBrief[] {
  const now = new Date().toISOString();
  const existing = loadLocalSentBriefs();
  const updated = existing.map((item) => {
    if (item.id !== id) return item;
    return {
      ...item,
      status: "Accepted" as const,
      stage: "DELIVERED" as const,
      decidedAt: item.decidedAt ?? now,
      updatedAt: now,
    };
  });
  saveLocalSentBriefs(updated);
  return updated;
}

export function appendLocalSentBriefQuestion(id: string, questionText: string): LocalSentBrief[] {
  const now = new Date().toISOString();
  const existing = loadLocalSentBriefs();
  const updated = existing.map((item) => {
    if (item.id !== id) return item;
    const nextQ = {
      id: `flq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: questionText,
      createdAt: now,
    };
    return {
      ...item,
      status: item.status === "Sent" ? ("Viewed" as const) : item.status,
      viewedAt: item.viewedAt ?? now,
      updatedAt: now,
      freelancerQuestions: [...item.freelancerQuestions, nextQ],
      brief: {
        ...item.brief,
        questions: [...item.brief.questions, { id: nextQ.id, text: questionText }],
      },
    };
  });
  saveLocalSentBriefs(updated);
  return updated;
}

export function formatBriefConfirmationCopy(record: LocalSentBrief): string {
  switch (record.status) {
    case "Sent":
      return `Brief sent to ${record.freelancerName}. Waiting for ${record.freelancerPronoun} to accept.`;
    case "Viewed":
      return `${record.freelancerName} viewed your brief. Waiting for ${record.freelancerPronoun} to accept.`;
    case "Accepted":
      return `${record.freelancerName} accepted your brief!`;
    case "Declined":
      return `${record.freelancerName} declined this brief. You can pick another freelancer below.`;
  }
}
