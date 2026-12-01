import posthog from "posthog-js";
import { useEffect } from "react";
import { useLocation } from "react-router";

/**
 * Product analytics (PostHog Cloud EU).
 *
 * Runs only when VITE_PUBLIC_POSTHOG_KEY is set at build time (Netlify
 * environment variable). Local dev, unit tests and e2e tests build without it,
 * so they send nothing.
 *
 * Privacy choices (docs/source/public-mvp-todo.md):
 * - cookieless: state is kept in memory only, nothing is written to cookies or
 *   localStorage; every page load is a new anonymous visitor
 * - no person profiles, no session recording
 * - Autocapture records clicks on links and buttons only. Typed text, form
 *   changes and submits are never captured. Areas that show candidate data or
 *   take free text are marked with the `ph-no-capture` class.
 */
let enabled = false;

export function initAnalytics() {
  const key = import.meta.env.VITE_PUBLIC_POSTHOG_KEY;
  if (!key) return;

  posthog.init(key, {
    api_host: import.meta.env.VITE_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com",
    persistence: "memory",
    person_profiles: "identified_only",
    disable_session_recording: true,
    // Screens live in the URL hash (HashRouter), which PostHog's automatic
    // pageview tracking ignores. PageviewTracker sends them instead.
    capture_pageview: false,
    capture_pageleave: true,
    autocapture: {
      dom_event_allowlist: ["click"],
      element_allowlist: ["a", "button"],
    },
  });
  enabled = true;
}

/** Sends one $pageview per screen, including the first one. Render inside the router. */
export function PageviewTracker() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (enabled) posthog.capture("$pageview");
  }, [pathname]);
  return null;
}
