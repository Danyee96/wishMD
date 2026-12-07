import { eq, inArray } from 'drizzle-orm';
import { Db } from '../db/db.module';
import { professionalProfiles, specialties, users } from '../db/schema';

export interface AuthorView {
  id: string;
  name: string;
  handle: string | null;
  headline: string | null;
  avatarFileId: string | null;
  role: 'MEMBER' | 'DOCTOR' | 'HCP' | 'STUDENT';
  verified: boolean;
  profession: string | null;
  specialty: string | null;
}

/** Display info for many people at once: name, headline, badge. */
export async function loadAuthors(db: Db, ids: string[]): Promise<Map<string, AuthorView>> {
  const unique = [...new Set(ids)].filter(Boolean);
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      handle: users.handle,
      headline: users.headline,
      avatarFileId: users.avatarFileId,
      role: users.role,
      verified: professionalProfiles.verified,
      profession: professionalProfiles.profession,
      specialty: specialties.name,
    })
    .from(users)
    .leftJoin(professionalProfiles, eq(professionalProfiles.userId, users.id))
    .leftJoin(specialties, eq(specialties.id, professionalProfiles.specialtyId))
    .where(inArray(users.id, unique));
  return new Map(
    rows.map((r) => [
      r.id,
      {
        id: r.id,
        name: r.name ?? 'WishMD member',
        handle: r.handle,
        headline: r.headline,
        avatarFileId: r.avatarFileId,
        role: r.role,
        verified: !!r.verified,
        profession: r.profession,
        specialty: r.specialty,
      },
    ]),
  );
}

export function authorView(map: Map<string, AuthorView>, id: string): AuthorView {
  return (
    map.get(id) ?? {
      id,
      name: 'WishMD member',
      handle: null,
      headline: null,
      avatarFileId: null,
      role: 'MEMBER',
      verified: false,
      profession: null,
      specialty: null,
    }
  );
}
