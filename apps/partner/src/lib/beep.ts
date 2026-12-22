/** Short alert tone for new orders. */
export function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = new Ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.connect(g);
    g.connect(c.destination);
    g.gain.value = 0.08;
    o.frequency.value = 880;
    o.start();
    o.stop(c.currentTime + 0.25);
  } catch {
    /* audio not available */
  }
}
