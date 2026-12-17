import {createWorker, PSM} from 'tesseract.js';

const workerPath = '/unvox-ocr/worker.min.js';
const corePath = '/unvox-ocr';

export async function localOCR(canvas, language, signal) {
  const code = ({'hi-IN':'hin','bn-IN':'ben'})[language] || 'eng';

  signal = AbortSignal.any([
    signal || new AbortController().signal,
    AbortSignal.timeout(45000)
  ]);
  signal.throwIfAborted();

  let worker;
  let abortHandler;

  const fail = new Promise((_, reject) => {
    abortHandler = () => reject(
      signal.reason || new Error('OCR stopped')
    );
    signal.addEventListener('abort', abortHandler, {once:true});
  });

  const init = createWorker(code, 1, {
    workerPath,
    corePath,
    langPath: '/ocr',
    workerBlobURL: false,
    gzip: true,
    errorHandler: error => {
      if (!signal.aborted) {
        console.error('[UNVOX OCR worker]', error);
      }
    }
  }).then(async created => {
    if (signal.aborted) {
      await created.terminate();
      throw signal.reason || new Error('OCR stopped');
    }
    return created;
  });

  try {
    worker = await Promise.race([init, fail]);
    signal.throwIfAborted();

    await Promise.race([
      worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT
      }),
      fail
    ]);

    signal.throwIfAborted();

    const result = await Promise.race([
      worker.recognize(canvas),
      fail
    ]);

    signal.throwIfAborted();
    return result.data.text.trim();
  } finally {
    signal.removeEventListener('abort', abortHandler);
    if (worker) {
      await worker.terminate();
    }
  }
}
