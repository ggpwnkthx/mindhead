import type { Screenshot } from "../../preview-bridge.ts";
import { exportSize, pngOf } from "./shot-export.ts";
import { bottom, right, type Box } from "./shot-model.ts";

type Region = { fromElement(el: Element): Promise<object> };
type TabTrack = MediaStreamTrack & { cropTo?(target: object): Promise<void> };
const region = () => (window as Window & { CropTarget?: Region }).CropTarget;
export const canCaptureScreen = () => !!navigator.mediaDevices?.getDisplayMedia && !!region();

function nextFrame(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    const id = video.requestVideoFrameCallback(() => { clearTimeout(timer); resolve(); });
    const timer = setTimeout(() => {
      video.cancelVideoFrameCallback(id);
      reject(new Error("The browser didn't share a picture. Try sharing this tab again."));
    }, 5000);
  });
}

/** A crop target belongs to this tab. A different tab, window or display can't
 * be cropped to it, so pixels from those sources never get into the tray. */
export async function captureScreen(frame: HTMLIFrameElement, box?: Box): Promise<Screenshot> {
  const { clientWidth: width, clientHeight: height } = frame;
  if (!width || !height || !frame.isConnected) throw new Error("Open the preview before sharing this tab.");
  const cropTarget = region();
  if (!cropTarget) throw new Error("This browser can't crop a shared tab to the preview.");
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: "browser" },
    audio: false,
    preferCurrentTab: true,
  } as DisplayMediaStreamOptions);
  const video = document.createElement("video");
  try {
    const track: TabTrack | undefined = stream.getVideoTracks()[0];
    if (!track?.cropTo || track.getSettings().displaySurface !== "browser") throw new Error("Share this Mindhead tab to capture the preview.");
    const target = await cropTarget.fromElement(frame);
    await track.cropTo(target).catch(() => { throw new Error("Share this Mindhead tab to capture the preview."); });
    video.muted = true;
    video.srcObject = stream;
    await Promise.all([video.play(), nextFrame(video)]);
    if (!frame.isConnected || frame.clientWidth !== width || frame.clientHeight !== height) throw new Error("The preview changed size. Capture it again.");
    const { videoWidth, videoHeight } = video;
    const rect = frame.getBoundingClientRect();
    if (!videoWidth || !videoHeight || !rect.width || !rect.height
      || rect.left < 0 || rect.top < 0 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1
      || Math.abs(videoWidth / videoHeight / (rect.width / rect.height) - 1) > .025) {
      throw new Error("The whole preview must be visible. Bring it into view and try again.");
    }
    const x = Math.max(0, box?.x ?? 0), y = Math.max(0, box?.y ?? 0);
    const area = { x, y, width: Math.min(width, box ? right(box) : width) - x, height: Math.min(height, box ? bottom(box) : height) - y };
    if (area.width <= 0 || area.height <= 0) throw new Error("The picked element is outside the preview. Bring it into view and try again.");
    const sx = videoWidth / width, sy = videoHeight / height;
    const size = exportSize(area.width * sx, area.height * sy);
    const canvas = Object.assign(document.createElement("canvas"), size);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("The browser couldn't draw the shared tab.");
    ctx.drawImage(video, x * sx, y * sy, area.width * sx, area.height * sy, 0, 0, size.width, size.height);
    return { ...size, png: await pngOf(canvas), viewport: { width, height }, box: area, ratio: size.width / area.width, missing: [] };
  } finally {
    video.srcObject = null;
    for (const track of stream.getTracks()) track.stop();
  }
}
