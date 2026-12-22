// Medication tracking. Opening the pillbox counts as taking the dose (brief, "Residents and their routines").
import { RULES, type Resident } from "./config";
import { clock, MINUTE_MS, londonDateKey, londonParts, londonToUtc, toMinutes } from "./time";
import type { Acknowledgement, DoseView, Reason } from "./types";

export interface MedicationContext {
  now: number;
  coverageStart: number | null;           // when we first received device data
  pillboxOpenTimes: number[];             // today's open events for this resident's room, ascending
  acks: Record<string, Acknowledgement>;
  redExpiryMin?: number;                  // unattended runs: stop raising a missed dose this long after it became "missed"
}
export interface MedicationResult { doses: DoseView[]; reasons: Reason[] }

const LUNCH_FROM_HOUR = 11;
const EVENING_FROM_HOUR = 16;

function doseLabel(time: string): string {
  const hour = Number(time.split(":")[0]);
  return hour < LUNCH_FROM_HOUR ? "Morning" : hour < EVENING_FROM_HOUR ? "Lunchtime" : "Evening";
}

/** Scheduled doses are UK local times; return the UTC instant for today's date. */
function scheduledInstant(now: number, time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  const today = londonParts(now);
  return londonToUtc(today.y, today.m, today.d, hour, minute);
}

interface DoseOutcome { dose: DoseView; reason?: Reason }

function classifyDose(resident: Resident, time: string, takenAt: number | null, ctx: MedicationContext): DoseOutcome {
  const scheduled = scheduledInstant(ctx.now, time);
  const key = `med|${resident.id}|${londonDateKey(ctx.now)}|${time}`;
  const label = doseLabel(time);
  const base = { key, time, label };
  const window = RULES.medWindow * MINUTE_MS;

  if (takenAt !== null) {
    const minutesLate = toMinutes(takenAt - scheduled);
    if (minutesLate <= RULES.medWindow) return { dose: { ...base, status: "on_time", takenAt } };
    const stillRecent = ctx.now - takenAt < RULES.lateTakenShowMin * MINUTE_MS;
    return {
      dose: { ...base, status: "late", takenAt, minutes: minutesLate },
      reason: stillRecent ? {
        key: `${key}|late`, level: "amber", text: `${label} medication taken ${minutesLate} minutes late`,
        task: `Note that ${resident.name} took their ${label.toLowerCase()} medication late.`,
      } : undefined,
    };
  }
  // If the feed only started after the window closed we cannot know whether it was taken.
  const unverifiable = ctx.coverageStart === null || ctx.coverageStart > scheduled + window;
  if (unverifiable) return { dose: { ...base, status: ctx.now > scheduled + window ? "no_data" : "upcoming" } };
  if (ctx.now < scheduled - window) return { dose: { ...base, status: "upcoming" } };
  if (ctx.now <= scheduled + window) return { dose: { ...base, status: "due" } };

  const minutesLate = toMinutes(ctx.now - scheduled);
  if (ctx.now <= scheduled + RULES.medMaxLate * MINUTE_MS) {
    return {
      dose: { ...base, status: "overdue", minutes: minutesLate },
      reason: { key: `${key}|overdue`, level: "amber", text: `${label} medication ${minutesLate} minutes late`,
        task: `Remind ${resident.name} to take their ${label.toLowerCase()} medication.` },
    };
  }
  const expired = ctx.redExpiryMin !== undefined && ctx.now > scheduled + (RULES.medMaxLate + ctx.redExpiryMin) * MINUTE_MS;
  return {
    dose: { ...base, status: "missed", minutes: minutesLate },
    reason: ctx.acks[key] || expired ? undefined : { key, level: "red", sticky: true, ackable: true,
      text: `${label} medication missed (due ${time})`,
      task: `Check ${resident.name}: ${label.toLowerCase()} medication was not taken (due ${time}).` },
  };
}

/** Each dose claims the first unused pillbox opening in [scheduled - 15 min, scheduled + 1 h]. */
function claimOpenings(resident: Resident, ctx: MedicationContext): { takenAt: (number | null)[]; unclaimed: number[] } {
  const used = new Set<number>();
  const takenAt = resident.meds.map((time) => {
    const scheduled = scheduledInstant(ctx.now, time);
    const index = ctx.pillboxOpenTimes.findIndex((openedAt, i) =>
      !used.has(i) && openedAt >= scheduled - RULES.medWindow * MINUTE_MS && openedAt <= scheduled + RULES.medMaxLate * MINUTE_MS);
    if (index < 0) return null;
    used.add(index);
    return ctx.pillboxOpenTimes[index];
  });
  return { takenAt, unclaimed: ctx.pillboxOpenTimes.filter((_, i) => !used.has(i)) };
}

function unexpectedOpening(resident: Resident, openedAt: number): Reason {
  return {
    key: `pillextra|${resident.id}|${openedAt}`, level: "amber", ackable: true,
    text: `Pillbox opened at an unexpected time (${clock(openedAt)})`,
    task: `Check ${resident.name} has not taken an extra dose (pillbox opened at ${clock(openedAt)}).`,
  };
}

export function evaluateMedication(resident: Resident, ctx: MedicationContext): MedicationResult {
  const { takenAt, unclaimed } = claimOpenings(resident, ctx);
  const outcomes = resident.meds.map((time, i) => classifyDose(resident, time, takenAt[i], ctx));
  const reasons = outcomes.flatMap((o) => (o.reason ? [o.reason] : []));
  for (const openedAt of unclaimed)
    if (ctx.now - openedAt < RULES.unexpectedPillShowMin * MINUTE_MS) reasons.push(unexpectedOpening(resident, openedAt));
  return { doses: outcomes.map((o) => ({ ...o.dose, acked: ctx.acks[o.dose.key] ?? null })), reasons };
}

