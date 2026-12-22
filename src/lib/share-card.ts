// Draws the current slide as a picture to share, the way Spotify Wrapped does: a 9:16
// story or a square post in the slide's color, with its headline, its top few items
// and a footer. It reads what the slide is showing, so every slide can be shared
// without each one knowing about it. Drawn on a canvas at a fixed size rather than
// screenshotted, so the layout never depends on the viewer's screen.

export type CardFormat = "story" | "square";

const SIZES: Record<CardFormat, { w: number; h: number; rows: number }> = {
  story: { w: 1080, h: 1920, rows: 5 },
  square: { w: 1080, h: 1080, rows: 3 },
};

const PAD = 84;
const RULE = 12;
const FONT = '"Archivo Variable", system-ui, sans-serif';

interface CardRow {
  n?: string;
  title: string;
  meta?: string;
  image?: string;
}

interface CardContent {
  title: string;
  sub?: string;
  stats: { value: string; label: string }[];
  rows: CardRow[];
}

const text = (el: Element | null | undefined): string =>
  (el?.textContent ?? "").replace(/\s+/g, " ").trim();

const imageOf = (el: Element): string | undefined =>
  el.querySelector<HTMLImageElement>(".wp-art img")?.src || undefined;

// What the slide shows: its headline, sub-line, big numbers and ranked rows (or, on a
// poster slide, its posters).
export const readSlide = (stage: HTMLElement): CardContent => {
  const rows: CardRow[] = Array.from(stage.querySelectorAll(".wp-row")).map(
    (row) => ({
      n: text(row.querySelector(".wp-row-n")) || undefined,
      title: text(row.querySelector(".wp-row-t")),
      meta: text(row.querySelector(".wp-row-m")) || undefined,
      image: imageOf(row),
    })
  );
  const posters: CardRow[] = Array.from(
    stage.querySelectorAll(".wp-poster")
  ).map((poster) => ({
    title: text(poster.querySelector(".wp-poster-title")),
    meta:
      Array.from(poster.querySelectorAll(".wp-poster-meta"))
        .map(text)
        .join(" · ") || undefined,
    image: imageOf(poster),
  }));
  return {
    title: text(stage.querySelector(".wp-title")),
    sub: text(stage.querySelector(".wp-sub")) || undefined,
    stats: Array.from(stage.querySelectorAll(".wp-stat"))
      .slice(0, 2)
      .map((stat) => ({
        value: text(stat.querySelector(".wp-stat-n")),
        label: text(stat.querySelector(".wp-stat-l")),
      })),
    rows: (rows.length ? rows : posters).filter((row) => row.title),
  };
};

type Ctx = CanvasRenderingContext2D & { fontStretch?: string };

const setFont = (ctx: Ctx, weight: number, px: number, condensed: boolean) => {
  ctx.font = `${weight} ${px}px ${FONT}`;
  // The slides use the font's narrow cut for headlines; older browsers just draw it wide.
  if ("fontStretch" in ctx)
    ctx.fontStretch = condensed ? "extra-condensed" : "normal";
};

// Splits text into lines no wider than maxWidth, breaking only between words. Returns
// null if a single word is wider than maxWidth (the caller shrinks the type instead).
const wrap = (ctx: Ctx, value: string, maxWidth: number): string[] | null => {
  const lines: string[] = [];
  let line = "";
  for (const word of value.split(" ")) {
    if (ctx.measureText(word).width > maxWidth) return null;
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
};

// Wraps to at most maxLines, ending the last line with an ellipsis if text is left over.
// A word too wide for a line is cut with an ellipsis rather than broken across lines.
const clampLines = (
  ctx: Ctx,
  value: string,
  maxWidth: number,
  maxLines: number
): string[] => {
  const fit = (s: string) => {
    if (ctx.measureText(s).width <= maxWidth) return s;
    let cut = s;
    while (cut && ctx.measureText(`${cut}…`).width > maxWidth)
      cut = cut.slice(0, -1);
    return `${cut.trimEnd()}…`;
  };
  const words = value.split(" ");
  const lines: string[] = [];
  let i = 0;
  while (i < words.length && lines.length < maxLines) {
    let line = words[i++];
    while (
      i < words.length &&
      ctx.measureText(`${line} ${words[i]}`).width <= maxWidth
    )
      line = `${line} ${words[i++]}`;
    lines.push(line);
  }
  // Text left over: run it onto the last line and let fit() cut it with an ellipsis.
  if (i < words.length && lines.length) {
    const last = lines.length - 1;
    lines[last] = `${lines[last]} ${words.slice(i).join(" ")}`;
  }
  return lines.map(fit);
};

const loadImage = async (src: string): Promise<ImageBitmap | null> => {
  try {
    const res = await fetch(src, { credentials: "same-origin" });
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob());
  } catch {
    return null;
  }
};

// Draws an image to fill the box, cropping the overflow (like object-fit: cover).
const drawCover = (
  ctx: Ctx,
  img: ImageBitmap,
  x: number,
  y: number,
  w: number,
  h: number
) => {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(
    img,
    (img.width - sw) / 2,
    (img.height - sh) / 2,
    sw,
    sh,
    x,
    y,
    w,
    h
  );
};

export interface CardTheme {
  bg: string;
  fg: string;
  accent: string;
}

export const themeOf = (page: HTMLElement): CardTheme => {
  const style = getComputedStyle(page);
  const read = (name: string, fallback: string) =>
    style.getPropertyValue(name).trim() || fallback;
  return {
    bg: read("--bg", "#101322"),
    fg: read("--fg", "#fcfbf7"),
    accent: read("--accent", "#f6b52b"),
  };
};

export const drawCard = async (
  content: CardContent,
  theme: CardTheme,
  format: CardFormat,
  footer: { label: string; period: string }
): Promise<Blob> => {
  const { w, h, rows: maxRows } = SIZES[format];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d") as Ctx | null;
  if (!ctx) throw new Error("This browser can't draw images.");

  await Promise.all([
    document.fonts.load(`900 100px ${FONT}`),
    document.fonts.load(`600 40px ${FONT}`),
  ]).catch(() => undefined);

  const rows = content.rows.slice(0, maxRows);
  const images = await Promise.all(
    rows.map((row) => (row.image ? loadImage(row.image) : null))
  );

  const inner = w - PAD * 2;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = theme.fg;
  ctx.textBaseline = "alphabetic";

  // Masthead.
  let y = PAD + 40;
  setFont(ctx, 900, 44, true);
  ctx.textAlign = "left";
  ctx.fillText("JELLYFIN WRAPPED", PAD, y);
  ctx.textAlign = "right";
  ctx.fillText(footer.period.toUpperCase(), w - PAD, y);
  ctx.textAlign = "left";
  y += 30;
  ctx.fillRect(PAD, y, inner, RULE);
  y += RULE + 40;

  // Footer first, so the content knows where it has to stop.
  const footerTop = h - PAD - 44 - RULE - 30;
  ctx.fillRect(PAD, footerTop, inner, RULE);
  setFont(ctx, 800, 40, false);
  ctx.fillText(clampLines(ctx, footer.label, inner, 1)[0] ?? "", PAD, h - PAD);

  // Headline: as big as fits in a few lines, never breaking a word.
  const headline = content.title.toUpperCase();
  const maxHeadLines = format === "story" ? 4 : 3;
  const maxHeadPx = format === "story" ? 210 : 150;
  let size = maxHeadPx;
  let lines: string[] | null = null;
  for (; size >= 48; size -= 6) {
    setFont(ctx, 900, size, true);
    lines = wrap(ctx, headline, inner);
    if (
      lines &&
      lines.length <= maxHeadLines &&
      lines.length * size * 0.9 <= h * 0.3
    )
      break;
  }
  setFont(ctx, 900, size, true);
  lines = lines ?? clampLines(ctx, headline, inner, maxHeadLines);
  const lead = size * 0.9;
  for (const line of lines) {
    y += lead;
    ctx.fillText(line, PAD, y);
  }
  y += 36;

  // The sub-line, unless it would leave too little room for the rows or numbers.
  if (content.sub) {
    setFont(ctx, 600, format === "story" ? 44 : 38, false);
    const subLines = clampLines(
      ctx,
      content.sub,
      inner,
      format === "story" ? 3 : 2
    );
    const needed = rows.length
      ? (format === "story" ? 150 : 130) * Math.min(rows.length, 2)
      : content.stats.length
        ? 280
        : 0;
    if (y + subLines.length * 54 + 30 + needed <= footerTop - 30) {
      for (const line of subLines) {
        y += 54;
        ctx.fillText(line, PAD, y);
      }
      y += 30;
    }
  }

  // Big numbers, side by side, as large as fits above the footer.
  if (content.stats.length && !rows.length) {
    const colW = inner / content.stats.length;
    const room = footerTop - 30 - y;
    setFont(ctx, 700, 40, false);
    const labels = content.stats.map((stat) =>
      clampLines(ctx, stat.label, colW - 30, 2)
    );
    const labelH = Math.max(...labels.map((l) => l.length)) * 48;
    let px = format === "story" ? 220 : 160;
    const fits = () => {
      setFont(ctx, 900, px, true);
      return (
        px * 0.85 + 76 + labelH <= room &&
        content.stats.every(
          (stat) => ctx.measureText(stat.value).width <= colW - 30
        )
      );
    };
    while (px > 60 && !fits()) px -= 8;
    content.stats.forEach((stat, i) => {
      const x = PAD + colW * i;
      setFont(ctx, 900, px, true);
      ctx.fillText(stat.value, x, y + px * 0.85);
      setFont(ctx, 700, 40, false);
      labels[i].forEach((line, j) => {
        ctx.fillText(line, x, y + px * 0.85 + 76 + j * 48);
      });
    });
    y += px * 0.85 + 76 + labelH;
  }

  // Ranked rows, each a rule, a rank, a poster and a title. When a long headline leaves
  // little room, fewer rows are shown rather than shrinking them past reading size.
  const available = footerTop - 30 - y;
  const minRowH = format === "story" ? 150 : 115;
  const shown = rows.slice(0, Math.max(0, Math.floor(available / minRowH)));
  if (shown.length) {
    const rowH = Math.min(
      format === "story" ? 230 : 190,
      available / shown.length
    );
    const artH = rowH - 34;
    const artW = Math.round(artH * (2 / 3));
    const hasRank = shown.some((row) => row.n);
    const rankW = hasRank ? Math.round(rowH * 0.5) : 0;
    shown.forEach((row, i) => {
      const top = y + i * rowH;
      ctx.fillRect(PAD, top, inner, 6);
      const mid = top + 6 + (rowH - 6) / 2;
      let x = PAD;
      if (hasRank) {
        setFont(ctx, 900, Math.round(rowH * 0.42), true);
        ctx.fillText(row.n ?? "", x, mid + rowH * 0.15);
        x += rankW;
      }
      const artTop = top + 6 + (rowH - 6 - artH) / 2;
      const img = images[i];
      if (img) drawCover(ctx, img, x, artTop, artW, artH);
      else {
        ctx.fillStyle = theme.fg;
        ctx.fillRect(x, artTop, artW, artH);
        ctx.fillStyle = theme.bg;
        setFont(ctx, 900, Math.round(artH * 0.5), true);
        ctx.textAlign = "center";
        ctx.fillText(
          (row.title[0] ?? "?").toUpperCase(),
          x + artW / 2,
          artTop + artH * 0.68
        );
        ctx.textAlign = "left";
        ctx.fillStyle = theme.fg;
      }
      x += artW + 30;
      const textW = PAD + inner - x;
      const titlePx = Math.round(Math.min(56, rowH * 0.25));
      setFont(ctx, 800, titlePx, false);
      const titleLines = clampLines(ctx, row.title, textW, row.meta ? 2 : 3);
      const metaPx = Math.round(titlePx * 0.72);
      const blockH =
        titleLines.length * titlePx * 1.12 + (row.meta ? metaPx * 1.4 : 0);
      let ty = mid - blockH / 2 + titlePx * 0.9;
      for (const line of titleLines) {
        ctx.fillText(line, x, ty);
        ty += titlePx * 1.12;
      }
      if (row.meta) {
        setFont(ctx, 600, metaPx, false);
        ctx.fillText(
          clampLines(ctx, row.meta, textW, 1)[0] ?? "",
          x,
          ty + metaPx * 0.3
        );
      }
    });
  }

  images.forEach((img) => img?.close());

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Couldn't make the image.")),
      "image/png"
    )
  );
};
