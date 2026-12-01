import { z } from "zod";

export const sallaWebhookSchema = z.object({
  event: z.string().min(1).max(120),
  merchant: z.unknown().refine((value) => value !== null && value !== undefined),
  data: z.object({
    id: z.union([z.string().min(1).max(128), z.number().int().nonnegative()]).optional(),
    access_token: z.string().min(1).max(10_000).optional(),
    refresh_token: z.string().min(1).max(10_000).optional(),
    expires: z.coerce.number().finite().positive().optional(),
    customer: z.object({
      mobile_code: z.string().max(16).optional(),
      mobile: z.string().max(32).optional(),
      first_name: z.string().max(120).optional(),
      last_name: z.string().max(120).optional(),
    }).optional(),
    items: z.array(z.object({ name: z.string().max(500).optional() })).max(500).optional(),
  }),
});

export type SallaWebhookPayload = z.infer<typeof sallaWebhookSchema>;
