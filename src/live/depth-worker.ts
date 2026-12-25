/** Reads a small camera picture back as bytes, away from the thread that draws. */
import { DEPTH_SIZE } from './DepthProvider';

const context = new OffscreenCanvas(...DEPTH_SIZE).getContext('2d', { willReadFrequently: true })!;
self.onmessage = (event: MessageEvent<{ bitmap: ImageBitmap; id: number }>) => {
  const { bitmap, id } = event.data;
  context.drawImage(bitmap, 0, 0); bitmap.close();
  const rgba = new Uint8Array(context.getImageData(0, 0, ...DEPTH_SIZE).data.buffer);
  (self as unknown as Worker).postMessage({ rgba, id }, [rgba.buffer]);
};
