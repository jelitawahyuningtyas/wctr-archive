/**
 * Tombol umum yang dapat dipakai untuk aksi form maupun navigasi.
 * Gunakan `variant` untuk memilih warna dan `type` untuk perilaku form.
 */
const Button = ({
  children,
  variant = "primary",
  iconOnly = false,
  type = "button",
  className = "",
  disabled = false,
  onClick,
  ...props
}) => {
  const variants = {
    primary: "bg-emerald text-white hover:bg-emerald/90",
    secondary: "bg-baby-green text-emerald hover:bg-baby-green/80",
    secondarywhite: "bg-white text-emerald hover:bg-emerald/10 border border-emerald",
    info: "bg-mid-blue text-white hover:bg-mid-blue/90",
    warning: "bg-kuning-jeruk text-white hover:bg-kuning-jeruk/90",
    danger: "bg-red text-white hover:bg-red/90",
  };

  const baseClasses = iconOnly
    ? "inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-transparent p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mid-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55"
    : "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-transparent px-4 py-2 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mid-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55";

  return (
    <button
      {...props}
      type={type}
      className={`${baseClasses} ${variants[variant] ?? variants.primary} ${className}`.trim()}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
};

export default Button;
