import { useEffect, useRef, useState } from 'react';
import { useEarlyInput } from './useEarlyInput';

/** Reports the text once typing pauses. `value` is the search in the address. */
export function SearchBox({ label, placeholder, value, onSearch }) {
  const [text, setText] = useState(value);
  const lastSearch = useRef(value);
  const input = useRef(null);
  useEarlyInput(input, value, setText);

  useEffect(() => {
    const wanted = text.trim();
    if (wanted === lastSearch.current) return;
    const timer = setTimeout(() => {
      lastSearch.current = wanted;
      onSearch(wanted);
    }, 300);
    return () => clearTimeout(timer);
  });

  // The address changed without typing, for example by "Back" or "Clear search".
  useEffect(() => {
    if (value === lastSearch.current) return;
    lastSearch.current = value;
    setText(value);
  }, [value]);

  return (
    <search className="search-box">
      <label>
        <span className="field-label">{label}</span>
        <input
          ref={input}
          type="search"
          className="input"
          placeholder={placeholder}
          value={text}
          maxLength={80}
          autoComplete="off"
          onChange={(event) => setText(event.target.value)}
        />
      </label>
    </search>
  );
}
