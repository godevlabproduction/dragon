import React from 'react';
import { Search } from 'lucide-react';
import { Input, type InputProps } from './Input';

export interface SearchInputProps extends InputProps {}

/**
 * Input with a leading search icon. All input props pass straight through;
 * the wrapper handles the icon positioning via `.search-input`.
 */
export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (props, ref) => {
    return (
      <div className="search-input">
        <Search size={16} className="search-input__icon" />
        <Input ref={ref} {...props} />
      </div>
    );
  }
);
SearchInput.displayName = 'SearchInput';

export default SearchInput;
