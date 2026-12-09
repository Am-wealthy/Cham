/**
 * Safe Browser Event Utility & Image Creator
 * Ensures reliable custom events and images across modern browsers, iframes, and WebViews.
 */

/**
 * Creates an event safely using CustomEvent constructor with automatic fallback
 * to document.createEvent('CustomEvent') if needed.
 */
export function createSafeCustomEvent<T = any>(
  type: string,
  detail?: T,
  options?: { bubbles?: boolean; cancelable?: boolean }
): Event {
  const bubbles = options?.bubbles ?? true;
  const cancelable = options?.cancelable ?? true;

  if (typeof window !== "undefined") {
    // 1. Try standard CustomEvent constructor
    try {
      if (typeof window.CustomEvent === "function") {
        return new window.CustomEvent(type, { detail, bubbles, cancelable });
      }
    } catch (err) {
      // Caught "Illegal constructor" error in WebViews - fallback to createEvent
    }

    // 2. Try document.createEvent("CustomEvent")
    if (typeof document !== "undefined" && typeof document.createEvent === "function") {
      try {
        const evt = document.createEvent("CustomEvent");
        evt.initCustomEvent(type, bubbles, cancelable, detail);
        return evt;
      } catch (err) {}
    }

    // 3. Fallback to basic Event with detail property
    try {
      const basicEvt = new Event(type, { bubbles, cancelable });
      (basicEvt as any).detail = detail;
      return basicEvt;
    } catch (err) {}

    // 4. Legacy document.createEvent("Event")
    if (typeof document !== "undefined" && typeof document.createEvent === "function") {
      try {
        const legacyEvt = document.createEvent("Event");
        legacyEvt.initEvent(type, bubbles, cancelable);
        (legacyEvt as any).detail = detail;
        return legacyEvt;
      } catch (err) {}
    }
  }

  // Generic dummy event for non-DOM environments
  return { type, detail } as unknown as Event;
}

/**
 * Dispatches an event safely on the window or target element without throwing Illegal constructor errors.
 */
export function safeDispatchEvent(type: string, detail?: any, target: EventTarget = window): boolean {
  if (typeof window === "undefined" || !target) return false;
  try {
    const evt = createSafeCustomEvent(type, detail);
    return target.dispatchEvent(evt);
  } catch (err) {
    console.warn("safeDispatchEvent notice:", err);
    return false;
  }
}

/**
 * Creates an HTMLImageElement safely across all browsers and WebViews
 */
export function createSafeImage(): HTMLImageElement {
  if (typeof window !== "undefined") {
    try {
      if (typeof Image === "function") {
        return new Image();
      }
    } catch (err) {}
    if (typeof document !== "undefined" && typeof document.createElement === "function") {
      return document.createElement("img");
    }
  }
  return {} as HTMLImageElement;
}
