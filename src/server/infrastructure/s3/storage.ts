import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const globalForS3 = globalThis as unknown as {
  __solstaveS3Client?: S3Client;
};

function getEnvRequired(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) throw new Error(`${name} environment variable is required`);
  return val;
}

export function getS3Client(): S3Client {
  if (!globalForS3.__solstaveS3Client) {
    globalForS3.__solstaveS3Client = new S3Client({
      region: process.env.S3_REGION?.trim() || "us-east-1",
      endpoint: getEnvRequired("S3_ENDPOINT"),
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
      credentials: {
        accessKeyId: getEnvRequired("S3_ACCESS_KEY_ID"),
        secretAccessKey: getEnvRequired("S3_SECRET_ACCESS_KEY"),
      },
    });
  }
  return globalForS3.__solstaveS3Client;
}

export function getPublicBucket(): string {
  return getEnvRequired("S3_PUBLIC_BUCKET");
}

export function getPrivateBucket(): string {
  return getEnvRequired("S3_PRIVATE_BUCKET");
}

export async function uploadPublicObject(
  key: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: getPublicBucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=86400",
    })
  );
}

export async function uploadPrivateObject(
  key: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: getPrivateBucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
}

export async function getPublicObjectStream(key: string) {
  return getS3Client().send(
    new GetObjectCommand({
      Bucket: getPublicBucket(),
      Key: key,
    })
  );
}

export async function getPrivateObjectStream(key: string) {
  return getS3Client().send(
    new GetObjectCommand({
      Bucket: getPrivateBucket(),
      Key: key,
    })
  );
}

export async function getPrivateDownloadSignedUrl(
  key: string,
  downloadFilename: string,
  expiresInSeconds: number
): Promise<string> {
  const safeName = downloadFilename.replace(/[^A-Za-z0-9._-]/g, "_");
  const cmd = new GetObjectCommand({
    Bucket: getPrivateBucket(),
    Key: key,
    ResponseContentType: "application/pdf",
    ResponseContentDisposition: `attachment; filename="${safeName}"`,
  });
  return getSignedUrl(getS3Client(), cmd, { expiresIn: expiresInSeconds });
}

export async function deleteStorageObject(bucket: string, key: string): Promise<void> {
  await getS3Client().send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );
}
