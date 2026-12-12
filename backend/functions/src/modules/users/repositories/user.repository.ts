import { firestoreDb } from "../../../shared/infrastructure/firebaseAdmin";
import { UserEntity } from "../domain/user.entity";
import { resolveUserRole } from "../domain/user-role.enum";

export class UserRepository {
  private collection = firestoreDb.collection("users");

  private hydrateUser(id: string, data: FirebaseFirestore.DocumentData): UserEntity {
    const resolvedRole = resolveUserRole(id);
    return {
      ...data,
      id,
      role: resolvedRole,
    } as UserEntity;
  }

  public async findByFirebaseUid(firebaseUid: string): Promise<UserEntity | null> {
    const snapshot = await this.collection
      .where("firebaseUid", "==", firebaseUid)
      .limit(1)
      .get();

    if (snapshot.empty) {
      return null;
    }

    const doc = snapshot.docs[0];
    const raw = doc.data();
    const user = this.hydrateUser(doc.id, raw);

    if (raw.role !== user.role) {
      await doc.ref.update({ role: user.role }).catch(() => undefined);
    }

    return user;
  }

  public async findByIds(ids: string[]): Promise<Map<string, UserEntity>> {
    const map = new Map<string, UserEntity>();
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return map;

    const refs = uniqueIds.map((id) => this.collection.doc(id));
    const docs = await firestoreDb.getAll(...refs);

    for (const doc of docs) {
      if (doc.exists) {
        map.set(doc.id, this.hydrateUser(doc.id, doc.data() || {}));
      }
    }

    return map;
  }

  public async findById(id: string): Promise<UserEntity | null> {
    const doc = await this.collection.doc(id).get();

    if (!doc.exists) {
      return null;
    }

    const raw = doc.data() || {};
    const user = this.hydrateUser(doc.id, raw);

    if (raw.role !== user.role) {
      await doc.ref.update({ role: user.role }).catch(() => undefined);
    }

    return user;
  }

  public async create(user: UserEntity): Promise<UserEntity> {
    const sanitizedUser: UserEntity = {
      ...user,
      role: resolveUserRole(user.id),
    };
    await this.collection.doc(sanitizedUser.id).set(sanitizedUser);
    return sanitizedUser;
  }

  public async update(id: string, updates: Partial<UserEntity>): Promise<UserEntity | null> {
    const docRef = this.collection.doc(id);
    const doc = await docRef.get();

    if (!doc.exists) {
      return null;
    }

    const updatedAt = new Date().toISOString();
    const {
      role: _ignoredRole,
      id: _ignoredId,
      firebaseUid: _ignoredUid,
      ...safeUpdates
    } = updates;
    void _ignoredRole;
    void _ignoredId;
    void _ignoredUid;

    const updatedData = {
      ...safeUpdates,
      role: resolveUserRole(id),
      updatedAt,
    };

    await docRef.update(updatedData);

    const refreshed = await docRef.get();
    return this.hydrateUser(refreshed.id, refreshed.data() || {});
  }
}

export const userRepository = new UserRepository();
