/**
 * Chart export for a report page.
 *
 * The charts are drawn with CSS custom properties — `stroke="var(--moisture)"`
 * and so on. Those resolve against the document, so a naively serialised SVG
 * opens everywhere else as a set of black or invisible shapes. Every painted
 * property is therefore read back from `getComputedStyle` on the live element
 * and written onto the clone as a literal value.
 *
 * The exported figure carries no UI chrome: no buttons, no tooltip, no hover
 * state. It is the chart as it should appear in a document.
 */

/** Properties that must survive as literals, not as var() references. */
const PAINTED_PROPERTIES = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'text-anchor',
] as const;

function inlineComputedStyles(source: Element, clone: Element): void {
  const computed = window.getComputedStyle(source);

  for (const property of PAINTED_PROPERTIES) {
    const value = computed.getPropertyValue(property);
    if (value && value !== 'none' && value !== 'normal') {
      clone.setAttribute(property, value.trim());
    }
  }

  const sourceChildren = source.children;
  const cloneChildren = clone.children;
  for (let i = 0; i < sourceChildren.length; i += 1) {
    const s = sourceChildren[i];
    const c = cloneChildren[i];
    if (s && c) inlineComputedStyles(s, c);
  }
}

export type FigureOptions = {
  /** Background paint. Transparent charts print as nothing on white paper. */
  background?: string;
  /** Padding around the chart, in CSS pixels. */
  padding?: number;
};

/**
 * Serialise a chart's SVG with every colour resolved.
 *
 * Fonts are referenced by name rather than embedded, so an SVG opened on a
 * machine without Inter or JetBrains Mono falls back. The PNG path rasterises
 * in this browser and is unaffected.
 */
export function serialiseFigure(
  svg: SVGSVGElement,
  options: FigureOptions = {},
): string {
  const padding = options.padding ?? 12;
  const rect = svg.getBoundingClientRect();
  const width = Math.ceil(rect.width) + padding * 2;
  const height = Math.ceil(rect.height) + padding * 2;

  const clone = svg.cloneNode(true) as SVGSVGElement;
  inlineComputedStyles(svg, clone);

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('viewBox', `${-padding} ${-padding} ${width} ${height}`);

  const background = options.background;
  if (background) {
    const backdrop = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'rect',
    );
    backdrop.setAttribute('x', String(-padding));
    backdrop.setAttribute('y', String(-padding));
    backdrop.setAttribute('width', String(width));
    backdrop.setAttribute('height', String(height));
    backdrop.setAttribute('fill', background);
    clone.insertBefore(backdrop, clone.firstChild);
  }

  return new XMLSerializer().serializeToString(clone);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoked on the next tick so the click has taken effect.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadSvg(
  svg: SVGSVGElement,
  filename: string,
  options?: FigureOptions,
): void {
  const markup = serialiseFigure(svg, options);
  triggerDownload(
    new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }),
    `${filename}.svg`,
  );
}

/**
 * Rasterise to PNG.
 *
 * Defaults to 2× so the figure stays sharp when placed at half size in a
 * document, which is where these end up.
 */
export async function downloadPng(
  svg: SVGSVGElement,
  filename: string,
  scale = 2,
  options?: FigureOptions,
): Promise<void> {
  const markup = serialiseFigure(svg, options);
  const rect = svg.getBoundingClientRect();
  const padding = options?.padding ?? 12;
  const width = Math.ceil(rect.width) + padding * 2;
  const height = Math.ceil(rect.height) + padding * 2;

  const source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;

  const image = new Image();
  image.width = width;
  image.height = height;

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Could not rasterise the figure.'));
    image.src = source;
  });

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable.');

  context.scale(scale, scale);
  context.drawImage(image, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
  if (!blob) throw new Error('Could not encode the figure.');

  triggerDownload(blob, `${filename}@${scale}x.png`);
}

/** Filename-safe slug for a figure title. */
export function figureSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'figure'
  );
}
