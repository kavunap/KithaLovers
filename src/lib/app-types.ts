export type ActivitySummary = {
  total_views: number;
  unique_visitors: number;
  favorites_received: number;
  recent_visitors: {
    id: string;
    visited_at: string;
    display_name: string;
    photo_url: string | null;
  }[];
};

export type MembershipPlan = {
  id: 'free' | 'premium' | 'vip';
  name: string;
  description: string;
  benefits: string[];
  monthly_price_rwf: number | null;
  yearly_price_rwf: number | null;
  lifetime_price_rwf: number | null;
  sort_order: number;
};

export type MembershipSubscription = {
  plan_id: string;
  billing_period: string;
  status: string;
  starts_at: string;
  ends_at: string | null;
};

export type VerificationRequest = {
  id: string;
  user_id: string;
  status: 'pending' | 'approved' | 'rejected';
  evidence_path: string;
  evidence_type: string;
  member_note: string | null;
  admin_review_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
};


export type HeaderAlert = {
  id: string;
  type: string;
  title: string;
  entity_id: string | null;
  created_at: string;
  read_at: string | null;
};
