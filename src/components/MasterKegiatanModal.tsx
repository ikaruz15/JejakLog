import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ActivityCategory } from '../types';

interface MasterKegiatanModalProps {
  isOpen: boolean;
  isDeveloper: boolean;
  categories: ActivityCategory[];
  onClose: () => void;
  onAdd: (name: string) => Promise<void>;
  onUpdate: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function MasterKegiatanModal({
  isOpen,
  isDeveloper,
  categories,
  onClose,
  onAdd,
  onUpdate,
  onDelete,
}: MasterKegiatanModalProps) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onAdd(cleaned);
      setNewName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah kegiatan.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    const cleaned = editingName.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onUpdate(id, cleaned);
      setEditingId(null);
      setEditingName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui kegiatan.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kegiatan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kelola Master Kegiatan"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="bg-white border border-slate-200 rounded-t-lg sm:rounded-md w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Master Kegiatan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isDeveloper
                ? 'Kelola daftar kegiatan global untuk semua pengguna.'
                : 'Daftar kegiatan global. Anda dapat menambahkan kegiatan baru.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Master Kegiatan"
            className="w-9 h-9 flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-4 border-b border-slate-200 flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Tambah nama kegiatan baru..."
            className="flex-1 min-w-0 min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
          />
          <button
            type="submit"
            disabled={!newName.trim() || busy}
            className="min-h-[42px] px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-md hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah</span>
          </button>
        </form>

        {error && (
          <div className="px-5 py-2.5 bg-red-50 border-b border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {categories.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              Belum ada master kegiatan. Tambahkan nama kegiatan pertama di atas.
            </div>
          ) : (
            categories.map((item) => {
              const isEditing = editingId === item.id;
              const isConfirmingDelete = confirmDeleteId === item.id;

              return (
                <div
                  key={item.id}
                  className="px-5 py-3 flex items-center justify-between gap-2"
                >
                  {isEditing ? (
                    <div className="flex-1 flex items-center gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveEdit(item.id);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 border border-teal-700 rounded text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-700"
                      />
                      <button
                        type="button"
                        disabled={busy || !editingName.trim()}
                        onClick={() => void handleSaveEdit(item.id)}
                        aria-label="Simpan perubahan"
                        className="w-9 h-9 flex items-center justify-center rounded bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Batal edit"
                        className="w-9 h-9 flex items-center justify-center rounded border border-slate-300 text-slate-600 hover:bg-slate-50"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : isConfirmingDelete ? (
                    <div className="flex-1 flex items-center justify-between gap-2">
                      <span className="text-xs text-red-700 font-medium truncate">
                        Hapus "{item.name}"?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] px-2.5 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmDelete(item.id)}
                          className="min-h-[34px] px-2.5 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700 disabled:opacity-50"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="text-sm text-slate-800 truncate min-w-0">
                        {item.name}
                      </span>
                      {isDeveloper && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setEditingName(item.name);
                              setConfirmDeleteId(null);
                            }}
                            aria-label={`Ubah ${item.name}`}
                            className="w-9 h-9 flex items-center justify-center rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(item.id);
                              setEditingId(null);
                            }}
                            aria-label={`Hapus ${item.name}`}
                            className="w-9 h-9 flex items-center justify-center rounded text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">Total: {categories.length} kegiatan</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 py-1.5 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
