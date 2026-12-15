"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase, writeAsGuest } from "@/lib/supabase";

export interface NewThreadData {
  id: string;
  title: string;
  channel: string;
  excerpt: string;
  author: string;
  body_text?: string;
  media_url?: string;
  is_explicit?: boolean;
}

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: NewThreadData) => void;
}

export default function CreateThreadModal({ isOpen, onClose, onSubmit }: ModalProps) {
  const [title, setTitle] = useState("");
  const [channel, setChannel] = useState("tech-leaks");
  const [excerpt, setExcerpt] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isExplicit, setIsExplicit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!title.trim() || !excerpt.trim()) {
      alert("SYSTEM HALT: You must provide a Thread Title and Excerpt.");
      return;
    }

    setIsSubmitting(true);
    const randomHex = () => Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, "0");
    const generatedId = `${randomHex()}-${randomHex()}`;

    try {
      const author = "Anonymous";
      let mediaUrl = null;

      // 1. If a file is attached, upload it to the Evidence Vault first
      if (file) {
        const fileExt = file.name.split('.').pop();
        const fileName = `${generatedId}-evidence.${fileExt}`; // Create a unique file name

        const { error: uploadError } = await writeAsGuest(() => supabase.storage
          .from('evidence-vault')
          .upload(fileName, file));

        if (uploadError) throw new Error("Storage failure: " + uploadError.message);

        // Get the public URL of the uploaded file
        const { data: urlData } = supabase.storage
          .from('evidence-vault')
          .getPublicUrl(fileName);

        mediaUrl = urlData.publicUrl;
      }

      // 2. Insert all the data into the PostgreSQL Database
      const { error } = await writeAsGuest(() => supabase.from('threads').insert([
        {
          id: generatedId,
          title: title,
          channel: channel,
          excerpt: excerpt,
          body_text: bodyText,
          media_url: mediaUrl,
          is_explicit: isExplicit,
          author
        }
      ]));

      if (error) throw error;

      // 3. Update the UI
      onSubmit({
        id: generatedId,
        title,
        channel,
        excerpt,
        author,
        body_text: bodyText,
        media_url: mediaUrl || undefined,
        is_explicit: isExplicit
      });

      // Reset form
      setTitle("");
      setExcerpt("");
      setBodyText("");
      setFile(null);
      setIsExplicit(false);
      onClose();
    } catch (err) {
      alert("NETWORK FAILURE: " + (err instanceof Error ? err.message : String(err)));
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center font-mono p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/80 backdrop-blur-md" />
          <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-white/10 bg-black p-8 shadow-2xl z-10 custom-scrollbar">

            <header className="mb-6 border-b border-white/10 pb-4 flex justify-between items-end">
              <div>
                <h2 className="text-xl tracking-tight font-sans text-[#E4FF00] font-semibold">Initiate Secure Transmission</h2>
                <p className="mt-1 text-[10px] text-zinc-500 uppercase tracking-widest">Provide actionable intelligence below.</p>
              </div>
            </header>

            <div className="flex flex-col gap-5">

              {/* Title & Channel Group */}
              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2 flex flex-col gap-1.5">
                  <label className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase">Transmission Subject</label>
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 px-4 py-2 text-sm text-white focus:border-[#E4FF00] focus:outline-none transition-all font-sans" placeholder="Subject line..." />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase">Target Node</label>
                  <select value={channel} onChange={(e) => setChannel(e.target.value)} className="w-full bg-black border border-white/10 px-4 py-2 text-sm text-white focus:border-[#E4FF00] focus:outline-none transition-all font-sans">
                    <option value="tech-leaks">/s/tech-leaks</option>
                    <option value="rent-watch">/s/rent-watch</option>
                    <option value="wage-theft">/s/wage-theft</option>
                    <option value="the-basement">/s/the-basement</option>
                  </select>
                </div>
              </div>

              {/* Excerpt (Short Description) */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase">Brief Summary (Visible on Feed)</label>
                <textarea rows={2} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 px-4 py-2 text-sm text-white focus:border-[#E4FF00] focus:outline-none transition-all font-sans resize-none" placeholder="1-2 sentences summarizing the drop..." />
              </div>

              {/* Full Body Text */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-[#E4FF00] tracking-[0.2em] uppercase">Full Intelligence Report</label>
                <textarea rows={5} value={bodyText} onChange={(e) => setBodyText(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 px-4 py-3 text-sm text-zinc-300 focus:border-[#E4FF00] focus:outline-none transition-all font-sans resize-y" placeholder="Detail the full situation here. Be precise. Name entities. Provide timelines." />
              </div>

              {/* Media Upload & Explicit Toggle */}
              <div className="flex items-center justify-between border border-white/10 bg-white/[0.01] p-4">
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase">Attach Raw Evidence (Image/Video)</label>
                  <input type="file" accept="image/*,video/*" onChange={(e) => setFile(e.target?.files?.[0] || null)} className="text-xs text-zinc-400 file:mr-4 file:border file:border-white/10 file:bg-white/[0.05] file:px-4 file:py-1 file:text-xs file:font-mono file:text-[#E4FF00] hover:file:bg-white/[0.1] transition-all cursor-pointer" />
                </div>

                <label className="flex items-center gap-3 cursor-pointer group">
                  <span className="text-[10px] tracking-[0.2em] font-bold text-red-500 group-hover:text-red-400 transition-colors uppercase">Tag as Explicit</span>
                  <div className={`w-5 h-5 border flex items-center justify-center transition-colors ${isExplicit ? 'border-red-500 bg-red-500/20' : 'border-white/20 bg-black'}`}>
                    <input type="checkbox" checked={isExplicit} onChange={(e) => setIsExplicit(e.target.checked)} className="hidden" />
                    {isExplicit && <span className="text-red-500 text-xs">✓</span>}
                  </div>
                </label>
              </div>

              <footer className="mt-2 flex justify-end gap-4 border-t border-white/10 pt-6">
                <button type="button" onClick={onClose} disabled={isSubmitting} className="px-4 py-2 text-xs font-bold tracking-widest text-zinc-500 hover:text-white transition-colors">CANCEL</button>
                <button type="button" onClick={handleSubmit} disabled={isSubmitting} className="bg-[#E4FF00] px-6 py-2 text-xs font-bold tracking-widest text-black hover:bg-white transition-all duration-300 disabled:opacity-50">
                  {isSubmitting ? "UPLOADING & ENCRYPTING..." : "TRANSMIT"}
                </button>
              </footer>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}