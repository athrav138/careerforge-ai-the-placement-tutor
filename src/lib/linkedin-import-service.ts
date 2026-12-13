import "server-only";

import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { createLinkedInImportHandler } from "@/lib/linkedin-import-core";
import { createPrismaLinkedInImportPersistence } from "@/lib/linkedin-import-prisma-persistence";

export {
  createLinkedInImportHandler,
  type LinkedInImportPersistence,
  type LinkedInImportProfileSnapshot,
  type LinkedInImportTransaction,
} from "@/lib/linkedin-import-core";

export const handleLinkedInImport = createLinkedInImportHandler({
  getStudentProfileId: async () => (await getCurrentUser())?.studentProfileId,
  persistence: createPrismaLinkedInImportPersistence(prisma),
});
