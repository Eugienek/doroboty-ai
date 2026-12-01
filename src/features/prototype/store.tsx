import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePostHog } from "@posthog/react";
import {
  currentPerson,
  initialState,
  transition,
  type Action,
  type Person,
  type State,
} from "./model";
import { parseState, readState, saveState, type StoragePort } from "./storage";
function browserStorage(): StoragePort | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const posthogConfigured = Boolean(
  import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN && import.meta.env.VITE_PUBLIC_POSTHOG_HOST,
);
function useStore() {
  const posthog = usePostHog();
  const [loaded] = useState(() => readState(browserStorage()));
  const [state, setState] = useState(loaded.state);
  const [issue, setIssue] = useState(loaded.issue);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(loaded.blocked);
  const latest = useRef(state);
  const restoredIdentity = useRef(false);
  function identify(person: Person) {
    posthog.identify(person.id, { name: person.name, role: person.role });
  }
  function syncIdentity(previous: State, next: State) {
    if (!posthogConfigured) return;
    const previousPerson = currentPerson(previous);
    const nextPerson = currentPerson(next);
    if (previousPerson?.id === nextPerson?.id) return;
    try {
      if (previousPerson) posthog.reset();
      if (nextPerson) identify(nextPerson);
    } catch {
      // Analytics must not interrupt the prototype's local state transitions.
    }
  }
  function commit(next: State, replace = false) {
    const previous = latest.current;
    latest.current = next;
    setState(next);
    setError("");
    if (!(blocked && !replace)) {
      try {
        saveState(browserStorage(), next);
        setIssue("");
        if (replace) setBlocked(false);
      } catch (e) {
        setIssue((e as Error).message);
      }
    }
    syncIdentity(previous, next);
  }
  function run(action: Action) {
    try {
      commit(transition(latest.current, action));
      return true;
    } catch (e) {
      setError(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Sprawdź poprawność i długość wprowadzonych danych.",
      );
      return false;
    }
  }
  function importState(raw: string) {
    try {
      const next = parseState(raw);
      commit(next, true);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }
  useEffect(() => {
    document.documentElement.classList.remove("dark");
  }, []);
  useEffect(() => {
    if (restoredIdentity.current || !posthogConfigured) return;
    restoredIdentity.current = true;
    const person = currentPerson(latest.current);
    if (!person) return;
    try {
      posthog.identify(person.id, { name: person.name, role: person.role });
    } catch {
      // Analytics must not interrupt the prototype's initial render.
    }
  }, [posthog]);
  return {
    state,
    issue,
    error,
    blocked,
    original: loaded.original,
    run,
    importState,
    clearError: () => setError(""),
    reset: () => commit(initialState(), true),
  };
}
type Store = ReturnType<typeof useStore>;
const Context = createContext<Store | null>(null);
export function PrototypeProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function usePrototype() {
  const store = useContext(Context);
  if (!store) throw new Error("PrototypeProvider is required");
  return store;
}
