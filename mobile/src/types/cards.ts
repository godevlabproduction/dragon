/** Structured share-card attachments (posts.card / messages.card / dm_messages.card). */
export type ShareCard =
  // `sets_completed` is optional only because cards saved before the tonnage
  // removal carried `total_kg` instead · render nothing for those, never crash.
  | { type: 'workout_summary'; v: 1; workout_name: string; date: string; duration_min: number; exercises: number; sets_completed?: number; prs: { exercise_name: string; weight_kg: number; reps: number }[] }
  | { type: 'pr'; v: 1; exercise_name: string; weight_kg: number; reps: number; date: string; prev_weight_kg: number | null }
  | { type: 'weight'; v: 1; weight_kg: number; delta_kg: number | null; period_label: string }
  | { type: 'measurement'; v: 1; label: string; value_cm: number; delta_cm: number | null }
  | { type: 'photo_compare'; v: 1; before_url: string; before_date: string; after_url: string; after_date: string }
  | { type: 'badge'; v: 1; badge_id: string }
  | {
      type: 'coach_report';
      v: 1;
      workout_name: string;
      date: string;
      duration_min: number;
      exercises: {
        name: string;
        sets_logged: number;
        sets_total: number;
        weight_delta_kg: number | null;
        reps_delta: number | null;
      }[];
    };
