import { z } from "zod";

export const loginInputSchema = z.object({
  phone: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(512),
});

export const profileInputSchema = z.object({
  hasNameFields: z.boolean(),
  firstName: z.string().trim().max(120),
  lastName: z.string().trim().max(120),
  currentPassword: z.string().max(512),
  newPassword: z.string().max(512),
  confirmPassword: z.string().max(512),
});

export const deviceIdSchema = z.string().trim().min(1).max(191);
export const phoneInputSchema = z.string().trim().min(1).max(64);
export const otpInputSchema = z.string().trim().regex(/^\d{4,8}$/u);

export const registrationCompletionSchema = z.object({
  phone: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(512),
  confirmPassword: z.string().min(1).max(512),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  gender: z.enum(["male", "female"]).nullable().optional(),
  acceptedLegalPolicies: z.literal(true),
});

export const passwordResetCompletionSchema = z.object({
  phone: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(512),
  confirmPassword: z.string().min(1).max(512),
});
