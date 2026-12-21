import { useProfileStore } from '@/store/profileStore';
import { useApplicationStore } from '@/store/applicationStore';
import { useTimelineStore } from '@/store/timelineStore';
import { useShareStore } from '@/features/community/shareStore';
import { setAppFlags, type AppFlags } from '@/services/analyticsService';

/**
 * App settings and progress as plain enums and yes/no flags, attached to every analytics event so the
 * ops dashboard can tell, say, dark-mode installs from light ones. Never a score, input, date,
 * name or any content of a timeline or checklist.
 */
export function currentFlags(): AppFlags {
  const profile = useProfileStore.getState().profile;
  return {
    theme: profile?.theme ?? 'system',
    accent: profile?.accent_color ?? 'default',
    font: profile?.font ?? 'system',
    language: profile?.language ?? 'en',
    push_on: profile?.notifications_enabled ?? false,
    has_application: useApplicationStore.getState().application !== null,
    has_milestone: useTimelineStore.getState().milestones.length > 0,
    shared_timeline: useShareStore.getState().settings !== null,
  };
}

let started = false;

/** Sends the flags now and again whenever one of the four stores changes. Call once at launch. */
export function startAppFlags(): void {
  if (started) return;
  started = true;
  const push = () => setAppFlags(currentFlags());
  push();
  useProfileStore.subscribe(push);
  useApplicationStore.subscribe(push);
  useTimelineStore.subscribe(push);
  useShareStore.subscribe(push);
}
