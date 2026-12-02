"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Ban, Monitor, Smartphone, Tablet, Trash2 } from "lucide-react";

import { deleteDisabledDevice, deleteAllDisabledDevices, disableDevice } from "@/actions/auth";
import { BrandLoader } from "@/components/ui/BrandMark";

interface DeviceItem {
  id: string;
  deviceName: string | null;
  deviceType: string | null;
  createdAt: string;
  isRevoked: boolean;
  isExpired: boolean;
  isCurrent: boolean;
  revokedBy: string | null;
}

interface DeviceListProps {
  activeDevices: DeviceItem[];
  disabledDevices: DeviceItem[];
  labels: {
    activeDevices: string;
    disabledDevices: string;
    disableDevice: string;
    deleteDevice: string;
    deviceDisabled: string;
    lastLogin: string;
    deviceUnknown: string;
    noDevices: string;
    currentDevice: string;
    disabledBySystem: string;
    disabledByUser: string;
    disabledByAdmin: string;
    deleteAllDisabled: string;
  };
}

function DeviceIcon({ type }: { type: string | null }) {
  const normalizedType = type?.toLowerCase() || "";
  if (normalizedType.includes("mobile") || normalizedType.includes("phone")) {
    return <Smartphone className="h-5 w-5" />;
  }
  if (normalizedType.includes("tablet")) {
    return <Tablet className="h-5 w-5" />;
  }
  return <Monitor className="h-5 w-5" />;
}

function DeviceCard({
  device,
  disabled,
  labels,
  onDisable,
  onDelete,
  isPending,
}: {
  device: DeviceItem;
  disabled: boolean;
  labels: DeviceListProps["labels"];
  onDisable: (id: string) => void;
  onDelete: (id: string) => void;
  isPending: boolean;
}) {
  return (
    <article className="w-full min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-card p-4 shadow-sm shadow-border/10">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ${disabled ? "bg-muted text-muted-foreground" : "bg-brand/10 text-brand"}`}
          >
            <DeviceIcon type={device.deviceType} />
          </div>
          <div className="min-w-0 flex-1">
            {device.isCurrent && !disabled && (
              <span className="mb-1 inline-flex rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">
                {labels.currentDevice}
              </span>
            )}
            <h3 className="truncate font-bold text-foreground">
              {device.deviceName || labels.deviceUnknown}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground truncate">
              {labels.lastLogin}: {device.createdAt}
            </p>
            {disabled && (
              <p className="mt-1 text-xs font-medium text-muted-foreground truncate">
                {device.revokedBy === "System"
                  ? labels.disabledBySystem
                  : device.revokedBy === "Admin"
                    ? labels.disabledByAdmin
                    : device.revokedBy === "User"
                      ? labels.disabledByUser
                      : labels.deviceDisabled}
              </p>
            )}
          </div>
        </div>
        {disabled ? (
          <button
            type="button"
            onClick={() => onDelete(device.id)}
            disabled={isPending}
            aria-label={labels.deleteDevice}
            title={labels.deleteDevice}
            className="inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl text-destructive transition-colors hover:bg-destructive/10 disabled:pointer-events-none disabled:opacity-50"
          >
            {isPending ? <BrandLoader className="h-4 w-auto" /> : <Trash2 className="h-4 w-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onDisable(device.id)}
            disabled={isPending || device.isCurrent}
            aria-label={labels.disableDevice}
            title={labels.disableDevice}
            className="inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:pointer-events-none disabled:opacity-50"
          >
            {isPending ? <BrandLoader className="h-4 w-auto" /> : <Ban className="h-4 w-4" />}
          </button>
        )}
      </div>
    </article>
  );
}

export default function DeviceList({
  activeDevices,
  disabledDevices,
  labels,
}: DeviceListProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [pendingDeviceId, setPendingDeviceId] = useState<string | null>(null);

  const runAction = (
    action: (id: string) => Promise<{ error?: string }>,
    id: string,
  ) => {
    setError(null);
    setPendingDeviceId(id);
    startTransition(async () => {
      const result = await action(id);
      setPendingDeviceId(null);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="grid gap-8">
      <section className="grid gap-4">
        <h2 className="text-lg font-black text-foreground">
          {labels.activeDevices}
        </h2>
        {activeDevices.length ? (
          activeDevices.map((device) => (
            <DeviceCard
              key={device.id}
              device={device}
              disabled={false}
              labels={labels}
              onDisable={(id) => runAction(disableDevice, id)}
              onDelete={() => undefined}
              isPending={isPending && pendingDeviceId === device.id}
            />
          ))
        ) : (
          <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
            {labels.noDevices}
          </p>
        )}
      </section>
      <section className="grid gap-4">
        <h2 className="text-lg font-black text-foreground">
          {labels.disabledDevices}
        </h2>
        {disabledDevices.length ? (
          <>
          {disabledDevices.map((device) => (
            <DeviceCard
              key={device.id}
              device={device}
              disabled
              labels={labels}
              onDisable={() => undefined}
              onDelete={(id) => runAction(deleteDisabledDevice, id)}
              isPending={isPending && pendingDeviceId === device.id}
            />
          ))}
          {disabledDevices.length > 2 && <div className="flex justify-end"><button type="button" aria-label={labels.deleteAllDisabled} title={labels.deleteAllDisabled} disabled={isPending} onClick={() => { setError(null); startTransition(async () => { const result = await deleteAllDisabledDevices(); if (result.error) setError(result.error); else router.refresh(); }); }} className="grid size-10 place-items-center rounded-xl border border-destructive/30 text-destructive transition hover:bg-destructive/10 disabled:opacity-50"><Trash2 className="size-4" /></button></div>}
          </>
        ) : (
          <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
            {labels.noDevices}
          </p>
        )}
      </section>
      {error && (
        <p className="text-sm font-semibold text-destructive">{error}</p>
      )}
    </div>
  );
}
