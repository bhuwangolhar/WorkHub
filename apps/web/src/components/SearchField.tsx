import { useEffect, useId, useState } from 'react';
import { Input } from '@/components/ui/input';

const SEARCH_DELAY_MS = 300;

interface SearchFieldProps {
  placeholder: string;
  /** The search currently applied, taken from the URL. */
  value: string;
  onSearch: (search: string) => void;
}

export function SearchField({ placeholder, value, onSearch }: SearchFieldProps) {
  const id = useId();
  const [search, setSearch] = useState(value);
  const [seenValue, setSeenValue] = useState(value);

  // The URL can change without typing (the sidebar link, say): the box then follows it. A space
  // still being typed is left alone.
  if (value !== seenValue) {
    setSeenValue(value);
    if (search.trim() !== value) setSearch(value);
  }

  // One request after typing pauses, not one per key.
  useEffect(() => {
    if (search.trim() === value) return;
    const timer = setTimeout(() => {
      onSearch(search.trim());
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [search, value, onSearch]);

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        Search
      </label>
      <Input
        id={id}
        type="search"
        placeholder={placeholder}
        maxLength={100}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
    </div>
  );
}
