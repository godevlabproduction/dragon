/**
 * Phase 2 social types: friends, DMs, groups, feed, notifications.
 * Mirrors supabase/phase2_social.sql.
 */

export interface PublicProfile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  is_trainer: boolean;
  created_at?: string;
}

export type FriendshipStatus = 'pending' | 'accepted';

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
  responded_at: string | null;
  /** the other party's profile, attached client-side */
  profile?: PublicProfile;
}

export interface DmConversation {
  id: string;
  user_one: string;
  user_two: string;
  last_message_at: string | null;
  created_at: string;
  /** User ids that muted this thread · checked by the push trigger to suppress OS notifications. */
  muted_by: string[];
  /** attached client-side */
  other?: PublicProfile;
  unread_count?: number;
  last_message?: string;
}

export interface DmMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  media_url?: string | null;
  media_type?: 'image' | 'audio' | 'video' | null;
  media_meta?: Record<string, unknown> | null;
  card?: import('./cards').ShareCard | null;
  read_at: string | null;
  reactions: import('./database').MessageReactions;
  reply_to_id: string | null;
  edited_at: string | null;
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  created_by: string;
  created_at: string;
  /** attached client-side */
  member_count?: number;
  members?: PublicProfile[];
}

export interface Post {
  id: string;
  author_id: string;
  group_id: string | null;
  content: string;
  image_url: string | null;
  card?: import('./cards').ShareCard | null;
  /** Client posts start 'pending' until the trainer approves them. */
  status?: 'pending' | 'approved';
  created_at: string;
  /** attached client-side */
  author?: PublicProfile;
  group_name?: string;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
}

export interface PostComment {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author?: PublicProfile;
}

export type NotificationType =
  | 'friend_request'
  | 'friend_accept'
  | 'post_like'
  | 'post_comment'
  | 'coach_post'
  | 'group_post';

export interface AppNotification {
  id: string;
  user_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  group_id: string | null;
  read: boolean;
  created_at: string;
  actor?: PublicProfile;
}

export interface MiniProfile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  is_trainer: boolean;
  member_since: string;
  friendship_status: 'none' | 'pending' | 'accepted';
  friendship_direction: 'incoming' | 'outgoing' | null;
  friends_count: number;
  share_progress: boolean;
  workouts_count?: number;
  weight_delta_kg?: number | null;
}
