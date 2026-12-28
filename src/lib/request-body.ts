import "server-only";

export class RequestBodyTooLargeError extends Error {}

export async function readLimitedRequestBody(
  request: Request,
  maximumBytes: number,
) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > maximumBytes) {
    throw new RequestBodyTooLargeError();
  }
  if (!request.body) {
    throw new Error("Permintaan tidak memiliki isi.");
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maximumBytes) {
      await reader.cancel();
      throw new RequestBodyTooLargeError();
    }
    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer;
}

export async function readLimitedFormData(
  request: Request,
  maximumBytes: number,
) {
  const body = await readLimitedRequestBody(request, maximumBytes);
  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body,
  }).formData();
}
