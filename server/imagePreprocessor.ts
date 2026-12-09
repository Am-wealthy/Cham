import sharp from "sharp";

// Disable libvips native caching & limit concurrency to prevent container OOM on Render 512MB RAM
sharp.cache(false);
try {
  sharp.concurrency(1);
} catch {}

// Import OpenCV.js asynchronously
// @techstark/opencv-js exports a Promise that resolves to the initialized cv object
import cvPromise from "@techstark/opencv-js";

let cvInstance: any = null;

export async function getOpenCv(): Promise<any> {
  if (!cvInstance) {
    cvInstance = await cvPromise;
  }
  return cvInstance;
}

export interface PreprocessingResult {
  processedBase64: string;
  mimeType: string;
  deskewed: boolean;
  shadowsRemoved: boolean;
  contrastEnhanced: boolean;
  cornersFound: boolean;
  backgroundCropped: boolean;
  adaptiveThresholdApplied: boolean;
  originalDimensions?: { width: number; height: number };
  outputDimensions?: { width: number; height: number };
  processingTimeMs: number;
}

interface Point {
  x: number;
  y: number;
}

/**
 * Calculates Euclidean distance between two points
 */
function distance(p1: Point, p2: Point): number {
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

/**
 * Orders 4 corner points into [Top-Left, Top-Right, Bottom-Right, Bottom-Left]
 */
function orderCornerPoints(pts: Point[]): [Point, Point, Point, Point] {
  if (pts.length !== 4) {
    throw new Error("Exactly 4 points are required to order corners.");
  }

  // Sort by sum of (x + y):
  // Top-left will have the smallest sum
  // Bottom-right will have the largest sum
  const sumSorted = [...pts].sort((a, b) => a.x + a.y - (b.x + b.y));
  const tl = sumSorted[0];
  const br = sumSorted[3];

  // The remaining two are top-right and bottom-left
  // Difference (y - x):
  // Top-right has smallest diff (or largest x - y)
  // Bottom-left has largest diff (or smallest x - y)
  const remaining = [sumSorted[1], sumSorted[2]];
  remaining.sort((a, b) => a.y - a.x - (b.y - b.x));
  const tr = remaining[0];
  const bl = remaining[1];

  return [tl, tr, br, bl];
}

/**
 * Automatically pre-processes teacher score sheet photo:
 * 1. Auto-Crop Background Noise: Finds page borders and crops out fingers, tables, and objects outside the paper
 * 2. Deskew and Flatten: Digitally straightens bent grid lines using perspective transform
 * 3. Handle Faint Ink & Colors: Extracts ink channel across light blue ink, red ink, and pencil,
 *    applying an adaptive thresholding filter against pure white paper
 * 4. Remove Shadows: Cleans up dark shadows caused by folds and room lighting
 */
export async function preprocessScoreSheetImage(
  imageBase64: string,
  inputMime: string = "image/jpeg"
): Promise<PreprocessingResult> {
  const startTime = Date.now();
  const cv = await getOpenCv();

  // Strip data URL prefix if present
  let cleanBase64 = imageBase64;
  let resolvedMime = inputMime;
  const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    resolvedMime = match[1];
    cleanBase64 = match[2];
  }

  // If input is PDF or non-image, bypass image processing
  if (resolvedMime === "application/pdf") {
    return {
      processedBase64: cleanBase64,
      mimeType: resolvedMime,
      deskewed: false,
      shadowsRemoved: false,
      contrastEnhanced: false,
      cornersFound: false,
      backgroundCropped: false,
      adaptiveThresholdApplied: false,
      processingTimeMs: Date.now() - startTime,
    };
  }

  const inputBuffer = Buffer.from(cleanBase64, "base64");

  // Load and decode image using sharp
  const sharpMeta = await sharp(inputBuffer).metadata();
  const origWidth = sharpMeta.width || 800;
  const origHeight = sharpMeta.height || 600;

  // Crucial Memory Optimization for Render 512MB RAM:
  // Downscale giant camera photos (e.g. 4000x3000 = 48MB raw RGBA) to max 1600px before extracting raw buffer
  // This reduces raw buffer memory allocation by 80%+ while preserving 100% handwriting legibility for OpenCV
  const MAX_OPENCV_DIM = 1600;
  let pipeline = sharp(inputBuffer).rotate();
  if (origWidth > MAX_OPENCV_DIM || origHeight > MAX_OPENCV_DIM) {
    pipeline = pipeline.resize(MAX_OPENCV_DIM, MAX_OPENCV_DIM, { fit: "inside", withoutEnlargement: true });
  }

  // Extract raw RGBA buffer for OpenCV Mat
  const { data: rawRgba, info } = await pipeline
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const fullMat = new cv.Mat(info.height, info.width, cv.CV_8UC4);
  fullMat.data.set(new Uint8Array(rawRgba));

  let deskewed = false;
  let cornersFound = false;
  let backgroundCropped = false;
  let warpedMat: any = null;

  try {
    // -------------------------------------------------------------------------
    // STEP 1: Auto-Crop Background Noise & 4-Corner Border Detection
    // Detects grade sheet borders and crops out fingers, desks, and background objects
    // -------------------------------------------------------------------------
    const maxWorkDim = 1000;
    const scale = Math.min(1.0, maxWorkDim / Math.max(info.width, info.height));
    const workW = Math.round(info.width * scale);
    const workH = Math.round(info.height * scale);

    const smallMat = new cv.Mat();
    cv.resize(fullMat, smallMat, new cv.Size(workW, workH), 0, 0, cv.INTER_AREA);

    // Convert to grayscale for border contour detection
    const graySmall = new cv.Mat();
    cv.cvtColor(smallMat, graySmall, cv.COLOR_RGBA2GRAY);

    // Gaussian blur to eliminate high-frequency paper grain
    const blurred = new cv.Mat();
    cv.GaussianBlur(graySmall, blurred, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);

    // Canny edge detection
    const edges = new cv.Mat();
    cv.Canny(blurred, edges, 40, 140, 3, false);

    // Morphological close to connect document borders
    const closeKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(7, 7));
    const closedEdges = new cv.Mat();
    cv.morphologyEx(edges, closedEdges, cv.MORPH_CLOSE, closeKernel);

    // Find contours
    const contours = new cv.MatVector();
    const hierarchy = new cv.Mat();
    cv.findContours(closedEdges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    let bestContour: any = null;
    let maxArea = 0;
    const minAcceptableArea = (workW * workH) * 0.20; // At least 20% of image frame

    for (let i = 0; i < contours.size(); i++) {
      const cnt = contours.get(i);
      const area = cv.contourArea(cnt);
      if (area > maxArea) {
        maxArea = area;
        if (bestContour) bestContour.delete();
        bestContour = cnt.clone();
      }
      cnt.delete();
    }

    let fourCorners: Point[] | null = null;

    if (bestContour && maxArea >= minAcceptableArea) {
      const peri = cv.arcLength(bestContour, true);
      const approx = new cv.Mat();
      cv.approxPolyDP(bestContour, approx, 0.02 * peri, true);

      if (approx.rows === 4) {
        // Detected 4 corners of the grade sheet
        const pts: Point[] = [];
        for (let i = 0; i < 4; i++) {
          pts.push({
            x: approx.data32S[i * 2] / scale,
            y: approx.data32S[i * 2 + 1] / scale,
          });
        }
        fourCorners = pts;
        cornersFound = true;
      } else {
        // Fallback to minAreaRect for slight corner bends
        const rect = cv.minAreaRect(bestContour);
        const box = cv.RotatedRect.points(rect);
        const boxArea = rect.size.width * rect.size.height;
        if (boxArea >= minAcceptableArea) {
          const pts: Point[] = [];
          for (let i = 0; i < 4; i++) {
            pts.push({
              x: box[i].x / scale,
              y: box[i].y / scale,
            });
          }
          fourCorners = pts;
          cornersFound = true;
        }
      }
      approx.delete();
    }

    // Clean up contour Mats
    smallMat.delete();
    graySmall.delete();
    blurred.delete();
    edges.delete();
    closeKernel.delete();
    closedEdges.delete();
    contours.delete();
    hierarchy.delete();
    if (bestContour) bestContour.delete();

    // 1. Auto-Crop Background Noise & Perspective Deskew
    if (fourCorners && fourCorners.length === 4) {
      const [tl, tr, br, bl] = orderCornerPoints(fourCorners);

      // Rule 1: Auto-Crop Background Noise
      // Calculate centroid and pull points slightly inward (1.5% inset)
      // to strictly eliminate any fingers pinching page borders and table objects
      const cx = (tl.x + tr.x + br.x + bl.x) / 4;
      const cy = (tl.y + tr.y + br.y + bl.y) / 4;
      const inset = 0.015; // 1.5% inward margin
      const ctl = { x: tl.x + (cx - tl.x) * inset, y: tl.y + (cy - tl.y) * inset };
      const ctr = { x: tr.x + (cx - tr.x) * inset, y: tr.y + (cy - tr.y) * inset };
      const cbr = { x: br.x + (cx - br.x) * inset, y: br.y + (cy - br.y) * inset };
      const cbl = { x: bl.x + (cx - bl.x) * inset, y: bl.y + (cy - bl.y) * inset };

      // Compute flattened width and height
      const widthA = distance(cbr, cbl);
      const widthB = distance(ctr, ctl);
      const targetWidth = Math.max(100, Math.round(Math.max(widthA, widthB)));

      const heightA = distance(ctr, cbr);
      const heightB = distance(ctl, cbl);
      const targetHeight = Math.max(100, Math.round(Math.max(heightA, heightB)));

      const aspect = targetWidth / targetHeight;
      if (aspect >= 0.4 && aspect <= 2.5) {
        const srcPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
          ctl.x, ctl.y,
          ctr.x, ctr.y,
          cbr.x, cbr.y,
          cbl.x, cbl.y,
        ]);

        const dstPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
          0, 0,
          targetWidth - 1, 0,
          targetWidth - 1, targetHeight - 1,
          0, targetHeight - 1,
        ]);

        const M = cv.getPerspectiveTransform(srcPoints, dstPoints);
        warpedMat = new cv.Mat();
        cv.warpPerspective(
          fullMat,
          warpedMat,
          M,
          new cv.Size(targetWidth, targetHeight),
          cv.INTER_LINEAR,
          cv.BORDER_REPLICATE
        );

        srcPoints.delete();
        dstPoints.delete();
        M.delete();
        deskewed = true;
        backgroundCropped = true;
      }
    }

    // If 4 corners weren't detected (sheet tightly fills camera viewfinder),
    // crop 1.5% perimeter border to remove thumb/finger edges or desk edges
    let workMat: any;
    if (warpedMat) {
      workMat = warpedMat;
    } else {
      const marginX = Math.max(4, Math.round(fullMat.cols * 0.015));
      const marginY = Math.max(4, Math.round(fullMat.rows * 0.015));
      const cropW = fullMat.cols - 2 * marginX;
      const cropH = fullMat.rows - 2 * marginY;
      const rect = new cv.Rect(marginX, marginY, cropW, cropH);
      workMat = fullMat.roi(rect);
      backgroundCropped = true;
    }

    // -------------------------------------------------------------------------
    // STEP 2: Handle Faint Ink & Colors (Light blue ink, red ink, faint pencil)
    // -------------------------------------------------------------------------
    // Standard RGB to Grayscale causes light blue ink (high B/G) and red ink (high R)
    // to fade and look like light gray paper.
    // Instead, we compute ink intensity = min(R, min(G, B)):
    // - Light blue ink has low Red -> min(R,G,B) is dark!
    // - Red ink has low Green/Blue -> min(R,G,B) is dark!
    // - Faint pencil has balanced dark graphite -> min(R,G,B) is dark!
    // - White paper has high R, G, B -> min(R,G,B) is bright white (~255)!
    const channels = new cv.MatVector();
    cv.split(workMat, channels);
    const chR = channels.get(0);
    const chG = channels.get(1);
    const chB = channels.get(2);

    const minRG = new cv.Mat();
    cv.min(chR, chG, minRG);
    const inkMat = new cv.Mat();
    cv.min(minRG, chB, inkMat);

    chR.delete();
    chG.delete();
    chB.delete();
    channels.delete();
    minRG.delete();

    // -------------------------------------------------------------------------
    // STEP 3: Adaptive Thresholding Filter
    // Ensures light blue ink, red ink, and faint pencil marks are darkened
    // and clearly legible against pure white background
    // -------------------------------------------------------------------------
    const blockDim = Math.max(15, (Math.round(Math.min(inkMat.rows, inkMat.cols) * 0.02) | 1));
    const adaptiveThresh = new cv.Mat();
    cv.adaptiveThreshold(
      inkMat,
      adaptiveThresh,
      255,
      cv.ADAPTIVE_THRESH_GAUSSIAN_C,
      cv.THRESH_BINARY,
      blockDim,
      7 // Constant subtracted from weighted mean
    );

    // -------------------------------------------------------------------------
    // STEP 4: Remove Shadows (Folds, creases, uneven lighting)
    // -------------------------------------------------------------------------
    // Morphological dilation with adaptive kernel estimates illumination background
    const kSize = Math.max(19, Math.min(39, Math.round(Math.max(inkMat.rows, inkMat.cols) * 0.025) | 1));
    const shadowKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(kSize, kSize));
    const background = new cv.Mat();
    cv.morphologyEx(inkMat, background, cv.MORPH_DILATE, shadowKernel);

    const bgBlur = new cv.Mat();
    cv.medianBlur(background, bgBlur, kSize % 2 === 0 ? kSize + 1 : kSize);

    const diff = new cv.Mat();
    cv.absdiff(inkMat, bgBlur, diff);

    const ones = new cv.Mat(diff.rows, diff.cols, cv.CV_8UC1, new cv.Scalar(255));
    const shadowRemoved = new cv.Mat();
    cv.subtract(ones, diff, shadowRemoved);

    // Combine Adaptive Threshold with Shadow-Cleaned Gradient:
    // Guarantees pure white paper (255) and deeply darkened, sharp handwriting strokes
    const finalMat = new cv.Mat();
    cv.min(adaptiveThresh, shadowRemoved, finalMat);

    // Linear scaling: slightly expand white point to pure 255
    const normalizedMat = new cv.Mat();
    cv.convertScaleAbs(finalMat, normalizedMat, 1.15, -10);

    const outHeight = normalizedMat.rows;
    const outWidth = normalizedMat.cols;
    const rawOutBuffer = Buffer.from(normalizedMat.data);

    // Clean up Mats
    inkMat.delete();
    adaptiveThresh.delete();
    shadowKernel.delete();
    background.delete();
    bgBlur.delete();
    diff.delete();
    ones.delete();
    shadowRemoved.delete();
    finalMat.delete();
    normalizedMat.delete();
    if (workMat !== fullMat && workMat !== warpedMat) workMat.delete();
    if (warpedMat) warpedMat.delete();
    fullMat.delete();

    // High-resolution JPEG with mild sharpening for OCR digit clarity, bounded to 2048px max dimension
    let sharpPipeline = sharp(rawOutBuffer, {
      raw: {
        width: outWidth,
        height: outHeight,
        channels: 1,
      },
    });

    if (outWidth > 2048 || outHeight > 2048) {
      sharpPipeline = sharpPipeline.resize({
        width: outWidth >= outHeight ? 2048 : undefined,
        height: outHeight > outWidth ? 2048 : undefined,
        fit: "inside",
        withoutEnlargement: true,
      });
    }

    const outputBuffer = await sharpPipeline
      .sharpen({
        sigma: 1.0,
        m1: 1.2,
        m2: 0.5,
      })
      .jpeg({
        quality: 85,
        mozjpeg: true,
      })
      .toBuffer();

    return {
      processedBase64: outputBuffer.toString("base64"),
      mimeType: "image/jpeg",
      deskewed,
      shadowsRemoved: true,
      contrastEnhanced: true,
      cornersFound,
      backgroundCropped,
      adaptiveThresholdApplied: true,
      originalDimensions: { width: origWidth, height: origHeight },
      outputDimensions: { width: outWidth, height: outHeight },
      processingTimeMs: Date.now() - startTime,
    };
  } catch (err: any) {
    console.warn("[OpenCV Preprocessing Warning] Falling back gracefully:", err?.message || err);
    try {
      if (warpedMat) warpedMat.delete();
      fullMat.delete();
    } catch {
      // ignore
    }

    try {
      const fallbackBuf = await sharp(inputBuffer)
        .grayscale()
        .linear(1.35, -25)
        .sharpen()
        .jpeg({ quality: 92 })
        .toBuffer();

      return {
        processedBase64: fallbackBuf.toString("base64"),
        mimeType: "image/jpeg",
        deskewed: false,
        shadowsRemoved: false,
        contrastEnhanced: true,
        cornersFound: false,
        backgroundCropped: false,
        adaptiveThresholdApplied: false,
        originalDimensions: { width: origWidth, height: origHeight },
        processingTimeMs: Date.now() - startTime,
      };
    } catch {
      return {
        processedBase64: cleanBase64,
        mimeType: resolvedMime,
        deskewed: false,
        shadowsRemoved: false,
        contrastEnhanced: false,
        cornersFound: false,
        backgroundCropped: false,
        adaptiveThresholdApplied: false,
        processingTimeMs: Date.now() - startTime,
      };
    }
  }
}
