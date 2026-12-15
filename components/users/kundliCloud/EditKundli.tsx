"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { m as motion, AnimatePresence } from "framer-motion";
import { useTr } from "@/lib/i18n"

export type EditKundliProps = {
  open: boolean;
  onClose: () => void;
  data: Record<string, string>;
  onSave: (updated: Record<string, string>) => void;
  /** Resolves to an error message, or nothing once the kundli is gone. */
  onDelete: () => Promise<string | void>;
  /** Also kept in the user's account, where it will be deleted too. */
  inAccount?: boolean;
};

export default function EditKundli({ open, onClose, data, onSave, onDelete, inAccount }: EditKundliProps) {
  const tr = useTr()
  const [form, setForm] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const firstInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm({ ...(data || {}) });
  }, [data]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
      setTimeout(() => firstInputRef.current?.focus(), 80);
    } else {
      document.body.style.overflow = "auto";
    }
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const stop = (e: React.MouseEvent) => e.stopPropagation();

  function updateField(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function remove() {
    setDeleting(true);
    setDeleteError("");
    const error = await onDelete();
    if (!error) return;
    setDeleteError(error);
    setDeleting(false);
  }

  // Opened by a click, so the page (and document) is always there. Outside the page's own layer,
  // nothing on it can cover the popup.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[999] overflow-y-auto bg-black/30 backdrop-blur-sm flex p-4 font-inter"
        >
          <motion.div
            ref={wrapperRef}
            onClick={stop}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.28 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-kundli-title"
            className="m-auto w-full max-w-2xl rounded-2xl bg-white border border-yellow-100/60 p-6 shadow-lg"
          >
            <h3 id="edit-kundli-title" className="text-lg font-semibold text-gray-900 mb-4">{tr("Edit Kundli")}</h3>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSave(form);
                onClose();
              }}
              className="grid gap-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{tr("Full name")}</span>
                  <input
                    ref={firstInputRef}
                    value={form.name ?? ""}
                    onChange={(e) => updateField("name", e.target.value)}
                    className="rounded-lg border border-yellow-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{tr("Place")}</span>
                  <input
                    value={form.place ?? ""}
                    readOnly
                    title={tr("Calculated from birth details")}
                    className="bg-gray-50 text-gray-500 rounded-lg border border-yellow-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{tr("DOB")}</span>
                  <input
                    value={form.dob ?? ""}
                    onChange={(e) => updateField("dob", e.target.value)}
                    className="rounded-lg border border-yellow-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
                    placeholder={tr("YYYY-MM-DD")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{tr("TOB")}</span>
                  <input
                    value={form.tob ?? ""}
                    onChange={(e) => updateField("tob", e.target.value)}
                    className="rounded-lg border border-yellow-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
                    placeholder={tr("HH:MM")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{tr("Gender")}</span>
                  <input
                    value={form.gender ?? ""}
                    onChange={(e) => updateField("gender", e.target.value)}
                    className="rounded-lg border border-yellow-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{tr("Rashi")}</span>
                  <input
                    value={form.rashi ?? ""}
                    readOnly
                    title={tr("Calculated from birth details")}
                    className="bg-gray-50 text-gray-500 rounded-lg border border-yellow-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{tr("Nakshatra")}</span>
                  <input
                    value={form.nakshatra ?? ""}
                    readOnly
                    title={tr("Calculated from birth details")}
                    className="bg-gray-50 text-gray-500 rounded-lg border border-yellow-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{tr("Lagna")}</span>
                  <input
                    value={form.lagna ?? ""}
                    readOnly
                    title={tr("Calculated from birth details")}
                    className="bg-gray-50 text-gray-500 rounded-lg border border-yellow-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
                  />
                </label>
              </div>

              {/* Tags input (comma separated) */}
              <label className="flex flex-col gap-1">
                <span className="text-xs text-gray-500">{tr("Tags (comma separated)")}</span>
                <input
                  value={(form.tags as string) ?? ""}
                  onChange={(e) => updateField("tags", e.target.value)}
                  placeholder={tr("e.g. family, client, natal")}
                  className="rounded-lg border border-yellow-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-200"
                />
              </label>

              {confirming && (
                <div role="alert" className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                  <p>{tr(deleteError || (inAccount ? "Delete this kundli here and from your account? This can't be undone." : "Delete this kundli? This can't be undone."))}</p>
                  <div className="flex gap-2">
                    <button type="button" disabled={deleting} onClick={() => setConfirming(false)} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
                      {tr("Keep it")}
                    </button>
                    <button type="button" disabled={deleting} onClick={remove} className="rounded-lg bg-red-600 px-3 py-2 text-white hover:bg-red-700 disabled:opacity-60">
                      {deleting ? tr("Deleting…") : tr("Delete")}
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center justify-end gap-3">
                {!confirming && (
                  <button type="button" onClick={() => setConfirming(true)} className="mr-auto rounded-lg px-4 py-2 text-sm text-red-700 hover:bg-red-50">
                    {tr("Delete")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-4 py-2 text-sm bg-white border border-gray-200"
                >
                  {tr("Cancel")}
                </button>

                <button
                  type="submit"
                  className="rounded-lg px-4 py-2 text-sm bg-yellow-400 text-white shadow"
                >
                  {tr("Save")}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
