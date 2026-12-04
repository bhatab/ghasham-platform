export type WeightedRuleWeights = { highSchool: number; qudurat: number; tahsili: number; step: number };

export function parseWeightedRuleWeights(values: Record<keyof WeightedRuleWeights, string>): WeightedRuleWeights | null {
  const result = {
    highSchool: Number(values.highSchool),
    qudurat: Number(values.qudurat),
    tahsili: Number(values.tahsili),
    step: Number(values.step),
  };
  if (Object.values(values).some((value) => !value.trim())) return null;
  const weights = Object.values(result);
  if (weights.some((value) => !Number.isFinite(value) || value < 0 || value > 100)) return null;
  if (Math.abs(weights.reduce((sum, value) => sum + value, 0) - 100) > 1e-9) return null;
  return result;
}
