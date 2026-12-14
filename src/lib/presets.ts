import type { Brief } from "../types/brief";

export interface DemoPreset {
  id: string;
  label: string;
  shortTag: string;
  text: string;
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "vague-website",
    label: "Website",
    shortTag: "Web · Subjective",
    text: "Build a modern website quickly. Make it look premium and add some smart features.",
  },
  {
    id: "vague-mobile-app",
    label: "Mobile App",
    shortTag: "App · Open Scope",
    text: "Need a simple delivery app like Uber ASAP. Budget is flexible and we will finalize screens later.",
  },
  {
    id: "hinglish-whatsapp",
    label: "Casual Chat",
    shortTag: "Chat · Hinglish",
    text: "Bhai ek sasta aur modern shop website jaldi bana do, baad mein dekhenge features aur budget.",
  },
];

export const BASELINE_TBC_CATEGORIES: Array<{ category: string; prompt: string }> = [
  {
    category: "Platform / Device",
    prompt: "Which exact platforms and devices must be supported at launch (e.g., responsive web, iOS, Android)?",
  },
  {
    category: "Page / Screen Count",
    prompt: "How many distinct pages or screens are included in the initial scope?",
  },
  {
    category: "Core Features & User Roles",
    prompt: "What are the specific user roles and core workflows required in version 1?",
  },
  {
    category: "Content & Asset Ownership",
    prompt: "Who will provide copy, product images, branding assets, and legal text, and by what date?",
  },
  {
    category: "Exact Deadline",
    prompt: "What is the exact target launch date and any interim review milestones?",
  },
  {
    category: "Budget & Payment Terms",
    prompt: "What is the approved budget range, deposit percentage, and milestone payment schedule?",
  },
  {
    category: "Acceptance Criteria / Definition of Done",
    prompt: "What measurable criteria and sign-off process define a completed, accepted delivery?",
  },
];

let idCounter = 1;
export function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function createManualBrief(original: string): Brief {
  return {
    original,
    confirmed: [],
    unclear: [],
    missing: BASELINE_TBC_CATEGORIES.map((item, idx) => ({
      id: createId(`tbc-${idx + 1}`),
      category: item.category,
      prompt: item.prompt,
      answer: "",
      resolved: false,
    })),
    deliverables: [
      {
        id: createId("del"),
        label: "Written scope & platform specification approved",
        status: "TBC_CHECKPOINT",
        done: false,
      },
      {
        id: createId("del"),
        label: "UI wireframes / visual direction sign-off",
        status: "TBC_CHECKPOINT",
        done: false,
      },
      {
        id: createId("del"),
        label: "Client content & brand asset handover",
        status: "TBC_CHECKPOINT",
        done: false,
      },
      {
        id: createId("del"),
        label: "Staging build review & acceptance sign-off",
        status: "TBC_CHECKPOINT",
        done: false,
      },
    ],
    questions: [
      {
        id: createId("q"),
        text: "What is your approved budget range, and can we agree on a milestone payment schedule (such as 40% upfront before kickoff)?",
      },
      {
        id: createId("q"),
        text: "What is the exact target launch date you are working toward?",
      },
      {
        id: createId("q"),
        text: "Which exact platforms or devices need to be supported at launch (e.g., desktop/mobile web, iOS, Android)?",
      },
      {
        id: createId("q"),
        text: "What are the must-have screens or features for version 1, and what user roles will interact with them?",
      },
      {
        id: createId("q"),
        text: "Will you supply the final copy, logos, and images before development starts, or should content creation be scoped separately?",
      },
      {
        id: createId("q"),
        text: "Who has final sign-off authority, and what criteria will confirm the project is complete?",
      },
    ],
    mode: "manual",
  };
}
