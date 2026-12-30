export interface RandomSource {
  /** Uniform float in [0, 1). */
  nextFloat(): number;
  /** Uniform integer in [min, max] inclusive. */
  nextInt(min: number, max: number): number;
}

export function createDefaultRandomSource(): RandomSource {
  return {
    nextFloat: () => Math.random(),
    nextInt: (min, max) => {
      if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
        throw new RangeError(`Invalid integer range: [${min}, ${max}]`);
      }
      return min + Math.floor(Math.random() * (max - min + 1));
    },
  };
}

export function randomRange(rng: RandomSource, min: number, max: number): number {
  return min + rng.nextFloat() * (max - min);
}
