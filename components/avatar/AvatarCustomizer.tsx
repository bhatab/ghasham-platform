"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, Dices } from "lucide-react";

import AvataaarsAvatar from "@/components/avatar/AvataaarsAvatar";
import StableButtonContent from "@/components/ui/StableButtonContent";
import {
  AVATAAARS_OPTIONS,
  DEFAULT_AVATAAARS_CONFIG,
  avataaarsUsesHeadwear,
  parseAvataaars,
  randomAvataaarsConfig,
  serializeAvataaars,
  type AvataaarsConfig,
} from "@/lib/avataaars";

export type AvatarCustomizerLabels = {
  title: string;
  skin: string;
  hair: string;
  headHair: string;
  hairColor: string;
  headwearColor: string;
  faceFeatures: string;
  appearance: string;
  eyes: string;
  eyebrows: string;
  mouth: string;
  facialHair: string;
  accessories: string;
  clothes: string;
  clothesColor: string;
  background: string;
  randomize: string;
  save: string;
  cancel: string;
};

type PreviewKey = "top" | "facialHair" | "eyes" | "eyebrows" | "mouth" | "accessories" | "clothes";
type ColorKey = "skin" | "hairColor" | "hatColor" | "clothesColor" | "background";
type TabKey = "hair" | "face" | "accessories" | "clothes" | "appearance";

function PreviewGrid({
  field,
  count,
  draft,
  onSelect,
  columns = "grid-cols-4 sm:grid-cols-5 md:grid-cols-6",
}: {
  field: PreviewKey;
  count: number;
  draft: AvataaarsConfig;
  onSelect: (field: PreviewKey, value: number) => void;
  columns?: string;
}) {
  return (
    <div className={`grid gap-2 ${columns}`}>
      {Array.from({ length: count }, (_, index) => {
        const preview = serializeAvataaars({ ...draft, [field]: index });
        const selected = draft[field] === index;
        return (
          <button
            key={`${field}-${index}`}
            type="button"
            onClick={() => onSelect(field, index)}
            aria-pressed={selected}
            className={`relative aspect-square overflow-hidden rounded-2xl border p-1 transition-colors ${
              selected
                ? "border-brand bg-brand/10 ring-2 ring-brand/15"
                : "border-border bg-muted/25 hover:border-brand/45 hover:bg-muted"
            }`}
          >
            <AvataaarsAvatar avatar={preview} decorative className="rounded-xl" />
            {selected && (
              <span className="absolute end-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-brand text-white shadow-sm">
                <Check className="size-3" strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function ColorPicker({
  field,
  label,
  colors,
  draft,
  onSelect,
}: {
  field: ColorKey;
  label?: string;
  colors: readonly string[];
  draft: AvataaarsConfig;
  onSelect: (field: ColorKey, value: number) => void;
}) {
  return (
    <div>
      {label && <p className="mb-3 text-sm font-black text-foreground">{label}</p>}
      <div className="flex flex-wrap gap-2.5">
        {colors.map((hex, index) => {
          const selected = draft[field] === index;
          return (
            <button
              key={`${field}-${hex}`}
              type="button"
              onClick={() => onSelect(field, index)}
              aria-pressed={selected}
              className={`relative size-10 rounded-xl border-2 transition-transform hover:scale-105 ${
                selected ? "border-brand ring-2 ring-brand/20" : "border-background ring-1 ring-border"
              }`}
              style={{ backgroundColor: `#${hex}` }}
            >
              {selected && (
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid size-5 place-items-center rounded-full bg-background/90 text-foreground shadow-sm">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EditorSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border/60 bg-muted/20 p-4">
      <h3 className="mb-3 text-sm font-black text-foreground">{title}</h3>
      {children}
    </section>
  );
}

export default function AvatarCustomizer({
  initialAvatar,
  labels,
  saving = false,
  onSave,
  onCancel,
  onDraftChange,
  showActions = true,
}: {
  initialAvatar?: string | null;
  labels: AvatarCustomizerLabels;
  saving?: boolean;
  onSave: (avatar: string) => void;
  onCancel: () => void;
  onDraftChange?: (avatar: string) => void;
  showActions?: boolean;
}) {
  const initialConfig = useMemo(
    () => parseAvataaars(initialAvatar) || DEFAULT_AVATAAARS_CONFIG,
    [initialAvatar],
  );
  const [draft, setDraft] = useState<AvataaarsConfig>(initialConfig);
  const [activeTab, setActiveTab] = useState<TabKey>("hair");

  const serialized = serializeAvataaars(draft);
  const usesHeadwear = avataaarsUsesHeadwear(draft);

  useEffect(() => {
    onDraftChange?.(serialized);
  }, [onDraftChange, serialized]);

  const selectPreview = (field: PreviewKey, value: number) => {
    setDraft((current) => ({ ...current, [field]: value }));
  };

  const selectColor = (field: ColorKey, value: number) => {
    setDraft((current) => ({ ...current, [field]: value }));
  };

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "hair", label: labels.hair },
    { key: "face", label: labels.faceFeatures },
    { key: "accessories", label: labels.accessories },
    { key: "clothes", label: labels.clothes },
    { key: "appearance", label: labels.appearance },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="flex flex-col items-center rounded-3xl bg-muted/45 p-5 lg:sticky lg:top-0 lg:self-start">
        <div className="size-44 overflow-hidden rounded-[2rem] border border-border/60 bg-background shadow-sm">
          <AvataaarsAvatar avatar={serialized} alt={labels.title} />
        </div>
        <button
          type="button"
          onClick={() => setDraft(randomAvataaarsConfig())}
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-muted"
        >
          <Dices className="size-4 text-brand" />
          {labels.randomize}
        </button>
      </aside>

      <div className="min-w-0">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`shrink-0 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors ${
                activeTab === tab.key
                  ? "border-brand bg-brand/10 text-brand"
                  : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "hair" && (
          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_190px]">
            <div className="grid gap-4">
              <EditorSection title={labels.headHair}>
                <PreviewGrid
                  field="top"
                  count={AVATAAARS_OPTIONS.top.length}
                  draft={draft}
                  onSelect={selectPreview}
                />
              </EditorSection>
              <EditorSection title={labels.facialHair}>
                <PreviewGrid
                  field="facialHair"
                  count={AVATAAARS_OPTIONS.facialHair.length}
                  draft={draft}
                  onSelect={selectPreview}
                />
              </EditorSection>
            </div>

            <aside className="grid content-start gap-5 rounded-2xl border border-border/60 bg-muted/20 p-4">
              <ColorPicker
                field="hairColor"
                label={labels.hairColor}
                colors={AVATAAARS_OPTIONS.hairColor}
                draft={draft}
                onSelect={selectColor}
              />
              {usesHeadwear && (
                <ColorPicker
                  field="hatColor"
                  label={labels.headwearColor}
                  colors={AVATAAARS_OPTIONS.hatColor}
                  draft={draft}
                  onSelect={selectColor}
                />
              )}
            </aside>
          </div>
        )}

        {activeTab === "face" && (
          <div className="mt-4 grid gap-4">
            <EditorSection title={labels.eyes}>
              <PreviewGrid
                field="eyes"
                count={AVATAAARS_OPTIONS.eyes.length}
                draft={draft}
                onSelect={selectPreview}
                columns="grid-cols-4 sm:grid-cols-5 md:grid-cols-7"
              />
            </EditorSection>
            <EditorSection title={labels.eyebrows}>
              <PreviewGrid
                field="eyebrows"
                count={AVATAAARS_OPTIONS.eyebrows.length}
                draft={draft}
                onSelect={selectPreview}
                columns="grid-cols-4 sm:grid-cols-5 md:grid-cols-7"
              />
            </EditorSection>
            <EditorSection title={labels.mouth}>
              <PreviewGrid
                field="mouth"
                count={AVATAAARS_OPTIONS.mouth.length}
                draft={draft}
                onSelect={selectPreview}
                columns="grid-cols-4 sm:grid-cols-5 md:grid-cols-7"
              />
            </EditorSection>
          </div>
        )}

        {activeTab === "accessories" && (
          <div className="mt-4">
            <EditorSection title={labels.accessories}>
              <PreviewGrid
                field="accessories"
                count={AVATAAARS_OPTIONS.accessories.length}
                draft={draft}
                onSelect={selectPreview}
                columns="grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-7"
              />
            </EditorSection>
          </div>
        )}

        {activeTab === "clothes" && (
          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_190px]">
            <EditorSection title={labels.clothes}>
              <PreviewGrid
                field="clothes"
                count={AVATAAARS_OPTIONS.clothes.length}
                draft={draft}
                onSelect={selectPreview}
                columns="grid-cols-4 sm:grid-cols-5 md:grid-cols-6"
              />
            </EditorSection>
            <aside className="rounded-2xl border border-border/60 bg-muted/20 p-4">
              <ColorPicker
                field="clothesColor"
                label={labels.clothesColor}
                colors={AVATAAARS_OPTIONS.clothesColor}
                draft={draft}
                onSelect={selectColor}
              />
            </aside>
          </div>
        )}

        {activeTab === "appearance" && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <EditorSection title={labels.skin}>
              <ColorPicker
                field="skin"
                colors={AVATAAARS_OPTIONS.skin}
                draft={draft}
                onSelect={selectColor}
              />
            </EditorSection>
            <EditorSection title={labels.background}>
              <ColorPicker
                field="background"
                colors={AVATAAARS_OPTIONS.background}
                draft={draft}
                onSelect={selectColor}
              />
            </EditorSection>
          </div>
        )}

        {showActions && (
          <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-border/60 pt-5">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="rounded-xl border border-border px-5 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              {labels.cancel}
            </button>
            <button
              type="button"
              onClick={() => onSave(serialized)}
              disabled={saving}
              className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-50"
            >
              <StableButtonContent loading={saving}>{labels.save}</StableButtonContent>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
