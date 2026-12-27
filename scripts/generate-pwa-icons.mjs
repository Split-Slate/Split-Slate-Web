import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

// Every brand image derives from the supplied logo: replace that file, then rerun this script.
const source = "src/assets/images/app-logo.png";
// The mark sits above this row in the logo; the wordmark sits below it.
const MARK_BOTTOM = 785;
// `inset` is the padding on each side. Maskable icons keep the mark inside the 80% safe circle.
const outputs = [
  { path: "src/assets/images/app-mark.png", size: 192, inset: 0 },
  { path: "src/assets/favicon.png", size: 96, inset: 0 },
  { path: "landing/app-mark.png", size: 192, inset: 0 },
  { path: "public/app-icon-192.png", size: 192, inset: 8 },
  { path: "public/app-icon-512.png", size: 512, inset: 20 },
  { path: "public/app-icon-maskable-512.png", size: 512, inset: 112, background: "#fbf8fe" },
];

const image = `data:image/png;base64,${(await readFile(source)).toString("base64")}`;
const browser = await chromium.launch();

try {
  const page = await browser.newPage();
  const files = await page.evaluate(
    async ({ src, markBottom, outputs }) => {
      const logo = new Image();
      logo.src = src;
      await logo.decode();
      const width = logo.width;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = markBottom;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable");
      context.drawImage(logo, 0, 0);
      const pixels = context.getImageData(0, 0, width, markBottom);
      const { data } = pixels;

      // The top strip is plain background. Its average colour and grain set the cut-out threshold.
      const strip = width * 150 * 4;
      const background = [0, 0, 0];
      for (let i = 0; i < strip; i += 4) {
        for (let channel = 0; channel < 3; channel++) background[channel] += data[i + channel];
      }
      for (let channel = 0; channel < 3; channel++) background[channel] /= strip / 4;
      let grain = 0;
      for (let i = 0; i < strip; i += 4) grain = Math.max(grain, background[1] - data[i + 1]);

      let left = width;
      let top = markBottom;
      let right = 0;
      let bottom = 0;
      for (let i = 0; i < data.length; i += 4) {
        const alpha = Math.min(1, Math.max(0, (background[1] - data[i + 1] - grain - 1) / 14));
        // Remove the background's share of edge pixels so no pale fringe shows on dark surfaces.
        if (alpha > 0 && alpha < 1) {
          for (let channel = 0; channel < 3; channel++) {
            data[i + channel] = (data[i + channel] - (1 - alpha) * background[channel]) / alpha;
          }
        }
        data[i + 3] = Math.round(alpha * 255);
        if (alpha > 0.5) {
          const x = (i / 4) % width;
          const y = Math.floor(i / 4 / width);
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
      context.putImageData(pixels, 0, 0);
      const markWidth = right - left + 1;
      const markHeight = bottom - top + 1;

      return outputs.map(({ path, size, inset, background: fill }) => {
        const output = document.createElement("canvas");
        output.width = size;
        output.height = size;
        const target = output.getContext("2d");
        if (!target) throw new Error("Canvas is unavailable");
        if (fill) {
          target.fillStyle = fill;
          target.fillRect(0, 0, size, size);
        }
        target.imageSmoothingQuality = "high";
        const scale = (size - inset * 2) / Math.max(markWidth, markHeight);
        const w = markWidth * scale;
        const h = markHeight * scale;
        target.drawImage(
          canvas,
          left,
          top,
          markWidth,
          markHeight,
          (size - w) / 2,
          (size - h) / 2,
          w,
          h,
        );
        return { path, base64: output.toDataURL("image/png").split(",")[1] };
      });
    },
    { src: image, markBottom: MARK_BOTTOM, outputs },
  );
  for (const { path, base64 } of files) await writeFile(path, Buffer.from(base64, "base64"));
} finally {
  await browser.close();
}
