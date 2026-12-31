// Card grid for /box/guides/overview, in the layout of the agent grid on /agent-resources/overview.
// Logos come from each project (GitHub org avatar or site icon); the two generic marks are Lucide icons (ISC).
// The data lives inside the component: Mintlify does not expose top-level consts to snippet components.

export const BoxGuides = ({ section }) => {
  const GUIDES = {
    host: [
      { title: "Hermes", slug: "hermes-setup", logo: "hermes.png", desc: "Host Hermes Agent and use it from Hermes Desktop over SSH." },
      { title: "OpenClaw", slug: "openclaw-setup", logo: "openclaw.png", desc: "Install OpenClaw and open its dashboard from your machine." },
      { title: "Paperclip", slug: "paperclip-setup", logo: "paperclip.png", desc: "Run Paperclip and sign in from any browser through a public URL." },
      { title: "T3 Code", slug: "t3-code-setup", logo: "t3-code.png", desc: "Run T3 Code and use it from the desktop app with T3 Connect." },
      { title: "Remote Development", slug: "remote-development", logo: "remote-development.svg", desc: "Use a box as a remote dev environment that your coding agent works in." },
      { title: "Next.js", slug: "nextjs-setup", logo: "nextjs.png", desc: "Scaffold a Next.js app, run the dev server and open it through a public URL." },
    ],
    sandbox: [
      { title: "Claude Managed Agents", slug: "claude-managed-agents", logo: "anthropic.png", desc: "Use Box as the self-hosted sandbox for Claude Managed Agents." },
      { title: "OpenAI Agents API", slug: "openai-agents-api", logo: "openai.png", desc: "Use Box as the self-hosted sandbox for the OpenAI Agents API." },
      { title: "LangChain Deep Agents", slug: "langchain-deep-agents", logo: "langchain.png", desc: "Use langchain-upstash-box as a Deep Agents sandbox backend." },
      { title: "Vercel Eve", slug: "eve-setup", logo: "vercel-eve.png", desc: "Run Vercel Eve agent code in a box with @upstash/agentkit-eve." },
      { title: "Hermes Plugin", slug: "hermes-plugin-setup", logo: "hermes.png", desc: "Run Hermes Agent's terminal, code and file tools in a box." },
      { title: "Pi", slug: "pi-setup", logo: "pi.svg", desc: "Run every Pi tool call in a box with the @upstash/box-pi extension." },
      { title: "Herdr Plugin", slug: "herdr-setup", logo: "herdr.png", desc: "Run coding agents from a Git worktree in a box, then apply their patch locally." },
      { title: "Orca Plugin", slug: "orca-setup", logo: "orca.png", desc: "Run each Orca workspace and its coding agents in its own box." },
      { title: "Crabbox", slug: "crabbox-setup", logo: "crabbox.svg", desc: "Run your test suite in a clean box from your local machine." },
    ],
    build: [
      { title: "Vercel AI SDK", slug: "ai-sdk-setup", logo: "vercel.png", desc: "Give AI SDK agents tools to run code, manage files and share previews." },
      { title: "TanStack AI", slug: "tanstack-setup", logo: "tanstack.png", desc: "Run Claude Code, Codex and OpenCode with the TanStack AI sandbox provider." },
      { title: "CopilotKit", slug: "copilotkit", logo: "copilotkit.png", desc: "Add a chat where each user talks to a coding agent in their own box." },
      { title: "Code Review Agent", slug: "code-review-agent", logo: "code-review.svg", desc: "Build an agent that reviews a pull request and returns structured findings." },
      { title: "Neon AI Gateway", slug: "neon-ai-gateway", logo: "neon.png", desc: "Run the built-in agents on Neon AI Gateway models with one Neon credential." },
    ],
    browser: [
      { title: "Playwright Web Scraping", slug: "web-scraping-playwright", logo: "playwright.svg", desc: "Scrape JavaScript-heavy sites and connect Playwright over CDP." },
      { title: "Scheduled Browser Use Agent", slug: "browser-use", logo: "browser-use.png", desc: "Run a Browser Use agent in a box on a cron schedule." },
    ],
    training: [
      { title: "TRL GRPO Training", slug: "trl-grpo-training", logo: "huggingface.png", desc: "Fine-tune a code model and score every completion in its own box." },
      { title: "OpenEnv Environments", slug: "openenv", logo: "openenv.png", desc: "Run an OpenEnv environment server in a box, one box per rollout." },
    ],
  };

  return (
    <div className="u-grid u-grid--fixed3">
      {GUIDES[section].map((g) => (
        <a key={g.slug} className="u-card u-card--stack" href={`/box/guides/${g.slug}`}>
          <div className="u-card__head">
            <div className="u-card__brand-icon">
              <img src={`/img/box/guides/logos/${g.logo}`} alt="" />
            </div>
            <div className="u-card__title">{g.title}</div>
          </div>
          <div className="u-card__desc">{g.desc}</div>
        </a>
      ))}
    </div>
  );
};
