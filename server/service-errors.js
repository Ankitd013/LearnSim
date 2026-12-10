"use strict";

class ServiceError extends Error {
  constructor(code, message, statusCode = 400, details = {}) {
    super(message);
    this.name = "ServiceError";
    this.code = code;
    this.statusCode = statusCode;
    Object.assign(this, details);
  }
}

function publicError(
  error,
  fallback = "The operation could not finish. Please retry.",
) {
  const safe =
    error instanceof ServiceError ||
    (Number.isInteger(error?.statusCode) &&
      error.statusCode >= 400 &&
      error.statusCode < 500);
  return {
    status: safe ? error.statusCode : 503,
    body: {
      success: false,
      error: safe ? error.message : fallback,
      code: safe && error.code ? error.code : "SERVICE_UNAVAILABLE",
      ...(safe && error.verification
        ? { verification: error.verification }
        : {}),
      ...(safe && error.quota ? { quota: error.quota } : {}),
    },
  };
}

function withDeadline(promise, milliseconds = 8000) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_resolve, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new ServiceError(
              "UPSTREAM_TIMEOUT",
              "The service request timed out. Please retry.",
              503,
            ),
          ),
        milliseconds,
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

module.exports = { ServiceError, publicError, withDeadline };
