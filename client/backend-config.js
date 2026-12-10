/* Public connection settings only. Never put API keys or passwords in this file.
 * auto: use Express on this origin, or Appwrite on recognised Appwrite hosting.
 * appwrite: explicitly opt a custom static domain into the Appwrite backend.
 * express: require the Express server on this origin.
 * offline: use local learning and draft editing without account/cloud services.
 */
window.LearnSimDeployment = Object.freeze({
  mode: "auto",
  endpoint: "https://api.clawiz.com/v1",
  projectId: "learnsim",
  databaseId: "learnsim_db",
  functionId: "verify-activity",
});

/** True when running on Appwrite Sites or a hosted custom domain rather than local Express. */
window.isLearnSimStaticHost = function (hostname = location.hostname) {
  const host = String(hostname || "").toLowerCase();
  return (
    (host.endsWith(".clawiz.com") && host !== "api.clawiz.com") ||
    host.endsWith(".appwrite.network")
  );
};
