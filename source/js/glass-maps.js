// 只计算玻璃的几何位移。页面的图像和文字不进入工作线程。

self.onmessage = async ({ data }) => {
  const { id, ticket, w, h, radius, rim, power, clear } = data;
  try {
    // 让整页弹窗的映射也保持轻量。用实测 CSS 像素标定 feImage，避免缩放时镜心偏移。
    const scale = Math.min(2, 384 / Math.sqrt(w * h));
    const cw = Math.ceil(w * scale), ch = Math.ceil(h * scale);
    const rgba = new Uint8ClampedArray(cw * ch * 4);
    const halfX = w / 2 - radius, halfY = h / 2 - radius;
    for (let y = 0; y < ch; y++) {
      const py = (y + .5) * h / ch - h / 2;
      const dy = Math.max(0, Math.abs(py) - halfY);
      for (let x = 0; x < cw; x++) {
        const px = (x + .5) * w / cw - w / 2;
        const dx = Math.max(0, Math.abs(px) - halfX);
        const i = (y * cw + x) * 4;
        rgba[i] = rgba[i + 1] = 128;
        rgba[i + 3] = 255;
        if (!rim) {
          // 球面透镜：中心放大，外圈压缩。
          const r = Math.min(1, (px * px + py * py) / (radius * radius));
          const bend = 255 * (-.38 + .58 * r * r * r) / radius;
          rgba[i] += px * bend;
          rgba[i + 1] += py * bend;
        } else if (clear) {
          // 浅凸镜面。中心低倍率，外沿将相邻景物压缩后折回，保留清晰的底图。
          const len = Math.sqrt(dx * dx + dy * dy);
          const t = Math.max(0, 1 - (radius - len) / rim);
          const bend = Math.sin(Math.min(t, 1) * 2.35) * t * 118 / (len || 1);
          const magnify = (1 - Math.min(1, t)) * 255 / power;
          rgba[i] -= Math.sign(px) * dx * bend + px * Math.min(.12, 8 / w) * magnify;
          rgba[i + 1] -= Math.sign(py) * dy * bend + py * .12 * magnify;
        } else if (dx + dy > radius - rim) {
          // 圆角矩形距外沿的距离。肩部将纹理向内卷起，再平滑返回平面。
          const len = Math.sqrt(dx * dx + dy * dy);
          const depth = (radius - len) / rim;
          if (depth >= 1 || !len) continue;
          const t = Math.max(0, depth);
          const bend = (1 - t) ** 2 * (74 + 110 * Math.sin(t * Math.PI)) / len;
          rgba[i] -= Math.sign(px) * dx * bend;
          rgba[i + 1] -= Math.sign(py) * dy * bend;
        }
      }
    }
    const pixels = { width: cw, height: ch, data: rgba };
    if (typeof OffscreenCanvas === 'function' && OffscreenCanvas.prototype.convertToBlob) {
      const map = new OffscreenCanvas(cw, ch);
      const ctx = map.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.putImageData(new ImageData(rgba, cw, ch), 0, 0);
        const image = await map.convertToBlob();
        self.postMessage({ id, ticket, image });
        return;
      }
    }
    // 没有离屏画布时转移缓冲区，仍由工作线程完成所有逐像素计算。
    self.postMessage({ id, ticket, image: pixels }, [rgba.buffer]);
  } catch {
    self.postMessage({ id, ticket, image: null });
  }
};
