/**
 * Fixed reference date for the prototype. All ages, delays, overdue and upcoming
 * classifications use this date, never the system clock.
 */
export const REFERENCE_DATE = '2026-12-01';

// Prototype assumptions — NOT verified Unduit policies or SLAs.
/** More than this many days since last day without the device received => "30+ days". */
export const RECOVERY_TARGET_DAYS = 30;
/** Kit delivered more than this many days ago with nothing shipped => "Not shipped back". */
export const NOT_SHIPPED_BACK_DAYS = 7;
/** Reminders without reply => "Unresponsive". */
export const UNRESPONSIVE_REMINDERS = 3;
/** Kits should go out before the last day: recovery can start this many days before departure. */
export const PRE_DEPARTURE_KIT_DAYS = 5;
/** Countries treated as domestic (no International tag). */
export const HOME_COUNTRY = 'United States';

export const WORKSPACE = {
  company: 'Brightline',
  user: 'Maya',
  role: 'IT Manager',
};
