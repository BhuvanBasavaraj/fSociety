export const attachmentFormats = {
  "image/jpeg":"jpg",
  "image/png":"png",
  "image/webp":"webp",
  "image/gif":"gif",
  "video/mp4":"mp4",
  "video/webm":"webm",
} as const;

export const attachmentLimit = 4;
export const attachmentBytes = 10 * 1024 * 1024;

export function webUrl(value:string) {
  try {
    const url = new URL(value);
    return (url.protocol==="https:" || url.protocol==="http:") && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function storageAttachment(value:string) {
  const url = webUrl(value);
  const project = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const origin = project && webUrl(project)?.origin;
  return Boolean(url && origin && url.origin===origin &&
    /^\/storage\/v1\/object\/public\/evidence-vault\/[a-z0-9_-]+\.(jpe?g|png|webp|gif|mp4|webm)$/i.test(url.pathname) &&
    !url.search && !url.hash);
}
