"use client";
import { useState } from "react";
import { CATEGORY, rpc } from "./api";
import { FolderField } from "./FolderField";

const Card = ({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) => (
  <main className="mx-auto grid min-h-screen max-w-5xl items-center gap-12 p-6 md:grid-cols-2">
    <div>
      <p className="text-5xl leading-none font-medium tracking-[-0.022em] text-fg md:text-6xl">One place for work that works for you</p>
      <p className="mt-6 text-base text-mut">Projects, issues and AI agents, stored on your own computer.</p>
    </div>
    <div className="w-full max-w-sm justify-self-center rounded-xl border border-line bg-panel p-6">
      <h1 className="text-2xl tracking-[-0.012em]">{title}</h1>
      <p className="mb-4 text-mut">{sub}</p>
      {children}
    </div>
  </main>
);

export function Auth({ done }: { done: () => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await rpc(mode, Object.fromEntries(new FormData(e.currentTarget)));
      done();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Card title={mode === "login" ? "Log in" : "Create your account"} sub="Your data stays on this computer.">
      <form onSubmit={submit} className="space-y-2">
        {mode === "signup" && <input className="input" name="name" placeholder="Name" aria-label="Name" autoComplete="name" required />}
        <input className="input" name="email" type="email" placeholder="Email" aria-label="Email" autoComplete="email" required />
        <input className="input" name="password" type="password" placeholder="Password" aria-label="Password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} required />
        {error && <p role="alert" className="text-coral">{error}</p>}
        <button className="btn w-full">{mode === "login" ? "Log in" : "Sign up"}</button>
      </form>
      <button className="mt-3 cursor-pointer text-mut hover:text-fg" onClick={() => (setMode(mode === "login" ? "signup" : "login"), setError(""))}>
        {mode === "login" ? "No account? Sign up" : "Have an account? Log in"}
      </button>
    </Card>
  );
}

export function Onboarding({ name, done }: { name: string; done: () => void }) {
  const [step, setStep] = useState(1);
  const [workspaceId, setWorkspaceId] = useState(0);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      setError("");
      if (step === 1) {
        setWorkspaceId((await rpc("create_workspace", data)).id);
        form.reset();
        setStep(2);
      } else {
        await rpc("create_project", { ...data, workspace_id: workspaceId });
        done();
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Card title={step === 1 ? (name === "Me" ? "Welcome to Maintain" : `Welcome, ${name}`) : "Your first project"} sub={`Step ${step} of 2`}>
      <form onSubmit={submit} className="space-y-2">
        <input key={step} className="input" name="name" placeholder={step === 1 ? "Workspace name (e.g. My Studio)" : "Project name"} aria-label="Name" required autoFocus />
        {step === 2 && <FolderField />}
        {step === 2 && <select name="category" className="input" aria-label="Project category" defaultValue="saas">{Object.entries(CATEGORY).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
        {error && <p role="alert" className="text-coral">{error}</p>}
        <button className="btn w-full">Continue</button>
        {step === 2 && <button type="button" className="btn2 w-full" onClick={done}>Skip</button>}
      </form>
    </Card>
  );
}
