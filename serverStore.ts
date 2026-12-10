import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveWritableDataDir(): string {
  const preferred = path.resolve(__dirname, ".briefready-data");
  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), "briefready-data");
    try {
      if (!fs.existsSync(fallback)) {
        fs.mkdirSync(fallback, { recursive: true });
      }
    } catch {
      // ignore if tmpdir creation also fails; in-memory fallback handles it
    }
    return fallback;
  }
}

const DATA_DIR = resolveWritableDataDir();
const STORE_PATH = path.join(DATA_DIR, "store.json");

export type UserRole = "freelancer" | "client";

export type ProjectStage =
  | "DRAFT"
  | "MATCHED"
  | "IN_PROGRESS"
  | "DELIVERED"
  | "CHANGE_REQUESTED"
  | "PROJECT_CLOSED";

export interface FreelancerProfile {
  skills: string[];
  platforms: string[];
  budgetTier: string;
}

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  passwordHash: string;
  createdAt: string;
  isDemo?: boolean;
  profile?: FreelancerProfile;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  isDemo?: boolean;
  profile?: FreelancerProfile;
}

export interface MatchCriteria {
  skills: string[];
  platform: string;
  budgetTier: string;
}

export interface ChangeRequest {
  id: string;
  summary: string;
  diffVsOriginal: string[];
  status: "PENDING" | "ACCEPTED" | "DISCUSS";
  freelancerNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredBriefRecord {
  id: string;
  shareCode: string;
  title: string;
  freelancerId: string;
  freelancerName: string;
  clientIds: string[];
  invitedClientEmails: string[];
  original: string;
  replies: string[];
  confirmed: Array<{
    id: string;
    requirement: string;
    quote: string;
    start?: number;
    end?: number;
    occurrences?: Array<{ start: number; end: number }>;
    verified: boolean;
  }>;
  unclear: Array<{
    id: string;
    quote: string;
    reason: string;
    risk: string;
    question?: string;
    clarification: string;
    optionChips?: string[];
    start?: number;
    end?: number;
    occurrences?: Array<{ start: number; end: number }>;
    importance?: number;
    verified: boolean;
  }>;
  missing: Array<{
    id: string;
    category: string;
    prompt: string;
    answer: string;
    resolved: boolean;
    optionChips?: string[];
    importance?: number;
  }>;
  deliverables: Array<{
    id: string;
    label: string;
    status: "CONFIRMED" | "TBC_CHECKPOINT";
    done: boolean;
  }>;
  questions: Array<{ id: string; text: string }>;
  mode: "rules" | "manual" | "ai";
  piiMaskedCount: number;
  stage: ProjectStage;
  matchCriteria?: MatchCriteria | null;
  changeRequests: ChangeRequest[];
  clientSignOff: {
    signedBy: string;
    signedById: string;
    signedAt: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

interface StoreData {
  users: StoredUser[];
  briefs: StoredBriefRecord[];
}

const SESSION_SECRET: Buffer = (() => {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash("sha256").update(envSecret).digest();
  }
  return crypto.randomBytes(32);
})();

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OPEN_POOL_ID = "__OPEN_POOL__";
const DEMO_CLIENT_ID = "usr_demo_client";
const DEMO_FREELANCER_ID = "usr_demo_freelancer";

function isDemoBrief(brief: StoredBriefRecord): boolean {
  return (
    brief.clientIds.includes(DEMO_CLIENT_ID) ||
    brief.freelancerId === DEMO_FREELANCER_ID
  );
}

let writeChain: Promise<void> = Promise.resolve();

function ensureStoreLoaded(): StoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const empty: StoreData = { users: [], briefs: [] };
    fs.writeFileSync(STORE_PATH, JSON.stringify(empty, null, 2), "utf8");
    return empty;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      briefs: Array.isArray(parsed.briefs) ? parsed.briefs : [],
    };
  } catch {
    return { users: [], briefs: [] };
  }
}

async function persistStore(data: StoreData): Promise<void> {
  writeChain = writeChain.then(async () => {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    await fs.promises.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
    await fs.promises.rename(tmpPath, STORE_PATH);
  });
  return writeChain;
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    isDemo: Boolean(user.isDemo),
    profile: user.profile,
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const expected = Buffer.from(hexHash, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export interface SessionPayload {
  uid: string;
  role: UserRole;
  email: string;
  exp: number;
}

export function signSessionToken(user: PublicUser): string {
  const payload: SessionPayload = {
    uid: user.id,
    role: user.role,
    email: user.email,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed || typeof parsed.uid !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (parsed.role !== "freelancer" && parsed.role !== "client") return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  profile?: FreelancerProfile;
}): Promise<{ user: PublicUser } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const normalizedEmail = input.email.trim().toLowerCase();
  if (store.users.some((u) => u.email === normalizedEmail)) {
    return { error: "An account with this email already exists.", status: 409 };
  }

  const defaultProfile: FreelancerProfile | undefined =
    input.role === "freelancer"
      ? input.profile ?? {
          skills: ["Web App", "Frontend", "Full-Stack", "UI Design", "Payments"],
          platforms: ["Responsive Web", "Mobile App"],
          budgetTier: "$500 – $3,000",
        }
      : undefined;

  const newUser: StoredUser = {
    id: `usr_${crypto.randomBytes(8).toString("hex")}`,
    name: input.name.trim(),
    email: normalizedEmail,
    role: input.role,
    passwordHash: hashPassword(input.password),
    createdAt: new Date().toISOString(),
    profile: defaultProfile,
  };

  store.users.push(newUser);
  await persistStore(store);
  return { user: toPublicUser(newUser) };
}

export function authenticateUser(input: {
  email: string;
  password: string;
  expectedRole?: UserRole;
}): { user: PublicUser } | { error: string; status: number } {
  const store = ensureStoreLoaded();
  const normalizedEmail = input.email.trim().toLowerCase();
  const found = store.users.find((u) => u.email === normalizedEmail);
  if (!found || found.isDemo || !verifyPassword(input.password, found.passwordHash)) {
    return { error: "Invalid email or password.", status: 401 };
  }
  if (input.expectedRole && found.role !== input.expectedRole) {
    return {
      error: `This email is registered as a ${found.role}. Switch roles above to sign in.`,
      status: 403,
    };
  }
  return { user: toPublicUser(found) };
}

export async function getOrCreateDemoUser(role: UserRole): Promise<PublicUser> {
  const store = ensureStoreLoaded();
  const demoId = role === "client" ? DEMO_CLIENT_ID : DEMO_FREELANCER_ID;
  const existing = store.users.find((u) => u.id === demoId);
  if (existing) {
    let changed = false;
    if (!existing.isDemo) {
      existing.isDemo = true;
      changed = true;
    }
    if (existing.name === "Judge Demo") {
      existing.name = "Guest";
      changed = true;
    }
    if (changed) {
      await persistStore(store);
    }
    return toPublicUser(existing);
  }

  const isFreelancer = role === "freelancer";
  const demoUser: StoredUser = {
    id: demoId,
    name: "Guest",
    email: isFreelancer ? "demo.freelancer@briefready.app" : "demo.client@briefready.app",
    role,
    // Unreachable random hash — demo accounts authenticate strictly via /api/auth/demo
    passwordHash: hashPassword(crypto.randomBytes(32).toString("hex")),
    createdAt: new Date().toISOString(),
    isDemo: true,
    profile: isFreelancer
      ? {
          skills: ["Web App", "Frontend", "Full-Stack", "UI Design", "AI Features"],
          platforms: ["Responsive Web", "Mobile App"],
          budgetTier: "$500 – $3,000",
        }
      : undefined,
  };

  store.users.push(demoUser);
  await persistStore(store);
  return toPublicUser(demoUser);
}

export function findUserById(uid: string): PublicUser | null {
  const store = ensureStoreLoaded();
  const found = store.users.find((u) => u.id === uid);
  return found ? toPublicUser(found) : null;
}

export async function updateFreelancerProfile(
  uid: string,
  profile: FreelancerProfile
): Promise<{ user: PublicUser } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const idx = store.users.findIndex((u) => u.id === uid);
  if (idx === -1) return { error: "Account not found.", status: 404 };
  if (store.users[idx].role !== "freelancer") {
    return { error: "Only freelancer accounts have skill profiles.", status: 403 };
  }
  store.users[idx] = {
    ...store.users[idx],
    profile,
  };
  await persistStore(store);
  return { user: toPublicUser(store.users[idx]) };
}

export function listRegisteredFreelancers(): Array<{
  id: string;
  name: string;
  profile: FreelancerProfile;
}> {
  const store = ensureStoreLoaded();
  return store.users
    .filter((u) => u.role === "freelancer")
    .map((u) => ({
      id: u.id,
      name: u.name,
      profile: u.profile ?? {
        skills: ["Web App", "Full-Stack"],
        platforms: ["Responsive Web"],
        budgetTier: "$500 – $3,000",
      },
    }));
}

function generateUniqueShareCode(existingBriefs: StoredBriefRecord[]): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = "BR-";
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!existingBriefs.some((b) => b.shareCode === code)) {
      return code;
    }
  }
  return `BR-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export function listBriefsForUser(user: PublicUser): StoredBriefRecord[] {
  const store = ensureStoreLoaded();
  const filtered = store.briefs.filter((b) => {
    if (user.role === "freelancer") {
      if (user.isDemo) {
        return isDemoBrief(b);
      }
      if (isDemoBrief(b) && b.freelancerId !== user.id) {
        return false;
      }
      return (
        b.freelancerId === user.id ||
        b.freelancerId === "" ||
        b.freelancerId === OPEN_POOL_ID
      );
    }
    return b.clientIds.includes(user.id) || b.invitedClientEmails.includes(user.email);
  });
  return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveNewBrief(
  user: PublicUser,
  payload: {
    title: string;
    invitedClientEmails: string[];
    original: string;
    replies: string[];
    confirmed: StoredBriefRecord["confirmed"];
    unclear: StoredBriefRecord["unclear"];
    missing: StoredBriefRecord["missing"];
    deliverables: StoredBriefRecord["deliverables"];
    questions: StoredBriefRecord["questions"];
    mode: StoredBriefRecord["mode"];
    piiMaskedCount?: number;
  }
): Promise<StoredBriefRecord> {
  const store = ensureStoreLoaded();
  const now = new Date().toISOString();
  const isFreelancer = user.role === "freelancer";

  const record: StoredBriefRecord = {
    id: `brf_${crypto.randomBytes(8).toString("hex")}`,
    shareCode: generateUniqueShareCode(store.briefs),
    title: payload.title,
    freelancerId: isFreelancer ? user.id : "",
    freelancerName: isFreelancer ? user.name : "Awaiting Freelancer Match",
    clientIds: isFreelancer ? [] : [user.id],
    invitedClientEmails: payload.invitedClientEmails,
    original: payload.original,
    replies: payload.replies,
    confirmed: payload.confirmed,
    unclear: payload.unclear,
    missing: payload.missing,
    deliverables: payload.deliverables,
    questions: payload.questions,
    mode: payload.mode,
    piiMaskedCount: typeof payload.piiMaskedCount === "number" ? payload.piiMaskedCount : 0,
    stage: isFreelancer ? "MATCHED" : "DRAFT",
    matchCriteria: null,
    changeRequests: [],
    clientSignOff: null,
    createdAt: now,
    updatedAt: now,
  };
  store.briefs.push(record);
  await persistStore(store);
  return record;
}

export async function updateBriefAsOwner(
  user: PublicUser,
  briefId: string,
  updates: Partial<
    Pick<
      StoredBriefRecord,
      | "title"
      | "invitedClientEmails"
      | "replies"
      | "confirmed"
      | "unclear"
      | "missing"
      | "deliverables"
      | "questions"
      | "mode"
    >
  >
): Promise<{ brief: StoredBriefRecord } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const idx = store.briefs.findIndex((b) => b.id === briefId);
  if (idx === -1) return { error: "Brief not found.", status: 404 };
  const current = store.briefs[idx];

  const isOwner =
    (user.role === "freelancer" && current.freelancerId === user.id) ||
    (user.role === "client" && current.clientIds.includes(user.id));

  if (!isOwner) {
    return { error: "You do not have permission to edit this brief.", status: 403 };
  }

  const updated: StoredBriefRecord = {
    ...current,
    title: typeof updates.title === "string" ? updates.title : current.title,
    invitedClientEmails: Array.isArray(updates.invitedClientEmails)
      ? updates.invitedClientEmails
      : current.invitedClientEmails,
    replies: Array.isArray(updates.replies) ? updates.replies : current.replies,
    confirmed: Array.isArray(updates.confirmed) ? updates.confirmed : current.confirmed,
    unclear: Array.isArray(updates.unclear) ? updates.unclear : current.unclear,
    missing: Array.isArray(updates.missing) ? updates.missing : current.missing,
    deliverables: Array.isArray(updates.deliverables) ? updates.deliverables : current.deliverables,
    questions: Array.isArray(updates.questions) ? updates.questions : current.questions,
    mode:
      updates.mode === "rules" || updates.mode === "manual" || updates.mode === "ai"
        ? updates.mode
        : current.mode,
    updatedAt: new Date().toISOString(),
  };

  store.briefs[idx] = updated;
  await persistStore(store);
  return { brief: updated };
}

export async function deleteBriefAsOwner(
  user: PublicUser,
  briefId: string
): Promise<{ ok: true } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const idx = store.briefs.findIndex((b) => b.id === briefId);
  if (idx === -1) return { error: "Brief not found.", status: 404 };
  const current = store.briefs[idx];
  const isOwner =
    (user.role === "freelancer" && current.freelancerId === user.id) ||
    (user.role === "client" && current.clientIds.includes(user.id));
  if (!isOwner) {
    return { error: "You do not have permission to delete this brief.", status: 403 };
  }
  store.briefs.splice(idx, 1);
  await persistStore(store);
  return { ok: true };
}

export async function matchFreelancerToBrief(
  user: PublicUser,
  briefId: string,
  criteria: MatchCriteria
): Promise<{ brief: StoredBriefRecord; matchNote: string } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const idx = store.briefs.findIndex((b) => b.id === briefId);
  if (idx === -1) return { error: "Brief not found.", status: 404 };
  const brief = store.briefs[idx];

  if (user.role !== "client" || !brief.clientIds.includes(user.id)) {
    return { error: "Only the client who owns this draft can match a freelancer.", status: 403 };
  }

  const freelancers = store.users.filter((u) => u.role === "freelancer");
  let bestFreelancer: StoredUser | null = null;
  let bestScore = -1;

  for (const f of freelancers) {
    const prof = f.profile ?? {
      skills: ["Web App", "Full-Stack"],
      platforms: ["Responsive Web"],
      budgetTier: "$500 – $3,000",
    };
    let score = 0;
    const fSkills = prof.skills.map((s) => s.toLowerCase());
    for (const reqSkill of criteria.skills) {
      if (fSkills.some((s) => s.includes(reqSkill.toLowerCase()) || reqSkill.toLowerCase().includes(s))) {
        score += 3;
      }
    }
    if (prof.platforms.some((p) => p.toLowerCase().includes(criteria.platform.toLowerCase()))) {
      score += 2;
    }
    if (prof.budgetTier === criteria.budgetTier) {
      score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestFreelancer = f;
    }
  }

  const assignedId = bestFreelancer ? bestFreelancer.id : OPEN_POOL_ID;
  const assignedName = bestFreelancer
    ? bestFreelancer.name
    : `Matched Pool (${criteria.platform} · ${criteria.budgetTier})`;

  const updated: StoredBriefRecord = {
    ...brief,
    freelancerId: assignedId,
    freelancerName: assignedName,
    matchCriteria: criteria,
    stage: "MATCHED",
    updatedAt: new Date().toISOString(),
  };

  store.briefs[idx] = updated;
  await persistStore(store);

  return {
    brief: updated,
    matchNote: bestFreelancer
      ? `Matched & assigned to ${bestFreelancer.name} based on skills, platform, and budget.`
      : "Brief placed in Matched Freelancer Queue — any matching Freelancer can accept and start work.",
  };
}

export async function transitionBriefStage(
  user: PublicUser,
  briefId: string,
  targetStage: "IN_PROGRESS" | "DELIVERED" | "PROJECT_CLOSED"
): Promise<{ brief: StoredBriefRecord } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const idx = store.briefs.findIndex((b) => b.id === briefId);
  if (idx === -1) return { error: "Brief not found.", status: 404 };
  const brief = store.briefs[idx];

  const isAssignedFreelancer =
    user.role === "freelancer" &&
    (user.isDemo
      ? isDemoBrief(brief)
      : (!isDemoBrief(brief) || brief.freelancerId === user.id) &&
        (brief.freelancerId === user.id ||
          brief.freelancerId === "" ||
          brief.freelancerId === OPEN_POOL_ID));

  if (targetStage === "IN_PROGRESS") {
    if (!isAssignedFreelancer || (brief.stage !== "MATCHED" && brief.stage !== "DRAFT")) {
      return { error: "Only a freelancer can accept this shared brief.", status: 403 };
    }
    const updated: StoredBriefRecord = {
      ...brief,
      freelancerId: user.id,
      freelancerName: user.name,
      stage: "IN_PROGRESS",
      updatedAt: new Date().toISOString(),
    };
    store.briefs[idx] = updated;
    await persistStore(store);
    return { brief: updated };
  }

  if (targetStage === "DELIVERED") {
    if (user.role !== "freelancer" || brief.freelancerId !== user.id || brief.stage !== "IN_PROGRESS") {
      return { error: "Work can be marked delivered once accepted and in progress.", status: 403 };
    }
    const updated: StoredBriefRecord = {
      ...brief,
      stage: "DELIVERED",
      updatedAt: new Date().toISOString(),
    };
    store.briefs[idx] = updated;
    await persistStore(store);
    return { brief: updated };
  }

  if (targetStage === "PROJECT_CLOSED") {
    if (user.role !== "client" || !brief.clientIds.includes(user.id)) {
      return { error: "Only the client can close the delivered project.", status: 403 };
    }
    if (brief.stage !== "DELIVERED" && brief.stage !== "CHANGE_REQUESTED") {
      return { error: "Project can be closed after work delivery.", status: 400 };
    }
    const updated: StoredBriefRecord = {
      ...brief,
      stage: "PROJECT_CLOSED",
      updatedAt: new Date().toISOString(),
    };
    store.briefs[idx] = updated;
    await persistStore(store);
    return { brief: updated };
  }

  return { error: "Invalid stage transition.", status: 400 };
}

export async function addFreelancerQuestion(
  user: PublicUser,
  briefId: string,
  text: string
): Promise<{ brief: StoredBriefRecord } | { error: string; status: number }> {
  if (user.role !== "freelancer") {
    return { error: "Only freelancers can ask the client a question here.", status: 403 };
  }
  const cleanText = text.trim().slice(0, 500);
  if (!cleanText) {
    return { error: "Please enter a question for the client.", status: 400 };
  }

  const store = ensureStoreLoaded();
  const idx = store.briefs.findIndex((b) => b.id === briefId);
  if (idx === -1) return { error: "Brief not found.", status: 404 };
  const brief = store.briefs[idx];

  const hasAccess = user.isDemo
    ? isDemoBrief(brief)
    : (!isDemoBrief(brief) || brief.freelancerId === user.id) &&
      (brief.freelancerId === user.id ||
        brief.freelancerId === "" ||
        brief.freelancerId === OPEN_POOL_ID);
  if (!hasAccess) {
    return { error: "You do not have access to this brief.", status: 403 };
  }

  const updated: StoredBriefRecord = {
    ...brief,
    questions: [
      ...brief.questions,
      { id: `fq_${crypto.randomBytes(4).toString("hex")}`, text: cleanText },
    ],
    updatedAt: new Date().toISOString(),
  };

  store.briefs[idx] = updated;
  await persistStore(store);
  return { brief: updated };
}

export async function addChangeRequest(
  user: PublicUser,
  briefId: string,
  summary: string
): Promise<{ brief: StoredBriefRecord } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const idx = store.briefs.findIndex((b) => b.id === briefId);
  if (idx === -1) return { error: "Brief not found.", status: 404 };
  const brief = store.briefs[idx];

  if (user.role !== "client" || !brief.clientIds.includes(user.id)) {
    return { error: "Only the client can request an extra feature.", status: 403 };
  }
  if (brief.stage !== "DELIVERED" && brief.stage !== "CHANGE_REQUESTED") {
    return { error: "Change requests apply after initial work is delivered.", status: 400 };
  }

  const cleanSummary = summary.trim().slice(0, 600);
  if (!cleanSummary) {
    return { error: "Describe the extra feature you want added.", status: 400 };
  }

  const now = new Date().toISOString();
  const diffVsOriginal: string[] = [
    `Original locked brief: "${brief.original.slice(0, 120)}${brief.original.length > 120 ? "…" : ""}"`,
    `Baseline deliverables agreed: ${brief.deliverables.length} item(s)`,
    `Added post-delivery feature request: "${cleanSummary}"`,
  ];

  const newCr: ChangeRequest = {
    id: `cr_${crypto.randomBytes(6).toString("hex")}`,
    summary: cleanSummary,
    diffVsOriginal,
    status: "PENDING",
    createdAt: now,
    updatedAt: now,
  };

  const updated: StoredBriefRecord = {
    ...brief,
    stage: "CHANGE_REQUESTED",
    changeRequests: [newCr, ...(brief.changeRequests ?? [])].slice(0, 20),
    updatedAt: now,
  };

  store.briefs[idx] = updated;
  await persistStore(store);
  return { brief: updated };
}

export async function respondToChangeRequest(
  user: PublicUser,
  briefId: string,
  crId: string,
  decision: "ACCEPTED" | "DISCUSS",
  note?: string
): Promise<{ brief: StoredBriefRecord } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const idx = store.briefs.findIndex((b) => b.id === briefId);
  if (idx === -1) return { error: "Brief not found.", status: 404 };
  const brief = store.briefs[idx];

  if (user.role !== "freelancer" || brief.freelancerId !== user.id) {
    return { error: "Only the assigned freelancer can accept or discuss this change request.", status: 403 };
  }

  const targetCr = (brief.changeRequests ?? []).find((cr) => cr.id === crId);
  if (!targetCr) return { error: "Change request not found.", status: 404 };

  const now = new Date().toISOString();
  const nextRequests = brief.changeRequests.map((cr) =>
    cr.id === crId
      ? {
          ...cr,
          status: decision,
          freelancerNote: note?.trim().slice(0, 400) || undefined,
          updatedAt: now,
        }
      : cr
  );

  const nextDeliverables =
    decision === "ACCEPTED"
      ? [
          ...brief.deliverables,
          {
            id: `del_${crypto.randomBytes(4).toString("hex")}`,
            label: `[Change Request] ${targetCr.summary}`,
            status: "CONFIRMED" as const,
            done: false,
          },
        ]
      : brief.deliverables;

  const updated: StoredBriefRecord = {
    ...brief,
    stage: decision === "ACCEPTED" ? "IN_PROGRESS" : "CHANGE_REQUESTED",
    changeRequests: nextRequests,
    deliverables: nextDeliverables,
    updatedAt: now,
  };

  store.briefs[idx] = updated;
  await persistStore(store);
  return { brief: updated };
}

export async function joinBriefByShareCode(
  user: PublicUser,
  code: string
): Promise<{ brief: StoredBriefRecord } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const normalizedCode = code.trim().toUpperCase();
  const idx = store.briefs.findIndex((b) => b.shareCode.toUpperCase() === normalizedCode);
  if (idx === -1) {
    return { error: "No project brief found with that access code.", status: 404 };
  }
  const brief = store.briefs[idx];
  if (user.role === "client") {
    if (!brief.clientIds.includes(user.id)) {
      brief.clientIds = [...brief.clientIds, user.id];
      brief.updatedAt = new Date().toISOString();
      store.briefs[idx] = brief;
      await persistStore(store);
    }
  } else if (brief.freelancerId !== user.id && brief.freelancerId !== OPEN_POOL_ID) {
    return { error: "This brief is assigned to another freelancer.", status: 403 };
  }
  return { brief };
}

export async function submitClientUpdate(
  user: PublicUser,
  briefId: string,
  payload: {
    missingAnswers?: Record<string, string>;
    unclearClarifications?: Record<string, string>;
    appendReply?: string;
    signOff?: boolean;
  }
): Promise<{ brief: StoredBriefRecord } | { error: string; status: number }> {
  const store = ensureStoreLoaded();
  const idx = store.briefs.findIndex((b) => b.id === briefId);
  if (idx === -1) return { error: "Brief not found.", status: 404 };
  const brief = store.briefs[idx];

  const hasAccess =
    brief.freelancerId === user.id ||
    brief.clientIds.includes(user.id) ||
    brief.invitedClientEmails.includes(user.email);

  if (!hasAccess) {
    return { error: "You do not have access to update this brief.", status: 403 };
  }

  let nextMissing = brief.missing;
  if (payload.missingAnswers && typeof payload.missingAnswers === "object") {
    nextMissing = brief.missing.map((m) => {
      const val = payload.missingAnswers?.[m.id];
      if (typeof val === "string") {
        const trimmed = val.trim().slice(0, 600);
        return {
          ...m,
          answer: trimmed,
          resolved: trimmed.length > 0,
        };
      }
      return m;
    });
  }

  let nextUnclear = brief.unclear;
  if (payload.unclearClarifications && typeof payload.unclearClarifications === "object") {
    nextUnclear = brief.unclear.map((u) => {
      const val = payload.unclearClarifications?.[u.id];
      if (typeof val === "string") {
        return {
          ...u,
          clarification: val.trim().slice(0, 600),
        };
      }
      return u;
    });
  }

  let nextReplies = brief.replies;
  if (typeof payload.appendReply === "string") {
    const trimmedReply = payload.appendReply.trim().slice(0, 5000);
    if (trimmedReply.length > 0) {
      nextReplies = [...brief.replies, trimmedReply].slice(0, 20);
    }
  }

  let nextSignOff = brief.clientSignOff;
  if (typeof payload.signOff === "boolean") {
    nextSignOff = payload.signOff
      ? {
          signedBy: user.name,
          signedById: user.id,
          signedAt: new Date().toISOString(),
        }
      : null;
  }

  const updated: StoredBriefRecord = {
    ...brief,
    clientIds:
      user.role === "client" && !brief.clientIds.includes(user.id)
        ? [...brief.clientIds, user.id]
        : brief.clientIds,
    missing: nextMissing,
    unclear: nextUnclear,
    replies: nextReplies,
    clientSignOff: nextSignOff,
    updatedAt: new Date().toISOString(),
  };

  store.briefs[idx] = updated;
  await persistStore(store);
  return { brief: updated };
}
