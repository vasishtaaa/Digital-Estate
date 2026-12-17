import { profiles } from "./repository-supabase/profiles";
import { estates } from "./repository-supabase/estates";
import { assets } from "./repository-supabase/assets";
import { participants } from "./repository-supabase/participants";
import { checkins } from "./repository-supabase/checkins";
import { requests } from "./repository-supabase/requests";
import { evidenceAndGrants } from "./repository-supabase/evidenceAndGrants";
import { activity } from "./repository-supabase/activity";
import { legacy } from "./repository-supabase/legacy";
import { features } from "./repository-supabase/features";
import { moderation } from "./repository-supabase/moderation";

export const supabaseRepo = {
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
