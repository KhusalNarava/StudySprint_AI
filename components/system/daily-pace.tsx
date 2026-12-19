import { minutesToHoursLabel } from "@/lib/schemas";

/** One day's share of the weekly goal, rounded to a whole minute. The weekly goal stays the main number. */
export function dailyPaceMinutes(weeklyMinutes: number): number {
  const weekly = Number.isFinite(weeklyMinutes) ? Math.max(0, weeklyMinutes) : 0;
  return Math.round(weekly / 7);
}

/** "Goal: 10 h per week - about 1 h 26 min a day". */
export function dailyPaceSentence(weeklyMinutes: number): string {
  const goal = minutesToHoursLabel(weeklyMinutes);
  const day = minutesToHoursLabel(dailyPaceMinutes(weeklyMinutes));
  return `Goal: ${goal} per week - about ${day} a day`;
}

export function DailyPace({ minutes }: { minutes: number }) {
  return <p className="mr-auto text-sm text-ink-muted">{dailyPaceSentence(minutes)}</p>;
}
