const STORAGE_CODES = new Set(["EACCES", "EPERM", "EROFS", "ENOSPC", "EDQUOT", "EIO", "ENOTDIR"]);

export function videoUploadStorageErrorResponse(error: unknown): Response | null {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (!STORAGE_CODES.has(code)) return null;
  console.error("[ghasham] Video upload storage failed", { code });
  return Response.json({ error: "UPLOAD_STORAGE_UNAVAILABLE" }, { status: code === "ENOSPC" || code === "EDQUOT" ? 507 : 503 });
}

export function withVideoUploadStorageErrors<Args extends unknown[]>(handler: (...args: Args) => Promise<Response | undefined>) {
  return async (...args: Args): Promise<Response> => {
    try {
      const response = await handler(...args);
      if (!response) throw new Error("UPLOAD_RESPONSE_MISSING");
      return response;
    } catch (error) {
      const response = videoUploadStorageErrorResponse(error);
      if (response) return response;
      throw error;
    }
  };
}
