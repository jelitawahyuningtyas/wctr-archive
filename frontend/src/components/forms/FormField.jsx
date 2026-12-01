const formatRupiah = (value) => {
    if (value === "" || value === null || value === undefined) return "";

    const digits = String(value).replace(/\D/g, "");
    if (!digits) return "";

    return new Intl.NumberFormat("id-ID").format(Number(digits));
};

const FormField = ({
    id,
    label,
    type = "text",
    placeholder = "Ketik di sini...",
    name,
    value = "",
    onChange,
    onValueChange,
    error,
    min,
    max,
    required = false,
    disabled = false,
    className = "",
}) => {
    const fieldId = id || name;
    const fieldClassName = `
        w-full
        rounded-md
        border
        bg-baby-green
        px-3
        py-2
        text-base
        text-black
        placeholder:text-emerald
        placeholder:font-light
        placeholder:italic
        focus:outline-none
        focus:ring-1
        disabled:cursor-not-allowed
        disabled:opacity-60
        ${error ? "border-red focus:ring-red" : "border-emerald focus:ring-emerald"}
        ${className}
    `;

    const handleCurrencyChange = (event) => {
        const rawValue = event.target.value.replace(/\D/g, "");
        onValueChange?.(rawValue);
    };

    return (
        <div className="w-full">
            {label && (
                <label
                    htmlFor={fieldId}
                    className="mb-2 block text-left text-base font-semibold text-emerald"
                >
                    {label}
                </label>
            )}

            {type === "currency" ? (
                <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-emerald">
                        Rp
                    </span>
                    <input
                        id={fieldId}
                        type="text"
                        inputMode="numeric"
                        name={name}
                        value={formatRupiah(value)}
                        onChange={handleCurrencyChange}
                        placeholder={placeholder || "Masukkan nilai"}
                        required={required}
                        disabled={disabled}
                        className={`${fieldClassName} pl-10`}
                    />
                </div>
            ) : (
                <input
                    id={fieldId}
                    type={type}
                    name={name}
                    value={value}
                    onChange={onChange}
                    placeholder={type === "date" ? undefined : placeholder}
                    min={min}
                    max={max}
                    required={required}
                    disabled={disabled}
                    className={fieldClassName}
                />
            )}

            {error && (
                <p className="mt-1 text-left text-sm italic text-red">{error}</p>
            )}
        </div>
    );
};

export default FormField;
