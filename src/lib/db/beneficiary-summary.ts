export interface SummaryRows {
  beneficiary_estate_summary: { estate_id: string; estate_name: string; estate_status: string; membership_status: string; relationship: string; owner_name: string };
  beneficiary_asset_summary: { asset_id: string; estate_id: string; name: string; category: string; access_conditions: string; permission_level: string;
    metadata_encrypted: boolean | number; expires_at: string | null; description: string | null; masked_reference: string | null; institution_name: string | null };
  beneficiary_file_summary: { id: string; asset_id: string; sanitized_filename: string; mime_type: string; file_size_bytes: number; preview_safe: boolean | number };
  beneficiary_message_summary: { id: string; title: string; attachment_filename: string | null; created_at: string };
}
export type SummaryRow<K extends keyof SummaryRows> = SummaryRows[K] & { user_id: string; beneficiary_id: string };

export const summaryOrder = {
  beneficiary_estate_summary: "beneficiary_id", beneficiary_asset_summary: "permission_id",
  beneficiary_file_summary: "id", beneficiary_message_summary: "id",
} as const;
