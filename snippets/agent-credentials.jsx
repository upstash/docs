// "Using an AI agent?" line for setup steps that send the reader to the console for credentials.
// Put it right above the console step, which stays as the fallback. Links to /agent-resources/overview.
// Usage: <AgentCredentials product="Redis" /> or <AgentCredentials ask="Create a private Upstash Blob bucket and ..." />
// Everything lives inside the exported component: Mintlify does not expose non-exported top-level consts to snippet components.

export const AgentCredentials = ({ product, ask }) => {
  const asks = {
    Redis: "Create an Upstash Redis database and add its credentials to my .env",
    Realtime: "Create an Upstash Redis database and add its REST URL and token to my .env",
    QStash: "Add my QStash token and signing keys to my .env",
    Workflow: "Add my QStash token and signing keys to my .env",
    Vector: "Create an Upstash Vector index and add its credentials to my .env",
    Search: "Create an Upstash Search database and add its credentials to my .env",
    Blob: "Create an Upstash Blob bucket and add its token to my .env",
    Box: "Create an Upstash Box API key and add it to my .env as UPSTASH_BOX_API_KEY",
  };
  const prompt = ask || asks[product] || asks.Redis;

  return (
    <div className="u-agent-credentials">
      <strong>Using an AI agent?</strong> Connect the{" "}
      <a href="/agent-resources/overview">Upstash MCP server</a> and ask it: <em>"{prompt}"</em>. To do it by hand, follow
      the steps below.
    </div>
  );
};
