import { useEffect, useId, useRef } from "react";
import { TriangleAlert, X } from "lucide-react";
import Button from "../ui/Button";

const ConfirmDelete = ({
    isOpen = false,
    itemType = "arsip",
    itemName = "",
    onCancel,
    onConfirm,
    isDeleting = false,
}) => {
    const titleId = useId();
    const descriptionId = useId();
    const onCancelRef = useRef(onCancel);
    const targetLabel = itemType === "draft" ? "draft" : "arsip";
    const trimmedItemName = itemName.trim();

    useEffect(() => {
        onCancelRef.current = onCancel;
    }, [onCancel]);

    useEffect(() => {
        if (!isOpen) return undefined;

        const previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const handleKeyDown = (event) => {
            if (event.key === "Escape") onCancelRef.current?.();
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
                if (event.target === event.currentTarget) onCancel?.();
            }}
        >
            <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={descriptionId}
                className="relative w-full max-w-2xl rounded-lg bg-white px-6 py-8 shadow-2xl sm:px-10 sm:py-9"
            >
                <button
                    type="button"
                    aria-label="Tutup konfirmasi hapus"
                    onClick={onCancel}
                    className="absolute right-4 top-4 inline-flex size-8 items-center justify-center rounded-full text-black/70 transition-colors hover:bg-baby-grey focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald"
                >
                    <X size={20} aria-hidden="true" />
                </button>

                <div className="flex flex-col items-center text-center">
                    <TriangleAlert
                        size={68}
                        strokeWidth={2}
                        className="mb-5 text-red"
                        aria-hidden="true"
                    />

                    <h2
                        id={titleId}
                        className="text-xl font-semibold text-black sm:text-2xl"
                    >
                        Apakah Anda yakin ingin menghapus {targetLabel}?
                    </h2>

                    <p
                        id={descriptionId}
                        className="mt-2 text-sm text-black/65 sm:text-base"
                    >
                        {trimmedItemName
                            ? `“${trimmedItemName}” akan dihapus dari daftar ${targetLabel}.`
                            : `Data ${targetLabel} ini akan dihapus dari daftar.`}
                    </p>

                    <div className="mt-8 flex w-full flex-col-reverse justify-center gap-3 sm:flex-row">
                        <Button
                            type="button"
                            variant="secondarywhite"
                            className="min-h-9 rounded-full px-7 py-1 font-medium"
                            onClick={onCancel}
                            disabled={isDeleting}
                        >
                            Kembali
                        </Button>

                        <Button
                            type="button"
                            variant="primary"
                            className="min-h-9 rounded-full px-7 py-1 font-medium"
                            onClick={onConfirm}
                            disabled={isDeleting}
                        >
                            {isDeleting ? "Menghapus..." : "Hapus"}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ConfirmDelete;
