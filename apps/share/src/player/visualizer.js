// Keep the media element on its native audio path until playback is requested.
function attachVisualizer(audio, button) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const glow = document.querySelector(".glow");
  const [bass, mids, highs] = glow.children;
  let context;
  let analyser;
  let spectrum;
  let frame;

  async function connect() {
    if (reduced.matches || !window.AudioContext) return;
    try {
      context ??= new AudioContext();
      await context.resume();
      if (analyser || context.state !== "running") return;

      const meter = context.createAnalyser();
      meter.fftSize = 2048;
      meter.smoothingTimeConstant = 0.65;
      meter.minDecibels = -85;
      meter.maxDecibels = -10;
      spectrum = new Uint8Array(meter.frequencyBinCount);
      const source = context.createMediaElementSource(audio);
      source.connect(context.destination);
      source.connect(meter);
      analyser = meter;
      start();
    } catch {
      // Playback can continue without an analyser.
    }
  }

  function level(low, high) {
    const bin = analyser.fftSize / context.sampleRate;
    const first = Math.ceil(low * bin);
    const end = Math.min(spectrum.length, Math.ceil(high * bin));
    let sum = 0;
    for (let i = first; i < end; i++) sum += spectrum[i];
    return sum / (255 * Math.max(1, end - first));
  }

  function draw() {
    analyser.getByteFrequencyData(spectrum);
    const low = Math.min(1, level(35, 180) * 1.48) ** 2;
    const middle = Math.min(1, level(250, 1800) * 1.85) ** 2;
    const high = Math.min(1, level(2500, 10000) * 2.5) ** 2;

    bass.style.transform = "scale(" + (1 + low * .22) + "," + (1 + low * .65) + ")";
    bass.style.opacity = .58 + low * .32;
    mids.style.transform = "translateY(" + (-35 * middle) + "%) scale(" + (1 + middle * .4) + ")";
    mids.style.opacity = middle * .62;
    highs.style.transform = "translateY(" + (-32 * high) + "%) scale(" + (1 + high * .5) + ")";
    highs.style.opacity = high * .62;
    frame = requestAnimationFrame(draw);
  }

  function start() {
    if (!analyser || frame || audio.paused || reduced.matches || document.hidden) return;
    glow.classList.add("active");
    draw();
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = null;
    glow.classList.remove("active");
    for (const layer of glow.children) layer.removeAttribute("style");
  }

  button.addEventListener("click", () => {
    if (audio.paused) {
      if (analyser) context.resume().catch(() => {});
      else connect();
    }
  });
  audio.addEventListener("playing", start);
  for (const event of ["pause", "ended", "waiting", "error"]) audio.addEventListener(event, stop);
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
  reduced.addEventListener("change", () => reduced.matches ? stop() : start());
}
