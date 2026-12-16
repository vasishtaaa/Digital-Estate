import type { MessageKey } from "@/i18n/messages";

type Translate = (key: MessageKey) => string;

const statusMessage: Record<string, MessageKey> = {
  accepted: "statusAccepted",
  pending: "statusPending",
  submitted: "statusSubmitted",
  awaiting_verification: "statusAwaitingVerification",
  under_review: "statusUnderReview",
  additional_evidence_required: "statusAdditionalEvidenceRequired",
  access_granted: "statusAccessGranted",
  approved: "statusApproved",
  cancelled: "statusCancelled",
  rejected: "statusRejected",
};

export function localizeStatus(value: string, t: Translate) {
  const key = statusMessage[value];
  return key ? t(key) : value.replaceAll("_", " ");
}

export function localizePermission(
  value: "view" | "download" | "view_and_download",
  t: Translate
) {
  const key: Record<typeof value, MessageKey> = {
    view: "permissionView",
    download: "permissionDownload",
    view_and_download: "permissionViewAndDownload",
  };
  return t(key[value]);
}

export function localizeReason(value: string, t: Translate) {
  const key: Record<string, MessageKey> = {
    deceased: "ownerDeceased",
    incapacitated: "ownerIncapacitated",
    medical_emergency: "medicalEmergency",
    other: "otherEmergency",
  };
  return key[value] ? t(key[value]) : value.replaceAll("_", " ");
}

export function localeForLanguage(language: "en" | "te" | "hi") {
  return language === "te" ? "te-IN" : language === "hi" ? "hi-IN" : "en-IN";
}

export function localizeDocumentType(value: string, t: Translate) {
  const key: Record<string, MessageKey> = {
    medical_record: "documentMedicalRecord",
    death_certificate: "documentDeathCertificate",
    legal_affidavit: "documentLegalAffidavit",
    other: "documentOther",
  };
  return key[value] ? t(key[value]) : value.replaceAll("_", " ");
}
