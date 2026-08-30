export default function Home() {
  return (
    <main className="min-h-screen bg-black text-white">
      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="text-center">
          <h1 className="text-6xl font-bold">
            PromptVault
          </h1>

          <p className="mt-6 text-xl text-gray-400">
            Open Source AI Prompt Management Platform
          </p>

          <p className="mt-4 max-w-2xl mx-auto text-gray-500">
            Store, organize, search and share your AI prompts.
            Built with Next.js, TypeScript and Node.js.
          </p>

          <div className="mt-10 flex justify-center gap-4">
            <a
              href="https://github.com/fabulousxuan/promptvault"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-white px-6 py-3 text-black font-semibold hover:bg-gray-200"
            >
              GitHub
            </a>

            <button
              className="rounded-lg border border-gray-600 px-6 py-3 hover:bg-gray-900"
            >
              Get Started
            </button>
          </div>
        </div>

        <div className="mt-24 grid gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-gray-800 p-6">
            <h3 className="text-xl font-semibold">
              Prompt Library
            </h3>

            <p className="mt-3 text-gray-400">
              Save and manage all your prompts in one place.
            </p>
          </div>

          <div className="rounded-xl border border-gray-800 p-6">
            <h3 className="text-xl font-semibold">
              Categories & Tags
            </h3>

            <p className="mt-3 text-gray-400">
              Organize prompts with flexible categories and tags.
            </p>
          </div>

          <div className="rounded-xl border border-gray-800 p-6">
            <h3 className="text-xl font-semibold">
              Fast Search
            </h3>

            <p className="mt-3 text-gray-400">
              Instantly find any prompt with powerful search.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
