import { and, eq, exists, isNull, lt, ne, not, sql } from 'drizzle-orm';
import { notification } from '../../notifications/infrastructure/notifications.schema.ts';
import { following } from '../../relationships/infrastructure/relationships.schema.ts';
import type { Database } from '../../../shared/db/client.ts';
import { bookmark, boost, linkCard, post, reaction, remotePost } from './posts.schema.ts';

/**
 * Borra lo remoto recibido antes de `before` que no tenga que ver con la cuenta
 * local. La antigüedad es la de su llegada (la del identificador, UUIDv7), no la de
 * publicación: algo viejo traído hoy no se borra mañana.
 */
export async function pruneRemotePosts(db: Database, before: Date): Promise<number> {
  // Las vistas previas antiguas también: si hacen falta, se vuelven a pedir.
  await db.delete(linkCard).where(lt(linkCard.fetchedAt, before));
  const rows = await db
    .delete(remotePost)
    .where(
      and(
        sql`uuid_extract_timestamp(${remotePost.id}) < ${before.toISOString()}::timestamptz`,
        ne(remotePost.visibility, 'direct'),
        // En las que se ha votado.
        isNull(remotePost.ownVotes),
        // Respuestas a algo propio.
        isNull(remotePost.replyToPostId),
        // De cuentas seguidas.
        not(
          exists(
            db
              .select({ one: sql`1` })
              .from(following)
              .where(eq(following.accountId, remotePost.accountId)),
          ),
        ),
        // Republicado por una cuenta seguida.
        not(
          exists(
            db
              .select({ one: sql`1` })
              .from(boost)
              .innerJoin(following, eq(following.accountId, boost.accountId))
              .where(eq(boost.postId, remotePost.id)),
          ),
        ),
        // Citado por otra que se conserva.
        not(
          sql`exists (select 1 from ${remotePost} as quoting where quoting.quote_uri = ${remotePost.uri})`,
        ),
        // Con favorito o republicación propios.
        not(
          exists(
            db
              .select({ one: sql`1` })
              .from(reaction)
              .where(eq(reaction.postId, remotePost.id)),
          ),
        ),
        // Guardado en marcadores.
        not(
          exists(
            db
              .select({ one: sql`1` })
              .from(bookmark)
              .where(eq(bookmark.remotePostId, remotePost.id)),
          ),
        ),
        // En los avisos: menciones, entre otros.
        not(
          exists(
            db
              .select({ one: sql`1` })
              .from(notification)
              .where(eq(notification.remotePostId, remotePost.id)),
          ),
        ),
        // Contestado desde aquí.
        not(
          exists(
            db
              .select({ one: sql`1` })
              .from(post)
              .where(
                and(
                  sql`${post.remoteParent} ->> 'id' = ${remotePost.id}::text`,
                  isNull(post.deletedAt),
                ),
              ),
          ),
        ),
      ),
    )
    .returning({ id: remotePost.id });
  return rows.length;
}
