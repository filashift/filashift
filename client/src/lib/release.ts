// Public milestone, not a build counter. Change deliberately with bilingual release notes.
export const MAJOR_RELEASE = "3.1";
// Full release ID (package.json version, injected by deploy/release.sh). Every release bumps it:
// patch for fixes, content, profiles and tooling; minor for new features (with new footer notes).
export const APP_VERSION: string = (import.meta as any).env?.VITE_APP_VERSION || MAJOR_RELEASE;
