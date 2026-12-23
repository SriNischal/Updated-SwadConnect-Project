import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCustomer } from '../store/useCustomerStore';
import { useT } from '../lib/i18n';
import { Icon } from './Icon';

/** One catalogue search entry point, shared by Home and search results.
 * Menu, address and support fields remain separate, explicitly scoped controls.
 */
export function DiscoverySearch() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const t = useT();
  const addRecentSearch = useCustomer(s => s.addRecentSearch);
  const query = pathname === '/search' ? new URLSearchParams(search).get('q') ?? '' : '';
  const [input, setInput] = useState(query);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setInput(query), [pathname, query]);

  return (
    <form className="discovery-search global-discovery-search" role="search" aria-label="Food and restaurant search" onSubmit={e => {
      e.preventDefault();
      const term = input.trim();
      if (term) {
        addRecentSearch(term);
        navigate('/search?q=' + encodeURIComponent(term));
        inputRef.current?.blur();
      } else {
        navigate('/search');
      }
    }}>
      <button type="submit" className="discovery-search-go" aria-label={t('findFood')}><Icon name="search"/></button>
      <input ref={inputRef} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" aria-label="Search dishes or restaurants" placeholder={t('searchPh')} value={input} onChange={e => setInput(e.target.value)}/>
      {input && <button type="button" className="search-reset" aria-label="Clear search" onClick={() => {
        setInput('');
        if (pathname === '/search') navigate('/search');
        inputRef.current?.focus();
      }}><Icon name="x"/></button>}
    </form>
  );
}
