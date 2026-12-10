// First-time guided tour (driver.js). Steps point at elements by id; see dashboard.tsx.
import { driver, type DriveStep } from "driver.js";
import "driver.js/dist/driver.css";

export const TOUR_SEEN_KEY = "care-home-monitor:tour-seen-v1";

const STEPS: DriveStep[] = [
  { element: "#tour-priority", popover: { title: "Who needs you first", description: "Residents are listed most urgent first. Red means act now, amber means check soon, green means all is well. Tap a name to see why." } },
  { element: "#tour-detail", popover: { title: "Why and what to do", description: "Here you see the reasons in plain words, today's medication, and a short list of tasks. Press \"I'm on it\" to tell colleagues you are dealing with an alert." } },
  { element: "#tour-map", popover: { title: "Live map", description: "Each coloured circle is a resident. A pulsing red ! marks a possible fall. Orange kettle = heating, blue bed = someone in bed." } },
  { element: "#tour-rooms", popover: { title: "Room devices", description: "The door, bed, kettle and pillbox in each room. Amber text means something is open or on." } },
  { element: "#tour-activity", popover: { title: "Activity monitor", description: "A running history of events and past alerts, so you can see what happened while you were away." } },
  { element: "#tour-tasks", popover: { title: "Check tasks", description: "Everything that needs doing, in one list." } },
  { element: "#tour-sound", popover: { title: "Sound alerts", description: "Turn this on to hear a beep when a new red alert arrives." } },
  { element: "#tour-help", popover: { title: "Need a reminder?", description: "Open the legend any time. You can also replay this tour from there." } },
];

export function startTour(): void {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tour = driver({
    steps: STEPS, showProgress: true, animate: !reducedMotion, allowClose: true,
    nextBtnText: "Next", prevBtnText: "Back", doneBtnText: "Done",
    onDestroyed: () => localStorage.setItem(TOUR_SEEN_KEY, "1"),
  });
  tour.drive();
}
