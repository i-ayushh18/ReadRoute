import type { PrismaClient } from "@prisma/client";
import type { ContentItem } from "../types.js";

export async function persistMetadata(db: PrismaClient, item: ContentItem) {
  await db.provider.upsert({
    where: { id: item.provider },
    create: {
      id: item.provider,
      name: item.provider,
      capabilities: ["search", "metadata"],
    },
    update: {},
  });
  const publicationDate = item.publicationDate
    ? new Date(item.publicationDate)
    : undefined;
  // Provider payloads are untrusted. Never let an invalid date abort the whole metadata save.
  const validPublicationDate =
    publicationDate && !Number.isNaN(publicationDate.getTime())
      ? publicationDate
      : undefined;
  const content = await db.contentItem.upsert({
    where: { canonicalId: item.canonicalId },
    create: {
      canonicalId: item.canonicalId,
      title: item.title,
      description: item.abstract,
      authors: item.authors,
      publisher: item.publisher,
      publicationDate: validPublicationDate,
      doi: item.doi,
      originalUrl: item.originalUrl,
      contentType: item.contentType,
      accessType: item.accessType,
    },
    update: {
      title: item.title,
      description: item.abstract,
      authors: item.authors,
      originalUrl: item.originalUrl,
    },
  });
  await db.contentSource.upsert({
    where: {
      providerId_providerItemId: {
        providerId: item.provider,
        providerItemId: item.id,
      },
    },
    create: {
      contentItemId: content.id,
      providerId: item.provider,
      providerItemId: item.id,
      sourceUrl: item.originalUrl,
      licenseUrl: item.rights.licenseUrl,
      licenseType: item.rights.licenseType,
      rightsVerified: item.rights.verified,
      storageAllowed: item.rights.storageAllowed,
      externalAIAllowed: item.rights.externalAIProcessingAllowed,
    },
    update: {
      contentItemId: content.id,
      sourceUrl: item.originalUrl,
      licenseUrl: item.rights.licenseUrl,
      licenseType: item.rights.licenseType,
      rightsVerified: item.rights.verified,
      storageAllowed: item.rights.storageAllowed,
      externalAIAllowed: item.rights.externalAIProcessingAllowed,
    },
  });
  return content;
}
