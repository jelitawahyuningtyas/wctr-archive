//untuk menampilkan dropdown select jenis document
import { useState } from "react";
import {
    ChevronDown,
    ChevronUp,
} from "lucide-react";

const SelectField = ({
  label,
  name,
  value = "",
  onChange,
  options = [],
  placeholder = "Pilih jenis dokumen",
  error,
  disabled = false,
}) => {

    const[isOpen, setIsOpen] = useState (false); //kenapa false?
    const handleSelect = (optionValue) => {
        //kirim opsi ke Document event
        onChange ({
            target: {
                name,
                value: optionValue,
            },
        });
        setIsOpen(false)
    };
    return (
        <div className="w-full">
            {label && (
                <p className="mb-2 block text-left text-base font-semibold text-emerald">
                    {label}
                </p>
            )}
            <div className="relative">
                <button
                    type="button"
                    name={name}
                    disabled={disabled}
                    onClick={() => setIsOpen((open) => !open)}      //maksudnya
                    className={`
                        flex w-full items-center justify-between rounded-md border
                        bg-baby-green px-3 py-2 text-left text-base text-emerald
                        transition-colors
                        hover:bg-baby-green
                        focus:outline-none focus:ring-1 focus:ring-emerald
                        disabled:cursor-not-allowed disabled:opacity-60
                        ${error ? "border-red focus:ring-red" : "border-emerald"}                      
                    `}
                >
                    <span className={value ? "text-black" : "italic text-emerald"}>
                        {options.find((option) => (typeof option === "string" ? option : String(option.value)) === String(value))?.label || value || placeholder}
                    </span>
                    <span className="ml-3 text-sm" aria-hidden="true">
                        {isOpen ? <ChevronUp size={20}/> : <ChevronDown size={20}/> } 
                    </span>

                </button>

                {isOpen && (
                    <div
                        className="
                            absolute
                            left-0
                            top-full
                            z-20
                            mt-2
                            w-full
                            rounded-lg
                            bg-white
                            p-4
                            shadow-lg">
                        <p className="
                            mb-4
                            text-left
                            text-base
                            font-semibold
                            text-black
                        ">
                            Pilih Berdasarkan
                        </p>

                        <div
                            className="
                                flex flex-col
                                items-start gap-4"
                            >
                            {options.map((option) => {
                                const optionValue =
                                    typeof option === "string" ? option : option.value;
                                const optionLabel =
                                    typeof option === "string" ? option : option.label;
                                const isSelected = value === optionValue;
                                return (
                                    <button
                                        key={optionValue}
                                        type="button"
                                        onClick={() => handleSelect(optionValue)}
                                        className={`
                                            w-fit
                                            max-w-full
                                            rounded-full
                                            border border-emerald
                                            px-5 py-1 text-center text-base text-emerald
                                            transition-colors
                                            hover:bg-baby-green
                                            ${isSelected ? "bg-baby-green" : "bg-white"}
                                        `}
                                    >
                                        {optionLabel}
                                    </button>
                                );
                            }                        
                            )}
                        </div>
                    </div>
                )}

            </div>
            {error && (
                <p className="mt-1 text-left text-sm italic text-red">
                    {error}
                </p>
            )}

        </div>
    );
};

export default SelectField;
