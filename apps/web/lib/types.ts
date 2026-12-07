import type { MediaFile } from './api';

export type Role = 'MEMBER' | 'DOCTOR' | 'HCP' | 'STUDENT';
export type StaffRole = 'ADMIN' | 'VERIFIER' | 'MODERATOR';
export type Audience = 'EVERYONE' | 'HCP' | 'SPECIALTY';
export type FeedFilter = 'ALL' | 'GENERAL' | 'SPECIALTY' | 'HCP' | 'FOLLOWING';
export type ReactionType = 'LIKE' | 'INSIGHTFUL' | 'SUPPORT';
export type ConnectionState = 'NONE' | 'PENDING_OUT' | 'PENDING_IN' | 'CONNECTED';

export interface Specialty {
  id: string;
  slug: string;
  name: string;
  nameUr: string | null;
}

export interface Experience {
  id?: string;
  title: string;
  organization: string;
  location?: string | null;
  startDate: string;
  endDate?: string | null;
  current?: boolean;
  description?: string | null;
}

export interface Education {
  id?: string;
  school: string;
  degree?: string | null;
  field?: string | null;
  startYear?: number | null;
  endYear?: number | null;
  description?: string | null;
}

export interface Professional {
  profession: string;
  specialtyId?: string | null;
  specialty: Specialty | null;
  council: string;
  verified?: boolean;
  verifiedAt: string | null;
}

export interface Me {
  id: string;
  email: string;
  handle: string;
  name: string;
  headline: string | null;
  about: string | null;
  phone: string | null;
  showPhone: boolean;
  city: string | null;
  avatarFileId: string | null;
  coverFileId: string | null;
  role: Role;
  staffRole: StaffRole | null;
  professional: Professional | null;
  experiences: Experience[];
  educations: Education[];
  verification: { id: string; status: string; reviewNote: string | null; createdAt: string } | null;
  unreadNotifications: number;
  pendingConnections: number;
  feed: { filter: FeedFilter; sort: 'TOP' | 'LATEST'; followedSpecialtyIds: string[] };
}

export interface Person {
  id: string;
  name: string;
  handle: string | null;
  headline: string | null;
  avatarFileId: string | null;
  role: Role;
  verified: boolean;
  profession: string | null;
  specialty: string | null;
}

export interface PostCore {
  id: string;
  kind: 'POST' | 'CASE';
  audience: Audience;
  body: string;
  tags: string[];
  caseData: { ageBand?: string; sex?: string; history?: string; findings?: string; question: string } | null;
  createdAt: string;
  editedAt: string | null;
  author: Person;
  media: MediaFile[];
  group: { id: string; name: string; slug: string; type: string } | null;
  specialty: { id: string; name: string; slug: string } | null;
}

export interface Post extends PostCore {
  repostOf: PostCore | { unavailable: true } | null;
  reactionCount: number;
  commentCount: number;
  repostCount: number;
  myReaction: ReactionType | null;
  saved: boolean;
  mine: boolean;
}

export interface Profile {
  id: string;
  handle: string;
  name: string;
  headline: string | null;
  about: string | null;
  city: string | null;
  phone: string | null;
  avatarFileId: string | null;
  coverFileId: string | null;
  role: Role;
  professional: Professional | null;
  experiences: Experience[];
  educations: Education[];
  createdAt: string;
  counts: { connections: number; followers: number };
  viewer: { isMe: boolean; connection: ConnectionState; following: boolean; blocked: boolean };
}

export interface Group {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  type: 'PUBLIC' | 'HCP_ONLY' | 'PRIVATE';
  official: boolean;
  specialty: string | null;
  memberCount: number;
  myRole: 'MEMBER' | 'ADMIN' | null;
  locked?: boolean;
}

/** Verified doctors, dentists, nurses and other licensed HCPs. Students are verified but are not HCPs. */
export const isHcp = (me?: Pick<Me, 'role'> | null) => !!me && (me.role === 'DOCTOR' || me.role === 'HCP');
export const isVerified = (me?: Pick<Me, 'role'> | null) => !!me && me.role !== 'MEMBER';

export const PROFESSION_LABEL: Record<string, string> = {
  DOCTOR: 'Doctor',
  DENTIST: 'Dentist',
  NURSE: 'Nurse',
  PHARMACIST: 'Pharmacist',
  PHYSIOTHERAPIST: 'Physiotherapist',
  PSYCHOLOGIST: 'Psychologist',
  STUDENT: 'Student',
  OTHER: 'Healthcare professional',
};

export const AUDIENCE_LABEL: Record<Audience, string> = {
  EVERYONE: 'Everyone',
  HCP: 'Verified HCPs only',
  SPECIALTY: 'My specialty only',
};
