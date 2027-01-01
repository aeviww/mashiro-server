// Map neutral UI shades from the native OLED screenshots to the five client colors.
const screens = new Map();
function source(number) {
  if (!screens.has(number)) {
    const image = new Image();
    image.src = "/themes/" + number + ".webp";
    screens.set(number, image.decode().then(() => image));
  }
  return screens.get(number);
}

function lookup({ background, surface, raised, hover, text }) {
  const stops = [[0, background], [12, surface], [22, raised], [33, hover], [255, text]];
  return Array.from({length: 256}, (_, value) => {
    const i = Math.max(1, stops.findIndex(([level]) => level >= value));
    const [low, from] = stops[i - 1];
    const [high, to] = stops[i];
    return from.map((channel, n) => channel + (to[n] - channel) * (value - low) / (high - low));
  });
}

// The screenshots use a hot pink accent (hue about 334°). Covers rarely hit this narrow range.
function accented(r, g, b) {
  return r > 60 && r > b && b > g && r - g > r * 0.55 && Math.abs((b - g) / (r - g) - 0.43) < 0.14;
}

export async function draw(canvas, palette, screen = "wave", accent, size = 78) {
  screen = screen + "-" + size;
  const frame = canvas.parentElement;
  frame.style.background = "rgb(" + palette.hover + ")";
  canvas.dataset.screen = screen;
  const image = await source(screen);
  if (canvas.dataset.screen !== screen) return;
  // Recolouring costs time per pixel: never draw more of them than the screen can show.
  const wanted = canvas.clientWidth * Math.min(devicePixelRatio, 2);
  canvas.width = wanted < 400 ? 300 : Math.min(1440, Math.ceil(wanted / 60) * 60);
  canvas.height = canvas.width * 2 / 3;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = pixels.data;
  const lut = lookup(palette);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (accent && accented(r, g, b)) {
      for (let j = 0; j < 3; j++) data[i+j] = palette.background[j] + (accent[j] - palette.background[j]) * r / 255;
      continue;
    }
    const saturation = Math.max(r,g,b) - Math.min(r,g,b);
    const weight = Math.max(0, 1 - saturation / 42);
    const color = lut[g];
    for (let j = 0; j < 3; j++) data[i+j] += (color[j] - data[i+j]) * weight;
  }
  ctx.putImageData(pixels, 0, 0);
}
