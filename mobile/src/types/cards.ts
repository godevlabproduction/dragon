/** Structured share-card attachments (posts.card / messages.card / dm_messages.card). */
export type ShareCard =
  | { type: 'workout_summary'; v: 1; workout_name: string; date: string; duration_min: number; exercises: number; total_kg: number; prs: { exercise_name: string; weight_kg: number; reps: number }[] }
  | { type: 'pr'; v: 1; exercise_name: string; weight_kg: number; reps: number; date: string; prev_weight_kg: number | null }
  | { type: 'weight'; v: 1; weight_kg: number; delta_kg: number | null; period_label: string }
  | { type: 'measurement'; v: 1; label: string; value_cm: number; delta_cm: number | null }
  | { type: 'photo_compare'; v: 1; before_url: string; before_date: string; after_url: string; after_date: string }
  | { type: 'badge'; v: 1; badge_id: string };
