import { profiles } from "./repository-local/profiles";
import { estates } from "./repository-local/estates";
import { assets } from "./repository-local/assets";
import { participants } from "./repository-local/participants";
import { checkins } from "./repository-local/checkins";
import { requests } from "./repository-local/requests";
import { evidenceAndGrants } from "./repository-local/evidenceAndGrants";
import { activity } from "./repository-local/activity";
import { legacy } from "./repository-local/legacy";
import { features } from "./repository-local/features";
import { moderation } from "./repository-local/moderation";

export type { LocalAuthCredentials, LocalSessionRecord } from "./repository-local/shared";

export const localRepo = {
  ...profiles,
  ...estates,
  ...assets,
  ...participants,
  ...checkins,
  ...requests,
  ...evidenceAndGrants,
  ...activity,
  ...legacy,
  ...features,
  ...moderation,
};
