/**
 * Whether a key press is someone typing into a form field (the furniture panel's sizes, colours,
 * notes…), in which case the app's keyboard shortcuts (views, time of day, lights, walking, doors,
 * furniture keys) must leave it alone.
 */
export function isTyping(e: KeyboardEvent): boolean {
  const t = e.target
  if (!(t instanceof HTMLElement)) return false
  if (t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t.isContentEditable) return true
  if (t instanceof HTMLInputElement) {
    // Button-like inputs take no text, so shortcuts still work after clicking one.
    return !['button', 'checkbox', 'radio', 'range', 'reset', 'submit', 'file', 'image'].includes(t.type)
  }
  return false
}
