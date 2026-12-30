import { buildFrameDataUrl } from './frame-presets';
import {
  drawFrameLayer,
  drawOrnamentItem,
  drawRecessedSlotShadow,
  drawTextItem,
  prepareFrameSource,
} from './frame-render';
import { resolveOrnamentSrc } from './ornaments';
import { findFilter } from './print-options.mjs';
import { resolveLayout } from './templates';

export const MIRROR_STORAGE_KEY = 'photobooth.mirrorImage';

async function loadImage(source: string) {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
}

export async function composeLayout(
  layoutId: string,
  filterId: string,
  images: Uint8Array[],
  mirror = false,
): Promise<Uint8Array> {
  const layout = resolveLayout(layoutId);
  const filter = findFilter(filterId);
  if (!layout) throw new Error('The selected template no longer exists.');
  if (!filter) throw new Error('Unknown filter.');
  if (images.length !== layout.count)
    throw new Error(`Layout needs ${layout.count} photo(s).`);
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable.');

  const depth = layout.frameDepth ?? 'none';

  // 1. Base paper background behind photos
  context.fillStyle = layout.background ?? '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);

  // 2. Photos rendered BEHIND the frame so the frame overlaps them in 3D
  for (const [index, cell] of layout.cells.entries()) {
    const bitmap = await createImageBitmap(
      new Blob([images[index] as Uint8Array<ArrayBuffer>], {
        type: 'image/jpeg',
      }),
    );
    const scale = Math.max(cell.w / bitmap.width, cell.h / bitmap.height);
    const sw = cell.w / scale;
    const sh = cell.h / scale;
    context.filter = filter.css;
    context.save();
    if (mirror) {
      context.translate(cell.x * 2 + cell.w, 0);
      context.scale(-1, 1);
    }
    context.drawImage(
      bitmap,
      (bitmap.width - sw) / 2,
      (bitmap.height - sh) / 2,
      sw,
      sh,
      cell.x,
      cell.y,
      cell.w,
      cell.h,
    );
    context.restore();
    context.filter = 'none';
    bitmap.close();
  }

  // 3. Frame overlay rendered IN FRONT OF photos with 3D recessed shadow
  const rawFrameImage = layout.frameImage ?? layout.backgroundImage;
  let customTransparentOverlay = false;
  let preparedCustomFrame: HTMLImageElement | HTMLCanvasElement | undefined;
  if (rawFrameImage) {
    const loaded = await loadImage(rawFrameImage);
    const prepared = prepareFrameSource(
      loaded,
      canvas.width,
      canvas.height,
      layout.cells,
    );
    preparedCustomFrame = prepared.source;
    customTransparentOverlay = !prepared.opaqueCutout;
  }

  if (depth !== 'none' && !customTransparentOverlay) {
    for (const cell of layout.cells) {
      drawRecessedSlotShadow(context, cell, depth);
    }
  }

  if (layout.framePresetId && layout.framePresetId !== 'none') {
    const presetUrl = buildFrameDataUrl(
      layout.framePresetId,
      canvas.width,
      canvas.height,
      layout.cells,
      layout.background ?? '#ffffff',
      depth,
    );
    if (presetUrl) {
      const presetImg = await loadImage(presetUrl);
      drawFrameLayer(context, presetImg, canvas.width, canvas.height, depth);
    }
  }

  if (preparedCustomFrame) {
    drawFrameLayer(
      context,
      preparedCustomFrame,
      canvas.width,
      canvas.height,
      depth,
    );
  }

  // 4. Ornaments / stickers rendered on top of the frame
  if (layout.ornaments?.length) {
    for (const item of layout.ornaments) {
      const src = resolveOrnamentSrc(item);
      if (!src) continue;
      const ornamentImg = await loadImage(src);
      drawOrnamentItem(context, item, ornamentImg, depth);
    }
  }

  // 5. Text layers rendered on top after fonts finish loading
  if (layout.texts?.length) {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    for (const textItem of layout.texts) {
      drawTextItem(context, textItem);
    }
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.93),
  );
  if (!blob) throw new Error('Final image could not be created.');
  return new Uint8Array(await blob.arrayBuffer());
}
