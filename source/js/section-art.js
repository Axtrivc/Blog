// 栏目的线刻图。轮廓均使用主题色，玻璃只折射图形，不覆盖标题和正文。
function shape(parent, name, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

const etchings = {
  articles(svg) {
    // 一本展开的书，两摞纸张沿书脊相接。
    for (const side of [1, -1]) {
      const pages = shape(svg, 'g', { transform: 'translate(140 0) scale(' + side + ' 1)' });
      for (let i = 0; i < 15; i++) {
        const end = 72 + i * 3;
        shape(pages, 'path', {
          d: 'M0 115 Q' + (32 + i) + ' ' + (39 + 3.4 * i) + ' ' + end + ' ' + (12 + 5.5 * i)
            + ' L' + (end + 6) + ' ' + (23 + 5.5 * i) + ' Q70 110 0 122',
          opacity: .3 + .04 * i
        });
      }
    }
    shape(svg, 'path', { d: 'M32 125H248', 'stroke-dasharray': '1 4' });
  },
  espanol(svg) {
    // ñ 的波浪号。
    for (let i = 0; i < 22; i++) {
      const a = i / 21;
      shape(svg, 'path', {
        d: 'M14 ' + (70 + 34 * a) + ' C104 ' + (-68 + 160 * a)
          + ' 170 ' + (222 - 160 * a) + ' 266 ' + (36 + 34 * a),
        opacity: .36 + a * .55
      });
    }
  },
  football(svg) {
    // 经线和纬线绕球体旋转，虚线记录弧形球路。
    const ball = shape(svg, 'g', { transform: 'translate(163 69) rotate(28)' });
    shape(ball, 'circle', { r: 61 });
    for (let i = 1; i < 8; i++) {
      shape(ball, 'ellipse', { rx: 61 * Math.sin(i * Math.PI / 16), ry: 61, opacity: .66 });
    }
    for (let i = -6; i <= 6; i++) {
      const y = i * 9;
      const x = Math.sqrt(61 ** 2 - y ** 2);
      shape(ball, 'path', { d: 'M' + -x + ' ' + y + 'q' + x + ' ' + x / 2.5 + ' ' + 2 * x + ' 0', opacity: .58 });
    }
    shape(svg, 'path', { d: 'M14 110Q98 105 267 19', 'stroke-dasharray': '2 5', 'stroke-width': 1.6 });
  },
  tools(svg) {
    for (let i = 0; i < 27; i++) {
      shape(svg, 'ellipse', {
        rx: 50, ry: 24, opacity: .65,
        transform: 'translate(' + (63 + i * 6) + ' ' + (88 - i * 1.4) + ') rotate(' + (i * 6 - 90) + ')'
      });
    }
  },
  music(svg) {
    // 唱片的同心刻纹和中心标签。
    const disc = shape(svg, 'g', { transform: 'translate(138 70) rotate(-18) scale(1 .55)' });
    for (let r = 26; r < 104; r += 3) {
      shape(disc, 'circle', { r, opacity: r % 4 === 0 ? .88 : .45 });
    }
    shape(disc, 'circle', { r: 21, fill: 'currentColor', opacity: .36 });
    shape(disc, 'circle', { r: 5 });
    shape(svg, 'path', { d: 'M16 112 264 28', 'stroke-dasharray': '1 5' });
  },
  about(svg) {
    const sky = shape(svg, 'g', { transform: 'translate(140 70) rotate(-21)' });
    for (let i = 0; i < 9; i++) {
      shape(sky, 'ellipse', { rx: 40 + i * 10, ry: 34 + i, opacity: .35 + .06 * i });
    }
    shape(sky, 'circle', { cx: -87, cy: -23, r: 7, fill: 'currentColor' });
    shape(sky, 'circle', { r: 45, 'stroke-dasharray': '1 4' });
  }
};

export function illustrate(hosts, prepare) {
  for (const host of hosts) {
    const name = host.dataset.sectionArt;
    if (!Object.hasOwn(etchings, name)) continue;
    const plate = document.createElement('span');
    plate.className = 'ds-etching';
    plate.setAttribute('aria-hidden', 'true');
    const svg = shape(plate, 'svg', {
      viewBox: '0 0 280 140', fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round'
    });
    etchings[name](svg);
    // 只复制本站绘制的线稿。裁出镜内区域后直接应用位移，让线条在各引擎都能折射。
    const lens = document.createElement('span');
    lens.className = 'ds-lens';
    lens.append(svg.cloneNode(true));
    plate.append(lens);
    host.append(plate);
    prepare(plate);
  }
}
