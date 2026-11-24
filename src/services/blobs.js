/* Small helpers for binary data. */

export async function sha256(blob) {
  const buf = await blob.arrayBuffer();
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function dataURLtoBlob(u) {
  const [head, data] = u.split(',', 2);
  const type = (head.match(/^data:([^;,]+)/) || [])[1] || 'application/octet-stream';
  if (/;base64/.test(head)) {
    const bin = atob(data);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type });
  }
  return new Blob([decodeURIComponent(data)], { type });
}

export function blobToDataURL(b) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

/* Any image source used by the app (blob:, data:, http) → Blob */
export async function srcToBlob(src) {
  if (src instanceof Blob) return src;
  if (/^data:/.test(src)) return dataURLtoBlob(src);
  return (await fetch(src)).blob();
}

export const EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/gif': 'gif',
};
export const extOf = type => EXT[type] || 'bin';
