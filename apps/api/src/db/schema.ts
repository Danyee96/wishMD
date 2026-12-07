/**
 * WishMD v2 database schema (PostgreSQL, Drizzle ORM).
 * One social platform: everyone is a member; healthcare professionals (HCPs) verify to earn a badge,
 * HCP-only content and feed filters.
 */
import { createId } from '@paralleldrive/cuid2';
import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const id = () => text('id').primaryKey().$defaultFn(() => createId());
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const ts = (name: string) => timestamp(name, { withTimezone: true });

// ---------- enums ----------
/** MEMBER = anyone. DOCTOR / HCP / STUDENT are granted only after verification. */
export const roleEnum = pgEnum('role', ['MEMBER', 'DOCTOR', 'HCP', 'STUDENT']);
/** Internal WishMD staff permissions, separate from role. */
export const staffRoleEnum = pgEnum('staff_role', ['ADMIN', 'VERIFIER', 'MODERATOR']);
export const userStatusEnum = pgEnum('user_status', ['ACTIVE', 'SUSPENDED']);
export const professionEnum = pgEnum('profession', [
  'DOCTOR',
  'DENTIST',
  'NURSE',
  'PHARMACIST',
  'PHYSIOTHERAPIST',
  'PSYCHOLOGIST',
  'STUDENT',
  'OTHER',
]);
export const otpPurposeEnum = pgEnum('otp_purpose', ['SIGNUP', 'RESET']);
export const verificationStatusEnum = pgEnum('verification_status', [
  'PENDING',
  'NEEDS_INFO',
  'APPROVED',
  'REJECTED',
]);
export const documentKindEnum = pgEnum('document_kind', [
  'LICENSE',
  'DEGREE',
  'CNIC_FRONT',
  'CNIC_BACK',
  'SELFIE',
  'STUDENT_ID',
  'OTHER',
]);
export const filePurposeEnum = pgEnum('file_purpose', [
  'AVATAR',
  'COVER',
  'VERIFICATION',
  'POST_MEDIA',
  'MESSAGE_ATTACHMENT',
  'ARTICLE_IMAGE',
]);
export const fileStatusEnum = pgEnum('file_status', ['READY', 'PROCESSING', 'FAILED']);
export const postKindEnum = pgEnum('post_kind', ['POST', 'CASE']);
/** Who may see a post. Enforced on the server for feed, search, links and notifications. */
export const audienceEnum = pgEnum('audience', ['EVERYONE', 'HCP', 'SPECIALTY']);
export const reactionTypeEnum = pgEnum('reaction_type', ['LIKE', 'INSIGHTFUL', 'SUPPORT']);
export const connectionStatusEnum = pgEnum('connection_status', ['PENDING', 'ACCEPTED']);
export const groupTypeEnum = pgEnum('group_type', ['PUBLIC', 'HCP_ONLY', 'PRIVATE']);
export const groupRoleEnum = pgEnum('group_role', ['MEMBER', 'ADMIN']);
export const conversationStatusEnum = pgEnum('conversation_status', ['REQUEST', 'ACTIVE']);
export const reportTargetEnum = pgEnum('report_target', ['POST', 'COMMENT', 'MESSAGE', 'USER', 'GROUP']);
export const reportStatusEnum = pgEnum('report_status', ['OPEN', 'ACTIONED', 'DISMISSED']);
export const articleStatusEnum = pgEnum('article_status', ['DRAFT', 'IN_REVIEW', 'PUBLISHED']);
export const feedFilterEnum = pgEnum('feed_filter', ['ALL', 'GENERAL', 'SPECIALTY', 'HCP', 'FOLLOWING']);

// ---------- identity ----------
export const users = pgTable(
  'users',
  {
    id: id(),
    email: text('email').notNull().unique(),
    /** scrypt hash; null until the member finishes sign-up. */
    passwordHash: text('password_hash'),
    emailVerifiedAt: ts('email_verified_at'),
    /** Set when name + password are saved; until then the account cannot log in. */
    onboardedAt: ts('onboarded_at'),
    handle: text('handle').unique(),
    name: text('name'),
    headline: text('headline'),
    about: text('about'),
    phone: text('phone'),
    showPhone: boolean('show_phone').notNull().default(false),
    city: text('city'),
    avatarFileId: text('avatar_file_id'),
    coverFileId: text('cover_file_id'),
    role: roleEnum('role').notNull().default('MEMBER'),
    staffRole: staffRoleEnum('staff_role'),
    status: userStatusEnum('status').notNull().default('ACTIVE'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    lastLoginAt: ts('last_login_at'),
  },
  (t) => [index('users_role_idx').on(t.role), index('users_city_idx').on(t.city)],
);

export const otpCodes = pgTable(
  'otp_codes',
  {
    id: id(),
    email: text('email').notNull(),
    purpose: otpPurposeEnum('purpose').notNull(),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: ts('expires_at').notNull(),
    consumedAt: ts('consumed_at'),
    ip: text('ip'),
    createdAt: createdAt(),
  },
  (t) => [index('otp_email_created_idx').on(t.email, t.purpose, t.createdAt)],
);

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    refreshHash: text('refresh_hash').notNull().unique(),
    userAgent: text('user_agent'),
    ip: text('ip'),
    expiresAt: ts('expires_at').notNull(),
    revokedAt: ts('revoked_at'),
    createdAt: createdAt(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

// ---------- profile sections ----------
export const experiences = pgTable(
  'experiences',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    organization: text('organization').notNull(),
    location: text('location'),
    /** YYYY-MM */
    startDate: text('start_date').notNull(),
    endDate: text('end_date'),
    current: boolean('current').notNull().default(false),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('experiences_user_idx').on(t.userId)],
);

export const educations = pgTable(
  'educations',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    school: text('school').notNull(),
    degree: text('degree'),
    field: text('field'),
    startYear: integer('start_year'),
    endYear: integer('end_year'),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('educations_user_idx').on(t.userId)],
);

// ---------- professional identity ----------
export const specialties = pgTable('specialties', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  nameUr: text('name_ur'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
});

/** Created when a verifier approves a request. Drives the badge, specialty feed and HCP access. */
export const professionalProfiles = pgTable(
  'professional_profiles',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    profession: professionEnum('profession').notNull(),
    specialtyId: text('specialty_id').references(() => specialties.id),
    council: text('council').notNull(),
    registrationNo: text('registration_no').notNull(),
    verified: boolean('verified').notNull().default(false),
    verifiedAt: ts('verified_at'),
    licenseExpiry: ts('license_expiry'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('pro_specialty_idx').on(t.specialtyId, t.verified),
    uniqueIndex('pro_council_reg_uq').on(t.council, t.registrationNo),
  ],
);

// ---------- files ----------
export const files = pgTable('files', {
  id: id(),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  key: text('key').notNull().unique(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  name: text('name').notNull(),
  purpose: filePurposeEnum('purpose').notNull(),
  /** Videos are PROCESSING while ffmpeg converts them to web MP4. */
  status: fileStatusEnum('status').notNull().default('READY'),
  thumbKey: text('thumb_key'),
  durationSec: integer('duration_sec'),
  width: integer('width'),
  height: integer('height'),
  createdAt: createdAt(),
});

// ---------- verification ----------
export const verificationRequests = pgTable(
  'verification_requests',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    profession: professionEnum('profession').notNull(),
    council: text('council').notNull(),
    registrationNo: text('registration_no').notNull(),
    specialtyId: text('specialty_id').references(() => specialties.id),
    fullName: text('full_name').notNull(),
    status: verificationStatusEnum('status').notNull().default('PENDING'),
    reviewerId: text('reviewer_id').references(() => users.id),
    reviewNote: text('review_note'),
    createdAt: createdAt(),
    reviewedAt: ts('reviewed_at'),
  },
  (t) => [index('verif_status_created_idx').on(t.status, t.createdAt)],
);

export const verificationDocuments = pgTable('verification_documents', {
  id: id(),
  requestId: text('request_id')
    .notNull()
    .references(() => verificationRequests.id, { onDelete: 'cascade' }),
  kind: documentKindEnum('kind').notNull(),
  fileId: text('file_id')
    .notNull()
    .references(() => files.id),
});

// ---------- network ----------
export const follows = pgTable(
  'follows',
  {
    followerId: text('follower_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followingId: text('following_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.followerId, t.followingId] }), index('follows_following_idx').on(t.followingId)],
);

/** Two-way connection. One row per pair; requester asked, addressee accepts. */
export const connections = pgTable(
  'connections',
  {
    requesterId: text('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    addresseeId: text('addressee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: connectionStatusEnum('status').notNull().default('PENDING'),
    createdAt: createdAt(),
    respondedAt: ts('responded_at'),
  },
  (t) => [
    primaryKey({ columns: [t.requesterId, t.addresseeId] }),
    index('connections_addressee_idx').on(t.addresseeId, t.status),
  ],
);

export const blocks = pgTable(
  'blocks',
  {
    blockerId: text('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] })],
);

// ---------- groups ----------
export const groups = pgTable('groups', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  specialtyId: text('specialty_id').references(() => specialties.id),
  type: groupTypeEnum('type').notNull().default('PUBLIC'),
  /** Specialty groups are made by WishMD for every specialty. */
  official: boolean('official').notNull().default(false),
  createdById: text('created_by_id')
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
});

export const groupMembers = pgTable(
  'group_members',
  {
    groupId: text('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: groupRoleEnum('role').notNull().default('MEMBER'),
    joinedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index('group_members_user_idx').on(t.userId)],
);

// ---------- content ----------
export interface CaseData {
  ageBand?: string;
  sex?: 'MALE' | 'FEMALE' | 'OTHER';
  history?: string;
  findings?: string;
  question: string;
}

export const posts = pgTable(
  'posts',
  {
    id: id(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    groupId: text('group_id').references(() => groups.id, { onDelete: 'cascade' }),
    kind: postKindEnum('kind').notNull().default('POST'),
    audience: audienceEnum('audience').notNull().default('EVERYONE'),
    /** Topic specialty; also the audience when audience = SPECIALTY. */
    specialtyId: text('specialty_id').references(() => specialties.id),
    body: text('body').notNull(),
    tags: text('tags').array().notNull().default([]),
    mediaIds: text('media_ids').array().notNull().default([]),
    caseData: jsonb('case_data').$type<CaseData>(),
    repostOfId: text('repost_of_id'),
    editedAt: ts('edited_at'),
    createdAt: createdAt(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [
    index('posts_created_idx').on(t.createdAt),
    index('posts_group_created_idx').on(t.groupId, t.createdAt),
    index('posts_author_created_idx').on(t.authorId, t.createdAt),
    index('posts_specialty_created_idx').on(t.specialtyId, t.createdAt),
  ],
);

export const comments = pgTable(
  'comments',
  {
    id: id(),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    parentId: text('parent_id'),
    body: text('body').notNull(),
    createdAt: createdAt(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [index('comments_post_created_idx').on(t.postId, t.createdAt)],
);

export const reactions = pgTable(
  'reactions',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    type: reactionTypeEnum('type').notNull().default('LIKE'),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.postId] }), index('reactions_post_idx').on(t.postId)],
);

export const savedPosts = pgTable(
  'saved_posts',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.postId] })],
);

export const feedPreferences = pgTable('feed_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  filter: feedFilterEnum('filter').notNull().default('ALL'),
  sort: text('sort').notNull().default('TOP'),
  followedSpecialtyIds: text('followed_specialty_ids').array().notNull().default([]),
  updatedAt: updatedAt(),
});

// ---------- messaging ----------
export const conversations = pgTable('conversations', {
  id: id(),
  /** REQUEST until the other person accepts or replies (people who are not connected). */
  status: conversationStatusEnum('status').notNull().default('ACTIVE'),
  createdById: text('created_by_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
  lastMessageAt: ts('last_message_at').notNull().defaultNow(),
});

export const conversationMembers = pgTable(
  'conversation_members',
  {
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastReadAt: ts('last_read_at'),
  },
  (t) => [
    primaryKey({ columns: [t.conversationId, t.userId] }),
    index('conv_members_user_idx').on(t.userId),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: id(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    senderId: text('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    fileId: text('file_id'),
    createdAt: createdAt(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [index('messages_conv_created_idx').on(t.conversationId, t.createdAt)],
);

// ---------- platform ----------
export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    link: text('link'),
    readAt: ts('read_at'),
    createdAt: createdAt(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.readAt, t.createdAt)],
);

export const notificationSettings = pgTable('notification_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** Types switched off for email, e.g. ['post.reaction']. */
  emailOff: text('email_off').array().notNull().default([]),
});

export const reports = pgTable(
  'reports',
  {
    id: id(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: reportTargetEnum('target_type').notNull(),
    targetId: text('target_id').notNull(),
    reason: text('reason').notNull(),
    status: reportStatusEnum('status').notNull().default('OPEN'),
    handledById: text('handled_by_id').references(() => users.id),
    note: text('note'),
    createdAt: createdAt(),
    handledAt: ts('handled_at'),
  },
  (t) => [index('reports_status_idx').on(t.status, t.createdAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: id(),
    actorId: text('actor_id').references(() => users.id),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    meta: jsonb('meta'),
    createdAt: createdAt(),
  },
  (t) => [index('audit_created_idx').on(t.createdAt)],
);

export const articles = pgTable(
  'articles',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    summary: text('summary'),
    body: text('body').notNull(),
    lang: text('lang').notNull().default('en'),
    status: articleStatusEnum('status').notNull().default('DRAFT'),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    reviewedById: text('reviewed_by_id').references(() => users.id),
    publishedAt: ts('published_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('articles_status_idx').on(t.status, t.publishedAt)],
);

// ---------- relations (for db.query.* with `with`) ----------
export const usersRelations = relations(users, ({ one, many }) => ({
  professional: one(professionalProfiles),
  verifications: many(verificationRequests),
  experiences: many(experiences),
  educations: many(educations),
}));

export const professionalProfilesRelations = relations(professionalProfiles, ({ one }) => ({
  user: one(users, { fields: [professionalProfiles.userId], references: [users.id] }),
  specialty: one(specialties, { fields: [professionalProfiles.specialtyId], references: [specialties.id] }),
}));

export const experiencesRelations = relations(experiences, ({ one }) => ({
  user: one(users, { fields: [experiences.userId], references: [users.id] }),
}));

export const educationsRelations = relations(educations, ({ one }) => ({
  user: one(users, { fields: [educations.userId], references: [users.id] }),
}));

export const verificationRequestsRelations = relations(verificationRequests, ({ one, many }) => ({
  user: one(users, { fields: [verificationRequests.userId], references: [users.id] }),
  specialty: one(specialties, {
    fields: [verificationRequests.specialtyId],
    references: [specialties.id],
  }),
  documents: many(verificationDocuments),
}));

export const verificationDocumentsRelations = relations(verificationDocuments, ({ one }) => ({
  request: one(verificationRequests, {
    fields: [verificationDocuments.requestId],
    references: [verificationRequests.id],
  }),
  file: one(files, { fields: [verificationDocuments.fileId], references: [files.id] }),
}));
