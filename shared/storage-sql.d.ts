export interface BucketOptions {
  bucket: string
  isPublic: boolean
  maxSize: string
  mimeTypes: string
  who: "authenticated" | "own-folder" | "anyone"
}
export const DEFAULT_BUCKET: Readonly<BucketOptions>
export function checkBucketName(name: string): string | null
export function sizeToBytes(input: string | number | null | undefined): number | null
export function bucketSql(options?: Partial<BucketOptions>): string
