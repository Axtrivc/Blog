// 六枚栏目插图。主图与镜内使用同一份矢量路径，缩放时不需要额外的位图或绘制循环。
function shape(parent, name, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

const white = 'var(--glint)', ivory = 'var(--sun)', gold = 'var(--glass-fire)';
const rose = 'var(--art-rose)', ink = 'var(--night)', blue = 'var(--art-blue)';
const ice = 'var(--glass-ice)', jade = 'var(--art-jade)', indigo = 'var(--art-indigo)';
const group = (parent, transform, attrs) => shape(parent, 'g', { transform, ...attrs });
const fill = (parent, d, color, opacity = 1) => shape(parent, 'path', { d, fill: color, opacity });
const line = (parent, d, stroke, width = 1, opacity = 1) =>
  shape(parent, 'path', { d, stroke, 'stroke-width': width, opacity });
const disc = (parent, cx, cy, r, color, attrs) => shape(parent, 'circle', { cx, cy, r, fill: color, ...attrs });

function palette(svg, id) {
  const defs = shape(svg, 'defs', {});
  let index = 0;
  return (colors, radial = false) => {
    const ref = id + '-' + index++;
    const gradient = radial
      ? shape(defs, 'radialGradient', { id: ref, cx: '.33', cy: '.24', r: '.8' })
      : shape(defs, 'linearGradient', { id: ref, x1: '0', y1: '0', x2: '.8', y2: '1' });
    colors.forEach((color, i) => shape(gradient, 'stop', {
      offset: i / (colors.length - 1), 'stop-color': color
    }));
    return 'url(#' + ref + ')';
  };
}

function star(parent, x, y, size, color) {
  const mark = group(parent, 'translate(' + x + ' ' + y + ') scale(' + size / 12 + ')');
  fill(mark, 'M0-12C1-3 3-1 12 0 3 1 1 3 0 12-1 3-3 1-12 0-3-1-1-3 0-12', color);
}

// 小幅的河谷暮色，同时出现在唱片封套和关于页。
function valley(parent, paint) {
  fill(parent, 'M0 0H100V100H0Z', paint([indigo, blue, rose, gold, ivory]));
  disc(parent, 61, 44, 13, ivory);
  fill(parent, 'M0 49 15 42 30 55 42 49 50 56 62 53 69 48 88 52 100 42V100H0Z', indigo, .63);
  fill(parent, 'M0 36Q34 48 49 69L60 62 73 57 100 32V100H0Z', paint([blue, indigo, ink]));
  fill(parent, 'M0 100V49L32 67 49 75H62L100 52V100Z', ink);
  fill(parent, 'M52 75H62Q79 78 65 82T70 89L99 100H18Q23 94 50 90T57 83Q71 78 52 75', paint([gold, rose, indigo]));
  line(parent, 'M57 77h7m-8 3h6m-9 6h12m-16 6h8', ivory, 1, .8);
  star(parent, 22, 21, 6, ivory);
  disc(parent, 33, 15, 1.5, white);
}

const scenes = {
  espanol(svg, paint) {
    // 西班牙折扇。十八道褶共用一根转轴，扇面有独立的明暗面和镂空扇骨。
    const silk = paint([rose, 'var(--horizon)', gold]);
    const trim = paint([indigo, 'var(--art-wine)']);
    const fan = group(svg, 'translate(145 122) rotate(-7)');
    for (let j = 0; j < 18; j++) {
      const rib = group(fan, 'rotate(' + (j * 8 - 68) + ')');
      fill(rib, 'M-1 0-2-54H2L1 0Z', trim);
      fill(rib, 'M-3.5-47-7.6-106Q0-110 7.6-106L3.5-47Z', silk);
      fill(rib, 'M0-108 7.6-106 3.5-47 0-47Z', 'var(--art-wine)', .32);
      fill(rib, 'M-7.6-106Q0-113 7.6-106L6.7-96Q0-93-6.7-96Z', trim);
      line(rib, 'M-6.4-90H6.4M-3.9-55H3.9M0-92V-48', ivory, 1.1, .72);
      disc(rib, 0, -102, 2, gold);
      fill(rib, 'M0-77Q-8-71 0-66 8-71 0-77', ivory, .7);
    }
    for (const edge of [-72, 72]) line(group(fan, 'rotate(' + edge + ')'), 'M0 2V-108', indigo, 5);
    disc(fan, 0, 0, 7, trim);
    disc(fan, 0, 0, 3.7, gold);
    star(svg, 51, 35, 9, rose);
    star(svg, 230, 18, 5, 'var(--horizon)');
  },
  football(svg, paint) {
    // 五个相邻的六边形从正面的五边形向球缘收拢，缝线随球面弯曲。
    const trail = paint([jade, ice, blue]);
    fill(svg, 'M15 99Q84 56 160 52L159 76Q95 60 15 99', trail, .9);
    fill(svg, 'M44 126Q85 85 159 78L158 97Q94 85 44 126', trail, .57);
    line(svg, 'M44 63Q94 38 168 40M83 117Q118 103 153 103', 'var(--activity-high)', 1.6, .85);
    const ball = group(svg, 'translate(169 67) rotate(12)');
    const leather = paint([white, 'var(--art-pearl)', ice, blue], true);
    const panel = paint([indigo, ink]);
    disc(ball, 0, 0, 59, leather, { stroke: blue, 'stroke-width': .8 });
    const seams = group(ball, 'translate(0 0)', { class: 'art-spin' });
    for (let j = 0; j < 5; j++) {
      const face = group(seams, 'rotate(' + 72 * j + ')');
      line(face, 'M0-19Q-1-35 0-43M-15-52Q-25-52-34-46M15-52Q25-52 34-46', blue, 1.6);
      fill(face, 'M0-41Q-8-44-18-52L-13-57Q0-60 13-57L18-52Q8-44 0-41Z', panel);
      fill(face, 'M31-49 34-46 37-45Q34-48 31-49', indigo);
    }
    fill(seams, 'M0-21Q12-15 20-6L12 17Q0 20-12 17L-20-6Q-12-15 0-21Z', panel);
    line(ball, 'M-52-16Q-44-43-19-51', white, 3.5, .7);
    star(svg, 83, 37, 8, jade);
    star(svg, 235, 91, 10, 'var(--horizon)');
  },
  tools(svg, paint) {
    const layers = [paint([indigo, blue, ink]), paint([ice, jade, blue]), paint([ice, blue, indigo])];
    const outline = 'M-79-5-12-33Q0-38 12-33L79-5Q90 0 79 5L12 33Q0 38-12 33L-79 5Q-90 0-79-5Z';
    layers.forEach((color, i) => {
      const holder = group(svg, 'translate(140 ' + (94 - i * 25) + ')');
      const layer = group(holder, 'translate(0 0)', { class: 'art-layer-' + i });
      fill(layer, 'M-84 0V7Q-84 10-79 12L-12 40Q0 45 12 40L79 12Q84 10 84 7V0Z', color, .94);
      fill(layer, outline, color, i === 2 ? .92 : .79);
      line(layer, outline, white, 1.2, .76);
      line(layer, 'M-44 27-12 40Q0 45 12 40L43 27', ice, 1.4);
      if (i === 2) {
        line(layer, 'M-23-8-40 0-23 8M23-8 40 0 23 8M9-13-9 13', white, 4.5);
        fill(layer, 'M-79-5-12-33Q0-38 12-33L34-24-46 19-79 5Q-90 0-79-5', white, .1);
      }
    });
    line(svg, 'M46 46V105M234 40V95', blue, 1.8).setAttribute('stroke-dasharray', '1 6');
    star(svg, 211, 21, 10, jade);
    star(svg, 69, 109, 7, blue);
  },
  music(svg, paint) {
    const discHolder = group(svg, 'translate(178 67)');
    const lp = group(discHolder, 'rotate(0)', { class: 'art-spin' });
    disc(lp, 0, 0, 55, paint([ink, indigo, ink, indigo]));
    for (let r = 21; r < 55; r += 3) disc(lp, 0, 0, r, 'none', {
      stroke: ice, 'stroke-width': .85, opacity: r % 4 ? .23 : .55
    });
    for (const angle of [35, 215]) {
      const glint = group(lp, 'rotate(' + angle + ')');
      fill(glint, 'M0 0-14-52Q0-56 14-52Z', ice, .21);
      fill(glint, 'M0 0 18-51 21-50Z', ice, .37);
    }
    disc(lp, 0, 0, 18, paint([ivory, rose]));
    disc(lp, 0, 0, 4, ink);
    const cover = group(svg, 'translate(52 27) rotate(-8)');
    fill(cover, 'M-2-2H104V103H-2Z', indigo);
    valley(cover, paint);
    line(cover, 'M2 0V100', ivory, 1, .7);
    star(svg, 238, 35, 7, rose);
    star(svg, 42, 85, 6, 'var(--horizon)');
  },
  articles(svg, paint) {
    for (const side of [1, -1]) {
      const book = group(svg, 'translate(140 0) scale(' + side + ' 1)');
      fill(book, 'M-2 103Q46 87 105 94L115 119Q52 110 0 130Z', paint([indigo, blue, ink]));
      const paper = paint([ivory, 'var(--art-pearl)', 'var(--sky-tint)']);
      for (let i = 0; i < 7; i++) {
        const end = 106 - i * 7;
        const page = 'M0 118Q38 ' + (88 - i * 11) + ' ' + end + ' ' + (84 - i * 12)
          + 'l6 27Q54 ' + (96 - i * 6) + ' 0 124Z';
        fill(book, page, paper);
        line(book, page, blue, 1, .72);
      }
      if (side === 1) fill(book, 'M33 83 50 80 57 135 47 127 39 135Z', paint([gold, rose]));
    }
    star(svg, 135, 44, 13, rose);
    star(svg, 160, 23, 6, 'var(--horizon)');
  },
  about(svg, paint) {
    const sky = group(svg, 'translate(140 70) rotate(-18)');
    shape(sky, 'ellipse', { rx: 111, ry: 27, stroke: blue, opacity: .7 });
    disc(svg, 140, 70, 62, paint([ice, blue, indigo]));
    const globe = group(svg, 'translate(82 12) scale(1.16)');
    globe.style.clipPath = 'circle(50px at 50px 50px)';
    valley(globe, paint);
    const orbit = group(svg, 'translate(140 70) rotate(-18)');
    line(orbit, 'M-111 0 A111 27 0 0 0 111 0', 'var(--horizon)', 2);
    disc(orbit, 84, 18, 6, rose);
    star(svg, 65, 58, 9, rose);
    star(svg, 223, 76, 6, blue);
  }
};

export function illustrate(hosts, prepare) {
  let index = 0;
  for (const host of hosts) {
    const name = host.dataset.sectionArt;
    if (!Object.hasOwn(scenes, name)) continue;
    const plate = document.createElement('span');
    plate.className = 'ds-etching';
    plate.setAttribute('aria-hidden', 'true');
    const attrs = { viewBox: '0 0 280 140', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    const svg = shape(plate, 'svg', attrs);
    const id = 'art-' + name + '-' + index++;
    const paint = palette(svg, id);
    const scene = shape(svg, 'g', { id });
    scenes[name](scene, paint);

    const lens = document.createElement('span');
    lens.className = 'ds-lens';
    shape(shape(lens, 'svg', attrs), 'use', { href: '#' + id });
    plate.append(lens);
    host.append(plate);
    prepare(plate);
  }
}
