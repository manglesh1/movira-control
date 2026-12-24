// A reply upload that never settles must end with a visible error instead of
// leaving the form on "Saving…". The text and files stay in the form on failure.
export const REPLY_TIMEOUT_MS = 90000;
export const REPLY_TIMEOUT_MESSAGE = 'The reply took too long to send. Check the conversation before trying again: it may already have been saved. Your text and files are still here.';

export function withTimeout(promise, ms = REPLY_TIMEOUT_MS, message = REPLY_TIMEOUT_MESSAGE) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(message);
      error.code = 'REPLY_TIMEOUT';
      reject(error);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
