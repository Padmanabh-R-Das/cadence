/** The first match that is on screen, trying each selector in the order written: a phone hides the sidebar's Add but keeps
 *  the bar's, and shows one part of a page at a time, so the first match in the page can be one nobody can see. A tour card
 *  pointed at it would be passed over. */
export function pick(sel: string, root: Pick<Document, 'querySelectorAll'> = document): HTMLElement | null {
  for (const one of sel.split(',')) {
    for (const el of root.querySelectorAll<HTMLElement>(one.trim())) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) return el;
    }
  }
  return null;
}
