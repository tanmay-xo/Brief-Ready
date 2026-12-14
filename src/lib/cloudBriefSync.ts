import type { User } from "firebase/auth";
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import { calculateReadiness } from "./readiness";
import type { Brief } from "../types/brief";

export type CloudDeliveryStatus =
  | "Sent"
  | "Viewed"
  | "Accepted"
  | "Change Requested"
  | "Declined"
  | "Completed";

export type CloudBriefStage =
  | "SENT"
  | "VIEWED"
  | "ACCEPTED"
  | "IN_PROGRESS"
  | "CHANGE_REQUESTED"
  | "DELIVERED"
  | "DECLINED";

export interface CloudSharedBrief {
  shareCode: string;
  title: string;
  clientUid: string;
  clientName: string;
  freelancerUid: string;
  freelancerName: string;
  deliveryStatus: CloudDeliveryStatus;
  stage: CloudBriefStage;
  readinessPercentage: number;
  brief: Brief;
  createdAt: string;
  updatedAt: string;
}

export interface CloudBriefMessage {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: "client" | "freelancer";
  text: string;
  createdAt: string;
}

export interface CloudChangeRequest {
  id: string;
  authorUid: string;
  authorName: string;
  summary: string;
  proposedImpact: string;
  status: "PENDING" | "ACCEPTED" | "DISCUSS";
  clientResponse: string;
  createdAt: string;
  updatedAt: string;
}

export interface CloudStageEvent {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: "client" | "freelancer";
  stage: CloudBriefStage;
  note: string;
  createdAt: string;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateShareCode(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = "";
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `BR-${suffix}`;
}

export function extractShareCode(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Match ?code=BR-XXXXXX or /brief/BR-XXXXXX anywhere inside a pasted link
  const urlParamMatch = trimmed.match(/[?&]code=([A-Za-z0-9-]{4,24})/i);
  if (urlParamMatch) {
    return normalizeCode(urlParamMatch[1]);
  }
  const pathMatch = trimmed.match(/\/brief\/([A-Za-z0-9-]{4,24})/i);
  if (pathMatch) {
    return normalizeCode(pathMatch[1]);
  }

  return normalizeCode(trimmed);
}

function normalizeCode(raw: string): string | null {
  const upper = raw.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  if (!upper) return null;
  // Support users typing "7K4M9X" without the "BR-" prefix
  const withPrefix =
    !upper.includes("-") && upper.length === 6 ? `BR-${upper}` : upper;
  if (withPrefix.length < 4 || withPrefix.length > 24) return null;
  if (!/^[A-Z0-9-]+$/.test(withPrefix)) return null;
  return withPrefix;
}

export function buildShareUrl(shareCode: string): string {
  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "";
  return `${origin}/?code=${encodeURIComponent(shareCode)}`;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(
    /[^a-zA-Z0-9_-]/g,
    ""
  );
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (
    val &&
    typeof val === "object" &&
    "toDate" in val &&
    typeof (val as { toDate: () => Date }).toDate === "function"
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

function displayNameFromUser(user: User, fallback: string): string {
  const clean = (user.displayName || user.email?.split("@")[0] || fallback)
    .trim()
    .slice(0, 80);
  return clean || fallback;
}

function deriveTitle(brief: Brief, provided?: string): string {
  const clean = (provided ?? "").trim();
  if (clean) return clean.slice(0, 140);
  const firstSentence = brief.original
    .trim()
    .split(/[.!?\n]/)[0]
    ?.trim();
  if (!firstSentence) return "Project Brief";
  return firstSentence.length > 72
    ? `${firstSentence.slice(0, 69).trim()}...`
    : firstSentence;
}

/**
 * Strips undefined values recursively so Firestore writes always succeed
 * and conform strictly to firebase-blueprint.json boundaries.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function mapDocToCloudBrief(data: Record<string, unknown>): CloudSharedBrief {
  const brief: Brief = {
    original: typeof data.original === "string" ? data.original : "",
    confirmed: Array.isArray(data.confirmed)
      ? (data.confirmed as Brief["confirmed"])
      : [],
    unclear: Array.isArray(data.unclear)
      ? (data.unclear as Brief["unclear"])
      : [],
    missing: Array.isArray(data.missing)
      ? (data.missing as Brief["missing"])
      : [],
    deliverables: Array.isArray(data.deliverables)
      ? (data.deliverables as Brief["deliverables"])
      : [],
    questions: Array.isArray(data.questions)
      ? (data.questions as Brief["questions"])
      : [],
    mode: data.mode === "manual" ? "manual" : "rules",
  };

  return {
    shareCode: String(data.shareCode ?? ""),
    title: String(data.title ?? "Project Brief"),
    clientUid: String(data.clientUid ?? ""),
    clientName: String(data.clientName ?? "Client"),
    freelancerUid: String(data.freelancerUid ?? ""),
    freelancerName: String(data.freelancerName ?? ""),
    deliveryStatus: (data.deliveryStatus as CloudDeliveryStatus) || "Sent",
    stage: (data.stage as CloudBriefStage) || "SENT",
    readinessPercentage:
      typeof data.readinessPercentage === "number"
        ? data.readinessPercentage
        : calculateReadiness(brief).percentage,
    brief,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function publishCloudBrief(params: {
  brief: Brief;
  user: User;
  freelancerName?: string;
  projectTitle?: string;
}): Promise<CloudSharedBrief> {
  const { brief, user, freelancerName = "", projectTitle } = params;
  const shareCode = generateShareCode();
  const title = deriveTitle(brief, projectTitle);
  const clientName = displayNameFromUser(user, "Client");
  const readinessPercentage = calculateReadiness(brief).percentage;

  const payload = {
    shareCode,
    title: title.slice(0, 140),
    clientUid: user.uid,
    clientName,
    freelancerUid: "",
    freelancerName: freelancerName.trim().slice(0, 80),
    deliveryStatus: "Sent" as CloudDeliveryStatus,
    stage: "SENT" as CloudBriefStage,
    readinessPercentage,
    original: brief.original.slice(0, 5200),
    confirmed: stripUndefined(brief.confirmed.slice(0, 50)),
    unclear: stripUndefined(brief.unclear.slice(0, 50)),
    missing: stripUndefined(brief.missing.slice(0, 25)),
    deliverables: stripUndefined(brief.deliverables.slice(0, 60)),
    questions: stripUndefined(brief.questions.slice(0, 30)),
    mode: brief.mode === "manual" ? "manual" : "rules",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const briefPath = `sharedBriefs/${shareCode}`;
  try {
    await setDoc(doc(db, "sharedBriefs", shareCode), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, briefPath);
  }

  // Record initial SENT stage event
  const eventId = makeDocId("evt");
  const eventPath = `sharedBriefs/${shareCode}/stageEvents/${eventId}`;
  try {
    await setDoc(doc(db, "sharedBriefs", shareCode, "stageEvents", eventId), {
      actorUid: user.uid,
      actorName: clientName,
      actorRole: "client",
      stage: "SENT",
      note: freelancerName
        ? `Brief published & addressed to ${freelancerName.slice(0, 60)}`
        : "Brief published with live share link & access code",
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, eventPath);
  }

  const nowIso = new Date().toISOString();
  return {
    shareCode,
    title,
    clientUid: user.uid,
    clientName,
    freelancerUid: "",
    freelancerName: freelancerName.trim().slice(0, 80),
    deliveryStatus: "Sent",
    stage: "SENT",
    readinessPercentage,
    brief,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function claimAndOpenBriefByCode(params: {
  rawCode: string;
  user: User;
}): Promise<{ brief?: CloudSharedBrief; error?: string }> {
  const code = extractShareCode(params.rawCode);
  if (!code) {
    return {
      error: "Please enter a valid access code (for example, BR-7K4M9X) or paste a share link.",
    };
  }

  const path = `sharedBriefs/${code}`;
  let snap;
  try {
    snap = await getDoc(doc(db, "sharedBriefs", code));
  } catch (error) {
    // Distinguish already-claimed private brief (permission-denied) from code not found
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes("permission")) {
      return {
        error:
          "This brief has already been claimed by another freelancer account, or you need a verified Google account to view it.",
      };
    }
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    return {
      error: `No brief found for access code "${code}". Double-check the code or link and try again.`,
    };
  }

  const record = mapDocToCloudBrief(snap.data() as Record<string, unknown>);

  // If unclaimed, claim it for this freelancer and mark as Viewed in real time
  if (
    record.freelancerUid === "" &&
    record.stage !== "DELIVERED" &&
    record.stage !== "DECLINED"
  ) {
    const freelancerName =
      record.freelancerName || displayNameFromUser(params.user, "Freelancer");
    try {
      await updateDoc(doc(db, "sharedBriefs", code), {
        freelancerUid: params.user.uid,
        freelancerName,
        deliveryStatus: "Viewed",
        stage: "VIEWED",
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }

    const eventId = makeDocId("evt");
    try {
      await setDoc(doc(db, "sharedBriefs", code, "stageEvents", eventId), {
        actorUid: params.user.uid,
        actorName: freelancerName,
        actorRole: "freelancer",
        stage: "VIEWED",
        note: `${freelancerName} opened the brief via access code ${code}`,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `sharedBriefs/${code}/stageEvents/${eventId}`
      );
    }

    return {
      brief: {
        ...record,
        freelancerUid: params.user.uid,
        freelancerName,
        deliveryStatus: "Viewed",
        stage: "VIEWED",
        updatedAt: new Date().toISOString(),
      },
    };
  }

  return { brief: record };
}

export function subscribeToFreelancerInbox(
  uid: string,
  onData: (briefs: CloudSharedBrief[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "sharedBriefs";
  const q = query(
    collection(db, path),
    where("freelancerUid", "==", uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapDocToCloudBrief(d.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToClientBriefs(
  uid: string,
  onData: (briefs: CloudSharedBrief[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "sharedBriefs";
  const q = query(
    collection(db, path),
    where("clientUid", "==", uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapDocToCloudBrief(d.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToSingleCloudBrief(
  shareCode: string,
  onData: (brief: CloudSharedBrief | null) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `sharedBriefs/${shareCode}`;
  return onSnapshot(
    doc(db, "sharedBriefs", shareCode),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapDocToCloudBrief(snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToBriefLiveStreams(
  shareCode: string,
  callbacks: {
    onMessages: (items: CloudBriefMessage[]) => void;
    onChangeRequests: (items: CloudChangeRequest[]) => void;
    onStageEvents: (items: CloudStageEvent[]) => void;
    onError?: (err: Error) => void;
  }
): () => void {
  const msgPath = `sharedBriefs/${shareCode}/messages`;
  const crPath = `sharedBriefs/${shareCode}/changeRequests`;
  const evtPath = `sharedBriefs/${shareCode}/stageEvents`;

  const unsubMessages = onSnapshot(
    query(collection(db, msgPath), orderBy("createdAt", "asc"), limit(100)),
    (snap) => {
      callbacks.onMessages(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            authorUid: String(data.authorUid ?? ""),
            authorName: String(data.authorName ?? ""),
            authorRole: data.authorRole === "client" ? "client" : "freelancer",
            text: String(data.text ?? ""),
            createdAt: timestampToIso(data.createdAt),
          };
        })
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, msgPath);
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubChangeRequests = onSnapshot(
    query(collection(db, crPath), orderBy("createdAt", "desc"), limit(30)),
    (snap) => {
      callbacks.onChangeRequests(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            authorUid: String(data.authorUid ?? ""),
            authorName: String(data.authorName ?? ""),
            summary: String(data.summary ?? ""),
            proposedImpact: String(data.proposedImpact ?? ""),
            status:
              data.status === "ACCEPTED" || data.status === "DISCUSS"
                ? data.status
                : "PENDING",
            clientResponse: String(data.clientResponse ?? ""),
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        })
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, crPath);
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubStageEvents = onSnapshot(
    query(collection(db, evtPath), orderBy("createdAt", "asc"), limit(50)),
    (snap) => {
      callbacks.onStageEvents(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            actorUid: String(data.actorUid ?? ""),
            actorName: String(data.actorName ?? ""),
            actorRole: data.actorRole === "client" ? "client" : "freelancer",
            stage: (data.stage as CloudBriefStage) || "SENT",
            note: String(data.note ?? ""),
            createdAt: timestampToIso(data.createdAt),
          };
        })
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, evtPath);
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  return () => {
    unsubMessages();
    unsubChangeRequests();
    unsubStageEvents();
  };
}

export async function updateCloudBriefStage(params: {
  shareCode: string;
  stage: CloudBriefStage;
  deliveryStatus: CloudDeliveryStatus;
  user: User;
  role: "client" | "freelancer";
  note: string;
}): Promise<void> {
  const { shareCode, stage, deliveryStatus, user, role, note } = params;
  const path = `sharedBriefs/${shareCode}`;
  try {
    await updateDoc(doc(db, "sharedBriefs", shareCode), {
      stage,
      deliveryStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const eventId = makeDocId("evt");
  const evtPath = `sharedBriefs/${shareCode}/stageEvents/${eventId}`;
  try {
    await setDoc(doc(db, "sharedBriefs", shareCode, "stageEvents", eventId), {
      actorUid: user.uid,
      actorName: displayNameFromUser(
        user,
        role === "client" ? "Client" : "Freelancer"
      ),
      actorRole: role,
      stage,
      note: note.trim().slice(0, 240),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, evtPath);
  }
}

export async function sendCloudBriefMessage(params: {
  shareCode: string;
  user: User;
  role: "client" | "freelancer";
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 1000);
  if (!cleanText) return;

  const messageId = makeDocId("msg");
  const path = `sharedBriefs/${params.shareCode}/messages/${messageId}`;
  try {
    await setDoc(doc(db, "sharedBriefs", params.shareCode, "messages", messageId), {
      authorUid: params.user.uid,
      authorName: displayNameFromUser(
        params.user,
        params.role === "client" ? "Client" : "Freelancer"
      ),
      authorRole: params.role,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createCloudChangeRequest(params: {
  shareCode: string;
  user: User;
  summary: string;
  proposedImpact: string;
}): Promise<void> {
  const cleanSummary = params.summary.trim().slice(0, 600);
  const cleanImpact = params.proposedImpact.trim().slice(0, 300);
  if (!cleanSummary) return;

  const actorName = displayNameFromUser(params.user, "Freelancer");
  const crId = makeDocId("cr");
  const crPath = `sharedBriefs/${params.shareCode}/changeRequests/${crId}`;

  try {
    await setDoc(
      doc(db, "sharedBriefs", params.shareCode, "changeRequests", crId),
      {
        authorUid: params.user.uid,
        authorName: actorName,
        summary: cleanSummary,
        proposedImpact: cleanImpact,
        status: "PENDING",
        clientResponse: "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, crPath);
  }

  await updateCloudBriefStage({
    shareCode: params.shareCode,
    stage: "CHANGE_REQUESTED",
    deliveryStatus: "Change Requested",
    user: params.user,
    role: "freelancer",
    note: `Requested change: ${cleanSummary.slice(0, 160)}`,
  });
}

export async function respondToCloudChangeRequest(params: {
  shareCode: string;
  changeRequestId: string;
  decision: "ACCEPTED" | "DISCUSS";
  clientResponse: string;
  user: User;
}): Promise<void> {
  const { shareCode, changeRequestId, decision, clientResponse, user } = params;
  const cleanResp = clientResponse.trim().slice(0, 600);
  const crPath = `sharedBriefs/${shareCode}/changeRequests/${changeRequestId}`;

  try {
    await updateDoc(
      doc(db, "sharedBriefs", shareCode, "changeRequests", changeRequestId),
      {
        status: decision,
        clientResponse: cleanResp,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, crPath);
  }

  if (decision === "ACCEPTED") {
    await updateCloudBriefStage({
      shareCode,
      stage: "ACCEPTED",
      deliveryStatus: "Accepted",
      user,
      role: "client",
      note: cleanResp
        ? `Client approved change request: ${cleanResp.slice(0, 150)}`
        : "Client approved change request — scope confirmed",
    });
  } else {
    const eventId = makeDocId("evt");
    try {
      await setDoc(doc(db, "sharedBriefs", shareCode, "stageEvents", eventId), {
        actorUid: user.uid,
        actorName: displayNameFromUser(user, "Client"),
        actorRole: "client",
        stage: "CHANGE_REQUESTED",
        note: cleanResp
          ? `Client responded to change request: ${cleanResp.slice(0, 150)}`
          : "Client requested discussion on the change request",
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `sharedBriefs/${shareCode}/stageEvents/${eventId}`
      );
    }
  }
}
