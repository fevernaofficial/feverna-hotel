type FormResult =
  | { form: FormData }
  | { error: "too-large" | "unreadable" };

export async function readBoundedForm(request: Request, limit: number): Promise<FormResult> {
  const declaredLength = request.headers.get("content-length") ?? "";
  if (/^\d+$/.test(declaredLength) && Number(declaredLength) > limit) {
    void request.body?.cancel().catch(() => {});
    return { error: "too-large" };
  }

  const bytes = new Uint8Array(limit);
  let size = 0;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

  try {
    reader = request.body?.getReader();
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.byteLength > limit - size) {
          // Stop consuming the stream before copying or parsing the oversized chunk.
          void reader.cancel().catch(() => {});
          return { error: "too-large" };
        }
        bytes.set(value, size);
        size += value.byteLength;
      }
    }

    const body = new Response(bytes.subarray(0, size), {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    });
    return { form: await body.formData() };
  } catch {
    return { error: "unreadable" };
  } finally {
    reader?.releaseLock();
  }
}
