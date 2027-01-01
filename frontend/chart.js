const colors = { grid: "#253347", text: "#9eacc0", up: "#31d9a0", down: "#f37280" };
const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function makeChart(canvas, ohlc, live) {
  const ctx = canvas.getContext("2d");
  let candles = [];
  let width = 0;
  let height = 0;
  let count = 72;
  let offset = 0;
  let hover = null;
  let drag = null;

  function draw() {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const end = Math.max(0, candles.length - offset);
    const visible = candles.slice(Math.max(0, end - count), end);
    live.hidden = offset === 0;
    if (!visible.length) {
      ohlc.textContent = "";
      ctx.fillStyle = colors.text;
      ctx.font = "13px Segoe UI";
      ctx.fillText("캔들을 불러오는 중입니다", 16, 32);
      return;
    }
    const left = 12;
    const right = width - 78;
    const top = 15;
    const bottom = height - 108;
    const volBottom = height - 32;
    const gap = (right - left) / visible.length;
    const min = Math.min(...visible.map(c => Number(c.low)));
    const max = Math.max(...visible.map(c => Number(c.high)));
    const padding = Math.max((max - min) * 0.085, 0.1);
    const floor = min - padding;
    const ceiling = max + padding;
    const maxVolume = Math.max(...visible.map(c => Number(c.volume)), 1);
    const y = value => top + (ceiling - Number(value)) / (ceiling - floor) * (bottom - top);
    const x = index => left + (index + 0.5) * gap;
    const text = (label, px, py, color = colors.text) => {
      ctx.fillStyle = color;
      ctx.fillText(label, px, py);
    };
    const line = (x1, y1, x2, y2, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    ctx.font = "11px Consolas, monospace";
    for (let i = 0; i <= 5; i++) {
      const level = ceiling - (ceiling - floor) * i / 5;
      line(left, y(level), right, y(level), colors.grid);
      text(fmt.format(level), right + 8, y(level) + 4);
    }
    const tickInterval = Math.max(1, Math.ceil(visible.length / 7));
    for (let i = 0; i < visible.length; i += tickInterval) {
      line(x(i), top, x(i), volBottom, colors.grid);
      text(timeFmt.format(new Date(visible[i].openTime)), Math.max(5, x(i) - 16), height - 13);
    }

    line(left, volBottom, right, volBottom, colors.grid);
    line(left, bottom + 9, right, bottom + 9, colors.grid);
    text("Vol", left, bottom + 23);
    const bar = Math.max(1, Math.min(14, gap * 0.68));
    visible.forEach((c, index) => {
      const color = Number(c.close) >= Number(c.open) ? colors.up : colors.down;
      line(x(index), y(c.high), x(index), y(c.low), color);
      ctx.fillStyle = color;
      ctx.fillRect(x(index) - bar / 2, Math.min(y(c.open), y(c.close)), bar, Math.max(1, Math.abs(y(c.open) - y(c.close))));
      const volumeHeight = Number(c.volume) / maxVolume * (volBottom - bottom - 28);
      ctx.globalAlpha = 0.43;
      ctx.fillRect(x(index) - bar / 2, volBottom - volumeHeight, bar, volumeHeight);
      ctx.globalAlpha = 1;
    });

    const last = candles.at(-1);
    if (offset === 0) {
      const priceY = y(last.close);
      ctx.setLineDash([3, 3]);
      line(left, priceY, right, priceY, "#3e987e");
      ctx.setLineDash([]);
      ctx.fillStyle = "#116755";
      ctx.fillRect(right + 3, priceY - 9, 72, 18);
      text(fmt.format(Number(last.close)), right + 7, priceY + 4, "#dbfff7");
    }
    let selected = visible.at(-1);
    if (hover !== null && hover >= left && hover <= right) {
      const index = Math.min(visible.length - 1, Math.floor((hover - left) / gap));
      selected = visible[index];
      ctx.setLineDash([4, 4]);
      line(x(index), top, x(index), volBottom, "#63778e");
      ctx.setLineDash([]);
    }
    ohlc.textContent = ["open", "high", "low", "close", "volume"].map((key, i) =>
      ["O", "H", "L", "C", "V"][i] + " " + fmt.format(Number(selected[key]))).join("   ·   ");
  }

  function refresh() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const ratio = devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  const clampOffset = value => Math.max(0, Math.min(Math.max(0, candles.length - count), value));
  new ResizeObserver(refresh).observe(canvas);
  canvas.addEventListener("pointerdown", event => {
    drag = { x: event.clientX, offset };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    hover = event.offsetX;
    if (drag) offset = clampOffset(drag.offset + Math.round((event.clientX - drag.x) * count / Math.max(width - 90, 1)));
    draw();
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });
  canvas.addEventListener("pointerleave", () => { hover = null; draw(); });
  canvas.addEventListener("wheel", event => {
    if (!candles.length || event.ctrlKey) return;
    event.preventDefault();
    count = Math.min(180, Math.max(15, count + Math.sign(event.deltaY) * 8));
    offset = clampOffset(offset);
    draw();
  }, { passive: false });
  live.addEventListener("click", () => { offset = 0; draw(); });

  return {
    update(data) {
      if (offset && candles.length) {
        const anchor = candles[candles.length - offset - 1]?.openTime;
        const index = data.findIndex(candle => candle.openTime === anchor);
        if (index >= 0) offset = data.length - index - 1;
      }
      candles = data;
      offset = clampOffset(offset);
      draw();
    },
    reset() { offset = 0; hover = null; candles = []; draw(); },
  };
}
