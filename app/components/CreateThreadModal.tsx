"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import { api, type Post } from "@/lib/board";
import { attachmentBytes, attachmentFormats, attachmentLimit } from "@/lib/thread-media";

interface ModalProps {
  societies:string[];
  username:string|null;
  initialChannel?:string;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Post) => void;
}

export default function CreateThreadModal({ isOpen, onClose, onSubmit, username, initialChannel, societies }: ModalProps) {
  const [title, setTitle] = useState("");
  const [channel, setChannel] = useState(initialChannel ?? societies[0]);
  const [excerpt, setExcerpt] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const uploads = useRef(new Map<File,string>());
  const [error,setError] = useState("");
  const [isExplicit, setIsExplicit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!title.trim() || !excerpt.trim()) {
      setError("Enter a title and a short summary.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    try {
      const mediaUrls = [];
      for (const file of files) {
        const uploaded = uploads.current.get(file);
        if (uploaded) {
          mediaUrls.push(uploaded);
          continue;
        }
        const body = new FormData();
        body.set("file",file);
        const res = await fetch("/api/media",{method:"POST",body});
        const result = await res.json();
        if (!res.ok) throw new Error(result.error);
        if (typeof result.url!=="string") throw new Error("The upload did not return an attachment.");
        uploads.current.set(file,result.url);
        mediaUrls.push(result.url);
      }
      const post = await api<Post>("",{action:"thread",username,title,channel,excerpt,
        body_text:bodyText,media_urls:mediaUrls,is_explicit:isExplicit});
      onSubmit(post);

      // Reset form
      setTitle("");
      setExcerpt("");
      setBodyText("");
      setFiles([]);
      setIsExplicit(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish the thread.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center font-mono p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={()=>{if(!isSubmitting) onClose();}} className="absolute inset-0 bg-black/80 backdrop-blur-md" />
          <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-white/10 bg-black p-8 shadow-2xl z-10 custom-scrollbar">

            <header className="mb-6 border-b border-white/10 pb-4 flex justify-between items-end">
              <div>
                <h2 className="text-xl tracking-tight font-sans text-[#E4FF00] font-semibold">New thread</h2>
                <p className="mt-1 text-[10px] text-zinc-500 uppercase tracking-widest">Posting as <span className="normal-case">{username ? "@"+username : "Anonymous"}</span></p>
              </div>
            </header>

            <div className="flex flex-col gap-5">

              {/* Title & Channel Group */}
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 flex flex-col gap-1.5">
                  <label htmlFor="thread-title" className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase">Title</label>
                  <input id="thread-title" maxLength={180} type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 px-4 py-2 text-sm text-white focus:border-[#E4FF00] focus:outline-none transition-all font-sans" placeholder="Thread title" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase">Society</label>
                  <select value={channel} onChange={(e) => setChannel(e.target.value)} className="w-full bg-black border border-white/10 px-4 py-2 text-sm text-white focus:border-[#E4FF00] focus:outline-none transition-all font-sans">
                    {societies.map(c=><option key={c} value={c}>s/{c}</option>)}
                  </select>
                </div>
              </div>

              {/* Excerpt (Short Description) */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="thread-summary" className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase">Summary</label>
                <textarea id="thread-summary" maxLength={2000} rows={2} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 px-4 py-2 text-sm text-white focus:border-[#E4FF00] focus:outline-none transition-all font-sans resize-none" placeholder="Shown in the feed" />
              </div>

              {/* Full Body Text */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="thread-body" className="text-[10px] text-[#E4FF00] tracking-[0.2em] uppercase">Thread text</label>
                <textarea id="thread-body" maxLength={50000} rows={5} value={bodyText} onChange={(e) => setBodyText(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 px-4 py-3 text-sm text-zinc-300 focus:border-[#E4FF00] focus:outline-none transition-all font-sans resize-y" placeholder="Write your post or paste a link, such as https://example.com" />
              </div>

              {/* Media Upload & Explicit Toggle */}
              <div className="flex flex-wrap items-start justify-between gap-4 border border-white/10 bg-white/[0.01] p-4">
                <div className="min-w-0 flex flex-col gap-2">
                  <label htmlFor="thread-files" className="text-xs text-zinc-300">Images and videos</label>
                  <input id="thread-files" type="file" multiple disabled={isSubmitting}
                    accept={Object.keys(attachmentFormats).join(",")}
                    onChange={event=>{
                      const selected = [...(event.target.files ?? [])];
                      event.target.value = "";
                      if (files.length+selected.length>attachmentLimit) {
                        setError("Attach up to four files.");
                        return;
                      }
                      if (selected.some(file=>!Object.hasOwn(attachmentFormats,file.type) || !file.size || file.size>attachmentBytes)) {
                        setError("Use JPEG, PNG, GIF, WebP, MP4 or WebM files up to 10 MB each.");
                        return;
                      }
                      setFiles(current=>[...current,...selected]);
                      setError("");
                    }}
                    className="max-w-full text-xs text-zinc-400 file:mr-2 file:border file:border-white/10 file:px-3 file:py-1 file:text-[#E4FF00]" />
                  <small className="text-zinc-400">Up to four files, 10 MB each.</small>
                  {files.length>0 && <ul className="space-y-2 text-xs">
                    {files.map((file,index)=><li key={index} className="flex items-center gap-3">
                      <span className="break-all">{file.name}</span>
                      <button type="button" disabled={isSubmitting} onClick={()=>setFiles(current=>current.filter((_,position)=>position!==index))}
                        aria-label={"Remove "+file.name} className="text-[#E4FF00] underline">Remove</button>
                    </li>)}
                  </ul>}
                </div>

                <label className="flex items-center gap-3 cursor-pointer group">
                  <span className="text-[10px] tracking-[0.2em] font-bold text-red-500 group-hover:text-red-400 transition-colors uppercase">Tag as Explicit</span>
                  <div className={`w-5 h-5 border flex items-center justify-center transition-colors ${isExplicit ? 'border-red-500 bg-red-500/20' : 'border-white/20 bg-black'}`}>
                    <input type="checkbox" checked={isExplicit} onChange={(e) => setIsExplicit(e.target.checked)} className="hidden" />
                    {isExplicit && <span className="text-red-500 text-xs">✓</span>}
                  </div>
                </label>
              </div>

              {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
              <footer className="mt-2 flex justify-end gap-4 border-t border-white/10 pt-6">
                <button type="button" onClick={onClose} disabled={isSubmitting} className="px-4 py-2 text-xs font-bold tracking-widest text-zinc-500 hover:text-white transition-colors">CANCEL</button>
                <button type="button" onClick={handleSubmit} disabled={isSubmitting} className="bg-[#E4FF00] px-6 py-2 text-xs font-bold tracking-widest text-black hover:bg-white transition-all duration-300 disabled:opacity-50">
                  {isSubmitting ? "Posting…" : "Post thread"}
                </button>
              </footer>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
