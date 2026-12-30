import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import type { ActivityCategory } from '../types';

interface ActivityComboboxProps {
  categories: ActivityCategory[];
  value: string;
  onSelect: (category: ActivityCategory) => void;
  onCreateNew: (name: string) => Promise<ActivityCategory>;
  onClear: () => void;
  disabled?: boolean;
}

export function ActivityCombobox({
  categories,
  value,
  onSelect,
  onCreateNew,
  onClear,
  disabled = false,
}: ActivityComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, query]);

  const exactMatchExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return categories.some((c) => c.name.toLowerCase() === q);
  }, [categories, query]);

  const handleChoose = (category: ActivityCategory) => {
    onSelect(category);
    setQuery('');
    setIsOpen(false);
  };

  const handleAddNew = async () => {
    const trimmed = query.trim();
    if (!trimmed || isCreating) return;
    setIsCreating(true);
    try {
      const created = await onCreateNew(trimmed);
      onSelect(created);
      setQuery('');
      setIsOpen(false);
    } finally {
      setIsCreating(false);
    }
  };

  const displayValue = isOpen ? query : value;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
          strokeWidth={1.8}
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-label="Nama Kegiatan"
          disabled={disabled}
          value={displayValue}
          onFocus={() => {
            setIsOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          placeholder={value ? value : 'Cari atau tambah nama kegiatan...'}
          className="w-full min-h-[44px] pl-9 pr-16 py-2.5 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-500 transition-colors"
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && !disabled && (
            <button
              type="button"
              onClick={() => {
                onClear();
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Hapus pilihan kegiatan"
              className="w-8 h-8 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              if (isOpen) {
                setIsOpen(false);
                setQuery('');
              } else {
                setIsOpen(true);
                inputRef.current?.focus();
              }
            }}
            aria-label="Buka daftar kegiatan"
            className="w-8 h-8 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          role="listbox"
          className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-md max-h-64 overflow-y-auto divide-y divide-slate-100"
        >
          {query.trim().length > 0 && !exactMatchExists && (
            <button
              type="button"
              disabled={isCreating}
              onClick={handleAddNew}
              className="w-full px-3.5 py-3 flex items-center gap-2 text-left text-sm font-medium text-teal-800 bg-teal-50/70 hover:bg-teal-50 transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0 text-teal-700" />
              <span className="truncate">
                {isCreating
                  ? 'Menambahkan...'
                  : `+ Tambah kegiatan baru "${query.trim()}"`}
              </span>
            </button>
          )}

          {filtered.length > 0 ? (
            filtered.map((category) => {
              const isSelected = category.name === value;
              return (
                <button
                  key={category.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleChoose(category)}
                  className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-sm transition-colors ${
                    isSelected
                      ? 'bg-slate-100 text-slate-900 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{category.name}</span>
                  {isSelected && (
                    <Check className="w-4 h-4 text-teal-700 shrink-0" />
                  )}
                </button>
              );
            })
          ) : (
            <div className="px-3.5 py-4 text-sm text-slate-500 text-center">
              {query.trim()
                ? 'Belum ada kegiatan yang cocok. Pilih tombol tambah di atas.'
                : 'Belum ada daftar kegiatan di Master Kegiatan.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
