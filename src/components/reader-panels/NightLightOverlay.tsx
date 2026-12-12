import { useReadingModeStore } from '../../store/readingModeStore';

/**
 * Screen-wide Night Light: a warm multiply filter plus a dimming layer. It sits above the
 * book *and* the toolbars, so the whole reader shifts consistently, and it works in
 * fullscreen because it lives inside the document element. It never captures input.
 */
export function NightLightOverlay() {
  const { nightLight, warmth, brightness } = useReadingModeStore();
  const dim = 1 - brightness;
  return (
    <>
      {nightLight && warmth > 0 && (
        <div
          aria-hidden="true"
          data-testid="night-light"
          className="pointer-events-none fixed inset-0 z-[70] transition-opacity duration-500"
          style={{ background: `rgb(255 ${Math.round(190 - warmth * 70)} ${Math.round(110 - warmth * 90)})`, mixBlendMode: 'multiply', opacity: 0.18 + warmth * 0.42 }}
        />
      )}
      {dim > 0.001 && <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[71] bg-black transition-opacity duration-300" style={{ opacity: dim * 0.75 }} />}
    </>
  );
}
