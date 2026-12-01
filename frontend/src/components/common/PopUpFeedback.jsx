import { useEffect, useId, useRef } from "react";
import { Check, X } from "lucide-react";

const PopUpFeedback = ({
    isOpen = false,
    title = "Berhasil",
    description = "",
    variant = "success", //ini diambil darimana ya variant nya? button kah?
    onClose,
}) => {
    const titleId = useId();
    const descriptionId = useId();
    const onCloseRef = useRef(onClose);
    const isError = variant === "error";
    const Icon = isError ? X : Check;

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        if (!isOpen) return undefined;

        const previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const handleKeyDown = (event) => {
            if (event.key === "Escape") onCloseRef.current?.();
        };

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
            document.body.style.overflow = previousBodyOverflow;
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose?.();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={description ? descriptionId : undefined}
                className="relative w-full max-w-xl rounded-lg bg-white px-6 py-8 shadow-2xl sm:px-10 sm:py-9"
            >
                <button
                    type="button"
                    aria-label="Tutup notifikasi"
                    onClick={onClose}
                    className="absolute right-4 top-4 inline-flex size-8 items-center justify-center rounded-full text-black/70 transition-colors hover:bg-baby-grey focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald"
                >
                    <X size={20} aria-hidden="true" />
                </button>

                <div className="flex flex-col items-center px-2 py-2 text-center">
                    <div
                        className={`mb-6 flex size-20 items-center justify-center rounded-full text-white sm:size-22 ${
                            isError ? "bg-red" : "bg-green-600"
                        }`}
                        aria-hidden="true"
                    >
                        <Icon size={54} strokeWidth={3} />
                    </div>

                    <h2
                        id={titleId}
                        className="text-xl font-semibold text-black sm:text-2xl"
                        aria-live={isError ? "assertive" : "polite"}
                    >
                        {title}
                    </h2>

                    {description && (
                        <p
                            id={descriptionId}
                            className="mt-2 text-sm text-black/65 sm:text-base"
                        >
                            {description}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
};

export default PopUpFeedback;
