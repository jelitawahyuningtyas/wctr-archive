import { Search } from "lucide-react";

const SearchBar = ({
    value = "",
    onChange,
    placeholder = "Cari...",
    className = "",
}) => {

    return(
        <div className={`flex items-center gap-2 rounded-lg border border-emerald bg-white px-3 py-1.5 focus-within:ring-2 focus-within:ring-mid-blue ${className}`.trim()}>
            <Search size={24} className="shrink-0 text-emerald"/>

            <input
                type="search"
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                aria-label={placeholder}
                className="
                    min-w-0
                    flex-1
                    bg-transparent
                    text-emerald
                    outline-none
                    placeholder:text-emerald/70
                    "
            />

        </div>
        
    );
};

export default SearchBar;
