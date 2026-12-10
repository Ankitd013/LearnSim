(function (root) {
  function createWorkspaceTransport({ fetchImpl, getContext = async () => ({ key: 'guest', headers: {} }) }) {
    const bootstraps = new Map();

    async function bootstrap(context) {
      const key = context.key;
      const cacheKey = key + ':' + (context.credentialVersion || 0);
      if (!bootstraps.has(cacheKey)) {
        const operation = fetchImpl('/api/session', {
          headers: context.headers,
          credentials: 'same-origin',
          cache: 'no-store'
        }).then(async (response) => {
          const data = await response.json();
          if (!response.ok || !data.ready) {
            throw new Error(data.error || 'Unable to open learning session.');
          }
          return data;
        });
        bootstraps.set(cacheKey, operation);
        operation.catch(() => {
          if (bootstraps.get(cacheKey) === operation) bootstraps.delete(cacheKey);
        });
      }
      return bootstraps.get(cacheKey);
    }

    return {
      async ready() {
        const context = await getContext();
        return bootstrap(context);
      },
      async request(path, options = {}) {
        if (!/^\/api\//.test(path)) throw new Error('Transport requires a relative /api/ path.');
        const context = await getContext();
        await bootstrap(context);
        const headers = new Headers(options.headers);
        headers.delete('Authorization');
        new Headers(context.headers).forEach((value, name) => headers.set(name, value));
        return fetchImpl(path, { ...options, headers, credentials: 'same-origin', cache: 'no-store' });
      },
      reset() {
        bootstraps.clear();
      }
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { createWorkspaceTransport };
  else {
    root.LearnSimTransport = createWorkspaceTransport({
      fetchImpl: root.fetch.bind(root),
      getContext: async () => (root.LearnSimAuth ? root.LearnSimAuth() : { key: 'guest', headers: {} })
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
