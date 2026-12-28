export function computePhysicalSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
): readonly [number, number] {
  if (
    !Number.isFinite(cssWidth) ||
    !Number.isFinite(cssHeight) ||
    !Number.isFinite(devicePixelRatio) ||
    cssWidth <= 0 ||
    cssHeight <= 0 ||
    devicePixelRatio <= 0
  ) {
    return [0, 0];
  }

  const width = Math.round(cssWidth * devicePixelRatio);
  const height = Math.round(cssHeight * devicePixelRatio);
  if (width <= 0 || height <= 0) {
    return [0, 0];
  }
  return [width, height];
}
