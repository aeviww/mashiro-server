const audio = document.getElementById("audio");
const playButton = document.getElementById("play");
const seek = document.getElementById("seek");
const fill = document.getElementById("fill");
const currentLabel = document.getElementById("current-time");
const totalLabel = document.getElementById("total-time");
const copyButton = document.getElementById("copy");
const copyLabel = document.getElementById("copy-label");
const playerStatus = document.getElementById("player-status");
const shareUrl = document.querySelector('meta[property="og:url"]').content;

let dragging = false;
let messageTimer;

function showMessage(message) {
  clearTimeout(messageTimer);
  copyLabel.textContent = message;
  messageTimer = setTimeout(() => { copyLabel.textContent = ""; }, 2200);
}

for (const button of document.querySelectorAll("[data-skip]")) {
  button.addEventListener("click", () => {
    audio.currentTime = Math.max(0, Math.min(totalSeconds(), audio.currentTime + Number(button.dataset.skip)));
    render();
  });
}

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const seconds = Math.floor(value);
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes + ":" + (rest < 10 ? "0" : "") + rest;
}

function totalSeconds() {
  return Number.isFinite(audio.duration) && audio.duration > 0
    ? audio.duration
    : Number(seek.dataset.duration) || 0;
}

function render() {
  const total = totalSeconds();
  const current = audio.currentTime || 0;
  const percent = total > 0 ? Math.min(100, (current / total) * 100) : 0;
  fill.style.width = percent + "%";
  currentLabel.textContent = formatTime(current);
  if (total > 0) totalLabel.textContent = formatTime(total);
  seek.setAttribute("aria-valuenow", String(Math.round(percent)));
}

function seekTo(clientX) {
  const rect = seek.getBoundingClientRect();
  const total = totalSeconds();
  if (!rect.width || !total) return;
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  audio.currentTime = ratio * total;
  render();
}

attachVisualizer(audio, playButton);

playButton.addEventListener("click", async function () {
  if (audio.paused) {
    playButton.disabled = true;
    playerStatus.textContent = "";
    try {
      await audio.play();
    } catch {
      playerStatus.textContent = "Не удалось воспроизвести трек. Попробуйте ещё раз или скачайте файл.";
    } finally {
      playButton.disabled = false;
    }
  } else {
    audio.pause();
  }
});

audio.addEventListener("play", function () {
  document.body.classList.add("playing");
  playButton.setAttribute("aria-label", "Пауза");
});
audio.addEventListener("pause", function () {
  document.body.classList.remove("playing");
  playButton.setAttribute("aria-label", "Слушать");
});
audio.addEventListener("ended", function () {
  document.body.classList.remove("playing");
  playButton.setAttribute("aria-label", "Слушать");
  render();
});
audio.addEventListener("timeupdate", render);
audio.addEventListener("loadedmetadata", render);
audio.addEventListener("durationchange", render);

seek.addEventListener("pointerdown", function (event) {
  dragging = true;
  seek.setPointerCapture(event.pointerId);
  seekTo(event.clientX);
});
seek.addEventListener("pointermove", function (event) {
  if (dragging) seekTo(event.clientX);
});
seek.addEventListener("pointerup", function (event) {
  dragging = false;
  if (seek.hasPointerCapture(event.pointerId)) {
    seek.releasePointerCapture(event.pointerId);
  }
});
seek.addEventListener("pointercancel", function () {
  dragging = false;
});
seek.addEventListener("keydown", function (event) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const total = totalSeconds();
  if (!total) return;
  const step = event.key === "ArrowRight" ? 5 : -5;
  audio.currentTime = Math.min(total, Math.max(0, audio.currentTime + step));
  render();
});

document.addEventListener("keydown", function (event) {
  if (event.code === "Space" && event.target === document.body) {
    event.preventDefault();
    playButton.click();
  }
});

copyButton.addEventListener("click", async function () {
  try {
    await navigator.clipboard.writeText(shareUrl);
  } catch {
    const field = document.createElement("textarea");
    field.value = shareUrl;
    document.body.appendChild(field);
    field.select();
    try {
      if (!document.execCommand("copy")) throw new Error();
    } catch {
      return showMessage("Не удалось скопировать ссылку");
    } finally {
      field.remove();
    }
  }
  showMessage("Ссылка скопирована");
});
