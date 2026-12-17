import { encryptMetadata } from "../../security/asset-metadata";
import crypto from "node:crypto";
import { mapAsset, mapAssetFile } from "../mappers";
import type { Asset, AssetFile } from "@/types/database";
import { admin, unwrap } from "./shared";

export const assets = {
  async listAssetsByEstate(estateId: string): Promise<Asset[]> {
    const { data } = await admin()
      .from("assets")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapAsset);
  },
  async getAssetById(id: string): Promise<Asset | null> {
    const { data } = await admin().from("assets").select("*").eq("id", id).maybeSingle();
    return data ? mapAsset(data) : null;
  },
  async createAsset(
    input: Omit<Asset, "id" | "created_at" | "updated_at"> & { id?: string }
  ): Promise<Asset> {
    const id = input.id ?? crypto.randomUUID();
    const { data, error } = await admin()
      .from("assets")
      .insert({ ...input, ...encryptMetadata(input.estate_id, id, input), id, metadata_encrypted: true })
      .select("*")
      .single();
    return mapAsset(unwrap(data, error, "Failed to create asset"));
  },
  async updateAsset(
    id: string,
    patch: Partial<Omit<Asset, "id" | "estate_id" | "owner_id" | "created_at" | "updated_at">>
  ): Promise<Asset | null> {
    const prior = await admin().from("assets").select("*").eq("id", id).maybeSingle();
    if (prior.error) throw prior.error;
    if (!prior.data) return null;
    const estate = prior.data.estate_id;
    if (!prior.data.metadata_encrypted) {
      // The first concurrent writer migrates all legacy fields. Each writer then applies its own sparse patch.
      const migration = await admin().from("assets")
        .update({ ...encryptMetadata(estate, id, mapAsset(prior.data)), metadata_encrypted: true })
        .eq("id", id).eq("metadata_encrypted", false);
      if (migration.error) throw migration.error;
    }
    patch = { ...patch, ...encryptMetadata(estate, id, patch) };
    const { data, error } = await admin()
      .from("assets")
      .update(Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)))
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapAsset(data) : null;
  },
  async deleteAsset(id: string): Promise<void> {
    const { error } = await admin().from("assets").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  async listAssetFilesByAsset(assetId: string): Promise<AssetFile[]> {
    const { data } = await admin()
      .from("asset_files")
      .select("*")
      .eq("asset_id", assetId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapAssetFile);
  },
  async listAssetFilesByEstate(estateId: string): Promise<AssetFile[]> {
    const { data } = await admin()
      .from("asset_files")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapAssetFile);
  },
  async getAssetFileById(id: string): Promise<AssetFile | null> {
    const { data, error } = await admin()
      .from("asset_files")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? mapAssetFile(data) : null;
  },
  async createAssetFile(
    input: Omit<AssetFile, "id" | "created_at" | "updated_at"> & { id?: string }
  ): Promise<AssetFile> {
    const { data, error } = await admin()
      .from("asset_files")
      .insert({ ...input, id: input.id ?? crypto.randomUUID() })
      .select("*")
      .single();
    return mapAssetFile(unwrap(data, error, "Failed to save asset file metadata"));
  },
  async deleteAssetFile(id: string): Promise<void> {
    const { error } = await admin().from("asset_files").delete().eq("id", id);
    if (error) throw error;
  },
};
