"use client";
import { useEffect, useState } from "react";
import { rpc, type Ctx } from "./api";

const FEATURES = [
  ["Review agent", "Ask an AI to check finished work and pull requests against the issue it was meant to solve."],
  ["Review inbox", "Everything waiting for you, across your projects, in one place."],
  ["Pull requests", "Create a pull request from the files you pick, and read what changed."],
];

export function ReviewIntro({ ctx, review }: { ctx: Ctx; review: () => void }) {
  const [github, setGithub] = useState<{ account: string; problem?: string } | null>(null);
  const check = () => { setGithub(null); rpc("github_status").then(setGithub).catch((e) => setGithub({ account: "", problem: e.message })); };
  useEffect(check, [ctx.wsId]);
  return (
    <section className="grid gap-8 border-b border-line p-8 lg:grid-cols-2">
      <div className="max-w-md">
        <h2 className="text-2xl font-semibold">Reviews</h2>
        <p className="mt-2 text-base text-mut">Check finished work and pull requests against your plans, not just the code.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {github?.account ? <span className="chipbtn cursor-default">✓ GitHub connected as {github.account}</span>
            : <button className="btn rounded-full" onClick={check}>{github ? "Connect GitHub" : "Checking GitHub..."}</button>}
          <button className="btn2 rounded-full" onClick={review}>Review with AI</button>
        </div>
        {github && !github.account && <p className="mt-2 text-xs text-mut">In a terminal run <code className="font-mono text-mist">gh auth login</code>, then press Connect GitHub. {github.problem}</p>}
        <dl className="mt-6">
          {FEATURES.map(([title, text]) => (
            <div key={title} className="border-b border-line py-3"><dt className="font-medium text-fg">{title}</dt><dd className="text-mut">{text}</dd></div>
          ))}
        </dl>
      </div>
      <pre aria-hidden className="hidden rotate-[-4deg] self-center overflow-hidden rounded-xl border border-line bg-bg p-5 font-mono text-xs leading-6 opacity-70 lg:block">
        <span className="text-mut">{"Review · all findings resolved\n\n"}</span>
        {"  async requote(ride) {\n"}<span className="bg-coral/15 text-coral">{"-   return this.price(ride)\n"}</span><span className="bg-green/15 text-green">{"+   return this.price(ride, ride.promo)\n"}</span>{"  }"}
      </pre>
    </section>
  );
}
