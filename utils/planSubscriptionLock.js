const locks = new Map();

// Serializes subscription creation and plan deletion within this Node.js process only.
export const withPlanSubscriptionLock = async (planId, operation) => {
  const key = String(planId);
  const previous = locks.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  locks.set(key, current);

  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (locks.get(key) === current) {
      locks.delete(key);
    }
  }
};
