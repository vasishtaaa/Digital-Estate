import crypto from "node:crypto";
import { mapEstate } from "../mappers";
import type { Estate } from "@/types/database";
import { admin, unwrap } from "./shared";

export const estates = {
  async getPrimaryEstateByOwner(ownerId: string): Promise<Estate | null> {
    const { data, error } = await admin().from("estates").select("*")
      .eq("owner_id", ownerId).eq("is_primary", true).maybeSingle();
    if (error) throw error;
    return data ? mapEstate(data) : null;
  },
  async listEstatesByOwner(ownerId: string): Promise<Estate[]> {
    const { data } = await admin()
      .from("estates")
      .select("*")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: true });
    return (data ?? []).map(mapEstate);
  },
  async listAllEstates(): Promise<Estate[]> {
    const { data } = await admin()
      .from("estates")
      .select("*")
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapEstate);
  },
  async getEstateById(id: string): Promise<Estate | null> {
    const { data } = await admin().from("estates").select("*").eq("id", id).maybeSingle();
    return data ? mapEstate(data) : null;
  },
  async createEstate(input: {
    id?: string;
    owner_id: string;
    name: string;
    description?: string;
    is_primary?: boolean;
    is_demo?: boolean;
  }): Promise<Estate> {
    const { data, error } = await admin()
      .from("estates")
      .insert({
        id: input.id ?? crypto.randomUUID(),
        owner_id: input.owner_id,
        name: input.name,
        description: input.description ?? "",
        is_primary: input.is_primary ?? false,
        is_demo: input.is_demo ?? false,
      })
      .select("*")
      .single();
    return mapEstate(unwrap(data, error, "Failed to create estate"));
  },
  async reserveStorage(id: string, bytes: number) {
    const { data, error } = await admin().rpc("reserve_storage", { estate: id, bytes });
    if (error) throw error;
    return data === true;
  },
  async releaseStorage(id: string, bytes: number) {
    const { error } = await admin().rpc("release_storage", { estate: id, bytes });
    if (error) throw error;
  },
  async updateEstate(
    id: string,
    patch: Partial<{
      name: string;
      description: string;
      status: Estate["status"];
      storage_used_bytes: number;
    }>
  ): Promise<Estate | null> {
    const { data, error } = await admin()
      .from("estates")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapEstate(data) : null;
  },
};
