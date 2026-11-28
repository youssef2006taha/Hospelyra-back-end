const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;
const MAX_TRACKED_IPS = 10_000;
const requestsByIp = new Map();

const rejectRateLimitedRequest = (response, retryAfterSeconds) => {
  response.set("Retry-After", String(retryAfterSeconds));
  return response.status(429).json({
    success: false,
    message: "Too many login attempts. Please try again later.",
  });
};

export const loginRateLimit = (request, response, next) => {
  const now = Date.now();
  const ip = request.ip || request.socket?.remoteAddress || "unknown";
  let entry = requestsByIp.get(ip);

  if (!entry || entry.resetAt <= now) {
    if (!entry && requestsByIp.size >= MAX_TRACKED_IPS) {
      for (const [trackedIp, trackedEntry] of requestsByIp) {
        if (trackedEntry.resetAt <= now) {
          requestsByIp.delete(trackedIp);
        }
      }

      if (requestsByIp.size >= MAX_TRACKED_IPS) {
        return rejectRateLimitedRequest(response, 60);
      }
    }

    entry = { count: 1, resetAt: now + WINDOW_MS };
    requestsByIp.set(ip, entry);
    return next();
  }

  if (entry.count >= MAX_REQUESTS) {
    return rejectRateLimitedRequest(
      response,
      Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
    );
  }

  entry.count += 1;
  return next();
};
