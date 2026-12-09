import { S3Client } from "@aws-sdk/client-s3";

export const UPLOADS_BUCKET = "uploads";

export const uploadsStorage = new S3Client({
  forcePathStyle: true,
});
