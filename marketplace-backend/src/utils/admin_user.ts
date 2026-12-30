import { Prisma, PrismaClient, RoleName } from '@prisma/client';

/** Admins can post without any limit or fee. */
export async function isAdminUser(
  db: PrismaClient | Prisma.TransactionClient,
  userId: string,
): Promise<boolean> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { roles: { select: { role: { select: { name: true } } } } },
  });
  return (user?.roles ?? []).some(
    ({ role }) =>
      role.name === RoleName.ADMIN || role.name === RoleName.SUPER_ADMIN,
  );
}
