import { useEffect, useRef } from 'react'

/**
 * Modal behaviour every overlay needs: move focus inside on open, keep
 * Tab cycling within it, close on Escape, and give focus back to
 * whatever opened it. Without this a keyboard user can tab into the
 * game behind the modal or get stranded on <body> after it closes.
 *
 * Returns the ref to put on the dialog element and the props that make
 * it announce itself as a modal dialog.
 */
export function useModal<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T | null>(null)

  useEffect(() => {
    const el = ref.current
    const opener = document.activeElement as HTMLElement | null
    const focusables = () =>
      el ? [...el.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])',
      )].filter((e) => e.offsetParent !== null) : []

    focusables()[0]?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      if (e.key !== 'Tab' || !el) return
      const items = focusables()
      if (!items.length) return
      const first = items[0]!
      const last = items[items.length - 1]!
      const active = document.activeElement
      // Wrap at both ends so Tab never reaches the page behind.
      if (e.shiftKey && (active === first || !el.contains(active))) {
        e.preventDefault(); last.focus()
      } else if (!e.shiftKey && (active === last || !el.contains(active))) {
        e.preventDefault(); first.focus()
      }
    }

    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      // The opener may have been re-rendered away (React often swaps
      // the element), so only restore focus if it is still mounted;
      // otherwise land on the nearest stable control instead of <body>.
      if (opener?.isConnected) opener.focus()
      else document.querySelector<HTMLElement>('.panel-close, .nav-step, .primary')?.focus()
    }
  }, [onClose])

  return {
    ref,
    dialogProps: { role: 'dialog' as const, 'aria-modal': true },
  }
}
