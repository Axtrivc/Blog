// 只计算几何位移和简报纹理。页面的图像和文字不进入工作线程。
// 简报的两片纹理对角对称。直接在位移后的坐标上画等高线，得到可翻转复用的
// 透明蒙版。这样浏览器不必对包含多个 SVG 的图层分别做滤镜裁切。
function contourMask(image, w, h, power) {
  const { width, height, data } = image;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const u = (x + .5) / width + (data[i] - 128) * power / (255 * w);
      const v = (y + .5) / height + (data[i + 1] - 128) * power / (255 * h);
      const distance = ((u - .72) / .34) ** 2 + ((v - .22) / .46) ** 2;
      data[i + 3] = 0;
      if (distance >= 1) continue;
      const r = Math.sqrt(((u - .42) * w / 13) ** 2 + ((v - .68) * h / 10) ** 2);
      const line = Math.max(0, 1 - 6.5 * Math.abs(r - Math.round(r)));
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = 186 * line * Math.min(1, (1 - distance) * 1.5);
    }
  }
}

self.onmessage = async ({ data }) => {
  const { id, ticket, w, h, radius, rim, power, contours } = data;
  try {
    // 让整页弹窗的映射也保持轻量。用实测 CSS 像素标定 feImage，避免缩放时镜心偏移。
    const scale = Math.min(2, (contours ? 590 : 384) / Math.sqrt(w * h));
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
    if (contours) contourMask(pixels, w, h, power);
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
