export const AVATAAARS_PREFIX = "ava10:";

export const AVATAAARS_OPTIONS = {
  skin: ["ffdbb4", "edb98a", "f8d25c", "fd9841", "d08b5b", "ae5d29", "614335"],
  top: [
    // Keep existing options first so saved avatar indexes remain stable.
    "shortFlat",
    "shortRound",
    "shortWaved",
    "theCaesar",
    "theCaesarAndSidePart",
    "shavedSides",
    "curly",
    "longButNotTooLong",
    "straight01",
    "straight02",
    "straightAndStrand",
    "bob",
    "bun",
    "hijab",
    "turban",
    // Additional curated Avataaars options.
    "shortCurly",
    "sides",
    "dreads01",
    "dreads02",
    "frizzle",
    "fro",
    "froBand",
    "bigHair",
    "curvy",
    "shaggy",
    "hat",
    "winterHat1",
    "winterHat02",
    "winterHat03",
    "winterHat04",
  ],
  hairColor: ["090806", "2c1b18", "4a312c", "724133", "a55728", "b58143", "d6b370"],
  hatColor: ["1f2937", "334155", "475569", "7c3aed", "2563eb", "0f766e", "9f1239", "f8fafc"],
  eyes: [
    // Keep existing indexes stable.
    "default",
    "happy",
    "squint",
    "side",
    "wink",
    "surprised",
    // Additional suitable options.
    "closed",
    "eyeRoll",
    "hearts",
  ],
  eyebrows: [
    "defaultNatural",
    "default",
    "flatNatural",
    "raisedExcitedNatural",
    "upDownNatural",
    "frownNatural",
    "sadConcernedNatural",
    "raisedExcited",
    "upDown",
  ],
  mouth: [
    "smile",
    "default",
    "serious",
    "twinkle",
    "concerned",
    "disbelief",
    "sad",
  ],
  facialHair: ["none", "beardLight", "beardMedium", "beardMajestic", "moustacheFancy", "moustacheMagnum"],
  accessories: ["none", "prescription01", "prescription02", "round", "wayfarers", "sunglasses"],
  clothes: [
    // Keep existing indexes stable.
    "blazerAndShirt",
    "blazerAndSweater",
    "collarAndSweater",
    "hoodie",
    "shirtCrewNeck",
    "shirtVNeck",
    "overall",
    // Plain graphic-shirt silhouette; graphics stay disabled in render options.
    "graphicShirt",
  ],
  clothesColor: ["1e293b", "334155", "2563eb", "0f766e", "7c3aed", "9f1239", "b45309", "e5e7eb"],
  background: ["f1f5f9", "dbeafe", "e0f2fe", "dcfce7", "fef3c7", "fce7f3", "ede9fe", "fee2e2"],
} as const;

export const AVATAAARS_HEADWEAR = new Set<string>([
  "hat",
  "hijab",
  "turban",
  "winterHat1",
  "winterHat02",
  "winterHat03",
  "winterHat04",
]);

export type AvataaarsConfig = {
  skin: number;
  top: number;
  hairColor: number;
  hatColor: number;
  eyes: number;
  eyebrows: number;
  mouth: number;
  facialHair: number;
  accessories: number;
  clothes: number;
  clothesColor: number;
  background: number;
};

export const DEFAULT_AVATAAARS_CONFIG: AvataaarsConfig = {
  skin: 1,
  top: 2,
  hairColor: 1,
  hatColor: 0,
  eyes: 0,
  eyebrows: 0,
  mouth: 0,
  facialHair: 0,
  accessories: 0,
  clothes: 4,
  clothesColor: 2,
  background: 1,
};

const CONFIG_KEYS = [
  "skin",
  "top",
  "hairColor",
  "hatColor",
  "eyes",
  "eyebrows",
  "mouth",
  "facialHair",
  "accessories",
  "clothes",
  "clothesColor",
  "background",
] as const satisfies readonly (keyof AvataaarsConfig)[];

const OPTION_LENGTH: Record<keyof AvataaarsConfig, number> = {
  skin: AVATAAARS_OPTIONS.skin.length,
  top: AVATAAARS_OPTIONS.top.length,
  hairColor: AVATAAARS_OPTIONS.hairColor.length,
  hatColor: AVATAAARS_OPTIONS.hatColor.length,
  eyes: AVATAAARS_OPTIONS.eyes.length,
  eyebrows: AVATAAARS_OPTIONS.eyebrows.length,
  mouth: AVATAAARS_OPTIONS.mouth.length,
  facialHair: AVATAAARS_OPTIONS.facialHair.length,
  accessories: AVATAAARS_OPTIONS.accessories.length,
  clothes: AVATAAARS_OPTIONS.clothes.length,
  clothesColor: AVATAAARS_OPTIONS.clothesColor.length,
  background: AVATAAARS_OPTIONS.background.length,
};

export function serializeAvataaars(config: AvataaarsConfig) {
  return `${AVATAAARS_PREFIX}${CONFIG_KEYS.map((key) => config[key]).join(".")}`;
}

export function parseAvataaars(value?: string | null): AvataaarsConfig | null {
  if (!value?.startsWith(AVATAAARS_PREFIX)) return null;

  const raw = value.slice(AVATAAARS_PREFIX.length).split(".").map(Number);
  if (raw.length !== CONFIG_KEYS.length || raw.some((part) => !Number.isInteger(part))) return null;

  const result = { ...DEFAULT_AVATAAARS_CONFIG };
  for (let index = 0; index < CONFIG_KEYS.length; index += 1) {
    const key = CONFIG_KEYS[index];
    const option = raw[index];
    if (option < 0 || option >= OPTION_LENGTH[key]) return null;
    result[key] = option;
  }

  return result;
}

export function isAvataaarsAvatar(value?: string | null) {
  const parsed = parseAvataaars(value);
  return Boolean(parsed && serializeAvataaars(parsed) === value);
}

export function avataaarsUsesHeadwear(config: AvataaarsConfig) {
  return AVATAAARS_HEADWEAR.has(AVATAAARS_OPTIONS.top[config.top]);
}

export function getAvataaarsRenderOptions(config: AvataaarsConfig) {
  const facialHairVariant = AVATAAARS_OPTIONS.facialHair[config.facialHair];
  const accessoriesVariant = AVATAAARS_OPTIONS.accessories[config.accessories];

  return {
    seed: "ghasham",
    topVariant: [AVATAAARS_OPTIONS.top[config.top]],
    topProbability: 100,
    skinColor: [AVATAAARS_OPTIONS.skin[config.skin]],
    hairColor: [AVATAAARS_OPTIONS.hairColor[config.hairColor]],
    hatColor: [AVATAAARS_OPTIONS.hatColor[config.hatColor]],
    eyesVariant: [AVATAAARS_OPTIONS.eyes[config.eyes]],
    eyebrowsVariant: [AVATAAARS_OPTIONS.eyebrows[config.eyebrows]],
    mouthVariant: [AVATAAARS_OPTIONS.mouth[config.mouth]],
    clothesVariant: [AVATAAARS_OPTIONS.clothes[config.clothes]],
    clothesColor: [AVATAAARS_OPTIONS.clothesColor[config.clothesColor]],
    // We intentionally do not expose the Avataaars graphic-shirt graphics.
    clothesGraphicProbability: 0,
    backgroundColor: [AVATAAARS_OPTIONS.background[config.background]],
    facialHairProbability: facialHairVariant === "none" ? 0 : 100,
    ...(facialHairVariant === "none"
      ? {}
      : {
          facialHairVariant: [facialHairVariant],
          facialHairColor: [AVATAAARS_OPTIONS.hairColor[config.hairColor]],
        }),
    accessoriesProbability: accessoriesVariant === "none" ? 0 : 100,
    ...(accessoriesVariant === "none"
      ? {}
      : { accessoriesVariant: [accessoriesVariant], accessoriesColor: ["1f2937"] }),
  };
}

export function randomAvataaarsConfig(): AvataaarsConfig {
  const next = { ...DEFAULT_AVATAAARS_CONFIG };
  for (const key of CONFIG_KEYS) {
    next[key] = Math.floor(Math.random() * OPTION_LENGTH[key]);
  }
  return next;
}
