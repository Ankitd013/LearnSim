(function (root) {
  function createWorkspaceAuthProvider({ getSnapshot, now = Date.now, cacheMs = 60000, onSessionExpired = () => {} }) {
    const entries = new Map();
    let version = 0;
    let activeKey = null;

    return async () => {
      const snapshot = getSnapshot();
      if (snapshot.key !== activeKey) {
        entries.clear();
        activeKey = snapshot.key;
      }
      if (!snapshot.account) return { key: 'guest', headers: {} };
      const key = snapshot.key;
      if (typeof key !== 'string' || !snapshot.userId) {
        throw new Error('Account identity is not ready.');
      }
      const existing = entries.get(key);
      if (existing && existing.account === snapshot.account && existing.expires > now()) {
        return existing.promise;
      }
      const entry = { account: snapshot.account, expires: now() + cacheMs };
      entry.promise = (async () => {
        let token;
        let verified;
        try {
          token = await snapshot.account.createJWT();
          verified = await snapshot.account.get();
        } catch (cause) {
          if (Number(cause.code || cause.status) === 401) {
            const latest = getSnapshot();
            if (latest.key === key && latest.account === snapshot.account) {
              entries.delete(key);
              onSessionExpired({ key, userId: snapshot.userId });
            }
            const error = new Error('Your sign-in has expired. Sign in again or continue in guest mode.');
            error.code = 'WORKSPACE_SESSION_EXPIRED';
            error.status = 401;
            throw error;
          }
          throw cause;
        }
        const latest = getSnapshot();
        if (latest.key !== key || latest.account !== snapshot.account || verified.$id !== snapshot.userId) {
          throw new Error('Account changed while creating workspace credentials.');
        }
        if (typeof token.jwt !== 'string' || !token.jwt) {
          throw new Error('Workspace credentials are unavailable.');
        }
        return {
          key,
          userId: snapshot.userId,
          credentialVersion: ++version,
          headers: { Authorization: 'Bearer ' + token.jwt }
        };
      })();
      entries.set(key, entry);
      entry.promise.catch(() => {
        if (entries.get(key) === entry) entries.delete(key);
      });
      return entry.promise;
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { createWorkspaceAuthProvider };
  else root.createWorkspaceAuthProvider = createWorkspaceAuthProvider;
})(typeof window !== 'undefined' ? window : globalThis);
