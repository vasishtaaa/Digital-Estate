import { Conflict, Forbidden, NotFound, Validation } from "@/lib/errors";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const admin = () => createSupabaseAdminClient();

export function workflowError(error: { code?: string } | null) {
  switch (error?.code) {
    case "PT400": return new Validation("Invalid workflow input.");
    case "PT403": return new Forbidden("Permission denied for this action.");
    case "PT404": return new NotFound("Record not found.");
    case "23505":
    case "PT409": return new Conflict("The record no longer permits this action.");
    default: return error ?? new Error("Missing workflow response.");
  }
}

export function unwrap<T>(data: T | null, error: { message: string } | null, msg: string): T {
  if (error || data == null) {
    throw new Error(`${msg}: ${error?.message ?? "No data returned"}`);
  }
  return data;
}
