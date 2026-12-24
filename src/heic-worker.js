// A fresh worker per export keeps the encoder's memory off the UI thread and
// allows cancellation/termination after failures or on memory-constrained phones.
self.onmessage = async ({data}) => {
  let module, ptr = 0;
  try {
    const {width, height, pixels} = data;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > 4000000 || pixels.byteLength !== width * height * 4) throw Error('Некорректный размер изображения.');
    const factory = (await import('../vendor/heic/heic-encoder.mjs')).default;
    module = await factory();
    ptr = module._malloc(pixels.byteLength);
    if (!ptr) throw Error('Недостаточно памяти.');
    module.HEAPU8.set(new Uint8Array(pixels), ptr);
    if (module._encode_heic(ptr, width, height, 85) !== 0) throw Error('Кодер не смог создать HEIC.');
    const start = module._output_pointer(), size = module._output_length();
    if (!start || size < 24 || start + size > module.HEAPU8.length) throw Error('Некорректный результат кодера.');
    const result = module.HEAPU8.slice(start, start + size);
    // Never label a fallback image as HEIC. libheif writes an ISO BMFF ftyp box.
    const text = new TextDecoder('ascii').decode(result.subarray(0, Math.min(result.length, 128)));
    if (text.slice(4, 8) !== 'ftyp' || !/hei[cfmx]/.test(text.slice(8, 40))) throw Error('Кодер вернул не HEIC.');
    self.postMessage({buffer: result.buffer}, [result.buffer]);
  } catch (e) {
    self.postMessage({error: String(e && e.message || e)});
  } finally {
    if (module && ptr) module._free(ptr);
  }
};
