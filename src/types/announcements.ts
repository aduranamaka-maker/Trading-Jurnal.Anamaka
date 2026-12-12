export type AnnouncementPlacement = 'modal' | 'header';
export type AnnouncementStatus = 'draft' | 'published' | 'archived';
export type AnnouncementAudienceType = 'all' | 'selected';

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  placement: AnnouncementPlacement;
  status: AnnouncementStatus;
  dismissible: boolean;
  poster_path: string | null;
  button_text: string | null;
  target_url: string | null;
  audience_type: AnnouncementAudienceType;
  target_user_ids: string[] | null;
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
  revision: number;
  created_at: string;
  updated_at: string;
}

export interface AnnouncementDismissalRecord {
  announcement_id: string;
  user_id: string;
  announcement_revision: number;
  dismissed_at: string;
}
