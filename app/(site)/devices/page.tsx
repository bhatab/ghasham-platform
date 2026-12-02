import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { getDateLocale } from "@/i18n/format";
import DeviceList from "@/components/devices/DeviceList";
import { getCurrentUser } from "@/lib/auth";
import { getPageMetadata } from "@/lib/seo";
import { getCurrentUserDevices } from "@/lib/devices";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "devices", path: "/devices", index: false });
}

export default async function DevicesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [devices, locale] = await Promise.all([
    getCurrentUserDevices(),
    getLocale(),
  ]);
  if (!devices) redirect("/login");

  const t = await getTranslations("Devices");
  const serializedDevices = devices.map((device) => ({
    id: device.id,
    deviceName: device.deviceName,
    deviceType: device.deviceType,
    isCurrent: device.isCurrent,
    revokedBy: device.revokedBy,
    createdAt: new Intl.DateTimeFormat(getDateLocale(locale), {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(device.createdAt),
    isRevoked: device.isRevoked,
    isExpired: device.isExpired,
  }));

  const activeDevices = serializedDevices.filter(
    (device) => !device.isRevoked && !device.isExpired,
  );
  const disabledDevices = serializedDevices.filter(
    (device) => device.isRevoked || device.isExpired,
  );

  return (
    <main className="min-h-screen bg-background">
      <section className="container mx-auto max-w-3xl px-5 py-12 md:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-black text-foreground">{t("title")}</h1>
        </div>
        <DeviceList
          activeDevices={activeDevices}
          disabledDevices={disabledDevices}
          labels={{
            activeDevices: t("activeDevices"),
            disabledDevices: t("disabledDevices"),
            disableDevice: t("disableDevice"),
            deleteDevice: t("deleteDevice"),
            deviceDisabled: t("deviceDisabled"),
            lastLogin: t("lastLogin"),
            deviceUnknown: t("deviceUnknown"),
            noDevices: t("noDevices"),
            currentDevice: t("currentDevice"),
            disabledBySystem: t("disabledBySystem"),
            disabledByUser: t("disabledByUser"),
            disabledByAdmin: t("disabledByAdmin"),
            deleteAllDisabled: t("deleteAllDisabled"),
          }}
        />
      </section>
    </main>
  );
}
