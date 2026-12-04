"use client";

import { FormEvent, useEffect, useState } from "react";
import { Loader2, Upload, X } from "lucide-react";
import { ConsultantResource, ivcResourcesApi } from "@/lib/ivc-resources.api";

function getError(error: unknown) {
  const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
  return message || (error instanceof Error ? error.message : "Request failed.");
}

export default function AdminConsultantResourcesPage() {
  const [items, setItems] = useState<ConsultantResource[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ConsultantResource["category"]>("onboarding");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    ivcResourcesApi.list()
      .then((resources) => { if (active) setItems(resources); })
      .catch((loadError: unknown) => { if (active) setError(getError(loadError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) return setError("Select a PDF file.");
    setSaving(true);
    setError("");
    try {
      const created = await ivcResourcesApi.create({ title, description, category, file });
      setItems((current) => [created, ...current]);
      setTitle("");
      setDescription("");
      setFile(null);
      const input = event.currentTarget.elements.namedItem("resource-file");
      if (input instanceof HTMLInputElement) input.value = "";
    } catch (saveError) {
      setError(getError(saveError));
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (id: string) => {
    setError("");
    try {
      await ivcResourcesApi.deactivate(id);
      setItems((current) => current.filter((item) => item._id !== id));
    } catch (removeError) {
      setError(getError(removeError));
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[#1E5BFF]">i-VC network</p>
        <h1 className="mt-1 text-2xl font-black text-[#0A1F66]">Consultant Resources</h1>
        <p className="mt-1 text-sm text-slate-500">Publish private PDF playbooks. Files are stored as authenticated Cloudinary assets.</p>
      </header>
      <form onSubmit={submit} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs md:grid-cols-2">
        <label className="text-sm font-semibold text-slate-700">Title<input required minLength={2} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label>
        <label className="text-sm font-semibold text-slate-700">Category<select value={category} onChange={(event) => setCategory(event.target.value as ConsultantResource["category"])} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal"><option value="onboarding">Onboarding</option><option value="compliance">Compliance</option><option value="sales">Sales</option><option value="operations">Operations</option></select></label>
        <label className="text-sm font-semibold text-slate-700 md:col-span-2">Description<textarea maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label>
        <label className="text-sm font-semibold text-slate-700 md:col-span-2">PDF file<input name="resource-file" type="file" accept="application/pdf,.pdf" required onChange={(event) => setFile(event.target.files?.[0] || null)} className="mt-1 block w-full rounded-lg border border-slate-200 p-2 font-normal" /></label>
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 md:col-span-2">{error}</p>}
        <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0A1F66] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60 md:col-span-2">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Publish private PDF</button>
      </form>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="font-bold text-[#0A1F66]">Published resources</h2>
        {loading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-[#1E5BFF]" /></div> : items.length === 0 ? <p className="py-6 text-sm text-slate-500">No resources published.</p> : <ul className="mt-3 divide-y divide-slate-100">{items.map((item) => <li key={item._id} className="flex items-center justify-between gap-3 py-3"><div><p className="font-semibold text-slate-900">{item.title}</p><p className="text-xs text-slate-500">{item.category}</p></div><button type="button" onClick={() => void deactivate(item._id)} aria-label={`Deactivate ${item.title}`} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:text-rose-700"><X className="h-4 w-4" /></button></li>)}</ul>}
      </section>
    </div>
  );
}
